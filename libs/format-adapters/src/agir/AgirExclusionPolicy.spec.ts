import { CanonicalProgramValidator } from '@tee-backoffice/canonical'
import type { CanonicalProgram, CanonicalProgramInput } from '@tee-backoffice/canonical'
import { AgirExclusionPolicy } from './AgirExclusionPolicy'
import { AgirExportPolicy } from './AgirExportPolicy'
import { minimalProgram } from '../__fixtures__/canonical-programs'

const program = (over: Partial<CanonicalProgramInput>): CanonicalProgram =>
  new CanonicalProgramValidator().parse({ ...minimalProgram.toJSON(), ...over })

const duree = { type: 'Durée', valeur: '3 jours' }
const bpifrance = { contact: { nom: 'Bpifrance' } }

describe('AgirExclusionPolicy', () => {
  it('exclut une aide de l’ADEME quel que soit son type', () => {
    expect(AgirExclusionPolicy.isExcluded(program({ types_aides: ['financement'] }))).toBe(true)
    expect(AgirExclusionPolicy.isExcluded(program({ types_aides: ['financement', 'etude'] }))).toBe(true)
    expect(AgirExclusionPolicy.isExcluded(program({ types_aides: ['etude'] }))).toBe(true)
    expect(AgirExclusionPolicy.isExcluded(program({ types_aides: ['formation'], duree }))).toBe(true)
  })

  it('garde l’aide d’un autre opérateur, quel que soit son type', () => {
    expect(AgirExclusionPolicy.isExcluded(program({ operateurs: bpifrance }))).toBe(false)
    expect(AgirExclusionPolicy.isExcluded(program({ operateurs: bpifrance, types_aides: ['etude'] }))).toBe(false)
  })

  it('garde un dispositif où l’ADEME n’est que co-financeur', () => {
    const coFinanced = program({ operateurs: { contact: { nom: 'Région Bretagne' }, autres: [{ nom: 'ADEME' }] } })
    expect(AgirExclusionPolicy.isExcluded(coFinanced)).toBe(false)
  })

  it('compare le nom sans casse, accents ni espaces autour', () => {
    expect(AgirExclusionPolicy.isExcluded(program({ operateurs: { contact: { nom: '  Adème ' } } }))).toBe(true)
  })

  it('exige le nom exact, pas une direction régionale', () => {
    expect(AgirExclusionPolicy.isExcluded(program({ operateurs: { contact: { nom: 'ADEME Bretagne' } } }))).toBe(false)
  })
})

describe('AgirExportPolicy', () => {
  it('n’envoie jamais une aide de l’ADEME, active ou archivée', () => {
    expect(AgirExportPolicy.isExportable(program({ statut_dispositif: 'valide' }))).toBe(false)
    expect(AgirExportPolicy.isExportable(program({ statut_dispositif: 'archive', date_cloture: '2024-12-31' }))).toBe(
      false,
    )
  })

  it('envoie l’aide expirée d’un autre opérateur', () => {
    const expired = program({ operateurs: bpifrance, statut_dispositif: 'archive', date_cloture: '2024-12-31' })
    expect(AgirExportPolicy.isExportable(expired)).toBe(true)
  })

  it('n’envoie pas non plus une étude ou une formation de l’ADEME', () => {
    expect(AgirExportPolicy.isExportable(program({ types_aides: ['etude'], statut_dispositif: 'archive' }))).toBe(false)
    expect(AgirExportPolicy.isExportable(program({ types_aides: ['formation'], duree }))).toBe(false)
  })

  it('envoie une aide valide, indisponible ou remplacée d’un autre opérateur', () => {
    for (const statut_dispositif of ['valide', 'temporairement_indisponible'] as const) {
      expect(AgirExportPolicy.isExportable(program({ operateurs: bpifrance, statut_dispositif }))).toBe(true)
    }
    const replaced = program({
      operateurs: bpifrance,
      statut_dispositif: 'remplace',
      remplace_par: 'b1b2c3d4e5f6g7h8i9j0klmn',
    })
    expect(AgirExportPolicy.isExportable(replaced)).toBe(true)
  })
})
