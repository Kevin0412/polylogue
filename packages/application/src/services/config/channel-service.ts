import { newId, NotFoundError, pickDefined, ValidationError } from '@polylogue/shared';
import type { AdapterType, ChannelCapabilities, ChannelInstance, ReadinessState } from '@polylogue/domain';
import { emptyChannelCapabilities, unknownReadiness } from '@polylogue/domain';
import type { ChannelRuntimeConfig, ReadinessReport } from '../../ports/adapter.ts';
import type { AppDeps } from '../deps.ts';

export interface ChannelInput {
  label: string;
  adapterType: AdapterType;
  baseUrl?: string | null;
  secretRef?: string | null;
  cliBinary?: string | null;
  cliArgs?: string[];
  capabilities?: Partial<ChannelCapabilities>;
  vendorMetadata?: Record<string, unknown>;
  priority?: number;
  enabled?: boolean;
}

export function validateSecretReference(reference: string | null | undefined): void {
  if (!reference) return;
  const name = reference.startsWith('env:') ? reference.slice(4) : reference;
  if (!/^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/.test(name) || /^(sk-|tp-|AIza)/i.test(name)) {
    throw new ValidationError('secretRef must be a key name, never a plaintext credential');
  }
}

export class ChannelService {
  constructor(private readonly deps: AppDeps) {}

  list(): ChannelInstance[] {
    return this.deps.repos.channels.list();
  }

  /** Channels annotated with whether their referenced secret currently resolves. */
  listWithStatus(): Array<ChannelInstance & { secretPresent: boolean }> {
    return this.list().map((channel) => ({ ...channel, secretPresent: this.deps.secrets.has(channel.secretRef) }));
  }

  get(id: string): ChannelInstance {
    const channel = this.deps.repos.channels.get(id);
    if (!channel) throw new NotFoundError('ChannelInstance', id);
    return channel;
  }

  create(input: ChannelInput): ChannelInstance {
    validateSecretReference(input.secretRef);
    const now = this.deps.clock.now();
    const channel: ChannelInstance = {
      id: newId('chn'),
      label: input.label,
      adapterType: input.adapterType,
      baseUrl: input.baseUrl ?? null,
      secretRef: input.secretRef ?? null,
      cliBinary: input.cliBinary ?? null,
      cliArgs: input.cliArgs ?? [],
      enabled: input.enabled ?? true,
      priority: input.priority ?? this.deps.repos.channels.list().length,
      capabilities: { ...emptyChannelCapabilities(), ...input.capabilities },
      vendorMetadata: input.vendorMetadata ?? {},
      readiness: unknownReadiness(),
      createdAt: now,
      updatedAt: now,
    };
    this.deps.repos.channels.save(channel);
    return channel;
  }

  update(id: string, patch: Partial<ChannelInput>): ChannelInstance {
    validateSecretReference(patch.secretRef);
    const existing = this.get(id);
    const { capabilities, ...rest } = patch;
    const updated: ChannelInstance = {
      ...existing,
      ...pickDefined(rest),
      capabilities: capabilities ? { ...existing.capabilities, ...capabilities } : existing.capabilities,
      updatedAt: this.deps.clock.now(),
    };
    this.deps.repos.channels.save(updated);
    return updated;
  }

  delete(id: string): void {
    this.deps.repos.channels.delete(id);
  }

  /**
   * Accepts a key pasted in the UI. Write-only: the value goes into the local
   * secrets store under the channel's ref name and is never read back out,
   * logged, or included in config exports.
   */
  async setSecret(id: string, value: string): Promise<ChannelInstance & { secretPresent: boolean }> {
    const channel = this.get(id);
    const secret = value.trim();
    if (secret.length === 0 || secret.length > 4096) throw new ValidationError('key must be 1-4096 characters');
    // eslint-disable-next-line no-control-regex
    if (/[\x00-\x1f\x7f]/.test(secret)) throw new ValidationError('key contains control characters');
    if (!this.deps.secrets.write) throw new ValidationError('this runtime has no writable secrets store');
    // env:-prefixed refs are satisfied only by real env vars — store under the bare
    // name and point the channel at it (a real env var still wins if both exist).
    const ref = channel.secretRef?.replace(/^env:/, '') ?? `${channel.id}_KEY`;
    validateSecretReference(ref);
    this.deps.secrets.write(ref, secret);
    if (ref !== channel.secretRef) {
      this.deps.repos.channels.save({ ...channel, secretRef: ref, updatedAt: this.deps.clock.now() });
    }
    await this.test(id);
    return { ...this.get(id), secretPresent: this.deps.secrets.has(ref) };
  }

  /** Removes the stored key from the local secrets store (env vars are untouched). */
  async clearSecret(id: string): Promise<ChannelInstance & { secretPresent: boolean }> {
    const channel = this.get(id);
    if (channel.secretRef && this.deps.secrets.remove) {
      this.deps.secrets.remove(channel.secretRef.replace(/^env:/, ''));
      await this.test(id);
    }
    const fresh = this.get(id);
    return { ...fresh, secretPresent: this.deps.secrets.has(fresh.secretRef) };
  }

  /** Run a readiness probe and persist the result on the channel. */
  async test(id: string): Promise<ReadinessState> {
    const channel = this.get(id);
    const report = await this.probe(channel);
    const readiness: ReadinessState = {
      status: report.status,
      checkedAt: this.deps.clock.now(),
      detail: report.detail,
      lastError: report.lastError,
      detectedCapabilities: report.detectedCapabilities,
    };
    this.deps.repos.channels.save({ ...channel, readiness, updatedAt: this.deps.clock.now() });
    return readiness;
  }

  /** Refresh readiness for all channels (used on startup and config save). */
  async refreshAll(): Promise<void> {
    for (const channel of this.list()) {
      try {
        await this.test(channel.id);
      } catch {
        // A single channel's probe failure must not abort the batch.
      }
    }
  }

  private async probe(channel: ChannelInstance): Promise<ReadinessReport> {
    if (!this.deps.adapters.has(channel.adapterType)) {
      return { status: 'unavailable', detail: `no adapter: ${channel.adapterType}`, lastError: null, detectedCapabilities: null };
    }
    const config: ChannelRuntimeConfig = {
      channelId: channel.id,
      adapterType: channel.adapterType,
      baseUrl: channel.baseUrl,
      secret: this.deps.secrets.resolve(channel.secretRef),
      cliBinary: channel.cliBinary,
      cliArgs: channel.cliArgs,
      capabilities: channel.capabilities,
      vendorMetadata: channel.vendorMetadata,
      defaultTimeoutMs: 30000,
    };
    try {
      return await this.deps.adapters.get(channel.adapterType).checkReadiness(config);
    } catch (err) {
      return { status: 'unavailable', detail: null, lastError: err instanceof Error ? err.message : String(err), detectedCapabilities: null };
    }
  }
}
