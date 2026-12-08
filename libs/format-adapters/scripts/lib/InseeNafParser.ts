import type {
  NafCorrespondence,
  NafCorrespondenceData,
  NafDataSource,
  NafEntry,
  Naf2025Data,
} from '../../src/naf/naf-data.types'
import type { XlsxReader, XlsxRow } from './XlsxReader'

/**
 * Turns the two INSEE spreadsheets (NAF 2025 structure, NAF rév. 2 → NAF 2025
 * correspondence) into the versioned JSON read by `Naf2025Nomenclature` and
 * `NafRev2ToNaf2025Converter`. Fails loudly when a sheet or a column moved.
 */
export class InseeNafParser {
  static structure(reader: XlsxReader, source: NafDataSource): Naf2025Data {
    const sections = InseeNafParser.entries(reader, 'Sections', /^[A-Z]$/).map((entry) => ({
      ...entry,
      label: InseeNafParser.sentenceCase(entry.label),
    }))
    const sectionOfDivision = InseeNafParser.sectionOfDivision(reader.rows('NAF 2025'))
    const divisions = InseeNafParser.entries(reader, 'Divisions', /^\d{2}$/).map((entry) => {
      const section = sectionOfDivision.get(entry.code)
      if (!section) throw new Error(`Division ${entry.code} sans section dans la feuille « NAF 2025 »`)
      return { ...entry, section }
    })
    return {
      source,
      sections,
      divisions,
      groups: InseeNafParser.entries(reader, 'Groupes', /^\d{2}\.\d$/),
      classes: InseeNafParser.entries(reader, 'Classes', /^\d{2}\.\d{2}$/),
      subclasses: InseeNafParser.entries(reader, 'Sous-classes', /^\d{2}\.\d{2}[A-Z]$/),
    }
  }

  static correspondence(reader: XlsxReader, source: NafDataSource): NafCorrespondenceData {
    const [sheet] = reader.sheetNames()
    if (!sheet) throw new Error('Classeur de correspondance vide')
    const rows: NafCorrespondence[] = []
    for (const row of reader.rows(sheet).slice(1)) {
      const [from, fromLabel, content, to, toLabel, kind] = row.map((cell) => cell?.trim())
      if (!from) continue
      if (!/^\d{2}\.\d{2}[A-Z]$/.test(from) || !to || !/^\d{2}\.\d{2}[A-Z]$/.test(to)) {
        throw new Error(`Ligne de correspondance illisible : ${row.join(' | ')}`)
      }
      if (kind !== 'Unique' && kind !== 'Multiple') throw new Error(`Type de correspondance inconnu : ${kind ?? ''}`)
      rows.push({
        from,
        fromLabel: fromLabel ?? '',
        to,
        toLabel: toLabel ?? '',
        kind: kind === 'Unique' ? 'unique' : 'multiple',
        content: content ?? '',
      })
    }
    if (rows.length === 0) throw new Error('Aucune ligne de correspondance lue')
    return { source, rows }
  }

  private static entries(reader: XlsxReader, sheet: string, code: RegExp): NafEntry[] {
    const entries = reader
      .rows(sheet)
      .map(([value, label]) => ({ code: value?.trim() ?? '', label: label?.trim() ?? '' }))
      .filter((entry) => code.test(entry.code))
    if (entries.length === 0) throw new Error(`Feuille « ${sheet} » : aucun code lu`)
    return entries
  }

  /** The hierarchical sheet lists each section line before its divisions. */
  private static sectionOfDivision(rows: XlsxRow[]): Map<string, string> {
    const result = new Map<string, string>()
    let section: string | undefined
    for (const [value] of rows) {
      const code = value?.trim() ?? ''
      if (/^[A-Z]$/.test(code)) section = code
      else if (/^\d{2}$/.test(code) && section) result.set(code, section)
    }
    return result
  }

  /** INSEE writes section labels in capitals. */
  private static sentenceCase(label: string): string {
    const lower = label.toLocaleLowerCase('fr-FR')
    return lower.charAt(0).toLocaleUpperCase('fr-FR') + lower.slice(1)
  }
}
