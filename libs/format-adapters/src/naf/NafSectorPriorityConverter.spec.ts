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
      unconverted: [],
    })
  })

  it('donne la priorité de J à J et K', () => {
    expect(NafSectorPriorityConverter.convert([{ code: 'J', priority: 4 }])).toEqual({
      priorities: [
        { code: 'J', priority: 4 },
        { code: 'K', priority: 4 },
      ],
      unconverted: [],
    })
  })

  it('écarte une clé sans équivalent à grosse maille', () => {
    expect(
      NafSectorPriorityConverter.convert([
        { code: '45.20A', priority: 2 },
        { code: '6', priority: 1 },
        { code: 'I', priority: 5 },
      ]),
    ).toEqual({ priorities: [{ code: 'I', priority: 5 }], unconverted: ['45.20A', '6'] })
  })
})
