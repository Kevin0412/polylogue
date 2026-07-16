---
name: polylogue-consult
description: Convene a multi-model expert panel (Claude, GPT/Codex, Gemini, DeepSeek, Qwen, Kimi, GLM, MiniMax, Doubao, Grok, Mistral, MiMo…) through the Polylogue MCP server for high-value questions where comparing several models adds real signal — long-text/literary analysis, software-architecture review, hard decisions, code/design review. Use when one model's answer is not enough. Do NOT use for routine single-model tasks.
---

# Polylogue — multi-model expert consultation

Polylogue runs the same question past many models, keeps each model's answer in its
**own independent branch**, and produces analysis artifacts (comparison, evidence
ledger, checkpoints, handoff). You (the external agent) drive it via MCP tools and
fully control dispatch — you can bypass Polylogue's internal coordinator.

The web UI and these MCP tools operate the **same database**: anything you create
here is visible in the app, and vice versa.

## When it is worth convening a panel

- The material is valuable and long (an essay, a spec, a chapter) and you want
  genuinely different readings — not one model's take.
- A technical/architectural decision has real trade-offs and you want independent
  scrutiny, dissent, and blind spots surfaced.
- A creative or strategic question benefits from diverse aesthetics and framings.
- You need to compare *the models themselves* (reasoning style, information gain).

**Do not** convene a panel for routine lookups, single-file edits, or questions one
model answers well. A dozen near-identical answers is waste, not signal.

## Choosing how many, and which, experts

- Start with a curated **expert set** (`list_expert_sets`): `all`, `overseas`,
  `domestic`, `literary`, `coding`, `low_cost`, `subscription_first`, `fake_demo`.
- Prefer **family diversity** over many models from one family.
- For a first pass, 4–7 experts is usually plenty. Add more only if early answers
  diverge in interesting ways.
- Don't permanently exclude a model because it was similar once — similarity is a
  per-round observation, not a verdict.

## Verbatim vs. specialized dispatch

- **Verbatim broadcast** (default): every expert gets your exact prompt. Use this to
  compare models fairly. Never paraphrase per-expert when comparing.
- **Specialized** (`perExpertOverrides`): give different experts different sub-tasks
  when you are genuinely dividing labor on a complex problem. Each expert's real
  prompt is recorded and visible.

## The core loop with MCP tools

1. `consult_experts` — one-shot: creates/reuses a consultation, dispatches to a
   panel (verbatim by default, or `perExpertOverrides` for specialized), and returns
   the **raw** responses plus any pending manual tasks. This is the fast path.
2. Or granular: `create_consultation` → `broadcast` / `run_manual_round` /
   `ask_expert` → `get_expert_responses`.
   For internal-agent rounds, `run_agent_round` may return an approval pause; inspect
   the plan and call `execute_agent_plan` only when it should run.
3. `get_expert_responses` — always read the **raw** per-branch answers. They are the
   authoritative evidence.
4. `generate_analysis_artifacts` / `get_comparison` — consensus, disagreements,
   unique insights, redundancy, prompt-induced vs model-induced divergence.
5. `create_checkpoint` — lock a stage (per-branch positions) without closing the
   consultation; keep going into the next stage afterward.
6. `get_handoff_context` — a compact, faithful handoff you can act on directly.

## Handling manual (web-import) experts

Some experts have no API and fall back to **manual web import**. When
`get_pending_manual_tasks` returns entries:

- Show the user the `prompt` to copy into that model's web app.
- Collect the reply and call `submit_manual_reply` with the `dispatchId`.
- Then continue: `get_expert_responses`; after all manual tasks in an agent round are
  complete or skipped, call `resynthesize_agent_round`.

Never let one manual expert block the whole consultation — proceed with the experts
that answered and fold the manual one in when its reply arrives.

## Rules you must follow

- **Raw responses are the evidence.** Analysis artifacts (digests, comparisons,
  checkpoints) summarize — they never replace the originals. Cite message ids.
- **Do not hide disagreement.** Surface important dissent and minority views; do not
  flatten the panel into an averaged answer.
- **Preserve uncertainty.** Mark what is confirmed vs. still contested vs. needs
  external verification.
- **Branches are independent.** Two models answering alike are still separate; note
  redundancy in analysis, never merge their histories.

## Examples

### 1. Long-article / literary appreciation
```
consult_experts { title: "Story reading", expertSet: "literary",
  sharedMaterial: "<the full text>",
  prompt: "Give a close reading: what is this piece doing, and how? Note craft,
           stance, and anything you find over- or under-stated." }
→ get_comparison   (consensus vs. genuinely unique readings; who over-reads)
→ create_checkpoint  (lock the stage; capture open questions)
→ get_handoff_context  (a brief you can hand to an editor)
```

### 2. Software-architecture evaluation
```
create_consultation { title: "Queue vs. log", expertSet: "coding",
  sharedMaterial: "<design doc + constraints>" }
broadcast { prompt: "Evaluate this design for our constraints. Where does it break
                     at 10x scale? What would you change and why?" }
→ get_expert_responses   (read each raw critique)
→ generate_analysis_artifacts { types: ["round_comparison","evidence_ledger",
                                        "overreach_review"] }
ask_expert { expertId: "exp_deepseek_pro",
             prompt: "You flagged the WAL fsync path — quantify the worst case." }
→ create_checkpoint → get_handoff_context
```

### 3. Creative / strategic proposal review
```
consult_experts { title: "Launch framing", expertSet: "overseas",
  prompt: "Here are three positioning options (A/B/C). Argue for the strongest one
           and name the biggest risk of each.",
  verbatim: true }
→ get_comparison   (which options cluster; where aesthetics diverge)
→ ask_expert for the dissenting view, then create_checkpoint
```

## Installing

1. Build/run the Polylogue MCP server (`npm run mcp` from the repo, or
   `node apps/mcp/dist/main.js` after `npm run build`). It shares
   `data/polylogue.db` with the web app.
2. Register it with your agent. For Claude Code, add to `.mcp.json` / settings:
   ```json
   {
     "mcpServers": {
       "polylogue": {
         "command": "node",
         "args": ["apps/mcp/dist/main.js"],
         "cwd": "/absolute/path/to/polylogue",
         "env": { "POLYLOGUE_DB": "/absolute/path/to/polylogue/data/polylogue.db" }
       }
     }
   }
   ```
3. Copy this `skills/polylogue-consult` directory into your agent's skills location
   (e.g. `~/.claude/skills/` or the project `.claude/skills/`).
