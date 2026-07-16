<script setup lang="ts">
import { computed } from 'vue';
import type { ConsultationDetail } from '../api/types.ts';
import { useConfigStore } from '../stores/config.ts';
import { statusLabel, statusTone } from '../ui/labels.ts';

const props = defineProps<{ detail: ConsultationDetail; activeId: string }>();
const emit = defineEmits<{ select: [string]; add: [] }>();
const config = useConfigStore();

const isAgent = computed(() => props.detail.consultation.interactionMode === 'agent');

const statusByExpert = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {};
  for (const round of props.detail.rounds) {
    for (const d of round.dispatches) {
      map[d.dispatch.expertId] = d.invocations.at(-1)?.status ?? d.dispatch.status;
    }
  }
  return map;
});

const tabs = computed(() => {
  const experts = props.detail.experts
    .filter((e) => e.expert)
    .map((e) => {
      const status = statusByExpert.value[e.expert!.id] ?? '';
      return {
        id: e.expert!.id,
        label: e.expert!.label,
        status,
        tone: statusTone(status),
        text: status && !['completed', 'idle'].includes(status) ? statusLabel(status) : '',
      };
    });
  return isAgent.value
    ? [{ id: '__coordinator', label: '协调者', status: '', tone: 'info' as const, text: '' }, ...experts]
    : experts;
});
</script>

<template>
  <div class="tabbar">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      class="tab"
      :class="{ active: tab.id === activeId }"
      @click="emit('select', tab.id)"
    >
      <span class="dot" :class="tab.tone"></span>
      {{ tab.label }}
      <span v-if="tab.text" class="sub">{{ tab.text }}</span>
    </button>
    <button class="tab" title="添加模型" @click="emit('add')">＋ 模型</button>
  </div>
</template>
