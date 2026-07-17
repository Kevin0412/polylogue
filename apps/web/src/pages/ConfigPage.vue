<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useConfigStore } from '../stores/config.ts';
import { api } from '../api/client.ts';
import { readinessDetailLabel, readinessLabel } from '../ui/labels.ts';

const config = useConfigStore();
onMounted(() => { if (!config.bundle) void config.load(); });

const busy = ref('');
const keyValue = ref<Record<string, string>>({});
const error = ref('');
const showAdvanced = ref(false);
const showAdd = ref(false);
const addForm = ref({ label: '', baseUrl: '', key: '', modelLabel: '', modelId: '' });

/** Each provider = one channel that isn't fake or manual. */
const providers = computed(() => {
  const bundle = config.bundle;
  if (!bundle) return [];
  const channels = bundle.channels.filter((c) => !['chn_fake', 'chn_manual'].includes(c.id));
  const models = new Map(bundle.models.map((m) => [m.id, m]));
  const families = new Map(bundle.families.map((f) => [f.id, f]));

  return channels.map((ch) => {
    // Experts whose primary (first) route uses this channel.
    const experts = bundle.experts.filter((e) => e.routes[0]?.channelId === ch.id && e.id !== 'exp_mimo');
    const expertModels = experts.map((e) => {
      const route = e.routes[0]!;
      const model = models.get(route.modelId);
      return { expert: e, model, familyLabel: families.get(e.familyId)?.label ?? '', modelLabel: model?.label ?? route.modelId };
    });
    return { channel: ch, experts: expertModels };
  }).filter((p) => p.experts.length > 0);
});

async function saveKey(channelId: string): Promise<void> {
  const val = (keyValue.value[channelId] ?? '').trim();
  if (!val) return;
  busy.value = channelId;
  error.value = '';
  try {
    await api.setChannelSecret(channelId, val);
    keyValue.value[channelId] = '';
    await config.load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = '';
  }
}

async function clearKey(channelId: string): Promise<void> {
  busy.value = channelId;
  try {
    await api.clearChannelSecret(channelId);
    await config.load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = '';
  }
}

