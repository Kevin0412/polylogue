import { existsSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { SecretResolver } from '@polylogue/application';

/**
 * Resolves a `secretRef` to a real secret from either an environment variable or
 * a local secrets file. The secret file is expected to be gitignored and
 * user-readable only. Secrets are never returned unless explicitly resolved for a
 * call, and callers must never log them.
 *
 * secretRef forms:
 *   - "env:MY_KEY"  → process.env.MY_KEY
 *   - "MY_KEY"      → process.env.MY_KEY, else secretsFile["MY_KEY"]
 */
export class EnvFileSecretResolver implements SecretResolver {
  private cache: Record<string, string> | null = null;

  constructor(private readonly secretsFilePath: string | null) {}

  private loadFile(): Record<string, string> {
    if (this.cache) return this.cache;
    if (!this.secretsFilePath || !existsSync(this.secretsFilePath)) {
      this.cache = {};
      return this.cache;
    }
    try {
      const parsed = JSON.parse(readFileSync(this.secretsFilePath, 'utf8')) as Record<string, unknown>;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v;
      }
      this.cache = out;
    } catch {
      this.cache = {};
    }
    return this.cache;
  }

  private lookup(secretRef: string): string | null {
    if (secretRef.startsWith('env:')) {
      return process.env[secretRef.slice(4)] ?? null;
    }
    return process.env[secretRef] ?? this.loadFile()[secretRef] ?? null;
  }

  resolve(secretRef: string | null): string | null {
    if (!secretRef) return null;
    return this.lookup(secretRef);
  }

  has(secretRef: string | null): boolean {
    if (!secretRef) return false;
    return this.lookup(secretRef) != null;
  }

  /** Persist a secret to the local secrets file with user-only permissions. */
  write(key: string, value: string): void {
    this.writeFile({ ...this.loadFile(), [key]: value });
  }

  remove(key: string): void {
    const next = { ...this.loadFile() };
    delete next[key];
    this.writeFile(next);
  }

  private writeFile(entries: Record<string, string>): void {
    if (!this.secretsFilePath) {
      throw new Error('No secrets file path configured');
    }
    mkdirSync(dirname(this.secretsFilePath), { recursive: true });
    writeFileSync(this.secretsFilePath, JSON.stringify(entries, null, 2), { mode: 0o600 });
    try {
      chmodSync(this.secretsFilePath, 0o600);
    } catch {
      // Best-effort on platforms without POSIX permissions.
    }
    this.cache = entries;
  }
}

/** A resolver backed only by process.env, useful for tests. */
export class EnvSecretResolver implements SecretResolver {
  constructor(private readonly overrides: Record<string, string> = {}) {}
  private lookup(ref: string): string | null {
    const key = ref.startsWith('env:') ? ref.slice(4) : ref;
    return this.overrides[key] ?? process.env[key] ?? null;
  }
  resolve(secretRef: string | null): string | null {
    return secretRef ? this.lookup(secretRef) : null;
  }
  has(secretRef: string | null): boolean {
    return secretRef ? this.lookup(secretRef) != null : false;
  }
}
