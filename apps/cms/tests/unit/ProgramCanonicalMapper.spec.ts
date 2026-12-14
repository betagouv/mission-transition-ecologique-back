import { describe, it, expect, vi } from 'vitest'
import { CanonicalProgramValidator } from '@tee-backoffice/canonical'
import { ProgramCanonicalMapper } from '@/services/canonical/ProgramCanonicalMapper'
import type { RichTextToMarkdown } from '@/services/canonical/rich-text/RichTextToMarkdown'
import type { GeographicArea, Program } from '../../payload-types'
import {
  CUID,
  StubRichTextToMarkdown,
  TIMESTAMP,
  buildProgram,
  richText,
} from './support/canonicalProgramFixtures'

const mapper = new ProgramCanonicalMapper(new StubRichTextToMarkdown())
const validator = new CanonicalProgramValidator()

/** Maps then validates, failing the test with readable errors on invalid output. */
function mapAndValidate(program: Program) {
  const input = mapper.map(program)
  const result = validator.validate(input)
  if (!result.success) {
    throw new Error(`canonical validation failed: ${JSON.stringify(result.errors, null, 2)}`)
  }
  return result.program.toJSON()
}

describe('ProgramCanonicalMapper', () => {
  describe('minimal program', () => {
    it('produces a valid canonical program', () => {
      const data = mapAndValidate(buildProgram())
      expect(data.id).toBe(CUID)
      expect(data.slug).toBe('visite-energie')
      expect(data.source).toBe('INTERNE')
      expect(data.date_mise_a_jour).toBe(TIMESTAMP)
      expect(data.titre).toBe('Visite Énergie')
      expect(data.promesse).toBe('Réduisez votre facture énergétique')
      expect(data.description).toBe('Un accompagnement pour les PME industrielles.')
      expect(data.operateurs.contact.nom).toBe('ADEME')
    })

    it('maps publie → pret_prod / valide', () => {
      const data = mapAndValidate(buildProgram())
      expect(data.statut_edition).toBe('pret_prod')
      expect(data.statut_dispositif).toBe('valide')
    })

    it('maps the single aidType to a one-element types_aides', () => {
      const data = mapAndValidate(buildProgram({ aidType: 'avantage-fiscal' }))
      expect(data.types_aides).toEqual(['avantage_fiscal'])
    })
  })

  describe('content', () => {
    it('delegates description and additionalInfo conversion to the markdown port', () => {
      const markdown: RichTextToMarkdown = { convert: vi.fn().mockReturnValue('converted') }
      const data = new CanonicalProgramValidator()
        .parse(new ProgramCanonicalMapper(markdown).map(buildProgram({ additionalInfo: richText('extra') })))
        .toJSON()
      expect(markdown.convert).toHaveBeenCalledWith(buildProgram().description)
      expect(data.description).toBe('converted')
      expect(data.description_longue).toBe('converted')
    })

    it('omits meta unless both title and description are present', () => {
      const onlyTitle = mapAndValidate(buildProgram({ metaTitle: 'SEO' }))
      expect(onlyTitle.meta).toBeUndefined()

      const both = mapAndValidate(buildProgram({ metaTitle: 'SEO', metaDescription: 'desc' }))
      expect(both.meta).toEqual({ titre: 'SEO', description: 'desc' })
    })
  })

  describe('amounts and duration', () => {
    it('builds a self-described montant labelled by aid type', () => {
      const data = mapAndValidate(buildProgram({ aidType: 'pret', loanAmount: 'De 10 000 € à 75 000 €' }))
      expect(data.montant).toEqual({ type: 'Montant du prêt', valeur: 'De 10 000 € à 75 000 €' })
    })

    it('requires duree for a formation (validation gate fails without it)', () => {
      const input = mapper.map(buildProgram({ aidType: 'formation' }))
      expect(validator.validate(input).success).toBe(false)
    })

    it('maps formationDuration to duree', () => {
      const data = mapAndValidate(
        buildProgram({ aidType: 'formation', formationDuration: '3 heures' }),
      )
      expect(data.types_aides).toEqual(['formation'])
      expect(data.duree).toEqual({ type: 'Durée de la formation', valeur: '3 heures' })
    })

    it('maps loanDuration to duree', () => {
      const data = mapAndValidate(
        buildProgram({ aidType: 'pret', loanAmount: 'De 10 000 € à 75 000 €', loanDuration: 'De 3 à 7 ans' }),
      )
      expect(data.duree).toEqual({ type: 'Durée du prêt', valeur: 'De 3 à 7 ans' })
    })

    it('maps a study with a funding amount to a financed study', () => {
      const data = mapAndValidate(
        buildProgram({ aidType: 'diagnostic-etude', fundingAmount: '50 %', studyDuration: '3 jours' }),
      )
      expect(data.types_aides).toEqual(['financement', 'etude'])
      expect(data.montant).toEqual({ type: 'Montant du financement', valeur: '50 %' })
      expect(data.duree).toEqual({ type: "Durée du diagnostic ou de l'étude", valeur: '3 jours' })
    })

    it('keeps a study without funding amount a plain study', () => {
      const data = mapAndValidate(
        buildProgram({ aidType: 'diagnostic-etude', fundingAmount: '  ', studyRemainingCost: '500 €' }),
      )
      expect(data.types_aides).toEqual(['etude'])
      expect(data.montant).toEqual({ type: 'Coût restant à charge', valeur: '500 €' })
    })

    it('ignores a leftover funding amount on another aid type', () => {
      const data = mapAndValidate(buildProgram({ aidType: 'pret', fundingAmount: '50 %', loanAmount: '10 000 €' }))
      expect(data.types_aides).toEqual(['pret'])
    })
  })

  describe('contact question', () => {
    it('maps the selected url method with its value', () => {
      const data = mapAndValidate(
        buildProgram({
          contactMethod: 'url',
          contactPageUrl: 'https://example.org/contact',
        }),
      )
      expect(data.contact_question).toEqual({ type: 'url', valeur: 'https://example.org/contact' })
    })

    it('maps the advisor method without a value', () => {
      const data = mapAndValidate(buildProgram({ contactMethod: 'advisor' }))
      expect(data.contact_question).toEqual({ type: 'conseiller_entreprise' })
    })

    it('emits nothing when the selected method lacks its value', () => {
      const data = mapAndValidate(
        buildProgram({ contactMethod: 'email', contactEmail: '' }),
      )
      expect(data.contact_question).toBeUndefined()
    })
  })

  describe('activation steps', () => {
    it('drops empty steps and keeps only valid links', () => {
      const data = mapAndValidate(
        buildProgram({
          steps: [
            {
              description: richText('Complétez le formulaire'),
              links: [
                { url: 'https://example.org/form', linkLabel: 'Formulaire' },
                { url: 'https://example.org/incomplete', linkLabel: '' },
              ],
            },
            { description: richText('') },
          ],
        }),
      )
      expect(data.etapes_activation).toEqual([
        {
          description: 'Complétez le formulaire',
          liens: [{ texte: 'Formulaire', url: 'https://example.org/form' }],
        },
      ])
    })
  })

  describe('themes', () => {
    it('translates English Payload values to the French canonical taxonomy', () => {
      const data = mapAndValidate(buildProgram({ themes: ['energy', 'building', 'eco-design'] }))
      expect(data.themes).toEqual(['energie', 'batiment', 'ecoconception'])
    })
  })

  describe('ADEME themes', () => {
    const theme = (id: number, code: string) => ({
      id,
      code,
      label: code,
      updatedAt: TIMESTAMP,
      createdAt: TIMESTAMP,
    })

    it('maps the populated themes to their codes', () => {
      const data = mapAndValidate(buildProgram({ ademeThemes: [theme(1, '19'), theme(2, '19_03')] }))
      expect(data.thematiques_ademe).toEqual(['19', '19_03'])
    })

    it('omits the field without theme, or when relations are not populated', () => {
      expect(mapAndValidate(buildProgram({ ademeThemes: [] })).thematiques_ademe).toBeUndefined()
      expect(mapAndValidate(buildProgram({ ademeThemes: [1, 2] })).thematiques_ademe).toBeUndefined()
    })
  })

  describe('eligibility', () => {
    it('omits the effectif when the size is "all" (no constraint)', () => {
      const data = mapAndValidate(buildProgram({ companySize: 'all' }))
      expect(data.eligibilite?.effectif).toBeUndefined()
    })

    it('maps a size bucket to its label and bounds', () => {
      const data = mapAndValidate(buildProgram({ companySize: '0-9' }))
      expect(data.eligibilite?.effectif).toEqual({
        texte: ['0 à 9 salariés'],
        structure: { min: 0, max: 9 },
      })
    })

    it('leaves the interval open-ended for the top bucket', () => {
      const data = mapAndValidate(buildProgram({ companySize: '5000+' }))
      expect(data.eligibilite?.effectif?.structure).toEqual({ min: 5000 })
    })

    it('maps a specific min/max headcount to an explicit interval', () => {
      const data = mapAndValidate(
        buildProgram({ companySize: 'specific', companySizeMin: 3, companySizeMax: 49 }),
      )
      expect(data.eligibilite?.effectif).toEqual({
        texte: ['De 3 à 49 salariés'],
        structure: { min: 3, max: 49 },
      })
    })

    it('allows public administrations when the program is open to them', () => {
      const data = mapAndValidate(buildProgram({ openToPublicAdministration: true }))
      expect(data.eligibilite?.categorie_legale).toEqual({
        structure: { autorise: ['administration_publique'] },
      })
    })

    it('omits the legal category otherwise', () => {
      const data = mapAndValidate(buildProgram({ openToPublicAdministration: false }))
      expect(data.eligibilite?.categorie_legale).toBeUndefined()
    })

    it('omits the sector when it is "all"', () => {
      const data = mapAndValidate(buildProgram({ activitySector: 'all' }))
      expect(data.eligibilite?.secteur_activite).toBeUndefined()
    })

    it('maps NAF sections to inclusions and editorial labels', () => {
      const data = mapAndValidate(
        buildProgram({ activitySector: 'naf-sections', nafSections: ['A', 'I'] }),
      )
      expect(data.eligibilite?.secteur_activite?.structure?.inclusions).toEqual(['A', 'I'])
      expect(data.eligibilite?.secteur_activite?.texte).toEqual([
        'A : Agriculture, sylviculture et pêche',
        'I : Hébergement et restauration',
      ])
    })

    it('maps a specific sector to a description and an associated NAF code', () => {
      const data = mapAndValidate(
        buildProgram({
          activitySector: 'specific',
          activitySectorDescription: 'Tertiaire',
          nafCode: '62.10Y',
        }),
      )
      expect(data.eligibilite?.secteur_activite?.texte).toEqual(['Tertiaire'])
      expect(data.eligibilite?.secteur_activite?.structure?.inclusions).toEqual(['62.10Y'])
    })

    it('builds COG codes from geographic areas', () => {
      const data = mapAndValidate(
        buildProgram({
          geographicAreas: [
            { id: 1, name: 'Bretagne', coverageType: 'region', inseeCode: '53', updatedAt: TIMESTAMP, createdAt: TIMESTAMP },
            { id: 2, name: 'Paris', coverageType: 'commune', inseeCode: '75056', updatedAt: TIMESTAMP, createdAt: TIMESTAMP },
            { id: 3, name: 'Nouvelle-Calédonie', coverageType: 'region', inseeCode: '988', updatedAt: TIMESTAMP, createdAt: TIMESTAMP },
          ],
        }),
      )
      expect(data.eligibilite?.secteur_geographique?.structure?.inclusions).toEqual([
        'REG-53',
        'COM-75056',
        // An overseas collectivity stored as a region keeps its own COG level.
        'OM-988',
      ])
      expect(data.eligibilite?.secteur_geographique?.texte).toEqual(['Bretagne', 'Paris', 'Nouvelle-Calédonie'])
    })

    it('exports a regional and departmental coverage as region and department codes', () => {
      const data = mapAndValidate(
        buildProgram({
          geographicCoverage: 'regional-departemental',
          geographicAreas: [
            { id: 1, name: 'Bretagne', coverageType: 'region', inseeCode: '53', updatedAt: TIMESTAMP, createdAt: TIMESTAMP },
            { id: 2, name: 'Landes', coverageType: 'departement', inseeCode: '40', updatedAt: TIMESTAMP, createdAt: TIMESTAMP },
          ],
        }),
      )
      expect(data.eligibilite?.secteur_geographique?.structure?.inclusions).toEqual(['REG-53', 'DEP-40'])
    })

    it('maps other criteria to editorial texte', () => {
      const data = mapAndValidate(
        buildProgram({ otherCriteria: [{ value: 'À jour de ses cotisations' }] }),
      )
      expect(data.eligibilite?.autres_criteres?.texte).toEqual(['À jour de ses cotisations'])
    })
  })

  describe('temporary unavailability', () => {
    it('flags a live program as temporarily unavailable', () => {
      const data = mapAndValidate(buildProgram({ temporarilyUnavailable: true }))
      expect(data.statut_dispositif).toBe('temporairement_indisponible')
    })

    it('keeps the archived status of an archived program', () => {
      const data = mapAndValidate(buildProgram({ workflowStatus: 'archive', temporarilyUnavailable: true }))
      expect(data.statut_dispositif).toBe('archive')
      expect(data.statut_edition).toBe('pret_prod')
    })
  })

  describe('replacement', () => {
    it('carries the replacing program canonicalId into remplace_par', () => {
      const replacement = buildProgram({ id: 2, canonicalId: 'z9y8x7w6v5u4t3s2r1q0ponm' })
      const data = mapAndValidate(
        buildProgram({ workflowStatus: 'remplace', replacedBy: replacement }),
      )
      expect(data.statut_dispositif).toBe('remplace')
      expect(data.remplace_par).toBe('z9y8x7w6v5u4t3s2r1q0ponm')
    })
  })

  describe('variants', () => {
    const ileDeFrance: GeographicArea = {
      id: 1,
      name: 'Île-de-France',
      coverageType: 'region',
      inseeCode: '11',
      updatedAt: TIMESTAMP,
      createdAt: TIMESTAMP,
    }

    it('derives a bounded effectif from a company-size condition', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [{ field: 'montant', newValue: '3 000 € HT' }],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].conditions.effectif).toEqual({ min: 0, max: 9 })
    })

    it('leaves the effectif open-ended for the top bucket', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['5000+'] }],
              modifications: [{ field: 'montant', newValue: '10 000 € HT' }],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].conditions.effectif).toEqual({ min: 5000 })
    })

    it('builds COG region codes from a geographic-area condition', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [
                { conditionType: 'geographicArea', geographicAreaValue: [ileDeFrance] },
              ],
              modifications: [{ field: 'urlSource', newValue: 'https://example.org/idf' }],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].conditions.regions).toEqual(['REG-11'])
    })

    it('combines size and area conditions (AND) into effectif and regions', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [
                { conditionType: 'companySize', companySizeValue: ['0-9'] },
                { conditionType: 'geographicArea', geographicAreaValue: [ileDeFrance] },
              ],
              modifications: [{ field: 'montant', newValue: '3 000 € HT' }],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].conditions).toEqual({
        effectif: { min: 0, max: 9 },
        regions: ['REG-11'],
      })
    })

    it('maps a montant modification labelled by aid type', () => {
      const data = mapAndValidate(
        buildProgram({
          aidType: 'pret',
          loanAmount: 'De 10 000 € à 75 000 €',
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [{ field: 'montant', newValue: '5 000 €' }],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].modifications.montant).toEqual({
        type: 'Montant du prêt',
        valeur: '5 000 €',
      })
    })

    it('maps a duree modification, falling back to a generic label without an aid-type duration', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [{ field: 'duree', newValue: '6 mois' }],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].modifications.duree).toEqual({ type: 'Durée', valeur: '6 mois' })
    })

    it('maps a duree modification of a loan labelled as a loan duration', () => {
      const data = mapAndValidate(
        buildProgram({
          aidType: 'pret',
          loanAmount: 'De 10 000 € à 75 000 €',
          loanDuration: 'De 3 à 7 ans',
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [{ field: 'duree', newValue: '5 ans' }],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].modifications.duree).toEqual({ type: 'Durée du prêt', valeur: '5 ans' })
    })

    it('maps an urlSource modification to url_source', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [{ field: 'urlSource', newValue: 'https://example.org/variant' }],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].modifications.url_source).toBe('https://example.org/variant')
    })

    it('maps a contact operator modification (relationship) to operateurs.contact', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [
                {
                  field: 'contactOperateur',
                  contactOperator: {
                    id: 2,
                    name: 'CCI ou CMA',
                    updatedAt: TIMESTAMP,
                    createdAt: TIMESTAMP,
                  },
                },
              ],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].modifications.operateurs?.contact).toEqual({ nom: 'CCI ou CMA' })
    })

    it('maps several "autres opérateurs" (relationship hasMany) into operateurs.autres', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [
                {
                  field: 'autresOperateurs',
                  otherOperators: [
                    { id: 3, name: 'CMA Auvergne-Rhône-Alpes', updatedAt: TIMESTAMP, createdAt: TIMESTAMP },
                    { id: 4, name: 'CCI Lyon Métropole', updatedAt: TIMESTAMP, createdAt: TIMESTAMP },
                  ],
                },
              ],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].modifications.operateurs?.autres).toEqual([
        { nom: 'CMA Auvergne-Rhône-Alpes' },
        { nom: 'CCI Lyon Métropole' },
      ])
    })

    it('maps an éligibilité-taille modification to eligibilite.effectif.texte', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [
                { field: 'eligibiliteEffectif', newValue: "Jusqu'à 50 salariés" },
              ],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].modifications.eligibilite?.effectif?.texte).toEqual([
        "Jusqu'à 50 salariés",
      ])
    })

    it('maps an autres-critères modification to eligibilite.autres_criteres.texte', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [
                { field: 'autresCriteres', newValue: 'Moins de 10M€ de CA' },
              ],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].modifications.eligibilite?.autres_criteres?.texte).toEqual([
        'Moins de 10M€ de CA',
      ])
    })

    it('ignores areas without a structured COG code', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [
                { conditionType: 'companySize', companySizeValue: ['0-9'] },
                {
                  conditionType: 'geographicArea',
                  geographicAreaValue: [
                    { id: 9, name: 'Zone libre', coverageType: 'autre', inseeCode: null, updatedAt: TIMESTAMP, createdAt: TIMESTAMP },
                    { id: 10, name: 'Sans code', coverageType: 'commune', inseeCode: null, updatedAt: TIMESTAMP, createdAt: TIMESTAMP },
                  ],
                },
              ],
              modifications: [{ field: 'montant', newValue: '3 000 €' }],
            },
          ],
        }),
      )
      expect(data.variantes?.[0].conditions.regions).toBeUndefined()
      expect(data.variantes?.[0].conditions.effectif).toEqual({ min: 0, max: 9 })
    })

    it('omits a variant without any valid condition', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['other'] }],
              modifications: [{ field: 'montant', newValue: '3 000 €' }],
            },
          ],
        }),
      )
      expect(data.variantes).toBeUndefined()
    })

    it('omits a variant without any valid modification', () => {
      const data = mapAndValidate(
        buildProgram({
          variants: [
            {
              conditions: [{ conditionType: 'companySize', companySizeValue: ['0-9'] }],
              modifications: [{ field: 'montant', newValue: '   ' }],
            },
          ],
        }),
      )
      expect(data.variantes).toBeUndefined()
    })

    it('returns undefined when no variant is valid', () => {
      const data = mapAndValidate(buildProgram({ variants: [] }))
      expect(data.variantes).toBeUndefined()
    })
  })
})
