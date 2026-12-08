import type { CanonicalProgramInput, TypeAide } from '@tee-backoffice/canonical'
import { TerritoryNameResolver } from '../shared/TerritoryNameResolver'
import { ThemeMapper } from '../shared/ThemeMapper'
import { TypeAideMapper } from '../shared/TypeAideMapper'
import { UpstreamAmountLabels } from './UpstreamAmountLabels'
import { NafRev2ToNaf2025Converter } from '../naf/NafRev2ToNaf2025Converter'
import { UpstreamNafSettings } from '../naf/UpstreamNafSettings'

export interface TeeImporterOptions {
  /**
   * Nomenclature of the NAF sections read (ADR 0017). Default: NAF rév. 2,
   * converted to NAF 2025. NAF 2025 is read as is: upstream once it has
   * switched (`TEE_UPSTREAM_NAF_NOMENCLATURE`), or a file the back-office wrote
   * itself (`TeeExporter` self-check).
   */
  upstreamNaf?: UpstreamNafSettings
}

type EligibiliteInput = NonNullable<CanonicalProgramInput['eligibilite']>
type ContactQuestionInput = NonNullable<CanonicalProgramInput['contact_question']>
type EtapeInput = NonNullable<CanonicalProgramInput['etapes_activation']>[number]
type LienInput = NonNullable<EtapeInput['liens']>[number]
type VarianteInput = NonNullable<CanonicalProgramInput['variantes']>[number]
type VarianteConditionsInput = VarianteInput['conditions']
type VarianteModificationsInput = VarianteInput['modifications']
type VarianteOperateursInput = NonNullable<VarianteModificationsInput['operateurs']>

/** Raw programs.json record (loose: dynamic montant/durée keys, free extras). */
export type TeeRecord = Record<string, unknown>

/** programs.json eligibilityData.company shape (best-effort, all fields optional). */
interface SourceCompany {
  allowedNafSections?: string[]
  minEmployees?: string
  maxEmployees?: string
  allowedRegion?: string[]
  excludeMicroentrepreneur?: boolean
  openToPublicAdministration?: boolean
}

/**
 * The single reader of the upstream `programs.json` format: the daily canonical
 * import and the CMS seed (through `CanonicalToPayloadMapper`) both go through
 * it, so a format change is handled in one place.
 *
 * Rebuilds a raw `CanonicalProgramInput` from an iso `programs.json` record
 * (without `publicodes` or `activable en autonomie`). Inverse of
 * {@link TeeExporter}. Pure transformation; no validation (that is the role of
 * `CanonicalProgramValidator`).
 *
 * Pivot-only fields absent from programs.json (`id` cuid2, `source`,
 * `date_mise_a_jour`) are filled with placeholders: they are never re-emitted on
 * export, so they don't affect the round-trip.
 *
 * Upstream NAF sections are NAF rév. 2 unless declared NAF 2025
 * (`UpstreamNafSettings`): they are converted to NAF 2025 here, the only place
 * where they enter the back-office (ADR 0017).
 */
export class TeeImporter {
  private readonly upstreamNaf: UpstreamNafSettings

  constructor(options: TeeImporterOptions = {}) {
    this.upstreamNaf = options.upstreamNaf ?? UpstreamNafSettings.nafRev2()
  }

  // A real cuid2 (round-trip-safe placeholder): `id` is never re-emitted by the
  // exporter, so a constant valid value is enough to pass validation.
  private static readonly PLACEHOLDER_ID = 'tz4a98xxat96iws9zmbrgj3a'
  private static readonly PLACEHOLDER_DATE = '2026-01-01T00:00:00+00:00'

