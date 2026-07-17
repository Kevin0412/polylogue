import type {
  AnalysisArtifact,
  ArtifactSource,
  Attachment,
  Branch,
  ChannelInstance,
  ChannelSessionState,
  Checkpoint,
  Consultation,
  ConsultationExpert,
  ConsultationMemory,
  Dispatch,
  ExpertProfile,
  ExpertSet,
  Invocation,
  InvocationChunk,
  Message,
  ModelFamily,
  ModelProfile,
  PromptTemplate,
  PromptTemplateVersion,
  Round,
  UsageRecord,
} from '@polylogue/domain';

export interface ModelFamilyRepository {
  list(): ModelFamily[];
  get(id: string): ModelFamily | null;
  getByKey(key: string): ModelFamily | null;
  save(family: ModelFamily): void;
  delete(id: string): void;
}

export interface ModelProfileRepository {
  list(): ModelProfile[];
  get(id: string): ModelProfile | null;
  save(model: ModelProfile): void;
  delete(id: string): void;
}

export interface ChannelRepository {
  list(): ChannelInstance[];
  get(id: string): ChannelInstance | null;
  save(channel: ChannelInstance): void;
  delete(id: string): void;
}

export interface ExpertRepository {
  list(): ExpertProfile[];
  get(id: string): ExpertProfile | null;
  /** Persists the expert and replaces its route chain atomically. */
  save(expert: ExpertProfile): void;
  delete(id: string): void;
}

export interface ExpertSetRepository {
  list(): ExpertSet[];
  get(id: string): ExpertSet | null;
  getByKey(key: string): ExpertSet | null;
  save(set: ExpertSet): void;
  delete(id: string): void;
}

export interface ConsultationRepository {
  list(includeArchived: boolean): Consultation[];
  get(id: string): Consultation | null;
  save(consultation: Consultation): void;
  delete(id: string): void;
  listExperts(consultationId: string): ConsultationExpert[];
  setExperts(consultationId: string, experts: ConsultationExpert[]): void;
  addExpert(entry: ConsultationExpert): void;
}

export interface RoundRepository {
  listByConsultation(consultationId: string): Round[];
  get(id: string): Round | null;
  nextIndex(consultationId: string): number;
  save(round: Round): void;
}

export interface BranchRepository {
  listByConsultation(consultationId: string): Branch[];
  get(id: string): Branch | null;
  getByExpert(consultationId: string, expertId: string): Branch | null;
  save(branch: Branch): void;
}

export interface MessageRepository {
  get(id: string): Message | null;
  listByBranch(branchId: string): Message[];
  listByConsultation(consultationId: string): Message[];
  listByRound(roundId: string): Message[];
  save(message: Message): void;
}

export interface DispatchRepository {
  get(id: string): Dispatch | null;
  listByRound(roundId: string): Dispatch[];
  listByConsultation(consultationId: string): Dispatch[];
  listPendingManual(consultationId: string): Dispatch[];
  save(dispatch: Dispatch): void;
}

export interface InvocationRepository {
  get(id: string): Invocation | null;
  listByDispatch(dispatchId: string): Invocation[];
  listByConsultation(consultationId: string): Invocation[];
  findInFlight(): Invocation[];
  save(invocation: Invocation): void;
  appendChunk(chunk: InvocationChunk): void;
  listChunks(invocationId: string): InvocationChunk[];
}

export interface ChannelSessionRepository {
  get(branchId: string, channelId: string): ChannelSessionState | null;
  save(state: ChannelSessionState): void;
}

export interface AttachmentRepository {
  listByConsultation(consultationId: string): Attachment[];
  get(id: string): Attachment | null;
  save(attachment: Attachment): void;
  delete(id: string): void;
}

export interface PromptRepository {
  listTemplates(): PromptTemplate[];
  getTemplate(id: string): PromptTemplate | null;
  getTemplateByKey(key: string): PromptTemplate | null;
  saveTemplate(template: PromptTemplate): void;
  listVersions(templateId: string): PromptTemplateVersion[];
  getVersion(id: string): PromptTemplateVersion | null;
  nextVersionNumber(templateId: string): number;
  saveVersion(version: PromptTemplateVersion): void;
}

export interface AnalysisRepository {
  listByConsultation(consultationId: string): AnalysisArtifact[];
  get(id: string): AnalysisArtifact | null;
  save(artifact: AnalysisArtifact, sources: ArtifactSource[]): void;
  deleteByType(consultationId: string, type: string): void;
  listSources(artifactId: string): ArtifactSource[];
}

export interface CheckpointRepository {
  listByConsultation(consultationId: string): Checkpoint[];
  get(id: string): Checkpoint | null;
  nextIndex(consultationId: string): number;
  save(checkpoint: Checkpoint): void;
}

export interface MemoryRepository {
  latest(consultationId: string): ConsultationMemory | null;
  listByConsultation(consultationId: string): ConsultationMemory[];
  nextVersion(consultationId: string): number;
  save(memory: ConsultationMemory): void;
}

export interface UsageRepository {
  save(record: UsageRecord): void;
  listByConsultation(consultationId: string): UsageRecord[];
  listRecent(limit: number): UsageRecord[];
}

export interface SettingsRepository {
  getRaw(key: string): unknown;
  setRaw(key: string, value: unknown): void;
  all(): Record<string, unknown>;
}

/** Aggregate of all repositories, sharing one database connection. */
export interface Repositories {
  families: ModelFamilyRepository;
  models: ModelProfileRepository;
  channels: ChannelRepository;
  experts: ExpertRepository;
  expertSets: ExpertSetRepository;
  consultations: ConsultationRepository;
  rounds: RoundRepository;
  branches: BranchRepository;
  messages: MessageRepository;
  dispatches: DispatchRepository;
  invocations: InvocationRepository;
  channelSessions: ChannelSessionRepository;
  attachments: AttachmentRepository;
  prompts: PromptRepository;
  analysis: AnalysisRepository;
  checkpoints: CheckpointRepository;
  memories: MemoryRepository;
  usage: UsageRepository;
  settings: SettingsRepository;
  /** Run a synchronous unit of work atomically. */
  transaction<T>(fn: () => T): T;
}
