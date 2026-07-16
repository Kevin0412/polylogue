import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { assert, freePort } from './support.ts';

interface TargetInfo {
  type: string;
  url: string;
  webSocketDebuggerUrl?: string;
}

class CdpClient {
  private nextId = 0;
  private readonly pending = new Map<number, { resolve(value: any): void; reject(error: Error): void }>();

  private constructor(private readonly socket: WebSocket) {
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as { id?: number; result?: unknown; error?: { message: string } };
      if (message.id == null) return;
      const waiter = this.pending.get(message.id);
      if (!waiter) return;
      this.pending.delete(message.id);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result);
    });
  }

  static connect(url: string): Promise<CdpClient> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      socket.addEventListener('open', () => resolve(new CdpClient(socket)), { once: true });
      socket.addEventListener('error', () => reject(new Error('Could not connect to Chromium DevTools')), { once: true });
    });
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close(): void {
    this.socket.close();
  }
}

export async function renderTextInChromium(url: string, profileDir: string, expected: string[]): Promise<string> {
  const chromium = process.env.CHROMIUM_BIN ?? [
    '/snap/chromium/current/usr/lib/chromium-browser/chrome', '/usr/bin/chromium', '/usr/bin/google-chrome', '/snap/bin/chromium',
  ].find(existsSync);
  assert(chromium, 'Chromium is available for browser smoke');
  const port = await freePort();
  let stderr = '';
  const child = spawn(chromium, [
    '--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    `--user-data-dir=${join(profileDir, 'chromium')}`, `--remote-debugging-port=${port}`,
    '--remote-debugging-address=127.0.0.1', '--window-size=1280,900', url,
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr?.on('data', (chunk) => (stderr += String(chunk)));

  let client: CdpClient | null = null;
  try {
    const target = await waitForTarget(port, url, child, () => stderr);
    assert(target.webSocketDebuggerUrl, 'Chromium page exposes a DevTools websocket');
    client = await CdpClient.connect(target.webSocketDebuggerUrl);
    await client.send('Runtime.enable');
    const deadline = Date.now() + 12_000;
    let text = '';
    while (Date.now() < deadline) {
      const result = await client.send('Runtime.evaluate', { expression: 'document.body?.innerText ?? ""', returnByValue: true });
      text = String(result?.result?.value ?? '');
      if (expected.every((needle) => text.includes(needle))) return text;
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 100));
    }
    throw new Error(`Chromium did not render expected UI text. Body: ${text.slice(0, 1000)}; stderr: ${stderr}`);
  } finally {
    client?.close();
    await stopBrowser(child);
  }
}

async function waitForTarget(port: number, pageUrl: string, child: ChildProcess, stderr: () => string): Promise<TargetInfo> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (child.exitCode != null) throw new Error(`Chromium exited with ${child.exitCode}: ${stderr()}`);
    try {
      const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((response) => response.json()) as TargetInfo[];
      const target = targets.find((item) => item.type === 'page' && item.url === pageUrl) ?? targets.find((item) => item.type === 'page');
      if (target) return target;
    } catch {
      // DevTools listener is not ready yet.
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 80));
  }
  throw new Error(`Chromium DevTools did not become ready: ${stderr()}`);
}

async function stopBrowser(child: ChildProcess): Promise<void> {
  if (child.exitCode != null) return;
  child.kill('SIGTERM');
  await new Promise<void>((resolveStop) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolveStop();
    }, 2_000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolveStop();
    });
  });
}
