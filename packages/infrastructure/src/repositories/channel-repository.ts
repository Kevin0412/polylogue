import type { ChannelInstance, ChannelCapabilities, ReadinessState, AdapterType } from '@polylogue/domain';
import { emptyChannelCapabilities, unknownReadiness } from '@polylogue/domain';
import type { ChannelRepository } from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { fromBool, parseJson, stringifyJson, toBool } from '../db/mappers.ts';

interface ChannelRow {
  id: string;
  label: string;
  adapter_type: string;
  base_url: string | null;
  secret_ref: string | null;
  cli_binary: string | null;
  cli_args: string;
  enabled: number;
  priority: number;
  capabilities: string;
  vendor_metadata: string;
  readiness: string;
  created_at: string;
  updated_at: string;
}

function toChannel(row: ChannelRow): ChannelInstance {
  return {
    id: row.id,
    label: row.label,
    adapterType: row.adapter_type as AdapterType,
    baseUrl: row.base_url,
    secretRef: row.secret_ref,
    cliBinary: row.cli_binary,
    cliArgs: parseJson<string[]>(row.cli_args, []),
    enabled: toBool(row.enabled),
    priority: row.priority,
    capabilities: parseJson<ChannelCapabilities>(row.capabilities, emptyChannelCapabilities()),
    vendorMetadata: parseJson<Record<string, unknown>>(row.vendor_metadata, {}),
    readiness: parseJson<ReadinessState>(row.readiness, unknownReadiness()),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteChannelRepository implements ChannelRepository {
  constructor(private readonly db: Db) {}

  list(): ChannelInstance[] {
    return this.db
      .prepare('SELECT * FROM channel_instances ORDER BY priority, label')
      .all()
      .map((r) => toChannel(r as ChannelRow));
  }

  get(id: string): ChannelInstance | null {
    const row = this.db.prepare('SELECT * FROM channel_instances WHERE id = ?').get(id);
    return row ? toChannel(row as ChannelRow) : null;
  }

  save(channel: ChannelInstance): void {
    this.db
      .prepare(
        `INSERT INTO channel_instances (
           id, label, adapter_type, base_url, secret_ref, cli_binary, cli_args,
           enabled, priority, capabilities, vendor_metadata, readiness, created_at, updated_at
         ) VALUES (
           @id, @label, @adapterType, @baseUrl, @secretRef, @cliBinary, @cliArgs,
           @enabled, @priority, @capabilities, @vendorMetadata, @readiness, @createdAt, @updatedAt
         )
         ON CONFLICT(id) DO UPDATE SET
           label = excluded.label, adapter_type = excluded.adapter_type,
           base_url = excluded.base_url, secret_ref = excluded.secret_ref,
           cli_binary = excluded.cli_binary, cli_args = excluded.cli_args,
           enabled = excluded.enabled, priority = excluded.priority,
           capabilities = excluded.capabilities, vendor_metadata = excluded.vendor_metadata,
           readiness = excluded.readiness, updated_at = excluded.updated_at`,
      )
      .run({
        id: channel.id,
        label: channel.label,
        adapterType: channel.adapterType,
        baseUrl: channel.baseUrl,
        secretRef: channel.secretRef,
        cliBinary: channel.cliBinary,
        cliArgs: stringifyJson(channel.cliArgs),
        enabled: fromBool(channel.enabled),
        priority: channel.priority,
        capabilities: stringifyJson(channel.capabilities),
        vendorMetadata: stringifyJson(channel.vendorMetadata),
        readiness: stringifyJson(channel.readiness),
        createdAt: channel.createdAt,
        updatedAt: channel.updatedAt,
      });
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM channel_instances WHERE id = ?').run(id);
  }
}
