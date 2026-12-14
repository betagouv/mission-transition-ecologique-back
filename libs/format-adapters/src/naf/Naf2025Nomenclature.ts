import naf2025 from './data/naf2025.json'
import type { Naf2025Data } from './naf-data.types'

const DATA: Naf2025Data = naf2025

/**
 * NAF 2025 (NACE rév. 2.1), the nomenclature the back-office uses everywhere.
 * Backed by the versioned INSEE structure (`data/naf2025.json`, `pnpm data:naf`).
 * Codes are written as INSEE does: `K`, `62`, `62.1`, `62.10`, `62.10Y`.
 */
export class Naf2025Nomenclature {
  private static readonly codes = new Set(
    [...DATA.sections, ...DATA.divisions, ...DATA.groups, ...DATA.classes, ...DATA.subclasses].map((entry) => entry.code),
  )
  private static readonly sectionByDivision = new Map(DATA.divisions.map((division) => [division.code, division.section]))

  static exists(code: string): boolean {
    return Naf2025Nomenclature.codes.has(code)
  }

  /** Section of a code at any level, or `undefined` for a code outside NAF 2025. */
  static sectionOf(code: string): string | undefined {
    if (/^[A-Z]$/.test(code)) return Naf2025Nomenclature.exists(code) ? code : undefined
    return Naf2025Nomenclature.sectionByDivision.get(code.slice(0, 2))
  }

  /** Sorts and dedupes section letters in nomenclature order. */
  static sortSections(sections: Iterable<string>): string[] {
    const wanted = new Set(sections)
    return DATA.sections.map((section) => section.code).filter((code) => wanted.has(code))
  }
}
