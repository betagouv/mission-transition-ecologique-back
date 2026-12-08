import { describe, it, expect } from 'vitest'
import { Naf2025CanonicalDataConverter } from '@/services/naf/Naf2025CanonicalDataConverter'

describe('Naf2025CanonicalDataConverter', () => {
  it('converts the inclusions and exclusions of a program, keeping a free text as is', () => {
    const converted = Naf2025CanonicalDataConverter.program({
      slug: 'aide',
      eligibilite: {
        secteur_activite: { texte: ['Tous secteurs hors finance'], structure: { inclusions: ['K', 'U'], exclusions: ['64'] } },
      },
    })
    expect(converted?.['eligibilite']).toEqual({
      secteur_activite: { texte: ['Tous secteurs hors finance'], structure: { inclusions: ['L', 'V'], exclusions: ['64'] } },
    })
  })

  it('leaves a program without NAF targeting alone', () => {
    expect(Naf2025CanonicalDataConverter.program({ slug: 'aide', eligibilite: { effectif: { min: 1 } } })).toBeNull()
  })

  it('converts the sectors and sector priorities of a project', () => {
    expect(
      Naf2025CanonicalDataConverter.project({
        slug: 'projet',
        secteurs: ['J', 'Q'],
        priorite: { defaut: 3, par_secteur: [{ code_naf: 'Q', priorite: 1 }, { code_naf: '55.3', priorite: 2 }] },
      }),
    ).toEqual({
      slug: 'projet',
      secteurs: ['J', 'K', 'R'],
      priorite: { defaut: 3, par_secteur: [{ code_naf: '55.3', priorite: 2 }, { code_naf: 'R', priorite: 1 }] },
    })
  })

  it('leaves a project without NAF codes alone', () => {
    expect(Naf2025CanonicalDataConverter.project({ slug: 'projet', priorite: { defaut: 3 } })).toBeNull()
  })
})
