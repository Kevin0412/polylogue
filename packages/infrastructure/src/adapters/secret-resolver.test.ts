import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EnvFileSecretResolver } from './secret-resolver.ts';

describe('EnvFileSecretResolver write path', () => {
  it('writes, resolves, removes, and keeps the file user-only', () => {
    const dir = mkdtempSync(join(tmpdir(), 'plg-resolver-'));
    const path = join(dir, 'secrets.json');
    try {
      const resolver = new EnvFileSecretResolver(path);
      expect(resolver.has('PASTE_TEST_KEY')).toBe(false);

      resolver.write('PASTE_TEST_KEY', 'value-123');
      expect(resolver.resolve('PASTE_TEST_KEY')).toBe('value-123');
      expect(statSync(path).mode & 0o777).toBe(0o600);
      expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ PASTE_TEST_KEY: 'value-123' });

      // A second resolver instance sees the same file state (no stale cache assumptions).
      expect(new EnvFileSecretResolver(path).has('PASTE_TEST_KEY')).toBe(true);

      resolver.remove('PASTE_TEST_KEY');
      expect(resolver.has('PASTE_TEST_KEY')).toBe(false);
      expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({});
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses to write without a configured file path', () => {
    const resolver = new EnvFileSecretResolver(null);
    expect(() => resolver.write('X', 'y')).toThrow(/secrets file/i);
  });
});
