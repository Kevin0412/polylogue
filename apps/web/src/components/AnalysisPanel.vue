<script setup lang="ts">
import { computed } from 'vue';
import type { Artifact, ConsultationDetail } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';

const props = defineProps<{ detail: ConsultationDetail }>();
const store = useConsultationsStore();
const id = computed(() => props.detail.consultation.id);

function preview(a: Artifact): string {
  const s = a.structuredResult;
  return (s && typeof s === 'object' ? JSON.stringify(s) : a.rawResult).slice(0, 400);
}
</script>

<template>
  <div class="pad">
    <strong>Analysis</strong>
    <div class="row" style="margin: 8px 0">
      <button class="small" :disabled="store.busy" @click="store.run(() => api.generateArtifacts(id, ['branch_digest']))">Digests</button>
      <button class="small" :disabled="store.busy" @click="store.run(() => api.comparison(id))">Compare</button>
      <button class="small" :disabled="store.busy" @click="store.run(() => api.createCheckpoint(id))">Checkpoint</button>
      <button class="small" :disabled="store.busy" @click="store.run(() => api.handoff(id))">Handoff</button>
    </div>

    <div v-if="detail.checkpoints.length" class="small muted" style="margin-top: 6px">Checkpoints: {{ detail.checkpoints.length }} (consultation stays open)</div>

    <div v-for="a in detail.artifacts.slice(0, 12)" :key="a.id" class="card">
      <div class="head"><span class="badge info">{{ a.type }}</span><span class="small">{{ a.title }}</span></div>
      <div class="body mono" style="max-height: 140px; overflow: auto">{{ preview(a) }}</div>
    </div>
    <div v-if="detail.artifacts.length === 0" class="muted small">No analysis yet. Raw responses stay authoritative — analysis never replaces them.</div>
  </div>
</template>
