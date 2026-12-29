import type { Source, StatutProjet, TypeAide } from '@tee-backoffice/canonical'

/**
 * Centralized AGIR vocabulary: the exact display strings the AGIR consumer
 * expects. Kept in one place so they can be adjusted from a single file once
 * confirmed.
 *
 * ⚠️ Every value here is a PLACEHOLDER to confirm with AGIR (`etatDispositif`,
 * `typeDispositif`, `source`, `typeSecteur`…). The shapes are locked; only the
 * literal strings may change.
 */
export class AgirVocabulary {
  /** `source` mapping (lowercased). */
  static readonly SOURCE: Record<Source, 'tee' | 'ademe' | 'schema'> = {
    INTERNE: 'tee',
    ADEME: 'ademe',
    SCHEMA: 'schema',
  }

  /**
   * AGIR lifecycle status — shared by the index (`etatDispositif`), the detail
   * (`etatDispositif`) and the pivot (`statut`). Keyed by the exportable
   * `statut_dispositif`. Archived aids keep being transmitted (carried by
   * `date_cloture`, not a distinct status) so they collapse to `en_prod`.
   */
  static readonly ETAT = {
    valide: 'en_prod',
    temporairement_indisponible: 'temporairement_indisponible',
    remplace: 'remplace',
    archive: 'en_prod',
  } as const

  /** Normalized name of the contact operator whose aids AGIR never receives (ADR 0016). */
  static readonly OPERATEUR_EXCLU = 'ademe'

  /** Aid types AGIR never receives, whoever the operator, alone or combined with another type (ADR 0016). */
  static readonly TYPES_AIDES_EXCLUS: readonly TypeAide[] = ['formation']

  /**
   * AGIR lifecycle status of a project, shared by the index (`etatProjet`) and
   * the pivot (`statut`). Every stored project is published, hence no
   * unavailable state.
   */
  static readonly ETAT_PROJET = {
    valide: 'en_prod',
    remplace: 'remplace',
  } as const satisfies Record<StatutProjet, string>

  /** Separator used to join several aid types into `typeDispositif`. */
  static readonly TYPE_DISPOSITIF_SEPARATOR = ' | '

  /** `secteurGeographique.typeSecteur`, deduced from the COG level prefix. */
  static readonly TYPE_SECTEUR: Record<string, string> = {
    PAYS: 'National',
    REG: 'Régional',
    DEP: 'Départemental',
    ARR: 'Arrondissement',
    CAN: 'Cantonal',
    COM: 'Communal',
    OM: 'Outre-mer',
    EPCI: 'Intercommunal',
  }

  /** Regions (or overseas collectivities) listed together with departments. */
  static readonly TYPE_SECTEUR_REGIONAL_DEPARTEMENTAL = 'Régional et départemental'

  /** Fallback when the geographic level cannot be deduced (mixed or unknown). */
  static readonly TYPE_SECTEUR_INCONNU = 'Inconnu'
}
