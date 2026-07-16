import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const apiMocks = vi.hoisted(() => ({
  manualReply: vi.fn().mockResolvedValue({}),
  resynthesize: vi.fn().mockResolvedValue({}),
  askExpert: vi.fn().mockResolvedValue({}),
  retry: vi.fn().mockResolvedValue({}),
  fallback: vi.fn().mockResolvedValue({}),
  cancel: vi.fn().mockResolvedValue({}),
  getConsultation: vi.fn().mockResolvedValue(null),
}));
vi.mock('../api/client.ts', () => ({ api: apiMocks }));

import ThreadView from './ThreadView.vue';

const dispatch = {
  id: 'd1', consultationId: 'c1', roundId: 'r1', branchId: 'b1', expertId: 'e1',
  finalExpertPrompt: 'Prompt to copy', strategy: 'verbatim_broadcast', generatedBy: 'internal_coordinator',
  status: 'manual_pending', purpose: null,
};

const detail = {
  consultation: { id: 'c1', title: 'T', interactionMode: 'agent', status: 'active', originPrompt: '', sharedMaterial: '', premiumEnabled: false, perRoundBudgetUsd: null, perConsultationBudgetUsd: null, createdAt: '', updatedAt: '' },
  experts: [],
  rounds: [{
    round: { id: 'r1', consultationId: 'c1', index: 0, mode: 'agent', humanMessageId: null, coordinatorMessageId: null, dispatchPlanId: null, createdAt: '' },
    humanMessage: null, planMessage: null, coordinatorMessage: null,
    dispatches: [{
      dispatch,
      invocations: [{
        id: 'i1', dispatchId: 'd1', expertId: 'e1', modelId: 'm1', channelId: 'manual', attempt: 1,
        status: 'waiting_manual', parsedResponse: null, usage: null, estimatedCost: null, costType: 'manual',
        errorClass: 'none', rawError: null, actualPrompt: 'Prompt to copy', requestMetadata: {},
      }],
      assistantMessage: null,
    }],
  }],
  branches: [{ branch: { id: 'b1', expertId: 'e1' }, expert: null, messages: [] }],
  artifacts: [], checkpoints: [], memory: null, usage: [], pendingManual: [dispatch], attachments: [],
} as never;

describe('ThreadView', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('shows the manual task inline and continues agent synthesis after the last pending reply', async () => {
    const wrapper = mount(ThreadView, { props: { detail, activeId: 'e1' }, global: { plugins: [createPinia()] } });
    expect(wrapper.text()).toContain('人工通道');
    expect(wrapper.text()).toContain('Prompt to copy');

    await wrapper.find('textarea').setValue('人工粘贴的回答');
    await wrapper.findAll('button').find((b) => b.text() === '保存回复')!.trigger('click');
    await flushPromises();

    expect(apiMocks.manualReply).toHaveBeenCalledWith('d1', '人工粘贴的回答');
    expect(apiMocks.resynthesize).toHaveBeenCalledWith('c1', 'r1');
  });
});
