import { newId } from '@polylogue/shared';
import type {
  AnalysisArtifact,
  ArtifactSource,
  ArtifactType,
  Message,
} from '@polylogue/domain';

/** Render a branch's transcript with message ids so digests can cite them. */
export function renderBranchTranscript(messages: Message[]): string {
  return messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => `[${m.id} ${m.role}]: ${m.content}`)
    .join('\n\n');
}

/** Keep both opening context and latest evolution when an artifact has a budget. */
export function truncateToTokenBudget(text: string, tokenBudget: number): string {
  const maxCharacters = Math.max(256, tokenBudget * 4);
  if (text.length <= maxCharacters) return text;
  const marker = '\n\n[... source excerpt omitted for analysis context budget ...]\n\n';
  const side = Math.floor((maxCharacters - marker.length) / 2);
  return `${text.slice(0, side)}${marker}${text.slice(-side)}`;
}

export interface NewArtifact {
  consultationId: string;
  type: ArtifactType;
  roundId?: string | null;
  branchId?: string | null;
  title: string;
  structuredResult: unknown;
  rawResult: string;
  modelId: string | null;
  channelId?: string | null;
  templateVersionId?: string | null;
  sources: Array<{ sourceType: ArtifactSource['sourceType']; sourceId: string; branchPosition?: number | null }>;
}

/** Build an AnalysisArtifact + its source rows (traceability to messages/branches). */
export function buildArtifact(input: NewArtifact, now: string): { artifact: AnalysisArtifact; sources: ArtifactSource[] } {
  const id = newId('art');
  const artifact: AnalysisArtifact = {
    id,
    consultationId: input.consultationId,
    type: input.type,
    roundId: input.roundId ?? null,
    branchId: input.branchId ?? null,
    title: input.title,
    structuredResult: input.structuredResult,
    rawResult: input.rawResult,
    generatorModelId: input.modelId,
    generatorChannelId: input.channelId ?? null,
    promptTemplateVersionId: input.templateVersionId ?? null,
    createdAt: now,
  };
  const sources: ArtifactSource[] = input.sources.map((s) => ({
    id: newId('asrc'),
    artifactId: id,
    sourceType: s.sourceType,
    sourceId: s.sourceId,
    branchPosition: s.branchPosition ?? null,
  }));
  return { artifact, sources };
}
