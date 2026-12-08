import { randomBytes } from 'node:crypto'
import type { MigrateUpArgs } from '@payloadcms/db-postgres'
import { sql } from '@payloadcms/db-postgres'
import { NafRev2ToNaf2025Converter, NafSectorPriorityConverter } from '@tee-backoffice/format-adapters'
import { Naf2025CanonicalDataConverter } from './Naf2025CanonicalDataConverter'

type MigrationDb = MigrateUpArgs['db']
type Row = Record<string, unknown>
// The `sql` re-exported by the Postgres adapter, not drizzle-orm's: pnpm keeps two copies.
type SQL = ReturnType<typeof sql>

interface SectionTable {
  table: string
  enumType: string
}

interface SectorPriorityTable {
  table: string
  /** The main table keys rows by a Payload string id, the versions table by a serial plus `_uuid`. */
  versions: boolean
}

/** Every count is of rows actually changed, not of rows read. */
export interface Naf2025DataMigrationReport {
  /** Section rows whose letter changed (`K` → `L`...). */
  sectionRows: number
  /** Section `K` rows added next to a `J`. */
  sectionRowsAdded: number
  nafCodes: number
  sectorPriorityParents: number
  canonicalPrograms: number
  canonicalProjects: number
  /** Canonical rows left as they are because their JSON cannot be read, as `table:canonical_id`. */
  unreadableCanonicalRows: string[]
}

/**
 * One-off conversion of the NAF codes stored in the database from NAF rév. 2 to
 * NAF 2025 (ADR 0017), run by the `naf_2025_data` migration: Payload tables
 * (sections, typed codes, sector priorities, versions included, so restoring an
 * old version brings no NAF rév. 2 code back) and the canonical store.
 *
 * Every value is read as NAF rév. 2: it must run exactly once, which Payload's
 * migration table guarantees. Each table is rewritten in one statement (or one
 * pass per document), never value by value, so `K` → `L` cannot cascade to `M`.
 */
export class Naf2025DataMigration {
  private static readonly SECTION_TABLES: readonly SectionTable[] = [
    { table: 'programs_naf_sections', enumType: 'enum_programs_naf_sections' },
    { table: '_programs_v_version_naf_sections', enumType: 'enum__programs_v_version_naf_sections' },
    { table: 'projects_sectors', enumType: 'enum_projects_sectors' },
    { table: '_projects_v_version_sectors', enumType: 'enum__projects_v_version_sectors' },
  ]

  private static readonly NAF_CODE_COLUMNS: ReadonlyArray<{ table: string; column: string }> = [
    { table: 'programs', column: 'naf_code' },
    { table: '_programs_v', column: 'version_naf_code' },
  ]

  private static readonly SECTOR_PRIORITY_TABLES: readonly SectorPriorityTable[] = [
    { table: 'projects_sector_priorities', versions: false },
    { table: '_projects_v_version_sector_priorities', versions: true },
  ]

  constructor(private readonly db: MigrationDb) {}

  async run(): Promise<Naf2025DataMigrationReport> {
    let sectionRows = 0
    let sectionRowsAdded = 0
    for (const table of Naf2025DataMigration.SECTION_TABLES) {
      const { renamed, added } = await this.convertSections(table)
      sectionRows += renamed
      sectionRowsAdded += added
    }
    let nafCodes = 0
    for (const { table, column } of Naf2025DataMigration.NAF_CODE_COLUMNS) nafCodes += await this.convertNafCodes(table, column)
    let sectorPriorityParents = 0
    for (const table of Naf2025DataMigration.SECTOR_PRIORITY_TABLES) sectorPriorityParents += await this.convertSectorPriorities(table)
    const unreadableCanonicalRows: string[] = []
    return {
      sectionRows,
      sectionRowsAdded,
      nafCodes,
      sectorPriorityParents,
      canonicalPrograms: await this.convertCanonical('canonical_programs', Naf2025CanonicalDataConverter.program, unreadableCanonicalRows),
      canonicalProjects: await this.convertCanonical('canonical_projects', Naf2025CanonicalDataConverter.project, unreadableCanonicalRows),
      unreadableCanonicalRows,
    }
  }

  /** Renames the letters in one statement, adds K next to every J, then renumbers in section order. */
  private async convertSections({ table, enumType }: SectionTable): Promise<{ renamed: number; added: number }> {
    const renames = Object.entries(NafRev2ToNaf2025Converter.SECTION_MAP).filter(
      ([source, [target]]) => target !== undefined && target !== source,
    )
    const cases = renames.map(([source, [target]]) => `WHEN '${source}' THEN '${target ?? source}'`).join(' ')
    const sources = renames.map(([source]) => `'${source}'`).join(', ')
    const updated = await this.execute(
      sql.raw(`UPDATE "${table}" SET "value" = (CASE "value"::text ${cases} ELSE "value"::text END)::"public"."${enumType}"
        WHERE "value"::text IN (${sources})`),
    )
    const inserted = await this.execute(
      sql.raw(`INSERT INTO "${table}" ("order", "parent_id", "value")
        SELECT j."order", j."parent_id", 'K'::"public"."${enumType}" FROM "${table}" j
        WHERE j."value" = 'J' AND NOT EXISTS (
          SELECT 1 FROM "${table}" k WHERE k."parent_id" = j."parent_id" AND k."value" = 'K'
        )`),
    )
    // Enum order is declaration order, V having been appended last: A to V.
    await this.execute(
      sql.raw(`UPDATE "${table}" t SET "order" = ranked.position
        FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "parent_id" ORDER BY "value", "order") AS position FROM "${table}") ranked
        WHERE t."id" = ranked."id"`),
    )
    return { renamed: updated.rowCount ?? 0, added: inserted.rowCount ?? 0 }
  }

