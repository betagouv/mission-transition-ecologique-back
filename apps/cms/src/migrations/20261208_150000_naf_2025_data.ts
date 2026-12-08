import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'
import { Naf2025DataMigration } from '../services/naf/Naf2025DataMigration'

// Written by hand (no schema change): converts the stored NAF codes from NAF rév. 2
// to NAF 2025 (ADR 0017). Runs after `naf_2025`, in its own transaction, so the new
// enum value V is usable here.
export async function up({ db, payload }: MigrateUpArgs): Promise<void> {
  const report = await new Naf2025DataMigration(db).run()
  payload.logger.info(`NAF 2025 : ${JSON.stringify(report)}`)
  if (report.unreadableCanonicalRows.length > 0) {
    payload.logger.warn(
      `NAF 2025 : ${report.unreadableCanonicalRows.length} ligne(s) illisible(s) du store canonical laissée(s) telle(s) quelle(s) : ${report.unreadableCanonicalRows.join(', ')}`,
    )
  }
}

export async function down({ payload }: MigrateDownArgs): Promise<void> {
  // The conversion is lossy (J + K, split codes): there is no way back to NAF rév. 2.
  payload.logger.warn('NAF 2025 : conversion des données irréversible, rien n’est annulé')
}
