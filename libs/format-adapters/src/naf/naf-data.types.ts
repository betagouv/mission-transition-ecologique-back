/** Where a versioned INSEE table comes from, to compare it with a newer publication. */
export interface NafDataSource {
  url: string
  sha256: string
  retrievedAt: string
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

export type NafCorrespondenceKind = 'unique' | 'multiple'

/** One line of the INSEE table NAF rév. 2 → NAF 2025, between two subclasses. */
export interface NafCorrespondence {
  from: string
  fromLabel: string
  to: string
  toLabel: string
  kind: NafCorrespondenceKind
  /** Part of the NAF rév. 2 subclass that goes to the target, as INSEE words it. */
  content: string
}

export interface NafCorrespondenceData {
  source: NafDataSource
  rows: NafCorrespondence[]
}
