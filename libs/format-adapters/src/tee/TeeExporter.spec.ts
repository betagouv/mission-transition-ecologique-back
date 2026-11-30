import { CanonicalProgramValidator, type CanonicalProgramInput } from '@tee-backoffice/canonical'
import { TeeExporter } from './TeeExporter'
import type { TeeRecordImporter } from './TeeExporter'
import { TeeImporter } from './TeeImporter'
import type { ExportLogger } from '../shared/ExportLogger'
import { draftProgram, fullProgram, minimalProgram } from '../__fixtures__/canonical-programs'

class CapturingLogger implements ExportLogger {
  readonly messages: string[] = []
  warn(message: string): void {
    this.messages.push(message)
  }
}

describe('TeeExporter', () => {
  // Build-output tests target the pure projection; the round-trip self-check is
  // exercised separately below.
  const exporter = new TeeExporter({ selfCheck: false })

  describe('programme complet', () => {
    const out = exporter.export(fullProgram)

    it('mappe identité et constantes (id = slug, type = tee)', () => {
      expect(out.id).toBe('diagnostic-energie-pme')
      expect(out.type).toBe('tee')
      expect(out.titre).toBe('Diagnostic énergie PME')
      expect(out.metaTitre).toBe('Diagnostic énergie')
      expect(out.illustration).toBe('https://entreprises.ademe.fr/img/diagnostic-energie.jpg')
    })

    it('réduit types_aides au libellé saillant', () => {
      expect(out["nature de l'aide"]).toBe('financement')
    })

    it('replace montant/durée sur leur clé historique (libellé auto-décrit)', () => {
      expect(out['montant du financement']).toBe('Jusqu’à 70 % des dépenses')
      expect(out['durée de l’accompagnement']).toBe('8 jours de formation')
    })

    it('formate le contact et les dates', () => {
      expect(out['contact question']).toBe('mailto:contact@ademe.fr')
      expect(out['début de validité']).toBe('01/01/2026')
      expect(out['fin de validité']).toBe('31/12/2026')
    })

    it('mappe les objectifs et le renvoi formulaire', () => {
      expect(out.objectifs).toEqual([
        {
          description: 'Complétez le formulaire de candidature.',
          liens: [{ lien: 'https://example.org/inscription', texte: 'Inscription' }, { formulaire: true }],
        },
      ])
    })

    it("regroupe effectif + catégorie légale dans « taille de l'entreprise »", () => {
      expect(out["conditions d'éligibilité"]?.["taille de l'entreprise"]).toEqual([
        'Jusqu’à 250 salariés',
        'Hors micro_entrepreneur',
      ])
    })

    it('reconstruit eligibilityData (sections NAF, effectif, micro, régions, thèmes EN)', () => {
      expect(out.eligibilityData?.company.allowedNafSections).toEqual(['C'])
      expect(out.eligibilityData?.company.minEmployees).toBe('0')
      expect(out.eligibilityData?.company.maxEmployees).toBe('249')
      expect(out.eligibilityData?.company.excludeMicroentrepreneur).toBe(true)
      expect(out.eligibilityData?.validity).toEqual({ start: '01/01/2026', end: '31/12/2026' })
      expect(out.eligibilityData?.priorityObjectives).toEqual(['energy', 'building'])
    })

    it('reprend les thématiques ADEME en ademeThemes', () => {
      expect(out.ademeThemes).toEqual(['08', '19_03'])
    })

    it('reconstruit champs conditionnels depuis les variantes', () => {
      const champ = out['champs conditionnels']?.[0]
      expect(champ?.['toutes ces conditions']).toEqual(['effectif >= 0', 'effectif <= 49'])
      expect(champ?.['une de ces conditions']).toEqual(['région = Bretagne'])
      expect(champ?.['Montant du dispositif']).toBe('5 400 € HT après subvention de 70 %')
      expect(champ?.["autres critères d'éligibilité"]).toEqual(['CA < 10 M€'])
    })

    it('omet publicodes, activable en autonomie et la sentinelle indisponible quand valide', () => {
      expect(out['publicodes']).toBeUndefined()
      expect(out['activable en autonomie']).toBeUndefined()
      expect(out['aide temporairement indisponible']).toBeUndefined()
    })
  })

  describe('administrations publiques', () => {
    const validator = new CanonicalProgramValidator()
    const exportWith = (autorise: string[]) =>
      exporter.export(
        validator.parse({
          ...minimalProgram.toJSON(),
          eligibilite: { categorie_legale: { structure: { autorise } } },
        }),
      )

    it('émet openToPublicAdministration quand la catégorie est autorisée', () => {
      expect(exportWith(['administration_publique']).eligibilityData?.company).toEqual({
        openToPublicAdministration: true,
      })
    })

    it('ne l’émet pas pour une autre catégorie', () => {
      expect(exportWith(['Associations']).eligibilityData?.company.openToPublicAdministration).toBeUndefined()
    })
  })

  describe('programme minimal', () => {
    const out = exporter.export(minimalProgram)

    it('ne produit que les champs présents', () => {
      expect(out.id).toBe('aide-decarbonation-industrie')
      expect(out["nature de l'aide"]).toBe('financement')
      expect(out.eligibilityData).toBeUndefined()
      expect(out["conditions d'éligibilité"]).toBeUndefined()
      expect(out.objectifs).toBeUndefined()
    })
  })

  describe('filtre de publication', () => {
    it("n'exporte que les programmes publiés", () => {
      const out = exporter.exportMany([fullProgram, draftProgram, minimalProgram])
      expect(out.map((p) => p.id)).toEqual(['diagnostic-energie-pme', 'aide-decarbonation-industrie'])
    })
  })

  describe('vérification d’aller-retour (self-check)', () => {
    const baseImporter = new TeeImporter()

    it("ne signale rien quand l'export est réversible", () => {
      const logger = new CapturingLogger()
      new TeeExporter({ logger }).export(minimalProgram)
      expect(logger.messages).toEqual([])
    })

    it('signale les champs non réversibles', () => {
      const logger = new CapturingLogger()
      const importer: TeeRecordImporter = {
        import: (record) => ({ ...baseImporter.import(record), titre: 'titre modifié' }),
      }
      new TeeExporter({ logger, importer }).export(minimalProgram)
      expect(logger.messages).toHaveLength(1)
      expect(logger.messages[0]).toContain('titre')
    })

    it('signale un export non réimportable', () => {
      const logger = new CapturingLogger()
      const importer: TeeRecordImporter = { import: () => ({}) as unknown as CanonicalProgramInput }
      new TeeExporter({ logger, importer }).export(minimalProgram)
      expect(logger.messages).toHaveLength(1)
      expect(logger.messages[0]).toContain('re-importable')
    })
  })

  describe('aller-retour programs.json', () => {
    const importer = new TeeImporter()
    const validator = new CanonicalProgramValidator()
    const roundTrip = (record: Record<string, unknown>) =>
      exporter.export(validator.parse({ ...importer.import(record), id: minimalProgram.id }))
    const base = {
      id: 'aide-test',
      type: 'tee',
      titre: 'Aide test',
      description: 'Description',
      'opérateur de contact': 'ADEME',
    }

    it('réécrit un financement-étude en étude avec son montant du financement', () => {
      const record = { ...base, "nature de l'aide": 'étude', 'montant du financement': 'Jusqu’à 70 %' }
      expect(roundTrip(record)).toEqual(record)
    })

    it('réécrit le marqueur « aide archivée »', () => {
      const record = { ...base, "nature de l'aide": 'financement', 'aide archivée': 'oui' }
      expect(roundTrip(record)).toEqual(record)
    })

    it('n’émet pas le marqueur pour un dispositif valide', () => {
      expect(exporter.export(minimalProgram)['aide archivée']).toBeUndefined()
    })
  })

  describe('territoires', () => {
    const importer = new TeeImporter()
    const validator = new CanonicalProgramValidator()
    const roundTrip = (allowedRegion: string[] | undefined, texte: string[]) => {
      const result = validator.validate(
        importer.import({
          id: 'aide-geo',
          titre: 'Aide',
          description: 'Description',
          "nature de l'aide": 'financement',
          'opérateur de contact': 'ADEME',
          url: 'https://example.org',
          "conditions d'éligibilité": { 'secteur géographique': texte },
          ...(allowedRegion ? { eligibilityData: { company: { allowedRegion } } } : {}),
        }),
      )
      if (!result.success) throw new Error('import invalide')
      return exporter.export(result.program)
    }

    it('rend allowedRegion à l’identique, départements compris', () => {
      const regions = ['Landes', 'Nouvelle-Aquitaine', 'Occitanie']
      expect(roundTrip(regions, [regions.join(', ')]).eligibilityData?.company.allowedRegion).toEqual(regions)
    })

    it('ne produit pas de allowedRegion depuis le code national', () => {
      const out = roundTrip(undefined, ["France et territoires d'outre-mer"])
      expect(out.eligibilityData?.company.allowedRegion).toBeUndefined()
      expect(out["conditions d'éligibilité"]?.['secteur géographique']).toEqual(["France et territoires d'outre-mer"])
    })
  })
})
