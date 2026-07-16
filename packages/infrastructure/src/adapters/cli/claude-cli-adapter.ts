import type { Usage } from '@polylogue/domain';
import { emptyUsage } from '@polylogue/domain';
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
 * Drives the Claude Code CLI non-interactively:
 *   claude -p --output-format json --model <m> --append-system-prompt <sys>
 * Full local history is flattened into the prompt (local history is the source of
 * truth), so a lost/expired provider session never blocks continuation.
 */
export class ClaudeCliAdapter implements ChannelAdapter {
  readonly type = 'claude_cli' as const;

  constructor(private readonly runner: ProcessRunner = runProcess) {}

  async invoke(request: AdapterRequest): Promise<AdapterResult> {
    const bin = request.channel.cliBinary ?? 'claude';
    const { system, prompt } = flattenConversation(request.messages);
    const args = ['-p', '--output-format', 'json', '--no-session-persistence'];
    if (request.model.providerModelId) args.push('--model', request.model.providerModelId);
    if (system) args.push('--append-system-prompt', system);
    args.push(...request.channel.cliArgs);

    const result = await this.runner(bin, { args, input: prompt, signal: request.signal });
    if (result.notFound) throw new AdapterInvocationError('claude CLI not found', 'cli_missing', { raw: result.stderr });
    if (result.code !== 0) {
      throw new AdapterInvocationError(
        `claude exited ${result.code}: ${result.stderr.slice(0, 300)}`,
        classifyCliFailure(result.notFound, result.stderr) as never,
        { raw: result.stderr, partialOutput: result.stdout || null },
      );
    }

    let json: ClaudeResult;
    try {
      json = JSON.parse(result.stdout) as ClaudeResult;
    } catch {
      throw new AdapterInvocationError('could not parse claude JSON output', 'uncertain', { partialOutput: result.stdout || null });
    }
    return {
      status: 'completed',
      text: json.result ?? '',
      raw: json,
      providerSessionId: json.session_id ?? null,
      usage: mapUsage(json.usage),
      costType: 'subscription',
      estimatedCost: null,
    };
  }

  async checkReadiness(channel: ChannelRuntimeConfig): Promise<ReadinessReport> {
    const bin = channel.cliBinary ?? 'claude';
    try {
      const version = await this.runner(bin, { args: ['--version'] });
      if (version.notFound) return { status: 'unavailable', detail: 'claude CLI not found on PATH', lastError: null, detectedCapabilities: null };
      if (version.code !== 0) return { status: 'degraded', detail: 'claude --version returned non-zero', lastError: version.stderr.slice(0, 200), detectedCapabilities: null };
      const auth = await this.runner(bin, { args: ['auth', 'status', '--json'] });
      if (auth.code !== 0) return { status: 'degraded', detail: `claude ${version.stdout.trim()}`, lastError: 'authentication status unavailable', detectedCapabilities: { text: true } };
      const status = JSON.parse(auth.stdout) as { loggedIn?: boolean; authMethod?: string; subscriptionType?: string };
      if (!status.loggedIn) return { status: 'degraded', detail: `claude ${version.stdout.trim()}`, lastError: 'not authenticated', detectedCapabilities: { text: true } };
      const method = [status.authMethod, status.subscriptionType].filter(Boolean).join(', ');
      return { status: 'ready', detail: `claude ${version.stdout.trim()} · authenticated${method ? ` (${method})` : ''}`, lastError: null, detectedCapabilities: { text: true } };
    } catch (err) {
      return { status: 'unavailable', detail: null, lastError: String(err), detectedCapabilities: null };
    }
  }
}

interface ClaudeResult {
  result?: string;
  session_id?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}

function mapUsage(u?: ClaudeResult['usage']): Usage | null {
  if (!u) return null;
  return { ...emptyUsage(), inputTokens: u.input_tokens ?? null, outputTokens: u.output_tokens ?? null, totalTokens: (u.input_tokens ?? 0) + (u.output_tokens ?? 0) || null };
}
