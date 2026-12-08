import { NafChangeReport } from './NafChangeReport'
import { NafChangeReportCsv } from './NafChangeReportCsv'
import { NafChangeReportMarkdown } from './NafChangeReportMarkdown'

describe('NafChangeReport', () => {
  const report = NafChangeReport.build(
    [
      { kind: 'dispositif', slug: 'aide-batiment', title: 'Aide bâtiment', field: 'Sections éligibles', codes: ['F'] },
      {
        kind: 'dispositif',
        slug: 'aide-tous',
        title: 'Aide pour tous',
        field: 'Sections éligibles',
        codes: [...'ABCDEFGHIJKLMNOPQRSTU'],
        allSections: true,
      },
      { kind: 'projet', slug: 'projet-hotel', title: 'Projet hôtel', field: 'Priorité « 55.3 »', codes: ['55.3'] },
    ],
    'des données de test',
    '2026-12-08',
  )

  it('ne cherche aucun déplacement pour une fiche ouverte à tous les secteurs', () => {
    const [, all] = report.entries
    expect(all?.analysis.converted).toHaveLength(22)
    expect(all && NafChangeReport.hasChange(all)).toBe(false)
  })

  it('résume la partie déplacée d’une activité sur une ligne', () => {
    expect(
      NafChangeReport.describePart({
        from: '79.90Z',
        fromLabel: '',
        fromSection: 'N',
        to: '55.40Y',
        toLabel: '',
        toSection: 'I',
        partial: true,
        content: '- les services liés aux voyages :\n     • réservation\n- les échanges',
      }),
    ).toBe('les services liés aux voyages : réservation ; les échanges')
  })

  it('rend le détail lisible : titre, slug, activité perdue avec ses deux codes', () => {
    const markdown = NafChangeReportMarkdown.render(report)
    expect(markdown).toContain('## Résumé')
    expect(markdown).toContain('### Aide bâtiment (`aide-batiment`)')
    expect(markdown).toMatch(/\| Perdue \| 41\.10A Promotion immobilière de logements \| F \| 68\.12Y Promotion immobilière \| M \|/)
    expect(markdown).toContain('Projet hôtel (`projet-hotel`)')
  })

  it('rend une ligne CSV par activité déplacée', () => {
    const csv = NafChangeReportCsv.render(report)
    expect(csv.startsWith('\uFEFFtype;slug;titre;champ')).toBe(true)
    const lines = csv.split('\r\n')
    expect(lines.some((line) => line.startsWith('dispositif;aide-batiment;Aide bâtiment;Sections éligibles;F;F;perdue;41.10A;'))).toBe(true)
    expect(lines.some((line) => line.includes('aide-tous'))).toBe(false)
  })
})
