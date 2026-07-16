<script setup lang="ts">
import { computed } from 'vue';
import type { RoundView } from '../api/types.ts';
import ResponseCard from './ResponseCard.vue';
import MarkdownContent from './MarkdownContent.vue';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import { useConfigStore } from '../stores/config.ts';
import { costTypeLabel, modeLabel, strategyLabel } from '../ui/labels.ts';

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

function auditText(call: CallAudit | null): string {
  if (!call) return '';
  const parts = [
    call.modelId ? config.modelLabel(call.modelId) : '',
    call.channelId ? config.channelLabel(call.channelId) : '',
    call.usage?.totalTokens ? `${call.usage.totalTokens} tokens` : '',
    call.costType ? costTypeLabel(call.costType) : '',
    call.estimatedCost != null ? `$${call.estimatedCost.toFixed(4)}` : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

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
  <div style="margin: 22px 0">
    <div class="spread small muted">
      <span>第 {{ round.round.index + 1 }} 轮 · {{ modeLabel(round.round.mode) }}<template v-if="isAgent && strategy"> · {{ strategyLabel(strategy) }}</template></span>
      <span>{{ round.dispatches.length }} 位专家</span>
    </div>

    <div v-if="humanText" class="msg-user">{{ humanText }}</div>

    <details v-if="isAgent && (plan || planError)" class="card">
      <summary class="head">
        <strong class="small">调度计划</strong>
        <span v-if="plan?.strategy" class="badge info">{{ strategyLabel(plan.strategy) }}</span>
        <span class="small muted" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ plan?.reason || planError }}</span>
      </summary>
      <div class="body">
        <div v-if="planError" class="err-text small">计划未通过校验，系统没有盲目执行：{{ planError }}</div>
        <div v-for="item in plan?.dispatches ?? []" :key="item.expertId" class="small" style="padding: 3px 0">
          <strong>{{ config.expertLabel(item.expertId) }}</strong> · {{ item.purpose || '常规咨询' }}
        </div>
        <div v-if="auditText(planCall)" class="meta-line">{{ auditText(planCall) }}</div>
        <button v-if="awaitingApproval" class="primary small" :disabled="store.busy" style="margin-top: 8px" @click="store.run(() => api.executeAgentPlan(round.round.consultationId, round.round.id))">批准并执行计划</button>
      </div>
    </details>

    <div v-if="synthesis" class="synthesis">
      <div class="block-label">协调者综合</div>
      <MarkdownContent :text="synthesis.content" />
      <div v-if="auditText(synthesisCall)" class="meta-line">{{ auditText(synthesisCall) }}</div>
    </div>

    <div class="small muted" v-if="isAgent && shown.length" style="margin-top: 10px">专家原始回答</div>
    <ResponseCard v-for="d in shown" :key="d.dispatch.id" :view="d" :default-open="!isAgent && shown.length <= 3" />
    <div v-if="shown.length === 0" class="muted small" style="margin: 10px 0">没有符合当前筛选的调用。</div>
  </div>
</template>
