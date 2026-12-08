import { Naf2025Nomenclature } from './Naf2025Nomenclature'
import { NafRev2Nomenclature } from './NafRev2Nomenclature'
import { NafRev2ToNaf2025Converter } from './NafRev2ToNaf2025Converter'

/** An activity (one line of the INSEE table) that changes side when a code list is converted. */
export interface NafActivityMove {
  from: string
  fromLabel: string
  fromSection: string
  to: string
  toLabel: string
  toSection: string
  /** Only part of the NAF rév. 2 subclass moves (`content` says which). */
  partial: boolean
  content: string
}

export interface NafChangeAnalysis {
  source: string[]
  converted: string[]
  /** Covered by the NAF rév. 2 codes, not by their NAF 2025 conversion. */
  lost: NafActivityMove[]
  /** Not covered by the NAF rév. 2 codes, covered by their NAF 2025 conversion. */
  gained: NafActivityMove[]
}

/**
 * What converting a list of NAF rév. 2 codes (eligible sections, sectors,
 * priority key) changes, activity by activity: the minority flows the majority
 * rule leaves out or brings in (ADR 0017).
 */
export class NafChangeAnalyzer {
  static analyze(codes: readonly string[]): NafChangeAnalysis {
    const converted = NafChangeAnalyzer.convert(codes)
    const lost: NafActivityMove[] = []
    const gained: NafActivityMove[] = []
    for (const row of NafRev2ToNaf2025Converter.rows()) {
      const wasCovered = codes.some((code) => NafChangeAnalyzer.coversRev2(code, row.from))
      const isCovered = converted.some((code) => NafChangeAnalyzer.covers2025(code, row.to))
      if (wasCovered === isCovered) continue
      const move: NafActivityMove = {
        from: row.from,
        fromLabel: row.fromLabel,
        fromSection: NafRev2Nomenclature.sectionOf(row.from) ?? '',
        to: row.to,
        toLabel: row.toLabel,
        toSection: Naf2025Nomenclature.sectionOf(row.to) ?? '',
        partial: row.kind === 'multiple',
        content: row.content,
      }
      ;(wasCovered ? lost : gained).push(move)
    }
    return { source: [...codes], converted, lost, gained }
  }

  private static convert(codes: readonly string[]): string[] {
    const converted = new Set(codes.flatMap((code) => NafRev2ToNaf2025Converter.convert(code).codes))
    const sections = Naf2025Nomenclature.sortSections(converted)
    return [...sections, ...[...converted].filter((code) => !sections.includes(code)).sort()]
  }

  private static coversRev2(code: string, subclass: string): boolean {
    return /^[A-Z]$/.test(code) ? NafRev2Nomenclature.sectionOf(subclass) === code : subclass.startsWith(code)
  }

  private static covers2025(code: string, subclass: string): boolean {
    return /^[A-Z]$/.test(code) ? Naf2025Nomenclature.sectionOf(subclass) === code : subclass.startsWith(code)
  }
}
