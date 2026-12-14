import { strFromU8, unzipSync } from 'fflate'

export type XlsxRow = readonly (string | undefined)[]

/**
 * Minimal reader for the INSEE spreadsheets: cell values as strings, by sheet
 * name. Enough for plain tables (shared and inline strings, numbers); no
 * formulas, styles or dates.
 */
export class XlsxReader {
  private readonly files: Record<string, Uint8Array>
  private readonly sharedStrings: string[]
  private readonly sheetPaths: Map<string, string>

  constructor(bytes: Uint8Array) {
    this.files = unzipSync(bytes)
    this.sharedStrings = this.readSharedStrings()
    this.sheetPaths = this.readSheetPaths()
  }

  /** `YYYY-MM-DD` of `dcterms:modified`, the date the publisher last saved the workbook. */
  modifiedAt(): string | undefined {
    if (!this.files['docProps/core.xml']) return undefined
    return /<dcterms:modified\b[^>]*>(\d{4}-\d{2}-\d{2})/.exec(this.text('docProps/core.xml'))?.[1]
  }

  sheetNames(): string[] {
    return [...this.sheetPaths.keys()]
  }

  rows(sheetName: string): XlsxRow[] {
    const path = this.sheetPaths.get(sheetName)
    if (!path) throw new Error(`Feuille absente du classeur : ${sheetName}`)
    const xml = this.text(path)
    const rows: XlsxRow[] = []
    for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const row: (string | undefined)[] = []
      for (const cell of (rowMatch[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attributes = cell[1] ?? ''
        const reference = /\br="([A-Z]+)\d+"/.exec(attributes)?.[1]
        if (!reference) continue
        row[XlsxReader.columnIndex(reference)] = this.cellValue(attributes, cell[2] ?? '')
      }
      rows.push(row)
    }
    return rows
  }

  private cellValue(attributes: string, body: string): string | undefined {
    const type = /\bt="([^"]+)"/.exec(attributes)?.[1]
    if (type === 'inlineStr') return XlsxReader.joinText(body)
    const value = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
    if (value === undefined) return undefined
    if (type === 's') return this.sharedStrings[Number(value)]
    return XlsxReader.decode(value)
  }

  private readSharedStrings(): string[] {
    if (!this.files['xl/sharedStrings.xml']) return []
    const xml = this.text('xl/sharedStrings.xml')
    return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) => XlsxReader.joinText(match[1] ?? ''))
  }

  private readSheetPaths(): Map<string, string> {
    const targets = new Map<string, string>()
    for (const rel of this.text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)) {
      const id = /\bId="([^"]+)"/.exec(rel[0])?.[1]
      const target = /\bTarget="([^"]+)"/.exec(rel[0])?.[1]
      if (id && target) targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`)
    }
    const sheets = new Map<string, string>()
    for (const sheet of this.text('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
      const name = /\bname="([^"]+)"/.exec(sheet[0])?.[1]
      const id = /\br:id="([^"]+)"/.exec(sheet[0])?.[1]
      const path = id ? targets.get(id) : undefined
      if (name && path) sheets.set(XlsxReader.decode(name), path)
    }
    return sheets
  }

  private text(path: string): string {
    const file = this.files[path]
    if (!file) throw new Error(`Fichier absent du classeur : ${path}`)
    return strFromU8(file)
  }

  private static joinText(xml: string): string {
    return [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((match) => XlsxReader.decode(match[1] ?? '')).join('')
  }

  private static columnIndex(letters: string): number {
    return [...letters].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1
  }

  private static decode(value: string): string {
    return value
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&')
  }
}
