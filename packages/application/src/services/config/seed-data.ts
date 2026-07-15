import type { AdapterType, Capability, ChannelCapabilities, CostTier, ModelOrigin } from '@polylogue/domain';
import { emptyChannelCapabilities } from '@polylogue/domain';

/**
 * Declarative default configuration. Stable ids make re-seeding idempotent and let
 * routes reference channels/models by id. This is example config — every model,
 * channel, and expert is editable in the config UI; nothing here is load-bearing.
 */

function caps(partial: Partial<ChannelCapabilities>): ChannelCapabilities {
  return { ...emptyChannelCapabilities(), ...partial };
}

export interface FamilySpec {
  id: string;
  key: string;
  label: string;
  origin: ModelOrigin;
  sortOrder: number;
}

export interface ChannelSpec {
  id: string;
  label: string;
  adapterType: AdapterType;
  baseUrl: string | null;
  secretRef: string | null;
  cliBinary: string | null;
  enabled: boolean;
  priority: number;
  capabilities: ChannelCapabilities;
  vendorMetadata?: Record<string, unknown>;
}

export interface ModelSpec {
  id: string;
  label: string;
  familyId: string;
  providerModelId: string;
  capabilities: Capability[];
  contextLimit: number;
  outputLimit: number;
  costTier: CostTier;
  inputPricePerMToken?: number | null;
  outputPricePerMToken?: number | null;
  enabled?: boolean;
}

export interface RouteSpec {
  channelId: string;
  modelId: string;
  costTier?: CostTier;
  allowAutoFallback?: boolean;
}

export interface ExpertSpec {
  id: string;
  label: string;
  familyId: string;
  description: string;
  tags: string[];
  premium?: boolean;
  routes: RouteSpec[];
}

export interface SetSpec {
  id: string;
  key: string;
  label: string;
  description: string;
  expertIds: string[];
}

export const FAMILIES: FamilySpec[] = [
  { id: 'fam_claude', key: 'claude', label: 'Claude', origin: 'overseas', sortOrder: 1 },
  { id: 'fam_openai', key: 'openai', label: 'OpenAI / GPT / Codex', origin: 'overseas', sortOrder: 2 },
  { id: 'fam_gemini', key: 'gemini', label: 'Gemini', origin: 'overseas', sortOrder: 3 },
  { id: 'fam_grok', key: 'grok', label: 'Grok', origin: 'overseas', sortOrder: 4 },
  { id: 'fam_mistral', key: 'mistral', label: 'Mistral', origin: 'overseas', sortOrder: 5 },
  { id: 'fam_deepseek', key: 'deepseek', label: 'DeepSeek', origin: 'domestic', sortOrder: 6 },
  { id: 'fam_qwen', key: 'qwen', label: 'Qwen', origin: 'domestic', sortOrder: 7 },
  { id: 'fam_kimi', key: 'kimi', label: 'Kimi', origin: 'domestic', sortOrder: 8 },
  { id: 'fam_glm', key: 'glm', label: 'GLM', origin: 'domestic', sortOrder: 9 },
  { id: 'fam_minimax', key: 'minimax', label: 'MiniMax', origin: 'domestic', sortOrder: 10 },
  { id: 'fam_doubao', key: 'doubao', label: 'Doubao', origin: 'domestic', sortOrder: 11 },
  { id: 'fam_mimo', key: 'mimo', label: 'MiMo (Xiaomi)', origin: 'domestic', sortOrder: 12 },
  { id: 'fam_fake', key: 'fake', label: 'Fake (demo)', origin: 'other', sortOrder: 99 },
];

