import { NafChangeAnalyzer, type NafActivityMove, type NafChangeAnalysis } from '../NafChangeAnalyzer'

export type NafChangeSubjectKind = 'dispositif' | 'projet'

/** One NAF field of an upstream program or project, with its NAF rév. 2 codes. */
export interface NafChangeSubject {
  kind: NafChangeSubjectKind
  slug: string
  title: string
  field: string
  codes: string[]
  /** Every NAF rév. 2 section: eligibility unchanged whatever the nomenclature. */
  allSections?: boolean
}

export interface NafChangeEntry extends NafChangeSubject {
  analysis: NafChangeAnalysis
}

export interface NafChangeReportData {
  generatedOn: string
  source: string
  entries: NafChangeEntry[]
}

/** Builds the NAF 2025 change report: one analysis per program or project NAF field. */
export class NafChangeReport {
  static build(subjects: readonly NafChangeSubject[], source: string, generatedOn: string): NafChangeReportData {
    return {
      generatedOn,
      source,
      entries: subjects.map((subject) => ({
        ...subject,
        analysis: subject.allSections
          ? { source: subject.codes, converted: NafChangeAnalyzer.analyze(subject.codes).converted, lost: [], gained: [] }
          : NafChangeAnalyzer.analyze(subject.codes),
      })),
    }
  }

  private static readonly WHOLE_SUBCLASS = 'tout le contenu de la sous-classe NAF rév. 2'

  /** The moving part of an activity, on one line, as INSEE words it. */
  static describePart(move: NafActivityMove): string {
    if (!move.partial || move.content === NafChangeReport.WHOLE_SUBCLASS) return "toute l'activité"
    return move.content
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*[-•]\s*/, '').replace(/\s+/g, ' ').trim())
      .filter((line) => line.length > 0)
      .reduce((text, line) => (text === '' ? line : `${text}${text.endsWith(':') ? ' ' : ' ; '}${line}`), '')
  }

  static hasChange(entry: NafChangeEntry): boolean {
    return entry.analysis.lost.length > 0 || entry.analysis.gained.length > 0
  }
}
