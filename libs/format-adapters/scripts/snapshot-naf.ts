// Rebuilds the versioned NAF tables (`src/naf/data/`) from the INSEE
// spreadsheets committed in `static/naf/`: the NAF 2025 structure and the NAF
// rév. 2 → NAF 2025 correspondence. No network: to take a new INSEE edition,
// replace the xlsx in `static/naf/` (see its README), rerun, review the diff.
//
// Run from the repo root: `pnpm data:naf`.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { NafDataSource } from '../src/naf/naf-data.types'
import { InseeNafParser } from './lib/InseeNafParser'
import { XlsxReader } from './lib/XlsxReader'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_DIR = resolve(ROOT, 'static/naf')
const DATA_DIR = resolve(ROOT, 'src/naf/data')
const INSEE_FILES_URL = 'https://www.insee.fr/fr/statistiques/fichier/8181066'

/** The one xlsx of `static/naf/` whose name matches: INSEE dates some names (`Maj 2026-10`). */
function sourceFile(pattern: RegExp): string {
  const matches = readdirSync(SOURCE_DIR).filter((name) => pattern.test(name))
  if (matches.length !== 1) {
    throw new Error(`${SOURCE_DIR} : un seul fichier attendu pour ${pattern.source}, trouvé ${matches.length.toString()}`)
  }
  return matches[0] ?? ''
}

function read(pattern: RegExp): { reader: XlsxReader; source: NafDataSource } {
  const file = sourceFile(pattern)
  const bytes = new Uint8Array(readFileSync(resolve(SOURCE_DIR, file)))
  const reader = new XlsxReader(bytes)
  const modifiedAt = reader.modifiedAt()
  if (!modifiedAt) throw new Error(`${file} : date de modification absente du classeur`)
  return {
    reader,
    source: {
      file,
      url: `${INSEE_FILES_URL}/${encodeURIComponent(file)}`,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      modifiedAt,
    },
  }
}

function write(name: string, data: unknown): void {
  const path = resolve(DATA_DIR, name)
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`)
  process.stdout.write(`→ ${path}\n`)
}

function main(): void {
  const structure = read(/^Structure NAF 2025.*\.xlsx$/)
  const naf2025 = InseeNafParser.structure(structure.reader, structure.source)
  process.stdout.write(
    `Structure NAF 2025 : ${naf2025.sections.length.toString()} sections, ${naf2025.subclasses.length.toString()} sous-classes\n`,
  )
  write('naf2025.json', naf2025)

  const correspondence = read(/^Correspondances_NAFrev2-NAF2025.*\.xlsx$/)
  const table = InseeNafParser.correspondence(correspondence.reader, correspondence.source)
  process.stdout.write(`Correspondance NAF rév. 2 → NAF 2025 : ${table.rows.length.toString()} lignes\n`)
  write('nafrev2-naf2025.json', table)
}

try {
  main()
} catch (error: unknown) {
  process.stderr.write(`Snapshot NAF impossible : ${(error as Error).message}\n`)
  process.exit(1)
}
