export type UpstreamNafNomenclature = 'naf-rev2' | 'naf-2025'

/**
 * Nomenclature the upstream files (`programs.json`, `projects.json`) publish
 * their NAF codes in (ADR 0017). NAF rév. 2 unless `TEE_UPSTREAM_NAF_NOMENCLATURE`
 * says `naf-2025`: the import converts only rév. 2 codes, so declaring the
 * switch the day upstream moves to NAF 2025 prevents a double conversion
 * (`K` → `L` → `M`). The pivot carries no nomenclature marker: past the import,
 * every code is NAF 2025.
 */
export class UpstreamNafSettings {
  static readonly ENV_VAR = 'TEE_UPSTREAM_NAF_NOMENCLATURE'
  private static readonly VALUES: readonly UpstreamNafNomenclature[] = ['naf-rev2', 'naf-2025']

  private constructor(readonly nomenclature: UpstreamNafNomenclature) {}

  static nafRev2(): UpstreamNafSettings {
    return new UpstreamNafSettings('naf-rev2')
  }

  static naf2025(): UpstreamNafSettings {
    return new UpstreamNafSettings('naf-2025')
  }

  /** Empty or absent: NAF rév. 2. Any other value than the two expected fails loudly. */
  static fromEnv(env: NodeJS.ProcessEnv = process.env): UpstreamNafSettings {
    const value = env[UpstreamNafSettings.ENV_VAR]?.trim().toLowerCase()
    if (!value) return UpstreamNafSettings.nafRev2()
    const nomenclature = UpstreamNafSettings.VALUES.find((candidate) => candidate === value)
    if (!nomenclature) {
      throw new Error(
        `${UpstreamNafSettings.ENV_VAR} invalide (« ${value} ») : valeurs attendues ${UpstreamNafSettings.VALUES.join(' ou ')}.`,
      )
    }
    return new UpstreamNafSettings(nomenclature)
  }

  /** Whether upstream codes must go through the NAF rév. 2 → NAF 2025 conversion. */
  convertsFromNafRev2(): boolean {
    return this.nomenclature === 'naf-rev2'
  }
}
