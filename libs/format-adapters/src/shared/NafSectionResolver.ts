import type { NafCode } from '@tee-backoffice/canonical'
import { Naf2025Nomenclature } from '../naf/Naf2025Nomenclature'

/**
 * Reduces a NAF 2025 code (any level) to its section (letter A–V), to rebuild
 * section lists from the pivot's inclusion codes.
 */
export class NafSectionResolver {
  /** Section of a NAF 2025 code, or `undefined` if the code is not in NAF 2025. */
  static sectionOf(code: NafCode | string): string | undefined {
    return Naf2025Nomenclature.sectionOf(String(code))
  }

  /** Distinct sections, in nomenclature order, covered by a list of NAF 2025 codes. */
  static sectionsOf(codes: readonly (NafCode | string)[]): string[] {
    return Naf2025Nomenclature.sortSections(
      codes.map((code) => NafSectionResolver.sectionOf(code)).filter((section): section is string => section !== undefined),
    )
  }
}
