<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useConsultationsStore } from '../stores/consultations.ts';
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
      <div v-if="detail" style="flex: 1; overflow-y: auto" class="pad">
        <div class="spread">
          <h3 style="margin: 0">{{ detail.consultation.title }}</h3>
          <span class="badge info">{{ detail.consultation.interactionMode }}</span>
        </div>
        <div v-if="detail.consultation.sharedMaterial" class="small muted" style="margin: 4px 0">
          Shared material: {{ detail.consultation.sharedMaterial.length }} chars
        </div>
        <RoundView v-for="r in detail.rounds" :key="r.round.id" :round="r" :filter="filter" />
        <div v-if="detail.rounds.length === 0" class="muted pad">No rounds yet — send the first message below.</div>
      </div>
      <div v-else class="pad muted">Loading…</div>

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
