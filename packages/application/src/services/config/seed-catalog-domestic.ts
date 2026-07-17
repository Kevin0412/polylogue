import type { ChannelSpec, ExpertSpec, FamilySpec, ModelSpec } from './seed-types.ts';
import { httpCaps, manualRoute, TEXT } from './seed-types.ts';

/**
 * Domestic (China) vendors — every one exposes an OpenAI-compatible endpoint, so
 * they all ride the openai_compatible adapter. Model ids, limits, and prices are
 * editable defaults captured around mid-2026; several vendors bill in CNY, whose
 * prices are left null rather than faked.
 */

export const DOMESTIC_FAMILIES: FamilySpec[] = [
  { id: 'fam_deepseek', key: 'deepseek', label: 'DeepSeek', origin: 'domestic', sortOrder: 10 },
  { id: 'fam_qwen', key: 'qwen', label: 'Qwen (Alibaba)', origin: 'domestic', sortOrder: 11 },
  { id: 'fam_kimi', key: 'kimi', label: 'Kimi (Moonshot)', origin: 'domestic', sortOrder: 12 },
  { id: 'fam_glm', key: 'glm', label: 'GLM (Zhipu)', origin: 'domestic', sortOrder: 13 },
  { id: 'fam_minimax', key: 'minimax', label: 'MiniMax', origin: 'domestic', sortOrder: 14 },
  { id: 'fam_doubao', key: 'doubao', label: 'Doubao (ByteDance)', origin: 'domestic', sortOrder: 15 },
  { id: 'fam_ernie', key: 'ernie', label: 'ERNIE (Baidu)', origin: 'domestic', sortOrder: 16 },
  { id: 'fam_hunyuan', key: 'hunyuan', label: 'Hunyuan (Tencent)', origin: 'domestic', sortOrder: 17 },
  { id: 'fam_spark', key: 'spark', label: 'Spark (iFlytek)', origin: 'domestic', sortOrder: 18 },
  { id: 'fam_step', key: 'step', label: 'Step (StepFun)', origin: 'domestic', sortOrder: 19 },
  { id: 'fam_yi', key: 'yi', label: 'Yi (01.AI)', origin: 'domestic', sortOrder: 20 },
  { id: 'fam_baichuan', key: 'baichuan', label: 'Baichuan', origin: 'domestic', sortOrder: 21 },
  { id: 'fam_mimo', key: 'mimo', label: 'MiMo (Xiaomi)', origin: 'domestic', sortOrder: 22 },
];

