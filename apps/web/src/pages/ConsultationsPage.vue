<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api/client.ts';
import { useConfigStore } from '../stores/config.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import ConsultationList from '../components/ConsultationList.vue';
import ModelPicker from '../components/ModelPicker.vue';
import { resizeImage } from '../ui/image-resize.ts';

const LAST_EXPERTS_KEY = 'polylogue.lastExperts';

const router = useRouter();
const config = useConfigStore();
const store = useConsultationsStore();

const question = ref('');
const selected = ref<string[]>([]);
const pickerOpen = ref(false);
const sending = ref(false);
const error = ref('');
type PendingAttachment = { kind: 'text' | 'image'; name: string; mimeType: string | null; content: string; byteSize: number };
const attachments = ref<PendingAttachment[]>([]);

const advanced = reactive({
  title: '',
  mode: 'manual' as 'manual' | 'agent',
  sharedMaterial: '',
  premiumEnabled: false,
  perRoundBudgetUsd: null as number | null,
});

/** Experts whose first route hits an enabled channel with a present key (usable now). */
function readyExperts(): string[] {
  const bundle = config.bundle;
  if (!bundle) return [];
  const channels = new Map(bundle.channels.map((c) => [c.id, c]));
  return bundle.experts
    .filter((expert) => expert.enabled && expert.routes.some((route) => {
      const channel = channels.get(route.channelId);
      return channel?.enabled && channel.secretPresent === true;
    }))
    .map((expert) => expert.id);
}

function defaultSelection(): string[] {
  const ready = readyExperts();
  // Saved experts, but only the ones that still have a working key.
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_EXPERTS_KEY) ?? '[]') as string[];
    const valid = saved.filter((id) => ready.includes(id));
    if (valid.length > 0) return valid;
  } catch { /* first run */ }
  if (ready.length > 0) return ready.slice(0, 6);
  const demo = config.bundle?.expertSets.find((s) => s.key === 'fake_demo');
  return demo?.expertIds ?? [];
}

onMounted(async () => {
  void store.loadList();
  if (!config.bundle) await config.load();
  selected.value = defaultSelection();
});

const selectedLabels = computed(() =>
  selected.value.map((id) => config.enabledExperts.find((e) => e.id === id)?.label ?? id),
);

async function addFiles(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  for (const file of [...(input.files ?? [])]) {
    const kind = file.type.startsWith('image/') ? 'image' : 'text';
    if (kind === 'image') {
      const resized = await resizeImage(file);
      attachments.value = [...attachments.value, { kind, name: file.name, mimeType: resized.mimeType, content: resized.content, byteSize: resized.byteSize }];
    } else {
      const content = await file.text();
      attachments.value = [...attachments.value, { kind, name: file.name, mimeType: file.type || null, content, byteSize: file.size }];
    }
  }
  input.value = '';
}

const canSend = computed(() => (question.value.trim().length > 0 || attachments.value.length > 0) && selected.value.length > 0 && !sending.value);

