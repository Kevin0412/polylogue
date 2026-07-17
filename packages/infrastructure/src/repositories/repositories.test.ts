import { describe, it, expect } from 'vitest';
import { newId } from '@polylogue/shared';
import type { Branch, Consultation, Invocation, Message, ModelFamily, ModelProfile } from '@polylogue/domain';
import { emptyUsage } from '@polylogue/domain';
import { openMemoryDatabase, runMigrations } from '../db/index.ts';
import { createRepositories } from './index.ts';

function setup() {
  const db = openMemoryDatabase();
  const ran = runMigrations(db);
  // Idempotent: a second run applies nothing.
  const again = runMigrations(db);
  return { repos: createRepositories(db), ran, again };
}

const now = '2026-01-01T00:00:00.000Z';

function makeConsultation(id: string): Consultation {
  return {
    id,
    title: 'Test',
    interactionMode: 'manual',
    originPrompt: 'analyse this',
    sharedMaterial: 'long material',
    status: 'active',
    premiumEnabled: false,
    perRoundBudgetUsd: null,
    perConsultationBudgetUsd: null,
    coordinatorOverrides: null,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
  };
}

describe('migrations', () => {
  it('runs once and is idempotent', () => {
    const { ran, again } = setup();
    expect(ran).toContain('0001_init');
    expect(again).toHaveLength(0);
  });
});

describe('model repositories', () => {
  it('round-trips families and models', () => {
    const { repos } = setup();
    const family: ModelFamily = { id: newId('fam'), key: 'claude', label: 'Claude', origin: 'overseas', sortOrder: 1 };
    repos.families.save(family);
    const model: ModelProfile = {
      id: newId('mdl'),
      label: 'Claude Sonnet',
      familyId: family.id,
      providerModelId: 'claude-sonnet-5',
      capabilities: ['text', 'streaming', 'usage'],
      contextLimit: 200000,
      reasoningEffort: 'high',
      extraParams: { enable_thinking: true },
      outputLimit: 8192,
      vision: true,
      streaming: true,
      reasoning: false,
      costTier: 'standard',
      inputPricePerMToken: 3,
      outputPricePerMToken: 15,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    };
    repos.models.save(model);
    expect(repos.families.getByKey('claude')?.label).toBe('Claude');
    const loaded = repos.models.get(model.id);
    expect(loaded?.capabilities).toEqual(['text', 'streaming', 'usage']);
    expect(loaded?.vision).toBe(true);
    expect(loaded?.inputPricePerMToken).toBe(3);
  });
});

describe('consultation branches stay independent', () => {
  it('keeps each expert branch history separate', () => {
    const { repos } = setup();
    const consultation = makeConsultation(newId('cons'));
    repos.consultations.save(consultation);

    const branchA: Branch = { id: newId('br'), consultationId: consultation.id, expertId: 'expert-a', createdAt: now };
    const branchB: Branch = { id: newId('br'), consultationId: consultation.id, expertId: 'expert-b', createdAt: now };
    repos.branches.save(branchA);
    repos.branches.save(branchB);

    const msgA: Message = {
      id: newId('msg'),
      consultationId: consultation.id,
      branchId: branchA.id,
      roundId: null,
      role: 'assistant',
      content: 'answer from A',
      authorExpertId: 'expert-a',
      metadata: {},
      createdAt: now,
    };
    repos.messages.save(msgA);

    // Branch B has no messages; branch A has exactly one. No cross-contamination.
    expect(repos.messages.listByBranch(branchA.id)).toHaveLength(1);
    expect(repos.messages.listByBranch(branchB.id)).toHaveLength(0);
    expect(repos.branches.getByExpert(consultation.id, 'expert-b')?.id).toBe(branchB.id);
  });
});

describe('activity bumps the consultation timestamp', () => {
  it('newer messages raise updated_at, older replays never lower it', () => {
    const { repos } = setup();
    const consultation = makeConsultation(newId('cons'));
    repos.consultations.save(consultation);
    const branch: Branch = { id: newId('br'), consultationId: consultation.id, expertId: 'expert-a', createdAt: now };
    repos.branches.save(branch);

    const later = '2026-01-02T09:30:00.000Z';
    const message: Message = {
      id: newId('msg'),
      consultationId: consultation.id,
      branchId: branch.id,
      roundId: null,
      role: 'user',
      content: 'follow-up',
      authorExpertId: null,
      metadata: {},
      createdAt: later,
    };
    repos.messages.save(message);
    expect(repos.consultations.get(consultation.id)?.updatedAt).toBe(later);

    // A recovery replay with an old timestamp must not push the thread down the list.
    repos.messages.save({ ...message, id: newId('msg'), createdAt: '2025-12-31T00:00:00.000Z' });
    expect(repos.consultations.get(consultation.id)?.updatedAt).toBe(later);
  });
});

describe('cascade delete', () => {
  it('removes children when a consultation is deleted', () => {
    const { repos } = setup();
    const consultation = makeConsultation(newId('cons'));
    repos.consultations.save(consultation);
    const branch: Branch = { id: newId('br'), consultationId: consultation.id, expertId: 'x', createdAt: now };
    repos.branches.save(branch);
    repos.consultations.delete(consultation.id);
    expect(repos.branches.listByConsultation(consultation.id)).toHaveLength(0);
  });
});

describe('invocation persistence', () => {
  it('stores usage and status', () => {
    const { repos } = setup();
    const consultation = makeConsultation(newId('cons'));
    repos.consultations.save(consultation);
    const round = { id: newId('rnd'), consultationId: consultation.id, index: 0, mode: 'manual' as const, humanMessageId: null, dispatchPlanId: null, coordinatorMessageId: null, createdAt: now };
    repos.rounds.save(round);
    const branch: Branch = { id: newId('br'), consultationId: consultation.id, expertId: 'x', createdAt: now };
    repos.branches.save(branch);
    const dispatch = {
      id: newId('dsp'),
      consultationId: consultation.id,
      roundId: round.id,
      branchId: branch.id,
      expertId: 'x',
      originalUserMessage: 'hi',
      finalExpertPrompt: 'hi',
      strategy: 'single' as const,
      generatedBy: 'human' as const,
      promptTemplateVersionId: null,
      purpose: null,
      status: 'completed' as const,
      createdAt: now,
      updatedAt: now,
    };
    repos.dispatches.save(dispatch);
    const invocation: Invocation = {
      id: newId('inv'),
      dispatchId: dispatch.id,
      consultationId: consultation.id,
      expertId: 'x',
      modelId: 'm1',
      channelId: 'c1',
      attempt: 1,
      actualPrompt: 'hi',
      requestMetadata: { note: 'no secrets here' },
      providerSessionId: 'sess-1',
      status: 'completed',
      rawResponse: 'raw',
      parsedResponse: 'hello',
      partialOutput: null,
      usage: { ...emptyUsage(), inputTokens: 10, outputTokens: 20, totalTokens: 30 },
      estimatedCost: 0.001,
      costType: 'api',
      rawError: null,
      errorClass: 'none',
      startedAt: now,
      completedAt: now,
      createdAt: now,
    };
    repos.invocations.save(invocation);
    const loaded = repos.invocations.get(invocation.id);
    expect(loaded?.usage?.totalTokens).toBe(30);
    expect(loaded?.status).toBe('completed');
    expect(repos.invocations.listByDispatch(dispatch.id)).toHaveLength(1);
  });
});
