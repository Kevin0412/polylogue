# Polylogue architecture

Polylogue is a local-first monorepo. One application-service graph is composed over
one SQLite database; Express and MCP are transport adapters around that graph. The
Vue client is a read/write client, never the source of truth.

## Package boundaries

```text
apps/web ─────────────── REST + SSE ─────────────┐
                                                 v
apps/server (HTTP mapping) ─────────────> packages/application
apps/mcp (MCP mapping) ─────────────────> packages/application
                                                 |
                                  ports (repositories/adapters/events)
                                                 |
                                                 v
                                      packages/infrastructure
                                      SQLite + provider adapters

packages/domain  <──── entities, enums, policies, Zod model-output contracts
packages/shared  <──── ids, errors, concurrency, events, redaction, logging
```

Enforced design rules:

- HTTP and MCP call application services only; neither accesses repositories or
  provider adapters directly.
- Application code imports no Express, Vue, SQLite implementation, or provider SDK.
- Provider-specific request/response handling lives only in infrastructure adapters.
- Prompt templates are versioned database records seeded from one prompt catalog.
- Full messages and raw invocation responses remain authoritative. Analysis artifacts
  reference them and never overwrite them.

## Domain model

Configuration is separated along three axes:

- `ModelFamily`: grouping/statistics identity such as Claude, Gemini, or Qwen.
- `ModelProfile`: concrete configurable provider model ID, limits, capabilities,
  and prices.
- `ChannelInstance`: a callable entry point (CLI/API/manual) with a secret reference
  and readiness state.
- `ExpertProfile`: the user-facing expert seat. Its ordered `ExpertRoute` chain binds
  channel+model pairs. An optional expert system prompt is visibly opt-in.

A consultation is organized as:

```text
Consultation
├── selected ExpertProfile memberships
├── Branch (one permanent independent branch per expert)
│   └── Message history (the logical source of truth)
├── Round (what the user observes as one consultation turn)
│   ├── human Message
│   ├── optional persisted coordinator DispatchPlan
│   ├── Dispatch (one intended expert request)
│   │   └── Invocation attempts (one per route actually tried)
│   └── optional coordinator synthesis Message
├── AnalysisArtifact + ArtifactSource references
├── Checkpoint (stage boundary with locked branch positions)
└── versioned ConsultationMemory (agent scheduling aid only)
```

`Dispatch` records intent and the final expert task. `Invocation` records the actual
channel/model attempt, actual rendered prompt, partial output, raw/parsed response,
usage, cost, provider session ID, and error classification. Route fallback therefore
never overwrites history.

## Invocation and fallback

The engine constructs context from an opening branch anchor, a configurable recent
message window, an optional latest branch digest, shared material, stable text/image
attachments, and the active `expert_prompt_wrapper` version. It estimates context
size and checks channel/model image capabilities before sending. Every invocation's
request metadata audits the source message IDs, attachment IDs, digest ID, context
estimate, model limits, and image requirement without duplicating raw material.

Safe pre-send or definite failures can advance to the next route:

- missing CLI/key, known authentication or quota failure;
- model unavailable or configuration/capability mismatch;
- a premium budget already reached before dispatch.

Timeout, connection reset, process termination, partial output, and unknown outcomes
stop as `failed_uncertain`. The user explicitly retries, chooses fallback/manual, or
ignores the invocation. A process restart changes queued/running/streaming attempts to
`interrupted`; it never resends automatically.

Provider sessions are keyed by branch+channel and are only an optimization. Every
adapter can continue from the complete local history if a session disappears or a
different route is used.

## Manual and agent flows

Manual mode supports verbatim broadcast, one shared wrapped note, distinct
per-expert prompts, single-branch follow-up, partial-panel broadcast, prompt reuse,
and inline manual web import.

Agent mode is an inspectable sequence:

```text
user message
→ coordinator plan call + schema validation/one format repair
→ hard policy enforcement (verbatim, min/max/all, premium, budget)
→ optional approval pause
→ concurrent expert dispatches
→ wait for manual tasks or explicitly skip them
→ coordinator synthesis from real replies
→ append a new consultation-memory version
```

An invalid coordinator plan is stored and displayed but executes nothing. Approval is
idempotent: an already executed round cannot execute again. The proposed/effective
plan and every actual expert prompt remain visible.

## Analysis pipeline

Analysis is deliberately multi-stage:

1. Generate branch digests in parallel with message references.
2. Compare real replies and digests to derive consensus, disagreement, unique insight,
   redundancy, information gain, evidence, and overreach artifacts.
3. Generate a checkpoint/final stage synthesis and agent-oriented handoff while
   retaining source references and necessary raw excerpts.

A checkpoint locks the latest message ID for every branch but leaves the consultation
active. Continuing creates later rounds/stages; no “end session” transition is needed.

## SQLite schema

The initial migration is split by subsystem but applied atomically.

| Group | Tables |
| --- | --- |
| Catalog | `model_families`, `model_profiles`, `channel_instances`, `expert_profiles`, `expert_routes`, `expert_sets` |
| Consultation | `consultations`, `consultation_experts`, `rounds`, `branches`, `messages`, `attachments` |
| Execution | `dispatches`, `invocations`, `invocation_chunks`, `channel_session_states` |
| Prompts/agent | `prompt_templates`, `prompt_template_versions`, `consultation_memories` |
| Analysis | `analysis_artifacts`, `artifact_sources`, `checkpoints` |
| Operations | `usage_records`, `app_settings`, `_migrations` |

Structured subfields use JSON text where they are genuinely values (capability maps,
usage, artifact structures). A consultation, branch, round, or invocation is never
collapsed into one JSON document.

## Secrets and local data

Channels persist only `secretRef` names. Resolution order is environment then the
gitignored local secrets file. Plaintext-looking references and credential fields in
config imports are rejected; exports reset readiness and include no resolved value.
The normal logger recursively redacts sensitive keys and key-looking values.

`config/secrets.local.json`, `apikey.txt`, databases, WAL files, logs, build output,
coverage, and smoke artifacts are gitignored. Secret-file writes use mode `0600`
where the host supports POSIX permissions.

## Extension points

- New model: add it in Config; no code change.
- New expert: add a seat and ordered route chain in Config.
- New OpenAI-compatible vendor: usually add a channel plus model; use vendor metadata
  only for genuine protocol differences.
- New protocol: implement `ChannelAdapter`, add the adapter type/registry entry and
  contract tests. Do not put fallback or consultation orchestration in the adapter.
- New analysis kind: add the domain artifact type/schema, versioned prompt, service
  generation path, and source-reference tests.
