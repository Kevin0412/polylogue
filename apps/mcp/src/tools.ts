import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { isAppError, toErrorMessage } from '@polylogue/shared';
import type { ArtifactType, DispatchStrategy } from '@polylogue/domain';
import type { Services } from '@polylogue/application';

type ToolResult = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };

function ok(data: unknown): ToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}
function fail(err: unknown): ToolResult {
  const message = isAppError(err) ? `${err.code}: ${err.message}` : toErrorMessage(err);
  return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
}
async function guard(fn: () => Promise<unknown> | unknown): Promise<ToolResult> {
  try {
    return ok(await fn());
  } catch (err) {
    return fail(err);
  }
}

function resolveTargets(services: Services, consultationId: string, expertIds?: string[], expertSet?: string): string[] {
  if (expertIds && expertIds.length > 0) return expertIds;
  if (expertSet) return services.experts.resolveSet(expertSet);
  return services.deps.repos.consultations.listExperts(consultationId).map((e) => e.expertId);
}

function pendingManualTasks(services: Services, consultationId: string) {
  return services.deps.repos.dispatches.listPendingManual(consultationId).map((dispatch) => {
    const waiting = services.deps.repos.invocations.listByDispatch(dispatch.id).find((i) => i.status === 'waiting_manual');
    const expert = services.deps.repos.experts.get(dispatch.expertId);
    return { dispatchId: dispatch.id, expertId: dispatch.expertId, expertLabel: expert?.label ?? dispatch.expertId, prompt: waiting?.actualPrompt ?? dispatch.finalExpertPrompt };
  });
}

function expertResponses(services: Services, consultationId: string) {
  return services.deps.repos.branches.listByConsultation(consultationId).map((branch) => {
    const messages = services.deps.repos.messages.listByBranch(branch.id).filter((m) => m.role === 'assistant');
    const expert = services.deps.repos.experts.get(branch.expertId);
    const last = messages.at(-1);
    return { expertId: branch.expertId, expertLabel: expert?.label ?? branch.expertId, branchId: branch.id, responseCount: messages.length, latest: last ? { messageId: last.id, content: last.content } : null };
  });
}

