<script setup lang="ts">
import { ref, computed } from 'vue';
import type { DispatchView } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import { useConfigStore } from '../stores/config.ts';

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

function badgeClass(s: string): string {
  if (s === 'completed') return 'ok';
  if (s.startsWith('failed') || s === 'interrupted') return 'err';
  if (s === 'waiting_manual' || s === 'manual_pending') return 'warn';
  return 'info';
}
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
      <span>{{ open ? '▾' : '▸' }}</span>
      <strong>{{ expertLabel }}</strong>
      <span class="badge" :class="badgeClass(status)">{{ status }}</span>
      <span class="grow"></span>
      <span v-if="latest?.usage?.totalTokens" class="badge">{{ latest.usage.totalTokens }} tok</span>
      <span v-if="latest" class="badge">{{ config.modelLabel(latest.modelId) }}</span>
      <span v-if="latest" class="badge">{{ config.channelLabel(latest.channelId) }}</span>
      <span v-if="latest" class="badge">{{ latest.costType }}</span>
      <span v-if="latest?.estimatedCost != null" class="badge">${{ latest.estimatedCost.toFixed(4) }}</span>
    </div>
    <div v-if="open" class="body">
      <div v-if="answer" class="content">{{ answer }}</div>
      <div v-else class="muted small">No response yet.</div>

      <details style="margin-top: 8px">
        <summary class="small muted">Actual prompt sent{{ view.dispatch.purpose ? ` · ${view.dispatch.purpose}` : '' }}</summary>
        <div class="mono prompt-preview">{{ copyPrompt }}</div>
      </details>

      <div v-if="status === 'waiting_manual' || status === 'manual_pending'" style="margin-top: 8px">
        <div class="small muted">Paste this into the model's web app, then bring the reply back:</div>
        <div class="mono" style="background: var(--bg); padding: 6px; border: 1px solid var(--border); border-radius: 4px; max-height: 120px; overflow: auto">{{ copyPrompt }}</div>
        <button class="ghost small" @click="copy(copyPrompt)">Copy prompt</button>
        <textarea v-model="manualText" placeholder="Paste the model's reply…" rows="3" style="margin-top: 6px" />
        <div class="row">
          <button class="primary small" :disabled="!manualText" @click="submitManual">Save reply</button>
          <button class="ghost small" @click="skipManual">Skip and continue</button>
        </div>
      </div>

      <div v-if="status.startsWith('failed')" style="margin-top: 8px">
        <div class="err-text small">{{ latest?.errorClass }}: {{ latest?.rawError }}</div>
        <div class="row" style="margin-top: 4px">
          <button class="small" @click="act(api.retry)">Retry</button>
          <button class="small" @click="act(api.fallback)">Try next channel</button>
          <button class="small ghost" @click="act(api.cancel)">Ignore</button>
        </div>
      </div>

      <div v-if="status === 'completed'" style="margin-top: 10px">
        <label>Follow up with {{ expertLabel }} only</label>
        <div class="row">
          <input v-model="followupText" :placeholder="`Ask ${expertLabel}…`" style="flex: 1" @keyup.enter="followUp" />
          <button class="small" :disabled="!followupText.trim() || store.busy" @click="followUp">Ask</button>
        </div>
      </div>
    </div>
  </div>
</template>
