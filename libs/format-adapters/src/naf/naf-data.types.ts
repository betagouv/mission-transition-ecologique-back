/**
 * The INSEE spreadsheet a versioned table was read from (`static/naf/`): stable
 * fields only, so rerunning `pnpm data:naf` on the same file changes nothing.
 */
export interface NafDataSource {
  file: string
  url: string
  sha256: string
  /** Last modification date INSEE wrote in the workbook (`docProps/core.xml`). */
  modifiedAt: string
}

export interface NafEntry {
  code: string
  label: string
}

/** NAF 2025 structure (`static` copy of the INSEE spreadsheet), all levels. */
export interface Naf2025Data {
  source: NafDataSource
  sections: NafEntry[]
  /** Divisions carry their section: the section letter is not part of the code. */
  divisions: (NafEntry & { section: string })[]
  groups: NafEntry[]
  classes: NafEntry[]
  subclasses: NafEntry[]
}

/** One line of the INSEE table NAF rév. 2 → NAF 2025, between two subclasses. */
export interface NafCorrespondence {
  from: string
  to: string
}

export interface NafCorrespondenceData {
  source: NafDataSource
  rows: NafCorrespondence[]
}
