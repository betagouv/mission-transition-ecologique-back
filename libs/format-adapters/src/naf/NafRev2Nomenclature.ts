import correspondence from './data/nafrev2-naf2025.json'
import type { NafCorrespondenceData, NafEntry } from './naf-data.types'

const DATA: NafCorrespondenceData = correspondence as NafCorrespondenceData

/**
 * NAF rév. 2, the nomenclature the upstream files are written in. Read only at
 * the upstream boundary (import) and by the change report: nothing else in the
 * back-office holds NAF rév. 2 codes.
 */
export class NafRev2Nomenclature {
  private static readonly SECTIONS: ReadonlyArray<NafEntry & { from: number; to: number }> = [
    { code: 'A', label: 'Agriculture, sylviculture et pêche', from: 1, to: 3 },
    { code: 'B', label: 'Industries extractives', from: 5, to: 9 },
    { code: 'C', label: 'Industrie manufacturière', from: 10, to: 33 },
    { code: 'D', label: "Production et distribution d'électricité, de gaz, de vapeur et d'air conditionné", from: 35, to: 35 },
    { code: 'E', label: "Production et distribution d'eau ; assainissement, gestion des déchets et dépollution", from: 36, to: 39 },
    { code: 'F', label: 'Construction', from: 41, to: 43 },
    { code: 'G', label: "Commerce ; réparation d'automobiles et de motocycles", from: 45, to: 47 },
    { code: 'H', label: 'Transports et entreposage', from: 49, to: 53 },
    { code: 'I', label: 'Hébergement et restauration', from: 55, to: 56 },
    { code: 'J', label: 'Information et communication', from: 58, to: 63 },
    { code: 'K', label: "Activités financières et d'assurance", from: 64, to: 66 },
    { code: 'L', label: 'Activités immobilières', from: 68, to: 68 },
    { code: 'M', label: 'Activités spécialisées, scientifiques et techniques', from: 69, to: 75 },
    { code: 'N', label: 'Activités de services administratifs et de soutien', from: 77, to: 82 },
    { code: 'O', label: 'Administration publique', from: 84, to: 84 },
    { code: 'P', label: 'Enseignement', from: 85, to: 85 },
    { code: 'Q', label: 'Santé humaine et action sociale', from: 86, to: 88 },
    { code: 'R', label: 'Arts, spectacles et activités récréatives', from: 90, to: 93 },
    { code: 'S', label: 'Autres activités de services', from: 94, to: 96 },
    { code: 'T', label: "Activités des ménages en tant qu'employeurs", from: 97, to: 98 },
    { code: 'U', label: 'Activités extra-territoriales', from: 99, to: 99 },
  ]

  private static readonly subclassLabels = new Map(DATA.rows.map((row) => [row.from, row.fromLabel]))

  /** The 21 sections, A to U. */
  static sections(): readonly NafEntry[] {
    return NafRev2Nomenclature.SECTIONS.map(({ code, label }) => ({ code, label }))
  }

  static subclasses(): string[] {
    return [...NafRev2Nomenclature.subclassLabels.keys()]
  }

  static isSection(code: string): boolean {
    return NafRev2Nomenclature.SECTIONS.some((section) => section.code === code)
  }

  /** Section of a code at any level, or `undefined` for an unknown division. */
  static sectionOf(code: string): string | undefined {
    if (/^[A-Z]$/.test(code)) return NafRev2Nomenclature.isSection(code) ? code : undefined
    const division = Number.parseInt(code.slice(0, 2), 10)
    if (Number.isNaN(division)) return undefined
    return NafRev2Nomenclature.SECTIONS.find((section) => division >= section.from && division <= section.to)?.code
  }

  static label(code: string): string | undefined {
    return (
      NafRev2Nomenclature.SECTIONS.find((section) => section.code === code)?.label ??
      NafRev2Nomenclature.subclassLabels.get(code)
    )
  }
}
