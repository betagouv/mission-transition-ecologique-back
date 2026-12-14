import { describe, it, expect } from 'vitest'
import { nafCodeSchema } from '@tee-backoffice/canonical'
import { NafCodeValidator } from '@/utils/NafCodeValidator'

const INVALID = NafCodeValidator.INVALID_MESSAGE
const UNKNOWN = NafCodeValidator.UNKNOWN_MESSAGE

const validate = (value: string | null | undefined) =>
  NafCodeValidator.validate(value, {} as never)

const validateRequired = (value: string | null | undefined) =>
  NafCodeValidator.validate(value, { required: true } as never)

describe('NafCodeValidator', () => {
  it('accepts empty values on an optional field', () => {
    expect(validate(null)).toBe(true)
    expect(validate(undefined)).toBe(true)
    expect(validate('')).toBe(true)
  })

  it('rejects empty values on a required field', () => {
    expect(validateRequired(null)).toBe('Ce champ est requis.')
    expect(validateRequired(undefined)).toBe('Ce champ est requis.')
    expect(validateRequired('')).toBe('Ce champ est requis.')
  })

  // Payload stores the value as typed: a padded code would reach the pivot untrimmed.
  it.each(['C ', ' C', ' 55.3', '55.3 ', '01.11Y\n', '   '])('rejects the padded value "%s"', (code) => {
    expect(validate(code)).toBe(INVALID)
    expect(validateRequired(code)).toBe(INVALID)
  })

  it.each(['A', 'C', 'K', 'V', '55', '55.3', '86.1', '01.11', '01.11Y', '95.31G'])(
    'accepts the NAF 2025 section or code %s',
    (code) => {
      expect(validateRequired(code)).toBe(true)
    },
  )

  it.each(['W', 'c', 'AB', '5', '555', '55.', '55.123', '55.3z', '55,3', 'default', '01.11Z', '45.20A'])(
    'rejects the malformed or NAF rév. 2 code %s',
    (code) => {
      expect(validateRequired(code)).toBe(INVALID)
    },
  )

  it.each(['45', '04', '55.5', '01.10'])('rejects %s, well formed but absent from NAF 2025', (code) => {
    expect(validateRequired(code)).toBe(UNKNOWN)
  })

  it('never accepts a value the canonical NAF code schema refuses', () => {
    const samples = ['A', 'U', 'V', 'W', '45', '55', '55.3', '01.11Y', '01.11Z', '5', '55.', 'c', '55.123', 'C ', ' 55.3', '   ']
    for (const sample of samples) {
      if (validateRequired(sample) === true) expect(nafCodeSchema.safeParse(sample).success).toBe(true)
    }
  })
})
