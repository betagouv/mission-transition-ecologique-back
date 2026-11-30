import { CanonicalProgramValidator } from '@tee-backoffice/canonical'
import type { CanonicalProgram } from '@tee-backoffice/canonical'
import upstreamPrograms from '../../static/upstream/programs.json'
import { TeeImporter } from '../tee/TeeImporter'
import type { TeeRecord } from '../tee/TeeImporter'
import { AgirPerimetrePolicy } from './AgirPerimetrePolicy'

// Guards the AGIR scope against an upstream wording change (operator name, aid
// nature, amount label) that would silently empty the AGIR index.
describe('périmètre AGIR sur le snapshot amont', () => {
  const importer = new TeeImporter()
  const validator = new CanonicalProgramValidator()
  const programs = (upstreamPrograms as TeeRecord[])
    .map((record) => validator.validate(importer.import(record)))
    .flatMap((result) => (result.success ? [result.program] : []))
  const inPerimetre = programs.filter((program) => AgirPerimetrePolicy.isInPerimetre(program))
  const isFinancedStudy = (program: CanonicalProgram) => program.data.types_aides.includes('etude')

  it('retient des financements de l’ADEME', () => {
    expect(inPerimetre.filter((program) => !isFinancedStudy(program)).length).toBeGreaterThan(0)
  })

  it('retient des financements-études de l’ADEME', () => {
    expect(inPerimetre.filter(isFinancedStudy).length).toBeGreaterThan(0)
  })
})
