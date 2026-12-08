import { NafChangeAnalyzer } from './NafChangeAnalyzer'

describe('NafChangeAnalyzer', () => {
  it('ne signale rien pour toutes les sections', () => {
    const analysis = NafChangeAnalyzer.analyze([...'ABCDEFGHIJKLMNOPQRSTU'])
    expect(analysis.lost).toEqual([])
    expect(analysis.gained).toEqual([])
    expect(analysis.converted).toHaveLength(22)
  })

  it('signale la promotion immobilière perdue par la construction seule', () => {
    const analysis = NafChangeAnalyzer.analyze(['F'])
    expect(analysis.converted).toEqual(['F'])
    expect(analysis.lost).toContainEqual(
      expect.objectContaining({ from: '41.10A', to: '68.12Y', fromSection: 'F', toSection: 'M', partial: false }),
    )
  })

  it('signale la promotion immobilière gagnée par l’immobilier seul', () => {
    const analysis = NafChangeAnalyzer.analyze(['L'])
    expect(analysis.converted).toEqual(['M'])
    expect(analysis.gained).toContainEqual(expect.objectContaining({ from: '41.10A', to: '68.12Y' }))
  })

  it('signale une activité déplacée en partie', () => {
    const analysis = NafChangeAnalyzer.analyze(['I'])
    expect(analysis.gained).toContainEqual(
      expect.objectContaining({ from: '79.11Z', to: '55.40Y', fromSection: 'N', toSection: 'I', partial: true }),
    )
  })

  it('analyse aussi une clé de division', () => {
    const analysis = NafChangeAnalyzer.analyze(['56'])
    expect(analysis.converted).toEqual(['56'])
    expect(analysis.lost).toEqual([])
    expect(analysis.gained).toContainEqual(expect.objectContaining({ from: '79.90Z', to: '56.40Y' }))
  })
})
