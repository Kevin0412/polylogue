import type { ChannelSpec, ExpertSpec, FamilySpec, ModelSpec } from './seed-types.ts';
import { httpCaps, manualRoute, TEXT } from './seed-types.ts';

/**
 * Overseas vendors. Model ids, limits, and prices are editable defaults captured
 * around mid-2026 — verify against each vendor's docs; nothing here is load-bearing.
 */

export const OVERSEAS_FAMILIES: FamilySpec[] = [
  { id: 'fam_claude', key: 'claude', label: 'Claude', origin: 'overseas', sortOrder: 1 },
  { id: 'fam_openai', key: 'openai', label: 'OpenAI / GPT / Codex', origin: 'overseas', sortOrder: 2 },
  { id: 'fam_gemini', key: 'gemini', label: 'Gemini', origin: 'overseas', sortOrder: 3 },
  { id: 'fam_grok', key: 'grok', label: 'Grok (xAI)', origin: 'overseas', sortOrder: 4 },
  { id: 'fam_mistral', key: 'mistral', label: 'Mistral', origin: 'overseas', sortOrder: 5 },
  { id: 'fam_llama', key: 'llama', label: 'Llama (Meta)', origin: 'overseas', sortOrder: 6 },
  { id: 'fam_cohere', key: 'cohere', label: 'Cohere Command', origin: 'overseas', sortOrder: 7 },
];

