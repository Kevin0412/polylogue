<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useConfigStore } from '../stores/config.ts';
import ChannelsConfig from '../components/config/ChannelsConfig.vue';
import ModelsConfig from '../components/config/ModelsConfig.vue';
import ExpertsConfig from '../components/config/ExpertsConfig.vue';
import CoordinatorConfig from '../components/config/CoordinatorConfig.vue';
import PromptsConfig from '../components/config/PromptsConfig.vue';
import SettingsConfig from '../components/config/SettingsConfig.vue';

const config = useConfigStore();
const tab = ref<'channels' | 'models' | 'experts' | 'coordinator' | 'prompts' | 'settings'>('channels');
const tabs = [
  ['channels', 'Channels'],
  ['models', 'Models'],
  ['experts', 'Experts'],
  ['coordinator', 'Coordinator'],
  ['prompts', 'Prompts'],
  ['settings', 'Settings'],
] as const;

onMounted(() => {
  if (!config.bundle) void config.load();
});
</script>

<template>
  <div class="col-center" style="max-width: 1000px; margin: 0 auto">
    <div class="tabs">
      <button v-for="[key, label] in tabs" :key="key" :class="{ active: tab === key }" @click="tab = key">{{ label }}</button>
    </div>
    <div v-if="config.bundle" class="pad">
      <ChannelsConfig v-if="tab === 'channels'" />
      <ModelsConfig v-else-if="tab === 'models'" />
      <ExpertsConfig v-else-if="tab === 'experts'" />
      <CoordinatorConfig v-else-if="tab === 'coordinator'" />
      <PromptsConfig v-else-if="tab === 'prompts'" />
      <SettingsConfig v-else-if="tab === 'settings'" />
    </div>
    <div v-else class="pad muted">Loading config…</div>
  </div>
</template>
