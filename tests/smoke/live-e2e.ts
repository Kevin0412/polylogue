/**
 * Live end-to-end smoke: drive the real engine (routing + persistence + SSE) with
 * a real DeepSeek expert. NOT part of the automated suite. Run manually:
 *   npx tsx tests/smoke/live-e2e.ts
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRuntime } from '@polylogue/infrastructure';

const dir = mkdtempSync(join(tmpdir(), 'polylogue-live-'));
const runtime = createRuntime({ dbPath: join(dir, 'live.db'), secretsFilePath: 'config/secrets.local.json', logLevel: 'error' });

try {
  const consultation = runtime.services.consultations.create({
    title: 'Live e2e',
    interactionMode: 'manual',
    sharedMaterial: '',
    expertIds: ['exp_deepseek_flash'],
  });
  const result = await runtime.services.manualRounds.broadcast(consultation.id, {
    dispatches: [{ expertId: 'exp_deepseek_flash', prompt: 'In one short sentence, what is a polylogue?' }],
  });
  const invocation = result.invocations[0];
  const detail = runtime.services.read.getDetail(consultation.id);
  const assistant = detail.branches[0]?.messages.find((m) => m.role === 'assistant');
  console.log('status:', invocation?.status);
  console.log('channel:', invocation?.channelId, 'model:', invocation?.modelId, 'cost:', invocation?.costType);
  console.log('usage:', JSON.stringify(invocation?.usage));
  console.log('answer:', assistant?.content?.slice(0, 200));
  process.exit(invocation?.status === 'completed' && assistant ? 0 : 1);
} finally {
  runtime.close();
  rmSync(dir, { recursive: true, force: true });
}
