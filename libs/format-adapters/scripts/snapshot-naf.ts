// Refreshes the versioned copy of the INSEE NAF tables (`src/naf/data/`): the
// NAF 2025 structure and the NAF rév. 2 → NAF 2025 correspondence. Downloads the
// spreadsheets INSEE publishes, converts them to JSON and records their SHA-256,
// so a new INSEE edition shows up as a diff.
//
// Run from the repo root: `pnpm data:naf`, then review and commit the diff.
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { NafDataSource } from '../src/naf/naf-data.types'
import { InseeNafParser } from './lib/InseeNafParser'
import { XlsxReader } from './lib/XlsxReader'

const BASE_URL = 'https://www.insee.fr/fr/statistiques/fichier/8181066'
const STRUCTURE_FILE = 'Structure NAF 2025 Maj 2026-10.xlsx'
const CORRESPONDENCE_FILE = 'Correspondances_NAFrev2-NAF2025.xlsx'
const DATA_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../src/naf/data')
const TIMEOUT_MS = 30_000

async function download(file: string): Promise<{ bytes: Uint8Array; source: NafDataSource }> {
  const url = `${BASE_URL}/${encodeURIComponent(file)}`
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`${url} : HTTP ${response.status.toString()}`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  return { bytes, source: { url, sha256, retrievedAt: new Date().toISOString().slice(0, 10) } }
}

function write(name: string, data: unknown): void {
  const path = resolve(DATA_DIR, name)
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`)
  process.stdout.write(`→ ${path}\n`)
}

async function main(): Promise<void> {
  const structure = await download(STRUCTURE_FILE)
  const naf2025 = InseeNafParser.structure(new XlsxReader(structure.bytes), structure.source)
  process.stdout.write(
    `Structure NAF 2025 : ${naf2025.sections.length.toString()} sections, ${naf2025.subclasses.length.toString()} sous-classes\n`,
  )
  write('naf2025.json', naf2025)

  const correspondence = await download(CORRESPONDENCE_FILE)
  const table = InseeNafParser.correspondence(new XlsxReader(correspondence.bytes), correspondence.source)
  process.stdout.write(`Correspondance NAF rév. 2 → NAF 2025 : ${table.rows.length.toString()} lignes\n`)
  write('nafrev2-naf2025.json', table)
}

main().catch((error: unknown) => {
  process.stderr.write(`Snapshot NAF impossible : ${(error as Error).message}\n`)
  process.exit(1)
})
