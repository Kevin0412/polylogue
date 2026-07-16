<script setup lang="ts">
import { computed } from 'vue';
import { renderMarkdown } from '../ui/markdown.ts';

const props = defineProps<{ text: string }>();
const html = computed(() => renderMarkdown(props.text));
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html — renderMarkdown escapes raw HTML -->
  <div class="md-content" v-html="html"></div>
</template>
