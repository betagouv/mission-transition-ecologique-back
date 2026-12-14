import { NafRev2ToNaf2025Converter } from './NafRev2ToNaf2025Converter'

export interface NafSectorPriority {
  code: string
  priority: number
}

/**
 * Converts sector priorities keyed by NAF rév. 2 sections or codes to NAF 2025
 * at a coarse grain (ADR 0017): J gives its priority to J and K, the other keys
 * are renamed or kept. A key with no coarse-grained equivalent is left out and
 * returned in `unconverted`, for the import to report it. Sorted by code.
 */
export class NafSectorPriorityConverter {
  static convert(priorities: readonly NafSectorPriority[]): { priorities: NafSectorPriority[]; unconverted: string[] } {
    const byCode = new Map<string, number>()
    const unconverted: string[] = []
    for (const { code: source, priority } of priorities) {
      const codes = NafRev2ToNaf2025Converter.convert(source)
      if (!codes) unconverted.push(source)
      // The majority rule is one to one but for J → J + K: two keys never land on the same code.
      for (const code of codes ?? []) byCode.set(code, priority)
    }
    return {
      priorities: [...byCode.keys()].sort().map((code) => ({ code, priority: byCode.get(code) ?? 0 })),
      unconverted,
    }
  }
}
