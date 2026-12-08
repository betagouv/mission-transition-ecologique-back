// @vitest-environment node
import type { Payload } from 'payload'
import { getPayload } from 'payload'
import config from '@payload-config'
import { describe, it, beforeAll, expect } from 'vitest'
import { sql } from '@payloadcms/db-postgres'
import { Naf2025DataMigration, type Naf2025DataMigrationReport } from '@/services/naf/Naf2025DataMigration'
import { getCanonicalProgramRepository } from '@/services/canonical/canonicalRepository'
import { getCanonicalProjectRepository } from '@/services/canonical/canonicalProjectRepository'
import { SystemWorkflowContext } from '@/services/workflow/SystemWorkflowContext'

type Db = ConstructorParameters<typeof Naf2025DataMigration>[0]
type Rows = { rows: Record<string, unknown>[] }

let payload: Payload
let programId: number
let specificProgramId: number
let projectId: number

class Rollback extends Error {}

/**
 * Runs the migration inside a transaction rolled back at the end: the test
 * database is shared by every test file, and the migration reads every row as
 * NAF rév. 2.
 */
async function inRolledBackMigration(check: (db: Db, report: Naf2025DataMigrationReport) => Promise<void>): Promise<void> {
  await inRolledBackTransaction(async (tx) => check(tx, await new Naf2025DataMigration(tx).run()))
}

async function inRolledBackTransaction(run: (db: Db) => Promise<void>): Promise<void> {
  const drizzle = payload.db.drizzle as unknown as { transaction: (run: (tx: Db) => Promise<void>) => Promise<void> }
  let failure: unknown
  await expect(
    drizzle.transaction(async (tx) => {
      try {
        await run(tx)
      } catch (error) {
        failure = error
      }
      throw new Rollback()
    }),
  ).rejects.toBeInstanceOf(Rollback)
  if (failure) throw failure
}

const query = async (db: Db, statement: ReturnType<typeof sql>) => ((await db.execute(statement)) as unknown as Rows).rows

/** Rows of a table by id, to count what a migration really changed. */
const rowsById = async (db: Db, statement: ReturnType<typeof sql>) =>
  new Map((await query(db, statement)).map((row) => [String(row['id']), JSON.stringify(row['value'])]))

const changedRows = (before: Map<string, string>, after: Map<string, string>) =>
  [...before].filter(([id, value]) => after.has(id) && after.get(id) !== value).length

const sections = async (db: Db, table: string, parent: number) =>
  (await query(db, sql`SELECT "value" FROM ${sql.identifier(table)} WHERE "parent_id" = ${parent} ORDER BY "order"`)).map(
    (row) => row['value'],
  )

