<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';
import type { Expert, ExpertSet, Route } from '../../api/types.ts';

type RouteDraft = Omit<Route, 'id'>;

const config = useConfigStore();
const query = ref('');
const familyFilter = ref('');
const allExperts = computed(() => config.bundle?.experts ?? []);
const experts = computed(() => {
  const q = query.value.trim().toLowerCase();
  return allExperts.value.filter((e) => {
    if (familyFilter.value && e.familyId !== familyFilter.value) return false;
    return !q || `${e.label} ${config.familyLabel(e.familyId)} ${e.tags.join(' ')}`.toLowerCase().includes(q);
  });
});
const families = computed(() => config.bundle?.families ?? []);
const channels = computed(() => config.bundle?.channels ?? []);
const models = computed(() => config.bundle?.models ?? []);
const sets = computed(() => config.bundle?.expertSets ?? []);
const adding = ref(false);
const editingId = ref<string | null>(null);
const testResult = ref<Record<string, string>>({});
const testing = ref<Set<string>>(new Set());
const pageError = ref('');
const form = reactive({
  label: '', familyId: '', description: '', tags: '', systemPrompt: '', systemPromptEnabled: false,
  defaultParticipation: true, premium: false, enabled: true, routes: [] as RouteDraft[],
});

const setEditor = ref(false);
const editingSetId = ref<string | null>(null);
const setExperts = ref<Set<string>>(new Set());
const setForm = reactive({ key: '', label: '', description: '' });

async function reload(fn: () => Promise<unknown>): Promise<void> {
  pageError.value = '';
  try {
    await fn();
    await config.load();
  } catch (err) {
    pageError.value = err instanceof Error ? err.message : String(err);
  }
}
const toggle = (expert: Expert) => reload(() => api.updateExpert(expert.id, { enabled: !expert.enabled }));

async function test(expert: Expert): Promise<void> {
  testing.value = new Set([...testing.value, expert.id]);
  try {
    const result = await api.testExpert(expert.id);
    testResult.value = { ...testResult.value, [expert.id]: result.ok ? `正常：${result.text?.slice(0, 60)}` : `出错：${result.error}` };
  } catch (err) {
    testResult.value = { ...testResult.value, [expert.id]: `出错：${err instanceof Error ? err.message : String(err)}` };
  } finally {
    testing.value = new Set([...testing.value].filter((id) => id !== expert.id));
  }
}

function addRoute(): void {
  form.routes.push({
    channelId: channels.value[0]?.id ?? '', modelId: models.value[0]?.id ?? '', priority: form.routes.length,
    costTier: 'standard', allowAutoFallback: true, enabled: true,
  });
}

function moveRoute(index: number, offset: number): void {
  const target = index + offset;
  if (target < 0 || target >= form.routes.length) return;
  const [route] = form.routes.splice(index, 1);
  form.routes.splice(target, 0, route!);
  form.routes.forEach((item, priority) => (item.priority = priority));
}

function edit(expert: Expert): void {
  editingId.value = expert.id;
  adding.value = true;
  Object.assign(form, {
    label: expert.label, familyId: expert.familyId, description: expert.description, tags: expert.tags.join(', '),
    systemPrompt: expert.systemPrompt ?? '', systemPromptEnabled: expert.systemPromptEnabled,
    defaultParticipation: expert.defaultParticipation, premium: expert.premium, enabled: expert.enabled,
    routes: expert.routes.map(({ id: _id, ...route }) => ({ ...route })),
  });
}

function closeExpertEditor(): void {
  adding.value = false;
  editingId.value = null;
  form.label = '';
  form.routes = [];
}

