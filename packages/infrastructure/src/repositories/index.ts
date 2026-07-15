import type { Repositories } from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { SqliteModelFamilyRepository, SqliteModelProfileRepository } from './model-repository.ts';
import { SqliteChannelRepository } from './channel-repository.ts';
import { SqliteExpertRepository, SqliteExpertSetRepository } from './expert-repository.ts';
import { SqliteConsultationRepository } from './consultation-repository.ts';
import { SqliteRoundRepository, SqliteBranchRepository } from './round-branch-repository.ts';
import { SqliteMessageRepository } from './message-repository.ts';
import { SqliteDispatchRepository } from './dispatch-repository.ts';
import { SqliteInvocationRepository, SqliteChannelSessionRepository } from './invocation-repository.ts';
import { SqlitePromptRepository } from './prompt-repository.ts';
import {
  SqliteAnalysisRepository,
  SqliteCheckpointRepository,
  SqliteMemoryRepository,
} from './analysis-repository.ts';
import {
  SqliteAttachmentRepository,
  SqliteSettingsRepository,
  SqliteUsageRepository,
} from './misc-repository.ts';

/** Build the full repository bundle over one shared SQLite connection. */
export function createRepositories(db: Db): Repositories {
  return {
    families: new SqliteModelFamilyRepository(db),
    models: new SqliteModelProfileRepository(db),
    channels: new SqliteChannelRepository(db),
    experts: new SqliteExpertRepository(db),
    expertSets: new SqliteExpertSetRepository(db),
    consultations: new SqliteConsultationRepository(db),
    rounds: new SqliteRoundRepository(db),
    branches: new SqliteBranchRepository(db),
    messages: new SqliteMessageRepository(db),
    dispatches: new SqliteDispatchRepository(db),
    invocations: new SqliteInvocationRepository(db),
    channelSessions: new SqliteChannelSessionRepository(db),
    attachments: new SqliteAttachmentRepository(db),
    prompts: new SqlitePromptRepository(db),
    analysis: new SqliteAnalysisRepository(db),
    checkpoints: new SqliteCheckpointRepository(db),
    memories: new SqliteMemoryRepository(db),
    usage: new SqliteUsageRepository(db),
    settings: new SqliteSettingsRepository(db),
    transaction<T>(fn: () => T): T {
      return db.transaction(fn)();
    },
  };
}

export * from './model-repository.ts';
export * from './channel-repository.ts';
export * from './expert-repository.ts';
export * from './consultation-repository.ts';
export * from './round-branch-repository.ts';
export * from './message-repository.ts';
export * from './dispatch-repository.ts';
export * from './invocation-repository.ts';
export * from './prompt-repository.ts';
export * from './analysis-repository.ts';
export * from './misc-repository.ts';