/** Register every MCP tool as a thin wrapper over the application services (§20). */
export function registerTools(server: McpServer, services: Services): void {
  const dispatchesShape = { expertId: z.string(), prompt: z.string(), purpose: z.string().optional() };

  server.registerTool('list_experts', { description: 'List all expert seats (id, label, family, tags, routes, enabled).' }, async () => guard(() => services.experts.list()));
  server.registerTool('list_expert_sets', { description: 'List expert sets/presets (all, overseas, domestic, coding, …).' }, async () => guard(() => services.experts.listSets()));

  server.registerTool(
    'create_consultation',
    {
      description: 'Create a consultation. Provide expertIds or an expertSet key.',
      inputSchema: { title: z.string(), interactionMode: z.enum(['manual', 'agent']).optional(), originPrompt: z.string().optional(), sharedMaterial: z.string().optional(), expertIds: z.array(z.string()).optional(), expertSet: z.string().optional() },
    },
    async (args) =>
      guard(() => {
        const expertIds = args.expertIds ?? (args.expertSet ? services.experts.resolveSet(args.expertSet) : []);
        return services.consultations.create({ title: args.title, interactionMode: args.interactionMode ?? 'manual', originPrompt: args.originPrompt, sharedMaterial: args.sharedMaterial, expertIds });
      }),
  );

  server.registerTool('get_consultation', { description: 'Get the full consultation detail (rounds, branches, messages, artifacts).', inputSchema: { consultationId: z.string() } }, async (args) => guard(() => services.read.getDetail(args.consultationId)));

  server.registerTool(
    'run_manual_round',
    { description: 'Run a manual round with explicit per-expert dispatches.', inputSchema: { consultationId: z.string(), dispatches: z.array(z.object(dispatchesShape)).min(1), strategy: z.string().optional(), note: z.string().optional() } },
    async (args) => guard(() => services.manualRounds.broadcast(args.consultationId, { dispatches: args.dispatches, strategy: args.strategy as DispatchStrategy | undefined, note: args.note ?? null })),
  );

  server.registerTool('run_agent_round', { description: 'Run one coordinator (agent-mode) round: plan → dispatch → synthesis.', inputSchema: { consultationId: z.string(), message: z.string() } }, async (args) => guard(() => services.coordinator.runAgentRound(args.consultationId, args.message)));

  server.registerTool('ask_expert', { description: 'Follow up with a single expert in its own branch.', inputSchema: { consultationId: z.string(), expertId: z.string(), prompt: z.string() } }, async (args) => guard(() => services.manualRounds.askExpert(args.consultationId, args.expertId, args.prompt)));

  server.registerTool(
    'broadcast',
    { description: 'Broadcast the same prompt to experts (by ids, set, or all).', inputSchema: { consultationId: z.string(), prompt: z.string(), expertIds: z.array(z.string()).optional(), expertSet: z.string().optional(), strategy: z.string().optional() } },
    async (args) =>
      guard(() => {
        const targets = resolveTargets(services, args.consultationId, args.expertIds, args.expertSet);
        return services.manualRounds.broadcast(args.consultationId, { dispatches: targets.map((expertId) => ({ expertId, prompt: args.prompt })), strategy: (args.strategy as DispatchStrategy | undefined) ?? (targets.length === 1 ? 'single' : 'verbatim_broadcast') });
      }),
  );

  server.registerTool('get_pending_manual_tasks', { description: 'List dispatches awaiting a manual web-import reply, with the prompt to copy.', inputSchema: { consultationId: z.string() } }, async (args) => guard(() => pendingManualTasks(services, args.consultationId)));
  server.registerTool('submit_manual_reply', { description: 'Submit a human-relayed reply for a pending manual dispatch.', inputSchema: { dispatchId: z.string(), text: z.string() } }, async (args) => guard(() => services.invocationActions.submitManualReply(args.dispatchId, args.text)));
  server.registerTool('get_expert_responses', { description: 'Get each expert branch latest raw response (never a summary).', inputSchema: { consultationId: z.string() } }, async (args) => guard(() => expertResponses(services, args.consultationId)));

  server.registerTool('generate_analysis_artifacts', { description: 'Generate analysis artifacts (branch digests, comparison, etc.).', inputSchema: { consultationId: z.string(), types: z.array(z.string()).optional() } }, async (args) => guard(() => services.analysis.generate(args.consultationId, args.types as ArtifactType[] | undefined)));
  server.registerTool('create_checkpoint', { description: 'Create a stage checkpoint (locks branch positions; keeps the consultation open).', inputSchema: { consultationId: z.string() } }, async (args) => guard(() => services.analysis.createCheckpoint(args.consultationId)));
  server.registerTool('get_comparison', { description: 'Get (or generate) the cross-expert comparison.', inputSchema: { consultationId: z.string() } }, async (args) => guard(async () => services.analysis.getComparison(args.consultationId) ?? (await services.analysis.generateComparison(args.consultationId))[0]));
  server.registerTool('get_handoff_context', { description: 'Get (or generate) a compact handoff for another agent.', inputSchema: { consultationId: z.string() } }, async (args) => guard(async () => services.analysis.getHandoff(args.consultationId) ?? (await services.analysis.generateHandoff(args.consultationId))));

  registerConsultExperts(server, services, dispatchesShape);
}

function registerConsultExperts(server: McpServer, services: Services, _shape: unknown): void {
  server.registerTool(
    'consult_experts',
    {
      description:
        'High-level: consult a panel in one call. Reuses an existing taskId/consultation or creates one, dispatches (verbatim by default, or per-expert overrides), and returns the raw expert responses plus any pending manual tasks. The external agent fully controls dispatch (bypassing the internal coordinator).',
      inputSchema: {
        taskId: z.string().optional(),
        title: z.string().optional(),
        prompt: z.string(),
        expertIds: z.array(z.string()).optional(),
        expertSet: z.string().optional(),
        verbatim: z.boolean().optional(),
        perExpertOverrides: z.array(z.object({ expertId: z.string(), prompt: z.string() })).optional(),
        sharedMaterial: z.string().optional(),
        waitForManual: z.boolean().optional(),
      },
    },
    async (args) =>
      guard(async () => {
        const consultationId =
          args.taskId ??
          services.consultations.create({
            title: args.title ?? args.prompt.slice(0, 60),
            interactionMode: 'manual',
            sharedMaterial: args.sharedMaterial,
            expertIds: args.expertIds ?? (args.expertSet ? services.experts.resolveSet(args.expertSet) : []),
          }).id;

        const overrides = args.perExpertOverrides ?? [];
        const dispatches = overrides.length > 0 ? overrides : resolveTargets(services, consultationId, args.expertIds, args.expertSet).map((expertId) => ({ expertId, prompt: args.prompt }));
        const strategy: DispatchStrategy = overrides.length > 0 ? 'specialized' : args.verbatim === false ? 'wrapped_broadcast' : 'verbatim_broadcast';

        const round = await services.manualRounds.broadcast(consultationId, { dispatches, strategy });
        const pending = pendingManualTasks(services, consultationId);
        return {
          consultationId,
          roundId: round.round.id,
          responses: expertResponses(services, consultationId),
          pendingManual: pending,
          note: args.waitForManual && pending.length > 0 ? 'Some experts need a manual web reply: call submit_manual_reply for each, then get_expert_responses.' : undefined,
        };
      }),
  );
}
