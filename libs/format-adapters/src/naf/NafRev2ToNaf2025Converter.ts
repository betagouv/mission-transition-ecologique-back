import correspondence from './data/nafrev2-naf2025.json'
import type { NafCorrespondence, NafCorrespondenceData } from './naf-data.types'
import { Naf2025Nomenclature } from './Naf2025Nomenclature'
import { NafRev2Nomenclature } from './NafRev2Nomenclature'

const DATA: NafCorrespondenceData = correspondence as NafCorrespondenceData

/**
 * - `unchanged` : same code in NAF 2025 (`55.3`)
 * - `renamed` : one other code (`K` → `L`, `01.11Z` → `01.11Y`)
 * - `split` : several codes (`J` → `J` + `K`, `45.20A` → `95.31G` + `95.40Y`)
 * - `unknown` : not a NAF rév. 2 code
 */
export type NafConversionKind = 'unchanged' | 'renamed' | 'split' | 'unknown'

export interface NafConversion {
  source: string
  codes: string[]
  kind: NafConversionKind
}

/**
 * Converts NAF rév. 2 codes (upstream) to NAF 2025 with the INSEE table
 * (`data/nafrev2-naf2025.json`). Applied once, at the upstream boundary: a code
 * already in NAF 2025 must never go through it again (`K` would become `L`).
 */
export class NafRev2ToNaf2025Converter {
  /**
   * Sections follow the majority rule (ADR 0017): each NAF 2025 section comes
   * from the NAF rév. 2 section that gives it the most subclasses. Section J is
   * cut in two, the following letters shift by one. Activities that move to
   * another section (minority flows) are listed by the NAF 2025 change report.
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

  private static readonly targetsBySubclass = NafRev2ToNaf2025Converter.indexTargets(DATA.rows)

  static rows(): readonly NafCorrespondence[] {
    return DATA.rows
  }

  /** NAF 2025 sections of a NAF rév. 2 section list, deduped, in nomenclature order. */
  static convertSections(sections: readonly string[]): string[] {
    return Naf2025Nomenclature.sortSections(sections.flatMap((section) => this.SECTION_MAP[section] ?? []))
  }

  /**
   * A list of codes at any level, deduped: sections first in nomenclature
   * order, then the other codes sorted. An unknown code is kept as is, for the
   * validation to refuse it rather than lose it silently.
   */
  static convertCodes(codes: readonly string[]): string[] {
    const converted = new Set(
      codes.flatMap((code) => {
        const conversion = this.convert(code)
        return conversion.kind === 'unknown' ? [code] : conversion.codes
      }),
    )
    const sections = [...converted].filter((code) => /^[A-Z]$/.test(code))
    const known = Naf2025Nomenclature.sortSections(sections)
    return [...known, ...sections.filter((code) => !known.includes(code)), ...[...converted].filter((code) => !/^[A-Z]$/.test(code)).sort()]
  }

  /**
   * A code at any level. A division, group or class whose subclasses all land
   * under one NAF 2025 code of the same level becomes that code; otherwise it
   * becomes the exact NAF 2025 subclasses, never a wider prefix (`45` would
   * otherwise bring the whole of wholesale trade, `46`).
   */
  static convert(code: string): NafConversion {
    if (/^[A-Z]$/.test(code)) {
      const codes = [...(this.SECTION_MAP[code] ?? [])]
      return { source: code, codes, kind: this.kindOf(code, codes) }
    }
    const targets = this.targetsOf(code)
    if (targets.length === 0) return { source: code, codes: [], kind: 'unknown' }
    const sameLevel = [...new Set(targets.map((target) => target.slice(0, code.length)))]
    const codes = sameLevel.length === 1 && Naf2025Nomenclature.exists(sameLevel[0] ?? '') ? sameLevel : targets
    return { source: code, codes, kind: this.kindOf(code, codes) }
  }

  /**
   * For a field that holds one code: a split code becomes the narrowest NAF
   * 2025 code that covers all its targets (class, group, division, section).
   * `exact` is false when that code is wider than the source, or when no single
   * code covers the targets and the first one is kept.
   */
  static convertToSingle(code: string): { code: string; exact: boolean } | undefined {
    const conversion = this.convert(code)
    const [first] = conversion.codes
    if (first === undefined) return undefined
    if (conversion.codes.length === 1) return { code: first, exact: true }
    for (const length of [5, 4, 2]) {
      const prefixes = new Set(conversion.codes.map((target) => target.slice(0, length)))
      const [prefix] = prefixes
      if (prefixes.size === 1 && prefix && /\d$/.test(prefix) && Naf2025Nomenclature.exists(prefix)) {
        return { code: prefix, exact: false }
      }
    }
    const sections = new Set(conversion.codes.map((target) => Naf2025Nomenclature.sectionOf(target)))
    const [section] = sections
    if (sections.size === 1 && section) return { code: section, exact: false }
    return { code: first, exact: false }
  }

  /**
   * NAF 2025 subclasses a NAF rév. 2 code (division, group, class or subclass)
   * leads to. A string that is not a code at one of these levels (`6`, `55.`)
   * leads nowhere: matched as a bare prefix, `6` would bring every subclass of
   * divisions 60 to 69.
   */
  static targetsOf(code: string): string[] {
    if (!NafRev2ToNaf2025Converter.CODE_PATTERN.test(code)) return []
    const targets = new Set<string>()
    for (const [subclass, subclassTargets] of this.targetsBySubclass) {
      if (subclass.startsWith(code)) subclassTargets.forEach((target) => targets.add(target))
    }
    return [...targets].sort()
  }

  static isRev2Code(code: string): boolean {
    if (/^[A-Z]$/.test(code)) return NafRev2Nomenclature.isSection(code)
    return this.targetsOf(code).length > 0
  }

  private static kindOf(source: string, codes: readonly string[]): NafConversionKind {
    if (codes.length === 0) return 'unknown'
    if (codes.length > 1) return 'split'
    return codes[0] === source ? 'unchanged' : 'renamed'
  }

  private static indexTargets(rows: readonly NafCorrespondence[]): Map<string, string[]> {
    const index = new Map<string, string[]>()
    for (const row of rows) index.set(row.from, [...(index.get(row.from) ?? []), row.to])
    return index
  }
}
