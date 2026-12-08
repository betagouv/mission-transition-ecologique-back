import { NafSectionResolver } from './NafSectionResolver'

describe('NafSectionResolver', () => {
  it('renvoie la lettre telle quelle pour une section NAF 2025', () => {
    expect(NafSectionResolver.sectionOf('C')).toBe('C')
    expect(NafSectionResolver.sectionOf('V')).toBe('V')
  })

  it('réduit divisions, groupes, classes et sous-classes NAF 2025 à leur section', () => {
    expect(NafSectionResolver.sectionOf('01')).toBe('A')
    expect(NafSectionResolver.sectionOf('01.11Y')).toBe('A')
    expect(NafSectionResolver.sectionOf('33.20')).toBe('C')
    expect(NafSectionResolver.sectionOf('62.10Y')).toBe('K')
    expect(NafSectionResolver.sectionOf('68')).toBe('M')
    expect(NafSectionResolver.sectionOf('99')).toBe('V')
  })

  it('renvoie undefined pour une division absente de la NAF 2025', () => {
    expect(NafSectionResolver.sectionOf('04')).toBeUndefined()
    expect(NafSectionResolver.sectionOf('45')).toBeUndefined()
    expect(NafSectionResolver.sectionOf('W')).toBeUndefined()
  })

  it('déduplique et trie les sections dans l’ordre de la nomenclature', () => {
    expect(NafSectionResolver.sectionsOf(['62.10Y', '33.20', 'C', '01', '01.11Y'])).toEqual(['A', 'C', 'K'])
  })
})
