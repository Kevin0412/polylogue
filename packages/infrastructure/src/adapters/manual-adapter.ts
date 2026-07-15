import type {
  AdapterRequest,
  AdapterResult,
  ChannelAdapter,
  ChannelRuntimeConfig,
  ReadinessReport,
} from '@polylogue/application';

/**
 * The manual web-import channel. It never produces content itself: it signals
 * that a human must paste the prompt into an external AI app and bring back the
 * reply. The application layer turns this into a `waiting_manual` invocation and a
 * pending manual task. Manual is always "ready" — it is the universal fallback.
 */
export class ManualChannelAdapter implements ChannelAdapter {
  readonly type = 'manual' as const;

  async invoke(_request: AdapterRequest): Promise<AdapterResult> {
    return {
      status: 'manual_required',
      text: '',
      raw: null,
      providerSessionId: null,
      usage: null,
      costType: 'manual',
      estimatedCost: null,
    };
  }

  async checkReadiness(_channel: ChannelRuntimeConfig): Promise<ReadinessReport> {
    return {
      status: 'ready',
      detail: 'manual web import (human relays the prompt)',
      lastError: null,
      detectedCapabilities: { text: true, images: true },
    };
  }
}
