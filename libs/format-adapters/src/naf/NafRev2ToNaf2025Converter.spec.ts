import { Naf2025Nomenclature } from './Naf2025Nomenclature'
import { NafRev2Nomenclature } from './NafRev2Nomenclature'
import { NafRev2ToNaf2025Converter } from './NafRev2ToNaf2025Converter'

describe('NafRev2ToNaf2025Converter', () => {
  describe('sections', () => {
    it('suit la règle majoritaire : J éclatée en J + K, lettres suivantes décalées', () => {
      expect(NafRev2ToNaf2025Converter.convertSections(['A', 'I'])).toEqual(['A', 'I'])
      expect(NafRev2ToNaf2025Converter.convertSections(['J'])).toEqual(['J', 'K'])
      expect(NafRev2ToNaf2025Converter.convertSections(['K', 'L', 'U'])).toEqual(['L', 'M', 'V'])
    })

    it('convertit les 21 sections NAF rév. 2 en 22 sections NAF 2025', () => {
      const all = NafRev2Nomenclature.sections().map((section) => section.code)
      expect(NafRev2ToNaf2025Converter.convertSections(all)).toEqual(
        Naf2025Nomenclature.sections().map((section) => section.code),
      )
    })

    it('reprend pour chaque section NAF 2025 la section NAF rév. 2 qui lui donne le plus de sous-classes', () => {
      const origins = new Map<string, Map<string, number>>()
      for (const row of NafRev2ToNaf2025Converter.rows()) {
        const target = Naf2025Nomenclature.sectionOf(row.to) ?? ''
        const origin = NafRev2Nomenclature.sectionOf(row.from) ?? ''
        const counts = origins.get(target) ?? new Map<string, number>()
        counts.set(origin, (counts.get(origin) ?? 0) + 1)
        origins.set(target, counts)
      }
      for (const [target, counts] of origins) {
        const [majority] = [...counts.entries()].sort((a, b) => b[1] - a[1])
        expect(NafRev2ToNaf2025Converter.SECTION_MAP[majority?.[0] ?? '']).toContain(target)
      }
    })

    it('renvoie une liste vide pour une lettre inconnue', () => {
      expect(NafRev2ToNaf2025Converter.convert('W')).toEqual({ source: 'W', codes: [], kind: 'unknown' })
    })
  })

  describe('codes', () => {
    it('garde un code dont tout le contenu reste sous le même code', () => {
      expect(NafRev2ToNaf2025Converter.convert('55')).toEqual({ source: '55', codes: ['55'], kind: 'unchanged' })
      expect(NafRev2ToNaf2025Converter.convert('55.3')).toMatchObject({ codes: ['55.3'], kind: 'unchanged' })
      expect(NafRev2ToNaf2025Converter.convert('86.1')).toMatchObject({ codes: ['86.1'], kind: 'unchanged' })
    })

    it('renomme une sous-classe en correspondance unique', () => {
      expect(NafRev2ToNaf2025Converter.convert('01.11Z')).toEqual({ source: '01.11Z', codes: ['01.11Y'], kind: 'renamed' })
    })

    it('éclate une sous-classe en correspondance multiple', () => {
      expect(NafRev2ToNaf2025Converter.convert('45.20A')).toEqual({
        source: '45.20A',
        codes: ['95.31G', '95.40Y'],
        kind: 'split',
      })
    })

    it('éclate une division disparue en sous-classes exactes plutôt qu’en divisions entières', () => {
      const conversion = NafRev2ToNaf2025Converter.convert('45')
      expect(conversion.kind).toBe('split')
      expect(conversion.codes).not.toContain('46')
      expect(conversion.codes.every((code) => /^\d{2}\.\d{2}[A-Z]$/.test(code))).toBe(true)
      expect(conversion.codes).toContain('95.31G')
    })

    it('ne connaît pas un code absent de la NAF rév. 2', () => {
      expect(NafRev2ToNaf2025Converter.convert('04')).toMatchObject({ codes: [], kind: 'unknown' })
      expect(NafRev2ToNaf2025Converter.isRev2Code('01.11Y')).toBe(false)
      expect(NafRev2ToNaf2025Converter.isRev2Code('01.11Z')).toBe(true)
    })

    it('ne lit pas comme un préfixe une chaîne qui n’est pas un code NAF', () => {
      for (const code of ['6', '55.', '553', '55.3Z', '55.30z']) {
        expect(NafRev2ToNaf2025Converter.convert(code)).toEqual({ source: code, codes: [], kind: 'unknown' })
        expect(NafRev2ToNaf2025Converter.isRev2Code(code)).toBe(false)
      }
      expect(NafRev2ToNaf2025Converter.convertCodes(['6'])).toEqual(['6'])
    })
  })

  describe('champ à code unique', () => {
    it('garde la cible quand elle est seule', () => {
      expect(NafRev2ToNaf2025Converter.convertToSingle('01.11Z')).toEqual({ code: '01.11Y', exact: true })
    })

    it('élargit au plus petit code qui couvre toutes les cibles', () => {
      expect(NafRev2ToNaf2025Converter.convertToSingle('45.20A')).toEqual({ code: '95', exact: false })
    })

    it('garde une section quand les cibles en couvrent plusieurs divisions', () => {
      expect(NafRev2ToNaf2025Converter.convertToSingle('J')).toEqual({ code: 'J', exact: false })
    })

    it('renvoie undefined pour un code inconnu', () => {
      expect(NafRev2ToNaf2025Converter.convertToSingle('04')).toBeUndefined()
    })
  })
})

describe('NafRev2ToNaf2025Converter.convertCodes', () => {
  it('convertit une liste mêlée : sections dans l’ordre, puis codes triés, inconnus gardés', () => {
    expect(NafRev2ToNaf2025Converter.convertCodes(['U', '55', 'J', 'Z', '45.20A'])).toEqual([
      'J',
      'K',
      'V',
      'Z',
      '55',
      '95.31G',
      '95.40Y',
    ])
  })
})
