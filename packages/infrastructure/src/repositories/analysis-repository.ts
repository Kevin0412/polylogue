import type {
  AnalysisArtifact,
  ArtifactSource,
  ArtifactSourceType,
  ArtifactType,
  Checkpoint,
  ConsultationMemory,
} from '@polylogue/domain';
import type {
  AnalysisRepository,
  CheckpointRepository,
  MemoryRepository,
} from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { fromBool, parseJson, stringifyJson, toBool } from '../db/mappers.ts';

interface ArtifactRow {
  id: string;
  consultation_id: string;
  type: string;
  round_id: string | null;
  branch_id: string | null;
  title: string | null;
  structured_result: string | null;
  raw_result: string;
  generator_model_id: string | null;
  generator_channel_id: string | null;
  prompt_template_version_id: string | null;
  created_at: string;
}

function toArtifact(row: ArtifactRow): AnalysisArtifact {
  return {
    id: row.id,
    consultationId: row.consultation_id,
    type: row.type as ArtifactType,
    roundId: row.round_id,
    branchId: row.branch_id,
    title: row.title,
    structuredResult: row.structured_result ? parseJson<unknown>(row.structured_result, null) : null,
    rawResult: row.raw_result,
    generatorModelId: row.generator_model_id,
    generatorChannelId: row.generator_channel_id,
    promptTemplateVersionId: row.prompt_template_version_id,
    createdAt: row.created_at,
  };
}

export class SqliteAnalysisRepository implements AnalysisRepository {
  constructor(private readonly db: Db) {}

  listByConsultation(consultationId: string): AnalysisArtifact[] {
    return this.db
      .prepare('SELECT * FROM analysis_artifacts WHERE consultation_id = ? ORDER BY created_at DESC')
      .all(consultationId)
      .map((r) => toArtifact(r as ArtifactRow));
  }

  get(id: string): AnalysisArtifact | null {
    const row = this.db.prepare('SELECT * FROM analysis_artifacts WHERE id = ?').get(id);
    return row ? toArtifact(row as ArtifactRow) : null;
  }

  save(artifact: AnalysisArtifact, sources: ArtifactSource[]): void {
    const saveArtifact = this.db.prepare(
      `INSERT INTO analysis_artifacts (
         id, consultation_id, type, round_id, branch_id, title, structured_result,
         raw_result, generator_model_id, generator_channel_id, prompt_template_version_id, created_at
       ) VALUES (
         @id, @consultationId, @type, @roundId, @branchId, @title, @structuredResult,
         @rawResult, @generatorModelId, @generatorChannelId, @promptTemplateVersionId, @createdAt
       )
       ON CONFLICT(id) DO UPDATE SET
         structured_result = excluded.structured_result, raw_result = excluded.raw_result, title = excluded.title`,
    );
    const clearSources = this.db.prepare('DELETE FROM artifact_sources WHERE artifact_id = ?');
    const insertSource = this.db.prepare(
      `INSERT INTO artifact_sources (id, artifact_id, source_type, source_id, branch_position)
       VALUES (@id, @artifactId, @sourceType, @sourceId, @branchPosition)`,
    );
    const tx = this.db.transaction(() => {
      saveArtifact.run({
        id: artifact.id,
        consultationId: artifact.consultationId,
        type: artifact.type,
        roundId: artifact.roundId,
        branchId: artifact.branchId,
        title: artifact.title,
        structuredResult: artifact.structuredResult != null ? stringifyJson(artifact.structuredResult) : null,
        rawResult: artifact.rawResult,
        generatorModelId: artifact.generatorModelId,
        generatorChannelId: artifact.generatorChannelId,
        promptTemplateVersionId: artifact.promptTemplateVersionId,
        createdAt: artifact.createdAt,
      });
      clearSources.run(artifact.id);
      for (const source of sources) {
        insertSource.run(source);
      }
    });
    tx();
  }

  /** Remove all artifacts of a given type (and their sources) for a consultation. */
  deleteByType(consultationId: string, type: string): void {
    const tx = this.db.transaction(() => {
      this.db
        .prepare('DELETE FROM artifact_sources WHERE artifact_id IN (SELECT id FROM analysis_artifacts WHERE consultation_id = ? AND type = ?)')
        .run(consultationId, type);
      this.db
        .prepare('DELETE FROM analysis_artifacts WHERE consultation_id = ? AND type = ?')
        .run(consultationId, type);
    });
    tx();
  }

