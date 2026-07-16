import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  AdapterRequest,
  AdapterResult,
  ChannelAdapter,
  ChannelRuntimeConfig,
  ReadinessReport,
} from '@polylogue/application';
import { AdapterInvocationError } from '@polylogue/application';
import { classifyCliFailure, flattenConversation, runProcess, type ProcessRunner } from './spawn.ts';

/**
 * Drives the Codex CLI non-interactively:
 *   codex exec --json --skip-git-repo-check -s read-only --ephemeral -o <file> [-m <model>]
 * The final agent message is read from the -o file (authoritative); --json events
 * are parsed best-effort for streaming. Full local history is flattened into the prompt.
 */
export class CodexCliAdapter implements ChannelAdapter {
  readonly type = 'codex_cli' as const;

  constructor(private readonly runner: ProcessRunner = runProcess) {}

  async invoke(request: AdapterRequest): Promise<AdapterResult> {
    const bin = request.channel.cliBinary ?? 'codex';
    const { system, prompt } = flattenConversation(request.messages);
    const fullPrompt = system ? `${system}\n\n${prompt}` : prompt;

    const workDir = mkdtempSync(join(tmpdir(), 'polylogue-codex-'));
    const lastMessageFile = join(workDir, 'last-message.txt');
    const args = ['exec', '--json', '--skip-git-repo-check', '-s', 'read-only', '--ephemeral', '-C', workDir, '-o', lastMessageFile];
    if (request.model.providerModelId) args.push('-m', request.model.providerModelId);
    args.push(...request.channel.cliArgs);

    try {
      const result = await this.runner(bin, {
        args,
        input: fullPrompt,
        signal: request.signal,
        cwd: workDir,
        onLine: (line) => this.streamLine(line, request),
      });
      if (result.notFound) throw new AdapterInvocationError('codex CLI not found', 'cli_missing', { raw: result.stderr });
      if (result.code !== 0) {
        throw new AdapterInvocationError(
          `codex exited ${result.code}: ${result.stderr.slice(0, 300)}`,
          classifyCliFailure(result.notFound, result.stderr) as never,
          { raw: result.stderr, partialOutput: readFileSafe(lastMessageFile) },
        );
      }
      const text = readFileSafe(lastMessageFile) ?? extractFinalMessage(result.stdout) ?? '';
      return { status: 'completed', text, raw: { stdout: result.stdout.slice(0, 4000) }, providerSessionId: null, usage: null, costType: 'subscription', estimatedCost: null };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  private streamLine(line: string, request: AdapterRequest): void {
    if (!request.onChunk || !line.trim().startsWith('{')) return;
    try {
      const event = JSON.parse(line) as { msg?: { type?: string; delta?: string } };
      if (event.msg?.type === 'agent_message_delta' && typeof event.msg.delta === 'string') {
        request.onChunk(event.msg.delta);
      }
    } catch {
      // best-effort streaming only
    }
  }

  async checkReadiness(channel: ChannelRuntimeConfig): Promise<ReadinessReport> {
    const bin = channel.cliBinary ?? 'codex';
    try {
      const version = await this.runner(bin, { args: ['--version'] });
      if (version.notFound) return { status: 'unavailable', detail: 'codex CLI not found on PATH', lastError: null, detectedCapabilities: null };
      if (version.code !== 0) return { status: 'degraded', detail: 'codex --version returned non-zero', lastError: version.stderr.slice(0, 200), detectedCapabilities: null };
      const auth = await this.runner(bin, { args: ['login', 'status'] });
      const authenticated = auth.code === 0 && /logged in/i.test(`${auth.stdout}\n${auth.stderr}`);
      if (!authenticated) return { status: 'degraded', detail: `codex ${version.stdout.trim()}`, lastError: 'not authenticated', detectedCapabilities: { text: true } };
      return { status: 'ready', detail: `codex ${version.stdout.trim()} · authenticated`, lastError: null, detectedCapabilities: { text: true } };
    } catch (err) {
      return { status: 'unavailable', detail: null, lastError: String(err), detectedCapabilities: null };
    }
  }
}

function readFileSafe(path: string): string | null {
  try {
    const content = readFileSync(path, 'utf8').trim();
    return content.length > 0 ? content : null;
  } catch {
    return null;
  }
}

/** Fallback: pull the last agent_message text out of the JSONL event stream. */
function extractFinalMessage(stdout: string): string | null {
  let last: string | null = null;
  for (const line of stdout.split('\n')) {
    if (!line.trim().startsWith('{')) continue;
    try {
      const event = JSON.parse(line) as { msg?: { type?: string; message?: string }; item?: { type?: string; text?: string } };
      if (event.msg?.type === 'agent_message' && typeof event.msg.message === 'string') last = event.msg.message;
      if (event.item?.type === 'agent_message' && typeof event.item.text === 'string') last = event.item.text;
    } catch {
      // ignore
    }
  }
  return last;
}
