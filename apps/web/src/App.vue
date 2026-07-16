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
        <RouterLink to="/" :class="{ active: route.name === 'consultations' || route.name === 'consultation' }">会诊</RouterLink>
        <RouterLink to="/config" :class="{ active: route.name === 'config' }">配置</RouterLink>
      </nav>
      <span class="grow"></span>
      <span class="small muted" v-if="config.bundle">
        {{ config.enabledExperts.length }} 位专家 · {{ config.bundle.channels.length }} 个渠道
      </span>
    </div>
    <RouterView />
  </div>
</template>
