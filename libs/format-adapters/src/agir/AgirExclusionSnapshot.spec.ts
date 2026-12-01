import { CanonicalProgramValidator } from '@tee-backoffice/canonical'
import type { CanonicalProgram } from '@tee-backoffice/canonical'
import upstreamPrograms from '../../static/upstream/programs.json'
import { TeeImporter } from '../tee/TeeImporter'
import type { TeeRecord } from '../tee/TeeImporter'
import { AgirExclusionPolicy } from './AgirExclusionPolicy'

// Guards the AGIR exclusion against an upstream wording change (operator name,
// aid nature, amount label) that would silently send ADEME financing aids to AGIR.
describe('exclusion AGIR sur le snapshot amont', () => {
  const importer = new TeeImporter()
  const validator = new CanonicalProgramValidator()
  const programs = (upstreamPrograms as TeeRecord[])
    .map((record) => validator.validate(importer.import(record)))
    .flatMap((result) => (result.success ? [result.program] : []))
  const excluded = programs.filter((program) => AgirExclusionPolicy.isExcluded(program))
  const isFinancedStudy = (program: CanonicalProgram) => program.data.types_aides.includes('etude')

  it('reconnaît des financements de l’ADEME', () => {
    expect(excluded.filter((program) => !isFinancedStudy(program)).length).toBeGreaterThan(0)
  })

  it('reconnaît des financements-études de l’ADEME', () => {
    expect(excluded.filter(isFinancedStudy).length).toBeGreaterThan(0)
  })

  it('laisse partir les aides des autres opérateurs', () => {
    expect(programs.length - excluded.length).toBeGreaterThan(excluded.length)
  })
})
