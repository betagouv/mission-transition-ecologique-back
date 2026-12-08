import { NafRev2ToNaf2025Converter, NafSectorPriorityConverter } from '@tee-backoffice/format-adapters'
import { NAF_SECTION_LABELS } from '@/services/canonical/canonicalMappings'
import type { NafSection } from '@/constants/nafSectionsOptions'

type Json = Record<string, unknown>

/**
 * Converts the NAF codes of a stored canonical program or project from NAF rév.
 * 2 to NAF 2025, for the one-off migration of the canonical store (ADR 0017).
 * Returns `null` when the document holds no NAF code to convert.
 */
export class Naf2025CanonicalDataConverter {
  /** Section labels the CMS wrote in `secteur_activite.texte` before NAF 2025. */
  private static readonly NAF_REV2_SECTION_LABELS: Readonly<Record<string, string>> = {
    A: 'A : Agriculture, sylviculture et pêche',
    B: 'B : Industries extractives',
    C: 'C : Industrie manufacturière',
    D: "D : Production et distribution d'électricité, de gaz, de vapeur et d'air conditionné",
    E: "E : Production et distribution d'eau ; assainissement, gestion des déchets et dépollution",
    F: 'F : Construction',
    G: "G : Commerce ; réparation d'automobiles et de motocycles",
    H: 'H : Transports et entreposage',
    I: 'I : Hébergement et restauration',
    J: 'J : Information et communication',
    K: "K : Activités financières et d'assurance",
    L: 'L : Activités immobilières',
    M: 'M : Activités spécialisées, scientifiques et techniques',
    N: 'N : Activités de services administratifs et de soutien',
    O: 'O : Administration publique',
    P: 'P : Enseignement',
    Q: 'Q : Santé humaine et action sociale',
    R: 'R : Arts, spectacles et activités récréatives',
    S: 'S : Autres activités de services',
    T: "T : Activités des ménages en tant qu'employeurs",
    U: 'U : Activités extra-territoriales',
  }

  static program(data: Json): Json | null {
    const eligibilite = Naf2025CanonicalDataConverter.object(data['eligibilite'])
    const secteur = Naf2025CanonicalDataConverter.object(eligibilite?.['secteur_activite'])
    const structure = Naf2025CanonicalDataConverter.object(secteur?.['structure'])
    if (!eligibilite || !secteur || !structure) return null

    const inclusions = Naf2025CanonicalDataConverter.strings(structure['inclusions'])
    const exclusions = Naf2025CanonicalDataConverter.strings(structure['exclusions'])
    const convertedInclusions = NafRev2ToNaf2025Converter.convertCodes(inclusions)
    const nextStructure: Json = { ...structure, inclusions: convertedInclusions }
    if (structure['exclusions'] !== undefined) nextStructure['exclusions'] = NafRev2ToNaf2025Converter.convertCodes(exclusions)

    const nextSecteur: Json = { ...secteur, structure: nextStructure }
    const texte = Naf2025CanonicalDataConverter.sectionLabels(secteur['texte'], inclusions, convertedInclusions)
    if (texte) nextSecteur['texte'] = texte
    return { ...data, eligibilite: { ...eligibilite, secteur_activite: nextSecteur } }
  }

  static project(data: Json): Json | null {
    const secteurs = data['secteurs']
    const priorite = Naf2025CanonicalDataConverter.object(data['priorite'])
    const parSecteur = priorite?.['par_secteur']
    if (!Array.isArray(secteurs) && !Array.isArray(parSecteur)) return null

    const next: Json = { ...data }
    if (Array.isArray(secteurs)) next['secteurs'] = NafRev2ToNaf2025Converter.convertCodes(Naf2025CanonicalDataConverter.strings(secteurs))
    if (priorite && Array.isArray(parSecteur)) {
      const entries = parSecteur
        .map((entry) => Naf2025CanonicalDataConverter.object(entry))
        .filter((entry): entry is Json => entry !== undefined)
        .map((entry) => ({ code: String(entry['code_naf']), priority: Number(entry['priorite']) }))
      const { priorities } = NafSectorPriorityConverter.convert(entries)
      next['priorite'] = { ...priorite, par_secteur: priorities.map(({ code, priority }) => ({ code_naf: code, priorite: priority })) }
    }
    return next
  }

  /**
   * The labels the CMS derives from the selected sections are rewritten in NAF
   * 2025; a free text (upstream wording) is left as is.
   */
  private static sectionLabels(texte: unknown, before: readonly string[], after: readonly string[]): string[] | undefined {
    if (!Array.isArray(texte) || before.length === 0) return undefined
    const legacy = before.map((code) => Naf2025CanonicalDataConverter.NAF_REV2_SECTION_LABELS[code])
    const derived = texte.length === legacy.length && texte.every((label, index) => label === legacy[index])
    if (!derived || !after.every((code) => code in NAF_SECTION_LABELS)) return undefined
    return after.map((code) => NAF_SECTION_LABELS[code as NafSection])
  }

  private static object(value: unknown): Json | undefined {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : undefined
  }

  private static strings(value: unknown): string[] {
    return Array.isArray(value) ? value.map(String) : []
  }
}
