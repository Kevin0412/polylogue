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
      title: form.title || 'Untitled consultation',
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
    <div class="col-center pad">
      <h2>New consultation</h2>
      <p class="muted small">Convene a panel of models on a valuable question. Pick a mode and an expert set.</p>

      <label>Title</label>
      <input v-model="form.title" placeholder="e.g. Reading of chapter 3" />

      <label>Mode</label>
      <div class="row">
        <span class="pill" :class="{ active: form.interactionMode === 'manual' }" @click="form.interactionMode = 'manual'">Manual — you drive</span>
        <span class="pill" :class="{ active: form.interactionMode === 'agent' }" @click="form.interactionMode = 'agent'">Agent — a coordinator drives</span>
      </div>

      <label>Expert set</label>
      <select v-model="form.expertSet">
        <option value="">(choose experts later)</option>
        <option v-for="s in sets" :key="s.id" :value="s.key">{{ s.label }} — {{ s.expertIds.length }} experts</option>
      </select>
      <div v-if="!form.expertSet" class="row" style="margin-top: 6px">
        <span
          v-for="expert in config.enabledExperts"
          :key="expert.id"
          class="chip"
          :class="{ on: selectedExperts.has(expert.id) }"
          @click="toggleExpert(expert.id)"
        >{{ expert.label }}</span>
      </div>

      <label>Shared material (optional, long text)</label>
      <textarea v-model="form.sharedMaterial" placeholder="Paste the article / spec / code under review…" rows="6" />

      <label>Origin prompt (optional)</label>
      <textarea v-model="form.originPrompt" placeholder="The core question" rows="2" />

      <label>Attachments (images and text files, optional)</label>
      <input type="file" multiple accept="image/*,text/*,.md,.json,.csv" @change="addFiles" />
      <div class="row" style="margin-top: 5px">
        <span v-for="(a, index) in attachments" :key="`${a.name}-${index}`" class="chip on">
          {{ a.name }} · {{ Math.ceil(a.byteSize / 1024) }} KiB
          <button class="ghost small" @click="attachments.splice(index, 1)">×</button>
        </span>
      </div>

      <label>Budget and premium policy</label>
      <div class="row">
        <span class="chip" :class="{ on: form.premiumEnabled }" @click="form.premiumEnabled = !form.premiumEnabled">Premium routes for this consultation</span>
        <input type="number" min="0" step="0.01" v-model.number="form.perRoundBudgetUsd" placeholder="Per-round USD (optional)" style="max-width: 190px" />
        <input type="number" min="0" step="0.01" v-model.number="form.perConsultationBudgetUsd" placeholder="Consultation USD (optional)" style="max-width: 210px" />
      </div>

      <div class="row" style="margin-top: 12px">
        <button class="primary" :disabled="form.creating" @click="create">Create consultation</button>
        <span v-if="form.error" class="err-text small">{{ form.error }}</span>
      </div>
    </div>
  </div>
</template>
