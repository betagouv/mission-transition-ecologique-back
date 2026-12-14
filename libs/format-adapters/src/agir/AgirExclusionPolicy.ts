import type { CanonicalProgram } from '@tee-backoffice/canonical'
import { AgirVocabulary } from './AgirVocabulary'

/**
 * Aids never sent to AGIR (ADR 0016, revised 2026-12-14): every aid whose
 * contact operator is ADEME, whatever its aid type, active or archived.
 * Co-funders are ignored: another operator's aid co-funded by ADEME is sent.
 * Matching is on the name, the pivot carrying no reliable SIREN.
 */
export class AgirExclusionPolicy {
  static isExcluded(program: CanonicalProgram): boolean {
    return AgirExclusionPolicy.normalize(program.operateurContact.nom) === AgirVocabulary.OPERATEUR_EXCLU
  }

  private static normalize(name: string): string {
    return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  }
}
