<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useConsultationsStore } from '../stores/consultations.ts';
import { modeLabel } from '../ui/labels.ts';
import ConsultationList from '../components/ConsultationList.vue';
import RoundView from '../components/RoundView.vue';
import Composer from '../components/Composer.vue';
import ExpertRoster from '../components/ExpertRoster.vue';
import AnalysisPanel from '../components/AnalysisPanel.vue';

const props = defineProps<{ id: string }>();
const store = useConsultationsStore();
const filter = ref<'all' | 'failed' | 'manual'>('all');

const detail = computed(() => store.detail);
const experts = computed(() =>
  (detail.value?.experts ?? [])
    .filter((e) => e.expert)
    .map((e) => ({ id: e.expert!.id, label: e.expert!.label })),
);
const lastPrompt = computed(() => {
  const rounds = detail.value?.rounds ?? [];
  return rounds.at(-1)?.humanMessage?.content ?? '';
});

function load(id: string): void {
  void store.open(id);
}
onMounted(() => load(props.id));
watch(() => props.id, (id) => load(id));
onUnmounted(() => store.close());
</script>

<template>
  <div class="layout">
    <div class="col-left"><ConsultationList /></div>

    <div class="col-center" style="display: flex; flex-direction: column">
      <div v-if="detail" style="flex: 1; overflow-y: auto">
        <div class="conversation">
          <div class="spread">
            <h3 style="margin: 0">{{ detail.consultation.title }}</h3>
            <span class="badge info">{{ modeLabel(detail.consultation.interactionMode) }}</span>
          </div>
          <div v-if="detail.consultation.sharedMaterial" class="small muted" style="margin: 4px 0">
            共享材料 {{ detail.consultation.sharedMaterial.length }} 字
          </div>
          <RoundView v-for="r in detail.rounds" :key="r.round.id" :round="r" :filter="filter" />
          <div v-if="detail.rounds.length === 0" class="muted" style="margin-top: 32px; text-align: center">
            还没有轮次——在下方发出第一条消息。
          </div>
        </div>
      </div>
      <div v-else class="pad muted">载入中…</div>

      <Composer
        v-if="detail"
        :consultation-id="detail.consultation.id"
        :mode="detail.consultation.interactionMode"
        :experts="experts"
        :last-prompt="lastPrompt"
      />
    </div>

    <div class="col-right" v-if="detail">
      <ExpertRoster :detail="detail" v-model="filter" />
      <AnalysisPanel :detail="detail" />
    </div>
  </div>
</template>
