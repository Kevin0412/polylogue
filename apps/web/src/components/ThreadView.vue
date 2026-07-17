<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ConsultationDetail, DispatchView, Message } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import { useConfigStore } from '../stores/config.ts';
import { costTypeLabel, statusLabel, strategyLabel } from '../ui/labels.ts';
import MarkdownContent from './MarkdownContent.vue';

const props = defineProps<{ detail: ConsultationDetail; activeId: string }>();
const emit = defineEmits<{ compare: [string, string?] }>();
const store = useConsultationsStore();
const config = useConfigStore();
const manualText = ref<Record<string, string>>({});
const openDetails = ref<Set<string>>(new Set());

const branch = computed(() => props.detail.branches.find((b) => b.expert?.id === props.activeId) ?? null);

/** assistant message id → its dispatch view (for meta, actions, prompts). */
const dispatchByMessage = computed(() => {
  const map = new Map<string, DispatchView>();
  for (const round of props.detail.rounds) {
    for (const d of round.dispatches) {
      if (d.assistantMessage) map.set(d.assistantMessage.id, d);
    }
  }
  return map;
});

/** Dispatches for this thread still without an answer (in flight / failed / manual). */
const openDispatches = computed(() =>
  props.detail.rounds
    .flatMap((round) => round.dispatches)
    .filter((d) => d.dispatch.expertId === props.activeId && !d.assistantMessage)
    .map((d) => ({ view: d, status: d.invocations.at(-1)?.status ?? d.dispatch.status }))
    .filter(({ status }) => status !== 'cancelled'),
);

function metaText(view: DispatchView): string {
  const call = view.invocations.at(-1);
  if (!call) return '';
  return [
    config.modelLabel(call.modelId ?? ''),
    config.channelLabel(call.channelId ?? ''),
    call.usage?.totalTokens ? `${call.usage.totalTokens} tokens` : '',
    costTypeLabel(call.costType),
    call.estimatedCost != null ? `$${call.estimatedCost.toFixed(4)}` : '',
  ].filter(Boolean).join(' · ');
}

