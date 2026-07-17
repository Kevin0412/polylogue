import type {
  ChannelSessionState,
  CostType,
  ErrorClass,
  Invocation,
  InvocationChunk,
  InvocationStatus,
  Usage,
} from '@polylogue/domain';
import type { ChannelSessionRepository, InvocationRepository } from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { parseJson, stringifyJson } from '../db/mappers.ts';

interface InvocationRow {
  id: string;
  dispatch_id: string;
  consultation_id: string;
  expert_id: string;
  model_id: string | null;
  channel_id: string | null;
  attempt: number;
  actual_prompt: string;
  request_metadata: string;
  provider_session_id: string | null;
  status: string;
  raw_response: string | null;
  parsed_response: string | null;
  partial_output: string | null;
  usage: string | null;
  estimated_cost: number | null;
  cost_type: string;
  raw_error: string | null;
  error_class: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

function toInvocation(row: InvocationRow): Invocation {
  return {
    id: row.id,
    dispatchId: row.dispatch_id,
    consultationId: row.consultation_id,
    expertId: row.expert_id,
    modelId: row.model_id,
    channelId: row.channel_id,
    attempt: row.attempt,
    actualPrompt: row.actual_prompt,
    requestMetadata: parseJson<Record<string, unknown>>(row.request_metadata, {}),
    providerSessionId: row.provider_session_id,
    status: row.status as InvocationStatus,
    rawResponse: row.raw_response,
    parsedResponse: row.parsed_response,
    partialOutput: row.partial_output,
    usage: row.usage ? parseJson<Usage | null>(row.usage, null) : null,
    estimatedCost: row.estimated_cost,
    costType: row.cost_type as CostType,
    rawError: row.raw_error,
    errorClass: row.error_class as ErrorClass,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

export class SqliteInvocationRepository implements InvocationRepository {
  constructor(private readonly db: Db) {}

  get(id: string): Invocation | null {
    const row = this.db.prepare('SELECT * FROM invocations WHERE id = ?').get(id);
    return row ? toInvocation(row as InvocationRow) : null;
  }

  listByDispatch(dispatchId: string): Invocation[] {
    return this.db
      .prepare('SELECT * FROM invocations WHERE dispatch_id = ? ORDER BY attempt, created_at, rowid')
      .all(dispatchId)
      .map((r) => toInvocation(r as InvocationRow));
  }

  listByConsultation(consultationId: string): Invocation[] {
    return this.db
      .prepare('SELECT * FROM invocations WHERE consultation_id = ? ORDER BY created_at, rowid')
      .all(consultationId)
      .map((r) => toInvocation(r as InvocationRow));
  }

  findInFlight(): Invocation[] {
    return this.db
      .prepare("SELECT * FROM invocations WHERE status IN ('queued', 'running', 'streaming')")
      .all()
      .map((r) => toInvocation(r as InvocationRow));
  }

  save(invocation: Invocation): void {
    this.db
      .prepare(
        `INSERT INTO invocations (
           id, dispatch_id, consultation_id, expert_id, model_id, channel_id, attempt,
           actual_prompt, request_metadata, provider_session_id, status, raw_response,
           parsed_response, partial_output, usage, estimated_cost, cost_type, raw_error,
           error_class, started_at, completed_at, created_at
         ) VALUES (
           @id, @dispatchId, @consultationId, @expertId, @modelId, @channelId, @attempt,
           @actualPrompt, @requestMetadata, @providerSessionId, @status, @rawResponse,
           @parsedResponse, @partialOutput, @usage, @estimatedCost, @costType, @rawError,
           @errorClass, @startedAt, @completedAt, @createdAt
         )
         ON CONFLICT(id) DO UPDATE SET
           status = excluded.status, raw_response = excluded.raw_response,
           parsed_response = excluded.parsed_response, partial_output = excluded.partial_output,
           usage = excluded.usage, estimated_cost = excluded.estimated_cost,
           cost_type = excluded.cost_type, raw_error = excluded.raw_error,
           error_class = excluded.error_class, provider_session_id = excluded.provider_session_id,
           started_at = excluded.started_at, completed_at = excluded.completed_at`,
      )
      .run({
        id: invocation.id,
        dispatchId: invocation.dispatchId,
        consultationId: invocation.consultationId,
        expertId: invocation.expertId,
        modelId: invocation.modelId,
        channelId: invocation.channelId,
        attempt: invocation.attempt,
        actualPrompt: invocation.actualPrompt,
        requestMetadata: stringifyJson(invocation.requestMetadata),
        providerSessionId: invocation.providerSessionId,
        status: invocation.status,
        rawResponse: invocation.rawResponse,
        parsedResponse: invocation.parsedResponse,
        partialOutput: invocation.partialOutput,
        usage: invocation.usage ? stringifyJson(invocation.usage) : null,
        estimatedCost: invocation.estimatedCost,
        costType: invocation.costType,
        rawError: invocation.rawError,
        errorClass: invocation.errorClass,
        startedAt: invocation.startedAt,
        completedAt: invocation.completedAt,
        createdAt: invocation.createdAt,
      });
  }

  appendChunk(chunk: InvocationChunk): void {
    this.db
      .prepare(
        `INSERT INTO invocation_chunks (id, invocation_id, seq, delta, kind, created_at)
         VALUES (@id, @invocationId, @seq, @delta, @kind, @createdAt)`,
      )
      .run(chunk);
  }

  listChunks(invocationId: string): InvocationChunk[] {
    return this.db
      .prepare('SELECT * FROM invocation_chunks WHERE invocation_id = ? ORDER BY seq')
      .all(invocationId)
      .map((r) => {
        const row = r as { id: string; invocation_id: string; seq: number; delta: string; kind: string | null; created_at: string };
        return {
          id: row.id,
          invocationId: row.invocation_id,
          seq: row.seq,
          delta: row.delta,
          kind: (row.kind === 'reasoning' ? 'reasoning' : 'text') as 'text' | 'reasoning',
          createdAt: row.created_at,
        };
      });
  }
}

export class SqliteChannelSessionRepository implements ChannelSessionRepository {
  constructor(private readonly db: Db) {}

  get(branchId: string, channelId: string): ChannelSessionState | null {
    const row = this.db
      .prepare('SELECT * FROM channel_session_states WHERE branch_id = ? AND channel_id = ?')
      .get(branchId, channelId) as
      | {
          id: string;
          consultation_id: string;
          branch_id: string;
          channel_id: string;
          provider_session_id: string | null;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      consultationId: row.consultation_id,
      branchId: row.branch_id,
      channelId: row.channel_id,
      providerSessionId: row.provider_session_id,
      updatedAt: row.updated_at,
    };
  }

  save(state: ChannelSessionState): void {
    this.db
      .prepare(
        `INSERT INTO channel_session_states (id, consultation_id, branch_id, channel_id, provider_session_id, updated_at)
         VALUES (@id, @consultationId, @branchId, @channelId, @providerSessionId, @updatedAt)
         ON CONFLICT(branch_id, channel_id) DO UPDATE SET
           provider_session_id = excluded.provider_session_id, updated_at = excluded.updated_at`,
      )
      .run(state);
  }
}
