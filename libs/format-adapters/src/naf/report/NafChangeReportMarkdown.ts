import { Naf2025Nomenclature } from '../Naf2025Nomenclature'
import type { NafActivityMove } from '../NafChangeAnalyzer'
import { NafRev2Nomenclature } from '../NafRev2Nomenclature'
import { NafRev2ToNaf2025Converter } from '../NafRev2ToNaf2025Converter'
import { NafChangeReport, type NafChangeEntry, type NafChangeReportData, type NafChangeSubjectKind } from './NafChangeReport'

interface MoveTally {
  move: NafActivityMove
  lost: Record<NafChangeSubjectKind, Set<string>>
  gained: Record<NafChangeSubjectKind, Set<string>>
}

/**
 * The NAF 2025 change report for the team, in French and without jargon:
 * summary first, then every program and project whose activities move.
 */
export class NafChangeReportMarkdown {
  static render(data: NafChangeReportData): string {
    return [
      ...NafChangeReportMarkdown.intro(data),
      ...NafChangeReportMarkdown.summary(data),
      ...NafChangeReportMarkdown.sectionTable(),
      ...NafChangeReportMarkdown.movesTable(data),
      ...NafChangeReportMarkdown.details(data, 'dispositif', 'Dispositifs'),
      ...NafChangeReportMarkdown.details(data, 'projet', 'Projets'),
    ].join('\n')
  }

  private static intro(data: NafChangeReportData): string[] {
    return [
      '# Passage à la NAF 2025 : ce qui change pour chaque dispositif et chaque projet',
      '',
      `Document généré le ${data.generatedOn} par \`pnpm naf:report\`, à partir de : ${data.source}. Ne pas modifier à la main : relancer la commande.`,
      '',
      "La NAF (nomenclature d'activités française) classe les activités des entreprises. Au 1er janvier 2027, l'INSEE remplace la NAF rév. 2 par la NAF 2025. Les données amont de TEE restent écrites en NAF rév. 2 ; le back-office les convertit en NAF 2025 à l'import, avec la table de correspondance officielle de l'INSEE.",
      '',
      'Règle retenue pour les sections (les lettres A à V) : chaque section devient la section NAF 2025 qui reprend la plus grande partie de son contenu. Concrètement, les sections A à I gardent leur lettre, la section J (information et communication) est coupée en deux (J et K), et les lettres suivantes avancent d\'un cran (K devient L, L devient M… U devient V).',
      '',
      "Cette règle ne suit pas parfaitement l'INSEE : quelques activités passent d'une section à une autre. Pour un dispositif ou un projet, cela donne :",
      '',
      "- une **activité perdue** : elle était couverte avant, elle part dans une section que le dispositif ne retient pas ;",
      "- une **activité gagnée** : elle n'était pas couverte avant, elle arrive dans une section que le dispositif retient.",
      '',
      "Souvent, seule une partie de l'activité se déplace : la colonne « Partie concernée » reprend alors le texte de l'INSEE.",
      '',
    ]
  }

  private static summary(data: NafChangeReportData): string[] {
    const programs = data.entries.filter((entry) => entry.kind === 'dispositif')
    const projects = NafChangeReportMarkdown.bySlug(data.entries.filter((entry) => entry.kind === 'projet'))
    const projectChanged = [...projects.values()].filter((entries) => entries.some(NafChangeReport.hasChange))
    const count = (entries: NafChangeEntry[], predicate: (entry: NafChangeEntry) => boolean): string =>
      entries.filter(predicate).length.toString()
    return [
      '## Résumé',
      '',
      '| | Dispositifs | Projets |',
      '|---|---|---|',
      `| Analysés | ${programs.length.toString()} | ${projects.size.toString()} |`,
      `| Ouverts à tous les secteurs (aucun changement) | ${count(programs, (entry) => entry.allSections === true)} | ${count(
        data.entries.filter((entry) => entry.kind === 'projet' && entry.field === NafChangeReportMarkdown.SECTORS_FIELD),
        (entry) => entry.allSections === true,
      )} |`,
      `| Avec au moins une activité déplacée | ${count(programs, NafChangeReport.hasChange)} | ${projectChanged.length.toString()} |`,
      `| Avec au moins une activité perdue | ${count(programs, (entry) => entry.analysis.lost.length > 0)} | ${[...projects.values()]
        .filter((entries) => entries.some((entry) => entry.analysis.lost.length > 0))
        .length.toString()} |`,
      `| Avec au moins une activité gagnée | ${count(programs, (entry) => entry.analysis.gained.length > 0)} | ${[...projects.values()]
        .filter((entries) => entries.some((entry) => entry.analysis.gained.length > 0))
        .length.toString()} |`,
      '',
      'Pour les projets, les secteurs ciblés et les priorités par secteur sont analysés séparément.',
      '',
    ]
  }

  static readonly SECTORS_FIELD = 'Secteurs'

  private static sectionTable(): string[] {
    const lines = [
      '## Correspondance des sections',
      '',
      '| NAF rév. 2 | Devient en NAF 2025 |',
      '|---|---|',
    ]
    for (const section of NafRev2Nomenclature.sections()) {
      const targets = NafRev2ToNaf2025Converter.convertSections([section.code])
        .map((code) => `${code} ${Naf2025Nomenclature.label(code) ?? ''}`)
        .join(' ; ')
      lines.push(`| ${section.code} ${section.label} | ${targets} |`)
    }
    return [...lines, '']
  }

