<script setup lang="ts">
import { onMounted, reactive, computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api/client.ts';
import { useConfigStore } from '../stores/config.ts';
import { useConsultationsStore } from '../stores/consultations.ts';
import ConsultationList from '../components/ConsultationList.vue';

const router = useRouter();
const config = useConfigStore();
const store = useConsultationsStore();

const form = reactive({
  title: '',
  interactionMode: 'manual' as 'manual' | 'agent',
  expertSet: '',
  sharedMaterial: '',
  originPrompt: '',
  premiumEnabled: false,
  perRoundBudgetUsd: null as number | null,
  perConsultationBudgetUsd: null as number | null,
  creating: false,
  error: '' as string,
});

const sets = computed(() => config.bundle?.expertSets ?? []);
const selectedExperts = ref<Set<string>>(new Set());
type PendingAttachment = { kind: 'text' | 'image' | 'file'; name: string; mimeType: string | null; content: string; byteSize: number };
const attachments = ref<PendingAttachment[]>([]);

function toggleExpert(id: string): void {
  const next = new Set(selectedExperts.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selectedExperts.value = next;
  form.expertSet = '';
}

async function addFiles(event: Event): Promise<void> {
  const files = [...((event.target as HTMLInputElement).files ?? [])];
  const loaded = await Promise.all(files.map(async (file): Promise<PendingAttachment> => {
    const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('text/') ? 'text' : 'file';
    const content = kind === 'text' ? await file.text() : await fileToBase64(file);
    return { kind, name: file.name, mimeType: file.type || null, content, byteSize: file.size };
  }));
  attachments.value = [...attachments.value, ...loaded];
  (event.target as HTMLInputElement).value = '';
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

onMounted(() => {
  void store.loadList();
  if (!config.bundle) void config.load();
});

async function create(): Promise<void> {
  form.creating = true;
  form.error = '';
  try {
    const created = await api.createConsultation({
      title: form.title || '未命名会诊',
      interactionMode: form.interactionMode,
      expertSet: form.expertSet || undefined,
      expertIds: form.expertSet ? undefined : [...selectedExperts.value],
      sharedMaterial: form.sharedMaterial || undefined,
      originPrompt: form.originPrompt || undefined,
      premiumEnabled: form.premiumEnabled,
      perRoundBudgetUsd: finiteBudget(form.perRoundBudgetUsd),
      perConsultationBudgetUsd: finiteBudget(form.perConsultationBudgetUsd),
    });
    for (const attachment of attachments.value) {
      await api.createAttachment(created.id, attachment);
    }
    await router.push(`/c/${created.id}`);
  } catch (err) {
    form.error = err instanceof Error ? err.message : String(err);
  } finally {
    form.creating = false;
  }
}

function finiteBudget(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
</script>

<template>
  <div class="layout">
    <div class="col-left">
      <ConsultationList />
    </div>
    <div class="col-center">
      <div class="narrow">
        <h2 style="margin-top: 0">新建会诊</h2>
        <p class="muted small">把一个值得深究的问题交给一组模型，逐一比较它们的回答。</p>

        <label>标题</label>
        <input v-model="form.title" placeholder="例如：第三章文本细读" />

        <label>模式</label>
        <div class="row">
          <span class="pill" :class="{ active: form.interactionMode === 'manual' }" @click="form.interactionMode = 'manual'">手动 · 由你主持</span>
          <span class="pill" :class="{ active: form.interactionMode === 'agent' }" @click="form.interactionMode = 'agent'">代理 · 调度模型主持</span>
        </div>

        <label>专家集合</label>
        <select v-model="form.expertSet">
          <option value="">（手动挑选专家）</option>
          <option v-for="s in sets" :key="s.id" :value="s.key">{{ s.label }} — {{ s.expertIds.length }} 位专家</option>
        </select>
        <div v-if="!form.expertSet" class="row" style="margin-top: 8px">
          <span
            v-for="expert in config.enabledExperts"
            :key="expert.id"
            class="chip"
            :class="{ on: selectedExperts.has(expert.id) }"
            @click="toggleExpert(expert.id)"
          >{{ expert.label }}</span>
        </div>

        <label>共享材料（可选，支持长文本）</label>
        <textarea v-model="form.sharedMaterial" placeholder="粘贴要评审的文章 / 方案 / 代码…" rows="6" />

        <label>核心问题（可选）</label>
        <textarea v-model="form.originPrompt" placeholder="你最想问的问题" rows="2" />

        <label>附件（图片与文本文件，可选）</label>
        <input type="file" multiple accept="image/*,text/*,.md,.json,.csv" @change="addFiles" />
        <div class="row" style="margin-top: 6px">
          <span v-for="(a, index) in attachments" :key="`${a.name}-${index}`" class="chip on">
            {{ a.name }} · {{ Math.ceil(a.byteSize / 1024) }} KiB
            <button class="ghost small" @click="attachments.splice(index, 1)">×</button>
          </span>
        </div>

        <label>预算与贵价路由</label>
        <div class="row">
          <span class="chip" :class="{ on: form.premiumEnabled }" @click="form.premiumEnabled = !form.premiumEnabled">本次会诊允许贵价路由</span>
          <input type="number" min="0" step="0.01" v-model.number="form.perRoundBudgetUsd" placeholder="单轮预算 USD（可选）" style="max-width: 180px" />
          <input type="number" min="0" step="0.01" v-model.number="form.perConsultationBudgetUsd" placeholder="整场预算 USD（可选）" style="max-width: 180px" />
        </div>

        <div class="row" style="margin-top: 18px">
          <button class="primary" :disabled="form.creating" @click="create">创建会诊</button>
          <span v-if="form.error" class="err-text small">{{ form.error }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
