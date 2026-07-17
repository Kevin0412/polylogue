<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';
import type { Channel } from '../../api/types.ts';
import { readinessDetailLabel, readinessLabel } from '../../ui/labels.ts';

const config = useConfigStore();
const query = ref('');
const stateFilter = ref<'all' | 'ready' | 'no_key' | 'disabled'>('all');
const channels = computed(() => {
  const q = query.value.trim().toLowerCase();
  return (config.bundle?.channels ?? []).filter((c) => {
    if (q && !`${c.label} ${c.adapterType} ${c.baseUrl ?? ''} ${c.secretRef ?? ''}`.toLowerCase().includes(q)) return false;
    if (stateFilter.value === 'ready') return c.readiness.status === 'ready';
    if (stateFilter.value === 'no_key') return Boolean(c.secretRef) && c.secretPresent !== true;
    if (stateFilter.value === 'disabled') return !c.enabled;
    return true;
  });
});
const adapters = computed(() => config.bundle?.adapters ?? []);
const adding = ref(false);
const busy = ref('');
const editingId = ref<string | null>(null);
const error = ref('');
const keyValue = ref('');
const editingChannel = computed(() => (config.bundle?.channels ?? []).find((c) => c.id === editingId.value) ?? null);
const capabilityKeys = ['text', 'images', 'streaming', 'usage', 'reasoning', 'systemRole', 'toolCalling'] as const;
const form = reactive({
  label: '', adapterType: 'openai_compatible', baseUrl: '', secretRef: '', cliBinary: '', cliArgs: '', priority: 0,
  capabilities: { text: true, images: false, streaming: true, usage: true, reasoning: false, systemRole: true, toolCalling: false } as Record<string, boolean>,
});

async function withReload(key: string, fn: () => Promise<unknown>): Promise<void> {
  busy.value = key;
  error.value = '';
  try {
    await fn();
    await config.load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = '';
  }
}
const test = (c: Channel) => withReload(c.id, () => api.testChannel(c.id));
const toggle = (c: Channel) => withReload(c.id, () => api.updateChannel(c.id, { enabled: !c.enabled }));
async function create(): Promise<void> {
  const input = {
    label: form.label, adapterType: form.adapterType, baseUrl: form.baseUrl || null, secretRef: form.secretRef || null,
    cliBinary: form.cliBinary || null, cliArgs: form.cliArgs.split(/\s+/).filter(Boolean), priority: form.priority,
    capabilities: form.capabilities,
  };
  await withReload(editingId.value ?? 'new', () => editingId.value ? api.updateChannel(editingId.value, input as Partial<Channel>) : api.createChannel(input as Partial<Channel>));
  cancelEdit();
}
const saveKey = () => withReload(editingId.value ?? '', async () => {
  await api.setChannelSecret(editingId.value!, keyValue.value);
  keyValue.value = '';
});
const clearKey = () => withReload(editingId.value ?? '', () => api.clearChannelSecret(editingId.value!));
function edit(channel: Channel): void {
  editingId.value = channel.id;
  adding.value = true;
  keyValue.value = '';
  Object.assign(form, {
    label: channel.label, adapterType: channel.adapterType, baseUrl: channel.baseUrl ?? '', secretRef: channel.secretRef ?? '',
    cliBinary: channel.cliBinary ?? '', cliArgs: channel.cliArgs.join(' '), priority: channel.priority,
  });
  Object.assign(form.capabilities, channel.capabilities);
}
function cancelEdit(): void {
  adding.value = false;
  editingId.value = null;
  form.label = '';
}
function readinessClass(s: string): string {
  return s === 'ready' ? 'ok' : s === 'degraded' ? 'warn' : s === 'unavailable' ? 'err' : '';
}
</script>