async function toggleExpert(expertId: string, enabled: boolean): Promise<void> {
  try {
    await api.updateExpert(expertId, { enabled });
    await config.load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
}

async function addApi(): Promise<void> {
  if (!addForm.value.label || !addForm.value.baseUrl || !addForm.value.modelLabel || !addForm.value.modelId) return;
  busy.value = 'new';
  error.value = '';
  try {
    // Create family
    const familyKey = `custom_${Date.now().toString(36)}`;
    await api.createFamily({ id: `fam_${familyKey}`, key: familyKey, label: addForm.value.label, origin: 'other' as const, sortOrder: 90 });
    // Create channel
    const ch = await api.createChannel({
      label: addForm.value.label,
      adapterType: 'openai_compatible' as const,
      baseUrl: addForm.value.baseUrl,
      secretRef: `${addForm.value.label.replace(/\s+/g, '_').toUpperCase()}_KEY`,
      capabilities: { text: true, streaming: true, usage: true, systemRole: true, images: false, reasoning: false, toolCalling: false },
    });
    // Create model
    await api.createModel({
      familyId: `fam_${familyKey}`,
      label: addForm.value.modelLabel,
      providerModelId: addForm.value.modelId,
      capabilities: ['text', 'streaming', 'usage', 'system_role'],
      contextLimit: 131072,
      outputLimit: 16384,
      costTier: 'low' as const,
    });
    // Create expert
    const expertId = `exp_${familyKey}`;
    const modelId = `mdl_${familyKey}`;
    await api.createExpert({
      id: expertId,
      label: addForm.value.modelLabel,
      familyId: `fam_${familyKey}`,
      description: `${addForm.value.label} — ${addForm.value.modelId}`,
      tags: ['custom'],
      routes: [{ channelId: ch.id, modelId, priority: 0, costTier: 'low' as const }],
    });
    // Save key if provided
    if (addForm.value.key.trim()) {
      await api.setChannelSecret(ch.id, addForm.value.key.trim());
    }
    addForm.value = { label: '', baseUrl: '', key: '', modelLabel: '', modelId: '' };
    showAdd.value = false;
    await config.load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = '';
  }
}

async function deleteSet(setId: string): Promise<void> {
  try {
    await api.deleteExpertSet(setId);
    await config.load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
}
</script>

<template>
  <div class="col-center" style="max-width: 760px; margin: 0 auto; padding: 24px 16px">
    <div class="spread" style="margin-bottom: 16px">
      <h2 style="margin: 0">配置</h2>
      <button class="ghost small" @click="showAdvanced = !showAdvanced">{{ showAdvanced ? '收起' : '高级' }}</button>
    </div>
    <p class="muted small" style="margin-bottom: 20px">粘贴 API Key → 勾选想用的模型 → 回首页开始对话。密钥只存在本机文件，永不上传。</p>

    <div v-if="error" class="err-text small" style="margin-bottom: 10px">{{ error }}</div>

    <div v-for="p in providers" :key="p.channel.id" class="card" style="margin-bottom: 16px; border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 16px 18px">
      <div class="spread" style="margin-bottom: 8px">
        <div>
          <strong>{{ p.channel.label }}</strong>
          <span class="small muted" style="margin-left: 8px">{{ p.channel.adapterType === 'openai_compatible' ? 'OpenAI 兼容' : p.channel.adapterType }}</span>
        </div>
        <span class="badge" :class="p.channel.secretPresent ? 'ok' : 'warn'">{{ p.channel.secretPresent ? '已配置' : '缺密钥' }}</span>
      </div>

      <div class="small muted" style="margin-bottom: 6px">{{ p.channel.baseUrl }}</div>

      <!-- Readiness -->
      <div v-if="p.channel.readiness.checkedAt" class="small" style="margin-bottom: 8px">
        <span class="badge" :class="p.channel.readiness.status === 'ready' ? 'ok' : p.channel.readiness.status === 'degraded' ? 'warn' : 'err'">{{ readinessLabel(p.channel.readiness.status) }}</span>
        <span v-if="readinessDetailLabel(p.channel.readiness.detail)" class="muted"> — {{ readinessDetailLabel(p.channel.readiness.detail) }}</span>
        <span class="muted"> · 检测于 {{ new Date(p.channel.readiness.checkedAt).toLocaleTimeString() }}</span>
      </div>

      <!-- Key input -->
      <div class="row" style="margin-bottom: 8px">
        <input v-model="keyValue[p.channel.id]" type="password" autocomplete="off" :placeholder="p.channel.secretPresent ? '密钥已配置（输入新密钥覆盖）' : '粘贴 API Key'" style="flex: 1" />
        <button class="small" :disabled="!keyValue[p.channel.id]?.trim() || busy === p.channel.id" @click="saveKey(p.channel.id)">{{ busy === p.channel.id ? '…' : '保存' }}</button>
        <button v-if="p.channel.secretPresent" class="small ghost" :disabled="busy === p.channel.id" @click="clearKey(p.channel.id)">清除</button>
      </div>

      <!-- Models -->
      <div v-if="p.experts.length" style="margin-top: 6px">
        <div class="small muted" style="margin-bottom: 4px">模型</div>
        <div class="row">
          <span
            v-for="em in p.experts"
            :key="em.expert.id"
            class="chip"
            :class="{ on: em.expert.enabled }"
            :title="`${em.familyLabel} · ${em.modelLabel}${em.model?.providerModelId ? ' · ' + em.model.providerModelId : ''}`"
            @click="toggleExpert(em.expert.id, !em.expert.enabled)"
          >{{ em.expert.label }}</span>
        </div>
      </div>
    </div>

    <!-- Add custom API -->
    <div style="margin-top: 20px">
      <button class="ghost small" @click="showAdd = !showAdd">{{ showAdd ? '取消' : '+ 添加 API' }}</button>
      <template v-if="showAdd">
        <div class="card" style="margin-top: 12px; border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 16px 18px">
          <strong style="font-size: 14px">添加 OpenAI 兼容 API</strong>
          <p class="small muted" style="margin: 4px 0 10px">填完自动创建渠道、模型和专家席位。适配器固定为 OpenAI 兼容。</p>
          <div class="row" style="gap: 8px; margin-bottom: 8px">
            <input v-model="addForm.label" placeholder="显示名称，如 我的 API" style="flex:1" />
            <input v-model="addForm.baseUrl" placeholder="Base URL，如 https://api.example.com/v1" style="flex:2" />
          </div>
          <div class="row" style="gap: 8px; margin-bottom: 8px">
            <input v-model="addForm.modelLabel" placeholder="模型显示名，如 MyModel" style="flex:1" />
            <input v-model="addForm.modelId" placeholder="Provider Model ID，如 my-model-v1" style="flex:1" />
          </div>
          <input v-model="addForm.key" type="password" autocomplete="off" placeholder="API Key（可选，也可后续在卡片中填入）" style="margin-bottom: 8px" />
          <button class="primary small" :disabled="!addForm.label || !addForm.baseUrl || !addForm.modelLabel || !addForm.modelId || busy === 'new'" @click="addApi">{{ busy === 'new' ? '创建中…' : '创建' }}</button>
        </div>
      </template>
    </div>

    <!-- Expert sets -->
    <div v-if="config.bundle" style="margin-top: 20px">
      <div class="spread" style="margin-bottom: 8px">
        <strong style="font-size: 15px">模型组合</strong>
      </div>
      <p class="small muted" style="margin-bottom: 10px">在首页选模型时可一键套用组合。内置组合不可删除。</p>
      <div class="row">
        <span
          v-for="set in config.bundle.expertSets"
          :key="set.id"
          class="chip"
          :class="{ on: !set.builtin }"
          :title="set.builtin ? '内置组合' : '自定义组合'"
        >
          {{ set.label }} · {{ set.expertIds.length }}
          <button
            v-if="!set.builtin"
            class="ghost small"
            style="margin-left: 2px; padding: 0 3px"
            @click="deleteSet(set.id)"
          >×</button>
        </span>
        <span v-if="!config.bundle.expertSets.some((s) => !s.builtin)" class="small muted">暂无自定义组合。在首页「选择模型」中选好后可存为组合。</span>
      </div>
    </div>

    <!-- Advanced -->
    <template v-if="showAdvanced">
      <details style="margin-top: 8px">
        <summary class="small muted" style="cursor: pointer">提示词模板</summary>
        <p class="small muted">分析提示词可在 总结分析 抽屉中切换模型时按需编辑。</p>
      </details>
      <details style="margin-top: 8px">
        <summary class="small muted" style="cursor: pointer">调度与预算</summary>
        <p class="small muted">协调者模型、分析默认模型、单轮预算上限等。暂未提供 UI，可后续补充。</p>
      </details>
    </template>
  </div>
</template>
