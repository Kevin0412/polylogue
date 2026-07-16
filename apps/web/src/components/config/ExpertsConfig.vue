<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';
import type { Expert, ExpertSet, Route } from '../../api/types.ts';

type RouteDraft = Omit<Route, 'id'>;

const config = useConfigStore();
const experts = computed(() => config.bundle?.experts ?? []);
const families = computed(() => config.bundle?.families ?? []);
const channels = computed(() => config.bundle?.channels ?? []);
const models = computed(() => config.bundle?.models ?? []);
const sets = computed(() => config.bundle?.expertSets ?? []);
const adding = ref(false);
const editingId = ref<string | null>(null);
const testResult = ref<Record<string, string>>({});
const form = reactive({
  label: '', familyId: '', description: '', tags: '', systemPrompt: '', systemPromptEnabled: false,
  defaultParticipation: true, premium: false, enabled: true, routes: [] as RouteDraft[],
});

const setEditor = ref(false);
const editingSetId = ref<string | null>(null);
const setExperts = ref<Set<string>>(new Set());
const setForm = reactive({ key: '', label: '', description: '' });

async function reload(fn: () => Promise<unknown>): Promise<void> {
  await fn();
  await config.load();
}
const toggle = (expert: Expert) => reload(() => api.updateExpert(expert.id, { enabled: !expert.enabled }));

async function test(expert: Expert): Promise<void> {
  const result = await api.testExpert(expert.id);
  testResult.value = { ...testResult.value, [expert.id]: result.ok ? `ok: ${result.text?.slice(0, 60)}` : `error: ${result.error}` };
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
    <h3>Experts</h3>
    <div class="row">
      <button class="small ghost" @click="setEditor ? closeSetEditor() : setEditor = true">{{ setEditor ? 'Close set editor' : '+ Expert set' }}</button>
      <button class="small" @click="adding ? closeExpertEditor() : adding = true">{{ adding ? 'Close expert editor' : '+ Add expert' }}</button>
    </div>
  </div>
  <p class="muted small">An expert is a seat, not a vendor. Its ordered routes can cross channels; optional role prompts are visibly opt-in.</p>

  <div v-if="setEditor" class="card"><div class="body" style="border-top: none">
    <div class="row">
      <div style="flex: 1"><label>Key</label><input v-model="setForm.key" placeholder="literary" /></div>
      <div style="flex: 2"><label>Label</label><input v-model="setForm.label" /></div>
    </div>
    <label>Description</label><input v-model="setForm.description" />
    <label>Members</label>
    <div class="row"><span v-for="expert in experts" :key="expert.id" class="chip" :class="{ on: setExperts.has(expert.id) }" @click="toggleSetExpert(expert.id)">{{ expert.label }}</span></div>
    <button class="primary small" style="margin-top: 8px" :disabled="!setForm.key || !setForm.label" @click="saveSet">{{ editingSetId ? 'Save set' : 'Create set' }}</button>
  </div></div>

  <div class="row" style="margin-bottom: 8px">
    <span v-for="set in sets" :key="set.id" class="chip" @click="editSet(set)">{{ set.label }} · {{ set.expertIds.length }}</span>
    <button v-for="set in sets.filter((item) => !item.builtin)" :key="`delete-${set.id}`" class="small ghost" @click="reload(() => api.deleteExpertSet(set.id))">delete {{ set.key }}</button>
  </div>

  <div v-if="adding" class="card"><div class="body" style="border-top: none">
    <div class="row">
      <div style="flex: 2"><label>Label</label><input v-model="form.label" /></div>
      <div style="flex: 1"><label>Family</label><select v-model="form.familyId"><option v-for="family in families" :key="family.id" :value="family.id">{{ family.label }}</option></select></div>
    </div>
    <label>Description</label><input v-model="form.description" />
    <label>Tags (comma separated)</label><input v-model="form.tags" placeholder="overseas, reasoning" />
    <div class="row" style="margin: 7px 0">
      <span class="chip" :class="{ on: form.defaultParticipation }" @click="form.defaultParticipation = !form.defaultParticipation">default participant</span>
      <span class="chip" :class="{ on: form.premium }" @click="form.premium = !form.premium">premium expert</span>
      <span class="chip" :class="{ on: form.systemPromptEnabled }" @click="form.systemPromptEnabled = !form.systemPromptEnabled">role prompt {{ form.systemPromptEnabled ? 'enabled' : 'disabled' }}</span>
    </div>
    <textarea v-model="form.systemPrompt" rows="2" placeholder="Optional role prompt; leave disabled to compare the raw model" />

    <div class="spread" style="margin-top: 10px"><strong class="small">Route chain</strong><button class="small ghost" @click="addRoute">+ Route</button></div>
    <div v-for="(route, index) in form.routes" :key="index" class="route-row">
      <span class="badge">{{ index + 1 }}</span>
      <select v-model="route.channelId"><option v-for="channel in channels" :key="channel.id" :value="channel.id">{{ channel.label }}</option></select>
      <select v-model="route.modelId"><option v-for="model in models" :key="model.id" :value="model.id">{{ model.label }}</option></select>
      <select v-model="route.costTier"><option>free</option><option>low</option><option>standard</option><option>premium</option></select>
      <span class="chip" :class="{ on: route.allowAutoFallback }" @click="route.allowAutoFallback = !route.allowAutoFallback">fallback</span>
      <button class="small ghost" @click="moveRoute(index, -1)">↑</button>
      <button class="small ghost" @click="moveRoute(index, 1)">↓</button>
      <button class="small ghost" @click="form.routes.splice(index, 1)">×</button>
    </div>
    <button class="primary small" style="margin-top: 10px" :disabled="!form.label || !form.familyId" @click="saveExpert">{{ editingId ? 'Save expert' : 'Create expert' }}</button>
  </div></div>

  <table class="table">
    <thead><tr><th>Expert</th><th>Family</th><th>Routes</th><th>Tags</th><th>Enabled</th><th></th></tr></thead>
    <tbody><tr v-for="expert in experts" :key="expert.id">
      <td>{{ expert.label }}<span v-if="expert.premium" class="badge warn" style="margin-left: 4px">premium</span><span v-if="expert.systemPromptEnabled" class="badge info" style="margin-left: 4px">role prompt</span></td>
      <td class="small">{{ config.familyLabel(expert.familyId) }}</td>
      <td class="small">{{ expert.routes.map((route) => config.channelLabel(route.channelId)).join(' → ') || 'manual fallback only' }}</td>
      <td class="small">{{ expert.tags.join(', ') }}</td>
      <td><button class="small ghost" @click="toggle(expert)">{{ expert.enabled ? 'on' : 'off' }}</button></td>
      <td class="row"><button class="small ghost" @click="edit(expert)">Edit</button><button class="small" @click="test(expert)">Test</button><span v-if="testResult[expert.id]" class="small muted">{{ testResult[expert.id] }}</span></td>
    </tr></tbody>
  </table>
</template>
