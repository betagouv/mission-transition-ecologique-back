// @vitest-environment node
import type { Payload } from 'payload'
import { createLocalReq, getPayload } from 'payload'
import config from '@payload-config'
import { describe, it, beforeAll, expect } from 'vitest'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import type { CanonicalProgramRepository } from '@tee-backoffice/canonical'
import type { AdemePivot, ListeDispositif, TeeRecord } from '@tee-backoffice/format-adapters'
import { agirProgramEndpoints } from '@/endpoints/agir/agirProgramEndpoints'
import { ProgramsSync } from '@/scripts/sync/programs/ProgramsSync'
import { getCanonicalProgramRepository } from '@/services/canonical/canonicalRepository'
import { ProgramExpiry } from '@/services/upstream-sync/ProgramExpiry'

const fixtures = JSON.parse(
  readFileSync(fileURLToPath(new URL('../fixtures/programs.json', import.meta.url)), 'utf-8'),
) as TeeRecord[]

const ADEME_FINANCING = 'booster-eco-energie-tertiaire'
const ADEME_FINANCED_STUDY = 'audit-energetique-en-industrie'
const ADEME_ARCHIVED_FINANCING = 'agir-financement-archive'
// Both past their end date on 2026-11-24: the ADEME study is archived by the sync, the
// other operator's aid stays published because it is temporarily unavailable.
const EXPIRED_OTHER_OPERATOR = 'accelerateur-decarbonation'
const EXPIRED_ADEME_STUDY = 'baisse-les-watts'
// Financing, financed study and study: excluded whatever their type (ADR 0016, revised 2026-12-14).
const ADEME_AIDS = [ADEME_FINANCING, ADEME_FINANCED_STUDY, ADEME_ARCHIVED_FINANCING, EXPIRED_ADEME_STUDY]
// A Bpifrance training: trainings are excluded whoever the operator (ADR 0016, revised 2026-12-29).
const OTHER_OPERATOR_TRAINING = 'communaute-coq-vert'

let payload: Payload
let canonical: CanonicalProgramRepository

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

describe('AGIR program endpoints: ADEME aids and trainings excluded', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const booster = fixtures.find((record) => record.id === ADEME_FINANCING)
    if (!booster) throw new Error(`fixture ${ADEME_FINANCING} missing`)
    const archived: TeeRecord = {
      ...booster,
      id: ADEME_ARCHIVED_FINANCING,
      titre: 'Financement archivé',
      'aide archivée': 'oui',
    }
    await new ProgramsSync(payload, [...fixtures, archived], undefined, {
      expiry: new ProgramExpiry('2026-11-24'),
    }).run()
    canonical = await getCanonicalProgramRepository(payload.logger)
  }, 120_000)

  it('never lists an ADEME aid, whatever its type, active or archived', async () => {
    const slugs = (await index()).map((entry) => entry.idDispositif)

    for (const slug of ADEME_AIDS) {
      expect(slugs).not.toContain(slug)
    }
  })

  it('answers 404 on detail and pivot for an ADEME aid', async () => {
    for (const slug of ADEME_AIDS) {
      expect((await detail(slug)).status).toBe(404)
      expect((await pivot(slug)).status).toBe(404)
    }
  })

  it('neither lists nor serves a training of another operator, published and stored', async () => {
    const stored = await canonical.findBySlug(OTHER_OPERATOR_TRAINING)
    expect(stored?.statutEdition).toBe('pret_prod')
    expect(stored?.data.types_aides).toEqual(['formation'])

    expect((await index()).map((entry) => entry.idDispositif)).not.toContain(OTHER_OPERATOR_TRAINING)
    expect((await detail(OTHER_OPERATOR_TRAINING)).status).toBe(404)
    expect((await pivot(OTHER_OPERATOR_TRAINING)).status).toBe(404)
  })

  it('sends an expired aid of another operator', async () => {
    const slugs = (await index()).map((entry) => entry.idDispositif)
    expect(slugs).toContain(EXPIRED_OTHER_OPERATOR)

    const response = await pivot(EXPIRED_OTHER_OPERATOR)
    const body = (await response.json()) as AdemePivot
    expect(response.status).toBe(200)
    expect(body.date_cloture).toBe('2025-12-31')
    expect((await detail(EXPIRED_OTHER_OPERATOR)).status).toBe(200)
  })

  it('archives the expired ADEME study, kept in the store but not sent', async () => {
    expect((await canonical.findBySlug(EXPIRED_ADEME_STUDY))?.statutDispositif).toBe('archive')
  })

  it('stores a financed study with its funding amount', async () => {
    const stored = await canonical.findBySlug(ADEME_FINANCED_STUDY)

    expect(stored?.data.types_aides).toEqual(['financement', 'etude'])
    expect(stored?.toJSON().montant?.type).toBe('Montant du financement')
  })

  it('archives the program upstream marks as archived', async () => {
    const { docs } = await payload.find({
      collection: 'programs',
      where: { slug: { equals: ADEME_ARCHIVED_FINANCING } },
      draft: true,
    })
    expect(docs[0]?.workflowStatus).toBe('archive')
  })
})