  /** Fixed programs.json keys; everything else is a dynamic montant/durée key. */
  private static readonly KNOWN_KEYS: ReadonlySet<string> = new Set([
    'id',
    'type',
    'titre',
    'promesse',
    'description',
    'description longue',
    'metaTitre',
    'metaDescription',
    'illustration',
    'opérateur de contact',
    'autres opérateurs',
    'contact question',
    "nature de l'aide",
    'url',
    'début de validité',
    'fin de validité',
    'aide temporairement indisponible',
    'aide archivée',
    'objectifs',
    "conditions d'éligibilité",
    'eligibilityData',
    'champs conditionnels',
    'publicodes',
    'activable en autonomie',
  ])

  /**
   * NAF rév. 2 sections → NAF 2025 (majority rule). An unknown letter is kept
   * as is, for the pivot validation to refuse it rather than lose it silently.
   */
  private nafSections(sections: readonly string[]): string[] {
    return this.upstreamNaf.convertsFromNafRev2() ? NafRev2ToNaf2025Converter.convertCodes(sections) : [...new Set(sections)]
  }

  import(record: TeeRecord): CanonicalProgramInput {
    const natureLabel = this.str(record["nature de l'aide"]) ?? ''
    const typeAide = TypeAideMapper.fromNatureAideLabel(natureLabel)
    const { montant, duree } = this.montantDuree(record)

    const input: CanonicalProgramInput = {
      id: TeeImporter.PLACEHOLDER_ID,
      slug: this.str(record['id']) ?? '',
      source: 'INTERNE',
      date_mise_a_jour: TeeImporter.PLACEHOLDER_DATE,
      titre: this.str(record['titre']) ?? '',
      description: this.str(record['description']) ?? '',
      statut_edition: 'pret_prod',
      statut_dispositif: this.statutDispositif(record),
      types_aides: this.typesAides(typeAide, montant),
      operateurs: this.operateurs(record),
    }

    const promesse = this.str(record['promesse'])
    if (promesse) input.promesse = promesse
    const descriptionLongue = this.str(record['description longue'])
    if (descriptionLongue) input.description_longue = descriptionLongue

    const meta = this.meta(record)
    if (meta) input.meta = meta

    // `illustration` is intentionally not imported: programs.json carries 3 generic
    // stock paths (images/*.webp), irrelevant data the round-trip excludes.

    const contact = this.contactQuestion(record)
    if (contact) input.contact_question = contact

    const url = this.url(record['url'])
    if (url) input.url_source = url

    const dateOuverture = this.isoDate(record['début de validité'])
    if (dateOuverture) input.date_ouverture = dateOuverture
    const dateCloture = this.isoDate(record['fin de validité'])
    if (dateCloture) input.date_cloture = dateCloture

    if (montant) input.montant = montant
    if (duree) input.duree = duree

    const etapes = this.etapes(record)
    if (etapes) input.etapes_activation = etapes

    const eligibilite = this.eligibilite(record)
    if (eligibilite) input.eligibilite = eligibilite

    const themes = this.themes(record)
    if (themes) input.themes = themes

    const ademeThemes = this.ademeThemes(record)
    if (ademeThemes) input.thematiques_ademe = ademeThemes

    const variantes = this.variantes(record)
    if (variantes) input.variantes = variantes

    return input
  }

  /** `champs conditionnels` → pivot `variantes`. Inverse of `TeeExporter`. */
  private variantes(record: TeeRecord): VarianteInput[] | undefined {
    const champs = Array.isArray(record['champs conditionnels'])
      ? (record['champs conditionnels'] as TeeRecord[])
      : []
    const variantes = champs
      .map((champ): VarianteInput | undefined => {
        const conditions = this.varianteConditions(champ)
        const modifications = this.varianteModifications(champ)
        return conditions && modifications ? { conditions, modifications } : undefined
      })
      .filter((variante): variante is VarianteInput => variante !== undefined)
    return variantes.length > 0 ? variantes : undefined
  }

