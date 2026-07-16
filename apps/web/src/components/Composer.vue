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
    <div class="composer-inner">
      <template v-if="mode === 'manual'">
        <div class="row" style="margin-bottom: 6px">
          <span class="small muted">发送给</span>
          <span
            v-for="e in experts"
            :key="e.id"
            class="chip"
            :class="{ on: selected.has(e.id) }"
            @click="toggle(e.id)"
          >{{ e.label }}</span>
        </div>
        <div class="row" style="margin-bottom: 8px">
          <span class="pill" :class="{ active: strategy === 'verbatim_broadcast' }" @click="strategy = 'verbatim_broadcast'">原样广播 · 比较模型</span>
          <span class="pill" :class="{ active: strategy === 'wrapped_broadcast' }" @click="strategy = 'wrapped_broadcast'">附加统一说明</span>
          <span class="pill" :class="{ active: strategy === 'specialized' }" @click="strategy = 'specialized'">按专家分别出题</span>
          <button v-if="lastPrompt" class="ghost small" @click="text = lastPrompt">复用上一条提示词</button>
        </div>
        <input v-if="strategy === 'wrapped_broadcast'" v-model="note" placeholder="统一任务说明（所有专家可见；你的原话仍逐字保留）" style="margin-bottom: 8px" />
        <template v-if="strategy === 'specialized'">
          <div class="row" style="margin-bottom: 6px">
            <input v-model="text" placeholder="种子提示词（可选）" style="flex: 1" />
            <button class="small" :disabled="!text" @click="seedSpecialized">填充到已选专家</button>
          </div>
          <label v-for="e in experts.filter((item) => selected.has(item.id))" :key="e.id">
            {{ e.label }}
            <textarea v-model="specializedPrompts[e.id]" :placeholder="`给 ${e.label} 的任务`" rows="2" />
          </label>
          <div class="row" style="margin: 8px 0 0">
            <button class="primary" :disabled="store.busy || !canSendManual" @click="sendManual">发送（{{ targets.length }} 位专家）</button>
            <span v-if="store.error" class="err-text small">{{ store.error }}</span>
          </div>
        </template>
        <div v-else class="composer-box">
          <textarea v-model="text" placeholder="向专家团提问…（原样广播：每位专家收到完全相同的文字）" rows="2" />
          <div class="composer-foot">
            <span v-if="store.error" class="err-text small">{{ store.error }}</span>
            <span class="grow"></span>
            <button class="primary" :disabled="store.busy || !canSendManual" @click="sendManual">发送（{{ targets.length }} 位专家）</button>
          </div>
        </div>
        <div v-if="contextRisks.length" class="err-text small" style="margin-top: 6px">
          <div>上下文预检：以下路由可能超出模型窗口，会被安全跳过。</div>
          <div v-for="risk in contextRisks" :key="risk.key">
            {{ risk.label }}：约 {{ risk.estimated }} 输入 + 输出上限 = {{ risk.required }} / {{ risk.limit }}
          </div>
        </div>
      </template>

      <template v-else>
        <div class="composer-hint">与协调者对话——它负责规划、调用专家并综合回答。</div>
        <div class="composer-box">
          <textarea v-model="text" placeholder="给协调者发消息…" rows="2" @keydown.enter.exact.prevent="sendAgent" />
          <div class="composer-foot">
            <span v-if="store.error" class="err-text small">{{ store.error }}</span>
            <span class="grow"></span>
            <button class="primary" :disabled="store.busy" @click="sendAgent">发送</button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
