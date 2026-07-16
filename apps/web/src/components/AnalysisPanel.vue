<script setup lang="ts">
import { computed } from 'vue';
import type { Artifact, ConsultationDetail } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import { artifactLabel } from '../ui/labels.ts';

const props = defineProps<{ detail: ConsultationDetail }>();
const store = useConsultationsStore();
const id = computed(() => props.detail.consultation.id);

function preview(a: Artifact): string {
  const s = a.structuredResult;
  return (s && typeof s === 'object' ? JSON.stringify(s) : a.rawResult).slice(0, 400);
}
</script>

<template>
  <div class="pad" style="border-top: 1px solid var(--border)">
    <strong class="small">分析</strong>
    <div class="row" style="margin: 8px 0">
      <button class="small" :disabled="store.busy" @click="store.run(() => api.generateArtifacts(id, ['branch_digest']))">分支摘要</button>
      <button class="small" :disabled="store.busy" @click="store.run(() => api.comparison(id))">横向比较</button>
      <button class="small" :disabled="store.busy" @click="store.run(() => api.createCheckpoint(id))">阶段收束</button>
      <button class="small" :disabled="store.busy" @click="store.run(() => api.handoff(id))">移交上下文</button>
    </div>

    <div v-if="detail.checkpoints.length" class="small muted" style="margin-top: 6px">已收束 {{ detail.checkpoints.length }} 次（会诊仍开放）</div>

    <div v-for="a in detail.artifacts.slice(0, 12)" :key="a.id" class="card">
      <div class="head"><span class="badge info">{{ artifactLabel(a.type) }}</span><span class="small muted" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ a.title }}</span></div>
      <div class="body mono" style="max-height: 140px; overflow: auto">{{ preview(a) }}</div>
    </div>
    <div v-if="detail.artifacts.length === 0" class="muted small" style="margin-top: 6px">尚无分析产物。原始回答永远是一等公民，分析不会替代它们。</div>
  </div>
</template>
