import { NafRev2ToNaf2025Converter } from './NafRev2ToNaf2025Converter'

export interface NafSectorPriority {
  code: string
  priority: number
}

/** What the conversion of a priority list could not do one to one. */
export type NafSectorPriorityNote =
  | { kind: 'unknown'; source: string }
  | { kind: 'split'; source: string; codes: string[] }
  | { kind: 'collision'; code: string }

/**
 * Converts sector priorities keyed by NAF rév. 2 sections or codes to NAF 2025
 * (ADR 0017), for the upstream import and for the one-off database migration:
 * a code split in several NAF 2025 codes gives its priority to each, two codes
 * landing on the same NAF 2025 code keep the highest priority, an unknown code
 * is kept as is for the validation to refuse it. Sorted by code.
 */
export class NafSectorPriorityConverter {
  static convert(priorities: readonly NafSectorPriority[]): { priorities: NafSectorPriority[]; notes: NafSectorPriorityNote[] } {
    const byCode = new Map<string, number>()
    const notes: NafSectorPriorityNote[] = []
    for (const { code: source, priority } of priorities) {
      const conversion = NafRev2ToNaf2025Converter.convert(source)
      if (conversion.kind === 'unknown') notes.push({ kind: 'unknown', source })
      // A section split (J → J + K) is the expected majority rule, not worth a note.
      if (conversion.kind === 'split' && !/^[A-Z]$/.test(source)) {
        notes.push({ kind: 'split', source, codes: conversion.codes })
      }
      for (const code of conversion.kind === 'unknown' ? [source] : conversion.codes) {
        const current = byCode.get(code)
        if (current !== undefined && current !== priority) notes.push({ kind: 'collision', code })
        byCode.set(code, Math.max(current ?? priority, priority))
      }
    }
    return {
      priorities: [...byCode.keys()].sort().map((code) => ({ code, priority: byCode.get(code) ?? 0 })),
      notes,
    }
  }
}
