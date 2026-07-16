<script setup lang="ts">
import { computed } from 'vue';
import type { ConsultationDetail } from '../api/types.ts';
import { useConfigStore } from '../stores/config.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';

const props = defineProps<{ detail: ConsultationDetail; modelValue: 'all' | 'failed' | 'manual' }>();
const emit = defineEmits<{ 'update:modelValue': ['all' | 'failed' | 'manual'] }>();
const config = useConfigStore();
const store = useConsultationsStore();

const statusByExpert = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {};
  for (const r of props.detail.rounds) {
    for (const d of r.dispatches) map[d.dispatch.expertId] = d.invocations.at(-1)?.status ?? d.dispatch.status;
  }
  return map;
});

const grouped = computed(() => {
  const groups = new Map<string, Array<{ id: string; label: string; status: string }>>();
  for (const e of props.detail.experts) {
    if (!e.expert) continue;
    const familyId = e.expert.familyId;
    const list = groups.get(familyId) ?? [];
    list.push({ id: e.expert.id, label: e.expert.label, status: statusByExpert.value[e.expert.id] ?? 'idle' });
    groups.set(familyId, list);
  }
  return [...groups.entries()];
});

function badgeClass(s: string): string {
  if (s === 'completed') return 'ok';
  if (s.startsWith('failed') || s === 'interrupted') return 'err';
  if (s === 'waiting_manual' || s === 'manual_pending') return 'warn';
  if (s === 'idle') return '';
  return 'info';
}
const pendingCount = computed(() => props.detail.pendingManual.length);
const available = computed(() => {
  const selected = new Set(props.detail.experts.map((e) => e.membership.expertId));
  return config.enabledExperts.filter((e) => !selected.has(e.id));
});

async function addExpert(expertId: string): Promise<void> {
  await store.run(() => api.addExperts(props.detail.consultation.id, [expertId]));
}
</script>

<template>
  <div class="pad">
    <div class="spread"><strong>Experts</strong><span class="small muted">{{ detail.experts.length }}</span></div>
    <div class="row" style="margin: 6px 0">
      <span class="pill" :class="{ active: modelValue === 'all' }" @click="emit('update:modelValue', 'all')">All</span>
      <span class="pill" :class="{ active: modelValue === 'failed' }" @click="emit('update:modelValue', 'failed')">Failed</span>
      <span class="pill" :class="{ active: modelValue === 'manual' }" @click="emit('update:modelValue', 'manual')">Manual{{ pendingCount ? ` (${pendingCount})` : '' }}</span>
    </div>
    <div v-for="[familyId, experts] in grouped" :key="familyId" style="margin-bottom: 8px">
      <div class="small muted" style="margin: 4px 0">{{ config.familyLabel(familyId) }}</div>
      <div v-for="e in experts" :key="e.id" class="spread" style="padding: 2px 0">
        <span class="small">{{ e.label }}</span>
        <span class="badge" :class="badgeClass(e.status)">{{ e.status }}</span>
      </div>
    </div>
    <details v-if="available.length" style="margin-top: 10px">
      <summary class="small muted">Add experts</summary>
      <div class="row" style="margin-top: 6px">
        <button v-for="e in available" :key="e.id" class="small ghost" :disabled="store.busy" @click="addExpert(e.id)">+ {{ e.label }}</button>
      </div>
    </details>

    <div v-if="detail.attachments.length" style="margin-top: 12px">
      <div class="small muted">Attachments</div>
      <div v-for="a in detail.attachments" :key="a.id" class="small" style="padding: 2px 0">
        {{ a.kind === 'image' ? '▧' : '▤' }} {{ a.name }}
      </div>
    </div>
  </div>
</template>
