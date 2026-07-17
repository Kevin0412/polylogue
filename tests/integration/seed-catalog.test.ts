import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ChannelInstance, ExpertProfile, ModelFamily, ModelProfile } from '@polylogue/domain';
import { emptyChannelCapabilities, unknownReadiness } from '@polylogue/domain';
import { makeRuntime, type TestRuntime } from '../support/runtime.ts';

const EXAMPLE_SECRETS = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../config/secrets.local.example.json', import.meta.url)), 'utf8'),
) as Record<string, string>;

describe('seed catalog', () => {
  it('seeds a broad vendor catalog and is idempotent', () => {
    const rt = makeRuntime();
    expect(rt.services.seed.seedIfNeeded()).toBe(true);
    expect(rt.services.seed.seedIfNeeded()).toBe(false);

    const families = rt.repos.families.list();
    const channels = rt.repos.channels.list();
    const models = rt.repos.models.list();
    const experts = rt.repos.experts.list();

    expect(families.length).toBeGreaterThanOrEqual(20);
    expect(channels.length).toBeGreaterThanOrEqual(25);
    expect(models.length).toBeGreaterThanOrEqual(35);
    expect(experts.length).toBeGreaterThanOrEqual(25);

    for (const list of [families, channels, models, experts]) {
      const ids = list.map((x: { id: string }) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
    }

    // The demo channel answers with a canned reply, never a prompt echo.
    const fake = rt.repos.channels.get('chn_fake');
    expect((fake?.vendorMetadata['fake'] as { mode?: string })?.mode).toBe('demo');
  });

  it('every route references a real channel and model, and every API expert can fall back to manual', () => {
    const rt = makeRuntime();
    rt.services.seed.seedIfNeeded();
    const channelIds = new Set(rt.repos.channels.list().map((c) => c.id));
    const modelIds = new Set(rt.repos.models.list().map((m) => m.id));

    for (const expert of rt.repos.experts.list()) {
      expect(expert.routes.length).toBeGreaterThan(0);
      for (const route of expert.routes) {
        expect(channelIds.has(route.channelId), `${expert.id} → ${route.channelId}`).toBe(true);
        expect(modelIds.has(route.modelId), `${expert.id} → ${route.modelId}`).toBe(true);
      }
      if (expert.familyId !== 'fam_fake') {
        const last = [...expert.routes].sort((a, b) => a.priority - b.priority).at(-1);
        expect(last?.channelId, `${expert.id} should end at manual web import`).toBe('chn_manual');
      }
    }
  });

  it('every HTTP channel has an https base URL and a secretRef documented in the example secrets file', () => {
    const rt = makeRuntime();
    rt.services.seed.seedIfNeeded();
    const httpChannels = rt.repos.channels
      .list()
      .filter((c) => ['openai_compatible', 'anthropic', 'gemini'].includes(c.adapterType));
    expect(httpChannels.length).toBeGreaterThanOrEqual(20);
    for (const channel of httpChannels) {
      expect(channel.baseUrl, channel.id).toMatch(/^https:\/\//);
      expect(channel.secretRef, channel.id).toBeTruthy();
      expect(EXAMPLE_SECRETS, `${channel.secretRef} missing from secrets.local.example.json`).toHaveProperty(
        channel.secretRef as string,
      );
    }
  });

  it('every non-demo family fields at least one expert', () => {
    const rt = makeRuntime();
    rt.services.seed.seedIfNeeded();
    const covered = new Set(rt.repos.experts.list().map((e) => e.familyId));
    for (const family of rt.repos.families.list()) {
      if (family.id === 'fam_fake') continue;
      expect(covered.has(family.id), `${family.id} has no expert`).toBe(true);
    }
  });
});

describe('seed upgrade from v1', () => {
  function saveFamily(rt: TestRuntime, id: string, key: string): void {
    const family: ModelFamily = { id, key, label: key, origin: 'domestic', sortOrder: 1 };
    rt.repos.families.save(family);
  }

  function saveModel(rt: TestRuntime, id: string, familyId: string): void {
    const now = rt.clock.now();
    const model: ModelProfile = {
      id, label: id, familyId, providerModelId: id, capabilities: ['text'],
      contextLimit: 128000, outputLimit: 8192, vision: false, streaming: false, reasoning: false,
      costTier: 'free', inputPricePerMToken: null, outputPricePerMToken: null,
      reasoningEffort: null, extraParams: {},
      enabled: true, createdAt: now, updatedAt: now,
    };
    rt.repos.models.save(model);
  }

  function saveChannel(rt: TestRuntime, id: string, label: string, vendorMetadata: Record<string, unknown> = {}): void {
    const now = rt.clock.now();
    const channel: ChannelInstance = {
      id, label, adapterType: id === 'chn_manual' ? 'manual' : id === 'chn_fake' ? 'fake' : 'openai_compatible',
      baseUrl: null, secretRef: null, cliBinary: null, cliArgs: [], enabled: true, priority: 1,
      capabilities: emptyChannelCapabilities(), vendorMetadata, readiness: unknownReadiness(),
      createdAt: now, updatedAt: now,
    };
    rt.repos.channels.save(channel);
  }

  function saveExpert(rt: TestRuntime, id: string, familyId: string, routes: Array<[string, string]>): void {
    const now = rt.clock.now();
    const expert: ExpertProfile = {
      id, label: id, familyId, description: '', initials: null, enabled: true, tags: [],
      systemPrompt: null, systemPromptEnabled: false,
      routes: routes.map(([channelId, modelId], priority) => ({
        id: `${id}_v1rt${priority}`, expertId: id, channelId, modelId, priority,
        costTier: 'free', allowAutoFallback: true, enabled: true,
      })),
      defaultParticipation: true, premium: false, createdAt: now, updatedAt: now,
    };
    rt.repos.experts.save(expert);
  }

  function seedV1Subset(rt: TestRuntime): void {
    saveFamily(rt, 'fam_qwen', 'qwen');
    saveFamily(rt, 'fam_kimi', 'kimi');
    saveModel(rt, 'mdl_qwen_web', 'fam_qwen');
    saveModel(rt, 'mdl_kimi_web', 'fam_kimi');
    saveModel(rt, 'mdl_kimi_custom', 'fam_kimi');
    saveChannel(rt, 'chn_manual', 'Manual Web Import');
    saveChannel(rt, 'chn_deepseek', 'My renamed DeepSeek');
    saveChannel(rt, 'chn_fake', 'Fake (in-process)', { fake: { mode: 'echo' } });
    saveExpert(rt, 'exp_qwen', 'fam_qwen', [['chn_manual', 'mdl_qwen_web']]);
    saveExpert(rt, 'exp_kimi', 'fam_kimi', [['chn_manual', 'mdl_kimi_custom']]); // user-edited
    const now = rt.clock.now();
    rt.repos.expertSets.save({
      id: 'set_domestic', key: 'domestic', label: 'Domestic models', description: '',
      expertIds: ['exp_qwen', 'exp_kimi'], builtin: true, createdAt: now, updatedAt: now,
    });
    rt.repos.expertSets.save({
      id: 'set_mine', key: 'mine', label: 'My picks', description: '',
      expertIds: ['exp_qwen'], builtin: false, createdAt: now, updatedAt: now,
    });
    rt.repos.settings.setRaw('seededVersion', 1);
  }

  it('adds new vendors, upgrades untouched placeholder routes, and preserves user edits', () => {
    const rt = makeRuntime();
    seedV1Subset(rt);

    expect(rt.services.seed.seedIfNeeded()).toBe(true);
    expect(rt.services.seed.seedIfNeeded()).toBe(false);

    // Untouched v1 placeholder chain got the real API route prepended.
    const qwen = rt.repos.experts.get('exp_qwen');
    const qwenChain = [...(qwen?.routes ?? [])].sort((a, b) => a.priority - b.priority);
    expect(qwenChain[0]?.channelId).toBe('chn_qwen');
    expect(qwenChain[0]?.modelId).toBe('mdl_qwen3_max');
    expect(qwenChain.at(-1)?.channelId).toBe('chn_manual');

    // A user-edited chain is left exactly as the user made it.
    const kimi = rt.repos.experts.get('exp_kimi');
    expect(kimi?.routes).toHaveLength(1);
    expect(kimi?.routes[0]?.modelId).toBe('mdl_kimi_custom');

    // Existing rows are not overwritten; new vendors appear.
    expect(rt.repos.channels.get('chn_deepseek')?.label).toBe('My renamed DeepSeek');

    // The one deliberate v3 fixup: an untouched echo demo channel becomes 'demo'.
    const fake = rt.repos.channels.get('chn_fake');
    expect((fake?.vendorMetadata['fake'] as { mode?: string })?.mode).toBe('demo');
    expect(rt.repos.channels.get('chn_qianfan')).not.toBeNull();
    expect(rt.repos.experts.get('exp_ernie')).not.toBeNull();
    expect(rt.repos.experts.get('exp_grok')).not.toBeNull();

    // Builtin sets gain only newly inserted experts; custom sets stay untouched.
    const domestic = rt.repos.expertSets.get('set_domestic');
    expect(domestic?.expertIds).toContain('exp_ernie');
    expect(domestic?.expertIds.filter((id) => id === 'exp_qwen')).toHaveLength(1);
    expect(rt.repos.expertSets.get('set_mine')?.expertIds).toEqual(['exp_qwen']);

    // Fresh sets that did not exist in v1 are created.
    expect(rt.repos.expertSets.get('set_all')).not.toBeNull();
  });
});