describe('NAF 2025 data migration', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const context = SystemWorkflowContext.create()

    const program = await payload.create({
      collection: 'programs',
      draft: true,
      context,
      data: { title: 'NAF sections', slug: 'naf-migration-sections', activitySector: 'naf-sections', nafSections: ['U', 'J', 'K'] },
    })
    programId = program.id
    const specific = await payload.create({
      collection: 'programs',
      draft: true,
      context,
      data: { title: 'NAF code', slug: 'naf-migration-code', activitySector: 'specific', nafCode: '55.3' },
    })
    specificProgramId = specific.id
    const project = await payload.create({
      collection: 'projects',
      draft: true,
      context,
      data: {
        title: 'NAF projet',
        slug: 'naf-migration-projet',
        sectors: ['Q', 'J'],
        sectorPriorities: [
          { nafCode: 'Q', priority: 3 },
          { nafCode: '55.3', priority: 2 },
          { nafCode: '55.3', priority: 4 },
        ],
      },
    })
    projectId = project.id

    // NAF rév. 2 codes the CMS no longer accepts, as a database written before NAF 2025 holds them.
    const db = payload.db.drizzle as unknown as Db
    await db.execute(sql`UPDATE "programs" SET "naf_code" = '45.20A' WHERE "id" = ${specificProgramId}`)
    await db.execute(sql`UPDATE "_programs_v" SET "version_naf_code" = '45.20A' WHERE "parent_id" = ${specificProgramId}`)
    await db.execute(sql`UPDATE "projects_sector_priorities" SET "naf_code" = '45.20A' WHERE "_parent_id" = ${projectId} AND "priority" = 2`)
    await db.execute(sql`UPDATE "projects_sector_priorities" SET "naf_code" = '45.20B' WHERE "_parent_id" = ${projectId} AND "priority" = 4`)

    const programs = await getCanonicalProgramRepository(payload.logger)
    const projects = await getCanonicalProjectRepository(payload.logger)
    expect(programs && projects).toBeTruthy()
    const legacyLabels = ['J : Information et communication', "K : Activités financières et d'assurance"]
    await db.execute(sql`INSERT INTO "canonical"."canonical_programs" ("canonical_id", "slug", "data", "updated_at")
      VALUES ('naf-migration-program', 'naf-migration-program', ${JSON.stringify({
        slug: 'naf-migration-program',
        eligibilite: { secteur_activite: { texte: legacyLabels, structure: { inclusions: ['J', 'K'], exclusions: ['45.20A'] } } },
      })}, '2026-12-08')`)
    await db.execute(sql`INSERT INTO "canonical"."canonical_projects" ("canonical_id", "slug", "data", "updated_at")
      VALUES ('naf-migration-project', 'naf-migration-project', ${JSON.stringify({
        slug: 'naf-migration-project',
        secteurs: ['U'],
        priorite: { defaut: 1, par_secteur: [{ code_naf: 'Q', priorite: 2 }] },
      })}, '2026-12-08')`)
    // Nothing to convert (A stays A), and a row whose JSON cannot be read.
    await db.execute(sql`INSERT INTO "canonical"."canonical_programs" ("canonical_id", "slug", "data", "updated_at")
      VALUES ('naf-migration-unchanged', 'naf-migration-unchanged', ${JSON.stringify({
        slug: 'naf-migration-unchanged',
        eligibilite: { secteur_activite: { structure: { inclusions: ['A'] } } },
      })}, '2026-12-08')`)
    await db.execute(sql`INSERT INTO "canonical"."canonical_projects" ("canonical_id", "slug", "data", "updated_at")
      VALUES ('naf-migration-unreadable', 'naf-migration-unreadable', '{"slug": "naf-migration-unreadable", "secteurs": [', '2026-12-08')`)
  }, 120_000)

  it('renames the sections, adds K next to J and keeps them in NAF 2025 order, versions included', async () => {
    await inRolledBackMigration(async (db) => {
      expect(await sections(db, 'programs_naf_sections', programId)).toEqual(['J', 'K', 'L', 'V'])
      const [version] = await query(db, sql`SELECT "id" FROM "_programs_v" WHERE "parent_id" = ${programId} ORDER BY "id" DESC LIMIT 1`)
      expect(await sections(db, '_programs_v_version_naf_sections', Number(version?.['id']))).toEqual(['J', 'K', 'L', 'V'])
      expect(await sections(db, 'projects_sectors', projectId)).toEqual(['J', 'K', 'R'])
    })
  })

  it('converts a single NAF code to the narrowest NAF 2025 code that covers it', async () => {
    await inRolledBackMigration(async (db) => {
      const [main] = await query(db, sql`SELECT "naf_code" FROM "programs" WHERE "id" = ${specificProgramId}`)
      expect(main?.['naf_code']).toBe('95')
      const versions = await query(db, sql`SELECT DISTINCT "version_naf_code" AS code FROM "_programs_v" WHERE "parent_id" = ${specificProgramId}`)
      expect(versions.map((row) => row['code'])).toEqual(['95'])
    })
  })

  it('rewrites the sector priorities: renamed, split and highest priority kept on a collision', async () => {
    await inRolledBackMigration(async (db) => {
      const rows = await query(
        db,
        sql`SELECT "naf_code", "priority"::float AS priority FROM "projects_sector_priorities" WHERE "_parent_id" = ${projectId} ORDER BY "_order"`,
      )
      expect(rows.map((row) => [row['naf_code'], row['priority']])).toEqual([
        ['95.31G', 2],
        ['95.31H', 4],
        ['95.40Y', 4],
        ['R', 3],
      ])
    })
  })

  it('converts the canonical store, CMS-derived section labels included', async () => {
    await inRolledBackMigration(async (db, report) => {
      expect(report.canonicalPrograms).toBeGreaterThan(0)
      const [program] = await query(db, sql`SELECT "data" FROM "canonical"."canonical_programs" WHERE "canonical_id" = 'naf-migration-program'`)
      expect(JSON.parse(String(program?.['data'])).eligibilite.secteur_activite).toEqual({
        texte: [
          'J : Édition, diffusion et production de contenu',
          "K : Télécommunications, programmation informatique, conseil et autres services d'information",
          "L : Activités financières et d'assurance",
        ],
        structure: { inclusions: ['J', 'K', 'L'], exclusions: ['95.31G', '95.40Y'] },
      })
      const [project] = await query(db, sql`SELECT "data" FROM "canonical"."canonical_projects" WHERE "canonical_id" = 'naf-migration-project'`)
      expect(JSON.parse(String(project?.['data']))).toMatchObject({
        secteurs: ['V'],
        priorite: { defaut: 1, par_secteur: [{ code_naf: 'R', priorite: 2 }] },
      })
    })
  })

  it('skips and reports an unreadable canonical row instead of failing', async () => {
    await inRolledBackMigration(async (db, report) => {
      expect(report.unreadableCanonicalRows).toEqual(['canonical_projects:naf-migration-unreadable'])
      const [row] = await query(db, sql`SELECT "data" FROM "canonical"."canonical_projects" WHERE "canonical_id" = 'naf-migration-unreadable'`)
      expect(row?.['data']).toBe('{"slug": "naf-migration-unreadable", "secteurs": [')
    })
  })

  it('counts only the rows it really changed', async () => {
    const sectionTables = ['programs_naf_sections', '_programs_v_version_naf_sections', 'projects_sectors', '_projects_v_version_sectors']
    const snapshot = async (db: Db) => ({
      sections: await Promise.all(sectionTables.map((table) => rowsById(db, sql`SELECT "id", "value" FROM ${sql.identifier(table)}`))),
      programs: await rowsById(db, sql`SELECT "canonical_id" AS id, "data" AS value FROM "canonical"."canonical_programs"`),
      projects: await rowsById(db, sql`SELECT "canonical_id" AS id, "data" AS value FROM "canonical"."canonical_projects"`),
    })
    await inRolledBackTransaction(async (db) => {
      const before = await snapshot(db)
      const report = await new Naf2025DataMigration(db).run()
      const after = await snapshot(db)

      const renamed = before.sections.reduce((total, rows, index) => total + changedRows(rows, after.sections[index] ?? new Map()), 0)
      const added = before.sections.reduce((total, rows, index) => total + (after.sections[index]?.size ?? 0) - rows.size, 0)
      expect(report.sectionRows).toBe(renamed)
      expect(report.sectionRowsAdded).toBe(added)
      expect(added).toBeGreaterThan(0)
      expect(report.canonicalPrograms).toBe(changedRows(before.programs, after.programs))
      expect(report.canonicalProjects).toBe(changedRows(before.projects, after.projects))
      expect(after.programs.get('naf-migration-unchanged')).toBe(before.programs.get('naf-migration-unchanged'))
    })
  })
})
