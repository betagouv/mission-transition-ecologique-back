import { afterEach, describe, expect, it, vi } from 'vitest'
import { Config } from '@/config/Config'

describe('Config.upstreamNaf', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('déclare l’amont en NAF rév. 2 sans variable : l’import convertit', () => {
    vi.stubEnv('TEE_UPSTREAM_NAF_NOMENCLATURE', '')
    expect(Config.upstreamNaf().convertsFromNafRev2()).toBe(true)
  })

  it('suit la variable quand l’amont a basculé en NAF 2025', () => {
    vi.stubEnv('TEE_UPSTREAM_NAF_NOMENCLATURE', 'naf-2025')
    expect(Config.upstreamNaf().convertsFromNafRev2()).toBe(false)
  })
})
