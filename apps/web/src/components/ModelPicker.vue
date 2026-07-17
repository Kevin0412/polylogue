<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
import { useConfigStore } from '../stores/config.ts';
import { api } from '../api/client.ts';

const props = defineProps<{ modelValue: string[]; title?: string; locked?: string[] }>();
const emit = defineEmits<{ 'update:modelValue': [string[]]; close: [] }>();
const config = useConfigStore();
const lockedSet = computed(() => new Set(props.locked ?? []));

const query = ref('');
const setName = ref('');
const saving = ref(false);
const usableOnly = ref(true);
// If no expert has a key at all, show everyone — otherwise the picker is empty.
watchEffect(() => { if (readyExpertIds.value.size === 0) usableOnly.value = false; });

const selected = computed(() => new Set(props.modelValue));

/** Experts whose first route hits an enabled channel with a present key. */
const readyExpertIds = computed(() => {
  const channels = new Map((config.bundle?.channels ?? []).map((c) => [c.id, c]));
  return new Set(
    config.enabledExperts
      .filter((e) => e.routes.some((r) => channels.get(r.channelId)?.secretPresent === true))
      .map((e) => e.id),
  );
});

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase();
  let list = config.enabledExperts.filter((e) =>
    !q || e.label.toLowerCase().includes(q) || config.familyLabel(e.familyId).toLowerCase().includes(q) || e.tags.some((t) => t.toLowerCase().includes(q)),
  );
  if (usableOnly.value) list = list.filter((e) => readyExpertIds.value.has(e.id));
  return list;
});

const originLabel: Record<string, string> = { domestic: '国内', overseas: '海外', other: '演示 / 其他' };
const groups = computed(() => {
  const families = new Map((config.bundle?.families ?? []).map((f) => [f.id, f]));
  const byOrigin = new Map<string, typeof filtered.value>();
  for (const expert of filtered.value) {
    const origin = families.get(expert.familyId)?.origin ?? 'other';
    byOrigin.set(origin, [...(byOrigin.get(origin) ?? []), expert]);
  }
  return ['domestic', 'overseas', 'other'].flatMap((origin) => {
    const experts = byOrigin.get(origin);
    return experts?.length ? [{ origin, label: originLabel[origin] ?? origin, experts }] : [];
  });
});

const sets = computed(() => config.bundle?.expertSets ?? []);

function toggle(id: string): void {
  if (lockedSet.value.has(id)) return; // already in the conversation — removal is not supported
  const next = new Set(selected.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  emit('update:modelValue', [...next]);
}
function applySet(ids: string[]): void {
  const valid = ids.filter((id) => config.enabledExperts.some((e) => e.id === id) && readyExpertIds.value.has(id));
  emit('update:modelValue', [...new Set([...props.locked ?? [], ...valid])]);
}
async function deleteSet(id: string): Promise<void> {
  await api.deleteExpertSet(id);
  await config.load();
}
function clear(): void {
  emit('update:modelValue', [...(props.locked ?? [])]);
}
function selectAllShown(): void {
  emit('update:modelValue', [...new Set([...props.modelValue, ...filtered.value.map((e) => e.id)])]);
}
async function saveAsSet(): Promise<void> {
  if (!setName.value.trim() || props.modelValue.length === 0) return;
  saving.value = true;
  try {
    await api.createExpertSet({
      key: `custom_${Date.now().toString(36)}`,
      label: setName.value.trim(),
      description: '自定义组合',
      expertIds: props.modelValue,
    });
    await config.load();
    setName.value = '';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="drawer-mask" @click="emit('close')"></div>
  <div class="drawer">
    <div class="spread">
      <h3>{{ title ?? '选择模型' }}</h3>
      <button class="ghost" @click="emit('close')">完成</button>
    </div>
    <input v-model="query" placeholder="搜索模型 / 厂商 / 标签…" />
    <div class="row small" style="margin: 6px 0">
      <span class="chip" :class="{ on: usableOnly }" @click="usableOnly = !usableOnly">只看可用</span>
      <span class="muted">{{ readyExpertIds.size }} 个可用 / {{ config.enabledExperts.length }} 个总计</span>
    </div>

    <div class="picker-group">
      <div class="head-line">常用组合</div>
      <div class="row">
        <span v-for="set in sets" :key="set.id" class="chip" style="position:relative" @click="applySet(set.expertIds)">
          {{ set.label }} · {{ set.expertIds.length }}
          <button v-if="!set.builtin" class="ghost small" style="margin-left:2px;padding:0 3px;color:var(--err)" @click.stop="deleteSet(set.id)">×</button>
        </span>
      </div>
    </div>

    <div class="row small" style="margin: 8px 0">
      <span class="muted">已选 {{ modelValue.length }} 个</span>
      <span class="grow"></span>
      <button class="ghost small" @click="selectAllShown">全选当前结果</button>
      <button class="ghost small" @click="clear">清空</button>
    </div>

    <div v-for="group in groups" :key="group.origin" class="picker-group">
      <div class="head-line">{{ group.label }}</div>
      <div class="row">
        <span
          v-for="expert in group.experts"
          :key="expert.id"
          class="chip"
          :class="{ on: selected.has(expert.id) }"
          :style="lockedSet.has(expert.id) ? 'opacity:.6;cursor:default' : ''"
          :title="lockedSet.has(expert.id) ? '已在对话中' : ''"
          @click="toggle(expert.id)"
        >{{ expert.label }}{{ lockedSet.has(expert.id) ? ' ✓' : '' }}</span>
      </div>
    </div>

    <div class="row" style="margin-top: 16px">
      <input v-model="setName" placeholder="保存当前选择为组合…" style="max-width: 240px" />
      <button class="small" :disabled="saving || !setName.trim() || modelValue.length === 0" @click="saveAsSet">存为组合</button>
    </div>
  </div>
</template>