export const OVERSEAS_CHANNELS: ChannelSpec[] = [
  { id: 'chn_claude_cli', label: 'Claude CLI (subscription)', adapterType: 'claude_cli', baseUrl: null, secretRef: null, cliBinary: 'claude', enabled: true, priority: 1, capabilities: httpCaps({ toolCalling: false, reasoning: true }) },
  { id: 'chn_codex_cli', label: 'Codex CLI (subscription)', adapterType: 'codex_cli', baseUrl: null, secretRef: null, cliBinary: 'codex', enabled: true, priority: 1, capabilities: httpCaps({ toolCalling: false }) },
  { id: 'chn_anthropic', label: 'Anthropic API', adapterType: 'anthropic', baseUrl: 'https://api.anthropic.com', secretRef: 'ANTHROPIC_API_KEY', cliBinary: null, enabled: true, priority: 3, capabilities: httpCaps({ images: true, reasoning: true, toolCalling: false }) },
  { id: 'chn_openai', label: 'OpenAI API', adapterType: 'openai_compatible', baseUrl: 'https://api.openai.com/v1', secretRef: 'OPENAI_API_KEY', cliBinary: null, enabled: true, priority: 3, capabilities: httpCaps({ images: true, reasoning: true }) },
  { id: 'chn_gemini', label: 'Google Gemini API', adapterType: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', secretRef: 'GEMINI_API_KEY', cliBinary: null, enabled: true, priority: 3, capabilities: httpCaps({ images: true, reasoning: true, toolCalling: false }) },
  { id: 'chn_xai', label: 'xAI API (Grok)', adapterType: 'openai_compatible', baseUrl: 'https://api.x.ai/v1', secretRef: 'XAI_API_KEY', cliBinary: null, enabled: true, priority: 3, capabilities: httpCaps({ reasoning: true }) },
  { id: 'chn_mistral', label: 'Mistral API', adapterType: 'openai_compatible', baseUrl: 'https://api.mistral.ai/v1', secretRef: 'MISTRAL_API_KEY', cliBinary: null, enabled: true, priority: 3, capabilities: httpCaps() },
  { id: 'chn_cohere', label: 'Cohere API (compat)', adapterType: 'openai_compatible', baseUrl: 'https://api.cohere.ai/compatibility/v1', secretRef: 'COHERE_API_KEY', cliBinary: null, enabled: true, priority: 3, capabilities: httpCaps() },
  { id: 'chn_openrouter', label: 'OpenRouter (aggregator)', adapterType: 'openai_compatible', baseUrl: 'https://openrouter.ai/api/v1', secretRef: 'OPENROUTER_API_KEY', cliBinary: null, enabled: true, priority: 5, capabilities: httpCaps({ images: true, reasoning: true }), vendorMetadata: { note: 'Model ids use the vendor/model form, e.g. anthropic/claude-sonnet-5.' } },
  { id: 'chn_groq', label: 'Groq (open models)', adapterType: 'openai_compatible', baseUrl: 'https://api.groq.com/openai/v1', secretRef: 'GROQ_API_KEY', cliBinary: null, enabled: true, priority: 5, capabilities: httpCaps({ reasoning: true }) },
  { id: 'chn_together', label: 'Together AI (open models)', adapterType: 'openai_compatible', baseUrl: 'https://api.together.xyz/v1', secretRef: 'TOGETHER_API_KEY', cliBinary: null, enabled: true, priority: 5, capabilities: httpCaps({ images: true, reasoning: true }) },
  { id: 'chn_fireworks', label: 'Fireworks AI (open models)', adapterType: 'openai_compatible', baseUrl: 'https://api.fireworks.ai/inference/v1', secretRef: 'FIREWORKS_API_KEY', cliBinary: null, enabled: true, priority: 5, capabilities: httpCaps({ images: true, reasoning: true }) },
];

export const OVERSEAS_MODELS: ModelSpec[] = [
  { id: 'mdl_claude_sonnet', label: 'Claude Sonnet', familyId: 'fam_claude', providerModelId: 'claude-sonnet-5', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 200000, outputLimit: 64000, costTier: 'standard' },
  { id: 'mdl_claude_fable', label: 'Claude Fable', familyId: 'fam_claude', providerModelId: 'claude-fable-5', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 200000, outputLimit: 64000, costTier: 'standard' },
  { id: 'mdl_claude_haiku', label: 'Claude Haiku 4.5', familyId: 'fam_claude', providerModelId: 'claude-haiku-4-5', capabilities: [...TEXT, 'images'], contextLimit: 200000, outputLimit: 64000, costTier: 'low', inputPricePerMToken: 1, outputPricePerMToken: 5 },
  { id: 'mdl_codex', label: 'Codex (CLI default)', familyId: 'fam_openai', providerModelId: '', capabilities: [...TEXT], contextLimit: 256000, outputLimit: 64000, costTier: 'standard' },
  { id: 'mdl_gpt51', label: 'GPT-5.1', familyId: 'fam_openai', providerModelId: 'gpt-5.1', capabilities: [...TEXT, 'images', 'reasoning', 'tool_calling'], contextLimit: 400000, outputLimit: 128000, costTier: 'standard', inputPricePerMToken: 1.25, outputPricePerMToken: 10 },
  { id: 'mdl_gpt51_mini', label: 'GPT-5.1 mini', familyId: 'fam_openai', providerModelId: 'gpt-5.1-mini', capabilities: [...TEXT, 'images', 'tool_calling'], contextLimit: 400000, outputLimit: 128000, costTier: 'low', inputPricePerMToken: 0.25, outputPricePerMToken: 2 },
  { id: 'mdl_gemini3_pro', label: 'Gemini 3 Pro', familyId: 'fam_gemini', providerModelId: 'gemini-3-pro-preview', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 1000000, outputLimit: 64000, costTier: 'standard', inputPricePerMToken: 2, outputPricePerMToken: 12 },
  { id: 'mdl_gemini25_flash', label: 'Gemini 2.5 Flash', familyId: 'fam_gemini', providerModelId: 'gemini-2.5-flash', capabilities: [...TEXT, 'images'], contextLimit: 1000000, outputLimit: 64000, costTier: 'low', inputPricePerMToken: 0.3, outputPricePerMToken: 2.5 },
  { id: 'mdl_grok41', label: 'Grok 4.1', familyId: 'fam_grok', providerModelId: 'grok-4.1', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 256000, outputLimit: 64000, costTier: 'standard', inputPricePerMToken: 3, outputPricePerMToken: 15 },
  { id: 'mdl_grok41_fast', label: 'Grok 4.1 Fast', familyId: 'fam_grok', providerModelId: 'grok-4.1-fast', capabilities: [...TEXT, 'tool_calling'], contextLimit: 2000000, outputLimit: 32000, costTier: 'low', inputPricePerMToken: 0.2, outputPricePerMToken: 0.5 },
  { id: 'mdl_mistral_large', label: 'Mistral Large', familyId: 'fam_mistral', providerModelId: 'mistral-large-latest', capabilities: [...TEXT, 'tool_calling'], contextLimit: 128000, outputLimit: 16000, costTier: 'standard', inputPricePerMToken: 2, outputPricePerMToken: 6 },
  { id: 'mdl_mistral_small', label: 'Mistral Small', familyId: 'fam_mistral', providerModelId: 'mistral-small-latest', capabilities: [...TEXT, 'tool_calling'], contextLimit: 128000, outputLimit: 16000, costTier: 'low', inputPricePerMToken: 0.1, outputPricePerMToken: 0.3 },
  { id: 'mdl_llama4_maverick', label: 'Llama 4 Maverick (Groq)', familyId: 'fam_llama', providerModelId: 'meta-llama/llama-4-maverick-17b-128e-instruct', capabilities: [...TEXT, 'images', 'tool_calling'], contextLimit: 128000, outputLimit: 16000, costTier: 'low', inputPricePerMToken: 0.2, outputPricePerMToken: 0.6 },
  { id: 'mdl_llama33_70b', label: 'Llama 3.3 70B (Groq)', familyId: 'fam_llama', providerModelId: 'llama-3.3-70b-versatile', capabilities: [...TEXT, 'tool_calling'], contextLimit: 128000, outputLimit: 16000, costTier: 'low', inputPricePerMToken: 0.59, outputPricePerMToken: 0.79 },
  { id: 'mdl_command_a', label: 'Command A', familyId: 'fam_cohere', providerModelId: 'command-a-03-2025', capabilities: [...TEXT, 'tool_calling'], contextLimit: 256000, outputLimit: 16000, costTier: 'standard', inputPricePerMToken: 2.5, outputPricePerMToken: 10 },
];

export const OVERSEAS_EXPERTS: ExpertSpec[] = [
  { id: 'exp_claude_sonnet', label: 'Claude Sonnet', familyId: 'fam_claude', description: 'Claude Sonnet via CLI subscription, then the Anthropic API, then manual.', tags: ['overseas', 'reasoning'], routes: [{ channelId: 'chn_claude_cli', modelId: 'mdl_claude_sonnet' }, { channelId: 'chn_anthropic', modelId: 'mdl_claude_sonnet' }, manualRoute('mdl_claude_sonnet')] },
  { id: 'exp_claude_fable', label: 'Claude Fable', familyId: 'fam_claude', description: 'Claude Fable via CLI subscription, then the Anthropic API.', tags: ['overseas', 'reasoning'], routes: [{ channelId: 'chn_claude_cli', modelId: 'mdl_claude_fable' }, { channelId: 'chn_anthropic', modelId: 'mdl_claude_fable' }, manualRoute('mdl_claude_fable')] },
  { id: 'exp_codex', label: 'Codex (CLI)', familyId: 'fam_openai', description: 'OpenAI Codex via CLI subscription.', tags: ['overseas', 'coding'], routes: [{ channelId: 'chn_codex_cli', modelId: 'mdl_codex' }, manualRoute('mdl_codex')] },
  { id: 'exp_gpt', label: 'GPT-5.1', familyId: 'fam_openai', description: 'GPT-5.1 via the OpenAI API.', tags: ['overseas', 'reasoning'], routes: [{ channelId: 'chn_openai', modelId: 'mdl_gpt51' }, manualRoute('mdl_gpt51')] },
  { id: 'exp_gemini', label: 'Gemini Pro', familyId: 'fam_gemini', description: 'Gemini 3 Pro via the Google API.', tags: ['overseas', 'reasoning'], routes: [{ channelId: 'chn_gemini', modelId: 'mdl_gemini3_pro' }, manualRoute('mdl_gemini3_pro')] },
  { id: 'exp_gemini_flash', label: 'Gemini Flash', familyId: 'fam_gemini', description: 'Gemini 2.5 Flash — fast and cheap.', tags: ['overseas', 'low-cost'], routes: [{ channelId: 'chn_gemini', modelId: 'mdl_gemini25_flash' }, manualRoute('mdl_gemini25_flash')] },
  { id: 'exp_grok', label: 'Grok', familyId: 'fam_grok', description: 'Grok 4.1 via the xAI API.', tags: ['overseas', 'reasoning'], routes: [{ channelId: 'chn_xai', modelId: 'mdl_grok41' }, manualRoute('mdl_grok41')] },
  { id: 'exp_mistral', label: 'Mistral', familyId: 'fam_mistral', description: 'Mistral Large via the Mistral API.', tags: ['overseas'], routes: [{ channelId: 'chn_mistral', modelId: 'mdl_mistral_large' }, manualRoute('mdl_mistral_large')] },
  { id: 'exp_llama', label: 'Llama', familyId: 'fam_llama', description: 'Meta Llama served by Groq (open weights).', tags: ['overseas', 'open-weights'], routes: [{ channelId: 'chn_groq', modelId: 'mdl_llama4_maverick' }, { channelId: 'chn_groq', modelId: 'mdl_llama33_70b' }, manualRoute('mdl_llama4_maverick')] },
  { id: 'exp_cohere', label: 'Cohere Command', familyId: 'fam_cohere', description: 'Command A via the Cohere compatibility API.', tags: ['overseas'], routes: [{ channelId: 'chn_cohere', modelId: 'mdl_command_a' }, manualRoute('mdl_command_a')] },
];
