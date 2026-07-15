import type { ArtifactSourceType, ArtifactType } from './enums.ts';

/**
 * Every summary/comparison/synthesis/risk-check is one AnalysisArtifact. Artifacts
 * NEVER replace raw responses — they carry explicit source references back to the
 * messages/responses they were derived from.
 */
export interface AnalysisArtifact {
  id: string;
  consultationId: string;
  type: ArtifactType;
  roundId: string | null;
  branchId: string | null;
  title: string | null;
  structuredResult: unknown;
  rawResult: string;
  generatorModelId: string | null;
  generatorChannelId: string | null;
  promptTemplateVersionId: string | null;
  createdAt: string;
}

/** A traceable link from an artifact to a source (branch/message/response/…). */
export interface ArtifactSource {
  id: string;
  artifactId: string;
  sourceType: ArtifactSourceType;
  sourceId: string;
  branchPosition: number | null;
}

/**
 * A stage checkpoint ("阶段收束"). It locks each branch's position but does NOT
 * close the consultation — the user can keep going into the next stage.
 */
export interface Checkpoint {
  id: string;
  consultationId: string;
  index: number;
  data: unknown;
  /** expertId → last message id captured at checkpoint time. */
  branchPositions: Record<string, string>;
  candidate: boolean;
  accepted: boolean;
  createdAt: string;
}

/** Structured, versioned coordinator memory (agent mode). Not a substitute for raw messages. */
export interface ConsultationMemory {
  id: string;
  consultationId: string;
  version: number;
  data: unknown;
  createdAt: string;
}
