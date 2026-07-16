import type { ChannelSpec, ExpertSpec, FamilySpec, ModelSpec, SetSpec } from './seed-types.ts';
import { caps } from './seed-types.ts';
import { OVERSEAS_CHANNELS, OVERSEAS_EXPERTS, OVERSEAS_FAMILIES, OVERSEAS_MODELS } from './seed-catalog-overseas.ts';
import { DOMESTIC_CHANNELS, DOMESTIC_EXPERTS, DOMESTIC_FAMILIES, DOMESTIC_MODELS } from './seed-catalog-domestic.ts';

/**
 * Declarative default configuration. Stable ids make re-seeding idempotent and let
 * routes reference channels/models by id. This is example config — every model,
 * channel, and expert is editable in the config UI; nothing here is load-bearing.
 * Region-specific vendors live in seed-catalog-overseas.ts / seed-catalog-domestic.ts.
 */

export type { ChannelSpec, ExpertSpec, FamilySpec, ModelSpec, RouteSpec, SetSpec } from './seed-types.ts';

const CORE_FAMILIES: FamilySpec[] = [
  { id: 'fam_fake', key: 'fake', label: 'Fake (demo)', origin: 'other', sortOrder: 99 },
];

const CORE_CHANNELS: ChannelSpec[] = [
  { id: 'chn_fake', label: 'Fake (in-process)', adapterType: 'fake', baseUrl: null, secretRef: null, cliBinary: null, enabled: true, priority: 0, capabilities: caps({ text: true, streaming: true, usage: true }), vendorMetadata: { fake: { mode: 'echo' } } },
  { id: 'chn_manual', label: 'Manual Web Import', adapterType: 'manual', baseUrl: null, secretRef: null, cliBinary: null, enabled: true, priority: 100, capabilities: caps({ text: true, images: true }) },
];

const CORE_MODELS: ModelSpec[] = [
  { id: 'mdl_fake', label: 'Fake Model', familyId: 'fam_fake', providerModelId: 'fake-model-1', capabilities: ['text', 'streaming', 'usage'], contextLimit: 128000, outputLimit: 8192, costTier: 'free' },
];

const CORE_EXPERTS: ExpertSpec[] = [
  { id: 'exp_fake_a', label: 'Fake Expert A', familyId: 'fam_fake', description: 'Deterministic demo expert (no external calls).', tags: ['demo'], routes: [{ channelId: 'chn_fake', modelId: 'mdl_fake' }] },
  { id: 'exp_fake_b', label: 'Fake Expert B', familyId: 'fam_fake', description: 'Deterministic demo expert (no external calls).', tags: ['demo'], routes: [{ channelId: 'chn_fake', modelId: 'mdl_fake' }] },
  { id: 'exp_fake_c', label: 'Fake Expert C', familyId: 'fam_fake', description: 'Deterministic demo expert (no external calls).', tags: ['demo'], routes: [{ channelId: 'chn_fake', modelId: 'mdl_fake' }] },
];

export const FAMILIES: FamilySpec[] = [...OVERSEAS_FAMILIES, ...DOMESTIC_FAMILIES, ...CORE_FAMILIES];
export const CHANNELS: ChannelSpec[] = [...CORE_CHANNELS, ...OVERSEAS_CHANNELS, ...DOMESTIC_CHANNELS];
export const MODELS: ModelSpec[] = [...OVERSEAS_MODELS, ...DOMESTIC_MODELS, ...CORE_MODELS];
export const EXPERTS: ExpertSpec[] = [...OVERSEAS_EXPERTS, ...DOMESTIC_EXPERTS, ...CORE_EXPERTS];

export const SETS: SetSpec[] = [
  { id: 'set_all', key: 'all', label: 'All experts', description: 'Every enabled expert.', expertIds: EXPERTS.map((e) => e.id) },
  { id: 'set_overseas', key: 'overseas', label: 'Overseas models', description: 'Claude, GPT, Gemini, Grok, Mistral, Llama, Cohere.', expertIds: OVERSEAS_EXPERTS.map((e) => e.id) },
  { id: 'set_domestic', key: 'domestic', label: 'Domestic models', description: 'DeepSeek, Qwen, Kimi, GLM, MiniMax, Doubao, ERNIE, Hunyuan, Spark, Step, Yi, Baichuan, MiMo.', expertIds: DOMESTIC_EXPERTS.map((e) => e.id) },
  { id: 'set_literary', key: 'literary', label: 'Literary review', description: 'A diverse panel for literary/creative analysis.', expertIds: ['exp_claude_sonnet', 'exp_deepseek_pro', 'exp_gemini', 'exp_kimi', 'exp_qwen'] },
  { id: 'set_coding', key: 'coding', label: 'Coding review', description: 'Strong coding models.', expertIds: ['exp_claude_sonnet', 'exp_codex', 'exp_gpt', 'exp_deepseek_pro', 'exp_qwen'] },
  { id: 'set_low_cost', key: 'low_cost', label: 'Low cost', description: 'Cheaper/flash models.', expertIds: ['exp_deepseek_flash', 'exp_gemini_flash', 'exp_glm', 'exp_minimax', 'exp_yi', 'exp_mimo'] },
  { id: 'set_subscription', key: 'subscription_first', label: 'Subscription first', description: 'CLI-backed subscription experts.', expertIds: ['exp_claude_sonnet', 'exp_claude_fable', 'exp_codex'] },
  { id: 'set_fake_demo', key: 'fake_demo', label: 'Fake demo panel', description: 'Deterministic experts for a zero-setup demo.', expertIds: ['exp_fake_a', 'exp_fake_b', 'exp_fake_c'] },
];