function copy(text: string): void {
  void navigator.clipboard?.writeText(text);
}
function toggleDetail(id: string): void {
  const next = new Set(openDetails.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  openDetails.value = next;
}
function reask(): void {
  const lastUser = [...(branch.value?.messages ?? [])].reverse().find((m) => m.role === 'user');
  if (!lastUser) return;
  store.send(() => api.askExpert(props.detail.consultation.id, props.activeId, lastUser.content));
}
function act(view: DispatchView, fn: (id: string) => Promise<unknown>): void {
  const latest = view.invocations.at(-1);
  if (latest) store.send(() => fn(latest.id));
}
async function submitManual(view: DispatchView): Promise<void> {
  const roundId = view.dispatch.roundId;
  const text = manualText.value[view.dispatch.id] ?? '';
  const isLastPending = props.detail.pendingManual.filter((d) => d.roundId === roundId).length <= 1;
  await store.run(() => api.manualReply(view.dispatch.id, text));
  if (view.dispatch.generatedBy === 'internal_coordinator' && isLastPending) {
    store.send(() => api.resynthesize(view.dispatch.consultationId, roundId));
  }
  manualText.value = { ...manualText.value, [view.dispatch.id]: '' };
}
async function skipManual(view: DispatchView): Promise<void> {
  const latest = view.invocations.at(-1);
  if (!latest) return;
  const roundId = view.dispatch.roundId;
  const isLastPending = props.detail.pendingManual.filter((d) => d.roundId === roundId).length <= 1;
  await store.run(() => api.cancel(latest.id));
  if (view.dispatch.generatedBy === 'internal_coordinator' && isLastPending) {
    store.send(() => api.resynthesize(view.dispatch.consultationId, roundId));
  }
}

// Coordinator thread (agent mode): user turns, plans, syntheses.
type PlanShape = { strategy?: string; reason?: string; dispatches?: Array<{ expertId: string; purpose?: string }> } | null;
const agentRounds = computed(() =>
  props.detail.rounds
    .filter((round) => round.round.mode === 'agent')
    .map((round) => {
      const planValue = round.planMessage?.metadata?.plan;
      const planError = round.planMessage?.metadata?.planError;
      return {
        round,
        human: round.humanMessage,
        plan: (planValue && typeof planValue === 'object' ? planValue : null) as PlanShape,
        planError: typeof planError === 'string' ? planError : null,
        synthesis: round.coordinatorMessage,
        awaitingApproval: Boolean(planValue) && round.dispatches.length === 0 && !round.coordinatorMessage,
      };
    }),
);

function promptOf(view: DispatchView): string {
  return view.invocations.at(-1)?.actualPrompt || view.dispatch.finalExpertPrompt;
}
function isAnswer(message: Message): boolean {
  return message.role === 'assistant';
}

/** Live streamed buffers for a dispatch still in flight. */
function liveOf(view: DispatchView): { text: string; reasoning: string } | null {
  const id = view.invocations.at(-1)?.id;
  return id ? store.live[id] ?? null : null;
}

/** Plaintext chain-of-thought saved with a finished answer. */
function reasoningOf(message: Message): string | null {
  const value = message.metadata?.reasoning;
  return typeof value === 'string' && value.trim() ? value : null;
}

/** The just-sent message, echoed instantly until the server row shows up. */
const pendingText = computed(() => {
  const o = store.outgoing;
  if (!o || o.consultationId !== props.detail.consultation.id) return null;
  if (Date.now() - o.at > 120_000) return null;
  if (!o.expertIds.includes(props.activeId)) return null;
  const contents = props.activeId === '__coordinator'
    ? agentRounds.value.map((entry) => entry.human?.content)
    : (branch.value?.messages ?? []).filter((m) => m.role === 'user').map((m) => m.content);
  return contents.includes(o.text) ? null : o.text;
});
</script>

<template>
  <!-- Coordinator thread -->
  <template v-if="activeId === '__coordinator'">
    <div v-for="entry in agentRounds" :key="entry.round.round.id">
      <div v-if="entry.human" class="msg-user">{{ entry.human.content }}</div>

      <details v-if="entry.plan || entry.planError" class="card">
        <summary class="head">
          <strong class="small">调度计划</strong>
          <span v-if="entry.plan?.strategy" class="badge info">{{ strategyLabel(entry.plan.strategy) }}</span>
          <span class="small muted" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ entry.plan?.reason || entry.planError }}</span>
        </summary>
        <div class="body">
          <div v-if="entry.planError" class="err-text small">计划未通过校验，系统没有盲目执行：{{ entry.planError }}</div>
          <div v-for="item in entry.plan?.dispatches ?? []" :key="item.expertId" class="small" style="padding: 2px 0">
            <strong>{{ config.expertLabel(item.expertId) }}</strong> · {{ item.purpose || '常规咨询' }}
          </div>
          <button v-if="entry.awaitingApproval" class="primary small" style="margin-top: 8px" @click="store.send(() => api.executeAgentPlan(detail.consultation.id, entry.round.round.id))">批准并执行</button>
        </div>
      </details>

      <div v-if="entry.synthesis" class="synthesis">
        <div class="block-label">综合回答（点击上方模型标签可看各模型原始回答）</div>
        <MarkdownContent :text="entry.synthesis.content" />
      </div>
    </div>
    <div v-if="pendingText != null" class="msg-user pending">{{ pendingText }}</div>
    <div v-if="pendingText != null" class="state-block">
      <span class="typing"><i></i><i></i><i></i></span>
      <span class="muted small" style="margin-left: 8px">已发出，等待回应…</span>
    </div>
    <div v-if="agentRounds.length === 0 && pendingText == null" class="muted" style="margin-top: 32px; text-align: center">向协调者提问，它会规划并调用模型，再综合回答。</div>
  </template>

  <!-- One model's independent thread -->
  <template v-else>
    <template v-for="(message, idx) in branch?.messages ?? []" :key="message.id">
      <div v-if="message.role === 'user'" class="msg-user">
        {{ message.content }}
        <div v-if="idx === 0 && props.detail.attachments.length" style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px">
          <span v-for="a in props.detail.attachments" :key="a.id" class="chip" style="font-size:11px;background:var(--surface-2)">
            {{ a.kind === 'image' ? '▧' : '▤' }} {{ a.name }}
          </span>
        </div>
      </div>
      <div v-else-if="isAnswer(message)" class="msg-assistant">
        <details v-if="reasoningOf(message)" class="cot">
          <summary class="small muted" style="cursor: pointer">思考过程</summary>
          <div class="cot-text">{{ reasoningOf(message) }}</div>
        </details>
        <MarkdownContent :text="message.content" />
        <div class="action-row">
          <button @click="copy(message.content)">复制</button>
          <button @click="reask">重新回答</button>
          <button @click="emit('compare', activeId, dispatchByMessage.get(message.id)?.dispatch.roundId)">对比</button>
          <button v-if="dispatchByMessage.get(message.id)" @click="toggleDetail(message.id)">详情</button>
        </div>
        <div v-if="openDetails.has(message.id) && dispatchByMessage.get(message.id)" class="state-block">
          <div class="meta-line" style="margin: 0 0 6px">{{ metaText(dispatchByMessage.get(message.id)!) }}</div>
          <div class="small muted">实际发送的提示词：</div>
          <div class="mono prompt-preview">{{ promptOf(dispatchByMessage.get(message.id)!) }}</div>
        </div>
      </div>
    </template>

    <div v-for="{ view, status } in openDispatches" :key="view.dispatch.id" class="state-block">
      <template v-if="status === 'waiting_manual' || status === 'manual_pending'">
        <div class="small muted">此模型走人工通道：把提示词复制到它的网页对话，再把回答粘贴回来。</div>
        <div class="mono prompt-preview">{{ promptOf(view) }}</div>
        <div class="row" style="margin-top: 6px">
          <button class="ghost small" @click="copy(promptOf(view))">复制提示词</button>
        </div>
        <textarea v-model="manualText[view.dispatch.id]" placeholder="粘贴模型的回答…" rows="3" style="margin-top: 6px" />
        <div class="row" style="margin-top: 6px">
          <button class="primary small" :disabled="!manualText[view.dispatch.id]" @click="submitManual(view)">保存回复</button>
          <button class="ghost small" @click="skipManual(view)">跳过</button>
        </div>
      </template>
      <template v-else-if="status.startsWith('failed') || status === 'interrupted'">
        <div class="err-text small">{{ statusLabel(status) }}<template v-if="view.invocations.at(-1)?.rawError">：{{ view.invocations.at(-1)!.rawError }}</template></div>
        <div class="row" style="margin-top: 6px">
          <button class="small" @click="act(view, api.retry)">重试</button>
          <button class="small" @click="act(view, api.fallback)">换下一渠道</button>
          <button class="small ghost" @click="act(view, api.cancel)">忽略</button>
        </div>
      </template>
      <template v-else-if="liveOf(view)">
        <div v-if="liveOf(view)!.reasoning" class="cot">
          <div class="small muted" style="margin-bottom: 4px"><span class="typing"><i></i><i></i><i></i></span> 思考中</div>
          <div class="cot-text">{{ liveOf(view)!.reasoning }}</div>
        </div>
        <MarkdownContent v-if="liveOf(view)!.text" :text="liveOf(view)!.text" />
        <div v-else-if="!liveOf(view)!.reasoning" class="row">
          <span class="typing"><i></i><i></i><i></i></span>
          <span class="muted small">{{ statusLabel(status) }}</span>
        </div>
      </template>
      <template v-else>
        <span class="typing"><i></i><i></i><i></i></span>
        <span class="muted small" style="margin-left: 8px">{{ statusLabel(status) }}</span>
      </template>
    </div>

    <div v-if="pendingText != null" class="msg-user pending">{{ pendingText }}</div>
    <div v-if="pendingText != null && openDispatches.length === 0" class="state-block">
      <span class="typing"><i></i><i></i><i></i></span>
      <span class="muted small" style="margin-left: 8px">已发出，等待回应…</span>
    </div>

    <div v-if="(branch?.messages ?? []).length === 0 && openDispatches.length === 0 && pendingText == null" class="muted" style="margin-top: 32px; text-align: center">
      这是与该模型的独立对话，在下方输入即可开始。
    </div>
  </template>
</template>
