import { UpstreamFallbackSettings, UpstreamNafSettings } from '@tee-backoffice/format-adapters'
import { DeployDatabaseResetSettings } from './DeployDatabaseResetSettings'

export interface ObjectStorageSettings {
  bucket: string
  accessKeyId: string
  secretAccessKey: string
  region: string
  endpoint: string
}

/**
 * Single entry point for every environment variable read by the CMS: no
 * `process.env` access anywhere else, so the settings, their defaults and their
 * fallbacks are visible in one place.
 */
export class Config {
  /**
   * PostgreSQL connection string. Scalingo injects the addon DSN as
   * SCALINGO_POSTGRESQL_URL on prod and preprod, so those environments need no
   * database variable of their own; DATABASE_URI is the local/CI override.
   */
  static databaseUrl(): string {
    return Config.required(
      Config.first('DATABASE_URI', 'SCALINGO_POSTGRESQL_URL'),
      'DATABASE_URI (locally) or SCALINGO_POSTGRESQL_URL (Scalingo)',
    )
  }

  /** Connection pool size. Small addon plans cap connections, so stay bounded. */
  static databasePoolMax(): number {
    return Config.number('DATABASE_POOL_MAX', 5)
  }

  static payloadSecret(): string {
    return Config.required(Config.string('PAYLOAD_SECRET'), 'PAYLOAD_SECRET')
  }

  /**
   * Public base URL for the absolute links served by the API. Required in
   * production (see PublicBaseUrlResolver); elsewhere, undefined falls back to
   * the request.
   */
  static publicBaseUrl(): string | undefined {
    return Config.string('PUBLIC_BASE_URL')
  }

  static isProduction(): boolean {
    return process.env.NODE_ENV === 'production'
  }

  /** Local copy of the upstream files as a fallback: opt-in (TEE_UPSTREAM_LOCAL_FALLBACK), refused on Scalingo. */
  static upstreamFallback(): UpstreamFallbackSettings {
    return UpstreamFallbackSettings.fromEnv(process.env)
  }

  /** Nomenclature of the upstream NAF codes (TEE_UPSTREAM_NAF_NOMENCLATURE): NAF rév. 2 by default, converted at import. */
  static upstreamNaf(): UpstreamNafSettings {
    return UpstreamNafSettings.fromEnv(process.env)
  }

  /** Database wipe and reseed at deploy time (preprod only, see the settings class). */
  static deployDatabaseReset(): DeployDatabaseResetSettings {
    return DeployDatabaseResetSettings.fromEnv(process.env)
  }

  /**
   * The dev user fixtures (password = email) are seeded outside production, or
   * on an explicit TEE_SEED_DEV_USERS opt-in (preprod, first prod deploy).
   */
  static seedsDevUsers(): boolean {
    const flag = Config.string('TEE_SEED_DEV_USERS')?.toLowerCase()
    return !Config.isProduction() || flag === '1' || flag === 'true'
  }

  /**
   * Object storage for the Media uploads (Scaleway Object Storage, S3 API).
   * Undefined when the bucket is not configured: uploads then stay on the local
   * disk, which suits development but loses them at every Scalingo deploy.
   */
  static objectStorage(): ObjectStorageSettings | undefined {
    const bucket = Config.string('S3_BUCKET')
    const accessKeyId = Config.string('S3_ACCESS_KEY_ID')
    const secretAccessKey = Config.string('S3_SECRET_ACCESS_KEY')
    if (!bucket || !accessKeyId || !secretAccessKey) return undefined

    return {
      bucket,
      accessKeyId,
      secretAccessKey,
      region: Config.string('S3_REGION') ?? 'fr-par',
      endpoint: Config.string('S3_ENDPOINT') ?? 'https://s3.fr-par.scw.cloud',
    }
  }

  private static string(name: string): string | undefined {
    const value = process.env[name]?.trim()
    return value ? value : undefined
  }

  private static first(...names: string[]): string | undefined {
    for (const name of names) {
      const value = Config.string(name)
      if (value) return value
    }
    return undefined
  }

  private static number(name: string, fallback: number): number {
    const value = Number(Config.string(name))
    return Number.isFinite(value) && value > 0 ? value : fallback
  }

  private static required(value: string | undefined, expected: string): string {
    if (!value) throw new Error(`Missing environment variable: set ${expected}.`)
    return value
  }
}
