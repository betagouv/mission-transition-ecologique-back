import type { CanonicalProgram } from '@tee-backoffice/canonical'
import { AgirVocabulary } from './AgirVocabulary'

/**
 * Aids never sent to AGIR (ADR 0016): ADEME financing aids, active or archived.
 * The contact operator must be ADEME (co-funders are ignored) and `types_aides`
 * must contain `financement`, which covers both « Financement » and
 * « Financement-étude ». Other ADEME aids (studies, trainings) and every other
 * operator's aids are sent. Matching is on the name, the pivot carrying no
 * reliable SIREN.
 */
export class AgirExclusionPolicy {
  static isExcluded(program: CanonicalProgram): boolean {
    return (
      AgirExclusionPolicy.normalize(program.operateurContact.nom) === AgirVocabulary.OPERATEUR_EXCLU &&
      program.data.types_aides.includes('financement')
    )
  }

  private static normalize(name: string): string {
    return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  }
}