  listSources(artifactId: string): ArtifactSource[] {
    return this.db
      .prepare('SELECT * FROM artifact_sources WHERE artifact_id = ?')
      .all(artifactId)
      .map((r) => {
        const row = r as {
          id: string;
          artifact_id: string;
          source_type: string;
          source_id: string;
          branch_position: number | null;
        };
        return {
          id: row.id,
          artifactId: row.artifact_id,
          sourceType: row.source_type as ArtifactSourceType,
          sourceId: row.source_id,
          branchPosition: row.branch_position,
        };
      });
  }
}

interface CheckpointRow {
  id: string;
  consultation_id: string;
  idx: number;
  data: string;
  branch_positions: string;
  candidate: number;
  accepted: number;
  created_at: string;
}

function toCheckpoint(row: CheckpointRow): Checkpoint {
  return {
    id: row.id,
    consultationId: row.consultation_id,
    index: row.idx,
    data: parseJson<unknown>(row.data, {}),
    branchPositions: parseJson<Record<string, string>>(row.branch_positions, {}),
    candidate: toBool(row.candidate),
    accepted: toBool(row.accepted),
    createdAt: row.created_at,
  };
}

export class SqliteCheckpointRepository implements CheckpointRepository {
  constructor(private readonly db: Db) {}

  listByConsultation(consultationId: string): Checkpoint[] {
    return this.db
      .prepare('SELECT * FROM checkpoints WHERE consultation_id = ? ORDER BY idx')
      .all(consultationId)
      .map((r) => toCheckpoint(r as CheckpointRow));
  }

  get(id: string): Checkpoint | null {
    const row = this.db.prepare('SELECT * FROM checkpoints WHERE id = ?').get(id);
    return row ? toCheckpoint(row as CheckpointRow) : null;
  }

  nextIndex(consultationId: string): number {
    const row = this.db
      .prepare('SELECT COALESCE(MAX(idx), -1) + 1 AS next FROM checkpoints WHERE consultation_id = ?')
      .get(consultationId) as { next: number };
    return row.next;
  }

  save(checkpoint: Checkpoint): void {
    this.db
      .prepare(
        `INSERT INTO checkpoints (id, consultation_id, idx, data, branch_positions, candidate, accepted, created_at)
         VALUES (@id, @consultationId, @index, @data, @branchPositions, @candidate, @accepted, @createdAt)
         ON CONFLICT(id) DO UPDATE SET
           data = excluded.data, branch_positions = excluded.branch_positions,
           candidate = excluded.candidate, accepted = excluded.accepted`,
      )
      .run({
        id: checkpoint.id,
        consultationId: checkpoint.consultationId,
        index: checkpoint.index,
        data: stringifyJson(checkpoint.data),
        branchPositions: stringifyJson(checkpoint.branchPositions),
        candidate: fromBool(checkpoint.candidate),
        accepted: fromBool(checkpoint.accepted),
        createdAt: checkpoint.createdAt,
      });
  }
}

interface MemoryRow {
  id: string;
  consultation_id: string;
  version: number;
  data: string;
  created_at: string;
}

function toMemory(row: MemoryRow): ConsultationMemory {
  return {
    id: row.id,
    consultationId: row.consultation_id,
    version: row.version,
    data: parseJson<unknown>(row.data, {}),
    createdAt: row.created_at,
  };
}

export class SqliteMemoryRepository implements MemoryRepository {
  constructor(private readonly db: Db) {}

  latest(consultationId: string): ConsultationMemory | null {
    const row = this.db
      .prepare('SELECT * FROM consultation_memories WHERE consultation_id = ? ORDER BY version DESC LIMIT 1')
      .get(consultationId);
    return row ? toMemory(row as MemoryRow) : null;
  }

  listByConsultation(consultationId: string): ConsultationMemory[] {
    return this.db
      .prepare('SELECT * FROM consultation_memories WHERE consultation_id = ? ORDER BY version')
      .all(consultationId)
      .map((r) => toMemory(r as MemoryRow));
  }

  nextVersion(consultationId: string): number {
    const row = this.db
      .prepare('SELECT COALESCE(MAX(version), 0) + 1 AS next FROM consultation_memories WHERE consultation_id = ?')
      .get(consultationId) as { next: number };
    return row.next;
  }

  save(memory: ConsultationMemory): void {
    this.db
      .prepare(
        `INSERT INTO consultation_memories (id, consultation_id, version, data, created_at)
         VALUES (@id, @consultationId, @version, @data, @createdAt)`,
      )
      .run({
        id: memory.id,
        consultationId: memory.consultationId,
        version: memory.version,
        data: stringifyJson(memory.data),
        createdAt: memory.createdAt,
      });
  }
}
