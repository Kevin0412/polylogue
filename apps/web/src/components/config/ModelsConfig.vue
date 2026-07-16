<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';
import type { Family, Model } from '../../api/types.ts';

const config = useConfigStore();
const models = computed(() => config.bundle?.models ?? []);
const families = computed(() => config.bundle?.families ?? []);
const adding = ref(false);
const editingId = ref<string | null>(null);
const addingFamily = ref(false);
const familyForm = reactive({ key: '', label: '', origin: 'other' as Family['origin'] });
const capabilityKeys = ['text', 'images', 'streaming', 'usage', 'reasoning', 'system_role', 'tool_calling'] as const;
const form = reactive({
  label: '', familyId: '', providerModelId: '', contextLimit: 128000, outputLimit: 8192, costTier: 'standard',
  inputPricePerMToken: null as number | null, outputPricePerMToken: null as number | null,
  capabilities: { text: true, images: false, streaming: true, usage: true, reasoning: false, system_role: true, tool_calling: false } as Record<string, boolean>,
});

async function reload(fn: () => Promise<unknown>): Promise<void> {
  await fn();
  await config.load();
}
const toggle = (m: Model) => reload(() => api.updateModel(m.id, { enabled: !m.enabled }));
const clone = (m: Model) => reload(() => api.cloneModel(m.id));
const del = (m: Model) => reload(() => api.deleteModel(m.id));
async function create(): Promise<void> {
  const capabilities = capabilityKeys.filter((key) => form.capabilities[key]);
  const input = {
    label: form.label, familyId: form.familyId, providerModelId: form.providerModelId, capabilities,
    contextLimit: form.contextLimit, outputLimit: form.outputLimit, costTier: form.costTier,
    inputPricePerMToken: form.inputPricePerMToken, outputPricePerMToken: form.outputPricePerMToken,
  };
  await reload(() => editingId.value ? api.updateModel(editingId.value, input as Partial<Model>) : api.createModel(input as Partial<Model>));
  adding.value = false;
  editingId.value = null;
  form.label = '';
}
function edit(model: Model): void {
  editingId.value = model.id;
  adding.value = true;
  Object.assign(form, {
    label: model.label, familyId: model.familyId, providerModelId: model.providerModelId,
    contextLimit: model.contextLimit, outputLimit: model.outputLimit, costTier: model.costTier,
    inputPricePerMToken: model.inputPricePerMToken, outputPricePerMToken: model.outputPricePerMToken,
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
  <div class="spread"><h3>Models</h3><div class="row"><button class="small ghost" @click="addingFamily = !addingFamily">+ Family</button><button class="small" @click="adding = !adding">+ Add model</button></div></div>
  <p class="muted small">Add any model — nothing is hard-coded. Clone to make a variant for another channel/provider id.</p>

  <div v-if="addingFamily" class="card"><div class="body row" style="border-top: none">
    <input v-model="familyForm.key" placeholder="family-key" style="flex: 1" />
    <input v-model="familyForm.label" placeholder="Family label" style="flex: 1" />
    <select v-model="familyForm.origin" style="max-width: 150px"><option>overseas</option><option>domestic</option><option>other</option></select>
    <button class="primary small" :disabled="!familyForm.key || !familyForm.label" @click="createFamily">Create family</button>
  </div></div>

  <div v-if="adding" class="card"><div class="body" style="border-top: none">
    <div class="row">
      <div style="flex: 2"><label>Label</label><input v-model="form.label" /></div>
      <div style="flex: 1"><label>Family</label><select v-model="form.familyId"><option v-for="f in families" :key="f.id" :value="f.id">{{ f.label }}</option></select></div>
    </div>
    <label>Provider model id</label><input v-model="form.providerModelId" placeholder="deepseek-v4-pro" />
    <div class="row">
      <div><label>Context</label><input type="number" v-model.number="form.contextLimit" /></div>
      <div><label>Output</label><input type="number" v-model.number="form.outputLimit" /></div>
      <div><label>Cost tier</label><select v-model="form.costTier"><option>free</option><option>low</option><option>standard</option><option>premium</option></select></div>
    </div>
    <div class="row" style="margin-top: 6px">
      <span v-for="key in capabilityKeys" :key="key" class="chip" :class="{ on: form.capabilities[key] }" @click="form.capabilities[key] = !form.capabilities[key]">{{ key }}</span>
    </div>
    <div class="row">
      <div><label>Input $ / M tokens</label><input type="number" min="0" step="0.01" v-model.number="form.inputPricePerMToken" /></div>
      <div><label>Output $ / M tokens</label><input type="number" min="0" step="0.01" v-model.number="form.outputPricePerMToken" /></div>
    </div>
    <button class="primary small" style="margin-top: 8px" :disabled="!form.label || !form.familyId" @click="create">{{ editingId ? 'Save model' : 'Create' }}</button>
  </div></div>

  <table class="table">
    <thead><tr><th>Model</th><th>Family</th><th>Provider id</th><th>Caps</th><th>Cost</th><th></th></tr></thead>
    <tbody>
      <tr v-for="m in models" :key="m.id">
        <td>{{ m.label }}</td>
        <td class="small">{{ config.familyLabel(m.familyId) }}</td>
        <td class="mono small">{{ m.providerModelId || '(default)' }}</td>
        <td class="small">{{ m.capabilities.join(', ') }}</td>
        <td class="small">{{ m.costTier }}</td>
        <td class="row">
          <button class="small ghost" @click="toggle(m)">{{ m.enabled ? 'on' : 'off' }}</button>
          <button class="small ghost" @click="edit(m)">edit</button>
          <button class="small ghost" @click="clone(m)">clone</button>
          <button class="small ghost" @click="del(m)">del</button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
