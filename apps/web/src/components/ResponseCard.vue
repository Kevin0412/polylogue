<script setup lang="ts">
import { ref, computed } from 'vue';
import type { DispatchView } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import { useConfigStore } from '../stores/config.ts';
import { costTypeLabel, statusLabel, statusTone } from '../ui/labels.ts';
import MarkdownContent from './MarkdownContent.vue';

const props = defineProps<{ view: DispatchView; defaultOpen?: boolean }>();
const store = useConsultationsStore();
const config = useConfigStore();
const open = ref(props.defaultOpen ?? false);
const manualText = ref('');
const followupText = ref('');

const latest = computed(() => props.view.invocations.at(-1) ?? null);
const status = computed(() => latest.value?.status ?? props.view.dispatch.status);
const expertLabel = computed(() => config.expertLabel(props.view.dispatch.expertId));
const answer = computed(() => props.view.assistantMessage?.content ?? '');
const copyPrompt = computed(() => latest.value?.actualPrompt || props.view.dispatch.finalExpertPrompt);
const metaText = computed(() => {
  const call = latest.value;
  if (!call) return '';
  const parts = [
    config.modelLabel(call.modelId),
    config.channelLabel(call.channelId),
    call.usage?.totalTokens ? `${call.usage.totalTokens} tokens` : '',
    costTypeLabel(call.costType),
    call.estimatedCost != null ? `$${call.estimatedCost.toFixed(4)}` : '',
  ];
  return parts.filter(Boolean).join(' · ');
});

function copy(text: string): void {
  void navigator.clipboard?.writeText(text);
}
async function submitManual(): Promise<void> {
  const isLastPending = (store.detail?.pendingManual.filter((dispatch) => dispatch.roundId === props.view.dispatch.roundId).length ?? 1) <= 1;
  await store.run(async () => {
    await api.manualReply(props.view.dispatch.id, manualText.value);
    if (props.view.dispatch.generatedBy === 'internal_coordinator' && isLastPending) {
      await api.resynthesize(props.view.dispatch.consultationId, props.view.dispatch.roundId);
    }
  });
  manualText.value = '';
}
async function skipManual(): Promise<void> {
  if (!latest.value) return;
  const isLastPending = (store.detail?.pendingManual.filter((dispatch) => dispatch.roundId === props.view.dispatch.roundId).length ?? 1) <= 1;
  await store.run(async () => {
    await api.cancel(latest.value!.id);
    if (props.view.dispatch.generatedBy === 'internal_coordinator' && isLastPending) {
      await api.resynthesize(props.view.dispatch.consultationId, props.view.dispatch.roundId);
    }
  });
}
async function followUp(): Promise<void> {
  if (!followupText.value.trim()) return;
  await store.run(() => api.askExpert(props.view.dispatch.consultationId, props.view.dispatch.expertId, followupText.value));
  followupText.value = '';
}
async function act(fn: (invId: string) => Promise<unknown>): Promise<void> {
  if (latest.value) await store.run(() => fn(latest.value!.id));
}
</script>

<template>
  <div class="card">
    <div class="head" @click="open = !open">
      <span class="dot" :class="statusTone(status)"></span>
      <strong>{{ expertLabel }}</strong>
      <span class="small muted">{{ statusLabel(status) }}</span>
      <span class="grow"></span>
      <span class="muted small">{{ open ? '收起' : '展开' }}</span>
    </div>
    <div v-if="open" class="body">
      <MarkdownContent v-if="answer" :text="answer" />
      <div v-else class="muted small">暂无回复。</div>

      <details style="margin-top: 10px">
        <summary class="small muted" style="cursor: pointer">实际发送的提示词{{ view.dispatch.purpose ? ` · ${view.dispatch.purpose}` : '' }}</summary>
        <div class="mono prompt-preview">{{ copyPrompt }}</div>
      </details>

      <div v-if="status === 'waiting_manual' || status === 'manual_pending'" style="margin-top: 10px">
        <div class="small muted">把下面的提示词复制到该模型的网页对话里，再把回答粘贴回来：</div>
        <div class="mono prompt-preview">{{ copyPrompt }}</div>
        <button class="ghost small" @click="copy(copyPrompt)">复制提示词</button>
        <textarea v-model="manualText" placeholder="粘贴模型的回答…" rows="3" style="margin-top: 6px" />
        <div class="row" style="margin-top: 6px">
          <button class="primary small" :disabled="!manualText" @click="submitManual">保存回复</button>
          <button class="ghost small" @click="skipManual">跳过并继续</button>
        </div>
      </div>

      <div v-if="status.startsWith('failed')" style="margin-top: 10px">
        <div class="err-text small">{{ latest?.errorClass }}：{{ latest?.rawError }}</div>
        <div class="row" style="margin-top: 6px">
          <button class="small" @click="act(api.retry)">原渠道重试</button>
          <button class="small" @click="act(api.fallback)">换下一渠道</button>
          <button class="small ghost" @click="act(api.cancel)">忽略</button>
        </div>
      </div>

      <div v-if="status === 'completed'" style="margin-top: 12px">
        <div class="row">
          <input v-model="followupText" :placeholder="`只向 ${expertLabel} 追问…`" style="flex: 1" @keyup.enter="followUp" />
          <button class="small" :disabled="!followupText.trim() || store.busy" @click="followUp">追问</button>
        </div>
      </div>

      <div v-if="metaText" class="meta-line">{{ metaText }}</div>
    </div>
  </div>
</template>
