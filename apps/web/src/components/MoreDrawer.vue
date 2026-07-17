<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ConsultationDetail } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import { useConfigStore } from '../stores/config.ts';
import ArtifactCard from './ArtifactCard.vue';

const props = defineProps<{ detail: ConsultationDetail }>();
const emit = defineEmits<{ close: [] }>();
const store = useConsultationsStore();
const config = useConfigStore();
const id = computed(() => props.detail.consultation.id);
const running = ref<Set<string>>(new Set());

/** One analysis model drives every summary artifact; empty = follow the coordinator. */
const analysisModelId = ref<string>(String(config.bundle?.settings.analysis?.crossAnalysisModelId ?? ''));
const savingModel = ref(false);
async function saveAnalysisModel(): Promise<void> {
  savingModel.value = true;
  try {
    const value = analysisModelId.value || null;
    await api.updateSettings('analysis', {
      crossAnalysisModelId: value,
      branchDigestModelId: value,
      checkpointModelId: value,
      handoffModelId: value,
    });
    await config.load();
  } finally {
    savingModel.value = false;
  }
}

const actions = [
  { key: 'digest', label: '各线程摘要', hint: '每个模型：初始判断 → 修正 → 仍坚持 / 已撤回，引用具体消息', run: () => api.generateArtifacts(id.value, ['branch_digest']) },
  { key: 'compare', label: '对比分析', hint: '共识 / 分歧 / 独有观点 / 重复 / 信息增量，区分提示词差异与模型差异', run: () => api.comparison(id.value) },
  { key: 'checkpoint', label: '阶段收束', hint: '证据台账 + 过度解读审查 + 未决问题 + 各模型立场 + 综合判断，锁定各线程位置', run: () => api.createCheckpoint(id.value) },
  { key: 'handoff', label: '移交上下文', hint: '生成可直接交给其他 Agent 的紧凑上下文', run: () => api.handoff(id.value) },
] as const;

/** Each action runs independently — they analyze, they don't conflict. */
async function invoke(action: (typeof actions)[number]): Promise<void> {
  running.value = new Set([...running.value, action.key]);
  try {
    await action.run();
  } catch (err) {
    store.error = err instanceof Error ? err.message : String(err);
  } finally {
    const next = new Set(running.value);
    next.delete(action.key);
    running.value = next;
    store.refresh();
  }
}

const artifacts = computed(() =>
  [...props.detail.artifacts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
);

const typeLabel: Record<string, string> = {
  branch_digest: '各线程摘要',
  cross_expert_analysis: '对比分析',
  checkpoint: '阶段收束',
  handoff_context: '移交上下文',
};

/** Group artifacts by type, newest first within each group. */
const artifactGroups = computed(() => {
  const map = new Map<string, typeof artifacts.value>();
  for (const a of artifacts.value) {
    const group = map.get(a.type) ?? [];
    group.push(a);
    map.set(a.type, group);
  }
  return [...map.entries()].map(([type, items]) => ({ type, label: typeLabel[type] ?? type, items }));
});

const expandedGroup = ref<string | null>(null);
</script>

<template>
  <div class="drawer-mask" @click="emit('close')"></div>
  <div class="drawer">
    <div class="spread">
      <h3>总结与分析</h3>
      <button class="ghost" @click="emit('close')">关闭</button>
    </div>
    <p class="muted small">产物只做归纳，永不替代各模型的原始回答；重要判断带来源引用，可在「原始输出」核对。四类产物互不冲突，可同时生成。</p>

    <div class="row" style="margin-bottom: 12px">
      <span class="small muted">分析用模型</span>
      <select v-model="analysisModelId" style="max-width: 220px">
        <option value="">跟随协调者（当前默认）</option>
        <option v-for="m in config.bundle?.models.filter((x) => x.enabled) ?? []" :key="m.id" :value="m.id">{{ m.label }}</option>
      </select>
      <button class="small" :disabled="savingModel" @click="saveAnalysisModel">{{ savingModel ? '保存中…' : '保存' }}</button>
    </div>

    <div v-for="action in actions" :key="action.key" class="spread" style="margin: 10px 0; align-items: flex-start">
      <div style="flex: 1; margin-right: 10px">
        <div class="small" style="font-weight: 550">{{ action.label }}</div>
        <div class="small muted">{{ action.hint }}</div>
      </div>
      <button class="small" :disabled="running.has(action.key)" @click="invoke(action)">
        <span v-if="running.has(action.key)" class="typing"><i></i><i></i><i></i></span>
        <template v-else>生成</template>
      </button>
    </div>

    <div v-if="detail.checkpoints.length" class="small muted" style="margin: 4px 0 10px">已收束 {{ detail.checkpoints.length }} 次，会话仍开放，继续提问即进入新阶段。</div>

    <template v-if="detail.consultation.sharedMaterial">
      <div class="small muted" style="margin-top: 12px">共享材料（{{ detail.consultation.sharedMaterial.length }} 字）</div>
      <details><summary class="small" style="cursor: pointer">展开查看</summary>
        <div class="mono prompt-preview" style="max-height: 260px">{{ detail.consultation.sharedMaterial }}</div>
      </details>
    </template>

    <template v-if="detail.attachments.length">
      <div class="small muted" style="margin-top: 12px">附件</div>
      <div v-for="a in detail.attachments" :key="a.id" class="small" style="padding: 2px 0">
        {{ a.kind === 'image' ? '▧' : '▤' }} {{ a.name }}
      </div>
    </template>

    <div class="small muted" style="margin-top: 14px">产物（{{ artifacts.length }} 份，按类型分组）</div>
    <div v-if="artifacts.length === 0" class="muted small" style="margin-top: 4px">尚无分析产物。</div>
    <div v-for="group in artifactGroups" :key="group.type" style="margin-top: 8px">
      <div
        class="spread small"
        style="cursor: pointer; padding: 4px 0"
        @click="expandedGroup = expandedGroup === group.type ? null : group.type"
      >
        <span style="font-weight: 550">{{ group.label }} · {{ group.items.length }} 份</span>
        <span class="muted">{{ expandedGroup === group.type ? '收起' : '展开' }}</span>
      </div>
      <template v-if="expandedGroup === group.type || group.items.length === 1">
        <ArtifactCard
          v-for="(a, i) in (expandedGroup === group.type ? group.items : group.items.slice(0, 1))"
          :key="a.id"
          :artifact="a"
        />
        <div
          v-if="expandedGroup !== group.type && group.items.length > 1"
          class="small muted"
          style="padding: 2px 0 4px; cursor: pointer"
          @click="expandedGroup = group.type"
        >还有 {{ group.items.length - 1 }} 份更早的结果，点击展开</div>
      </template>
    </div>
  </div>
</template>
