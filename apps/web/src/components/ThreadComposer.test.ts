import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const apiMocks = vi.hoisted(() => ({
  broadcast: vi.fn().mockResolvedValue({}),
  askExpert: vi.fn().mockResolvedValue({}),
  manualRound: vi.fn().mockResolvedValue({}),
  agentRound: vi.fn().mockResolvedValue({}),
  createAttachment: vi.fn().mockResolvedValue({}),
  getConsultation: vi.fn().mockResolvedValue(null),
}));
vi.mock('../api/client.ts', () => ({ api: apiMocks }));

import ThreadComposer from './ThreadComposer.vue';

const expert = (id: string, label: string) => ({
  membership: { expertId: id, pinned: false },
  expert: { id, label, familyId: 'f1', description: '', tags: [], enabled: true, systemPrompt: null, systemPromptEnabled: false, routes: [], defaultParticipation: true, premium: false },
  branchId: `b-${id}`,
});

const detail = {
  consultation: { id: 'c1', title: 'T', interactionMode: 'manual', status: 'active', originPrompt: '', sharedMaterial: '', premiumEnabled: false, perRoundBudgetUsd: null, perConsultationBudgetUsd: null, createdAt: '', updatedAt: '' },
  experts: [expert('e1', '甲模型'), expert('e2', '乙模型')],
  rounds: [], branches: [], artifacts: [], checkpoints: [], memory: null, usage: [], pendingManual: [], attachments: [],
} as never;

describe('ThreadComposer', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('sends to the current thread only by default', async () => {
    const wrapper = mount(ThreadComposer, { props: { detail, activeId: 'e1' }, global: { plugins: [createPinia()] } });
    expect(wrapper.text()).toContain('发送给 甲模型');
    await wrapper.find('textarea').setValue('单独追问');
    await wrapper.find('button.primary').trigger('click');
    await flushPromises();
    expect(apiMocks.askExpert).toHaveBeenCalledWith('c1', 'e1', '单独追问');
    expect(apiMocks.broadcast).not.toHaveBeenCalled();
  });

  it('broadcasts the same message into every independent thread when scope is all', async () => {
    const wrapper = mount(ThreadComposer, { props: { detail, activeId: 'e1' }, global: { plugins: [createPinia()] } });
    await wrapper.findAll('.pill').find((p) => p.text().includes('全部'))!.trigger('click');
    expect(wrapper.text()).toContain('互不可见');
    await wrapper.find('textarea').setValue('共同追问');
    await wrapper.find('button.primary').trigger('click');
    await flushPromises();
    expect(apiMocks.broadcast).toHaveBeenCalledWith('c1', { prompt: '共同追问', expertIds: ['e1', 'e2'], strategy: 'verbatim_broadcast' });
  });

  it('sends distinct per-model prompts through the specialized round', async () => {
    const wrapper = mount(ThreadComposer, { props: { detail, activeId: 'e1' }, global: { plugins: [createPinia()] } });
    await wrapper.findAll('.pill').find((p) => p.text().includes('全部'))!.trigger('click');
    await wrapper.findAll('.chip').find((c) => c.text().includes('分别编辑'))!.trigger('click');
    const areas = wrapper.findAll('textarea');
    await areas[0]!.setValue('查证据');
    await areas[1]!.setValue('挑毛病');
    await wrapper.find('button.primary').trigger('click');
    await flushPromises();
    expect(apiMocks.manualRound).toHaveBeenCalledWith('c1', {
      strategy: 'specialized',
      dispatches: [
        { expertId: 'e1', prompt: '查证据' },
        { expertId: 'e2', prompt: '挑毛病' },
      ],
    });
  });
});
