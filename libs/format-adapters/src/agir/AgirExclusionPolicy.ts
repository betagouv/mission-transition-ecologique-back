import type { CanonicalProgram } from '@tee-backoffice/canonical'
import { AgirVocabulary } from './AgirVocabulary'

/**
 * Aids never sent to AGIR (ADR 0016), active or archived:
 * - every aid whose contact operator is ADEME, whatever its aid type (revised
 *   2026-12-14). Co-funders are ignored: another operator's aid co-funded by
 *   ADEME is sent. Matching is on the name, the pivot carrying no reliable SIREN;
 * - every aid whose `types_aides` contains `formation`, whoever the operator,
 *   even combined with another type (revised 2026-12-29).
 */
export class AgirExclusionPolicy {
  static isExcluded(program: CanonicalProgram): boolean {
    return AgirExclusionPolicy.isAdemeAid(program) || AgirExclusionPolicy.hasExcludedType(program)
  }

  private static isAdemeAid(program: CanonicalProgram): boolean {
    return AgirExclusionPolicy.normalize(program.operateurContact.nom) === AgirVocabulary.OPERATEUR_EXCLU
  }

  private static hasExcludedType(program: CanonicalProgram): boolean {
    return program.data.types_aides.some((type) => AgirVocabulary.TYPES_AIDES_EXCLUS.includes(type))
  }

  private static normalize(name: string): string {
    return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  }
}
