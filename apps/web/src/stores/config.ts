import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api } from '../api/client.ts';
import type { ConfigBundle, Expert, Family } from '../api/types.ts';

export const useConfigStore = defineStore('config', () => {
  const bundle = ref<ConfigBundle | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
      bundle.value = await api.config();
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err);
    } finally {
      loading.value = false;
    }
  }

  const experts = computed<Expert[]>(() => bundle.value?.experts ?? []);
  const enabledExperts = computed(() => experts.value.filter((e) => e.enabled));
  const families = computed<Family[]>(() => bundle.value?.families ?? []);
  const familyLabel = (id: string): string => families.value.find((f) => f.id === id)?.label ?? id;
  const expertLabel = (id: string): string => experts.value.find((e) => e.id === id)?.label ?? id;
  const modelLabel = (id: string | null): string => bundle.value?.models.find((m) => m.id === id)?.label ?? id ?? '—';
  const channelLabel = (id: string | null): string => bundle.value?.channels.find((c) => c.id === id)?.label ?? id ?? '—';

  return { bundle, loading, error, load, experts, enabledExperts, families, familyLabel, expertLabel, modelLabel, channelLabel };
});
