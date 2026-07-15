import type { InteractionMode, MessageRole } from './enums.ts';

/** A full consultation ("会诊"). Long material is stored once, referenced by ID. */
export interface Consultation {
  id: string;
  title: string;
  interactionMode: InteractionMode;
  originPrompt: string;
  sharedMaterial: string;
  status: 'active' | 'archived';
  premiumEnabled: boolean;
  perRoundBudgetUsd: number | null;
  perConsultationBudgetUsd: number | null;
  /** Optional overrides on top of the global coordinator settings. */
  coordinatorOverrides: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

/** Membership of an expert in a consultation (selected roster). */
export interface ConsultationExpert {
  consultationId: string;
  expertId: string;
  pinned: boolean;
  addedAt: string;
}

/** A user-visible round. Organizes one human turn + dispatches + replies. */
export interface Round {
  id: string;
  consultationId: string;
  index: number;
  mode: InteractionMode;
  humanMessageId: string | null;
  dispatchPlanId: string | null;
  coordinatorMessageId: string | null;
  createdAt: string;
}

/**
 * An expert's independent conversation branch. Branches are NEVER merged in the
 * data layer, even if two models answer identically.
 */
export interface Branch {
  id: string;
  consultationId: string;
  expertId: string;
  createdAt: string;
}

/** A logical conversation message — the single source of truth for a branch. */
export interface Message {
  id: string;
  consultationId: string;
  branchId: string | null;
  roundId: string | null;
  role: MessageRole;
  content: string;
  authorExpertId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

/**
 * Provider session state, keyed by (branch, channel). Switching channels must not
 * assume the new channel knows an old channel's session.
 */
export interface ChannelSessionState {
  id: string;
  consultationId: string;
  branchId: string;
  channelId: string;
  providerSessionId: string | null;
  updatedAt: string;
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
