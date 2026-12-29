import { CanonicalProgramValidator } from '@tee-backoffice/canonical'
import type { CanonicalProgram } from '@tee-backoffice/canonical'
import { AgirListeExporter } from './AgirListeExporter'
import {
  archivedProgram,
  draftProgram,
  fullProgram,
  indisponibleProgram,
  minimalProgram,
  remplaceProgram,
} from '../__fixtures__/canonical-programs'

describe('AgirListeExporter', () => {
  const exporter = new AgirListeExporter({ baseUrl: 'https://tee.example.gouv.fr/' })

  it('encode dans les URLs l’ancien slug d’un tombstone (apostrophe typographique)', () => {
    const tombstone = new CanonicalProgramValidator().parse({
      ...remplaceProgram.toJSON(),
      slug: 'etude-qualite-de-l’air',
    })
    const out = exporter.export(tombstone)
    expect(out.idDispositif).toBe('etude-qualite-de-l’air')
    expect(out.urlDetail).toBe('https://tee.example.gouv.fr/api/agir/programs/etude-qualite-de-l%E2%80%99air/detail')
  })

  describe('entrée complète', () => {
    const out = exporter.export(fullProgram)

    it('mappe identité, source et dates', () => {
      // idDispositif = slug (jamais ademe_id_dsp ni le cuid2).
      expect(out.idDispositif).toBe('diagnostic-energie-pme')
      expect(out.idFonctionnel).toBe('diagnostic-energie-pme')
      expect(out.titre).toBe('Diagnostic énergie PME')
      expect(out.source).toBe('ademe')
      expect(out.dateDispositif).toEqual({ dateDebut: '2026-01-01', dateFin: '2026-12-31' })
      expect(out.dateDerniereModification).toBe('2026-03-19T17:00:00+01:00')
      expect(out.etatDispositif).toBe('en_prod')
    })

    it('construit les 2 URLs depuis la base injectée (sans double slash)', () => {
      expect(out.urlDetail).toBe('https://tee.example.gouv.fr/api/agir/programs/diagnostic-energie-pme/detail')
      expect(out.urlPivot).toBe('https://tee.example.gouv.fr/api/agir/programs/diagnostic-energie-pme/pivot')
    })
  })

  describe('entrée minimale', () => {
    const out = exporter.export(minimalProgram)

    it('utilise le slug comme idDispositif', () => {
      expect(out.idDispositif).toBe('aide-decarbonation-industrie')
    })

    it('mappe la source INTERNE → tee', () => {
      expect(out.source).toBe('tee')
    })

    it('émet dateDispositif vide et omet dateDebut/dateFin sans dates', () => {
      expect(out.dateDispositif).toEqual({})
    })
  })

  describe('filtrage', () => {
    // ADEME aids never reach AGIR (ADR 0016): the status cases use another operator and a financing.
    const otherOperator = (program: CanonicalProgram) =>
      new CanonicalProgramValidator().parse({ ...program.toJSON(), operateurs: { contact: { nom: 'Région Bretagne' } } })
    // `fullProgram` is a financing combined with a training: trainings never reach AGIR either.
    const fullFinancing = new CanonicalProgramValidator().parse({ ...fullProgram.toJSON(), types_aides: ['financement'] })
    const liste = exporter.exportMany([
      otherOperator(minimalProgram),
      fullProgram,
      fullFinancing,
      otherOperator(draftProgram),
      otherOperator(indisponibleProgram),
      otherOperator(archivedProgram),
      otherOperator(remplaceProgram),
      minimalProgram,
    ])

    it('exclut les non-publiés, les aides de l’ADEME et les formations, transmet valide/indisponible/archivé/remplacé', () => {
      const slugs = liste.map((entry) => entry.idFonctionnel)
      expect(slugs).toEqual([
        'aide-decarbonation-industrie',
        'diagnostic-energie-pme',
        'aide-temporairement-indisponible',
        'aide-archivee',
        'aide-remplacee',
      ])
    })

    it('n’envoie aucune aide de l’ADEME, financement, étude ou formation', () => {
      const ademeStudy = new CanonicalProgramValidator().parse({ ...minimalProgram.toJSON(), types_aides: ['etude'] })
      expect(exporter.exportMany([minimalProgram, archivedProgram, ademeStudy])).toEqual([])
    })

    it('n’envoie aucune formation, même d’un autre opérateur ou combinée à un autre type', () => {
      const training = new CanonicalProgramValidator().parse({
        ...otherOperator(minimalProgram).toJSON(),
        types_aides: ['formation'],
        duree: { type: 'Durée', valeur: '3 jours' },
      })
      expect(exporter.exportMany([training, fullProgram])).toEqual([])
    })

    it('mappe etatDispositif pour chaque statut transmis', () => {
      const etat = (slug: string) => liste.find((entry) => entry.idFonctionnel === slug)?.etatDispositif
      expect(etat('aide-temporairement-indisponible')).toBe('temporairement_indisponible')
      expect(etat('aide-archivee')).toBe('en_prod')
      expect(etat('aide-remplacee')).toBe('remplace')
    })
  })
})
