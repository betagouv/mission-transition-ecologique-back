import { describe, expect, it } from 'vitest'
import { nafCodeSchema } from '../../src/shared/primitives'

describe('nafCodeSchema (NAF 2025)', () => {
  it.each(['A', 'K', 'V', '62', '62.1', '62.10', '62.10Y', '95.31G', '43.32H'])('accepte %s', (code) => {
    expect(nafCodeSchema.safeParse(code).success).toBe(true)
  })

  it.each(['W', 'k', '6', '62.', '62.123', '62.1Y', '01.11Z', '45.20A', '96.01B', 'ZZ'])(
    'refuse %s, mal formé ou sous-classe NAF rév. 2',
    (code) => {
      expect(nafCodeSchema.safeParse(code).success).toBe(false)
    },
  )
})
