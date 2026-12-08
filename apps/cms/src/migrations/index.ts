import * as migration_20260922_140459_initial from './20260922_140459_initial';
import * as migration_20260925_092558_payload_3_90 from './20260925_092558_payload_3_90';
import * as migration_20260925_131616_program_temporarily_unavailable from './20260925_131616_program_temporarily_unavailable';
import * as migration_20260928_150255_operator_groups_and_media from './20260928_150255_operator_groups_and_media';
import * as migration_20261001_082515_mixed_geographic_coverage from './20261001_082515_mixed_geographic_coverage';
import * as migration_20261001_092812_canonical_projects from './20261001_092812_canonical_projects';
import * as migration_20261002_102758_upstream_sync from './20261002_102758_upstream_sync';
import * as migration_20261002_123839_program_linked_projects from './20261002_123839_program_linked_projects';
import * as migration_20261002_131830_program_open_to_public_administration from './20261002_131830_program_open_to_public_administration';
import * as migration_20261123_140528_ademe_themes from './20261123_140528_ademe_themes';
import * as migration_20261124_133458_loan_duration from './20261124_133458_loan_duration';
import * as migration_20261208_144155_naf_2025 from './20261208_144155_naf_2025';
import * as migration_20261208_150000_naf_2025_data from './20261208_150000_naf_2025_data';

export const migrations = [
  {
    up: migration_20260922_140459_initial.up,
    down: migration_20260922_140459_initial.down,
    name: '20260922_140459_initial',
  },
  {
    up: migration_20260925_092558_payload_3_90.up,
    down: migration_20260925_092558_payload_3_90.down,
    name: '20260925_092558_payload_3_90',
  },
  {
    up: migration_20260925_131616_program_temporarily_unavailable.up,
    down: migration_20260925_131616_program_temporarily_unavailable.down,
    name: '20260925_131616_program_temporarily_unavailable',
  },
  {
    up: migration_20260928_150255_operator_groups_and_media.up,
    down: migration_20260928_150255_operator_groups_and_media.down,
    name: '20260928_150255_operator_groups_and_media',
  },
  {
    up: migration_20261001_082515_mixed_geographic_coverage.up,
    down: migration_20261001_082515_mixed_geographic_coverage.down,
    name: '20261001_082515_mixed_geographic_coverage',
  },
  {
    up: migration_20261001_092812_canonical_projects.up,
    down: migration_20261001_092812_canonical_projects.down,
    name: '20261001_092812_canonical_projects',
  },
  {
    up: migration_20261002_102758_upstream_sync.up,
    down: migration_20261002_102758_upstream_sync.down,
    name: '20261002_102758_upstream_sync',
  },
  {
    up: migration_20261002_123839_program_linked_projects.up,
    down: migration_20261002_123839_program_linked_projects.down,
    name: '20261002_123839_program_linked_projects',
  },
  {
    up: migration_20261002_131830_program_open_to_public_administration.up,
    down: migration_20261002_131830_program_open_to_public_administration.down,
    name: '20261002_131830_program_open_to_public_administration',
  },
  {
    up: migration_20261123_140528_ademe_themes.up,
    down: migration_20261123_140528_ademe_themes.down,
    name: '20261123_140528_ademe_themes',
  },
  {
    up: migration_20261124_133458_loan_duration.up,
    down: migration_20261124_133458_loan_duration.down,
    name: '20261124_133458_loan_duration',
  },
  {
    up: migration_20261208_144155_naf_2025.up,
    down: migration_20261208_144155_naf_2025.down,
    name: '20261208_144155_naf_2025'
  },
  {
    up: migration_20261208_150000_naf_2025_data.up,
    down: migration_20261208_150000_naf_2025_data.down,
    name: '20261208_150000_naf_2025_data',
  },
];
