<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';
import type { Family, Model } from '../../api/types.ts';

const config = useConfigStore();
const query = ref('');
const familyFilter = ref('');
const models = computed(() => {
  const q = query.value.trim().toLowerCase();
  return (config.bundle?.models ?? []).filter((m) => {
    if (familyFilter.value && m.familyId !== familyFilter.value) return false;
    return !q || `${m.label} ${m.providerModelId} ${config.familyLabel(m.familyId)}`.toLowerCase().includes(q);
  });
});
const families = computed(() => config.bundle?.families ?? []);
const adding = ref(false);
const editingId = ref<string | null>(null);
const addingFamily = ref(false);
const familyForm = reactive({ key: '', label: '', origin: 'other' as Family['origin'] });
const capabilityKeys = ['text', 'images', 'streaming', 'usage', 'reasoning', 'system_role', 'tool_calling'] as const;
const form = reactive({
  label: '', familyId: '', providerModelId: '', contextLimit: 128000, outputLimit: 8192, costTier: 'standard',
  inputPricePerMToken: null as number | null, outputPricePerMToken: null as number | null,
  reasoningEffort: '' as '' | 'low' | 'medium' | 'high',
  extraParamsText: '',
  capabilities: { text: true, images: false, streaming: true, usage: true, reasoning: false, system_role: true, tool_calling: false } as Record<string, boolean>,
});
const formError = ref('');
const pageError = ref('');

async function reload(fn: () => Promise<unknown>): Promise<void> {
  pageError.value = '';
  try {
    await fn();
    await config.load();
  } catch (err) {
    pageError.value = err instanceof Error ? err.message : String(err);
  }
}
const toggle = (m: Model) => reload(() => api.updateModel(m.id, { enabled: !m.enabled }));
const clone = (m: Model) => reload(() => api.cloneModel(m.id));
const del = (m: Model) => reload(() => api.deleteModel(m.id));
async function create(): Promise<void> {
  formError.value = '';
  let extraParams: Record<string, unknown> = {};
  if (form.extraParamsText.trim()) {
    try {
      extraParams = JSON.parse(form.extraParamsText) as Record<string, unknown>;
    } catch {
      formError.value = '高级参数不是合法 JSON';
      return;
    }
  }
  const capabilities = capabilityKeys.filter((key) => form.capabilities[key]);
  const input = {
    label: form.label, familyId: form.familyId, providerModelId: form.providerModelId, capabilities,
    contextLimit: form.contextLimit, outputLimit: form.outputLimit, costTier: form.costTier,
    inputPricePerMToken: form.inputPricePerMToken, outputPricePerMToken: form.outputPricePerMToken,
    reasoningEffort: form.reasoningEffort || null,
    extraParams,
  };
  await reload(() => editingId.value ? api.updateModel(editingId.value, input as Partial<Model>) : api.createModel(input as Partial<Model>));
  adding.value = false;
  editingId.value = null;
  form.label = '';
  form.extraParamsText = '';
}
function edit(model: Model): void {
  editingId.value = model.id;
  adding.value = true;
  Object.assign(form, {
    label: model.label, familyId: model.familyId, providerModelId: model.providerModelId,
    contextLimit: model.contextLimit, outputLimit: model.outputLimit, costTier: model.costTier,
    inputPricePerMToken: model.inputPricePerMToken, outputPricePerMToken: model.outputPricePerMToken,
    reasoningEffort: model.reasoningEffort ?? '',
    extraParamsText: Object.keys(model.extraParams ?? {}).length ? JSON.stringify(model.extraParams) : '',
  });
  for (const key of capabilityKeys) form.capabilities[key] = model.capabilities.includes(key);
}
async function createFamily(): Promise<void> {
  await reload(() => api.createFamily(familyForm));
  addingFamily.value = false;
  familyForm.key = '';
  familyForm.label = '';
}
</script>

