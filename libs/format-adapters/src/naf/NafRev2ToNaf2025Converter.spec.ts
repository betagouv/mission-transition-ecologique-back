import { NAF_REV2_TO_NAF_2025 as correspondence } from './data/nafrev2-naf2025'
import { Naf2025Nomenclature } from './Naf2025Nomenclature'
import { NafRev2ToNaf2025Converter } from './NafRev2ToNaf2025Converter'

/** NAF rév. 2 sections by division range, the test oracle of the majority rule. */
const REV2_SECTION_RANGES: ReadonlyArray<[string, number, number]> = [
  ['A', 1, 3], ['B', 5, 9], ['C', 10, 33], ['D', 35, 35], ['E', 36, 39], ['F', 41, 43], ['G', 45, 47],
  ['H', 49, 53], ['I', 55, 56], ['J', 58, 63], ['K', 64, 66], ['L', 68, 68], ['M', 69, 75], ['N', 77, 82],
  ['O', 84, 84], ['P', 85, 85], ['Q', 86, 88], ['R', 90, 93], ['S', 94, 96], ['T', 97, 98], ['U', 99, 99],
]
const rev2SectionOf = (subclass: string): string | undefined => {
  const division = Number.parseInt(subclass.slice(0, 2), 10)
  return REV2_SECTION_RANGES.find(([, from, to]) => division >= from && division <= to)?.[0]
}

describe('NafRev2ToNaf2025Converter', () => {
  describe('sections', () => {
    it('suit la règle majoritaire : J éclatée en J + K, lettres suivantes décalées', () => {
      expect(NafRev2ToNaf2025Converter.convertCodes(['A', 'I'])).toEqual(['A', 'I'])
      expect(NafRev2ToNaf2025Converter.convertCodes(['J'])).toEqual(['J', 'K'])
      expect(NafRev2ToNaf2025Converter.convertCodes(['K', 'L', 'U'])).toEqual(['L', 'M', 'V'])
    })

    it('convertit les 21 sections NAF rév. 2 en 22 sections NAF 2025', () => {
      const all = REV2_SECTION_RANGES.map(([section]) => section)
      expect(Object.keys(NafRev2ToNaf2025Converter.SECTION_MAP)).toEqual(all)
      expect(NafRev2ToNaf2025Converter.convertCodes(all).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUV')
    })

    it('reprend pour chaque section NAF 2025 la section NAF rév. 2 qui lui donne le plus de sous-classes', () => {
      const origins = new Map<string, Map<string, number>>()
      for (const row of correspondence.rows) {
        const target = Naf2025Nomenclature.sectionOf(row.to) ?? ''
        const origin = rev2SectionOf(row.from) ?? ''
        const counts = origins.get(target) ?? new Map<string, number>()
        counts.set(origin, (counts.get(origin) ?? 0) + 1)
        origins.set(target, counts)
      }
      for (const [target, counts] of origins) {
        const [majority] = [...counts.entries()].sort((a, b) => b[1] - a[1])
        expect(NafRev2ToNaf2025Converter.SECTION_MAP[majority?.[0] ?? '']).toContain(target)
      }
    })

    it('ne convertit pas une lettre inconnue', () => {
      expect(NafRev2ToNaf2025Converter.convert('W')).toBeUndefined()
    })
  })

  describe('codes', () => {
    it('garde un code dont toutes les activités restent sous le même code', () => {
      expect(NafRev2ToNaf2025Converter.convert('55')).toEqual(['55'])
      expect(NafRev2ToNaf2025Converter.convert('55.3')).toEqual(['55.3'])
      expect(NafRev2ToNaf2025Converter.convert('56')).toEqual(['56'])
      expect(NafRev2ToNaf2025Converter.convert('86.1')).toEqual(['86.1'])
    })

    it('ne convertit pas finement un code dont les activités changent de code', () => {
      expect(NafRev2ToNaf2025Converter.convert('45')).toBeUndefined()
      expect(NafRev2ToNaf2025Converter.convert('45.20A')).toBeUndefined()
      expect(NafRev2ToNaf2025Converter.convert('01.11Z')).toBeUndefined()
    })

    it('ne lit pas comme un préfixe une chaîne qui n’est pas un code NAF rév. 2', () => {
      for (const code of ['6', '04', '55.', '553', '55.3Z', '55.30z']) {
        expect(NafRev2ToNaf2025Converter.convert(code)).toBeUndefined()
      }
    })
  })

  it('convertit une liste mêlée : sections dans l’ordre, puis codes triés, inconvertibles gardés pour la validation', () => {
    expect(NafRev2ToNaf2025Converter.convertCodes(['U', '55', 'J', 'Z', '45'])).toEqual(['J', 'K', 'V', 'Z', '45', '55'])
  })
})