async function send(): Promise<void> {
  if (!canSend.value) return;
  sending.value = true;
  error.value = '';
  try {
    const firstLine = question.value.trim().split('\n')[0] ?? '';
    const attachNames = attachments.value.map((a) => a.name.replace(/\.[^.]+$/, '')).join('、');
    const title = advanced.title.trim()
      || (firstLine.length > 32 ? `${firstLine.slice(0, 32)}…` : firstLine)
      || (attachNames.length > 32 ? `${attachNames.slice(0, 32)}…` : attachNames)
      || (attachments.value.length > 0 ? `${attachments.value.length} 个附件` : '未命名对话');
    const created = await api.createConsultation({
      title,
      interactionMode: advanced.mode,
      expertIds: selected.value,
      originPrompt: question.value,
      sharedMaterial: advanced.sharedMaterial || undefined,
      premiumEnabled: advanced.premiumEnabled,
      perRoundBudgetUsd: advanced.perRoundBudgetUsd ?? null,
    });
    for (const attachment of attachments.value) await api.createAttachment(created.id, attachment);
    // Fire the round and navigate immediately — models can take tens of seconds,
    // and the thread page shows live progress over SSE.
    const message = question.value;
    const reportError = (err: unknown): void => {
      store.error = err instanceof Error ? err.message : String(err);
    };
    if (advanced.mode === 'agent') {
      store.noteOutgoing(created.id, message, ['__coordinator']);
      void api.agentRound(created.id, message).catch(reportError);
    } else {
      store.noteOutgoing(created.id, message, [...selected.value]);
      void api.broadcast(created.id, {
        prompt: message,
        expertIds: selected.value,
        strategy: selected.value.length === 1 ? 'single' : 'verbatim_broadcast',
      }).catch(reportError);
    }
    localStorage.setItem(LAST_EXPERTS_KEY, JSON.stringify(selected.value));
    await router.push(`/c/${created.id}`);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <div class="layout">
    <div class="col-left"><ConsultationList /></div>
    <div class="col-center">
      <div class="conversation" style="padding-top:24px;width:100%">
        <h2>你想同时问这些模型什么？</h2>
        <textarea
          v-model="question"
          placeholder="输入问题，可直接粘贴长文本…（Ctrl+Enter 发送）"
          style="min-height:96px;font-size:15px"
          @keydown.ctrl.enter.prevent="send"
        />

        <div class="row" style="margin-top: 12px">
          <span class="small muted">已选择：</span>
          <strong class="small">{{ selectedLabels.slice(0, 5).join(' / ') || '（未选）' }}<template v-if="selectedLabels.length > 5"> 等 {{ selectedLabels.length }} 个</template></strong>
          <button class="ghost small" @click="pickerOpen = true">修改</button>
        </div>

        <div class="row" style="margin-top: 10px">
          <label class="button-like small">
            附件<input type="file" multiple hidden accept="image/*,text/*,.md,.json,.csv" @change="addFiles" />
          </label>
          <span v-for="(a, i) in attachments" :key="`${a.name}-${i}`" class="chip on">
            {{ a.name }}
            <button class="ghost small" @click="attachments.splice(i, 1)">×</button>
          </span>
          <span class="grow"></span>
          <button class="primary" :disabled="!canSend" @click="send">
            {{ advanced.mode === 'agent' ? '交给协调者' : `发送给 ${selected.length} 个模型` }}
          </button>
        </div>
        <div v-if="error" class="err-text small" style="margin-top: 8px">{{ error }}</div>
        <div v-if="selected.length > 1 && advanced.mode === 'manual'" class="small muted" style="margin-top: 8px">
          同一问题会分别进入 {{ selected.length }} 个独立对话，各模型互不可见。
        </div>

        <details style="margin-top: 22px">
          <summary class="small muted" style="cursor: pointer">高级设置（标题 / 共享材料 / 代理模式 / 预算）</summary>
          <label>标题（默认取问题首行）</label>
          <input v-model="advanced.title" placeholder="自动生成" />
          <label>共享材料（所有模型都会读到的长文本）</label>
          <textarea v-model="advanced.sharedMaterial" rows="5" placeholder="文章 / 方案 / 代码…" />
          <label>模式</label>
          <div class="row">
            <span class="pill" :class="{ active: advanced.mode === 'manual' }" @click="advanced.mode = 'manual'">手动（默认）· 你决定问谁</span>
            <span class="pill" :class="{ active: advanced.mode === 'agent' }" @click="advanced.mode = 'agent'">代理 · 协调者代为规划</span>
          </div>
          <label>成本</label>
          <div class="row">
            <span class="chip" :class="{ on: advanced.premiumEnabled }" @click="advanced.premiumEnabled = !advanced.premiumEnabled">允许贵价路由</span>
            <input type="number" min="0" step="0.01" v-model.number="advanced.perRoundBudgetUsd" placeholder="单轮预算 USD（可选）" style="max-width: 190px" />
          </div>
        </details>
      </div>
    </div>

    <ModelPicker v-if="pickerOpen" v-model="selected" @close="pickerOpen = false" />
  </div>
</template>
