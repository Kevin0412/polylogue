import type { ModelProfile } from '@polylogue/domain';
import type { AdapterMessage } from '../ports/adapter.ts';
import type { BuiltContext } from './context-builder.ts';

export function lastUserContent(messages: AdapterMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === 'user') return messages[index]!.content;
  }
  return '';
}

export function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** Stable, non-secret description of exactly what context was prepared. */
export function buildRequestAudit(
  context: BuiltContext,
  estimatedInputTokens: number,
  model: ModelProfile | null,
  wrapperVersionId: string,
): Record<string, unknown> {
  return {
    expertPromptWrapperVersionId: wrapperVersionId,
    sourceMessageIds: context.sourceMessageIds,
    attachmentIds: context.attachmentIds,
    branchDigestId: context.branchDigestId,
    sharedMaterialIncluded: context.sharedMaterialIncluded,
    messageCount: context.messages.length,
    estimatedInputTokens,
    outputTokenLimit: model?.outputLimit ?? null,
    contextLimit: model?.contextLimit ?? null,
    requiresImages: context.requiresImages,
  };
}
