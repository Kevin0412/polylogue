<script setup lang="ts">
import { computed, reactive, onMounted, watch } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';

const config = useConfigStore();
const models = computed(() => config.bundle?.models ?? []);
const channels = computed(() => config.bundle?.channels ?? []);
const experts = computed(() => config.bundle?.experts ?? []);
const saved = reactive({ ok: false });

// Dynamic settings bag — `any` keeps v-model bindings friction-free for a form
// whose fields mirror the backend CoordinatorSettings.
const form = reactive<Record<string, any>>({});
function loadForm(): void {
  Object.assign(form, config.bundle?.settings.coordinator ?? {});
}
onMounted(loadForm);
watch(() => config.bundle?.settings.coordinator, loadForm);

async function save(): Promise<void> {
  await api.updateSettings('coordinator', form);
  await config.load();
  saved.ok = true;
  setTimeout(() => (saved.ok = false), 1500);
}
const toggles = [
  ['firstRoundCallsAll', 'Call all experts on the first round'],
  ['allowDirectAnswer', 'Allow the coordinator to answer without experts'],
  ['allowSpecializedRewrite', 'Allow specialized (per-expert) prompts'],
  ['requireVerbatimUserText', 'Require verbatim user text'],
  ['showPlanBeforeExecute', 'Show the plan before executing'],
  ['autoExecutePlan', 'Auto-execute the plan'],
  ['familyDiversity', 'Prefer model-family diversity'],
  ['allowPremiumAuto', 'Allow premium models automatically'],
] as const;
</script>

<template>
  <h3>Coordinator (agent mode)</h3>
  <div class="row">
    <div style="flex: 1"><label>Coordinator expert seat (optional)</label><select v-model="form.coordinatorExpertId"><option :value="null">—</option><option v-for="e in experts" :key="e.id" :value="e.id">{{ e.label }}</option></select></div>
    <div style="flex: 1"><label>Coordinator model</label><select v-model="form.coordinatorModelId"><option :value="null">—</option><option v-for="m in models" :key="m.id" :value="m.id">{{ m.label }}</option></select></div>
    <div style="flex: 1"><label>Coordinator channel</label><select v-model="form.coordinatorChannelId"><option :value="null">(auto)</option><option v-for="c in channels" :key="c.id" :value="c.id">{{ c.label }}</option></select></div>
  </div>
  <div class="row">
    <div><label>Min experts</label><input type="number" v-model.number="form.minExperts" /></div>
    <div><label>Max experts</label><input type="number" v-model.number="form.maxExperts" /></div>
    <div><label>Concurrency</label><input type="number" v-model.number="form.concurrencyLimit" /></div>
    <div><label>Per-round budget USD</label><input type="number" min="0" step="0.01" v-model.number="form.perRoundBudgetUsd" /></div>
  </div>
  <div style="margin-top: 8px">
    <label class="chip" v-for="[key, label] in toggles" :key="key" :class="{ on: form[key] }" @click="form[key] = !form[key]" style="margin: 2px 4px 2px 0; display: inline-flex">{{ label }}</label>
  </div>
  <div class="row" style="margin-top: 10px"><button class="primary" @click="save">Save</button><span v-if="saved.ok" class="badge ok">saved</span></div>
</template>