async function saveExpert(): Promise<void> {
  const input = {
    label: form.label, familyId: form.familyId, description: form.description,
    tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    systemPrompt: form.systemPrompt || null, systemPromptEnabled: form.systemPromptEnabled,
    defaultParticipation: form.defaultParticipation, premium: form.premium, enabled: form.enabled,
    routes: form.routes.map((route, priority) => ({ ...route, priority })),
  };
  await reload(() => editingId.value ? api.updateExpert(editingId.value, input as Partial<Expert>) : api.createExpert(input as Partial<Expert>));
  closeExpertEditor();
}

function toggleSetExpert(id: string): void {
  const next = new Set(setExperts.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  setExperts.value = next;
}

function editSet(set: ExpertSet): void {
  setEditor.value = true;
  editingSetId.value = set.id;
  Object.assign(setForm, { key: set.key, label: set.label, description: set.description });
  setExperts.value = new Set(set.expertIds);
}

function closeSetEditor(): void {
  setEditor.value = false;
  editingSetId.value = null;
  Object.assign(setForm, { key: '', label: '', description: '' });
  setExperts.value = new Set();
}

async function saveSet(): Promise<void> {
  const input = { ...setForm, expertIds: [...setExperts.value] };
  await reload(() => editingSetId.value ? api.updateExpertSet(editingSetId.value, input) : api.createExpertSet(input));
  closeSetEditor();
}
</script>

<template>
  <div class="spread">
    <h3>专家</h3>
    <div class="row">
      <button class="small ghost" @click="setEditor ? closeSetEditor() : setEditor = true">{{ setEditor ? '关闭集合编辑器' : '+ 专家集合' }}</button>
      <button class="small" @click="adding ? closeExpertEditor() : adding = true">{{ adding ? '关闭专家编辑器' : '+ 新增专家' }}</button>
    </div>
  </div>
  <p class="muted small">专家是一个「席位」，不等于厂商。路由链按优先级跨渠道回退；角色提示词是显式可选项。</p>
  <div class="row" style="margin-bottom: 8px">
    <input v-model="query" placeholder="搜索专家 / 标签…" style="max-width: 240px" />
    <select v-model="familyFilter" style="max-width: 180px">
      <option value="">全部家族</option>
      <option v-for="f in families" :key="f.id" :value="f.id">{{ f.label }}</option>
    </select>
    <span class="small muted">{{ experts.length }} 个</span>
  </div>
  <div v-if="pageError" class="err-text small" style="margin-bottom: 6px">{{ pageError }}</div>

  <template v-if="setEditor"><div class="drawer-mask" @click="closeSetEditor()"></div><div class="drawer">
    <div class="spread"><h3>{{ editingSetId ? '编辑集合' : '新建集合' }}</h3><button class="ghost" @click="closeSetEditor()">关闭</button></div>
    <div class="row">
      <div style="flex: 1"><label>标识 key</label><input v-model="setForm.key" placeholder="literary" /></div>
      <div style="flex: 2"><label>名称</label><input v-model="setForm.label" /></div>
    </div>
    <label>说明</label><input v-model="setForm.description" />
    <label>成员</label>
    <div class="row"><span v-for="expert in allExperts" :key="expert.id" class="chip" :class="{ on: setExperts.has(expert.id) }" @click="toggleSetExpert(expert.id)">{{ expert.label }}</span></div>
    <button class="primary small" style="margin-top: 8px" :disabled="!setForm.key || !setForm.label" @click="saveSet">{{ editingSetId ? '保存集合' : '创建集合' }}</button>
  </div></template>

  <div class="row" style="margin-bottom: 8px">
    <span v-for="set in sets" :key="set.id" class="chip" @click="editSet(set)">{{ set.label }} · {{ set.expertIds.length }}</span>
    <button v-for="set in sets.filter((item) => !item.builtin)" :key="`delete-${set.id}`" class="small ghost" @click="reload(() => api.deleteExpertSet(set.id))">删除 {{ set.key }}</button>
  </div>

  <template v-if="adding"><div class="drawer-mask" @click="closeExpertEditor()"></div><div class="drawer">
    <div class="spread"><h3>{{ editingId ? '编辑专家' : '新增专家' }}</h3><button class="ghost" @click="closeExpertEditor()">关闭</button></div>
    <div class="row">
      <div style="flex: 2"><label>名称</label><input v-model="form.label" /></div>
      <div style="flex: 1"><label>家族</label><select v-model="form.familyId"><option v-for="family in families" :key="family.id" :value="family.id">{{ family.label }}</option></select></div>
    </div>
    <label>说明</label><input v-model="form.description" />
    <label>标签（逗号分隔）</label><input v-model="form.tags" placeholder="domestic, reasoning" />
    <div class="row" style="margin: 7px 0">
      <span class="chip" :class="{ on: form.defaultParticipation }" @click="form.defaultParticipation = !form.defaultParticipation">默认参与</span>
      <span class="chip" :class="{ on: form.premium }" @click="form.premium = !form.premium">贵价专家</span>
      <span class="chip" :class="{ on: form.systemPromptEnabled }" @click="form.systemPromptEnabled = !form.systemPromptEnabled">角色提示词{{ form.systemPromptEnabled ? '·已启用' : '·未启用' }}</span>
    </div>
    <textarea v-model="form.systemPrompt" rows="2" placeholder="可选的角色提示词；保持未启用即比较模型本身" />

    <div class="spread" style="margin-top: 10px"><strong class="small">路由链</strong><button class="small ghost" @click="addRoute">+ 路由</button></div>
    <div v-for="(route, index) in form.routes" :key="index" class="route-row">
      <span class="badge">{{ index + 1 }}</span>
      <select v-model="route.channelId"><option v-for="channel in channels" :key="channel.id" :value="channel.id">{{ channel.label }}</option></select>
      <select v-model="route.modelId"><option v-for="model in models" :key="model.id" :value="model.id">{{ model.label }}</option></select>
      <select v-model="route.costTier"><option>free</option><option>low</option><option>standard</option><option>premium</option></select>
      <span class="chip" :class="{ on: route.allowAutoFallback }" @click="route.allowAutoFallback = !route.allowAutoFallback">自动回退</span>
      <button class="small ghost" @click="moveRoute(index, -1)">↑</button>
      <button class="small ghost" @click="moveRoute(index, 1)">↓</button>
      <button class="small ghost" @click="form.routes.splice(index, 1)">×</button>
    </div>
    <button class="primary small" style="margin-top: 10px" :disabled="!form.label || !form.familyId" @click="saveExpert">{{ editingId ? '保存专家' : '创建专家' }}</button>
  </div></template>

  <table class="table">
    <thead><tr><th>专家</th><th>家族</th><th>路由</th><th>标签</th><th>启用</th><th></th></tr></thead>
    <tbody><tr v-for="expert in experts" :key="expert.id">
      <td>{{ expert.label }}<span v-if="expert.premium" class="badge warn" style="margin-left: 4px">贵价</span><span v-if="expert.systemPromptEnabled" class="badge info" style="margin-left: 4px">角色提示词</span></td>
      <td class="small">{{ config.familyLabel(expert.familyId) }}</td>
      <td class="small">{{ expert.routes.map((route) => config.channelLabel(route.channelId)).join(' → ') || '仅手动兜底' }}</td>
      <td class="small">{{ expert.tags.join(', ') }}</td>
      <td><button class="small ghost" @click="toggle(expert)">{{ expert.enabled ? '停用' : '启用' }}</button></td>
      <td class="row">
        <button class="small ghost" @click="edit(expert)">编辑</button>
        <button class="small" :disabled="testing.has(expert.id)" @click="test(expert)">{{ testing.has(expert.id) ? '测试中…' : '测试' }}</button>
        <span v-if="testing.has(expert.id)" class="small muted">正在真实调用一次模型…</span>
        <span v-else-if="testResult[expert.id]" class="small muted">{{ testResult[expert.id] }}</span>
      </td>
    </tr></tbody>
  </table>
</template>
