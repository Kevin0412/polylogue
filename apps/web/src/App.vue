<script setup lang="ts">
import { onMounted } from 'vue';
import { RouterView, RouterLink, useRoute } from 'vue-router';
import { useConfigStore } from './stores/config.ts';

const config = useConfigStore();
const route = useRoute();
onMounted(() => config.load());
</script>

<template>
  <div class="app">
    <div class="topbar">
      <span class="brand">Polylogue</span>
      <nav>
        <RouterLink to="/" :class="{ active: route.name === 'consultations' || route.name === 'consultation' }">Consultations</RouterLink>
        <RouterLink to="/config" :class="{ active: route.name === 'config' }">Config</RouterLink>
      </nav>
      <span class="grow"></span>
      <span class="small muted" v-if="config.bundle">
        {{ config.enabledExperts.length }} experts · {{ config.bundle.channels.length }} channels
      </span>
    </div>
    <RouterView />
  </div>
</template>
