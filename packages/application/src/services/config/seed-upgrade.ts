import type { ExpertProfile } from '@polylogue/domain';

/**
 * Seed v1 shipped several experts with placeholder routes (manual-only, or routes
 * that cannot work, like OpenRouter with an official model id). When upgrading an
 * existing database we replace those routes with the v2 chain — but only when the
 * stored chain still exactly matches what v1 seeded, so user edits are never lost.
 */

const sig = (channelId: string, modelId: string): string => `${channelId}:${modelId}`;

/** Exact route chains as seed v1 wrote them, in priority order. */
export const V1_ROUTE_SIGNATURES: Record<string, string[]> = {
  exp_claude_fable: [sig('chn_claude_cli', 'mdl_claude_fable'), sig('chn_manual', 'mdl_claude_fable')],
  exp_codex: [sig('chn_codex_cli', 'mdl_codex'), sig('chn_openai', 'mdl_codex'), sig('chn_manual', 'mdl_codex')],
  exp_deepseek_pro: [sig('chn_deepseek', 'mdl_deepseek_pro'), sig('chn_openrouter', 'mdl_deepseek_pro'), sig('chn_manual', 'mdl_deepseek_pro')],
  exp_gemini: [sig('chn_gemini', 'mdl_gemini_web'), sig('chn_manual', 'mdl_gemini_web')],
  exp_qwen: [sig('chn_manual', 'mdl_qwen_web')],
  exp_kimi: [sig('chn_manual', 'mdl_kimi_web')],
  exp_glm: [sig('chn_manual', 'mdl_glm_web')],
  exp_minimax: [sig('chn_manual', 'mdl_minimax_web')],
  exp_doubao: [sig('chn_manual', 'mdl_doubao_web')],
  exp_grok: [sig('chn_manual', 'mdl_grok_web')],
  exp_mistral: [sig('chn_manual', 'mdl_mistral_web')],
};

/** True when the stored expert still has the untouched v1 placeholder chain. */
export function matchesV1Routes(stored: ExpertProfile): boolean {
  const expected = V1_ROUTE_SIGNATURES[stored.id];
  if (!expected) return false;
  const actual = [...stored.routes]
    .sort((a, b) => a.priority - b.priority)
    .map((r) => sig(r.channelId, r.modelId));
  return actual.length === expected.length && actual.every((s, i) => s === expected[i]);
}
