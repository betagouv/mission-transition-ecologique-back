import { NafSectorPriorityConverter } from './NafSectorPriorityConverter'

describe('NafSectorPriorityConverter', () => {
  it('renomme les sections et garde les codes inchangés, triés', () => {
    expect(
      NafSectorPriorityConverter.convert([
        { code: 'Q', priority: 3 },
        { code: '55.3', priority: 1 },
        { code: 'C', priority: 2 },
      ]),
    ).toEqual({
      priorities: [
        { code: '55.3', priority: 1 },
        { code: 'C', priority: 2 },
        { code: 'R', priority: 3 },
      ],
      notes: [],
    })
  })

  it('donne la priorité de J à J et K sans le signaler', () => {
    expect(NafSectorPriorityConverter.convert([{ code: 'J', priority: 4 }])).toEqual({
      priorities: [
        { code: 'J', priority: 4 },
        { code: 'K', priority: 4 },
      ],
      notes: [],
    })
  })

  it('signale un code éclaté, une collision et un code inconnu', () => {
    const { priorities, notes } = NafSectorPriorityConverter.convert([
      { code: '45.20A', priority: 2 },
      { code: '45.20B', priority: 5 },
      { code: '04', priority: 1 },
    ])
    expect(priorities).toContainEqual({ code: '95.40Y', priority: 5 })
    expect(priorities).toContainEqual({ code: '04', priority: 1 })
    expect(notes).toContainEqual({ kind: 'split', source: '45.20A', codes: ['95.31G', '95.40Y'] })
    expect(notes).toContainEqual({ kind: 'collision', code: '95.40Y' })
    expect(notes).toContainEqual({ kind: 'unknown', source: '04' })
  })
})
