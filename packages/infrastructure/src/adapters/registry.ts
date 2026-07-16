import type { AdapterType } from '@polylogue/domain';
import type { AdapterRegistry, ChannelAdapter } from '@polylogue/application';
import { UnsupportedError } from '@polylogue/shared';
import { FakeChannelAdapter } from './fake-adapter.ts';
import { ManualChannelAdapter } from './manual-adapter.ts';
import { OpenAICompatibleAdapter } from './openai-compatible-adapter.ts';
import { AnthropicAdapter } from './anthropic-adapter.ts';
import { GeminiAdapter } from './gemini-adapter.ts';
import { ClaudeCliAdapter } from './cli/claude-cli-adapter.ts';
import { CodexCliAdapter } from './cli/codex-cli-adapter.ts';

export class DefaultAdapterRegistry implements AdapterRegistry {
  private readonly adapters = new Map<AdapterType, ChannelAdapter>();

  register(adapter: ChannelAdapter): void {
    this.adapters.set(adapter.type, adapter);
  }

  get(type: AdapterType): ChannelAdapter {
    const adapter = this.adapters.get(type);
    if (!adapter) throw new UnsupportedError(`No adapter registered for type: ${type}`);
    return adapter;
  }

  has(type: AdapterType): boolean {
    return this.adapters.has(type);
  }
}

/**
 * Build the registry with every adapter the build ships. Real HTTP/CLI adapters
 * receive their resolved secret per-request, so the registry needs no secret
 * dependency at construction time.
 */
export function createAdapterRegistry(): DefaultAdapterRegistry {
  const registry = new DefaultAdapterRegistry();
  registry.register(new FakeChannelAdapter());
  registry.register(new ManualChannelAdapter());
  registry.register(new OpenAICompatibleAdapter());
  registry.register(new AnthropicAdapter());
  registry.register(new GeminiAdapter());
  registry.register(new ClaudeCliAdapter());
  registry.register(new CodexCliAdapter());
  return registry;
}
