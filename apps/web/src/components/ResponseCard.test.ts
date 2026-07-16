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
  getConsultation: vi.fn(),
}));

vi.mock('../api/client.ts', () => ({ api: apiMocks }));

import ResponseCard from './ResponseCard.vue';

describe('ResponseCard', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('continues agent synthesis after a pending manual reply is saved', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const wrapper = mount(ResponseCard, {
      props: {
        defaultOpen: true,
        view: {
          dispatch: {
            id: 'd1', consultationId: 'c1', roundId: 'r1', branchId: 'b1', expertId: 'e1',
            finalExpertPrompt: 'Prompt to copy', strategy: 'verbatim_broadcast', generatedBy: 'internal_coordinator',
            status: 'manual_pending', purpose: null,
          },
          invocations: [{
            id: 'i1', dispatchId: 'd1', expertId: 'e1', modelId: 'm1', channelId: 'manual', attempt: 1,
            status: 'waiting_manual', parsedResponse: null, usage: null, estimatedCost: null, costType: 'manual',
            errorClass: 'none', rawError: null, actualPrompt: 'Prompt to copy', requestMetadata: {},
          }],
          assistantMessage: null,
        },
      },
      global: { plugins: [pinia] },
    });
    await wrapper.find('textarea').setValue('Pasted expert answer');
    const save = wrapper.findAll('button').find((node) => node.text() === 'Save reply')!;
    await save.trigger('click');
    await flushPromises();

    expect(apiMocks.manualReply).toHaveBeenCalledWith('d1', 'Pasted expert answer');
    expect(apiMocks.resynthesize).toHaveBeenCalledWith('c1', 'r1');
  });
});
