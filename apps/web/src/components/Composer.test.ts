import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const apiMocks = vi.hoisted(() => ({
  manualRound: vi.fn().mockResolvedValue({}),
  broadcast: vi.fn().mockResolvedValue({}),
  agentRound: vi.fn().mockResolvedValue({}),
  getConsultation: vi.fn(),
}));

vi.mock('../api/client.ts', () => ({ api: apiMocks }));

import Composer from './Composer.vue';
import { useConfigStore } from '../stores/config.ts';
import { useConsultationsStore } from '../stores/consultations.ts';

describe('Composer', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('sends distinct prompts through the specialized manual-round endpoint', async () => {
    const wrapper = mount(Composer, {
      props: {
        consultationId: 'cons-1',
        mode: 'manual',
        experts: [{ id: 'e1', label: 'Expert one' }, { id: 'e2', label: 'Expert two' }],
        lastPrompt: '',
      },
      global: { plugins: [createPinia()] },
    });
    const specialized = wrapper.findAll('.pill').find((node) => node.text().includes('Different prompt'))!;
    await specialized.trigger('click');
    const prompts = wrapper.findAll('textarea');
    await prompts[0]!.setValue('Inspect evidence');
    await prompts[1]!.setValue('Challenge assumptions');
    await wrapper.find('button.primary').trigger('click');
    await flushPromises();

    expect(apiMocks.manualRound).toHaveBeenCalledWith('cons-1', {
      strategy: 'specialized',
      dispatches: [
        { expertId: 'e1', prompt: 'Inspect evidence' },
        { expertId: 'e2', prompt: 'Challenge assumptions' },
      ],
    });
  });

  it('warns before sending when a configured route cannot fit the estimated context', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const expert = {
      id: 'e1', label: 'Small expert', familyId: 'f1', description: '', tags: [], enabled: true,
      systemPrompt: null, systemPromptEnabled: false, defaultParticipation: true, premium: false,
      routes: [{ id: 'r1', channelId: 'c1', modelId: 'm1', priority: 0, costTier: 'standard', allowAutoFallback: true, enabled: true }],
    };
    useConfigStore().bundle = {
      settings: { coordinator: {}, analysis: {}, general: { contextRecentMessages: 12, contextHistoryTokenBudget: 60000 } },
      families: [],
      models: [{
        id: 'm1', label: 'Tiny model', familyId: 'f1', providerModelId: 'tiny', capabilities: ['text'],
        contextLimit: 32, outputLimit: 16, vision: false, streaming: false, reasoning: false,
        costTier: 'standard', inputPricePerMToken: null, outputPricePerMToken: null, enabled: true,
      }],
      channels: [], experts: [expert], expertSets: [], prompts: [], adapters: [],
    };
    useConsultationsStore().detail = {
      consultation: {
        id: 'cons-1', title: 'Large', interactionMode: 'manual', status: 'active', originPrompt: '',
        sharedMaterial: 'x'.repeat(300), premiumEnabled: false, perRoundBudgetUsd: null,
        perConsultationBudgetUsd: null, createdAt: '', updatedAt: '',
      },
      experts: [], rounds: [],
      branches: [{ branch: { id: 'b1', expertId: 'e1' }, expert, messages: [] }],
      artifacts: [], checkpoints: [], memory: null, usage: [], pendingManual: [], attachments: [],
    } as never;
    const wrapper = mount(Composer, {
      props: { consultationId: 'cons-1', mode: 'manual', experts: [{ id: 'e1', label: 'Small expert' }], lastPrompt: '' },
      global: { plugins: [pinia] },
    });

    await wrapper.find('textarea').setValue('Review this');

    expect(wrapper.text()).toContain('Context preflight');
    expect(wrapper.text()).toContain('Small expert → Tiny model');
  });
});
