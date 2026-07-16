<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';

const config = useConfigStore();
const prompts = computed(() => config.bundle?.prompts ?? []);
const selectedKey = ref('');
const content = ref('');
const notes = ref('');

const selected = computed(() => prompts.value.find((p) => p.template.key === selectedKey.value) ?? prompts.value[0]);
watch(
  selected,
  (p) => {
    if (p) {
      selectedKey.value = p.template.key;
      content.value = p.activeVersion?.content ?? '';
    }
  },
  { immediate: true },
);

async function save(): Promise<void> {
  if (!selected.value) return;
  await api.savePromptVersion(selected.value.template.id, content.value, notes.value || undefined);
  notes.value = '';
  await config.load();
}
async function restore(): Promise<void> {
  if (!selected.value) return;
  await api.restorePrompt(selected.value.template.key);
  await config.load();
}
</script>

<template>
  <h3>Prompt templates</h3>
  <p class="muted small">Every internal prompt is versioned. Each call records the version used. Restore returns to the shipped default.</p>
  <div class="row">
    <select v-model="selectedKey" style="max-width: 320px">
      <option v-for="p in prompts" :key="p.template.id" :value="p.template.key">{{ p.template.label }}</option>
    </select>
    <span v-if="selected" class="small muted">{{ selected.versions.length }} version(s) · active v{{ selected.activeVersion?.version }}</span>
  </div>
  <p v-if="selected" class="small muted">{{ selected.template.description }}</p>
  <textarea v-model="content" rows="16" class="mono" />
  <div class="row" style="margin-top: 8px">
    <input v-model="notes" placeholder="version notes (optional)" style="max-width: 300px" />
    <button class="primary" @click="save">Save as new version</button>
    <button class="ghost" @click="restore">Restore default</button>
  </div>
</template>
