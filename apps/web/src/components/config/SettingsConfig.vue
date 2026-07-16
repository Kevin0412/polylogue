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
  ['branchDigestModelId', '分支摘要'],
  ['crossAnalysisModelId', '跨专家分析'],
  ['checkpointModelId', '阶段收束'],
  ['handoffModelId', '移交上下文'],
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
    importStatus.value = '已导入。明文密钥不会被接受或保存。';
  } catch (err) {
    importStatus.value = err instanceof Error ? err.message : String(err);
  }
  (event.target as HTMLInputElement).value = '';
}
</script>

<template>
  <h3>通用设置</h3>
  <div class="row">
    <div style="flex: 1"><label>数据目录</label><input v-model="general.dataDir" /></div>
    <div><label>最大并发</label><input type="number" v-model.number="general.maxConcurrency" /></div>
    <div><label>默认超时（毫秒）</label><input type="number" v-model.number="general.defaultTimeoutMs" /></div>
    <div><label>货币</label><input v-model="general.costCurrency" /></div>
  </div>
  <div class="row" style="margin-top: 6px">
    <label class="chip" :class="{ on: general.manualFallbackEnabled }" @click="general.manualFallbackEnabled = !general.manualFallbackEnabled">全部专家启用手动兜底</label>
    <label class="chip" :class="{ on: general.allowAutoPremium }" @click="general.allowAutoPremium = !general.allowAutoPremium">允许自动调用贵价路由</label>
    <label class="chip" :class="{ on: general.autoSave }" @click="general.autoSave = !general.autoSave">自动保存</label>
  </div>
  <div class="row">
    <div><label>闲置收束（毫秒）</label><input type="number" min="0" v-model.number="general.idleCheckpointMs" /></div>
    <div><label>默认专家集合</label><select v-model="general.defaultExpertSetId"><option :value="null">—</option><option v-for="set in expertSets" :key="set.id" :value="set.id">{{ set.label }}</option></select></div>
  </div>
  <h4>专家上下文窗口</h4>
  <div class="row">
    <div><label>最近分支消息数</label><input type="number" min="2" v-model.number="general.contextRecentMessages" /></div>
    <div><label>历史 token 预算</label><input type="number" min="256" v-model.number="general.contextHistoryTokenBudget" /></div>
    <span class="chip" :class="{ on: general.contextIncludeBranchDigest }" @click="general.contextIncludeBranchDigest = !general.contextIncludeBranchDigest">附带最新分支摘要</span>
  </div>
  <button class="primary" style="margin-top: 8px" @click="saveGeneral">保存通用设置</button>

  <h3 style="margin-top: 20px">分析</h3>
  <div class="row">
    <div v-for="[key, label] in analysisModelSelectors" :key="key" style="flex: 1">
      <label>{{ label }}模型</label><select v-model="analysis[key]"><option :value="null">（跟随协调者/默认）</option><option v-for="model in models" :key="model.id" :value="model.id">{{ model.label }}</option></select>
    </div>
  </div>
  <div class="row" style="margin-top: 6px">
    <span class="chip" :class="{ on: analysis.reuseCoordinator }" @click="analysis.reuseCoordinator = !analysis.reuseCoordinator">复用协调者</span>
    <span class="chip" :class="{ on: analysis.allowFullRawAccess }" @click="analysis.allowFullRawAccess = !analysis.allowFullRawAccess">允许读取完整原始回答</span>
    <span class="chip" :class="{ on: analysis.idleCheckpointEnabled }" @click="analysis.idleCheckpointEnabled = !analysis.idleCheckpointEnabled">闲置候选收束</span>
  </div>
  <label>单个产物的上下文预算</label><input type="number" min="0" v-model.number="analysis.perArtifactContextBudget" style="max-width: 220px" />
  <label>默认生成的产物类型（逗号分隔）</label><input v-model="defaultArtifactsText" placeholder="round_comparison, final_synthesis" />
  <div><button class="primary" style="margin-top: 8px" @click="saveAnalysis">保存分析设置</button></div>

  <h3 style="margin-top: 20px">导入 / 导出</h3>
  <p class="muted small">导出的配置只含密钥引用名——绝无明文密钥。</p>
  <div class="row"><button @click="exportConfig">导出配置 JSON</button><label class="button-like">导入配置 JSON<input type="file" accept="application/json,.json" hidden @change="importConfig" /></label></div>
  <div v-if="importStatus" class="small muted" style="margin-top: 5px">{{ importStatus }}</div>
</template>
