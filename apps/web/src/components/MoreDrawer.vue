<script setup lang="ts">
import { computed } from 'vue';
import type { Artifact, ConsultationDetail } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import { artifactLabel } from '../ui/labels.ts';
import MarkdownContent from './MarkdownContent.vue';

const props = defineProps<{ detail: ConsultationDetail }>();
const emit = defineEmits<{ close: [] }>();
const store = useConsultationsStore();
const id = computed(() => props.detail.consultation.id);

function preview(a: Artifact): string {
  const s = a.structuredResult;
  return (s && typeof s === 'object' ? '```json\n' + JSON.stringify(s, null, 2).slice(0, 1500) + '\n```' : a.rawResult.slice(0, 1500));
}
</script>

<template>
  <div class="drawer-mask" @click="emit('close')"></div>
  <div class="drawer">
    <div class="spread">
      <h3>分析与阶段工具</h3>
      <button class="ghost" @click="emit('close')">关闭</button>
    </div>
    <p class="muted small">分析产物永远不替代各模型的原始回答，只做归纳与追溯。</p>

    <div class="row" style="margin: 10px 0">
      <button class="small" :disabled="store.busy" @click="store.run(() => api.generateArtifacts(id, ['branch_digest']))">生成各线程摘要</button>
      <button class="small" :disabled="store.busy" @click="store.run(() => api.comparison(id))">生成对比分析</button>
      <button class="small" :disabled="store.busy" @click="store.run(() => api.createCheckpoint(id))">阶段收束</button>
      <button class="small" :disabled="store.busy" @click="store.run(() => api.handoff(id))">生成移交上下文</button>
    </div>
    <div v-if="detail.checkpoints.length" class="small muted">已收束 {{ detail.checkpoints.length }} 次，会话仍开放。</div>

    <template v-if="detail.consultation.sharedMaterial">
      <div class="head-line small muted" style="margin-top: 14px">共享材料（{{ detail.consultation.sharedMaterial.length }} 字）</div>
      <details><summary class="small" style="cursor: pointer">展开查看</summary>
        <div class="mono prompt-preview" style="max-height: 260px">{{ detail.consultation.sharedMaterial }}</div>
      </details>
    </template>

    <template v-if="detail.attachments.length">
      <div class="head-line small muted" style="margin-top: 14px">附件</div>
      <div v-for="a in detail.attachments" :key="a.id" class="small" style="padding: 2px 0">
        {{ a.kind === 'image' ? '▧' : '▤' }} {{ a.name }}
      </div>
    </template>

    <div class="head-line small muted" style="margin-top: 14px">分析产物</div>
    <div v-for="a in detail.artifacts.slice(0, 15)" :key="a.id" class="card">
      <details>
        <summary class="head"><span class="badge info">{{ artifactLabel(a.type) }}</span><span class="small muted">{{ a.title }}</span></summary>
        <div class="body"><MarkdownContent :text="preview(a)" /></div>
      </details>
    </div>
    <div v-if="detail.artifacts.length === 0" class="muted small">尚无分析产物。</div>
  </div>
</template>
