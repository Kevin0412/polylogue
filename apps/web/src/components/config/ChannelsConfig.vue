<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { api } from '../../api/client.ts';
import { useConfigStore } from '../../stores/config.ts';
import type { Channel } from '../../api/types.ts';

const config = useConfigStore();
const channels = computed(() => config.bundle?.channels ?? []);
const adapters = computed(() => config.bundle?.adapters ?? []);
const adding = ref(false);
const busy = ref('');
const editingId = ref<string | null>(null);
const error = ref('');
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
function edit(channel: Channel): void {
  editingId.value = channel.id;
  adding.value = true;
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
  <div class="spread"><h3>Channels</h3><button class="small" @click="adding ? cancelEdit() : adding = true">{{ adding ? 'Close editor' : '+ Add channel' }}</button></div>
  <p class="muted small">API keys live in env vars or <span class="mono">config/secrets.local.json</span> and are referenced by name — never stored here.</p>

  <div v-if="adding" class="card"><div class="body" style="border-top: none">
    <div class="row">
      <div style="flex: 1"><label>Label</label><input v-model="form.label" /></div>
      <div style="flex: 1"><label>Adapter</label><select v-model="form.adapterType"><option v-for="a in adapters" :key="a" :value="a">{{ a }}</option></select></div>
    </div>
    <label>Base URL</label><input v-model="form.baseUrl" placeholder="https://api.example.com/v1" />
    <label>Secret reference (env var / secrets key)</label><input v-model="form.secretRef" placeholder="MY_API_KEY" />
    <div class="row">
      <div style="flex: 1"><label>CLI binary</label><input v-model="form.cliBinary" placeholder="claude" /></div>
      <div style="flex: 2"><label>CLI arguments (space separated)</label><input v-model="form.cliArgs" /></div>
      <div><label>Priority</label><input type="number" v-model.number="form.priority" /></div>
    </div>
    <label>Capabilities</label>
    <div class="row"><span v-for="key in capabilityKeys" :key="key" class="chip" :class="{ on: form.capabilities[key] }" @click="form.capabilities[key] = !form.capabilities[key]">{{ key }}</span></div>
    <button class="primary small" style="margin-top: 8px" :disabled="!form.label" @click="create">{{ editingId ? 'Save channel' : 'Create' }}</button>
  </div></div>
  <div v-if="error" class="err-text small">{{ error }}</div>

  <table class="table">
    <thead><tr><th>Channel</th><th>Adapter</th><th>Readiness</th><th>Secret</th><th>Enabled</th><th></th></tr></thead>
    <tbody>
      <tr v-for="c in channels" :key="c.id">
        <td>{{ c.label }}<div class="small muted mono">{{ c.baseUrl || c.cliBinary || '—' }}</div></td>
        <td class="small">{{ c.adapterType }}</td>
        <td><span class="badge" :class="readinessClass(c.readiness.status)">{{ c.readiness.status }}</span><div v-if="c.readiness.lastError" class="small err-text">{{ c.readiness.lastError }}</div></td>
        <td><span v-if="c.secretRef" class="badge" :class="c.secretPresent ? 'ok' : 'warn'">{{ c.secretPresent ? 'present' : 'missing' }}</span><span v-else class="small muted">—</span></td>
        <td><button class="small ghost" @click="toggle(c)">{{ c.enabled ? 'on' : 'off' }}</button></td>
        <td class="row">
          <button class="small" :disabled="busy === c.id" @click="test(c)">Test</button>
          <button class="small ghost" @click="edit(c)">Edit</button>
          <button class="small ghost" @click="withReload(c.id, () => api.deleteChannel(c.id))">Delete</button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
