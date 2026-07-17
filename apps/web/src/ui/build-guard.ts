/**
 * Detects when the server starts serving a newer web build than the one this
 * tab is running (rebuild + restart while the tab stayed open). Reloads the
 * tab, or — if the user has unsent draft text — shows a refresh pill instead,
 * so nobody keeps using a stale UI without knowing.
 */

/** Hashed asset paths referenced by a document: works for the live DOM and fetched HTML. */
function assetRefs(html: string): string[] {
  return [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((m) => m[1]!).sort();
}

function currentRefs(): string[] {
  return [
    ...[...document.querySelectorAll<HTMLScriptElement>('script[src]')].map((s) => s.getAttribute('src') ?? ''),
    ...[...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => l.getAttribute('href') ?? ''),
  ]
    .filter((ref) => ref.includes('/assets/'))
    .sort();
}

function hasDraftText(): boolean {
  return [...document.querySelectorAll('textarea')].some((t) => t.value.trim().length > 0);
}

export function installBuildGuard(): void {
  const loaded = currentRefs();
  if (loaded.length === 0) return; // vite dev server: hot reload already handles freshness
  let pill: HTMLButtonElement | null = null;

  async function check(): Promise<'unchanged' | 'reloading' | 'pill'> {
    let served: string[];
    try {
      const res = await fetch('/', { cache: 'no-store', headers: { accept: 'text/html' } });
      if (!res.ok) return 'unchanged';
      served = assetRefs(await res.text());
    } catch {
      return 'unchanged'; // server restarting — a later check will catch up
    }
    if (served.length === 0 || served.join('\n') === loaded.join('\n')) return 'unchanged';
    if (!hasDraftText()) {
      location.reload();
      return 'reloading';
    }
    if (!pill) {
      pill = document.createElement('button');
      pill.className = 'build-pill';
      pill.textContent = '界面已更新，点击刷新';
      pill.addEventListener('click', () => location.reload());
      document.body.appendChild(pill);
    }
    return 'pill';
  }

  window.addEventListener('focus', () => void check());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void check();
  });
  setInterval(() => {
    if (!document.hidden) void check();
  }, 5 * 60 * 1000);
  // Deliberate hook for browser smoke tests.
  (window as Window & { __polylogueBuildCheck?: typeof check }).__polylogueBuildCheck = check;
}
