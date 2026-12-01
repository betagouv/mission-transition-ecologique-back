// @vitest-environment node
import type { Payload } from 'payload'
import { getPayload } from 'payload'
import config from '@payload-config'
import { describe, it, beforeAll, expect } from 'vitest'
import { resolve } from 'path'
import { fileURLToPath } from 'url'
import type { Program, User } from '../../payload-types'
import { ProgramsSync } from '@/scripts/sync/programs/ProgramsSync'

const programsFixture = resolve(fileURLToPath(new URL('../fixtures', import.meta.url)), 'programs.json')
const NEVER_PUBLISHED = 'Seul un document déjà publié peut passer'

let payload: Payload
let superAdmin: User
let published: Program[]

const createDraft = async (slug: string): Promise<Program> =>
  payload.create({
    collection: 'programs',
    data: { title: `Brouillon ${slug}`, slug },
    draft: true,
    user: superAdmin,
  })

const updateAsSuperAdmin = (id: number, data: Partial<Program>) =>
  payload.update({ collection: 'programs', id, data, user: superAdmin })

describe('archive and remplace require a published version, super-admin included', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await ProgramsSync.fromFile(payload, programsFixture).run()
    superAdmin = await payload.create({
      collection: 'users',
      data: { email: 'published-only@tee.test', password: 'published-only@tee.test', role: 'super-admin' },
    })
    published = (
      await payload.find({ collection: 'programs', where: { workflowStatus: { equals: 'publie' } }, limit: 3, depth: 0 })
    ).docs
    expect(published).toHaveLength(3)
  }, 60_000)

  it('refuses to archive a draft never published', async () => {
    const draft = await createDraft('brouillon-a-archiver')
    await expect(updateAsSuperAdmin(draft.id, { workflowStatus: 'archive' })).rejects.toThrow(NEVER_PUBLISHED)
  })

  it('refuses to replace a draft never published', async () => {
    const draft = await createDraft('brouillon-a-remplacer')
    await expect(
      updateAsSuperAdmin(draft.id, { workflowStatus: 'remplace', replacedBy: published[0]!.id }),
    ).rejects.toThrow(NEVER_PUBLISHED)
  })

  it('refuses to create a program directly archived or replaced', async () => {
    for (const workflowStatus of ['archive', 'remplace'] as const) {
      await expect(
        payload.create({
          collection: 'programs',
          data: { title: 'Créé archivé', slug: `cree-${workflowStatus}`, workflowStatus, replacedBy: published[0]!.id },
          draft: true,
          user: superAdmin,
        }),
      ).rejects.toThrow(NEVER_PUBLISHED)
    }
  })

  it('archives a published program', async () => {
    const archived = await updateAsSuperAdmin(published[1]!.id, { workflowStatus: 'archive' })
    expect(archived.workflowStatus).toBe('archive')
  })

  it('replaces a published program being rewritten as a draft', async () => {
    const program = published[2]!
    await updateAsSuperAdmin(program.id, { workflowStatus: 'en-cours-modification' })

    const replaced = await updateAsSuperAdmin(program.id, { workflowStatus: 'remplace', replacedBy: published[0]!.id })
    expect(replaced.workflowStatus).toBe('remplace')
  })
})
