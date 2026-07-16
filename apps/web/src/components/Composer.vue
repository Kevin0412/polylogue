<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import { useConfigStore } from '../stores/config.ts';

const props = defineProps<{ consultationId: string; mode: 'manual' | 'agent'; experts: Array<{ id: string; label: string }>; lastPrompt: string }>();
const store = useConsultationsStore();
const config = useConfigStore();

const text = ref('');
const selected = ref<Set<string>>(new Set(props.experts.map((e) => e.id)));
const strategy = ref<'verbatim_broadcast' | 'wrapped_broadcast' | 'specialized'>('verbatim_broadcast');
const note = ref('');
const specializedPrompts = ref<Record<string, string>>({});

watch(
  () => props.experts.map((e) => e.id),
  (ids) => {
    const next = new Set(selected.value);
    for (const id of ids) next.add(id);
    selected.value = next;
  },
);

function toggle(id: string): void {
  const next = new Set(selected.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selected.value = next;
}
const targets = computed(() => [...selected.value]);
const canSendManual = computed(() => {
  if (targets.value.length === 0) return false;
  if (strategy.value === 'specialized') return targets.value.every((id) => specializedPrompts.value[id]?.trim());
  return Boolean(text.value.trim());
});

interface ContextRisk {
  key: string;
  label: string;
  estimated: number;
  required: number;
  limit: number;
}

function draftFor(expertId: string): string {
  return strategy.value === 'specialized' ? specializedPrompts.value[expertId] ?? '' : text.value;
}

function estimateExpertInput(expertId: string): number {
  const detail = store.detail;
  const expert = config.experts.find((item) => item.id === expertId);
  if (!detail || !expert) return 0;
  const general = config.bundle?.settings.general as Record<string, unknown> | undefined;
  const recentCount = Number(general?.contextRecentMessages ?? 12);
  const historyBudget = Number(general?.contextHistoryTokenBudget ?? 60000) * 4;
  const branch = detail.branches.find((item) => item.expert?.id === expertId);
  const history = [...(branch?.messages ?? []), { content: draftFor(expertId), role: 'user' }];
  const selectedHistory = history.slice(-Math.max(2, recentCount));
  const opening = history.find((message) => message.role === 'user');
  if (opening && !selectedHistory.includes(opening)) selectedHistory.unshift(opening);
  const historyCharacters = Math.min(
    historyBudget,
    selectedHistory.reduce((sum, message) => sum + message.content.length, 0),
  );
  const attachmentCharacters = detail.attachments.reduce((sum, attachment) => {
    if (!attachment.content) return sum;
    return sum + (attachment.kind === 'image' ? Math.ceil(attachment.content.length / 6) : attachment.content.length);
  }, 0);
  const digestCharacters = (general?.contextIncludeBranchDigest ?? true)
    ? detail.artifacts.find((artifact) => artifact.type === 'branch_digest' && artifact.branchId === branch?.branch.id)?.rawResult.length ?? 0
    : 0;
  const framedCharacters = detail.consultation.sharedMaterial.length + attachmentCharacters + digestCharacters + note.value.length + 256;
  const systemCharacters = expert.systemPromptEnabled ? expert.systemPrompt?.length ?? 0 : 0;
  return Math.max(1, Math.ceil((historyCharacters + framedCharacters + systemCharacters) / 4));
}

const contextRisks = computed<ContextRisk[]>(() => {
  const bundle = config.bundle;
  if (!bundle || props.mode !== 'manual') return [];
  return targets.value.flatMap((expertId) => {
    const expert = bundle.experts.find((item) => item.id === expertId);
    const estimated = estimateExpertInput(expertId);
    return (expert?.routes ?? []).filter((route) => route.enabled).flatMap((route) => {
      const model = bundle.models.find((item) => item.id === route.modelId);
      if (!model || model.contextLimit <= 0 || estimated + model.outputLimit <= model.contextLimit) return [];
      return [{
        key: `${expertId}:${route.id}`,
        label: `${expert?.label ?? expertId} → ${model.label}`,
        estimated,
        required: estimated + model.outputLimit,
        limit: model.contextLimit,
      }];
    });
  });
});

function seedSpecialized(): void {
  const next = { ...specializedPrompts.value };
  for (const id of targets.value) next[id] = text.value;
  specializedPrompts.value = next;
}

async function sendManual(): Promise<void> {
  if (!canSendManual.value) return;
  if (strategy.value === 'specialized') {
    await store.run(() => api.manualRound(props.consultationId, {
      strategy: 'specialized',
      dispatches: targets.value.map((expertId) => ({ expertId, prompt: specializedPrompts.value[expertId] })),
    }));
    specializedPrompts.value = {};
  } else {
    await store.run(() => api.broadcast(props.consultationId, {
      prompt: text.value,
      expertIds: targets.value,
      strategy: targets.value.length === 1 ? 'single' : strategy.value,
      note: strategy.value === 'wrapped_broadcast' ? note.value : undefined,
    }));
  }
  text.value = '';
}
async function sendAgent(): Promise<void> {
  if (!text.value.trim()) return;
  await store.run(() => api.agentRound(props.consultationId, text.value));
  text.value = '';
}
</script>

<template>
  <div class="composer">
    <template v-if="mode === 'manual'">
      <div class="row" style="margin-bottom: 6px">
        <span class="small muted">Send to:</span>
        <span
          v-for="e in experts"
          :key="e.id"
          class="chip"
          :class="{ on: selected.has(e.id) }"
          @click="toggle(e.id)"
        >{{ e.label }}</span>
      </div>
      <div class="row" style="margin-bottom: 6px">
        <span class="pill" :class="{ active: strategy === 'verbatim_broadcast' }" @click="strategy = 'verbatim_broadcast'">Verbatim (compare models)</span>
        <span class="pill" :class="{ active: strategy === 'wrapped_broadcast' }" @click="strategy = 'wrapped_broadcast'">Wrapped (shared note)</span>
        <span class="pill" :class="{ active: strategy === 'specialized' }" @click="strategy = 'specialized'">Different prompt per expert</span>
        <button v-if="lastPrompt" class="ghost small" @click="text = lastPrompt">Reuse last prompt</button>
      </div>
      <input v-if="strategy === 'wrapped_broadcast'" v-model="note" placeholder="Shared task note (all experts see this, plus your exact words)" style="margin-bottom: 6px" />
      <template v-if="strategy === 'specialized'">
        <div class="row" style="margin-bottom: 6px">
          <input v-model="text" placeholder="Optional seed prompt" style="flex: 1" />
          <button class="small" :disabled="!text" @click="seedSpecialized">Copy seed to selected</button>
        </div>
        <label v-for="e in experts.filter((item) => selected.has(item.id))" :key="e.id">
          {{ e.label }}
          <textarea v-model="specializedPrompts[e.id]" :placeholder="`Task for ${e.label}`" rows="2" />
        </label>
      </template>
      <textarea v-else v-model="text" placeholder="Ask the panel… (verbatim: every expert gets these exact words)" rows="3" />
      <div v-if="contextRisks.length" class="err-text small" style="margin-top: 6px">
        <div>Context preflight: these routes may exceed their configured model window and will be skipped safely.</div>
        <div v-for="risk in contextRisks" :key="risk.key">
          {{ risk.label }}: ~{{ risk.estimated }} input + output cap = {{ risk.required }} / {{ risk.limit }}
        </div>
      </div>
      <div class="row" style="margin-top: 6px">
        <button class="primary" :disabled="store.busy || !canSendManual" @click="sendManual">Send to {{ targets.length }} expert(s)</button>
        <span v-if="store.error" class="err-text small">{{ store.error }}</span>
      </div>
    </template>

    <template v-else>
      <div class="small muted" style="margin-bottom: 6px">Talk to the coordinator — it plans, calls experts, and synthesizes.</div>
      <textarea v-model="text" placeholder="Message the coordinator…" rows="3" />
      <div class="row" style="margin-top: 6px">
        <button class="primary" :disabled="store.busy" @click="sendAgent">Send</button>
        <span v-if="store.error" class="err-text small">{{ store.error }}</span>
      </div>
    </template>
  </div>
</template>
