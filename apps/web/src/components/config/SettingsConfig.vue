<script setup lang="ts">
import { reactive, onMounted, watch, computed, ref } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';

const config = useConfigStore();
const general = reactive<Record<string, any>>({});
const analysis = reactive<Record<string, any>>({});
const models = computed(() => config.bundle?.models ?? []);
const expertSets = computed(() => config.bundle?.expertSets ?? []);
const importStatus = ref('');
const defaultArtifactsText = ref('');
const analysisModelSelectors = [
  ['branchDigestModelId', 'Branch digest'],
  ['crossAnalysisModelId', 'Cross analysis'],
  ['checkpointModelId', 'Checkpoint'],
  ['handoffModelId', 'Handoff'],
] as const;

function loadForms(): void {
  Object.assign(general, config.bundle?.settings.general ?? {});
  Object.assign(analysis, config.bundle?.settings.analysis ?? {});
  defaultArtifactsText.value = Array.isArray(analysis.defaultArtifacts) ? analysis.defaultArtifacts.join(', ') : '';
}
onMounted(loadForms);
watch(() => config.bundle?.settings, loadForms);

async function saveGeneral(): Promise<void> {
  await api.updateSettings('general', general);
  await config.load();
}
async function saveAnalysis(): Promise<void> {
  analysis.defaultArtifacts = defaultArtifactsText.value.split(',').map((item) => item.trim()).filter(Boolean);
  await api.updateSettings('analysis', analysis);
  await config.load();
}
async function exportConfig(): Promise<void> {
  const bundle = await api.get<unknown>('/config/export');
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'polylogue-config.json';
  a.click();
  URL.revokeObjectURL(url);
}
async function importConfig(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    await api.importConfig(JSON.parse(await file.text()));
    await config.load();
    importStatus.value = 'Imported. Secret values were not accepted or stored.';
  } catch (err) {
    importStatus.value = err instanceof Error ? err.message : String(err);
  }
  (event.target as HTMLInputElement).value = '';
}
</script>

<template>
  <h3>General settings</h3>
  <div class="row">
    <div style="flex: 1"><label>Data directory</label><input v-model="general.dataDir" /></div>
    <div><label>Max concurrency</label><input type="number" v-model.number="general.maxConcurrency" /></div>
    <div><label>Default timeout (ms)</label><input type="number" v-model.number="general.defaultTimeoutMs" /></div>
    <div><label>Currency</label><input v-model="general.costCurrency" /></div>
  </div>
  <div class="row" style="margin-top: 6px">
    <label class="chip" :class="{ on: general.manualFallbackEnabled }" @click="general.manualFallbackEnabled = !general.manualFallbackEnabled">Manual fallback for all experts</label>
    <label class="chip" :class="{ on: general.allowAutoPremium }" @click="general.allowAutoPremium = !general.allowAutoPremium">Allow premium automatically</label>
    <label class="chip" :class="{ on: general.autoSave }" @click="general.autoSave = !general.autoSave">Auto save</label>
  </div>
  <div class="row">
    <div><label>Idle checkpoint (ms)</label><input type="number" min="0" v-model.number="general.idleCheckpointMs" /></div>
    <div><label>Default expert set</label><select v-model="general.defaultExpertSetId"><option :value="null">—</option><option v-for="set in expertSets" :key="set.id" :value="set.id">{{ set.label }}</option></select></div>
  </div>
  <h4>Expert context window</h4>
  <div class="row">
    <div><label>Recent branch messages</label><input type="number" min="2" v-model.number="general.contextRecentMessages" /></div>
    <div><label>History token budget</label><input type="number" min="256" v-model.number="general.contextHistoryTokenBudget" /></div>
    <span class="chip" :class="{ on: general.contextIncludeBranchDigest }" @click="general.contextIncludeBranchDigest = !general.contextIncludeBranchDigest">Include latest branch digest</span>
  </div>
  <button class="primary" style="margin-top: 8px" @click="saveGeneral">Save general</button>

  <h3 style="margin-top: 20px">Analysis</h3>
  <div class="row">
    <div v-for="[key, label] in analysisModelSelectors" :key="key" style="flex: 1">
      <label>{{ label }} model</label><select v-model="analysis[key]"><option :value="null">(coordinator/default)</option><option v-for="model in models" :key="model.id" :value="model.id">{{ model.label }}</option></select>
    </div>
  </div>
  <div class="row" style="margin-top: 6px">
    <span class="chip" :class="{ on: analysis.reuseCoordinator }" @click="analysis.reuseCoordinator = !analysis.reuseCoordinator">Reuse coordinator</span>
    <span class="chip" :class="{ on: analysis.allowFullRawAccess }" @click="analysis.allowFullRawAccess = !analysis.allowFullRawAccess">Allow full raw responses</span>
    <span class="chip" :class="{ on: analysis.idleCheckpointEnabled }" @click="analysis.idleCheckpointEnabled = !analysis.idleCheckpointEnabled">Idle checkpoint candidates</span>
  </div>
  <label>Context budget per artifact</label><input type="number" min="0" v-model.number="analysis.perArtifactContextBudget" style="max-width: 220px" />
  <label>Default artifact types (comma separated)</label><input v-model="defaultArtifactsText" placeholder="round_comparison, final_synthesis" />
  <div><button class="primary" style="margin-top: 8px" @click="saveAnalysis">Save analysis</button></div>

  <h3 style="margin-top: 20px">Import / export</h3>
  <p class="muted small">Exported config contains secret references only — never plaintext keys.</p>
  <div class="row"><button @click="exportConfig">Export config JSON</button><label class="button-like">Import config JSON<input type="file" accept="application/json,.json" hidden @change="importConfig" /></label></div>
  <div v-if="importStatus" class="small muted" style="margin-top: 5px">{{ importStatus }}</div>
</template>
