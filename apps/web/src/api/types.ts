export interface Family {
  id: string;
  key: string;
  label: string;
  origin: 'overseas' | 'domestic' | 'other';
  sortOrder: number;
}

export interface Model {
  id: string;
  label: string;
  familyId: string;
  providerModelId: string;
  capabilities: string[];
  contextLimit: number;
  outputLimit: number;
  vision: boolean;
  streaming: boolean;
  reasoning: boolean;
  costTier: string;
  inputPricePerMToken: number | null;
  outputPricePerMToken: number | null;
  reasoningEffort: 'low' | 'medium' | 'high' | null;
  extraParams: Record<string, unknown>;
  enabled: boolean;
}

export interface Route {
  id: string;
  channelId: string;
  modelId: string;
  priority: number;
  costTier: string;
  allowAutoFallback: boolean;
  enabled: boolean;
}

export interface Expert {
  id: string;
  label: string;
  familyId: string;
  description: string;
  tags: string[];
  enabled: boolean;
  systemPrompt: string | null;
  systemPromptEnabled: boolean;
  routes: Route[];
  defaultParticipation: boolean;
  premium: boolean;
}

export interface ExpertSet {
  id: string;
  key: string;
  label: string;
  description: string;
  expertIds: string[];
  builtin: boolean;
}

export interface Readiness {
  status: string;
  detail: string | null;
  lastError: string | null;
  checkedAt: string | null;
}

export interface Channel {
  id: string;
  label: string;
  adapterType: string;
  baseUrl: string | null;
  secretRef: string | null;
  cliBinary: string | null;
  cliArgs: string[];
  enabled: boolean;
  priority: number;
  capabilities: Record<string, boolean>;
  readiness: Readiness;
  secretPresent?: boolean;
}

export interface PromptVersion {
  id: string;
  version: number;
  content: string;
  notes: string | null;
  isDefault: boolean;
}
export interface PromptTemplateView {
  template: { id: string; key: string; label: string; description: string; activeVersionId: string | null };
  versions: PromptVersion[];
  activeVersion: PromptVersion | null;
}

export interface Settings {
  coordinator: Record<string, unknown>;
  analysis: Record<string, unknown>;
  general: Record<string, unknown>;
}

export interface ConfigBundle {
  settings: Settings;
  families: Family[];
  models: Model[];
  channels: Channel[];
  experts: Expert[];
  expertSets: ExpertSet[];
  prompts: PromptTemplateView[];
  adapters: string[];
}

export interface Consultation {
  id: string;
  title: string;
  interactionMode: 'manual' | 'agent';
  status: 'active' | 'archived';
  originPrompt: string;
  sharedMaterial: string;
  premiumEnabled: boolean;
  perRoundBudgetUsd: number | null;
  perConsultationBudgetUsd: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  branchId: string | null;
  roundId: string | null;
  role: string;
  content: string;
  authorExpertId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface Invocation {
  id: string;
  dispatchId: string;
  expertId: string;
  modelId: string | null;
  channelId: string | null;
  attempt: number;
  status: string;
  parsedResponse: string | null;
  usage: { inputTokens: number | null; outputTokens: number | null; totalTokens: number | null } | null;
  estimatedCost: number | null;
  costType: string;
  errorClass: string;
  rawError: string | null;
  actualPrompt: string;
  requestMetadata: Record<string, unknown>;
}

export interface Dispatch {
  id: string;
  consultationId: string;
  roundId: string;
  branchId: string;
  expertId: string;
  finalExpertPrompt: string;
  strategy: string;
  generatedBy: string;
  status: string;
  purpose: string | null;
}

export interface DispatchView {
  dispatch: Dispatch;
  invocations: Invocation[];
  assistantMessage: Message | null;
}

export interface RoundView {
  round: { id: string; consultationId: string; index: number; mode: string; humanMessageId: string | null; coordinatorMessageId: string | null; dispatchPlanId: string | null; createdAt: string };
  humanMessage: Message | null;
  planMessage: Message | null;
  coordinatorMessage: Message | null;
  dispatches: DispatchView[];
}

export interface BranchView {
  branch: { id: string; expertId: string };
  expert: Expert | null;
  messages: Message[];
}

export interface Artifact {
  id: string;
  type: string;
  branchId: string | null;
  title: string | null;
  structuredResult: unknown;
  rawResult: string;
  generatorModelId?: string | null;
  createdAt: string;
}

export interface Attachment {
  id: string;
  consultationId: string;
  kind: 'text' | 'image' | 'file';
  name: string;
  mimeType: string | null;
  content: string | null;
  byteSize: number | null;
  createdAt: string;
}

export interface ConsultationDetail {
  consultation: Consultation;
  experts: Array<{ membership: { expertId: string; pinned: boolean }; expert: Expert | null; branchId: string | null }>;
  rounds: RoundView[];
  branches: BranchView[];
  artifacts: Artifact[];
  checkpoints: Array<{ id: string; index: number; data: unknown; branchPositions: Record<string, string>; createdAt: string }>;
  memory: { version: number; data: unknown } | null;
  usage: unknown[];
  pendingManual: Dispatch[];
  attachments: Attachment[];
}
