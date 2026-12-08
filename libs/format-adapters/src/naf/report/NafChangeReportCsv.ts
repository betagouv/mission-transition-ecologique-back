import type { NafActivityMove } from '../NafChangeAnalyzer'
import { NafChangeReport, type NafChangeEntry, type NafChangeReportData } from './NafChangeReport'

/**
 * CSV twin of the NAF 2025 change report, one line per moved activity. Written
 * for a spreadsheet opened in French: `;` separator and a UTF-8 BOM.
 */
export class NafChangeReportCsv {
  private static readonly HEADER = [
    'type',
    'slug',
    'titre',
    'champ',
    'codes_naf_rev2',
    'codes_naf_2025',
    'sens',
    'code_naf_rev2',
    'activite_naf_rev2',
    'section_depart',
    'code_naf_2025',
    'activite_naf_2025',
    'section_arrivee',
    'deplacement',
    'partie_concernee',
  ]

  static render(data: NafChangeReportData): string {
    const lines = [NafChangeReportCsv.HEADER]
    for (const entry of data.entries) {
      for (const move of entry.analysis.lost) lines.push(NafChangeReportCsv.line(entry, 'perdue', move))
      for (const move of entry.analysis.gained) lines.push(NafChangeReportCsv.line(entry, 'gagnée', move))
    }
    return `\uFEFF${lines.map((line) => line.map(NafChangeReportCsv.cell).join(';')).join('\r\n')}\r\n`
  }

  private static line(entry: NafChangeEntry, direction: string, move: NafActivityMove): string[] {
    return [
      entry.kind,
      entry.slug,
      entry.title,
      entry.field,
      entry.analysis.source.join(' '),
      entry.analysis.converted.join(' '),
      direction,
      move.from,
      move.fromLabel,
      move.fromSection,
      move.to,
      move.toLabel,
      move.toSection,
      move.partial ? 'partiel' : 'total',
      NafChangeReport.describePart(move),
    ]
  }

  private static cell(value: string): string {
    return /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
  }
}