<template>
  <div class="spread"><h3>模型</h3><div class="row"><button class="small ghost" @click="addingFamily = !addingFamily">+ 家族</button><button class="small" @click="adding = !adding">+ 新增模型</button></div></div>
  <p class="muted small">可添加任意模型——没有硬编码列表。「克隆」可为另一渠道 / 另一 provider id 建变体。</p>
  <div class="row" style="margin-bottom: 8px">
    <input v-model="query" placeholder="搜索模型 / provider id…" style="max-width: 260px" />
    <select v-model="familyFilter" style="max-width: 180px">
      <option value="">全部家族</option>
      <option v-for="f in families" :key="f.id" :value="f.id">{{ f.label }}</option>
    </select>
    <span class="small muted">{{ models.length }} 个</span>
  </div>

  <div v-if="addingFamily" class="card"><div class="body row" style="border-top: none">
    <input v-model="familyForm.key" placeholder="family-key" style="flex: 1" />
    <input v-model="familyForm.label" placeholder="家族名称" style="flex: 1" />
    <select v-model="familyForm.origin" style="max-width: 150px"><option value="overseas">海外</option><option value="domestic">国内</option><option value="other">其他</option></select>
    <button class="primary small" :disabled="!familyForm.key || !familyForm.label" @click="createFamily">创建家族</button>
  </div></div>

  <template v-if="adding"><div class="drawer-mask" @click="adding = false; editingId = null"></div><div class="drawer">
    <div class="spread"><h3>{{ editingId ? '编辑模型' : '新增模型' }}</h3><button class="ghost" @click="adding = false; editingId = null">关闭</button></div>
    <div class="row">
      <div style="flex: 2"><label>名称</label><input v-model="form.label" /></div>
      <div style="flex: 1"><label>家族</label><select v-model="form.familyId"><option v-for="f in families" :key="f.id" :value="f.id">{{ f.label }}</option></select></div>
    </div>
    <label>Provider 模型 id</label><input v-model="form.providerModelId" placeholder="deepseek-v4-pro" />
    <div class="row">
      <div><label>上下文上限</label><input type="number" v-model.number="form.contextLimit" /></div>
      <div><label>输出上限</label><input type="number" v-model.number="form.outputLimit" /></div>
      <div><label>成本档</label><select v-model="form.costTier"><option>free</option><option>low</option><option>standard</option><option>premium</option></select></div>
    </div>
    <div class="row" style="margin-top: 6px">
      <span v-for="key in capabilityKeys" :key="key" class="chip" :class="{ on: form.capabilities[key] }" @click="form.capabilities[key] = !form.capabilities[key]">{{ key }}</span>
    </div>
    <div class="row">
      <div><label>输入价 $ / 百万 token</label><input type="number" min="0" step="0.01" v-model.number="form.inputPricePerMToken" /></div>
      <div><label>输出价 $ / 百万 token</label><input type="number" min="0" step="0.01" v-model.number="form.outputPricePerMToken" /></div>
      <div><label>思考程度（reasoning_effort）</label>
        <select v-model="form.reasoningEffort">
          <option value="">跟随厂商默认</option>
          <option value="low">低</option>
          <option value="medium">中</option>
          <option value="high">高</option>
        </select>
      </div>
    </div>
    <label>厂商高级参数（JSON，原样并入请求体，例如 {"enable_thinking": true, "thinking_budget": 4096}）</label>
    <input v-model="form.extraParamsText" class="mono" placeholder='{}' />
    <div v-if="formError" class="err-text small" style="margin-top: 4px">{{ formError }}</div>
    <button class="primary small" style="margin-top: 8px" :disabled="!form.label || !form.familyId" @click="create">{{ editingId ? '保存模型' : '创建' }}</button>
  </div></template>

  <div v-if="pageError" class="err-text small" style="margin-bottom: 6px">{{ pageError }}</div>
  <table class="table">
    <thead><tr><th>模型</th><th>家族</th><th>Provider id</th><th>能力</th><th>成本档</th><th></th></tr></thead>
    <tbody>
      <tr v-for="m in models" :key="m.id">
        <td>{{ m.label }}</td>
        <td class="small">{{ config.familyLabel(m.familyId) }}</td>
        <td class="mono small">{{ m.providerModelId || '（默认）' }}</td>
        <td class="small">{{ m.capabilities.join(', ') }}</td>
        <td class="small">{{ m.costTier }}</td>
        <td class="row">
          <button class="small ghost" @click="toggle(m)">{{ m.enabled ? '停用' : '启用' }}</button>
          <button class="small ghost" @click="edit(m)">编辑</button>
          <button class="small ghost" @click="clone(m)">克隆</button>
          <button class="small ghost" @click="del(m)">删除</button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
