<script setup lang="ts">
import { onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConsultationsStore } from '../stores/consultations.ts';

const store = useConsultationsStore();
const route = useRoute();
const router = useRouter();

onMounted(() => {
  if (store.list.length === 0) void store.loadList();
});
</script>

<template>
  <div class="pad spread">
    <strong>Consultations</strong>
    <a href="#" class="small" @click.prevent="router.push('/')">+ New</a>
  </div>
  <div
    v-for="c in store.list"
    :key="c.id"
    class="list-item"
    :class="{ active: route.params.id === c.id }"
    @click="router.push(`/c/${c.id}`)"
  >
    <div class="title">{{ c.title }}</div>
    <div class="meta">{{ c.interactionMode }} · {{ new Date(c.updatedAt).toLocaleString() }}</div>
  </div>
  <div v-if="store.list.length === 0" class="pad muted small">No consultations yet.</div>
</template>
