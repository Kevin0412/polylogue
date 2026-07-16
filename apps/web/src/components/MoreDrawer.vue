<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ConsultationDetail } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import ArtifactCard from './ArtifactCard.vue';

const props = defineProps<{ detail: ConsultationDetail }>();
const emit = defineEmits<{ close: [] }>();
const store = useConsultationsStore();
const id = computed(() => props.detail.consultation.id);
const running = ref('');

const actions = [
  { key: 'digest', label: '各线程摘要', hint: '每个模型：初始判断 → 修正 → 仍坚持 / 已撤回，引用具体消息', run: () => api.generateArtifacts(id.value, ['branch_digest']) },
  { key: 'compare', label: '对比分析', hint: '共识 / 分歧 / 独有观点 / 重复 / 信息增量，区分提示词差异与模型差异', run: () => api.comparison(id.value) },
  { key: 'checkpoint', label: '阶段收束', hint: '证据台账 + 过度解读审查 + 未决问题 + 各模型立场 + 综合判断，锁定各线程位置', run: () => api.createCheckpoint(id.value) },
  { key: 'handoff', label: '移交上下文', hint: '生成可直接交给其他 Agent 的紧凑上下文', run: () => api.handoff(id.value) },
] as const;

async function invoke(action: (typeof actions)[number]): Promise<void> {
  running.value = action.key;
  try {
    await store.run(action.run);
  } finally {
    running.value = '';
  }
}

const artifacts = computed(() =>
  [...props.detail.artifacts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20),
);
</script>

<template>
  <div class="drawer-mask" @click="emit('close')"></div>
  <div class="drawer">
    <div class="spread">
      <h3>分析与阶段工具</h3>
      <button class="ghost" @click="emit('close')">关闭</button>
    </div>
    <p class="muted small">所有产物只做归纳，永不替代各模型的原始回答；重要判断都带来源引用，可在「原始输出」核对。</p>

    <div v-for="action in actions" :key="action.key" class="spread" style="margin: 10px 0; align-items: flex-start">
      <div style="flex: 1; margin-right: 10px">
        <div class="small" style="font-weight: 550">{{ action.label }}</div>
        <div class="small muted">{{ action.hint }}</div>
      </div>
      <button class="small" :disabled="store.busy" @click="invoke(action)">{{ running === action.key ? '生成中…' : '生成' }}</button>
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

    <div class="small muted" style="margin-top: 14px">产物（新到旧）</div>
    <ArtifactCard v-for="a in artifacts" :key="a.id" :artifact="a" />
    <div v-if="artifacts.length === 0" class="muted small" style="margin-top: 4px">尚无分析产物。</div>
  </div>
</template>
