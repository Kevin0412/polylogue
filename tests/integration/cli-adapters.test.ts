import { describe, it, expect } from 'vitest';
import {
  ClaudeCliAdapter,
  CodexCliAdapter,
  classifyCliFailure,
  flattenConversation,
  type ProcessResult,
  type ProcessRunner,
  type RunProcessOptions,
} from '@polylogue/infrastructure';
import { makeRequest } from '../support/http-server.ts';

function fakeRunner(result: Partial<ProcessResult>, capture?: (bin: string, opts: RunProcessOptions) => void): ProcessRunner {
  return async (bin, opts) => {
    capture?.(bin, opts);
    return { stdout: '', stderr: '', code: 0, notFound: false, ...result };
  };
}

describe('flattenConversation', () => {
  it('returns the single turn verbatim', () => {
    expect(flattenConversation([{ role: 'user', content: 'just this' }])).toEqual({ system: '', prompt: 'just this' });
  });
  it('labels multi-turn history and extracts system', () => {
    const out = flattenConversation([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'a' },
      { role: 'assistant', content: 'b' },
      { role: 'user', content: 'c' },
    ]);
    expect(out.system).toBe('sys');
    expect(out.prompt).toBe('User: a\n\nAssistant: b\n\nUser: c');
  });
});

describe('classifyCliFailure', () => {
  it('maps not-found and auth/quota stderr', () => {
    expect(classifyCliFailure(true, '')).toBe('cli_missing');
    expect(classifyCliFailure(false, 'Error: not logged in')).toBe('not_authenticated');
    expect(classifyCliFailure(false, 'You have hit your usage limit')).toBe('quota_exhausted');
    expect(classifyCliFailure(false, 'boom')).toBe('uncertain');
  });
});

describe('ClaudeCliAdapter', () => {
  it('builds args and parses JSON output', async () => {
    let capturedArgs: string[] = [];
    const runner = fakeRunner(
      { stdout: JSON.stringify({ result: 'hi from claude', session_id: 'sess-1', usage: { input_tokens: 3, output_tokens: 5 } }), code: 0 },
      (_bin, opts) => (capturedArgs = opts.args),
    );
    const adapter = new ClaudeCliAdapter(runner);
    const result = await adapter.invoke(
      makeRequest('http://x', 'claude_cli', { messages: [{ role: 'system', content: 'be brief' }, { role: 'user', content: 'q' }] }),
    );
    expect(result.text).toBe('hi from claude');
    expect(result.providerSessionId).toBe('sess-1');
    expect(result.costType).toBe('subscription');
    expect(result.usage?.inputTokens).toBe(3);
    expect(capturedArgs).toEqual(expect.arrayContaining(['-p', '--output-format', 'json', '--model', 'test-model', '--append-system-prompt', 'be brief']));
  });

  it('maps a missing CLI to cli_missing', async () => {
    const adapter = new ClaudeCliAdapter(fakeRunner({ notFound: true, code: null }));
    await expect(adapter.invoke(makeRequest('http://x', 'claude_cli'))).rejects.toMatchObject({ errorClass: 'cli_missing' });
  });

  it('maps an auth failure exit to not_authenticated', async () => {
    const adapter = new ClaudeCliAdapter(fakeRunner({ code: 1, stderr: 'Error: not logged in. Run claude login' }));
    await expect(adapter.invoke(makeRequest('http://x', 'claude_cli'))).rejects.toMatchObject({ errorClass: 'not_authenticated' });
  });

  it('checks both CLI presence and authentication readiness', async () => {
    const runner: ProcessRunner = async (_bin, options) => options.args[0] === '--version'
      ? { stdout: '1.2.3', stderr: '', code: 0, notFound: false }
      : { stdout: JSON.stringify({ loggedIn: true, authMethod: 'subscription' }), stderr: '', code: 0, notFound: false };
    const report = await new ClaudeCliAdapter(runner).checkReadiness(makeRequest('http://x', 'claude_cli').channel);
    expect(report).toMatchObject({ status: 'ready', lastError: null });
    expect(report.detail).toContain('authenticated');
  });
});

describe('CodexCliAdapter', () => {
  it('builds exec args and extracts the final agent message from JSONL', async () => {
    let capturedArgs: string[] = [];
    const stdout = [
      JSON.stringify({ msg: { type: 'agent_message_delta', delta: 'partial' } }),
      JSON.stringify({ msg: { type: 'agent_message', message: 'final codex answer' } }),
    ].join('\n');
    const adapter = new CodexCliAdapter(fakeRunner({ stdout, code: 0 }, (_b, o) => (capturedArgs = o.args)));
    const result = await adapter.invoke(makeRequest('http://x', 'codex_cli'));
    expect(result.text).toBe('final codex answer');
    expect(result.costType).toBe('subscription');
    expect(capturedArgs).toEqual(expect.arrayContaining(['exec', '--json', '--skip-git-repo-check', '-s', 'read-only', '--ephemeral', '-m', 'test-model']));
  });

  it('maps a missing CLI to cli_missing', async () => {
    const adapter = new CodexCliAdapter(fakeRunner({ notFound: true, code: null }));
    await expect(adapter.invoke(makeRequest('http://x', 'codex_cli'))).rejects.toMatchObject({ errorClass: 'cli_missing' });
  });

  it('checks the local login status without invoking a model', async () => {
    const runner: ProcessRunner = async (_bin, options) => options.args[0] === '--version'
      ? { stdout: 'codex 1.0', stderr: '', code: 0, notFound: false }
      : { stdout: 'Logged in using ChatGPT', stderr: '', code: 0, notFound: false };
    const report = await new CodexCliAdapter(runner).checkReadiness(makeRequest('http://x', 'codex_cli').channel);
    expect(report.status).toBe('ready');
  });
});
