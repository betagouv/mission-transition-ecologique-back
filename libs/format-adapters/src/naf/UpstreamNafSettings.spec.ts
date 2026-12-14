import { UpstreamNafSettings } from './UpstreamNafSettings'

describe('UpstreamNafSettings', () => {
  it('déclare l’amont en NAF rév. 2 par défaut', () => {
    expect(UpstreamNafSettings.fromEnv({}).nomenclature).toBe('naf-rev2')
    expect(UpstreamNafSettings.fromEnv({ TEE_UPSTREAM_NAF_NOMENCLATURE: ' ' }).convertsFromNafRev2()).toBe(true)
  })

  it('lit la NAF 2025, sans conversion', () => {
    const settings = UpstreamNafSettings.fromEnv({ TEE_UPSTREAM_NAF_NOMENCLATURE: ' NAF-2025 ' })
    expect(settings.nomenclature).toBe('naf-2025')
    expect(settings.convertsFromNafRev2()).toBe(false)
  })

  it('refuse une valeur inconnue plutôt que de deviner', () => {
    expect(() => UpstreamNafSettings.fromEnv({ TEE_UPSTREAM_NAF_NOMENCLATURE: '2025' })).toThrow(
      'TEE_UPSTREAM_NAF_NOMENCLATURE invalide',
    )
  })
})