export const CHANNELS: ChannelSpec[] = [
  { id: 'chn_fake', label: 'Fake (in-process)', adapterType: 'fake', baseUrl: null, secretRef: null, cliBinary: null, enabled: true, priority: 0, capabilities: caps({ text: true, streaming: true, usage: true }), vendorMetadata: { fake: { mode: 'echo' } } },
  { id: 'chn_manual', label: 'Manual Web Import', adapterType: 'manual', baseUrl: null, secretRef: null, cliBinary: null, enabled: true, priority: 100, capabilities: caps({ text: true, images: true }) },
  { id: 'chn_claude_cli', label: 'Claude CLI (subscription)', adapterType: 'claude_cli', baseUrl: null, secretRef: null, cliBinary: 'claude', enabled: true, priority: 1, capabilities: caps({ text: true, streaming: true, usage: true, reasoning: true, systemRole: true }) },
  { id: 'chn_codex_cli', label: 'Codex CLI (subscription)', adapterType: 'codex_cli', baseUrl: null, secretRef: null, cliBinary: 'codex', enabled: true, priority: 1, capabilities: caps({ text: true, streaming: true, usage: true, systemRole: true }) },
  { id: 'chn_deepseek', label: 'DeepSeek API', adapterType: 'openai_compatible', baseUrl: 'https://api.deepseek.com', secretRef: 'DEEPSEEK_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: caps({ text: true, streaming: true, usage: true, systemRole: true, toolCalling: true }) },
  { id: 'chn_mimo', label: 'MiMo API (Xiaomi)', adapterType: 'openai_compatible', baseUrl: 'https://token-plan-cn.xiaomimimo.com/v1', secretRef: 'MIMO_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: caps({ text: true, streaming: true, usage: true, systemRole: true }) },
  { id: 'chn_openrouter', label: 'OpenRouter', adapterType: 'openai_compatible', baseUrl: 'https://openrouter.ai/api/v1', secretRef: 'OPENROUTER_API_KEY', cliBinary: null, enabled: false, priority: 5, capabilities: caps({ text: true, images: true, streaming: true, usage: true, systemRole: true, toolCalling: true }) },
  { id: 'chn_anthropic', label: 'Anthropic API', adapterType: 'anthropic', baseUrl: 'https://api.anthropic.com', secretRef: 'ANTHROPIC_API_KEY', cliBinary: null, enabled: false, priority: 3, capabilities: caps({ text: true, images: true, streaming: true, usage: true, reasoning: true, systemRole: true }) },
  { id: 'chn_openai', label: 'OpenAI API', adapterType: 'openai_compatible', baseUrl: 'https://api.openai.com/v1', secretRef: 'OPENAI_API_KEY', cliBinary: null, enabled: false, priority: 3, capabilities: caps({ text: true, images: true, streaming: true, usage: true, systemRole: true, toolCalling: true }) },
  { id: 'chn_gemini', label: 'Google Gemini API', adapterType: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', secretRef: 'GEMINI_API_KEY', cliBinary: null, enabled: false, priority: 3, capabilities: caps({ text: true, images: true, streaming: true, usage: true, systemRole: true }) },
];

const TEXT: Capability[] = ['text', 'streaming', 'usage', 'system_role'];

export const MODELS: ModelSpec[] = [
  { id: 'mdl_claude_sonnet', label: 'Claude Sonnet', familyId: 'fam_claude', providerModelId: 'claude-sonnet-5', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 200000, outputLimit: 64000, costTier: 'standard' },
  { id: 'mdl_claude_fable', label: 'Claude Fable', familyId: 'fam_claude', providerModelId: 'claude-fable-5', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 200000, outputLimit: 64000, costTier: 'standard' },
  { id: 'mdl_codex', label: 'Codex (CLI default)', familyId: 'fam_openai', providerModelId: '', capabilities: TEXT, contextLimit: 256000, outputLimit: 64000, costTier: 'standard' },
  { id: 'mdl_deepseek_pro', label: 'DeepSeek v4 Pro', familyId: 'fam_deepseek', providerModelId: 'deepseek-v4-pro', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 128000, outputLimit: 16000, costTier: 'low', inputPricePerMToken: 0.3, outputPricePerMToken: 1.2 },
  { id: 'mdl_deepseek_flash', label: 'DeepSeek v4 Flash', familyId: 'fam_deepseek', providerModelId: 'deepseek-v4-flash', capabilities: [...TEXT, 'tool_calling'], contextLimit: 128000, outputLimit: 16000, costTier: 'low', inputPricePerMToken: 0.1, outputPricePerMToken: 0.3 },
  { id: 'mdl_mimo_pro', label: 'MiMo v2.5 Pro', familyId: 'fam_mimo', providerModelId: 'mimo-v2.5-pro', capabilities: TEXT, contextLimit: 128000, outputLimit: 16000, costTier: 'low' },
  { id: 'mdl_mimo', label: 'MiMo v2.5', familyId: 'fam_mimo', providerModelId: 'mimo-v2.5', capabilities: TEXT, contextLimit: 128000, outputLimit: 16000, costTier: 'low' },
  { id: 'mdl_fake', label: 'Fake Model', familyId: 'fam_fake', providerModelId: 'fake-model-1', capabilities: ['text', 'streaming', 'usage'], contextLimit: 128000, outputLimit: 8192, costTier: 'free' },
  // Web/manual placeholder models for families without a configured API yet.
  { id: 'mdl_gemini_web', label: 'Gemini Pro (web)', familyId: 'fam_gemini', providerModelId: 'gemini-web', capabilities: ['text', 'images'], contextLimit: 1000000, outputLimit: 8192, costTier: 'free' },
  { id: 'mdl_qwen_web', label: 'Qwen (web)', familyId: 'fam_qwen', providerModelId: 'qwen-web', capabilities: ['text', 'images'], contextLimit: 128000, outputLimit: 8192, costTier: 'free' },
  { id: 'mdl_kimi_web', label: 'Kimi (web)', familyId: 'fam_kimi', providerModelId: 'kimi-web', capabilities: ['text', 'images'], contextLimit: 256000, outputLimit: 8192, costTier: 'free' },
  { id: 'mdl_glm_web', label: 'GLM (web)', familyId: 'fam_glm', providerModelId: 'glm-web', capabilities: ['text', 'images'], contextLimit: 128000, outputLimit: 8192, costTier: 'free' },
  { id: 'mdl_minimax_web', label: 'MiniMax (web)', familyId: 'fam_minimax', providerModelId: 'minimax-web', capabilities: ['text'], contextLimit: 128000, outputLimit: 8192, costTier: 'free' },
  { id: 'mdl_doubao_web', label: 'Doubao (web)', familyId: 'fam_doubao', providerModelId: 'doubao-web', capabilities: ['text', 'images'], contextLimit: 128000, outputLimit: 8192, costTier: 'free' },
  { id: 'mdl_grok_web', label: 'Grok (web)', familyId: 'fam_grok', providerModelId: 'grok-web', capabilities: ['text', 'images'], contextLimit: 128000, outputLimit: 8192, costTier: 'free' },
  { id: 'mdl_mistral_web', label: 'Mistral (web)', familyId: 'fam_mistral', providerModelId: 'mistral-web', capabilities: ['text'], contextLimit: 128000, outputLimit: 8192, costTier: 'free' },
];

const manual = (modelId: string): RouteSpec => ({ channelId: 'chn_manual', modelId, costTier: 'free' });

export const EXPERTS: ExpertSpec[] = [
  { id: 'exp_claude_sonnet', label: 'Claude Sonnet', familyId: 'fam_claude', description: 'Claude Sonnet via CLI subscription, falling back to manual.', tags: ['overseas', 'reasoning'], routes: [{ channelId: 'chn_claude_cli', modelId: 'mdl_claude_sonnet' }, { channelId: 'chn_anthropic', modelId: 'mdl_claude_sonnet' }, manual('mdl_claude_sonnet')] },
  { id: 'exp_claude_fable', label: 'Claude Fable', familyId: 'fam_claude', description: 'Claude Fable via CLI subscription.', tags: ['overseas'], routes: [{ channelId: 'chn_claude_cli', modelId: 'mdl_claude_fable' }, manual('mdl_claude_fable')] },
  { id: 'exp_codex', label: 'GPT / Codex', familyId: 'fam_openai', description: 'OpenAI Codex via CLI subscription.', tags: ['overseas', 'coding'], routes: [{ channelId: 'chn_codex_cli', modelId: 'mdl_codex' }, { channelId: 'chn_openai', modelId: 'mdl_codex' }, manual('mdl_codex')] },
  { id: 'exp_deepseek_pro', label: 'DeepSeek Pro', familyId: 'fam_deepseek', description: 'DeepSeek v4 Pro via official API.', tags: ['domestic', 'reasoning'], routes: [{ channelId: 'chn_deepseek', modelId: 'mdl_deepseek_pro' }, { channelId: 'chn_openrouter', modelId: 'mdl_deepseek_pro' }, manual('mdl_deepseek_pro')] },
  { id: 'exp_deepseek_flash', label: 'DeepSeek Flash', familyId: 'fam_deepseek', description: 'DeepSeek v4 Flash — low cost.', tags: ['domestic', 'low-cost'], routes: [{ channelId: 'chn_deepseek', modelId: 'mdl_deepseek_flash' }, manual('mdl_deepseek_flash')] },
  { id: 'exp_mimo', label: 'MiMo', familyId: 'fam_mimo', description: 'Xiaomi MiMo v2.5 Pro via API.', tags: ['domestic'], routes: [{ channelId: 'chn_mimo', modelId: 'mdl_mimo_pro' }, manual('mdl_mimo_pro')] },
  { id: 'exp_gemini', label: 'Gemini Pro', familyId: 'fam_gemini', description: 'Gemini — configure the API channel or use manual web import.', tags: ['overseas'], routes: [{ channelId: 'chn_gemini', modelId: 'mdl_gemini_web' }, manual('mdl_gemini_web')] },
  { id: 'exp_qwen', label: 'Qwen', familyId: 'fam_qwen', description: 'Qwen via manual web import until an API channel is configured.', tags: ['domestic'], routes: [manual('mdl_qwen_web')] },
  { id: 'exp_kimi', label: 'Kimi', familyId: 'fam_kimi', description: 'Kimi via manual web import.', tags: ['domestic'], routes: [manual('mdl_kimi_web')] },
  { id: 'exp_glm', label: 'GLM', familyId: 'fam_glm', description: 'GLM via manual web import.', tags: ['domestic'], routes: [manual('mdl_glm_web')] },
  { id: 'exp_minimax', label: 'MiniMax', familyId: 'fam_minimax', description: 'MiniMax via manual web import.', tags: ['domestic'], routes: [manual('mdl_minimax_web')] },
  { id: 'exp_doubao', label: 'Doubao', familyId: 'fam_doubao', description: 'Doubao via manual web import.', tags: ['domestic'], routes: [manual('mdl_doubao_web')] },
  { id: 'exp_grok', label: 'Grok', familyId: 'fam_grok', description: 'Grok via manual web import.', tags: ['overseas'], routes: [manual('mdl_grok_web')] },
  { id: 'exp_mistral', label: 'Mistral', familyId: 'fam_mistral', description: 'Mistral via manual web import.', tags: ['overseas'], routes: [manual('mdl_mistral_web')] },
  { id: 'exp_fake_a', label: 'Fake Expert A', familyId: 'fam_fake', description: 'Deterministic demo expert (no external calls).', tags: ['demo'], routes: [{ channelId: 'chn_fake', modelId: 'mdl_fake' }] },
  { id: 'exp_fake_b', label: 'Fake Expert B', familyId: 'fam_fake', description: 'Deterministic demo expert (no external calls).', tags: ['demo'], routes: [{ channelId: 'chn_fake', modelId: 'mdl_fake' }] },
  { id: 'exp_fake_c', label: 'Fake Expert C', familyId: 'fam_fake', description: 'Deterministic demo expert (no external calls).', tags: ['demo'], routes: [{ channelId: 'chn_fake', modelId: 'mdl_fake' }] },
];

export const SETS: SetSpec[] = [
  { id: 'set_all', key: 'all', label: 'All experts', description: 'Every enabled expert.', expertIds: EXPERTS.map((e) => e.id) },
  { id: 'set_overseas', key: 'overseas', label: 'Overseas models', description: 'Claude, GPT, Gemini, Grok, Mistral.', expertIds: ['exp_claude_sonnet', 'exp_claude_fable', 'exp_codex', 'exp_gemini', 'exp_grok', 'exp_mistral'] },
  { id: 'set_domestic', key: 'domestic', label: 'Domestic models', description: 'DeepSeek, Qwen, Kimi, GLM, MiniMax, Doubao, MiMo.', expertIds: ['exp_deepseek_pro', 'exp_deepseek_flash', 'exp_qwen', 'exp_kimi', 'exp_glm', 'exp_minimax', 'exp_doubao', 'exp_mimo'] },
  { id: 'set_literary', key: 'literary', label: 'Literary review', description: 'A diverse panel for literary/creative analysis.', expertIds: ['exp_claude_sonnet', 'exp_deepseek_pro', 'exp_gemini', 'exp_kimi', 'exp_qwen'] },
  { id: 'set_coding', key: 'coding', label: 'Coding review', description: 'Strong coding models.', expertIds: ['exp_claude_sonnet', 'exp_codex', 'exp_deepseek_pro'] },
  { id: 'set_low_cost', key: 'low_cost', label: 'Low cost', description: 'Cheaper/flash models.', expertIds: ['exp_deepseek_flash', 'exp_mimo'] },
  { id: 'set_subscription', key: 'subscription_first', label: 'Subscription first', description: 'CLI-backed subscription experts.', expertIds: ['exp_claude_sonnet', 'exp_claude_fable', 'exp_codex'] },
  { id: 'set_fake_demo', key: 'fake_demo', label: 'Fake demo panel', description: 'Deterministic experts for a zero-setup demo.', expertIds: ['exp_fake_a', 'exp_fake_b', 'exp_fake_c'] },
];
