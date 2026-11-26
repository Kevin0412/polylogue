# Polylogue

A local-first, web-GUI **multi-model expert consultation** workspace. Ask the same
valuable question to many models (Claude, GPT/Codex, Gemini, DeepSeek, Qwen, Kimi,
GLM, MiniMax, Doubao, Grok, Mistral, MiMo…), keep **each model's answer in its own
branch**, compare them, follow up per-model, and collapse stages into checkpoints
and handoffs — from a browser or from another agent over MCP.

It models the real workflow of pasting one prompt into a dozen AI apps, reading the
different replies, probing each, and synthesizing — but structured, persistent, and
scriptable. It is **not** a high-frequency chat app: a single consultation may carry
long material, many experts, and multiple rounds.

> **Language note**: the web UI is currently Simplified-Chinese-first.
> 中文使用说明见 **[README.zh-CN.md](README.zh-CN.md)**.

## Highlights

- **Two interaction modes** — *manual* (you decide who to call and with what) and
  *agent* (a coordinator plans → dispatches → synthesizes). Plus an **external-agent
  mode** over MCP. Agent plans can pause for explicit approval before any call.
- **Independent branches** — two models answering alike are still separate; branches
  are never merged in the data layer.
- **Route chains with safe fallback** — each expert routes through channel+model
  links with a manual web-import fallback. Definite errors (missing key, quota,
  not-authenticated) auto-advance; *uncertain* errors (timeout, connection reset,
  partial output) never silently switch — you decide.
- **Real adapters, ~25 vendors pre-seeded** — OpenAI, Anthropic, Gemini, xAI/Grok,
  Mistral, Cohere, Llama (Groq/Together/Fireworks), DeepSeek, Qwen, Kimi, GLM,
  MiniMax, Doubao, ERNIE, Hunyuan, Spark, StepFun, Yi, Baichuan, MiMo, plus
  OpenRouter/SiliconFlow aggregators, Claude CLI, Codex CLI, fake + manual.
  Nearly all ride the OpenAI-compatible adapter; fill in a key and go.
  Streaming, usage, cost badges.
- **Long material and attachments** — shared text is stored once; text/image
  attachments retain stable IDs, capability mismatches are visible, and configurable
  branch windows use an opening anchor + recent messages + optional branch digest.
  The composer warns before a route may overflow its model context.
- **Analysis artifacts** — branch digests, cross-expert comparison, consensus /
  disagreement / unique-insight / redundancy, evidence ledger, overreach review,
  checkpoints, handoff — always traceable to source messages, never replacing them.
- **MCP server + Agent Skill** — the same application services drive HTTP and MCP over
  one SQLite DB, so anything an agent does shows up live in the web app.

## Requirements

- Node.js ≥ 20 (developed on 22). npm (this repo uses npm workspaces).
- Optional: `claude` and `codex` CLIs (subscription channels), and API keys for any
  HTTP providers you want to use.

## Quick start

One-click:

```bash
./start.sh             # install deps if needed + build + serve everything on http://localhost:8787
./start.sh --dev       # development: hot-reload API (:8787) + web (:5173), Ctrl+C stops both
```

Out of the box the **Fake demo panel** works with zero setup. Add API keys (below)
to enable real vendors, or use manual web import for any model.

Individual pieces, if you prefer separate terminals:

```bash
npm install
npm run dev            # backend API only (seeds a default config on first run)
npm run dev:web        # web UI only (proxies /api to the backend)
npm run dev:all        # both of the above in one terminal (same as ./start.sh --dev)
npm run build          # production build: server + mcp (tsup) and web (vite)
npm start              # serve the production build on http://localhost:8787
```

## API keys & secrets

Keys are referenced by name; the real values live outside the database and are
never included in config exports. Three ways to provide one:

- **Config page (easiest)**: paste the key next to a channel. It is written to
  `config/secrets.local.json` (created `chmod 600`) and takes effect immediately.
  Write-only: the UI only ever shows *present/missing*, never the value.
- Env var: set e.g. `DEEPSEEK_API_KEY=…` before starting.
- Local file: edit `config/secrets.local.json` yourself (gitignored, keep it `chmod 600`):

```json
{
  "DEEPSEEK_API_KEY": "sk-…",
  "DASHSCOPE_API_KEY": "sk-…",
  "OPENAI_API_KEY": "sk-…"
}
```

