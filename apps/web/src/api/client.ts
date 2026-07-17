import type {
  Channel,
  ConfigBundle,
  Consultation,
  ConsultationDetail,
  Expert,
  ExpertSet,
  Attachment,
  Family,
  Model,
} from './types.ts';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      if (err.error?.message) message = err.error.message;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  del: <T>(path: string) => request<T>('DELETE', path),

  // config
  config: () => request<ConfigBundle>('GET', '/config'),
  updateSettings: (section: 'coordinator' | 'analysis' | 'general', patch: Record<string, unknown>) => request('PUT', `/config/${section}`, patch),
  importConfig: (bundle: unknown) => request('POST', '/config/import', bundle),
  createFamily: (input: Partial<Family>) => request<Family>('POST', '/families', input),
  createModel: (input: Partial<Model>) => request<Model>('POST', '/models', input),
  updateModel: (id: string, patch: Partial<Model>) => request<Model>('PUT', `/models/${id}`, patch),
  cloneModel: (id: string) => request<Model>('POST', `/models/${id}/clone`),
  deleteModel: (id: string) => request('DELETE', `/models/${id}`),
  createChannel: (input: Partial<Channel>) => request<Channel>('POST', '/channels', input),
  updateChannel: (id: string, patch: Partial<Channel>) => request<Channel>('PUT', `/channels/${id}`, patch),
  deleteChannel: (id: string) => request('DELETE', `/channels/${id}`),
  testChannel: (id: string) => request('POST', `/channels/${id}/test`),
  setChannelSecret: (id: string, value: string) => request<Channel>('PUT', `/channels/${id}/secret`, { value }),
  clearChannelSecret: (id: string) => request<Channel>('DELETE', `/channels/${id}/secret`),
  createExpert: (input: Partial<Expert>) => request<Expert>('POST', '/experts', input),
  updateExpert: (id: string, patch: Partial<Expert>) => request<Expert>('PUT', `/experts/${id}`, patch),
  testExpert: (id: string) => request<{ ok: boolean; text: string | null; error: string | null }>('POST', `/experts/${id}/test`, {}),
  createExpertSet: (input: Partial<ExpertSet>) => request<ExpertSet>('POST', '/expert-sets', input),
  updateExpertSet: (id: string, patch: Partial<ExpertSet>) => request<ExpertSet>('PUT', `/expert-sets/${id}`, patch),
  deleteExpertSet: (id: string) => request('DELETE', `/expert-sets/${id}`),
  savePromptVersion: (templateId: string, content: string, notes?: string) => request('POST', `/prompts/${templateId}/versions`, { content, notes }),
  restorePrompt: (key: string) => request('POST', `/prompts/${key}/restore`),

  // consultations
  listConsultations: () => request<Consultation[]>('GET', '/consultations'),
  getConsultation: (id: string) => request<ConsultationDetail>('GET', `/consultations/${id}`),
  createConsultation: (input: Record<string, unknown>) => request<Consultation>('POST', '/consultations', input),
  updateConsultation: (id: string, patch: Record<string, unknown>) => request<Consultation>('PATCH', `/consultations/${id}`, patch),
  addExperts: (id: string, expertIds: string[]) => request('POST', `/consultations/${id}/experts`, { expertIds }),
  createAttachment: (id: string, input: Omit<Attachment, 'id' | 'consultationId' | 'createdAt'>) =>
    request<Attachment>('POST', `/consultations/${id}/attachments`, input),
  deleteAttachment: (id: string, attachmentId: string) => request('DELETE', `/consultations/${id}/attachments/${attachmentId}`),
  manualRound: (id: string, body: Record<string, unknown>) => request('POST', `/consultations/${id}/rounds/manual`, body),
  broadcast: (id: string, body: Record<string, unknown>) => request('POST', `/consultations/${id}/broadcast`, body),
  askExpert: (id: string, expertId: string, prompt: string) => request('POST', `/consultations/${id}/experts/${expertId}/ask`, { prompt }),
  agentRound: (id: string, message: string) => request('POST', `/consultations/${id}/rounds/agent`, { message }),
  resynthesize: (id: string, roundId: string) => request('POST', `/consultations/${id}/rounds/${roundId}/resynthesize`, {}),
  executeAgentPlan: (id: string, roundId: string) => request('POST', `/consultations/${id}/rounds/${roundId}/execute`, {}),
  manualReply: (dispatchId: string, text: string) => request('POST', `/dispatches/${dispatchId}/manual-reply`, { text }),
  retry: (invocationId: string) => request('POST', `/invocations/${invocationId}/retry`),
  fallback: (invocationId: string) => request('POST', `/invocations/${invocationId}/fallback`),
  cancel: (invocationId: string) => request('POST', `/invocations/${invocationId}/cancel`),
  generateArtifacts: (id: string, types?: string[]) => request(`POST`, `/consultations/${id}/artifacts`, { types }),
  comparison: (id: string) => request(`GET`, `/consultations/${id}/comparison`),
  createCheckpoint: (id: string) => request('POST', `/consultations/${id}/checkpoints`),
  handoff: (id: string) => request(`GET`, `/consultations/${id}/handoff`),
};
