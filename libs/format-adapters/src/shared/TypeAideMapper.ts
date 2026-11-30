import type { TypeAide } from '@tee-backoffice/canonical'

/**
 * Maps the pivot's `types_aides` (8 types) to target formats.
 *
 * programs.json's `nature de l'aide` is a single FR label, whereas the pivot
 * carries a list: we keep the most salient type (financement first, cf. ADR
 * 0007) and render it as the historical accented label.
 */
export class TypeAideMapper {
  /** Historical programs.json labels (`nature de l'aide`). */
  private static readonly FR_LABEL: Record<TypeAide, string> = {
    assistance: 'assistance',
    avantage_fiscal: 'avantage fiscal',
    conseil: 'conseil',
    etude: 'étude',
    financement: 'financement',
    formation: 'formation',
    information: 'information',
    pret: 'prêt',
  }

  /** Salience order used to reduce a list to a single label. */
  private static readonly PRIORITY: readonly TypeAide[] = [
    'financement',
    'formation',
    'etude',
    'pret',
    'avantage_fiscal',
    'conseil',
    'assistance',
    'information',
  ]

  /** Etalab schema: pivot types joined by pipes. */
  static toSchema(types: readonly TypeAide[]): string {
    return types.join('|')
  }

  /** Display label (accented FR) for a single aid type. */
  static toFrLabel(type: TypeAide): string {
    return TypeAideMapper.FR_LABEL[type]
  }

  /** Display labels (accented FR), in input order. */
  static toFrLabels(types: readonly TypeAide[]): string[] {
    return types.map((type) => TypeAideMapper.toFrLabel(type))
  }

  /** Inverse table (`nature de l'aide` → type pivot), derived from {@link FR_LABEL}. */
  private static readonly LABEL_TO_TYPE: Record<string, TypeAide> = Object.fromEntries(
    Object.entries(TypeAideMapper.FR_LABEL).map(([type, label]) => [label, type as TypeAide]),
  )

  /**
   * programs.json: a single FR label (most salient type). A financed study
   * (`financement` + `etude`, Baserow « Financement-étude ») is written as
   * `étude`, the label the upstream front gives it.
   */
  static toNatureAideLabel(types: readonly TypeAide[]): string {
    if (TypeAideMapper.isFinancedStudy(types)) return TypeAideMapper.FR_LABEL.etude
    const primary = TypeAideMapper.PRIORITY.find((type) => types.includes(type)) ?? types[0]
    return primary ? TypeAideMapper.FR_LABEL[primary] : ''
  }

  /** Financed study: a study carrying a funding amount (Baserow « Financement-étude »). */
  static isFinancedStudy(types: readonly TypeAide[]): boolean {
    return types.includes('financement') && types.includes('etude')
  }

  /** `nature de l'aide` (historical label) → pivot type, or `undefined` if unknown. */
  static fromNatureAideLabel(label: string): TypeAide | undefined {
    return TypeAideMapper.LABEL_TO_TYPE[label]
  }
}