Fill in only the vendors you use — a channel without a key simply falls through to
manual web import. See `config/secrets.local.example.json` for the full documented
list. A channel's **Secret** column in the config page shows *present/missing*
without ever revealing the value. Restart the backend after editing the file by
hand (keys pasted in the UI take effect immediately).

Pre-seeded channels and their key names:

| Vendor | Key name | Get a key at |
|---|---|---|
| OpenAI | `OPENAI_API_KEY` | platform.openai.com |
| Anthropic | `ANTHROPIC_API_KEY` | console.anthropic.com |
| Google Gemini | `GEMINI_API_KEY` | aistudio.google.com |
| xAI (Grok) | `XAI_API_KEY` | console.x.ai |
| Mistral | `MISTRAL_API_KEY` | console.mistral.ai |
| Cohere | `COHERE_API_KEY` | dashboard.cohere.com |
| DeepSeek | `DEEPSEEK_API_KEY` | platform.deepseek.com |
| Qwen (DashScope) | `DASHSCOPE_API_KEY` | bailian.console.aliyun.com |
| Kimi (Moonshot) | `MOONSHOT_API_KEY` | platform.moonshot.cn |
| GLM (Zhipu) | `ZHIPU_API_KEY` | open.bigmodel.cn |
| MiniMax | `MINIMAX_API_KEY` | platform.minimaxi.com |
| Doubao (Volcengine Ark) | `ARK_API_KEY` | console.volcengine.com/ark |
| ERNIE (Baidu Qianfan) | `QIANFAN_API_KEY` | console.bce.baidu.com/qianfan |
| Hunyuan (Tencent) | `HUNYUAN_API_KEY` | console.cloud.tencent.com/hunyuan |
| Spark (iFlytek) | `SPARK_API_KEY` | console.xfyun.cn |
| StepFun | `STEPFUN_API_KEY` | platform.stepfun.com |
| Yi (01.AI) | `YI_API_KEY` | platform.lingyiwanwu.com |
| Baichuan | `BAICHUAN_API_KEY` | platform.baichuan-ai.com |
| MiMo (Xiaomi) | `MIMO_API_KEY` | — |
| OpenRouter | `OPENROUTER_API_KEY` | openrouter.ai |
| Groq | `GROQ_API_KEY` | console.groq.com |
| Together AI | `TOGETHER_API_KEY` | api.together.ai |
| Fireworks AI | `FIREWORKS_API_KEY` | fireworks.ai |
| SiliconFlow | `SILICONFLOW_API_KEY` | cloud.siliconflow.cn |

Seeded model ids, context limits, and prices are **editable defaults** captured
around mid-2026 — check them against the vendor's docs, and clone/edit models in
the Config page as vendors ship new ones. Databases created by an older version
gain the new vendors automatically on the next start; your own edits are never
overwritten.
The `secretRef` field accepts only a key name such as `OPENAI_API_KEY` or
`env:OPENAI_API_KEY`; plaintext credentials are rejected by config writes/imports.

## Adding models, experts, and channels

Everything is user-defined in **Config** (no hard-coded model list):

- **Channels** — pick an adapter (`openai_compatible`, `anthropic`, `gemini`,
  `claude_cli`, `codex_cli`, `manual`, `fake`), set base URL / secret reference / CLI
  binary, run a readiness **Test**.
- **Models** — add any provider model id, capabilities, context/output limits, prices,
  cost tier; clone to make a variant for another channel.
- **Experts** — a seat with a **route chain** (channel+model links, priority, auto-
  fallback) and an optional role prompt (off by default so you compare raw models).
  Group them into **expert sets** (all/overseas/domestic/coding/literary/…).
- **Coordinator** — choose the model/channel that plans and synthesizes in agent mode.
- **Prompts** — every internal prompt is versioned and editable; restore defaults any
  time. Each call records the version used.
- **Settings** — coordinator approval/budget policy, analysis models and defaults,
  bounded expert-context policy, general concurrency, and secret-free JSON import/export.

For OpenAI-compatible vendors there are two no-code paths: the **“+ 添加 API”**
form on the Config page (creates channel + model + expert in one step), or a
`config/custom.json` file (template: `config/custom.json.example`) merged
insert-only on every startup — your entries are never overwritten; the path can
be overridden with `POLYLOGUE_CUSTOM_CONFIG`.

To add a new provider *protocol*, implement `ChannelAdapter`, register it in the
adapter registry, expose its adapter type, then create channel/model/expert route
entries. Provider logic stays in `packages/infrastructure`; routing stays in
application code.

