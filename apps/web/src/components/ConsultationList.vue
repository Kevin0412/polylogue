<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConsultationsStore } from '../stores/consultations.ts';
import { modeLabel } from '../ui/labels.ts';

const store = useConsultationsStore();
const route = useRoute();
const router = useRouter();
const query = ref('');

onMounted(() => {
  if (store.list.length === 0) void store.loadList();
});

const shown = computed(() => {
  const q = query.value.trim().toLowerCase();
  return q ? store.list.filter((c) => c.title.toLowerCase().includes(q)) : store.list;
});
</script>

<template>
  <div class="pad spread" style="padding: 8px 10px">
    <strong>对话</strong>
    <a href="#" class="small" @click.prevent="router.push('/')">+ 新建</a>
  </div>
  <div style="padding: 0 8px 6px">
    <input v-model="query" placeholder="搜索…" />
  </div>
  <div
    v-for="c in shown"
    :key="c.id"
    class="list-item"
    :class="{ active: route.params.id === c.id }"
    @click="router.push(`/c/${c.id}`)"
  >
    <div class="title">{{ c.title }}</div>
    <div class="meta">{{ modeLabel(c.interactionMode) }} · {{ new Date(c.updatedAt).toLocaleString() }}</div>
  </div>
  <div v-if="shown.length === 0" class="pad muted small">{{ store.list.length === 0 ? '还没有对话。' : '没有匹配的对话。' }}</div>
</template>