export const DOMESTIC_CHANNELS: ChannelSpec[] = [
  { id: 'chn_deepseek', label: 'DeepSeek API', adapterType: 'openai_compatible', baseUrl: 'https://api.deepseek.com', secretRef: 'DEEPSEEK_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ images: true, reasoning: true }) },
  { id: 'chn_qwen', label: 'DashScope API (Qwen)', adapterType: 'openai_compatible', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', secretRef: 'DASHSCOPE_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ images: true, reasoning: true }) },
  { id: 'chn_kimi', label: 'Moonshot API (Kimi)', adapterType: 'openai_compatible', baseUrl: 'https://api.moonshot.cn/v1', secretRef: 'MOONSHOT_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ reasoning: true }) },
  { id: 'chn_glm', label: 'Zhipu BigModel API (GLM)', adapterType: 'openai_compatible', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', secretRef: 'ZHIPU_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ reasoning: true }) },
  { id: 'chn_minimax', label: 'MiniMax API', adapterType: 'openai_compatible', baseUrl: 'https://api.minimaxi.com/v1', secretRef: 'MINIMAX_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ reasoning: true }) },
  { id: 'chn_doubao', label: 'Volcengine Ark API (Doubao)', adapterType: 'openai_compatible', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', secretRef: 'ARK_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ images: true, reasoning: true }), vendorMetadata: { note: 'Activate each model in the Ark console first; the model field also accepts an endpoint id (ep-…).' } },
  { id: 'chn_qianfan', label: 'Baidu Qianfan API (ERNIE)', adapterType: 'openai_compatible', baseUrl: 'https://qianfan.baidubce.com/v2', secretRef: 'QIANFAN_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ reasoning: true }), vendorMetadata: { note: 'Use a Qianfan v2 bearer API key.' } },
  { id: 'chn_hunyuan', label: 'Tencent Hunyuan API', adapterType: 'openai_compatible', baseUrl: 'https://api.hunyuan.cloud.tencent.com/v1', secretRef: 'HUNYUAN_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ reasoning: true }) },
  { id: 'chn_spark', label: 'iFlytek Spark API', adapterType: 'openai_compatible', baseUrl: 'https://spark-api-open.xf-yun.com/v1', secretRef: 'SPARK_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ toolCalling: false, reasoning: true }), vendorMetadata: { note: 'The key is APIKey:APISecret joined with a colon.' } },
  { id: 'chn_stepfun', label: 'StepFun API', adapterType: 'openai_compatible', baseUrl: 'https://api.stepfun.com/v1', secretRef: 'STEPFUN_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ images: true, reasoning: true }) },
  { id: 'chn_yi', label: '01.AI API (Yi)', adapterType: 'openai_compatible', baseUrl: 'https://api.lingyiwanwu.com/v1', secretRef: 'YI_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ toolCalling: false }) },
  { id: 'chn_baichuan', label: 'Baichuan API', adapterType: 'openai_compatible', baseUrl: 'https://api.baichuan-ai.com/v1', secretRef: 'BAICHUAN_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps() },
  { id: 'chn_mimo', label: 'MiMo API (Xiaomi)', adapterType: 'openai_compatible', baseUrl: 'https://token-plan-cn.xiaomimimo.com/v1', secretRef: 'MIMO_API_KEY', cliBinary: null, enabled: true, priority: 2, capabilities: httpCaps({ images: true, toolCalling: false }) },
  { id: 'chn_siliconflow', label: 'SiliconFlow (aggregator)', adapterType: 'openai_compatible', baseUrl: 'https://api.siliconflow.cn/v1', secretRef: 'SILICONFLOW_API_KEY', cliBinary: null, enabled: true, priority: 5, capabilities: httpCaps({ images: true, reasoning: true }), vendorMetadata: { note: 'Open-weight models, org/model ids such as deepseek-ai/DeepSeek-V3 — clone a model with the SiliconFlow id to route here.' } },
];

export const DOMESTIC_MODELS: ModelSpec[] = [
  { id: 'mdl_deepseek_pro', label: 'DeepSeek v4 Pro', familyId: 'fam_deepseek', providerModelId: 'deepseek-v4-pro', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 128000, outputLimit: 16000, costTier: 'low', inputPricePerMToken: 0.3, outputPricePerMToken: 1.2 },
  { id: 'mdl_deepseek_flash', label: 'DeepSeek v4 Flash', familyId: 'fam_deepseek', providerModelId: 'deepseek-v4-flash', capabilities: [...TEXT, 'tool_calling'], contextLimit: 128000, outputLimit: 16000, costTier: 'low', inputPricePerMToken: 0.1, outputPricePerMToken: 0.3 },
  { id: 'mdl_qwen3_max', label: 'Qwen3 Max', familyId: 'fam_qwen', providerModelId: 'qwen3-max', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 256000, outputLimit: 32000, costTier: 'standard', inputPricePerMToken: 1.2, outputPricePerMToken: 6 },
  { id: 'mdl_qwen_plus', label: 'Qwen Plus', familyId: 'fam_qwen', providerModelId: 'qwen-plus', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 1000000, outputLimit: 32000, costTier: 'low', inputPricePerMToken: 0.4, outputPricePerMToken: 1.2 },
  { id: 'mdl_kimi_k2_thinking', label: 'Kimi K2 Thinking', familyId: 'fam_kimi', providerModelId: 'kimi-k2-thinking', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 256000, outputLimit: 32000, costTier: 'standard', inputPricePerMToken: 0.6, outputPricePerMToken: 2.5 },
  { id: 'mdl_kimi_k2_turbo', label: 'Kimi K2 Turbo', familyId: 'fam_kimi', providerModelId: 'kimi-k2-turbo-preview', capabilities: [...TEXT, 'tool_calling'], contextLimit: 256000, outputLimit: 32000, costTier: 'standard', inputPricePerMToken: 1.15, outputPricePerMToken: 8 },
  { id: 'mdl_glm46', label: 'GLM-4.6', familyId: 'fam_glm', providerModelId: 'glm-4.6', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 200000, outputLimit: 64000, costTier: 'low', inputPricePerMToken: 0.6, outputPricePerMToken: 2.2 },
  { id: 'mdl_glm45_air', label: 'GLM-4.5 Air', familyId: 'fam_glm', providerModelId: 'glm-4.5-air', capabilities: [...TEXT, 'tool_calling'], contextLimit: 128000, outputLimit: 32000, costTier: 'low', inputPricePerMToken: 0.2, outputPricePerMToken: 1.1 },
  { id: 'mdl_minimax_m2', label: 'MiniMax M2', familyId: 'fam_minimax', providerModelId: 'MiniMax-M2', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 200000, outputLimit: 64000, costTier: 'low', inputPricePerMToken: 0.3, outputPricePerMToken: 1.2 },
  { id: 'mdl_minimax_m1', label: 'MiniMax M1', familyId: 'fam_minimax', providerModelId: 'MiniMax-M1', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 1000000, outputLimit: 64000, costTier: 'low' },
  { id: 'mdl_doubao_seed16', label: 'Doubao Seed 1.6', familyId: 'fam_doubao', providerModelId: 'doubao-seed-1-6-250615', capabilities: [...TEXT, 'images', 'reasoning', 'tool_calling'], contextLimit: 256000, outputLimit: 32000, costTier: 'low' },
  { id: 'mdl_doubao_seed16_flash', label: 'Doubao Seed 1.6 Flash', familyId: 'fam_doubao', providerModelId: 'doubao-seed-1-6-flash-250615', capabilities: [...TEXT, 'images', 'tool_calling'], contextLimit: 256000, outputLimit: 32000, costTier: 'low' },
  { id: 'mdl_ernie45_turbo', label: 'ERNIE 4.5 Turbo', familyId: 'fam_ernie', providerModelId: 'ernie-4.5-turbo-128k', capabilities: [...TEXT, 'tool_calling'], contextLimit: 128000, outputLimit: 16000, costTier: 'low' },
  { id: 'mdl_ernie_x1', label: 'ERNIE X1 Turbo', familyId: 'fam_ernie', providerModelId: 'ernie-x1-turbo-32k', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 32000, outputLimit: 16000, costTier: 'low' },
  { id: 'mdl_hunyuan_turbos', label: 'Hunyuan TurboS', familyId: 'fam_hunyuan', providerModelId: 'hunyuan-turbos-latest', capabilities: [...TEXT, 'tool_calling'], contextLimit: 32000, outputLimit: 8000, costTier: 'low' },
  { id: 'mdl_hunyuan_t1', label: 'Hunyuan T1', familyId: 'fam_hunyuan', providerModelId: 'hunyuan-t1-latest', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 64000, outputLimit: 16000, costTier: 'low' },
  { id: 'mdl_spark_x1', label: 'Spark X1', familyId: 'fam_spark', providerModelId: 'x1', capabilities: [...TEXT, 'reasoning'], contextLimit: 32000, outputLimit: 8000, costTier: 'low', enabled: true },
  { id: 'mdl_step3', label: 'Step 3', familyId: 'fam_step', providerModelId: 'step-3', capabilities: [...TEXT, 'images', 'reasoning', 'tool_calling'], contextLimit: 64000, outputLimit: 16000, costTier: 'standard' },
  { id: 'mdl_yi_lightning', label: 'Yi Lightning', familyId: 'fam_yi', providerModelId: 'yi-lightning', capabilities: [...TEXT], contextLimit: 16000, outputLimit: 8000, costTier: 'low' },
  { id: 'mdl_baichuan4_turbo', label: 'Baichuan4 Turbo', familyId: 'fam_baichuan', providerModelId: 'Baichuan4-Turbo', capabilities: [...TEXT, 'tool_calling'], contextLimit: 32000, outputLimit: 8000, costTier: 'low' },
  { id: 'mdl_mimo_pro', label: 'MiMo v2.5 Pro', familyId: 'fam_mimo', providerModelId: 'mimo-v2.5-pro', capabilities: [...TEXT], contextLimit: 128000, outputLimit: 16000, costTier: 'low' },
  { id: 'mdl_mimo', label: 'MiMo v2.5', familyId: 'fam_mimo', providerModelId: 'mimo-v2.5', capabilities: [...TEXT, 'images'], contextLimit: 128000, outputLimit: 16000, costTier: 'low' },

  // ── SiliconFlow-hosted models (channel chn_siliconflow) ──
  // Qwen series
  { id: 'mdl_sf_qwen36_27b', label: 'Qwen3.6 27B (SF)', familyId: 'fam_qwen', providerModelId: 'Qwen/Qwen3.6-27B', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.14, outputPricePerMToken: 0.55 },
  { id: 'mdl_sf_qwen36_35b', label: 'Qwen3.6 35B MoE (SF)', familyId: 'fam_qwen', providerModelId: 'Qwen/Qwen3.6-35B-A3B', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.14, outputPricePerMToken: 0.55 },
  { id: 'mdl_sf_qwen35_397b', label: 'Qwen3.5 397B MoE (SF)', familyId: 'fam_qwen', providerModelId: 'Qwen/Qwen3.5-397B-A17B', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'standard', inputPricePerMToken: 0.55, outputPricePerMToken: 2.19 },
  { id: 'mdl_sf_qwen35_122b', label: 'Qwen3.5 122B MoE (SF)', familyId: 'fam_qwen', providerModelId: 'Qwen/Qwen3.5-122B-A10B', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.28, outputPricePerMToken: 1.10 },
  { id: 'mdl_sf_qwen35_35b', label: 'Qwen3.5 35B MoE (SF)', familyId: 'fam_qwen', providerModelId: 'Qwen/Qwen3.5-35B-A3B', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.14, outputPricePerMToken: 0.55 },
  { id: 'mdl_sf_qwen35_9b', label: 'Qwen3.5 9B (SF)', familyId: 'fam_qwen', providerModelId: 'Qwen/Qwen3.5-9B', capabilities: [...TEXT, 'images'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.07, outputPricePerMToken: 0.28 },
  { id: 'mdl_sf_qwen3_coder', label: 'Qwen3 Coder 30B (SF)', familyId: 'fam_qwen', providerModelId: 'Qwen/Qwen3-Coder-30B-A3B-Instruct', capabilities: [...TEXT, 'tool_calling'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.14, outputPricePerMToken: 0.55 },

  // GLM series
  { id: 'mdl_sf_glm52', label: 'GLM-5.2 (SF)', familyId: 'fam_glm', providerModelId: 'zai-org/GLM-5.2', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.28, outputPricePerMToken: 1.10 },
  { id: 'mdl_sf_glm45_air', label: 'GLM-4.5 Air (SF)', familyId: 'fam_glm', providerModelId: 'zai-org/GLM-4.5-Air', capabilities: [...TEXT, 'tool_calling'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.07, outputPricePerMToken: 0.28 },

  // Kimi / Moonshot
  { id: 'mdl_sf_kimi_k26', label: 'Kimi K2.6 (SF)', familyId: 'fam_kimi', providerModelId: 'Pro/moonshotai/Kimi-K2.6', capabilities: [...TEXT, 'images', 'reasoning', 'tool_calling'], contextLimit: 131072, outputLimit: 16384, costTier: 'standard', inputPricePerMToken: 0.55, outputPricePerMToken: 2.19 },
  { id: 'mdl_sf_kimi_k27_code', label: 'Kimi K2.7 Code (SF)', familyId: 'fam_kimi', providerModelId: 'moonshotai/Kimi-K2.7-Code', capabilities: [...TEXT, 'tool_calling'], contextLimit: 131072, outputLimit: 16384, costTier: 'standard', inputPricePerMToken: 0.55, outputPricePerMToken: 2.19 },

  // MiniMax
  { id: 'mdl_sf_minimax_m25', label: 'MiniMax M2.5 (SF)', familyId: 'fam_minimax', providerModelId: 'MiniMaxAI/MiniMax-M2.5', capabilities: [...TEXT, 'reasoning', 'tool_calling'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.28, outputPricePerMToken: 1.10 },

  // StepFun
  { id: 'mdl_sf_step35_flash', label: 'Step 3.5 Flash (SF)', familyId: 'fam_step', providerModelId: 'stepfun-ai/Step-3.5-Flash', capabilities: [...TEXT, 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.14, outputPricePerMToken: 0.55 },

  // ByteDance
  { id: 'mdl_sf_seed_oss', label: 'Seed OSS 36B (SF)', familyId: 'fam_doubao', providerModelId: 'ByteDance-Seed/Seed-OSS-36B-Instruct', capabilities: [...TEXT, 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.14, outputPricePerMToken: 0.55 },

  // Tencent
  { id: 'mdl_sf_hunyuan_a13b', label: 'Hunyuan A13B (SF)', familyId: 'fam_hunyuan', providerModelId: 'tencent/Hunyuan-A13B-Instruct', capabilities: [...TEXT, 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.14, outputPricePerMToken: 0.55 },

  // Indie / other notable models
  { id: 'mdl_sf_ling_flash', label: 'Ling Flash 2.0 (SF)', familyId: 'fam_yi', providerModelId: 'inclusionAI/Ling-flash-2.0', capabilities: [...TEXT], contextLimit: 32768, outputLimit: 8192, costTier: 'low', inputPricePerMToken: 0.07, outputPricePerMToken: 0.28 },
  { id: 'mdl_sf_longcat', label: 'LongCat 2.0 (SF)', familyId: 'fam_yi', providerModelId: 'meituan-longcat/LongCat-2.0', capabilities: [...TEXT, 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.14, outputPricePerMToken: 0.55 },
  { id: 'mdl_sf_nex_n2', label: 'Nex N2 Pro (SF)', familyId: 'fam_yi', providerModelId: 'nex-agi/Nex-N2-Pro', capabilities: [...TEXT, 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low' },

  // ── SiliconFlow vision models ──
  { id: 'mdl_sf_qwen3_vl_32b', label: 'Qwen3-VL 32B Thinking (SF)', familyId: 'fam_qwen', providerModelId: 'Qwen/Qwen3-VL-32B-Thinking', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.28, outputPricePerMToken: 1.10 },
  { id: 'mdl_sf_qwen3_vl_32b_instruct', label: 'Qwen3-VL 32B (SF)', familyId: 'fam_qwen', providerModelId: 'Qwen/Qwen3-VL-32B-Instruct', capabilities: [...TEXT, 'images'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.14, outputPricePerMToken: 0.55 },
  { id: 'mdl_sf_glm45v', label: 'GLM-4.5V (SF)', familyId: 'fam_glm', providerModelId: 'zai-org/GLM-4.5V', capabilities: [...TEXT, 'images', 'reasoning'], contextLimit: 131072, outputLimit: 16384, costTier: 'low', inputPricePerMToken: 0.28, outputPricePerMToken: 1.10 },
];

export const DOMESTIC_EXPERTS: ExpertSpec[] = [
  { id: 'exp_deepseek_pro', label: 'DeepSeek Pro', familyId: 'fam_deepseek', description: 'DeepSeek v4 Pro via the official API.', tags: ['domestic', 'reasoning'], routes: [{ channelId: 'chn_deepseek', modelId: 'mdl_deepseek_pro' }, manualRoute('mdl_deepseek_pro')] },
  { id: 'exp_deepseek_flash', label: 'DeepSeek Flash', familyId: 'fam_deepseek', description: 'DeepSeek v4 Flash — low cost.', tags: ['domestic', 'low-cost'], routes: [{ channelId: 'chn_deepseek', modelId: 'mdl_deepseek_flash' }, manualRoute('mdl_deepseek_flash')] },
  { id: 'exp_qwen', label: 'Qwen', familyId: 'fam_qwen', description: 'Qwen3 Max via DashScope.', tags: ['domestic', 'reasoning'], routes: [{ channelId: 'chn_qwen', modelId: 'mdl_qwen3_max' }, manualRoute('mdl_qwen3_max')] },
  { id: 'exp_kimi', label: 'Kimi', familyId: 'fam_kimi', description: 'Kimi K2 Thinking via the Moonshot API.', tags: ['domestic', 'reasoning'], routes: [{ channelId: 'chn_kimi', modelId: 'mdl_kimi_k2_thinking' }, manualRoute('mdl_kimi_k2_thinking')] },
  { id: 'exp_glm', label: 'GLM', familyId: 'fam_glm', description: 'GLM-4.6 via the Zhipu BigModel API.', tags: ['domestic', 'reasoning'], routes: [{ channelId: 'chn_glm', modelId: 'mdl_glm46' }, manualRoute('mdl_glm46')] },
  { id: 'exp_minimax', label: 'MiniMax', familyId: 'fam_minimax', description: 'MiniMax M2 via the official API.', tags: ['domestic'], routes: [{ channelId: 'chn_minimax', modelId: 'mdl_minimax_m2' }, manualRoute('mdl_minimax_m2')] },
  { id: 'exp_doubao', label: 'Doubao', familyId: 'fam_doubao', description: 'Doubao Seed 1.6 via Volcengine Ark.', tags: ['domestic'], routes: [{ channelId: 'chn_doubao', modelId: 'mdl_doubao_seed16' }, manualRoute('mdl_doubao_seed16')] },
  { id: 'exp_ernie', label: 'ERNIE', familyId: 'fam_ernie', description: 'ERNIE 4.5 Turbo via Baidu Qianfan.', tags: ['domestic'], routes: [{ channelId: 'chn_qianfan', modelId: 'mdl_ernie45_turbo' }, manualRoute('mdl_ernie45_turbo')] },
  { id: 'exp_hunyuan', label: 'Hunyuan', familyId: 'fam_hunyuan', description: 'Tencent Hunyuan TurboS via the official API.', tags: ['domestic'], routes: [{ channelId: 'chn_hunyuan', modelId: 'mdl_hunyuan_turbos' }, manualRoute('mdl_hunyuan_turbos')] },
  { id: 'exp_spark', label: 'Spark', familyId: 'fam_spark', description: 'iFlytek Spark X1 via the open-platform API.', tags: ['domestic'], routes: [{ channelId: 'chn_spark', modelId: 'mdl_spark_x1' }, manualRoute('mdl_spark_x1')] },
  { id: 'exp_step', label: 'Step', familyId: 'fam_step', description: 'StepFun Step 3 via the official API.', tags: ['domestic'], routes: [{ channelId: 'chn_stepfun', modelId: 'mdl_step3' }, manualRoute('mdl_step3')] },
  { id: 'exp_yi', label: 'Yi', familyId: 'fam_yi', description: '01.AI Yi Lightning via the official API.', tags: ['domestic', 'low-cost'], routes: [{ channelId: 'chn_yi', modelId: 'mdl_yi_lightning' }, manualRoute('mdl_yi_lightning')] },
  { id: 'exp_baichuan', label: 'Baichuan', familyId: 'fam_baichuan', description: 'Baichuan4 Turbo via the official API.', tags: ['domestic'], routes: [{ channelId: 'chn_baichuan', modelId: 'mdl_baichuan4_turbo' }, manualRoute('mdl_baichuan4_turbo')] },
  { id: 'exp_mimo', label: 'MiMo v2.5', familyId: 'fam_mimo', description: 'Xiaomi MiMo v2.5 — supports images.', tags: ['domestic'], routes: [{ channelId: 'chn_mimo', modelId: 'mdl_mimo' }, manualRoute('mdl_mimo')] },
  { id: 'exp_mimo_pro', label: 'MiMo v2.5 Pro', familyId: 'fam_mimo', description: 'Xiaomi MiMo v2.5 Pro — text only.', tags: ['domestic'], routes: [{ channelId: 'chn_mimo', modelId: 'mdl_mimo_pro' }, manualRoute('mdl_mimo_pro')] },

  // ── SiliconFlow-hosted experts ──
  // Qwen series
  { id: 'exp_sf_qwen36_27b', label: 'Qwen3.6 27B (SF)', familyId: 'fam_qwen', description: 'Qwen3.6 27B dense via SiliconFlow.', tags: ['domestic', 'siliconflow', 'qwen'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_qwen36_27b' }, manualRoute('mdl_sf_qwen36_27b')] },
  { id: 'exp_sf_qwen35_397b', label: 'Qwen3.5 397B MoE (SF)', familyId: 'fam_qwen', description: 'Qwen3.5 397B-A17B — largest open-weight MoE, via SiliconFlow.', tags: ['domestic', 'siliconflow', 'qwen', 'frontier'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_qwen35_397b' }, manualRoute('mdl_sf_qwen35_397b')] },
  { id: 'exp_sf_qwen35_122b', label: 'Qwen3.5 122B MoE (SF)', familyId: 'fam_qwen', description: 'Qwen3.5 122B-A10B MoE via SiliconFlow.', tags: ['domestic', 'siliconflow', 'qwen'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_qwen35_122b' }, manualRoute('mdl_sf_qwen35_122b')] },
  { id: 'exp_sf_qwen3_coder', label: 'Qwen3 Coder 30B (SF)', familyId: 'fam_qwen', description: 'Qwen3-Coder-30B-A3B — code generation specialist, via SiliconFlow.', tags: ['domestic', 'siliconflow', 'qwen', 'coding'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_qwen3_coder' }, manualRoute('mdl_sf_qwen3_coder')] },

  // GLM series
  { id: 'exp_sf_glm52', label: 'GLM-5.2 (SF)', familyId: 'fam_glm', description: 'Zhipu GLM-5.2 via SiliconFlow.', tags: ['domestic', 'siliconflow', 'glm', 'reasoning'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_glm52' }, manualRoute('mdl_sf_glm52')] },
  { id: 'exp_sf_glm45_air', label: 'GLM-4.5 Air (SF)', familyId: 'fam_glm', description: 'Zhipu GLM-4.5 Air — lightweight, via SiliconFlow.', tags: ['domestic', 'siliconflow', 'glm', 'low-cost'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_glm45_air' }, manualRoute('mdl_sf_glm45_air')] },

  // Kimi
  { id: 'exp_sf_kimi_k26', label: 'Kimi K2.6 (SF)', familyId: 'fam_kimi', description: 'Moonshot Kimi K2.6 via SiliconFlow.', tags: ['domestic', 'siliconflow', 'kimi', 'reasoning'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_kimi_k26' }, manualRoute('mdl_sf_kimi_k26')] },
  { id: 'exp_sf_kimi_k27_code', label: 'Kimi K2.7 Code (SF)', familyId: 'fam_kimi', description: 'Moonshot Kimi K2.7 Code via SiliconFlow.', tags: ['domestic', 'siliconflow', 'kimi', 'coding'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_kimi_k27_code' }, manualRoute('mdl_sf_kimi_k27_code')] },

  // MiniMax
  { id: 'exp_sf_minimax_m25', label: 'MiniMax M2.5 (SF)', familyId: 'fam_minimax', description: 'MiniMax M2.5 via SiliconFlow.', tags: ['domestic', 'siliconflow', 'minimax'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_minimax_m25' }, manualRoute('mdl_sf_minimax_m25')] },

  // StepFun
  { id: 'exp_sf_step35_flash', label: 'Step 3.5 Flash (SF)', familyId: 'fam_step', description: 'StepFun Step 3.5 Flash via SiliconFlow.', tags: ['domestic', 'siliconflow', 'stepfun'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_step35_flash' }, manualRoute('mdl_sf_step35_flash')] },

  // ByteDance
  { id: 'exp_sf_seed_oss', label: 'Seed OSS 36B (SF)', familyId: 'fam_doubao', description: 'ByteDance Seed-OSS-36B open model via SiliconFlow.', tags: ['domestic', 'siliconflow', 'doubao'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_seed_oss' }, manualRoute('mdl_sf_seed_oss')] },

  // Tencent
  { id: 'exp_sf_hunyuan_a13b', label: 'Hunyuan A13B (SF)', familyId: 'fam_hunyuan', description: 'Tencent Hunyuan A13B via SiliconFlow.', tags: ['domestic', 'siliconflow', 'hunyuan'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_hunyuan_a13b' }, manualRoute('mdl_sf_hunyuan_a13b')] },

  // Indie
  { id: 'exp_sf_ling_flash', label: 'Ling Flash 2.0 (SF)', familyId: 'fam_yi', description: 'InclusionAI Ling Flash 2.0 — fast & cheap, via SiliconFlow.', tags: ['domestic', 'siliconflow', 'low-cost'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_ling_flash' }, manualRoute('mdl_sf_ling_flash')] },
  { id: 'exp_sf_longcat', label: 'LongCat 2.0 (SF)', familyId: 'fam_yi', description: 'Meituan LongCat 2.0 via SiliconFlow.', tags: ['domestic', 'siliconflow'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_longcat' }, manualRoute('mdl_sf_longcat')] },
  { id: 'exp_sf_nex_n2', label: 'Nex N2 Pro (SF)', familyId: 'fam_yi', description: 'Nex AGI N2 Pro via SiliconFlow.', tags: ['domestic', 'siliconflow'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_nex_n2' }, manualRoute('mdl_sf_nex_n2')] },

  // SF experts without model-size siblings
  { id: 'exp_sf_qwen36_35b', label: 'Qwen3.6 35B MoE (SF)', familyId: 'fam_qwen', description: 'Qwen3.6 35B-A3B MoE via SiliconFlow.', tags: ['domestic', 'siliconflow', 'qwen'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_qwen36_35b' }, manualRoute('mdl_sf_qwen36_35b')] },
  { id: 'exp_sf_qwen35_35b', label: 'Qwen3.5 35B MoE (SF)', familyId: 'fam_qwen', description: 'Qwen3.5 35B-A3B MoE via SiliconFlow.', tags: ['domestic', 'siliconflow', 'qwen'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_qwen35_35b' }, manualRoute('mdl_sf_qwen35_35b')] },
  { id: 'exp_sf_qwen35_9b', label: 'Qwen3.5 9B (SF)', familyId: 'fam_qwen', description: 'Qwen3.5 9B via SiliconFlow — small and cheap.', tags: ['domestic', 'siliconflow', 'qwen', 'low-cost'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_qwen35_9b' }, manualRoute('mdl_sf_qwen35_9b')] },
  { id: 'exp_sf_qwen3_vl_32b_instruct', label: 'Qwen3-VL 32B Instruct (SF)', familyId: 'fam_qwen', description: 'Qwen3-VL-32B-Instruct — vision without thinking overhead, via SiliconFlow.', tags: ['domestic', 'siliconflow', 'vision'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_qwen3_vl_32b_instruct' }, manualRoute('mdl_sf_qwen3_vl_32b_instruct')] },

  // SF vision experts
  { id: 'exp_sf_qwen3_vl_32b', label: 'Qwen3-VL 32B (SF)', familyId: 'fam_qwen', description: 'Qwen3-VL-32B-Thinking — vision + reasoning, via SiliconFlow.', tags: ['domestic', 'siliconflow', 'vision', 'reasoning'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_qwen3_vl_32b' }, manualRoute('mdl_sf_qwen3_vl_32b')] },
  { id: 'exp_sf_glm45v', label: 'GLM-4.5V (SF)', familyId: 'fam_glm', description: 'GLM-4.5V — vision model, via SiliconFlow.', tags: ['domestic', 'siliconflow', 'vision'], routes: [{ channelId: 'chn_siliconflow', modelId: 'mdl_sf_glm45v' }, manualRoute('mdl_sf_glm45v')] },
];
