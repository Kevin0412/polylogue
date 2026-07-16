import { spawn } from 'node:child_process';

export interface ProcessResult {
  stdout: string;
  stderr: string;
  code: number | null;
  notFound: boolean;
  onStdoutLine?: never;
}

export interface RunProcessOptions {
  args: string[];
  input?: string;
  signal?: AbortSignal;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  /** Called for each stdout line as it arrives (for streaming). */
  onLine?: (line: string) => void;
}

/** A spawnable process runner. Injectable so adapters can be tested without a real CLI. */
export type ProcessRunner = (binary: string, options: RunProcessOptions) => Promise<ProcessResult>;

/** Spawn a process, feed optional stdin, stream stdout lines, and collect output. */
export const runProcess: ProcessRunner = (binary, options) =>
  new Promise<ProcessResult>((resolve, reject) => {
    const child = spawn(binary, options.args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let lineBuffer = '';

    const onAbort = (): void => {
      child.kill('SIGTERM');
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
      if (options.onLine) {
        lineBuffer += chunk;
        let index: number;
        while ((index = lineBuffer.indexOf('\n')) >= 0) {
          const line = lineBuffer.slice(0, index);
          lineBuffer = lineBuffer.slice(index + 1);
          options.onLine(line);
        }
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });

    child.on('error', (err: NodeJS.ErrnoException) => {
      options.signal?.removeEventListener('abort', onAbort);
      if (err.code === 'ENOENT') {
        resolve({ stdout, stderr: `${stderr}\n${err.message}`, code: null, notFound: true });
      } else {
        reject(err);
      }
    });
    child.on('close', (code) => {
      options.signal?.removeEventListener('abort', onAbort);
      if (options.onLine && lineBuffer) options.onLine(lineBuffer);
      resolve({ stdout, stderr, code, notFound: false });
    });

    if (options.input != null) {
      child.stdin.end(options.input);
    } else {
      child.stdin.end();
    }
  });

/** Flatten a message array into a single prompt (local history is the source of truth). */
export function flattenConversation(
  messages: Array<{ role: string; content: string }>,
): { system: string; prompt: string } {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const turns = messages.filter((m) => m.role !== 'system');
  if (turns.length === 1) return { system, prompt: turns[0]?.content ?? '' };
  const prompt = turns
    .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`)
    .join('\n\n');
  return { system, prompt };
}

/** Classify a CLI failure into an ErrorClass-compatible string. */
export function classifyCliFailure(notFound: boolean, stderr: string): string {
  if (notFound) return 'cli_missing';
  const s = stderr.toLowerCase();
  if (/not logged in|unauthorized|authenticate|login|no api key|invalid api key/.test(s)) return 'not_authenticated';
  if (/usage limit|quota|rate limit|too many requests|insufficient/.test(s)) return 'quota_exhausted';
  if (/model .*(not found|unavailable|invalid)|unknown model/.test(s)) return 'model_unavailable';
  return 'uncertain';
}
