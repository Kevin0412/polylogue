/** The stable keys of the internal prompt templates (plan §6.6 / §12). */
export const PROMPT_TEMPLATE_KEYS = [
  'coordinator_plan',
  'expert_prompt_wrapper',
  'coordinator_synthesis',
  'branch_digest',
  'cross_expert_analysis',
  'checkpoint',
  'handoff',
  'structured_output_repair',
] as const;

export type PromptTemplateKey = (typeof PROMPT_TEMPLATE_KEYS)[number];

/** A versioned, editable internal prompt. Never hard-coded in service code. */
export interface PromptTemplate {
  id: string;
  key: PromptTemplateKey;
  label: string;
  description: string;
  activeVersionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PromptTemplateVersion {
  id: string;
  templateId: string;
  version: number;
  content: string;
  notes: string | null;
  /** True when this version matches the shipped default (enables "restore default"). */
  isDefault: boolean;
  createdAt: string;
}
