<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { ConsultationDetail } from '../api/types.ts';
import { api } from '../api/client.ts';
import { useConsultationsStore } from '../stores/consultations.ts';

const props = defineProps<{ detail: ConsultationDetail; activeId: string }>();
const store = useConsultationsStore();

const text = ref('');
const scope = ref<'current' | 'all' | 'custom'>('current');
const custom = ref<Set<string>>(new Set());
const perExpert = ref(false);
const specialized = ref<Record<string, string>>({});
const attachedCount = ref(0); // files uploaded this session — counts toward sendable

const experts = computed(() => props.detail.experts.filter((e) => e.expert).map((e) => ({ id: e.expert!.id, label: e.expert!.label })));
const isCoordinator = computed(() => props.activeId === '__coordinator');
const activeLabel = computed(() => experts.value.find((e) => e.id === props.activeId)?.label ?? '');

watch(() => props.activeId, () => { if (scope.value === 'current') custom.value = new Set(); });

const targets = computed<string[]>(() => {
  if (scope.value === 'all') return experts.value.map((e) => e.id);
  if (scope.value === 'custom') return experts.value.filter((e) => custom.value.has(e.id)).map((e) => e.id);
  return experts.value.some((e) => e.id === props.activeId) ? [props.activeId] : [];
});

const targetText = computed(() => {
  if (isCoordinator.value) return '发送给协调者';
  const names = targets.value.map((id) => experts.value.find((e) => e.id === id)?.label ?? id);
  if (names.length === 0) return '请选择至少一个模型';
  if (names.length === 1) return `发送给 ${names[0]}`;
  return `发送给 ${names.slice(0, 3).join('、')}${names.length > 3 ? ` 等 ${names.length} 个模型` : ''}（各自独立对话，互不可见）`;
});

const canSend = computed(() => {
  const hasContent = text.value.trim().length > 0 || attachedCount.value > 0;
  if (isCoordinator.value) return hasContent;
  if (targets.value.length === 0) return false;
  if (perExpert.value && targets.value.length > 1) return targets.value.every((id) => specialized.value[id]?.trim());
  return hasContent;
});

function toggleCustom(id: string): void {
  const next = new Set(custom.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  custom.value = next;
}

async function addFiles(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const files = [...(input.files ?? [])];
  for (const file of files) {
    const kind = file.type.startsWith('image/') ? 'image' : 'text';
    const content = kind === 'text'
      ? await file.text()
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
          reader.onerror = () => reject(reader.error ?? new Error('读取失败'));
          reader.readAsDataURL(file);
        });
    await store.run(() => api.createAttachment(props.detail.consultation.id, {
      kind, name: file.name, mimeType: file.type || null, content, byteSize: file.size,
    }));
    attachedCount.value++;
  }
  input.value = '';
}

/** IME-safe Enter: confirming a Chinese composition must never fire a send. */
function onEnter(event: KeyboardEvent): void {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  send();
}

function send(): void {
  if (!canSend.value) return;
  const id = props.detail.consultation.id;
  const message = text.value || (attachedCount.value > 0 ? '请根据附件内容回答' : '');
  if (isCoordinator.value) {
    store.noteOutgoing(id, message, ['__coordinator']);
    store.send(() => api.agentRound(id, message));
  } else if (perExpert.value && targets.value.length > 1) {
    const dispatches = targets.value.map((expertId) => ({ expertId, prompt: specialized.value[expertId] }));
    store.send(() => api.manualRound(id, { strategy: 'specialized', dispatches }));
    specialized.value = {};
    perExpert.value = false;
  } else if (targets.value.length === 1) {
    const target = targets.value[0]!;
    store.noteOutgoing(id, message, [target]);
    store.send(() => api.askExpert(id, target, message));
  } else {
    const expertIds = [...targets.value];
    store.noteOutgoing(id, message, expertIds);
    store.send(() => api.broadcast(id, { prompt: message, expertIds, strategy: 'verbatim_broadcast' }));
  }
  text.value = '';
}
</script>

<template>
  <div class="composer">
    <div class="composer-inner">
      <div v-if="!isCoordinator" class="row" style="margin-bottom: 8px">
        <span class="small muted">发送给</span>
        <span class="pill" :class="{ active: scope === 'current' }" @click="scope = 'current'">当前 · {{ activeLabel }}</span>
        <span class="pill" :class="{ active: scope === 'all' }" @click="scope = 'all'">全部 {{ experts.length }} 个</span>
        <span class="pill" :class="{ active: scope === 'custom' }" @click="scope = 'custom'">自选…</span>
        <label v-if="targets.length > 1" class="chip" :class="{ on: perExpert }" @click="perExpert = !perExpert">分别编辑</label>
      </div>
      <div v-if="!isCoordinator && scope === 'custom'" class="row" style="margin-bottom: 8px">
        <span v-for="e in experts" :key="e.id" class="chip" :class="{ on: custom.has(e.id) }" @click="toggleCustom(e.id)">{{ e.label }}</span>
      </div>

      <template v-if="perExpert && !isCoordinator && targets.length > 1">
        <label v-for="id in targets" :key="id">
          {{ experts.find((e) => e.id === id)?.label }}
          <textarea v-model="specialized[id]" rows="2" :placeholder="`发给 ${experts.find((e) => e.id === id)?.label} 的内容`" />
        </label>
        <div class="row" style="margin-top: 8px">
          <span class="small muted">{{ targetText }}</span>
          <span class="grow"></span>
          <button class="primary" :disabled="!canSend" @click="send">发送</button>
        </div>
      </template>
      <div v-else class="composer-box">
        <textarea
          v-model="text"
          :placeholder="isCoordinator ? '向协调者提问…' : '继续提问…（Enter 发送，Shift+Enter 换行）'"
          rows="2"
          @keydown.enter.exact="onEnter"
        />
        <div class="composer-foot">
          <label class="button-like small" style="border: none; background: transparent; color: var(--muted)">
            附件<input type="file" multiple hidden accept="image/*,text/*,.md,.json,.csv" @change="addFiles" />
          </label>
          <span class="small muted">{{ targetText }}</span>
          <span v-if="store.error" class="err-text small">{{ store.error }}</span>
          <span class="grow"></span>
          <button class="primary" :disabled="!canSend" @click="send">发送</button>
        </div>
      </div>
    </div>
  </div>
</template>
