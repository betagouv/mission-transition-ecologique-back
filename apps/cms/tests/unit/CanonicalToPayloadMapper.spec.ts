import { describe, it, expect } from 'vitest'
import type { CanonicalProgramInput } from '@tee-backoffice/canonical'
import { CanonicalToPayloadMapper } from '@/services/canonical/to-payload/CanonicalToPayloadMapper'
import type { ProgramRelations } from '@/services/canonical/to-payload/ProgramRelations'
import type { MarkdownToRichText } from '@/services/canonical/rich-text/MarkdownToRichText'
import { ProgramExpiry } from '@/services/upstream-sync/ProgramExpiry'
import { richText } from './support/canonicalProgramFixtures'

const REPLACEMENT = 'r1b2c3d4e5f6g7h8i9j0klmn'

class StubMarkdownToRichText implements MarkdownToRichText {
  convert(markdown: string) {
    return richText(markdown)
  }
}

class StubRelations implements ProgramRelations {
  operatorId(name: string) {
    return ({ ADEME: 1, Bpifrance: 2 } as Record<string, number>)[name]
  }
  programIdByCanonicalId(canonicalId: string) {
    return ({ [REPLACEMENT]: 42 } as Record<string, number>)[canonicalId]
  }
  ademeThemeIdByCode(code: string) {
    return ({ '19': 30, '19_03': 31 } as Record<string, number>)[code]
  }
  areaByCogCode(code: string) {
    const areas: Record<string, { id: number; name: string; parentId?: number }> = {
      'REG-53': { id: 10, name: 'Bretagne' },
      'REG-75': { id: 11, name: 'Nouvelle-Aquitaine' },
      'DEP-40': { id: 20, name: 'Landes', parentId: 11 },
      'DEP-13': { id: 21, name: 'Bouches-du-Rhône', parentId: 12 },
    }
    return areas[code]
  }
}

const mapper = new CanonicalToPayloadMapper(new StubMarkdownToRichText(), new StubRelations())

const base: CanonicalProgramInput = {
  id: 'a1b2c3d4e5f6g7h8i9j0klmn',
  slug: 'diagnostic-energie',
  source: 'INTERNE',
  date_mise_a_jour: '2026-01-01T00:00:00+00:00',
  titre: 'Diagnostic énergie',
  description: 'Un diagnostic.',
  statut_edition: 'pret_prod',
  statut_dispositif: 'valide',
  types_aides: ['financement'],
  operateurs: { contact: { nom: 'ADEME' }, autres: [{ nom: 'Bpifrance' }] },
  url_source: 'https://example.org/diagnostic',
}

const map = (overrides: Partial<CanonicalProgramInput> = {}) => mapper.map({ ...base, ...overrides })

