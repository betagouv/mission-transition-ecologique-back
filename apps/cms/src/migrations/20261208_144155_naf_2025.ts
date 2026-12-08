import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_programs_naf_sections" ADD VALUE 'V';
  ALTER TYPE "public"."enum__programs_v_version_naf_sections" ADD VALUE 'V';
  ALTER TYPE "public"."enum_projects_sectors" ADD VALUE 'V';
  ALTER TYPE "public"."enum__projects_v_version_sectors" ADD VALUE 'V';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "programs_naf_sections" ALTER COLUMN "value" SET DATA TYPE text;
  DROP TYPE "public"."enum_programs_naf_sections";
  CREATE TYPE "public"."enum_programs_naf_sections" AS ENUM('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U');
  ALTER TABLE "programs_naf_sections" ALTER COLUMN "value" SET DATA TYPE "public"."enum_programs_naf_sections" USING "value"::"public"."enum_programs_naf_sections";
  ALTER TABLE "_programs_v_version_naf_sections" ALTER COLUMN "value" SET DATA TYPE text;
  DROP TYPE "public"."enum__programs_v_version_naf_sections";
  CREATE TYPE "public"."enum__programs_v_version_naf_sections" AS ENUM('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U');
  ALTER TABLE "_programs_v_version_naf_sections" ALTER COLUMN "value" SET DATA TYPE "public"."enum__programs_v_version_naf_sections" USING "value"::"public"."enum__programs_v_version_naf_sections";
  ALTER TABLE "projects_sectors" ALTER COLUMN "value" SET DATA TYPE text;
  DROP TYPE "public"."enum_projects_sectors";
  CREATE TYPE "public"."enum_projects_sectors" AS ENUM('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U');
  ALTER TABLE "projects_sectors" ALTER COLUMN "value" SET DATA TYPE "public"."enum_projects_sectors" USING "value"::"public"."enum_projects_sectors";
  ALTER TABLE "_projects_v_version_sectors" ALTER COLUMN "value" SET DATA TYPE text;
  DROP TYPE "public"."enum__projects_v_version_sectors";
  CREATE TYPE "public"."enum__projects_v_version_sectors" AS ENUM('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U');
  ALTER TABLE "_projects_v_version_sectors" ALTER COLUMN "value" SET DATA TYPE "public"."enum__projects_v_version_sectors" USING "value"::"public"."enum__projects_v_version_sectors";`)
}
