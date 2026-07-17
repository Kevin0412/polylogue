<script setup lang="ts">
import { computed } from 'vue';
import type { Artifact } from '../api/types.ts';
import { analysisFieldLabel, artifactLabel } from '../ui/labels.ts';
import { useConfigStore } from '../stores/config.ts';
import MarkdownContent from './MarkdownContent.vue';

const props = defineProps<{ artifact: Artifact; open?: boolean }>();
const config = useConfigStore();

type Section = { label: string; lines: string[] };

function lineOf(item: unknown): string {
  if (typeof item === 'string') return item;
  if (item && typeof item === 'object') {
    const record = item as Record<string, unknown>;
    if (typeof record.claim === 'string') {
      const parts = [`**${record.claim}**`];
      for (const key of ['supportingExperts', 'opposingExperts', 'material', 'responseRefs', 'toVerify']) {
        const value = record[key];
        if (Array.isArray(value) && value.length > 0) parts.push(`${analysisFieldLabel(key)}：${value.map((v) => config.expertLabel(String(v))).join('、')}`);
      }
      if (typeof record.confidence === 'string' && record.confidence) parts.push(`${analysisFieldLabel('confidence')}：${record.confidence}`);
      return parts.join(' ｜ ');
    }
    return Object.entries(record)
      .filter(([, value]) => value != null && String(value).length > 0)
      .map(([key, value]) => `${analysisFieldLabel(key)}：${Array.isArray(value) ? value.join('；') : String(value)}`)
      .join(' ｜ ');
  }
  return String(item);
}

const sections = computed<Section[]>(() => {
  const value = props.artifact.structuredResult;
  if (!value || typeof value !== 'object') return [];
  const out: Section[] = [];
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (raw == null) continue;
    if (Array.isArray(raw)) {
      if (raw.length > 0) out.push({ label: analysisFieldLabel(key), lines: raw.map(lineOf) });
    } else if (typeof raw === 'object') {
      const lines = Object.entries(raw as Record<string, unknown>).map(
        ([innerKey, innerValue]) => `${config.expertLabel(analysisFieldLabel(innerKey))}：${typeof innerValue === 'string' ? innerValue : lineOf(innerValue)}`,
      );
      if (lines.length > 0) out.push({ label: analysisFieldLabel(key), lines });
    } else if (String(raw).trim().length > 0) {
      out.push({ label: analysisFieldLabel(key), lines: [String(raw)] });
    }
  }
  return out;
});
</script>

<template>
  <div class="card">
    <details :open="open">
      <summary class="head">
        <span class="badge info">{{ artifactLabel(artifact.type) }}</span>
        <span class="small muted">{{ new Date(artifact.createdAt).toLocaleString() }}<template v-if="artifact.generatorModelId"> · 由 {{ config.modelLabel(artifact.generatorModelId) }} 生成</template></span>
      </summary>
      <div class="body">
        <template v-if="sections.length">
          <div v-for="section in sections" :key="section.label" style="margin-bottom: 8px">
            <div class="small muted" style="margin-bottom: 2px">{{ section.label }}</div>
            <div v-for="(line, i) in section.lines" :key="i" class="small" style="padding: 1px 0">
              <MarkdownContent v-if="line.includes('**')" :text="'· ' + line" />
              <template v-else>· {{ line }}</template>
            </div>
          </div>
          <details>
            <summary class="small muted" style="cursor: pointer">原始输出</summary>
            <MarkdownContent :text="artifact.rawResult" />
          </details>
        </template>
        <MarkdownContent v-else :text="artifact.rawResult" />
      </div>
    </details>
  </div>
</template>
