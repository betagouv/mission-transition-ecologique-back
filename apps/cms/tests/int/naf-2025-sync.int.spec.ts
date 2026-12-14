// @vitest-environment node
import type { Payload } from 'payload'
import { getPayload } from 'payload'
import config from '@payload-config'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { fileURLToPath } from 'url'
import { teeProjectsSchema, type TeeProject, type TeeRecord } from '@tee-backoffice/format-adapters'
import { GeographicAreasSeed } from '@/scripts/seed/geographic-areas'
import { UpstreamSnapshot } from '@/scripts/sync/UpstreamSnapshot'
import { UpstreamSync, type UpstreamSyncReport } from '@/scripts/sync/UpstreamSync'
import { ProgramExpiry } from '@/services/upstream-sync/ProgramExpiry'

const fixturesDir = fileURLToPath(new URL('../fixtures', import.meta.url))

const PROGRAM = 'naf-sync-prog'
const PROJECT = 'naf-sync-proj'

// Other test files seed the same database: only this file's documents may be cancelled.
const scope = { programs: { slug: { like: 'naf-sync-prog' } }, projects: { slug: { like: 'naf-sync-proj' } } }

const sourcePrograms = JSON.parse(readFileSync(resolve(fixturesDir, 'programs.json'), 'utf-8')) as TeeRecord[]
const sourceProjects = teeProjectsSchema.parse(JSON.parse(readFileSync(resolve(fixturesDir, 'projects.json'), 'utf-8')))

const programRecord = (): TeeRecord => {
  const record = sourcePrograms.find((entry) => entry['id'] === 'baisse-les-watts')
  if (!record) throw new Error('no program fixture baisse-les-watts')
  const eligibilityData = record['eligibilityData'] as { company: Record<string, unknown> }
  return {
    ...record,
    id: PROGRAM,
    // NAF rév. 2: Q (health) shifts to R, J splits into J + K, U becomes the new V.
    eligibilityData: { ...eligibilityData, company: { ...eligibilityData.company, allowedNafSections: ['Q', 'J', 'U'] } },
  }
}

const projectRecord = (): TeeProject => {
  const record = sourceProjects.find((entry) => entry.slug === 'fixture-projet-plan-energie')
  if (!record) throw new Error('no project fixture fixture-projet-plan-energie')
  return {
    ...record,
    id: 990,
    slug: PROJECT,
    image: undefined,
    linkedProjects: [],
    programs: [PROGRAM],
    sectors: ['J', 'Q', 'U'],
    priority: { default: 40, J: 3, Q: 2, U: 4, '55.3': 1, '45': 5 },
  }
}

let payload: Payload
let report: UpstreamSyncReport

describe('NAF rév. 2 upstream through the Payload sync', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await new GeographicAreasSeed(payload).run()
    await payload.delete({ collection: 'projects', where: scope.projects })
    await payload.delete({ collection: 'programs', where: scope.programs })

    report = await new UpstreamSync(payload, new UpstreamSnapshot([programRecord()], [projectRecord()], [], null), {
      scope,
      reconcile: false,
      expiry: new ProgramExpiry('2026-01-01'),
    }).run()
  }, 120_000)

  // Other files pick programs from the shared database by position: leave none behind.
  afterAll(async () => {
    await payload.delete({ collection: 'projects', where: scope.projects })
    await payload.delete({ collection: 'programs', where: scope.programs })
  })

  it('writes the program sections in NAF 2025', async () => {
    expect(report.errors).toBe(0)
    const { docs } = await payload.find({ collection: 'programs', where: { slug: { equals: PROGRAM } }, depth: 0 })
    expect(docs[0]).toMatchObject({ activitySector: 'naf-sections', nafSections: ['J', 'K', 'R', 'V'] })
  })

  it('writes the project sectors and priorities in NAF 2025, a key with no equivalent left out', async () => {
    const { docs } = await payload.find({ collection: 'projects', where: { slug: { equals: PROJECT } }, depth: 0 })
    expect(docs[0]?.sectors).toEqual(['J', 'K', 'R', 'V'])
    expect(docs[0]?.sectorPriorities?.map(({ nafCode, priority }) => [nafCode, priority])).toEqual([
      ['55.3', 1],
      ['J', 3],
      ['K', 3],
      ['R', 2],
      ['V', 4],
    ])
  })
})
