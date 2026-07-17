<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { ConsultationDetail } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConfigStore } from '../stores/config.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import MarkdownContent from './MarkdownContent.vue';
import ArtifactCard from './ArtifactCard.vue';

const props = defineProps<{ detail: ConsultationDetail; preselect?: string; round?: string }>();
const emit = defineEmits<{ close: []; open: [string] }>();
const config = useConfigStore();
const store = useConsultationsStore();

/** Rounds that produced at least two answers, newest first. */
const comparableRounds = computed(() =>
  [...props.detail.rounds]
    .reverse()
    .map((round) => ({ round, answers: round.dispatches.filter((d) => d.assistantMessage) }))
    .filter((entry) => entry.answers.length >= 2),
);

const roundId = ref(props.round ?? '');
const picked = ref<Set<string>>(new Set());
const summarizing = ref(false);

const current = computed(() => comparableRounds.value.find((entry) => entry.round.round.id === roundId.value) ?? comparableRounds.value[0] ?? null);
const isLatestRound = computed(() => current.value != null && current.value === comparableRounds.value[0]);

watch(current, (entry) => {
  if (!entry) return;
  roundId.value = entry.round.round.id;
  if (picked.value.size === 0) {
    const ids = entry.answers.map((a) => a.dispatch.expertId);
    const initial = props.preselect && ids.includes(props.preselect)
      ? [props.preselect, ...ids.filter((id) => id !== props.preselect)]
      : ids;
    picked.value = new Set(initial.slice(0, 3));
  }
}, { immediate: true });

const columns = computed(() =>
  (current.value?.answers ?? []).filter((a) => picked.value.has(a.dispatch.expertId)).slice(0, 4),
);

/** Latest cross-model summary artifact, shown inline once generated. */
const summary = computed(() =>
  [...props.detail.artifacts]
    .filter((a) => a.type === 'round_comparison')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .at(-1) ?? null,
);

async function summarize(): Promise<void> {
  summarizing.value = true;
  try {
    await api.comparison(props.detail.consultation.id);
  } catch (err) {
    store.error = err instanceof Error ? err.message : String(err);
  } finally {
    summarizing.value = false;
    store.refresh();
  }
}

function toggle(expertId: string): void {
  const next = new Set(picked.value);
  if (next.has(expertId)) next.delete(expertId);
  else if (next.size < 4) next.add(expertId);
  picked.value = next;
}
function copy(text: string): void {
  void navigator.clipboard?.writeText(text);
}
</script>

<template>
  <div class="drawer-mask" @click="emit('close')"></div>
  <div class="drawer wide">
    <div class="spread">
      <h3>比较回答</h3>
      <button class="ghost" @click="emit('close')">关闭</button>
    </div>

    <template v-if="current">
      <div class="row small" style="margin-bottom: 6px">
        <span class="muted">轮次</span>
        <select v-model="roundId" style="max-width: 380px">
          <option v-for="entry in comparableRounds" :key="entry.round.round.id" :value="entry.round.round.id">
            第 {{ entry.round.round.index + 1 }} 轮 · {{ (entry.round.humanMessage?.content ?? '').slice(0, 40) }}
          </option>
        </select>
        <span class="grow"></span>
        <button v-if="isLatestRound" class="small" :disabled="summarizing" @click="summarize">
          {{ summarizing ? '总结中…' : '总结这些回答' }}
        </button>
      </div>
      <div class="row" style="margin-bottom: 10px">
        <span class="small muted">选 2–4 个：</span>
        <span
          v-for="answer in current.answers"
          :key="answer.dispatch.expertId"
          class="chip"
          :class="{ on: picked.has(answer.dispatch.expertId) }"
          @click="toggle(answer.dispatch.expertId)"
        >{{ config.expertLabel(answer.dispatch.expertId) }}</span>
      </div>

      <div v-if="current.round.humanMessage" class="msg-user" style="max-width: none; margin: 0 0 12px">{{ current.round.humanMessage.content }}</div>

      <div class="compare-grid">
        <div v-for="answer in columns" :key="answer.dispatch.id" class="compare-col">
          <div class="spread" style="margin-bottom: 6px">
            <strong class="small">{{ config.expertLabel(answer.dispatch.expertId) }}</strong>
            <span class="row" style="gap: 2px">
              <button class="ghost small" @click="copy(answer.assistantMessage!.content)">复制</button>
              <button class="ghost small" @click="emit('open', answer.dispatch.expertId)">完整对话</button>
            </span>
          </div>
          <MarkdownContent :text="answer.assistantMessage!.content" />
        </div>
      </div>

      <div v-if="summary" style="margin-top: 16px">
        <div class="small muted" style="margin-bottom: 4px">跨模型总结 · 分析产物，不替代原始回答</div>
        <ArtifactCard :artifact="summary" :open="true" />
      </div>
    </template>
    <div v-else class="muted" style="margin-top: 24px">还没有可比较的轮次——同一问题至少要有两个模型的回答。</div>
  </div>
</template>
