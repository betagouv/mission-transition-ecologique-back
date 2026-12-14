import { CanonicalProgramValidator } from '@tee-backoffice/canonical'
import type { CanonicalProgram } from '@tee-backoffice/canonical'
import upstreamPrograms from '../../static/upstream/programs.json'
import { TeeImporter } from '../tee/TeeImporter'
import type { TeeRecord } from '../tee/TeeImporter'
import { AgirExclusionPolicy } from './AgirExclusionPolicy'

// Guards the AGIR exclusion against an upstream wording change (operator name)
// that would silently send ADEME aids to AGIR. On the snapshot of 2026-11-24:
// 94 ADEME aids excluded out of 282 (49 financing, 31 financed studies, 7
// studies, 7 trainings), against 80 when only financing aids were excluded.
describe('exclusion AGIR sur le snapshot amont', () => {
  const importer = new TeeImporter()
  const validator = new CanonicalProgramValidator()
  const programs = (upstreamPrograms as TeeRecord[])
    .map((record) => validator.validate(importer.import(record)))
    .flatMap((result) => (result.success ? [result.program] : []))
  const excluded = programs.filter((program) => AgirExclusionPolicy.isExcluded(program))
  const sent = programs.filter((program) => !AgirExclusionPolicy.isExcluded(program))
  const hasType = (type: string) => (program: CanonicalProgram) =>
    (program.data.types_aides as readonly string[]).includes(type)

  it('reconnaît des aides de l’ADEME de chaque type', () => {
    expect(excluded.filter((program) => !hasType('etude')(program) && hasType('financement')(program)).length).toBeGreaterThan(0)
    expect(excluded.filter((program) => hasType('etude')(program) && hasType('financement')(program)).length).toBeGreaterThan(0)
    expect(excluded.filter((program) => hasType('etude')(program) && !hasType('financement')(program)).length).toBeGreaterThan(0)
    expect(excluded.filter(hasType('formation')).length).toBeGreaterThan(0)
  })

  it('transmet les aides d’autres opérateurs que l’ADEME co-finance', () => {
    const coFunded = sent.filter((program) => program.data.operateurs.autres?.some((operator) => /ademe/i.test(operator.nom)))
    expect(coFunded.length).toBeGreaterThan(0)
  })

  it('laisse partir les aides des autres opérateurs', () => {
    expect(sent.length).toBeGreaterThan(excluded.length)
  })
})
