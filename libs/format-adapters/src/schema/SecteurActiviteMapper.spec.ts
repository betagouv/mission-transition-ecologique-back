import type { CanonicalProgramData } from '@tee-backoffice/canonical'
import { SecteurActiviteMapper } from './SecteurActiviteMapper'

type Eligibilite = CanonicalProgramData['eligibilite']

const eligibilite = (value: unknown): Eligibilite => value as Eligibilite
const withNaf = (inclusions: string[], exclusions?: string[]): Eligibilite =>
  eligibilite({ secteur_activite: { structure: { inclusions, exclusions } } })

describe('SecteurActiviteMapper', () => {
  describe('ciblage_secteur_activite', () => {
    it('défaut « tous secteurs d\'activité » sans restriction', () => {
      expect(SecteurActiviteMapper.toCiblageSecteur(undefined)).toBe("tous secteurs d'activité")
      expect(SecteurActiviteMapper.toCiblageSecteur(withNaf([]))).toBe("tous secteurs d'activité")
    })

    it('dérive un libellé de secteur depuis la section NAF', () => {
      expect(SecteurActiviteMapper.toCiblageSecteur(withNaf(['C']))).toBe('industrie')
    })

    it('surface IAA pour les divisions agroalimentaires (10/11)', () => {
      expect(SecteurActiviteMapper.toCiblageSecteur(withNaf(['10.11Y']))).toContain('IAA')
    })
  })

  describe('ciblage_naf', () => {
    it('joint les inclusions et exclusions NAF, undefined si vide', () => {
      expect(SecteurActiviteMapper.toCiblageNaf(withNaf(['C', '33.20']))).toBe('C|33.20')
      expect(SecteurActiviteMapper.toCiblageNafExclusions(withNaf(['C'], ['33.20']))).toBe('33.20')
      expect(SecteurActiviteMapper.toCiblageNaf(undefined)).toBeUndefined()
      expect(SecteurActiviteMapper.toCiblageNafExclusions(withNaf(['C']))).toBeUndefined()
    })

    it('écarte la section V, que le motif Etalab refuse encore (provisoire, ADR 0017)', () => {
      expect(SecteurActiviteMapper.toCiblageNaf(withNaf(['U', 'V']))).toBe('U')
      expect(SecteurActiviteMapper.toCiblageNaf(withNaf(['V']))).toBeUndefined()
      expect(SecteurActiviteMapper.toCiblageNafExclusions(withNaf(['C'], ['V']))).toBeUndefined()
      expect(SecteurActiviteMapper.toCiblageSecteur(withNaf(['V']))).toBe('organismes extra-territoriaux')
    })
  })

  describe('libellés NAF 2025', () => {
    it('suit les nouvelles lettres', () => {
      expect(SecteurActiviteMapper.toCiblageSecteur(withNaf(['K']))).toBe('information et communication')
      expect(SecteurActiviteMapper.toCiblageSecteur(withNaf(['L']))).toBe('finance et assurance')
      expect(SecteurActiviteMapper.toCiblageSecteur(withNaf(['M']))).toBe('immobilier')
      expect(SecteurActiviteMapper.toCiblageSecteur(withNaf(['R']))).toBe('santé et action sociale')
    })
  })
})
