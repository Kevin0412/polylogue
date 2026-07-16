<script setup lang="ts">
import { computed } from 'vue';
import type { RoundView } from '../api/types.ts';
import ResponseCard from './ResponseCard.vue';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import { useConfigStore } from '../stores/config.ts';

const props = defineProps<{ round: RoundView; filter: 'all' | 'failed' | 'manual' }>();
const store = useConsultationsStore();
const config = useConfigStore();
type CallAudit = { modelId?: string; channelId?: string; usage?: { totalTokens?: number | null }; costType?: string; estimatedCost?: number | null };

const strategy = computed(() => props.round.dispatches[0]?.dispatch.strategy ?? '');
const isAgent = computed(() => props.round.round.mode === 'agent');
const humanText = computed(() => props.round.humanMessage?.content ?? '');
const synthesis = computed(() => props.round.coordinatorMessage);
const plan = computed(() => {
  const value = props.round.planMessage?.metadata?.plan;
  return value && typeof value === 'object' ? value as {
    strategy?: string;
    reason?: string;
    dispatches?: Array<{ expertId: string; purpose?: string; prompt?: string }>;
  } : null;
});
const planError = computed(() => {
  const value = props.round.planMessage?.metadata?.planError;
  return typeof value === 'string' ? value : null;
});
const planCall = computed(() => props.round.planMessage?.metadata?.coordinatorCall as CallAudit | null ?? null);
const synthesisCall = computed(() => synthesis.value?.metadata?.coordinatorCall as CallAudit | null ?? null);

function statusOf(d: RoundView['dispatches'][number]): string {
  return d.invocations.at(-1)?.status ?? d.dispatch.status;
}
const shown = computed(() => {
  if (props.filter === 'failed') return props.round.dispatches.filter((d) => statusOf(d).startsWith('failed'));
  if (props.filter === 'manual') return props.round.dispatches.filter((d) => ['waiting_manual', 'manual_pending'].includes(statusOf(d)));
  return props.round.dispatches;
});
const awaitingApproval = computed(() => isAgent.value && Boolean(plan.value) && props.round.dispatches.length === 0 && !synthesis.value);
</script>

<template>
  <div style="margin: 14px 0">
    <div class="spread">
      <div class="small muted">Round {{ round.round.index + 1 }} · {{ round.round.mode }}<span v-if="isAgent"> · {{ strategy }}</span></div>
      <div class="small muted">{{ round.dispatches.length }} experts</div>
    </div>
    <div v-if="humanText" class="card"><div class="body content" style="border-top: none; padding-top: 10px"><strong class="muted small">You:</strong> {{ humanText }}</div></div>

    <details v-if="isAgent && (plan || planError)" class="card">
      <summary class="head">
        <strong>Dispatch plan</strong>
        <span v-if="plan?.strategy" class="badge info">{{ plan.strategy }}</span>
        <span v-if="planCall?.modelId" class="badge">{{ config.modelLabel(planCall.modelId) }}</span>
        <span v-if="planCall?.channelId" class="badge">{{ config.channelLabel(planCall.channelId) }}</span>
        <span v-if="planCall?.usage?.totalTokens" class="badge">{{ planCall.usage.totalTokens }} tok</span>
        <span v-if="planCall?.costType" class="badge">{{ planCall.costType }}</span>
        <span v-if="planCall?.estimatedCost != null" class="badge">${{ planCall.estimatedCost.toFixed(4) }}</span>
        <span class="small muted">{{ plan?.reason || planError }}</span>
      </summary>
      <div class="body">
        <div v-if="planError" class="err-text small">Plan validation failed; no blind fallback was executed: {{ planError }}</div>
        <div v-for="item in plan?.dispatches ?? []" :key="item.expertId" class="small" style="padding: 3px 0">
          <strong>{{ item.expertId }}</strong> · {{ item.purpose || 'general consultation' }}
        </div>
        <button v-if="awaitingApproval" class="primary small" :disabled="store.busy" style="margin-top: 8px" @click="store.run(() => api.executeAgentPlan(round.round.consultationId, round.round.id))">Approve and execute plan</button>
      </div>
    </details>

    <div v-if="synthesis" class="card" style="border-color: var(--accent-dim)">
      <div class="head">
        <strong>Coordinator synthesis</strong><span class="badge info">agent</span>
        <span v-if="synthesisCall?.modelId" class="badge">{{ config.modelLabel(synthesisCall.modelId) }}</span>
        <span v-if="synthesisCall?.channelId" class="badge">{{ config.channelLabel(synthesisCall.channelId) }}</span>
        <span v-if="synthesisCall?.usage?.totalTokens" class="badge">{{ synthesisCall.usage.totalTokens }} tok</span>
        <span v-if="synthesisCall?.costType" class="badge">{{ synthesisCall.costType }}</span>
        <span v-if="synthesisCall?.estimatedCost != null" class="badge">${{ synthesisCall.estimatedCost.toFixed(4) }}</span>
      </div>
      <div class="body content">{{ synthesis.content }}</div>
    </div>

    <div class="small muted" v-if="isAgent && shown.length">Expert answers (raw)</div>
    <ResponseCard v-for="d in shown" :key="d.dispatch.id" :view="d" :default-open="!isAgent && shown.length <= 3" />
    <div v-if="shown.length === 0" class="muted small pad">No dispatches match this filter.</div>
  </div>
</template>