  private static movesTable(data: NafChangeReportData): string[] {
    const tallies = new Map<string, MoveTally>()
    for (const entry of data.entries) {
      for (const [direction, moves] of [
        ['lost', entry.analysis.lost],
        ['gained', entry.analysis.gained],
      ] as const) {
        for (const move of moves) {
          const key = `${move.from}>${move.to}`
          const tally = tallies.get(key) ?? {
            move,
            lost: { dispositif: new Set<string>(), projet: new Set<string>() },
            gained: { dispositif: new Set<string>(), projet: new Set<string>() },
          }
          tally[direction][entry.kind].add(entry.slug)
          tallies.set(key, tally)
        }
      }
    }
    const total = (tally: MoveTally): number =>
      tally.lost.dispositif.size + tally.lost.projet.size + tally.gained.dispositif.size + tally.gained.projet.size
    const sorted = [...tallies.values()].sort((a, b) => total(b) - total(a) || a.move.from.localeCompare(b.move.from))
    const lines = [
      '## Activités déplacées, toutes fiches confondues',
      '',
      "Chaque ligne est une activité qui change de section, avec le nombre de fiches où elle est perdue ou gagnée. Les activités qui changent de section sans toucher aucune fiche n'apparaissent pas.",
      '',
      '| Activité (NAF rév. 2) | Devient (NAF 2025) | Section (rév. 2 → 2025) | Partie concernée | Dispositifs : perdue / gagnée | Projets : perdue / gagnée |',
      '|---|---|---|---|---|---|',
    ]
    for (const { move, lost, gained } of sorted) {
      lines.push(
        `| ${NafChangeReportMarkdown.activity(move.from, move.fromLabel)} | ${NafChangeReportMarkdown.activity(move.to, move.toLabel)} | ${move.fromSection} → ${move.toSection} | ${NafChangeReportMarkdown.part(move)} | ${lost.dispositif.size.toString()} / ${gained.dispositif.size.toString()} | ${lost.projet.size.toString()} / ${gained.projet.size.toString()} |`,
      )
    }
    return [...lines, '']
  }

  private static details(data: NafChangeReportData, kind: NafChangeSubjectKind, heading: string): string[] {
    const groups = NafChangeReportMarkdown.bySlug(data.entries.filter((entry) => entry.kind === kind))
    const changed = [...groups.values()].filter((entries) => entries.some(NafChangeReport.hasChange))
    const unchanged = [...groups.values()].filter((entries) => !entries.some(NafChangeReport.hasChange))
    const lines = [`## ${heading} : détail`, '']
    for (const entries of changed.sort((a, b) => (a[0]?.title ?? '').localeCompare(b[0]?.title ?? '', 'fr'))) {
      const [first] = entries
      if (!first) continue
      lines.push(`### ${NafChangeReportMarkdown.escape(first.title)} (\`${first.slug}\`)`, '')
      for (const entry of entries.filter(NafChangeReport.hasChange)) {
        lines.push(
          `${entry.field} : ${entry.analysis.source.join(' ')} en NAF rév. 2, ${entry.analysis.converted.join(' ')} en NAF 2025.`,
          '',
          '| | Activité (NAF rév. 2) | Section de départ (NAF rév. 2) | Devient (NAF 2025) | Section d\'arrivée (NAF 2025) | Partie concernée |',
          '|---|---|---|---|---|---|',
          ...entry.analysis.lost.map((move) => NafChangeReportMarkdown.moveLine('Perdue', move)),
          ...entry.analysis.gained.map((move) => NafChangeReportMarkdown.moveLine('Gagnée', move)),
          '',
        )
      }
    }
    if (unchanged.length > 0) {
      lines.push(
        `### ${heading} sans activité déplacée (${unchanged.length.toString()})`,
        '',
        unchanged
          .map((entries) => entries[0])
          .filter((entry): entry is NafChangeEntry => entry !== undefined)
          .sort((a, b) => a.title.localeCompare(b.title, 'fr'))
          .map((entry) => `${NafChangeReportMarkdown.escape(entry.title)} (\`${entry.slug}\`)`)
          .join(', '),
        '',
      )
    }
    return lines
  }

  private static moveLine(direction: string, move: NafActivityMove): string {
    return `| ${direction} | ${NafChangeReportMarkdown.activity(move.from, move.fromLabel)} | ${move.fromSection} | ${NafChangeReportMarkdown.activity(move.to, move.toLabel)} | ${move.toSection} | ${NafChangeReportMarkdown.part(move)} |`
  }

  private static activity(code: string, label: string): string {
    return `${code} ${NafChangeReportMarkdown.escape(label)}`
  }

  private static part(move: NafActivityMove): string {
    return NafChangeReportMarkdown.escape(NafChangeReport.describePart(move))
  }

  private static escape(text: string): string {
    return text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
  }

  private static bySlug(entries: readonly NafChangeEntry[]): Map<string, NafChangeEntry[]> {
    const groups = new Map<string, NafChangeEntry[]>()
    for (const entry of entries) groups.set(entry.slug, [...(groups.get(entry.slug) ?? []), entry])
    return groups
  }
}