<template>
  <div class="spread"><h3>渠道</h3><button class="small" @click="adding ? cancelEdit() : adding = true">+ 新增渠道</button></div>
  <p class="muted small">点「编辑」即可直接粘贴 API Key（只写入本机 <span class="mono">config/secrets.local.json</span>，不入数据库、不回显、不随配置导出）；环境变量方式仍然可用。</p>
  <div class="row" style="margin-bottom: 8px">
    <input v-model="query" placeholder="搜索渠道 / 适配器 / 地址…" style="max-width: 280px" />
    <select v-model="stateFilter" style="max-width: 140px">
      <option value="all">全部状态</option>
      <option value="ready">就绪</option>
      <option value="no_key">缺密钥</option>
      <option value="disabled">已停用</option>
    </select>
    <span class="small muted">{{ channels.length }} 个</span>
  </div>

  <template v-if="adding"><div class="drawer-mask" @click="cancelEdit()"></div><div class="drawer">
    <div class="spread"><h3>{{ editingId ? '编辑渠道' : '新增渠道' }}</h3><button class="ghost" @click="cancelEdit()">关闭</button></div>
    <div class="row">
      <div style="flex: 1"><label>名称</label><input v-model="form.label" /></div>
      <div style="flex: 1"><label>适配器</label><select v-model="form.adapterType"><option v-for="a in adapters" :key="a" :value="a">{{ a }}</option></select></div>
    </div>
    <label>Base URL</label><input v-model="form.baseUrl" placeholder="https://api.example.com/v1" />
    <label>密钥引用（环境变量 / secrets 文件里的键名）</label><input v-model="form.secretRef" placeholder="MY_API_KEY" />
    <template v-if="editingId">
      <label>API Key</label>
      <div class="row">
        <input v-model="keyValue" type="password" autocomplete="off" placeholder="粘贴 API Key，保存后不可回看" style="flex: 1" />
        <button class="small" :disabled="!keyValue.trim() || busy === editingId" @click="saveKey">保存密钥</button>
        <button v-if="editingChannel?.secretPresent" class="small ghost" :disabled="busy === editingId" @click="clearKey">清除</button>
      </div>
      <p class="small muted" style="margin-top: 4px">
        <span class="badge" :class="editingChannel?.secretPresent ? 'ok' : 'warn'">{{ editingChannel?.secretPresent ? '已配置' : '缺失' }}</span>
        密钥只写入本机文件（权限 0600），界面永不回显。
      </p>
    </template>
    <div class="row">
      <div style="flex: 1"><label>CLI 程序</label><input v-model="form.cliBinary" placeholder="claude" /></div>
      <div style="flex: 2"><label>CLI 参数（空格分隔）</label><input v-model="form.cliArgs" /></div>
      <div><label>优先级</label><input type="number" v-model.number="form.priority" /></div>
    </div>
    <label>能力</label>
    <div class="row"><span v-for="key in capabilityKeys" :key="key" class="chip" :class="{ on: form.capabilities[key] }" @click="form.capabilities[key] = !form.capabilities[key]">{{ key }}</span></div>
    <button class="primary small" style="margin-top: 8px" :disabled="!form.label" @click="create">{{ editingId ? '保存渠道' : '创建' }}</button>
    <div v-if="error" class="err-text small" style="margin-top: 6px">{{ error }}</div>
  </div></template>
  <div v-if="error && !adding" class="err-text small">{{ error }}</div>

  <table class="table">
    <thead><tr><th>渠道</th><th>适配器</th><th>就绪状态</th><th>密钥</th><th>启用</th><th></th></tr></thead>
    <tbody>
      <tr v-for="c in channels" :key="c.id">
        <td>{{ c.label }}<div class="small muted mono">{{ c.baseUrl || c.cliBinary || '—' }}</div></td>
        <td class="small">{{ c.adapterType }}</td>
        <td>
          <span class="badge" :class="readinessClass(c.readiness.status)">{{ readinessLabel(c.readiness.status) }}</span>
          <div v-if="readinessDetailLabel(c.readiness.detail)" class="small muted">{{ readinessDetailLabel(c.readiness.detail) }}</div>
          <div v-if="c.readiness.lastError && !c.readiness.detail" class="small err-text">{{ c.readiness.lastError }}</div>
          <div v-if="c.readiness.checkedAt" class="small muted">检测于 {{ new Date(c.readiness.checkedAt).toLocaleTimeString() }}</div>
        </td>
        <td>
          <span v-if="c.secretRef" class="badge" :class="c.secretPresent ? 'ok' : 'warn'">{{ c.secretPresent ? '已配置' : '缺失' }}</span>
          <span v-else class="small muted">—</span>
          <button v-if="c.secretRef && c.secretPresent !== true" class="small" style="margin-left: 6px" @click="edit(c)">填入密钥</button>
        </td>
        <td><button class="small ghost" @click="toggle(c)">{{ c.enabled ? '停用' : '启用' }}</button></td>
        <td class="row">
          <button class="small" :disabled="busy === c.id" @click="test(c)">{{ busy === c.id ? '测试中…' : '测试' }}</button>
          <button class="small ghost" @click="edit(c)">编辑</button>
          <button class="small ghost" @click="withReload(c.id, () => api.deleteChannel(c.id))">删除</button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
