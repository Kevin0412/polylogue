import type { AdapterType } from '@polylogue/domain';
import type { AdapterRegistry, ChannelAdapter } from '@polylogue/application';
import { UnsupportedError } from '@polylogue/shared';
import { FakeChannelAdapter } from './fake-adapter.ts';
import { ManualChannelAdapter } from './manual-adapter.ts';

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
  return registry;
}
