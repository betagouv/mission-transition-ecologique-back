import type { TextFieldSingleValidation } from 'payload'
import { nafCodeSchema } from '@tee-backoffice/canonical'
import { Naf2025Nomenclature } from '@tee-backoffice/format-adapters'

/**
 * Validation for a NAF 2025 section or code text field (`K`, `62`, `62.1`,
 * `62.10Y`, ADR 0017).
 *
 * Delegates the format to `nafCodeSchema` of the canonical format, so a value
 * accepted here is never refused by the pivot, then checks that the code exists
 * in NAF 2025 (a NAF rév. 2 division such as `45` has the right format). The raw
 * value is checked, untrimmed: Payload stores it as typed. A custom `validate`
 * replaces Payload's built-in `required` check, hence the explicit handling of
 * the flag.
 */
export class NafCodeValidator {
  static readonly INVALID_MESSAGE = 'Code NAF 2025 invalide. Exemples attendus : K, 62, 62.1, 62.10Y.'
  static readonly UNKNOWN_MESSAGE = 'Ce code n’existe pas dans la NAF 2025.'
  private static readonly REQUIRED_MESSAGE = 'Ce champ est requis.'

  static readonly validate: TextFieldSingleValidation = (value, options) => {
    if (value == null || value === '') {
      return options?.required ? NafCodeValidator.REQUIRED_MESSAGE : true
    }
    if (!nafCodeSchema.safeParse(value).success) return NafCodeValidator.INVALID_MESSAGE
    return Naf2025Nomenclature.exists(value) ? true : NafCodeValidator.UNKNOWN_MESSAGE
  }
}