describe('CanonicalToPayloadMapper', () => {
  it('maps identity, operators and a publishable program', () => {
    const { data, warnings } = map()
    expect(data).toMatchObject({
      canonicalId: base.id,
      slug: 'diagnostic-energie',
      title: 'Diagnostic énergie',
      aidType: 'financement',
      operator: 1,
      otherOperators: [2],
      workflowStatus: 'publie',
      _status: 'published',
      temporarilyUnavailable: false,
    })
    expect(warnings).toEqual([])
  })

  it('keeps a program without a valid url in draft', () => {
    expect(map({ url_source: undefined }).data).toMatchObject({ workflowStatus: 'en-creation', _status: 'draft' })
  })

  it('keeps a program with an unsafe contact page url in draft', () => {
    const { data } = map({ contact_question: { type: 'url', valeur: 'javascript:alert(1)' } })
    expect(data).toMatchObject({ contactMethod: 'url', workflowStatus: 'en-creation', _status: 'draft' })
  })

  it('writes every optional field upstream does not carry as empty, never undefined', () => {
    const { data } = map({ operateurs: { contact: { nom: 'ADEME' } } })

    expect(data).toMatchObject({
      additionalInfo: null,
      otherOperators: [],
      validityStart: null,
      validityEnd: null,
      contactMethod: null,
      contactEmail: null,
      contactPageUrl: null,
      fundingAmount: null,
      loanAmount: null,
      loanDuration: null,
      taxBenefitAmount: null,
      formationRemainingCost: null,
      formationDuration: null,
      studyRemainingCost: null,
      studyDuration: null,
      variants: [],
      ademeThemes: [],
      replacedBy: null,
      metaTitle: null,
      metaDescription: null,
    })
    expect(Object.entries(data).filter(([, value]) => value === undefined)).toEqual([])
  })

  it('fails loudly on an unknown contact operator', () => {
    expect(() => map({ operateurs: { contact: { nom: 'Inconnu' } } })).toThrow('opérateur introuvable')
  })

  it('resolves the ADEME theme codes to the referential ids', () => {
    const { data, warnings } = map({ thematiques_ademe: ['19', '19_03'] })
    expect(data.ademeThemes).toEqual([30, 31])
    expect(warnings).toEqual([])
  })

  it('reports an ADEME theme code missing from the referential and keeps the others', () => {
    const { data, warnings } = map({ thematiques_ademe: ['19_03', '99_99'] })
    expect(data.ademeThemes).toEqual([31])
    expect(warnings).toEqual(['thématique ADEME inconnue du référentiel : 99_99'])
  })

  it('translates the themes back to the Payload vocabulary', () => {
    expect(map({ themes: ['energie', 'ecoconception'] }).data.themes).toEqual(['energy', 'eco-design'])
  })

  it('flags a temporarily unavailable program', () => {
    expect(map({ statut_dispositif: 'temporairement_indisponible' }).data.temporarilyUnavailable).toBe(true)
  })

  it.each([
    ['advisor', { type: 'conseiller_entreprise' as const }, { contactMethod: 'advisor', contactEmail: null, contactPageUrl: null }],
    ['email', { type: 'email' as const, valeur: 'a@b.fr' }, { contactMethod: 'email', contactEmail: 'a@b.fr', contactPageUrl: null }],
    ['url', { type: 'url' as const, valeur: 'https://x.fr' }, { contactMethod: 'url', contactEmail: null, contactPageUrl: 'https://x.fr' }],
  ])('maps a %s contact', (_label, contact_question, expected) => {
    expect(map({ contact_question }).data).toMatchObject(expected)
  })

  describe('legal category', () => {
    it('opens the program to public administrations when the category is allowed', () => {
      const { data, warnings } = map({
        eligibilite: { categorie_legale: { structure: { autorise: ['administration_publique'] } } },
      })
      expect(data.openToPublicAdministration).toBe(true)
      expect(warnings).toEqual([])
    })

    it('writes false when upstream does not carry the flag', () => {
      expect(map().data.openToPublicAdministration).toBe(false)
    })

    it('still reports a micro-entreprise restriction, which has no field', () => {
      const { data, warnings } = map({
        eligibilite: { categorie_legale: { structure: { interdit: ['micro_entrepreneur'] } } },
      })
      expect(data.openToPublicAdministration).toBe(false)
      expect(warnings).toEqual(['restriction de catégorie légale (micro-entreprises) sans champ Payload'])
    })
  })

  describe('company size', () => {
    it('picks the bucket matching the bounds exactly', () => {
      const { data } = map({ eligibilite: { effectif: { structure: { min: 50, max: 249 } } } })
      expect(data).toMatchObject({ companySize: '50-249', companySizeMin: null, companySizeMax: null })
    })

    it('falls back to specific bounds otherwise', () => {
      const { data } = map({ eligibilite: { effectif: { structure: { max: 249 } } } })
      expect(data).toMatchObject({ companySize: 'specific', companySizeMin: null, companySizeMax: 249 })
    })

    it('ignores free text without bounds', () => {
      const { data } = map({ eligibilite: { effectif: { texte: ['Moins de 250 salariés'] } } })
      expect(data.companySize).toBe('all')
    })
  })

  describe('activity sector', () => {
    const ALL = 'ABCDEFGHIJKLMNOPQRSTUV'.split('')

    it('reads every NAF 2025 section as all sectors', () => {
      expect(map({ eligibilite: { secteur_activite: { structure: { inclusions: ALL } } } }).data.activitySector).toBe('all')
    })

    it('keeps the 21 first sections as a list: NAF 2025 has 22', () => {
      const { data } = map({ eligibilite: { secteur_activite: { structure: { inclusions: ALL.slice(0, 21) } } } })
      expect(data).toMatchObject({ activitySector: 'naf-sections', nafSections: ALL.slice(0, 21) })
    })

    it('keeps a partial list of NAF sections', () => {
      const { data } = map({ eligibilite: { secteur_activite: { structure: { inclusions: ['A', 'C'] } } } })
      expect(data).toMatchObject({ activitySector: 'naf-sections', nafSections: ['A', 'C'] })
    })
  })

  describe('geography', () => {
    const geography = (secteur: NonNullable<NonNullable<CanonicalProgramInput['eligibilite']>['secteur_geographique']>) =>
      map({ eligibilite: { secteur_geographique: secteur } }).data

    it('reads the national code as a national coverage', () => {
      expect(geography({ texte: ["France et territoires d'outre-mer"], structure: { inclusions: ['PAYS-99100'] } })).toMatchObject({
        geographicCoverage: 'national',
        geographicAreas: [],
        geographicAreaFeedback: null,
      })
    })

    it('resolves region codes, whatever the free text says', () => {
      expect(geography({ texte: ['Libellé libre'], structure: { inclusions: ['REG-53'] } })).toMatchObject({
        geographicCoverage: 'regional',
        geographicAreas: [10],
        geographicAreaFeedback: null,
      })
    })

    it('lets a region win over one of its own departments, dropped as already covered', () => {
      expect(geography({ structure: { inclusions: ['DEP-40', 'REG-75', 'REG-53'] } })).toMatchObject({
        geographicCoverage: 'regional',
        geographicAreas: [11, 10],
        geographicAreaFeedback: null,
      })
    })

    it('covers both levels when a department lies outside the listed regions', () => {
      expect(geography({ structure: { inclusions: ['REG-75', 'DEP-13', 'DEP-40'] } })).toMatchObject({
        geographicCoverage: 'regional-departemental',
        geographicAreas: [11, 21],
        geographicAreaFeedback: null,
      })
    })

    it('reads departments alone as a departmental coverage', () => {
      expect(geography({ structure: { inclusions: ['DEP-40', 'DEP-13'] } })).toMatchObject({
        geographicCoverage: 'departemental',
        geographicAreas: [20, 21],
        geographicAreaFeedback: null,
      })
    })

    it('reports a code unknown to the CMS in the feedback', () => {
      expect(geography({ structure: { inclusions: ['REG-53', 'REG-99'] } })).toMatchObject({
        geographicCoverage: 'regional',
        geographicAreas: [10],
        geographicAreaFeedback: 'REG-99',
      })
    })

    it('keeps free text without codes as feedback, with no coverage', () => {
      expect(geography({ texte: ['Quelque part'] })).toMatchObject({
        geographicCoverage: null,
        geographicAreas: [],
        geographicAreaFeedback: 'Quelque part',
      })
    })
  })

  it('joins seniority and other criteria', () => {
    const { data } = map({
      eligibilite: { anciennete: { texte: ['Pas de critère'] }, autres_criteres: { texte: ['Être à jour'] } },
    })
    expect(data.otherCriteria).toEqual([{ value: 'Pas de critère' }, { value: 'Être à jour' }])
  })

  describe('amounts', () => {
    it('stores the amount in the field of the aid type', () => {
      const { data } = map({ montant: { type: 'montant du financement', valeur: "Jusqu'à 10 000 €" } })
      expect(data.fundingAmount).toBe("Jusqu'à 10 000 €")
    })

    it('empties the amount fields of the other aid types', () => {
      const { data } = map({ types_aides: ['etude'], montant: { type: 'Coût restant à charge', valeur: '500 €' } })
      expect(data).toMatchObject({ studyRemainingCost: '500 €', studyDuration: null, fundingAmount: null, loanAmount: null })
    })

    it('reports an amount the aid type has no field for', () => {
      const { data, warnings } = map({
        types_aides: ['pret'],
        montant: { type: 'montant du financement', valeur: '50 %' },
      })
      expect(data.loanAmount).toBeNull()
      expect(warnings).toEqual(['montant « montant du financement » sans champ pour le type pret'])
    })

    it('stores a financed study as a study carrying a funding amount', () => {
      const { data, warnings } = map({
        types_aides: ['financement', 'etude'],
        montant: { type: 'montant du financement', valeur: '50 %' },
      })
      expect(data).toMatchObject({ aidType: 'diagnostic-etude', fundingAmount: '50 %', studyRemainingCost: null })
      expect(warnings).toEqual([])
    })

    it('accepts the CMS label of a financed study amount', () => {
      const { data } = map({
        types_aides: ['financement', 'etude'],
        montant: { type: 'Montant du financement', valeur: '50 %' },
      })
      expect(data.fundingAmount).toBe('50 %')
    })

    it('accepts the upstream and the CMS labels of a study, amount and duration', () => {
      const upstream = map({
        types_aides: ['etude'],
        montant: { type: "coût de l'accompagnement", valeur: '1 000 €' },
        duree: { type: "durée de l'accompagnement", valeur: '3 jours' },
      })
      expect(upstream.data).toMatchObject({ studyRemainingCost: '1 000 €', studyDuration: '3 jours' })
      expect(upstream.warnings).toEqual([])

      const cms = map({ types_aides: ['etude'], montant: { type: 'Coût restant à charge', valeur: '500 €' } })
      expect(cms.data.studyRemainingCost).toBe('500 €')
    })

    it('accepts the upstream and the CMS labels of a loan duration', () => {
      const upstream = map({
        types_aides: ['pret'],
        montant: { type: 'montant du prêt', valeur: 'De 10 000 € à 100 000 €' },
        duree: { type: 'durée du prêt', valeur: 'De 3 à 7 ans' },
      })
      expect(upstream.data).toMatchObject({ loanAmount: 'De 10 000 € à 100 000 €', loanDuration: 'De 3 à 7 ans' })
      expect(upstream.warnings).toEqual([])

      const cms = map({ types_aides: ['pret'], duree: { type: 'Durée du prêt', valeur: '5 ans' } })
      expect(cms.data.loanDuration).toBe('5 ans')
    })

    it('empties the loan duration of another aid type', () => {
      const { data } = map({ types_aides: ['etude'], duree: { type: "durée de l'accompagnement", valeur: '3 jours' } })
      expect(data).toMatchObject({ studyDuration: '3 jours', loanDuration: null })
    })
  })

  it('drops advisor step links with a warning, keeping the step', () => {
    const { data, warnings } = map({
      etapes_activation: [{ description: 'Contactez un conseiller', liens: [{ conseiller_entreprise: true }] }],
    })
    expect(data.steps).toHaveLength(1)
    expect(data.steps?.[0]?.links).toEqual([])
    expect(warnings).toHaveLength(1)
  })

  it('maps variants and reports a zone unknown to the CMS', () => {
    const { data, warnings } = map({
      variantes: [
        {
          conditions: { effectif: { max: 49 }, regions: ['REG-53', 'COM-99999'] },
          modifications: { montant: { type: 'Montant du dispositif', valeur: '80 %' } },
        },
      ],
    })
    expect(data.variants?.[0]?.conditions).toEqual([
      { conditionType: 'geographicArea', geographicAreaValue: [10] },
      { conditionType: 'companySize', companySizeValue: ['0-9', '10-19', '20-49'] },
    ])
    expect(data.variants?.[0]?.modifications).toEqual([{ field: 'montant', newValue: '80 %' }])
    expect(warnings).toEqual(['zone COM-99999 inconnue du CMS (condition de variante ignorée)'])
  })

  it('leaves a live program without replacement', () => {
    expect(map().data.replacedBy).toBeNull()
  })

  it('keeps a redirected program replaced, pointing at its replacement', () => {
    const { data } = map({ statut_dispositif: 'remplace', remplace_par: REPLACEMENT })
    expect(data).toMatchObject({ workflowStatus: 'remplace', _status: 'draft', replacedBy: 42 })
  })

  it('refuses a replaced program whose replacement the CMS does not have', () => {
    expect(() => map({ statut_dispositif: 'remplace', remplace_par: 'x1b2c3d4e5f6g7h8i9j0klmn' })).toThrow(
      'dispositif remplaçant introuvable dans le CMS',
    )
  })

  describe('end date', () => {
    const mapOn = (today: string, overrides: Partial<CanonicalProgramInput>) =>
      new CanonicalToPayloadMapper(new StubMarkdownToRichText(), new StubRelations(), new ProgramExpiry(today)).map({
        ...base,
        ...overrides,
      })

    it('archives a program whose end date is past, as a draft version', () => {
      const { data } = mapOn('2026-11-24', { date_cloture: '2024-12-31' })
      expect(data).toMatchObject({ workflowStatus: 'archive', _status: 'draft', validityEnd: '2024-12-31' })
    })

    it('keeps a program published up to its last valid day', () => {
      expect(mapOn('2026-11-24', { date_cloture: '2026-11-24' }).data).toMatchObject({
        workflowStatus: 'publie',
        _status: 'published',
      })
      expect(mapOn('2026-11-24', { date_cloture: '2027-01-01' }).data.workflowStatus).toBe('publie')
    })

    it('leaves an expired program with invalid links in creation', () => {
      expect(mapOn('2026-11-24', { date_cloture: '2025-06-30', url_source: undefined }).data).toMatchObject({
        workflowStatus: 'en-creation',
        _status: 'draft',
      })
    })

    it('keeps an expired program published when it is temporarily unavailable', () => {
      const { data } = mapOn('2026-11-24', { date_cloture: '2024-12-31', statut_dispositif: 'temporairement_indisponible' })
      expect(data).toMatchObject({ workflowStatus: 'publie', _status: 'published', temporarilyUnavailable: true })
    })

    it('archives a program upstream marks as archived, whatever its end date', () => {
      const { data } = mapOn('2026-11-24', { statut_dispositif: 'archive', date_cloture: '2027-01-01' })
      expect(data).toMatchObject({ workflowStatus: 'archive', _status: 'draft' })
    })

    it('leaves an upstream archived program with invalid links in creation', () => {
      expect(mapOn('2026-11-24', { statut_dispositif: 'archive', url_source: undefined }).data.workflowStatus).toBe(
        'en-creation',
      )
    })

    it('keeps a redirected program replaced, whatever its end date', () => {
      const { data } = mapOn('2026-11-24', {
        date_cloture: '2024-12-31',
        statut_dispositif: 'remplace',
        remplace_par: REPLACEMENT,
      })
      expect(data.workflowStatus).toBe('remplace')
    })
  })
})
