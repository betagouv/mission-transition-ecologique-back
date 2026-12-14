import correspondence from './data/nafrev2-naf2025.json'
import type { NafCorrespondence, NafCorrespondenceData } from './naf-data.types'
import { Naf2025Nomenclature } from './Naf2025Nomenclature'
import { NafRev2Nomenclature } from './NafRev2Nomenclature'

const DATA: NafCorrespondenceData = correspondence as NafCorrespondenceData

/**
 * Converts upstream NAF rév. 2 codes to NAF 2025 at a coarse grain (ADR 0017):
 * sections follow the majority rule, a finer code is kept only when it names
 * the same activities in NAF 2025 (`55`, `55.3`, `86.1`). Any other code is
 * not converted: activities moving between codes are not followed. Applied
 * once, at the upstream boundary: a code already in NAF 2025 must never go
 * through it again (`K` would become `L`).
 */
export class NafRev2ToNaf2025Converter {
  /**
   * Each NAF 2025 section comes from the NAF rév. 2 section that gives it the
   * most subclasses: section J is cut in two, the following letters shift by one.
   */
  static readonly SECTION_MAP: Readonly<Record<string, readonly string[]>> = {
    A: ['A'],
    B: ['B'],
    C: ['C'],
    D: ['D'],
    E: ['E'],
    F: ['F'],
    G: ['G'],
    H: ['H'],
    I: ['I'],
    J: ['J', 'K'],
    K: ['L'],
    L: ['M'],
    M: ['N'],
    N: ['O'],
    O: ['P'],
    P: ['Q'],
    Q: ['R'],
    R: ['S'],
    S: ['T'],
    T: ['U'],
    U: ['V'],
  }

  /** A division, group, class or subclass: `55`, `55.3`, `55.30`, `55.30Z`. */
  private static readonly CODE_PATTERN = /^\d{2}(\.\d(\d[A-Z]?)?)?$/

  static rows(): readonly NafCorrespondence[] {
    return DATA.rows
  }

  /** NAF 2025 sections of a NAF rév. 2 section list, deduped, in nomenclature order. */
  static convertSections(sections: readonly string[]): string[] {
    return Naf2025Nomenclature.sortSections(sections.flatMap((section) => this.SECTION_MAP[section] ?? []))
  }

  /**
   * The NAF 2025 codes of a NAF rév. 2 section or code, or `undefined` when it
   * has no coarse-grained equivalent: an unknown section, a string that is not
   * a NAF rév. 2 code (`6`, `04`), or a code whose activities do not all stay
   * under the same NAF 2025 code (`45`, `01.11Z`).
   */
  static convert(code: string): string[] | undefined {
    if (/^[A-Z]$/.test(code)) return NafRev2Nomenclature.isSection(code) ? [...(this.SECTION_MAP[code] ?? [])] : undefined
    return this.isUnchanged(code) ? [code] : undefined
  }

  /**
   * A list of codes, deduped: sections first in nomenclature order, then the
   * other codes sorted. A code {@link convert} cannot handle is kept as is, for
   * the validation to refuse it rather than lose it silently (upstream lists
   * hold sections only).
   */
  static convertCodes(codes: readonly string[]): string[] {
    const converted = new Set(codes.flatMap((code) => this.convert(code) ?? [code]))
    const sections = [...converted].filter((code) => /^[A-Z]$/.test(code))
    const known = Naf2025Nomenclature.sortSections(sections)
    return [
      ...known,
      ...sections.filter((code) => !known.includes(code)),
      ...[...converted].filter((code) => !/^[A-Z]$/.test(code)).sort(),
    ]
  }

  /** Every NAF rév. 2 subclass under the code lands under the same code in NAF 2025. */
  private static isUnchanged(code: string): boolean {
    if (!this.CODE_PATTERN.test(code) || !Naf2025Nomenclature.exists(code)) return false
    const targets = DATA.rows.filter((row) => row.from.startsWith(code)).map((row) => row.to)
    return targets.length > 0 && targets.every((target) => target.startsWith(code))
  }
}
