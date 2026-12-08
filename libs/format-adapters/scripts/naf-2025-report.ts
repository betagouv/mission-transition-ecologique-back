// Writes the NAF 2025 change report for the team (`docs/naf-2025/`): for each
// upstream program and project, the activities its NAF rév. 2 codes lose or gain
// once converted to NAF 2025 (ADR 0017), in Markdown and in CSV.
//
// Run from the repo root: `pnpm naf:report` reads the versioned upstream copy
// (`static/upstream/`, refreshed by `pnpm data:snapshot`); `-- --remote` reads
// GitHub. `-- --out <dir>` writes elsewhere.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NafRev2Nomenclature } from '../src/naf/NafRev2Nomenclature'
import { UpstreamNafSettings } from '../src/naf/UpstreamNafSettings'
import { NafChangeReport, type NafChangeSubject } from '../src/naf/report/NafChangeReport'
import { NafChangeReportCsv } from '../src/naf/report/NafChangeReportCsv'
import { NafChangeReportMarkdown } from '../src/naf/report/NafChangeReportMarkdown'
import { LocalJsonSnapshot } from '../src/tee/LocalJsonSnapshot'
import { UpstreamJsonSource } from '../src/tee/UpstreamJsonSource'

interface UpstreamProgram {
  id: string
  titre: string
  eligibilityData?: { company?: { allowedNafSections?: string[] } }
}

interface UpstreamProject {
  slug: string
  title: string
  sectors?: string[] | null
  priority?: Record<string, unknown> | null
}

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const REMOTE = process.argv.includes('--remote')
const outIndex = process.argv.indexOf('--out')
const OUT_DIR = outIndex >= 0 && process.argv[outIndex + 1] ? resolve(process.argv[outIndex + 1] ?? '') : resolve(REPO_ROOT, 'docs/naf-2025')
const RAW_ALL_SECTIONS = NafRev2Nomenclature.sections().length

async function load(): Promise<{ programs: UpstreamProgram[]; projects: UpstreamProject[]; source: string }> {
  if (REMOTE) {
    const source = new UpstreamJsonSource()
    return {
      programs: await source.programs<UpstreamProgram[]>(),
      projects: (await source.raw('projects')) as UpstreamProject[],
      source: 'les fichiers amont publiés sur GitHub',
    }
  }
  const snapshot = new LocalJsonSnapshot()
  return {
    programs: snapshot.read<UpstreamProgram[]>('programs'),
    projects: snapshot.read<UpstreamProject[]>('projects'),
    source: 'la copie versionnée des fichiers amont (`libs/format-adapters/static/upstream/`)',
  }
}

function subjects(programs: UpstreamProgram[], projects: UpstreamProject[]): NafChangeSubject[] {
  const result: NafChangeSubject[] = []
  for (const program of programs) {
    const sections = program.eligibilityData?.company?.allowedNafSections ?? []
    if (sections.length === 0) continue
    result.push({
      kind: 'dispositif',
      slug: program.id,
      title: program.titre,
      field: 'Sections éligibles',
      codes: sections,
      allSections: new Set(sections).size === RAW_ALL_SECTIONS,
    })
  }
  for (const project of projects) {
    const sectors = project.sectors ?? []
    if (sectors.length > 0) {
      result.push({
        kind: 'projet',
        slug: project.slug,
        title: project.title,
        field: NafChangeReportMarkdown.SECTORS_FIELD,
        codes: sectors,
        allSections: new Set(sectors).size === RAW_ALL_SECTIONS,
      })
    }
    for (const key of Object.keys(project.priority ?? {}).filter((key) => key !== 'default')) {
      result.push({ kind: 'projet', slug: project.slug, title: project.title, field: `Priorité « ${key} »`, codes: [key] })
    }
  }
  return result
}

async function main(): Promise<void> {
  if (!UpstreamNafSettings.fromEnv().convertsFromNafRev2()) {
    throw new Error("l'amont est déclaré en NAF 2025 (TEE_UPSTREAM_NAF_NOMENCLATURE) : il n'y a plus rien à convertir")
  }
  const { programs, projects, source } = await load()
  const report = NafChangeReport.build(subjects(programs, projects), source, new Date().toISOString().slice(0, 10))
  mkdirSync(OUT_DIR, { recursive: true })
  const markdown = resolve(OUT_DIR, 'changements-naf-2025.md')
  const csv = resolve(OUT_DIR, 'changements-naf-2025.csv')
  writeFileSync(markdown, NafChangeReportMarkdown.render(report))
  writeFileSync(csv, NafChangeReportCsv.render(report))
  const changed = report.entries.filter(NafChangeReport.hasChange).length
  process.stdout.write(
    `${programs.length.toString()} dispositifs, ${projects.length.toString()} projets : ${changed.toString()} champs NAF avec une activité déplacée\n→ ${markdown}\n→ ${csv}\n`,
  )
}

main().catch((error: unknown) => {
  process.stderr.write(`Rapport NAF 2025 impossible : ${(error as Error).message}\n`)
  process.exit(1)
})
