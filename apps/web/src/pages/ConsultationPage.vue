<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useConsultationsStore } from '../stores/consultations.ts';
import { modeLabel } from '../ui/labels.ts';
import ConsultationList from '../components/ConsultationList.vue';
import ExpertTabs from '../components/ExpertTabs.vue';
import ThreadView from '../components/ThreadView.vue';
import ThreadComposer from '../components/ThreadComposer.vue';
import CompareDrawer from '../components/CompareDrawer.vue';
import MoreDrawer from '../components/MoreDrawer.vue';
import ModelPicker from '../components/ModelPicker.vue';
import { api } from '../api/client.ts';

const props = defineProps<{ id: string }>();
const store = useConsultationsStore();

const activeId = ref('');
const compareOpen = ref(false);
const comparePreselect = ref<string | undefined>(undefined);
const compareRound = ref<string | undefined>(undefined);
const moreOpen = ref(false);
const addOpen = ref(false);
const addSelection = ref<string[]>([]);
const scroller = ref<HTMLElement | null>(null);

const detail = computed(() => store.detail);
const memberIds = computed(() => (detail.value?.experts ?? []).filter((e) => e.expert).map((e) => e.expert!.id));

const tabKey = (id: string): string => `polylogue.activeTab.${id}`;
const scrollKey = (): string => `polylogue.scroll.${props.id}.${activeId.value}`;

function pickDefaultTab(): string {
  const stored = localStorage.getItem(tabKey(props.id));
  if (stored && (stored === '__coordinator' || memberIds.value.includes(stored))) return stored;
  if (detail.value?.consultation.interactionMode === 'agent') return '__coordinator';
  return memberIds.value[0] ?? '';
}

async function restoreScroll(): Promise<void> {
  await nextTick();
  const el = scroller.value;
  if (!el) return;
  const saved = Number(sessionStorage.getItem(scrollKey()));
  el.scrollTop = Number.isFinite(saved) && saved > 0 ? saved : el.scrollHeight;
}

function onScroll(): void {
  const el = scroller.value;
  if (el) sessionStorage.setItem(scrollKey(), String(el.scrollTop));
}

function select(id: string): void {
  activeId.value = id;
  localStorage.setItem(tabKey(props.id), id);
  void restoreScroll();
}

async function load(id: string): Promise<void> {
  await store.open(id);
  activeId.value = pickDefaultTab();
  void restoreScroll();
}
onMounted(() => { void load(props.id); scheduleTitleGen(); });
watch(() => props.id, (id) => { titleGenDone.value = false; void load(id); scheduleTitleGen(); });
onUnmounted(() => store.close());

// New answers and live streams keep the reader anchored at the bottom when they were already there.
watch(() => {
  const ids = detail.value?.rounds.flatMap((r) => r.dispatches.map((d) => d.assistantMessage?.id ?? '')).join(',') ?? '';
  const liveLen = Object.values(store.live).reduce((sum, v) => sum + v.text.length + v.reasoning.length, 0);
  return `${ids}:${liveLen}`;
}, async () => {
  const el = scroller.value;
  if (!el) return;
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
  if (nearBottom) {
    await nextTick();
    el.scrollTop = el.scrollHeight;
  }
});

const titleGenDone = ref(false);

/** Generate title once the first model responds. Watcher + backup timer. */
let titleGenTimer: ReturnType<typeof setTimeout> | null = null;
watch(() => {
  if (!detail.value || titleGenDone.value) return null;
  for (const round of detail.value.rounds) {
    for (const d of round.dispatches) {
      if (d.assistantMessage?.content?.trim()) return d.assistantMessage.content;
    }
  }
  return null;
}, (content) => { if (content) doTitleGen(); });

// Backup: poll for first response after a delay, in case SSE missed it.
function scheduleTitleGen(): void {
  if (titleGenTimer) clearTimeout(titleGenTimer);
  titleGenTimer = setTimeout(() => { if (!titleGenDone.value) doTitleGen(); }, 3000);
}

async function doTitleGen(): Promise<void> {
  if (titleGenDone.value || !detail.value) return;
  // Check again that we actually have an assistant response.
  const hasReply = detail.value.rounds.some((r) =>
    r.dispatches.some((d) => d.assistantMessage?.content?.trim()),
  );
  if (!hasReply) { scheduleTitleGen(); return; }
  titleGenDone.value = true;
  if (titleGenTimer) { clearTimeout(titleGenTimer); titleGenTimer = null; }
  const current = detail.value.consultation.title;
  if (!current || current === '未命名对话' || /\d+ 个附件/.test(current) || current.length <= 3) {
    try {
      const res = await api.post<{ title: string }>(`/consultations/${detail.value.consultation.id}/generate-title`);
      if (res?.title) {
        detail.value.consultation.title = res.title;
        void store.loadList();
      }
    } catch { /* best effort */ }
  }
}
onUnmounted(() => { if (titleGenTimer) clearTimeout(titleGenTimer); });

function openCompare(preselect?: string, round?: string): void {
  comparePreselect.value = preselect;
  compareRound.value = round;
  compareOpen.value = true;
}
function jumpToThread(expertId: string): void {
  compareOpen.value = false;
  select(expertId);
}
function openAdd(): void {
  addSelection.value = [...memberIds.value];
  addOpen.value = true;
}
async function closeAdd(): Promise<void> {
  addOpen.value = false;
  const additions = addSelection.value.filter((id) => !memberIds.value.includes(id));
  if (additions.length > 0 && detail.value) {
    await store.run(() => api.addExperts(detail.value!.consultation.id, additions));
  }
}
</script>

<template>
  <div class="layout">
    <div class="col-left"><ConsultationList /></div>

    <div class="col-center" style="display: flex; flex-direction: column">
      <template v-if="detail">
        <div class="conversation" style="padding-bottom: 0; width: 100%">
          <div class="spread">
            <h3 style="margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ detail.consultation.title }}</h3>
            <span class="row" style="flex-wrap: nowrap">
              <span class="badge info">{{ modeLabel(detail.consultation.interactionMode) }}</span>
              <button class="small" @click="openCompare()">比较回答</button>
              <button class="small" @click="moreOpen = true">总结分析</button>
            </span>
          </div>
          <ExpertTabs :detail="detail" :active-id="activeId" @select="select" @add="openAdd" />
        </div>

        <div ref="scroller" style="flex: 1; overflow-y: auto" @scroll.passive="onScroll">
          <div class="conversation" style="padding-top: 8px">
            <ThreadView :detail="detail" :active-id="activeId" @compare="openCompare" />
          </div>
        </div>

        <ThreadComposer :detail="detail" :active-id="activeId" />
      </template>
      <div v-else class="pad muted">载入中…</div>
    </div>

    <CompareDrawer v-if="compareOpen && detail" :detail="detail" :preselect="comparePreselect" :round="compareRound" @close="compareOpen = false" @open="jumpToThread" />
    <MoreDrawer v-if="moreOpen && detail" :detail="detail" @close="moreOpen = false" />
    <ModelPicker v-if="addOpen" v-model="addSelection" title="添加模型到本对话" :locked="memberIds" @close="closeAdd" />
  </div>
</template>
