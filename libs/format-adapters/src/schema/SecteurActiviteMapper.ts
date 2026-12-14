import type { CanonicalProgramData } from '@tee-backoffice/canonical'
import { NafSectionResolver } from '../shared/NafSectionResolver'
import { SchemaVocabulary } from './SchemaVocabulary'

type Eligibilite = CanonicalProgramData['eligibilite']

/**
 * Projects the canonical NAF targeting to the Etalab sector columns:
 * `ciblage_naf`/`ciblage_naf_exclusions` (raw codes) and the coarse
 * `ciblage_secteur_activite` labels (required for the entreprise schema).
 *
 * The canonical mostly carries NAF codes, not the loose sector labels the schema
 * asks for, so labels are derived from NAF sections; no restriction at all means
 * « tous secteurs d'activité ». ⚠️ granularité des libellés à confirmer.
 * Codes are NAF 2025; section V is held back from the Etalab NAF columns
 * (`SchemaVocabulary.ETALAB_UNSUPPORTED_NAF_SECTIONS`).
 */
export class SecteurActiviteMapper {
  /** Food/beverage NAF divisions, surfaced as the distinct `IAA` label. */
  private static readonly IAA_DIVISIONS = /^(10|11)/

  static toCiblageSecteur(eligibilite: Eligibilite): string {
    const inclusions = SecteurActiviteMapper.inclusions(eligibilite)
    if (inclusions.length === 0) return SchemaVocabulary.SECTEUR_TOUS

    const labels = new Set<string>()
    if (inclusions.some((code) => SecteurActiviteMapper.IAA_DIVISIONS.test(code))) {
      labels.add(SchemaVocabulary.SECTEUR_IAA)
    }
    for (const section of NafSectionResolver.sectionsOf(inclusions)) {
      const label = SchemaVocabulary.SECTEUR_PAR_SECTION[section]
      if (label) labels.add(label)
    }

    if (labels.size === 0) return SchemaVocabulary.SECTEUR_TOUS
    return [...labels].join(SchemaVocabulary.PIPE)
  }

  static toCiblageNaf(eligibilite: Eligibilite): string | undefined {
    return SecteurActiviteMapper.etalabCodes(SecteurActiviteMapper.inclusions(eligibilite))
  }

  static toCiblageNafExclusions(eligibilite: Eligibilite): string | undefined {
    return SecteurActiviteMapper.etalabCodes(eligibilite?.secteur_activite?.structure?.exclusions ?? [])
  }

  /** Pipe-joined codes the Etalab pattern accepts, `undefined` if none is left. */
  private static etalabCodes(codes: readonly string[]): string | undefined {
    const accepted = codes.filter((code) => !SchemaVocabulary.ETALAB_UNSUPPORTED_NAF_SECTIONS.includes(code))
    return accepted.length === 0 ? undefined : accepted.join(SchemaVocabulary.PIPE)
  }

  private static inclusions(eligibilite: Eligibilite): readonly string[] {
    return eligibilite?.secteur_activite?.structure?.inclusions ?? []
  }
}
