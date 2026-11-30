// @vitest-environment node
import type { Payload } from 'payload'
import { createLocalReq, getPayload } from 'payload'
import config from '@payload-config'
import { describe, it, beforeAll, expect } from 'vitest'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import type { AdemePivot, ListeDispositif, TeeRecord } from '@tee-backoffice/format-adapters'
import { agirProgramEndpoints } from '@/endpoints/agir/agirProgramEndpoints'
import { ProgramsSync } from '@/scripts/sync/programs/ProgramsSync'
import { ProgramExpiry } from '@/services/upstream-sync/ProgramExpiry'

const fixtures = JSON.parse(
  readFileSync(fileURLToPath(new URL('../fixtures/programs.json', import.meta.url)), 'utf-8'),
) as TeeRecord[]

const FINANCING = 'booster-eco-energie-tertiaire'
const FINANCED_STUDY = 'audit-energetique-en-industrie'
const PLAIN_STUDY = 'baisse-les-watts'
const OTHER_OPERATOR = 'accelerateur-decarbonation'
const EXPIRED_FINANCED_STUDY = 'amo-chaufferie-biomasse'
const ARCHIVED = 'agir-financement-archive'

let payload: Payload

const call = async (path: string, routeParams: Record<string, string> = {}): Promise<Response> => {
  const endpoint = agirProgramEndpoints.find((candidate) => candidate.path === path)
  if (!endpoint) throw new Error(`no endpoint for ${path}`)
  const req = await createLocalReq(
    { req: { headers: new Headers({ 'x-forwarded-host': 'agir.test', 'x-forwarded-proto': 'https' }), routeParams } },
    payload,
  )
  return endpoint.handler(req)
}
const index = async () => (await (await call('/agir/programs')).json()) as ListeDispositif[]
const detail = (slug: string) => call('/agir/programs/:slug/detail', { slug })
const pivot = (slug: string) => call('/agir/programs/:slug/pivot', { slug })

describe('AGIR program endpoints: ADEME financing scope', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const booster = fixtures.find((record) => record.id === FINANCING)
    if (!booster) throw new Error(`fixture ${FINANCING} missing`)
    const archived: TeeRecord = { ...booster, id: ARCHIVED, titre: 'Financement archivé', 'aide archivée': 'oui' }
    await new ProgramsSync(payload, [...fixtures, archived], undefined, {
      expiry: new ProgramExpiry('2026-11-24'),
    }).run()
  }, 120_000)

  it('lists ADEME financings and financed studies only', async () => {
    const slugs = (await index()).map((entry) => entry.idDispositif)

    expect(slugs).toEqual(expect.arrayContaining([FINANCING, FINANCED_STUDY]))
    for (const slug of [PLAIN_STUDY, OTHER_OPERATOR, EXPIRED_FINANCED_STUDY, ARCHIVED]) {
      expect(slugs).not.toContain(slug)
    }
  })

  it('serves a financed study with its funding amount', async () => {
    const response = await pivot(FINANCED_STUDY)
    const body = (await response.json()) as AdemePivot

    expect(response.status).toBe(200)
    expect(body.types_aides).toEqual(['financement', 'etude'])
    expect(body.montant?.type).toBe('Montant du financement')
    expect((await detail(FINANCED_STUDY)).status).toBe(200)
  })

  it('answers 404 on detail and pivot for a program out of the scope', async () => {
    for (const slug of [PLAIN_STUDY, OTHER_OPERATOR, ARCHIVED]) {
      expect((await detail(slug)).status).toBe(404)
      expect((await pivot(slug)).status).toBe(404)
    }
  })

  it('archives the program upstream marks as archived', async () => {
    const { docs } = await payload.find({ collection: 'programs', where: { slug: { equals: ARCHIVED } }, draft: true })
    expect(docs[0]?.workflowStatus).toBe('archive')
  })
})