## Run the MCP server

The MCP server shares `data/polylogue.db` with the web app.

```bash
npm run mcp                       # dev (tsx)
# or, after `npm run build`:
node apps/mcp/dist/main.js
```

Register it with your agent (e.g. Claude Code `.mcp.json`):

```json
{
  "mcpServers": {
    "polylogue": {
      "command": "node",
      "args": ["apps/mcp/dist/main.js"],
      "cwd": "/absolute/path/to/polylogue"
    }
  }
}
```

Tools: `list_experts`, `list_expert_sets`, `create_consultation`, `get_consultation`,
`run_manual_round`, `run_agent_round`, `execute_agent_plan`,
`resynthesize_agent_round`, `ask_expert`, `broadcast`,
`get_pending_manual_tasks`, `submit_manual_reply`, `get_expert_responses`,
`generate_analysis_artifacts`, `create_checkpoint`, `get_comparison`,
`get_handoff_context`, and the high-level **`consult_experts`**.

## Agent Skill

`skills/polylogue-consult/SKILL.md` tells an agent when to convene a panel, verbatim
vs. specialized dispatch, avoiding redundant calls, handling manual experts, reading
raw responses, checkpoints, and handoff — with three worked examples. Copy the
directory into your agent's skills location, for example:

```bash
cp -R skills/polylogue-consult ~/.claude/skills/
# Codex: copy to $CODEX_HOME/skills/polylogue-consult (usually ~/.codex/skills/)
```

## Testing

```bash
npm test              # all backend/integration/MCP + frontend component/store tests
npm run test:core     # backend unit + integration + adapter contract + MCP only
npm run test:web      # frontend component/store tests (happy-dom)
npm run typecheck     # backend + apps typecheck (tsc, strict)
npm run typecheck:web # frontend typecheck (vue-tsc)
npm run build         # production build (server, mcp, web)
npm run smoke:all     # local fake API + SQLite + MCP stdio + real Chromium; no paid calls
npm run verify        # complete test/type/build/size/smoke gate
```

The standard smoke scripts isolate their database and blank provider secrets, so
they never make paid model calls. They verify the production server and SPA in a
real local Chromium process, then verify MCP stdio and HTTP share one SQLite file.

Optional live scripts make real, potentially billable calls and are **not** part of
`npm run verify`:

```bash
npx tsx tests/smoke/live-adapters.ts   # DeepSeek + MiMo adapters
npx tsx tests/smoke/live-e2e.ts        # full engine → DeepSeek → persistence
```

## Architecture

npm-workspace monorepo, strict TypeScript ESM. HTTP and MCP are thin transports over
the **same** application services; the application layer never imports Express, Vue,
or provider SDKs.

```
apps/
  server/   Express REST + SSE
  web/      Vue 3 + Vite + Pinia SPA
  mcp/      MCP server (official TS SDK)
packages/
  shared/         ids, errors, clock, redaction, logger, concurrency, emitter
  domain/         entities, enums, fallback rules, settings, Zod contracts
  application/    ports + services (config, invocation engine, coordinator, analysis)
  infrastructure/ SQLite repositories, provider adapters, secret resolver, runtime
prompts (in DB)   coordinator_plan, expert_prompt_wrapper, coordinator_synthesis,
                  branch_digest, cross_expert_analysis, checkpoint, handoff,
                  structured_output_repair
skills/           polylogue-consult Agent Skill
tests/            integration + contract + smoke
```

Data lives in SQLite (`data/polylogue.db`), 24 domain/operations tables plus migration state.
Migrations are repeatable.
On restart, in-flight invocations are marked `interrupted` and never auto-resent.

See `docs/ARCHITECTURE.md` for the domain model and data model in detail.

## Security notes

The server binds `127.0.0.1` only (override with `HOST`) and the HTTP API has no
authentication — do not expose it to the public internet as-is. Secrets are
write-only through the API; exports and logs never contain key material.

## License

MIT — see [LICENSE](LICENSE).

## Automatic rendering / 自动渲染

[![Render gallery](https://github.com/Kevin0412/polylogue/actions/workflows/render-gallery.yml/badge.svg)](https://github.com/Kevin0412/polylogue/actions/workflows/render-gallery.yml)

![Generated preview](docs/generated/preview.webp)

Actual Chromium captures of the local application, backed by a fresh local database. No model requests or API keys are used.

[Download workflow artifacts](https://github.com/Kevin0412/polylogue/actions).
