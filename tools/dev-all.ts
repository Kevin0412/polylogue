import { spawn, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Runs the API (tsx watch) and the Vite dev server in one terminal with
 * prefixed output. When either exits — or on Ctrl+C — the other is stopped too.
 */

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const bin = (name: string): string => resolve(root, 'node_modules/.bin', name);

const children: Array<{ name: string; child: ChildProcess }> = [];
let shuttingDown = false;

function forward(name: string, chunk: Buffer, out: NodeJS.WriteStream): void {
  for (const line of chunk.toString().split('\n')) {
    if (line.trim() !== '') out.write(`[${name}] ${line}\n`);
  }
}

function launch(name: string, command: string, args: string[], cwd = root): void {
  const child = spawn(command, args, { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout?.on('data', (chunk: Buffer) => forward(name, chunk, process.stdout));
  child.stderr?.on('data', (chunk: Buffer) => forward(name, chunk, process.stderr));
  child.on('exit', (code) => {
    if (shuttingDown) return;
    shuttingDown = true;
    process.exitCode = code ?? 1;
    process.stderr.write(`[dev] ${name} exited with code ${code}; stopping the rest\n`);
    for (const entry of children) {
      if (entry.child !== child) entry.child.kill('SIGTERM');
    }
  });
  children.push({ name, child });
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(signal, () => {
    shuttingDown = true;
    for (const entry of children) entry.child.kill(signal);
  });
}

// Whatever ends this process, never leave the dev servers running.
process.on('exit', () => {
  for (const entry of children) entry.child.kill('SIGTERM');
});

launch('api', bin('tsx'), ['watch', 'apps/server/src/main.ts']);
launch('web', bin('vite'), [], resolve(root, 'apps/web'));
process.stdout.write('[dev] api → http://localhost:8787   web → http://localhost:5173   (Ctrl+C stops both)\n');
