import type { PromptTemplateKey } from '@polylogue/domain';

export interface PromptTemplateDefault {
  label: string;
  description: string;
  content: string;
}

/**
 * Shipped default prompt content. These seed the database on first run and are
 * the target of "restore default". They are NEVER concatenated inline in service
 * code — services render them by key through the PromptTemplateService.
 * Placeholders use {{name}} and are substituted by a minimal renderer.
 */
export const DEFAULT_PROMPTS: Record<PromptTemplateKey, PromptTemplateDefault> = {
  coordinator_plan: {
    label: 'Coordinator — Dispatch Plan',
    description: 'Decides whether/how to call experts and emits a strict DispatchPlan JSON.',
    content: `You are the coordinator of a multi-model expert consultation. Decide how to handle THIS user turn.

User's message (verbatim):
"""
{{userMessage}}
"""

Shared material (may be truncated):
"""
{{sharedMaterial}}
"""

Consultation memory (structured, may be empty):
{{memory}}

Available experts (id — label — family — tags):
{{expertRoster}}

Constraints:
{{constraints}}

Rules:
- Choose ONE strategy: "verbatim_broadcast", "wrapped_broadcast", "specialized", or "no_call".
- verbatim_broadcast: every selected expert receives the user's message EXACTLY, word for word. Do NOT rewrite it. Use this when the user wants to compare the models themselves.
- wrapped_broadcast: every expert receives the user's exact words PLUS one shared clarifying note. Never alter the user's words.
- specialized: give different tasks to different experts to divide real work. You MUST include each expert's full prompt.
- no_call: only if directAnswer is allowed and no expert call adds value.
- Keep model-family diversity when useful. Respect the min/max expert count and budget. Do not invent expert opinions.
- Do not permanently exclude a model just because it was similar before.

Respond with ONLY a JSON object matching this shape (no prose, no markdown fences):
{"strategy": "...", "directAnswerAllowed": false, "reason": "...", "dispatches": [{"expertId": "...", "prompt": "...", "purpose": "...", "expectsNovelPerspective": true}], "manualExpertsExpected": [], "estimatedValue": "...", "stopAfterThisRound": false}`,
  },
  expert_prompt_wrapper: {
    label: 'Expert Prompt Wrapper',
    description: 'Formats shared material + task into one expert-facing user turn.',
    content: `{{#sharedMaterial}}## Shared material
{{sharedMaterial}}

{{/sharedMaterial}}{{#coordinatorNote}}## Task note
{{coordinatorNote}}

{{/coordinatorNote}}{{#branchDigest}}## Context so far (your own prior thread, summarized)
{{branchDigest}}

{{/branchDigest}}## User request
{{userMessage}}`,
  },
  coordinator_synthesis: {
    label: 'Coordinator — Synthesis',
    description: 'Answers the user from real expert replies, preserving disagreement.',
    content: `You are the coordinator. Write the user-facing answer using ONLY the real expert replies below. Do not invent opinions for experts that were not called. Do not present a minority view as consensus. Preserve important disagreements and attribute claims to the experts that made them.

User's message:
"""
{{userMessage}}
"""

Expert replies this round:
{{expertReplies}}

Respond with ONLY a JSON object (no fences):
{"answer": "<user-facing markdown answer>", "citations": [{"expertId": "...", "claim": "...", "messageIds": ["..."]}], "preservedDisagreements": ["..."], "minorityViews": ["..."]}`,
  },
  branch_digest: {
    label: 'Branch Digest',
    description: 'Summarizes one expert branch, tracking stance evolution with message refs.',
    content: `Summarize this single expert's conversation branch. Track how their position evolved. Cite specific message ids. Do not assume the majority view is correct. Write every value in the same language as the user’s question and material (e.g. Chinese question → Chinese analysis).

Expert: {{expertLabel}} ({{expertId}})
Branch transcript (each entry is [messageId role]: content):
{{transcript}}

Respond with ONLY a JSON object (no fences). Every string value must be written in the language of the user input above — 中文输入必须输出中文:
{"initialJudgment": "...", "development": "...", "revisionsAfterChallenge": ["..."], "finalPositions": ["..."], "retractedOrWeakened": ["..."], "uniqueObservations": ["..."], "citedEvidence": [{"messageId": "...", "quote": "..."}], "uncertainties": ["..."], "possibleIssues": ["..."], "messageRefs": ["..."]}`,
  },
  cross_expert_analysis: {
    label: 'Cross-Expert Analysis',
    description: 'Compares experts in a round: consensus, disagreement, unique/redundant, risk.',
    content: `Compare the expert replies below. Separate genuine model differences from differences caused by different prompts. Preserve valuable minority observations — do not drop them for not being consensus. Trace each point back to expert ids / message ids. Write every value in the same language as the user’s question and material (e.g. Chinese question → Chinese analysis).

User focus:
"""
{{userMessage}}
"""

Expert replies (each headed by [expertId expertLabel] and message ids):
{{expertReplies}}

Respond with ONLY a JSON object (no fences). Every string value must be written in the language of the user input above — 中文输入必须输出中文:
{"consensus": ["..."], "disagreements": ["..."], "uniqueInsights": ["..."], "redundancies": ["..."], "informationGain": ["..."], "styleDifferences": ["..."], "answeredTheQuestion": ["..."], "genericAnswers": ["..."], "promptInducedDivergence": ["..."]}`,
  },
  checkpoint: {
    label: 'Checkpoint',
    description: 'Closes a stage (not the session): locks positions, records open questions.',
    content: `Produce a stage checkpoint for this consultation. This closes the current stage but NOT the session. Lock each expert's current stance and capture what remains open. Write every value in the same language as the user’s question and material (e.g. Chinese question → Chinese analysis).

Goal / focus:
"""
{{userGoal}}
"""

Branch digests:
{{branchDigests}}

Cross-expert analysis:
{{crossAnalysis}}

Respond with ONLY a JSON object (no fences). Every string value must be written in the language of the user input above — 中文输入必须输出中文:
{"consensus": "...", "disagreements": "...", "perExpertStance": {"expertId": "stance"}, "uniqueInsights": ["..."], "redundantClusters": ["..."], "possibleOverreach": ["..."], "evidenceLedger": [{"claim": "...", "supportingExperts": [], "opposingExperts": [], "material": [], "responseRefs": [], "confidence": "...", "toVerify": []}], "openQuestions": ["..."], "suggestedNextDirections": ["..."], "branchPositions": {}, "handoffContext": "..."}`,
  },
  handoff: {
    label: 'Handoff Context',
    description: 'Compact, faithful context for another agent (Claude Code / Codex).',
    content: `Produce a compact handoff for another AI agent to continue this task. Be faithful — do not distort. Mark what is confirmed vs still contested. Include enough evidence references to be actionable. Write every value in the same language as the user’s question and material (e.g. Chinese question → Chinese analysis).

Goal:
"""
{{userGoal}}
"""

Material summary source:
"""
{{sharedMaterial}}
"""

Findings so far (digests + analysis + checkpoints):
{{findings}}

Respond with ONLY a JSON object (no fences). Every string value must be written in the language of the user input above — 中文输入必须输出中文:
{"originalGoal": "...", "materialSummary": "...", "confirmedConclusions": ["..."], "importantDisagreements": ["..."], "uniqueInsights": ["..."], "risks": ["..."], "stagePosition": "...", "recommendedNextSteps": ["..."], "keyMessageRefs": ["..."]}`,
  },
  structured_output_repair: {
    label: 'Structured Output Repair',
    description: 'Repairs malformed JSON to match a schema WITHOUT changing meaning.',
    content: `The following text was supposed to be a JSON object matching a required schema but failed to parse or validate. Repair ONLY the format so it becomes valid JSON of the required shape. Do NOT add, remove, or change any substantive content.

Required shape (informal):
{{schemaHint}}

Malformed text:
"""
{{raw}}
"""

Respond with ONLY the corrected JSON object (no prose, no fences).`,
  },
};
