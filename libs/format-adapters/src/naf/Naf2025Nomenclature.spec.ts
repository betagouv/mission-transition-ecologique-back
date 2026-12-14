import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAF_2025 as naf2025 } from './data/naf2025'
import { NAF_REV2_TO_NAF_2025 as correspondence } from './data/nafrev2-naf2025'
import { Naf2025Nomenclature } from './Naf2025Nomenclature'

// A table regenerated from another xlsx than the committed one would fail here.
const STATIC_NAF = resolve(dirname(fileURLToPath(import.meta.url)), '../../static/naf')

describe('Naf2025Nomenclature', () => {
  it('compte 22 sections, de A à V', () => {
    expect(Naf2025Nomenclature.sortSections([...'VUTSRQPONMLKJIHGFEDCBA']).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUV')
    expect(naf2025.sections.map((section) => section.code).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUV')
  })

  it('connaît les codes de tous les niveaux', () => {
    expect(Naf2025Nomenclature.exists('K')).toBe(true)
    expect(Naf2025Nomenclature.exists('62')).toBe(true)
    expect(Naf2025Nomenclature.exists('55.4')).toBe(true)
    expect(Naf2025Nomenclature.exists('01.11')).toBe(true)
    expect(Naf2025Nomenclature.exists('01.11Y')).toBe(true)
  })

  it('refuse les codes propres à la NAF rév. 2', () => {
    expect(Naf2025Nomenclature.exists('W')).toBe(false)
    expect(Naf2025Nomenclature.exists('45')).toBe(false)
    expect(Naf2025Nomenclature.exists('01.11Z')).toBe(false)
  })

  it('rattache un code à sa section NAF 2025', () => {
    expect(Naf2025Nomenclature.sectionOf('62.10Y')).toBe('K')
    expect(Naf2025Nomenclature.sectionOf('68')).toBe('M')
    expect(Naf2025Nomenclature.sectionOf('99')).toBe('V')
    expect(Naf2025Nomenclature.sectionOf('V')).toBe('V')
    expect(Naf2025Nomenclature.sectionOf('45')).toBeUndefined()
  })

  it('trie et dédoublonne des sections dans l’ordre de la nomenclature', () => {
    expect(Naf2025Nomenclature.sortSections(['V', 'K', 'A', 'K'])).toEqual(['A', 'K', 'V'])
  })

  it('garde la trace du classeur INSEE versionné dont les tables sont tirées', () => {
    for (const { source } of [naf2025, correspondence]) {
      expect(source.url).toContain('insee.fr')
      const bytes = readFileSync(resolve(STATIC_NAF, source.file))
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(source.sha256)
    }
  })
})
