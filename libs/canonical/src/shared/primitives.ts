import { z } from 'zod'

/**
 * Shared building blocks for the canonical (pivot) format. Branded primitives
 * give nominal typing (a `Siren` is not a `CogCode`, though both are strings).
 * Brands are produced by parsing — consumers never construct them by hand.
 */

/** Non-empty, trimmed string. */
export const nonEmptyStringSchema = z.string().trim().min(1)

/** Markdown content. Free text; length constraints applied per field. */
export const markdownSchema = z.string()

/** CUID2 identifier — generated upstream, only validated here. */
export const cuid2Schema = z.string().cuid2().brand<'Cuid2'>()
export type Cuid2 = z.infer<typeof cuid2Schema>

const KEBAB_CASE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const KEBAB_CASE_MESSAGE = 'slug invalide (kebab-case attendu)'

/** URL-readable identifier, e.g. `aide-decarbonation-industrie`. */
export const slugSchema = z.string().regex(KEBAB_CASE_SLUG, KEBAB_CASE_MESSAGE).brand<'Slug'>()
export type Slug = z.infer<typeof slugSchema>

/**
 * Slug kept verbatim from a former URL (apostrophe, capital letter), so a
 * redirect tombstone answers under the exact old address. Only a `remplace`
 * program may carry one: see {@link refineKebabCaseSlug}.
 */
export const legacySlugSchema = z
  .string()
  .regex(/^[^\s/]+$/, 'slug invalide (ni espace ni /)')
  .brand<'Slug'>()

/** Enforces kebab-case on `field` unless the program is replaced (redirect tombstone). */
export const refineKebabCaseSlug =
  (field: string, isReplaced: (data: Record<string, unknown>) => boolean) =>
  (data: Record<string, unknown>, ctx: z.RefinementCtx): void => {
    const slug = data[field]
    if (typeof slug !== 'string' || isReplaced(data) || KEBAB_CASE_SLUG.test(slug)) return
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: KEBAB_CASE_MESSAGE })
  }

/** ISO 8601 date (`2025-12-31`). */
export const isoDateSchema = z.string().date()

/** ISO 8601 date-time with offset (`2026-03-19T17:00:00+01:00`). */
export const isoDateTimeSchema = z.string().datetime({ offset: true })

/** Date or date-time (used by `date_cloture`). */
export const isoDateOrDateTimeSchema = z.union([isoDateSchema, isoDateTimeSchema])

/** SIREN — 9 digits. */
export const sirenSchema = z
  .string()
  .regex(/^\d{9}$/, 'SIREN invalide (9 chiffres attendus)')
  .brand<'Siren'>()
export type Siren = z.infer<typeof sirenSchema>

/**
 * NAF 2025 code (NACE rév. 2.1, ADR 0017): a section (`A` to `V`), division
 * (`62`), group (`62.1`), class (`62.10`) or subclass (`62.10Y`). A NAF rév. 2
 * subclass (suffix `Z`, `A` to `F`) is refused, so an unconverted upstream code
 * cannot slip in; existence in the nomenclature is checked by the CMS.
 */
export const nafCodeSchema = z
  .string()
  .regex(/^([A-V]|\d{2}(\.\d{1,2})?|\d{2}\.\d{2}[G-Y])$/, 'code NAF 2025 invalide (ex: 62.10Y, 62 ou K)')
  .brand<'NafCode'>()
export type NafCode = z.infer<typeof nafCodeSchema>

const URL_PROTOCOLS: readonly string[] = ['http:', 'https:', 'mailto:']

/**
 * Link a front can render safely: http(s) or mailto only (no `javascript:` or
 * `data:`), and an http(s) host that is a real domain, so a `file:///` path
 * pasted behind `https://` (hostname `file`) is rejected. Same rule as the
 * CMS `UrlValidator`.
 */
function isSafeUrl(value: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return false
  }
  if (!URL_PROTOCOLS.includes(parsed.protocol)) return false
  if (parsed.protocol === 'mailto:') return true
  return parsed.hostname === 'localhost' || parsed.hostname.includes('.')
}

/** Absolute http(s) or mailto URL (see `isSafeUrl`). */
export const urlSchema = z
  .string()
  .url()
  .refine(isSafeUrl, { message: 'URL invalide (http, https ou mailto vers un domaine attendu)' })

/**
 * Numeric interval, bounds included (headcount). Bounds optional: `{ min: 3 }`
 * = "from 3", `{ max: 49 }` = "up to 49".
 */
export const intervalleSchema = z
  .object({
    min: z.number().int().nonnegative().optional(),
    max: z.number().int().nonnegative().optional(),
  })
  .refine((i) => i.min !== undefined || i.max !== undefined, {
    message: 'au moins une borne (min ou max) est requise',
  })
  .refine((i) => i.min === undefined || i.max === undefined || i.min <= i.max, {
    message: 'min doit être inférieur ou égal à max',
  })
export type Intervalle = z.infer<typeof intervalleSchema>
