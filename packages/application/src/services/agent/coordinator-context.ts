import type { CoordinatorSettings, ExpertProfile, ModelFamily } from '@polylogue/domain';

export interface ReplyView {
  expertId: string;
  expertLabel: string;
  messageId: string;
  text: string;
}

/** Render the expert roster the planner chooses from. */
export function renderRoster(experts: ExpertProfile[], families: Map<string, ModelFamily>): string {
  return experts
    .map((e) => `- ${e.id} — ${e.label} — ${families.get(e.familyId)?.key ?? 'unknown'} — [${e.tags.join(', ')}]${e.premium ? ' (premium)' : ''}`)
    .join('\n');
}

/** Render the planning constraints as a short bulleted brief. */
export function renderConstraints(settings: CoordinatorSettings, premiumAllowed: boolean): string {
  return [
    `- experts this round: min ${settings.minExperts}, max ${settings.maxExperts}`,
    `- direct answer (no_call) ${settings.allowDirectAnswer ? 'allowed' : 'NOT allowed'}`,
    `- specialized prompt rewriting ${settings.allowSpecializedRewrite ? 'allowed' : 'NOT allowed'}`,
    `- premium models ${premiumAllowed ? 'allowed' : 'disabled — do not select premium experts'}`,
    `- keep model-family diversity: ${settings.familyDiversity ? 'yes' : 'not required'}`,
  ].join('\n');
}

/** Render the expert replies for synthesis / cross-analysis, keeping message ids. */
export function renderReplies(replies: ReplyView[]): string {
  if (replies.length === 0) return '(no expert replies yet)';
  return replies
    .map((r) => `### [${r.expertId} — ${r.expertLabel}] (message ${r.messageId})\n${r.text}`)
    .join('\n\n');
}

/** Truncate long shared material to a coordinator context budget. */
export function truncateMaterial(material: string, budget: number): string {
  if (material.length <= budget) return material;
  return `${material.slice(0, budget)}\n…[truncated ${material.length - budget} chars]`;
}
