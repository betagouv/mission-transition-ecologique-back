import type { CanonicalProgram } from '@tee-backoffice/canonical'
import { AgirVocabulary } from './AgirVocabulary'

/**
 * AGIR scope (ADR 0016): ADEME financing aids only. The contact operator must be
 * ADEME (co-funders are ignored) and `types_aides` must contain `financement`,
 * which covers both « Financement » and « Financement-étude ». Matching is on the
 * name, the pivot carrying no reliable SIREN.
 */
export class AgirPerimetrePolicy {
  static isInPerimetre(program: CanonicalProgram): boolean {
    return (
      AgirPerimetrePolicy.normalize(program.operateurContact.nom) === AgirVocabulary.OPERATEUR_PERIMETRE &&
      program.data.types_aides.includes('financement')
    )
  }

  private static normalize(name: string): string {
    return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  }
}