  /** A single-code field takes the narrowest NAF 2025 code covering a split code. */
  private async convertNafCodes(table: string, column: string): Promise<number> {
    const { rows } = await this.execute(
      sql.raw(`SELECT DISTINCT "${column}" AS code FROM "${table}" WHERE "${column}" IS NOT NULL AND "${column}" <> ''`),
    )
    const mapping = rows
      .map((row) => String(row['code']))
      .map((code) => ({ code, next: NafRev2ToNaf2025Converter.convertToSingle(code)?.code ?? code }))
      .filter(({ code, next }) => code !== next)
    if (mapping.length === 0) return 0
    const values = sql.join(
      mapping.map(({ code, next }) => sql`(${code}, ${next})`),
      sql`, `,
    )
    const result = await this.execute(
      sql`UPDATE ${sql.identifier(table)} t SET ${sql.identifier(column)} = m.next
        FROM (VALUES ${values}) AS m(code, next) WHERE t.${sql.identifier(column)} = m.code`,
    )
    return result.rowCount ?? 0
  }

  /** Rewrites the whole priority list of each document whose list changes. */
  private async convertSectorPriorities({ table, versions }: SectorPriorityTable): Promise<number> {
    const { rows } = await this.execute(
      sql.raw(`SELECT "_parent_id" AS parent, "naf_code" AS code, "priority" FROM "${table}" ORDER BY "_parent_id", "_order"`),
    )
    const byParent = new Map<number, { code: string; priority: number }[]>()
    for (const row of rows) {
      const parent = Number(row['parent'])
      byParent.set(parent, [...(byParent.get(parent) ?? []), { code: String(row['code'] ?? ''), priority: Number(row['priority']) }])
    }
    let changed = 0
    for (const [parent, entries] of byParent) {
      const { priorities } = NafSectorPriorityConverter.convert(entries.filter((entry) => entry.code !== ''))
      const same =
        priorities.length === entries.length &&
        priorities.every((entry, index) => entry.code === entries[index]?.code && entry.priority === entries[index]?.priority)
      if (same) continue
      await this.execute(sql`DELETE FROM ${sql.identifier(table)} WHERE "_parent_id" = ${parent}`)
      for (const [index, { code, priority }] of priorities.entries()) {
        const order = index + 1
        await this.execute(
          versions
            ? sql`INSERT INTO ${sql.identifier(table)} ("_order", "_parent_id", "naf_code", "priority", "_uuid")
                VALUES (${order}, ${parent}, ${code}, ${priority}, ${Naf2025DataMigration.payloadId()})`
            : sql`INSERT INTO ${sql.identifier(table)} ("_order", "_parent_id", "id", "naf_code", "priority")
                VALUES (${order}, ${parent}, ${Naf2025DataMigration.payloadId()}, ${code}, ${priority})`,
        )
      }
      changed += 1
    }
    return changed
  }

  /**
   * The canonical store lives in the same database; absent before its first
   * write. A row whose JSON cannot be read is left as it is and reported: the
   * migration runs when the production starts, one bad row must not stop it
   * (the store reports such a row as dropped when it reads it).
   */
  private async convertCanonical(table: string, convert: (data: Row) => Row | null, unreadable: string[]): Promise<number> {
    const exists = await this.execute(sql`SELECT to_regclass(${`canonical.${table}`}) AS name`)
    if (!exists.rows[0]?.['name']) return 0
    const { rows } = await this.execute(sql.raw(`SELECT "canonical_id" AS id, "data" FROM "canonical"."${table}"`))
    let changed = 0
    for (const row of rows) {
      const data = Naf2025DataMigration.parseObject(row['data'])
      if (!data) {
        unreadable.push(`${table}:${String(row['id'])}`)
        continue
      }
      const next = convert(data)
      if (!next || JSON.stringify(next) === JSON.stringify(data)) continue
      await this.execute(
        sql`UPDATE "canonical".${sql.identifier(table)} SET "data" = ${JSON.stringify(next)} WHERE "canonical_id" = ${String(row['id'])}`,
      )
      changed += 1
    }
    return changed
  }

  private async execute(query: SQL): Promise<{ rows: Row[]; rowCount?: number | null }> {
    return (await this.db.execute(query)) as unknown as { rows: Row[]; rowCount?: number | null }
  }

  private static parseObject(raw: unknown): Row | undefined {
    try {
      const value: unknown = JSON.parse(String(raw))
      return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : undefined
    } catch {
      return undefined
    }
  }

  /** Same shape as the ids Payload gives array rows (24 hex characters). */
  private static payloadId(): string {
    return randomBytes(12).toString('hex')
  }
}
