import { CanonicalProgramValidator } from '@tee-backoffice/canonical'
import type { CanonicalProgram, CanonicalProgramInput } from '@tee-backoffice/canonical'
import { AgirPerimetrePolicy } from './AgirPerimetrePolicy'
import { AgirExportPolicy } from './AgirExportPolicy'
import { archivedProgram, minimalProgram, remplaceProgram } from '../__fixtures__/canonical-programs'

const program = (over: Partial<CanonicalProgramInput>): CanonicalProgram =>
  new CanonicalProgramValidator().parse({ ...minimalProgram.toJSON(), ...over })

const duree = { type: 'Durée', valeur: '3 jours' }

describe('AgirPerimetrePolicy', () => {
  it('retient un financement de l’ADEME', () => {
    expect(AgirPerimetrePolicy.isInPerimetre(program({ types_aides: ['financement'] }))).toBe(true)
  })

  it('retient un financement-étude de l’ADEME', () => {
    expect(AgirPerimetrePolicy.isInPerimetre(program({ types_aides: ['financement', 'etude'] }))).toBe(true)
  })

  it('écarte une étude classique ou une formation de l’ADEME', () => {
    expect(AgirPerimetrePolicy.isInPerimetre(program({ types_aides: ['etude'] }))).toBe(false)
    expect(AgirPerimetrePolicy.isInPerimetre(program({ types_aides: ['formation'], duree }))).toBe(false)
  })

  it('écarte le financement d’un autre opérateur', () => {
    expect(AgirPerimetrePolicy.isInPerimetre(program({ operateurs: { contact: { nom: 'Bpifrance' } } }))).toBe(false)
  })

  it('écarte un dispositif où l’ADEME n’est que co-financeur', () => {
    const coFinanced = program({ operateurs: { contact: { nom: 'Région Bretagne' }, autres: [{ nom: 'ADEME' }] } })
    expect(AgirPerimetrePolicy.isInPerimetre(coFinanced)).toBe(false)
  })

  it('compare le nom sans casse, accents ni espaces autour', () => {
    expect(AgirPerimetrePolicy.isInPerimetre(program({ operateurs: { contact: { nom: '  Adème ' } } }))).toBe(true)
  })

  it('exige le nom exact, pas une direction régionale', () => {
    expect(AgirPerimetrePolicy.isInPerimetre(program({ operateurs: { contact: { nom: 'ADEME Bretagne' } } }))).toBe(
      false,
    )
  })
})

describe('AgirExportPolicy', () => {
  it('transmet un financement ADEME valide, indisponible ou remplacé', () => {
    expect(AgirExportPolicy.isExportable(minimalProgram)).toBe(true)
    expect(AgirExportPolicy.isExportable(program({ statut_dispositif: 'temporairement_indisponible' }))).toBe(true)
    expect(AgirExportPolicy.isExportable(remplaceProgram)).toBe(true)
  })

  it('écarte un financement ADEME archivé', () => {
    expect(archivedProgram.operateurContact.nom).toBe('ADEME')
    expect(AgirExportPolicy.isExportable(archivedProgram)).toBe(false)
  })
})
