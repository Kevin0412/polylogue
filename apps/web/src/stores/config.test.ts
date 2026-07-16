import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useConfigStore } from './config.ts';

const bundle = {
  settings: { coordinator: {}, analysis: {}, general: {} },
  families: [{ id: 'f1', key: 'k', label: 'Fam', origin: 'other', sortOrder: 0 }],
  models: [],
  channels: [],
  experts: [
    { id: 'e1', label: 'E1', familyId: 'f1', description: '', tags: [], enabled: true, systemPrompt: null, systemPromptEnabled: false, routes: [], defaultParticipation: true, premium: false },
    { id: 'e2', label: 'E2', familyId: 'f1', description: '', tags: [], enabled: false, systemPrompt: null, systemPromptEnabled: false, routes: [], defaultParticipation: true, premium: false },
  ],
  expertSets: [],
  prompts: [],
  adapters: ['fake'],
};

describe('config store', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('loads the config bundle and derives experts/families', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => bundle }) as unknown as typeof fetch;
    const store = useConfigStore();
    await store.load();
    expect(store.experts).toHaveLength(2);
    expect(store.enabledExperts).toHaveLength(1);
    expect(store.familyLabel('f1')).toBe('Fam');
    expect(store.expertLabel('e1')).toBe('E1');
    expect(store.expertLabel('missing')).toBe('missing');
  });

  it('captures an error when the request fails', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: { message: 'boom' } }) }) as unknown as typeof fetch;
    const store = useConfigStore();
    await store.load();
    expect(store.error).toBe('boom');
    expect(store.bundle).toBeNull();
  });
});