  /** `effectif >= n` / `effectif <= n` → AND interval ; `région = Nom` → OR regions. */
  private varianteConditions(champ: TeeRecord): VarianteConditionsInput | undefined {
    const lines = [...this.strArray(champ['toutes ces conditions']), ...this.strArray(champ['une de ces conditions'])]
    let min: number | undefined
    let max: number | undefined
    const names: string[] = []
    for (const line of lines) {
      const minMatch = /^effectif\s*>=\s*(\d+)$/.exec(line)
      const maxMatch = /^effectif\s*<=\s*(\d+)$/.exec(line)
      const regionMatch = /^r[ée]gion\s*=\s*(.+)$/.exec(line)
      if (minMatch) min = Number(minMatch[1])
      else if (maxMatch) max = Number(maxMatch[1])
      else if (regionMatch) names.push(regionMatch[1].trim())
    }
    const conditions: VarianteConditionsInput = {}
    if (min !== undefined || max !== undefined) {
      conditions.effectif = { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) }
    }
    const regions = TerritoryNameResolver.codesOf(names)
    if (regions.length > 0) conditions.regions = regions
    return conditions.effectif || conditions.regions ? conditions : undefined
  }

  private varianteModifications(champ: TeeRecord): VarianteModificationsInput | undefined {
    const modifications: VarianteModificationsInput = {}

    const operateurs = this.varianteOperateurs(champ)
    if (operateurs) modifications.operateurs = operateurs

    const url = this.url(champ['url'])
    if (url) modifications.url_source = url

    const montant = this.str(champ['Montant du dispositif'])
    if (montant) modifications.montant = { type: 'Montant du dispositif', valeur: montant }

    const duree = this.str(champ['Durée du dispositif'])
    if (duree) modifications.duree = { type: 'Durée du dispositif', valeur: duree }

    const eligibilite = this.varianteEligibilite(champ)
    if (eligibilite) modifications.eligibilite = eligibilite

    return Object.keys(modifications).length > 0 ? modifications : undefined
  }

  private varianteOperateurs(champ: TeeRecord): VarianteOperateursInput | undefined {
    const contactNom = this.str(champ['opérateur de contact'])
    const autres = this.strArray(champ['autres opérateurs']).map((nom) => ({ nom }))
    if (!contactNom && autres.length === 0) return undefined
    return {
      ...(contactNom ? { contact: { nom: contactNom } } : {}),
      ...(autres.length > 0 ? { autres } : {}),
    }
  }

  /** Variant overrides of eligibility text (taille, autres critères). */
  private varianteEligibilite(champ: TeeRecord): EligibiliteInput | undefined {
    const eligibilite: EligibiliteInput = {}
    const taille = this.str(champ['Eligibilité taille'])
    if (taille) eligibilite.effectif = { texte: [taille] }
    const autres = this.strArray(champ["autres critères d'éligibilité"])
    if (autres.length > 0) eligibilite.autres_criteres = { texte: autres }
    return Object.keys(eligibilite).length > 0 ? eligibilite : undefined
  }

  private operateurs(record: TeeRecord): CanonicalProgramInput['operateurs'] {
    const autres = this.strArray(record['autres opérateurs']).map((nom) => ({ nom }))
    return {
      contact: { nom: this.str(record['opérateur de contact']) ?? '' },
      ...(autres.length > 0 ? { autres } : {}),
    }
  }

  private meta(record: TeeRecord): CanonicalProgramInput['meta'] {
    const titre = this.str(record['metaTitre'])
    const description = this.str(record['metaDescription'])
    if (!titre || !description) return undefined
    return { titre, description }
  }

  /** `mailto:…` → email · `formulaire` → conseiller_entreprise · URL brute → url. */
  private contactQuestion(record: TeeRecord): ContactQuestionInput | undefined {
    const value = this.str(record['contact question'])
    if (!value) return undefined
    if (value.startsWith('mailto:')) return { type: 'email', valeur: value.slice('mailto:'.length) }
    if (value === 'formulaire') return { type: 'conseiller_entreprise' }
    return { type: 'url', valeur: this.url(value) ?? value }
  }

  private statutDispositif(record: TeeRecord): CanonicalProgramInput['statut_dispositif'] {
    if (this.str(record['aide archivée']) === 'oui') return 'archive'
    if (this.str(record['aide temporairement indisponible']) === 'oui') return 'temporairement_indisponible'
    return 'valide'
  }

  /**
   * The front writes a Baserow « Financement-étude » as an `étude` carrying a
   * funding amount (front commit 65d83ee1, PR #928): it is read back as both types.
   */
  private typesAides(typeAide: TypeAide | undefined, montant: CanonicalProgramInput['montant']): TypeAide[] {
    if (!typeAide) return []
    const financed =
      typeAide === 'etude' &&
      montant !== undefined &&
      UpstreamAmountLabels.montantLabels('financement').includes(montant.type.trim().toLowerCase())
    return financed ? ['financement', 'etude'] : [typeAide]
  }

  /** A single montant/duree pair: the dynamic key carries the label (a "durée …" key → duree). */
  private montantDuree(record: TeeRecord): {
    montant?: CanonicalProgramInput['montant']
    duree?: CanonicalProgramInput['duree']
  } {
    let montant: CanonicalProgramInput['montant']
    let duree: CanonicalProgramInput['duree']
    for (const [key, raw] of Object.entries(record)) {
      if (TeeImporter.KNOWN_KEYS.has(key)) continue
      const valeur = this.str(raw)
      if (!valeur) continue
      if (/dur[ée]e/i.test(key)) {
        duree ??= { type: key, valeur }
      } else {
        montant ??= { type: key, valeur }
      }
    }
    return { montant, duree }
  }

  private etapes(record: TeeRecord): EtapeInput[] | undefined {
    const objectifs = Array.isArray(record['objectifs']) ? (record['objectifs'] as TeeRecord[]) : []
    const etapes = objectifs
      .map((objectif): EtapeInput | undefined => {
        const description = this.str(objectif['description'])
        if (!description) return undefined
        const liens = this.liens(objectif['liens'])
        return liens.length > 0 ? { description, liens } : { description }
      })
      .filter((etape): etape is EtapeInput => etape !== undefined)
    return etapes.length > 0 ? etapes : undefined
  }

  private liens(raw: unknown): LienInput[] {
    const liens = Array.isArray(raw) ? (raw as TeeRecord[]) : []
    return liens
      .map((lien): LienInput | undefined => {
        if (lien['formulaire'] === true) return { conseiller_entreprise: true }
        const url = this.url(lien['lien'])
        const texte = this.str(lien['texte'])
        return url && texte ? { texte, url } : undefined
      })
      .filter((lien): lien is LienInput => lien !== undefined)
  }

  private eligibilite(record: TeeRecord): EligibiliteInput | undefined {
    const conditions = this.asRecord(record["conditions d'éligibilité"])
    const company = (this.asRecord(this.asRecord(record['eligibilityData'])?.['company']) ?? {}) as SourceCompany
    const eligibilite: EligibiliteInput = {}

    const taille = this.strArray(conditions?.["taille de l'entreprise"])
    const effectifStructure = this.effectifStructure(company)
    if (taille.length > 0 || effectifStructure) {
      eligibilite.effectif = {
        ...(taille.length > 0 ? { texte: taille } : {}),
        ...(effectifStructure ? { structure: effectifStructure } : {}),
      }
    }

    const categorieLegale = this.categorieLegale(company)
    if (categorieLegale) eligibilite.categorie_legale = categorieLegale

    const secteurActiviteTexte = this.strArray(conditions?.["secteur d'activité"])
    const nafSections = this.nafSections(company.allowedNafSections ?? [])
    if (secteurActiviteTexte.length > 0 || nafSections.length > 0) {
      eligibilite.secteur_activite = {
        ...(secteurActiviteTexte.length > 0 ? { texte: secteurActiviteTexte } : {}),
        ...(nafSections.length > 0 ? { structure: { inclusions: nafSections } } : {}),
      }
    }

    const secteurGeoTexte = this.strArray(conditions?.['secteur géographique'])
    const inclusions = this.territoires(company.allowedRegion ?? [], secteurGeoTexte)
    if (secteurGeoTexte.length > 0 || inclusions.length > 0) {
      eligibilite.secteur_geographique = {
        ...(secteurGeoTexte.length > 0 ? { texte: secteurGeoTexte } : {}),
        ...(inclusions.length > 0 ? { structure: { inclusions } } : {}),
      }
    }

    const anciennete = this.strArray(conditions?.["nombre d'années d'activité"])
    if (anciennete.length > 0) eligibilite.anciennete = { texte: anciennete }

    const autres = this.strArray(conditions?.["autres critères d'éligibilité"])
    if (autres.length > 0) eligibilite.autres_criteres = { texte: autres }

    return Object.keys(eligibilite).length > 0 ? eligibilite : undefined
  }

  private categorieLegale(company: SourceCompany): EligibiliteInput['categorie_legale'] | undefined {
    const structure: NonNullable<NonNullable<EligibiliteInput['categorie_legale']>['structure']> = {}
    if (company.openToPublicAdministration) structure.autorise = ['administration_publique']
    if (company.excludeMicroentrepreneur) structure.interdit = ['micro_entrepreneur']
    return Object.keys(structure).length > 0 ? { structure } : undefined
  }

  /**
   * `allowedRegion` (what the TEE front filters on, regions and departments
   * mixed) as COG codes; without it, the national wording of the free text
   * becomes `PAYS-99100`.
   */
  private territoires(allowedRegion: string[], texte: string[]): string[] {
    const codes = TerritoryNameResolver.codesOf(allowedRegion)
    if (codes.length > 0) return codes
    const names = texte.flatMap((value) => value.split(','))
    return names.some((name) => TerritoryNameResolver.isNational(name)) ? [TerritoryNameResolver.NATIONAL_CODE] : []
  }

  private effectifStructure(company: SourceCompany): { min?: number; max?: number } | undefined {
    const min = company.minEmployees !== undefined ? Number(company.minEmployees) : undefined
    const max = company.maxEmployees !== undefined ? Number(company.maxEmployees) : undefined
    if (min === undefined && max === undefined) return undefined
    return { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) }
  }

  private themes(record: TeeRecord): CanonicalProgramInput['themes'] {
    const priority = this.strArray(this.asRecord(record['eligibilityData'])?.['priorityObjectives'])
    const themes = ThemeMapper.toFrenchList(priority)
    return themes.length > 0 ? themes : undefined
  }

  /** `DD/MM/YYYY` → `YYYY-MM-DD`. */
  private isoDate(value: unknown): string | undefined {
    const text = this.str(value)
    if (!text) return undefined
    const [day, month, year] = text.split('/')
    if (!day || !month || !year) return undefined
    return `${year}-${month}-${day}`
  }

  private str(value: unknown): string | undefined {
    return typeof value === 'string' && value.length > 0 ? value : undefined
  }

  /** Upstream sometimes wraps a link in markdown autolink brackets: `<https://…>`. */
  private url(value: unknown): string | undefined {
    const url = this.str(value)?.trim()
    return url?.replace(/^<(.+)>$/, '$1') || undefined
  }

  /** Codes kept as published: the CMS checks them against the referential. */
  private ademeThemes(record: TeeRecord): CanonicalProgramInput['thematiques_ademe'] {
    const codes = [...new Set(this.strArray(record['ademeThemes']))]
    return codes.length > 0 ? codes : undefined
  }

  private strArray(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
  }

  private asRecord(value: unknown): TeeRecord | undefined {
    return typeof value === 'object' && value !== null ? (value as TeeRecord) : undefined
  }
}
