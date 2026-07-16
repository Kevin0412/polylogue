<script setup lang="ts">
import { computed, reactive, onMounted, watch } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';

const config = useConfigStore();
const models = computed(() => config.bundle?.models ?? []);
const channels = computed(() => config.bundle?.channels ?? []);
const experts = computed(() => config.bundle?.experts ?? []);
const saved = reactive({ ok: false });

// Dynamic settings bag — `any` keeps v-model bindings friction-free for a form
// whose fields mirror the backend CoordinatorSettings.
const form = reactive<Record<string, any>>({});
function loadForm(): void {
  Object.assign(form, config.bundle?.settings.coordinator ?? {});
}
onMounted(loadForm);
watch(() => config.bundle?.settings.coordinator, loadForm);

async function save(): Promise<void> {
  await api.updateSettings('coordinator', form);
  await config.load();
  saved.ok = true;
  setTimeout(() => (saved.ok = false), 1500);
}
const toggles = [
  ['firstRoundCallsAll', '首轮调用全部已选专家'],
  ['allowDirectAnswer', '允许协调者不调专家直接回答'],
  ['allowSpecializedRewrite', '允许按专家改写提示词'],
  ['requireVerbatimUserText', '要求逐字保留用户原话'],
  ['showPlanBeforeExecute', '执行前展示计划'],
  ['autoExecutePlan', '自动执行计划（关闭则需人工批准）'],
  ['familyDiversity', '优先保持家族多样性'],
  ['allowPremiumAuto', '允许自动调用贵价模型'],
] as const;
</script>

<template>
  <h3>调度（代理模式）</h3>
  <div class="row">
    <div style="flex: 1"><label>协调者专家席位（可选）</label><select v-model="form.coordinatorExpertId"><option :value="null">—</option><option v-for="e in experts" :key="e.id" :value="e.id">{{ e.label }}</option></select></div>
    <div style="flex: 1"><label>协调者模型</label><select v-model="form.coordinatorModelId"><option :value="null">—</option><option v-for="m in models" :key="m.id" :value="m.id">{{ m.label }}</option></select></div>
    <div style="flex: 1"><label>协调者渠道</label><select v-model="form.coordinatorChannelId"><option :value="null">（自动）</option><option v-for="c in channels" :key="c.id" :value="c.id">{{ c.label }}</option></select></div>
  </div>
  <div class="row">
    <div><label>最少专家数</label><input type="number" v-model.number="form.minExperts" /></div>
    <div><label>最多专家数</label><input type="number" v-model.number="form.maxExperts" /></div>
    <div><label>并发上限</label><input type="number" v-model.number="form.concurrencyLimit" /></div>
    <div><label>单轮预算 USD</label><input type="number" min="0" step="0.01" v-model.number="form.perRoundBudgetUsd" /></div>
  </div>
  <div style="margin-top: 8px">
    <label class="chip" v-for="[key, label] in toggles" :key="key" :class="{ on: form[key] }" @click="form[key] = !form[key]" style="margin: 2px 4px 2px 0; display: inline-flex">{{ label }}</label>
  </div>
  <div class="row" style="margin-top: 10px"><button class="primary" @click="save">保存</button><span v-if="saved.ok" class="badge ok">已保存</span></div>
</template>
