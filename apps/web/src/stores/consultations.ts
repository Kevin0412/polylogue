import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../api/client.ts';
import { subscribeEvents } from '../api/sse.ts';
import type { Consultation, ConsultationDetail } from '../api/types.ts';

export const useConsultationsStore = defineStore('consultations', () => {
  const list = ref<Consultation[]>([]);
  const detail = ref<ConsultationDetail | null>(null);
  const busy = ref(false);
  const error = ref<string | null>(null);
  /** Optimistic echo of the message just sent, shown until the real row arrives. */
  const outgoing = ref<{ consultationId: string; text: string; expertIds: string[]; at: number } | null>(null);
  /** Live streamed deltas per invocation id — answer text and plaintext chain-of-thought. */
  const live = ref<Record<string, { text: string; reasoning: string }>>({});

  function noteOutgoing(consultationId: string, text: string, expertIds: string[]): void {
    outgoing.value = { consultationId, text, expertIds, at: Date.now() };
  }

  /** Drop live buffers for invocations that are no longer in flight. */
  function pruneLive(d: ConsultationDetail): void {
    const inFlight = new Set<string>();
    for (const round of d.rounds) {
      for (const dispatch of round.dispatches) {
        const last = dispatch.invocations.at(-1);
        if (last && ['queued', 'running', 'streaming'].includes(last.status)) inFlight.add(last.id);
      }
    }
    const next: Record<string, { text: string; reasoning: string }> = {};
    for (const [key, value] of Object.entries(live.value)) {
      if (inFlight.has(key)) next[key] = value;
    }
    live.value = next;
  }
  let unsubscribe: (() => void) | null = null;
  let reloadTimer: ReturnType<typeof setTimeout> | null = null;

  async function loadList(): Promise<void> {
    list.value = await api.listConsultations();
  }

  async function open(id: string): Promise<void> {
    detail.value = await api.getConsultation(id);
    live.value = {};
    // Keep the sidebar in sync — a consultation created seconds ago is not in the list yet.
    if (!list.value.some((c) => c.id === id)) void loadList();
    unsubscribe?.();
    unsubscribe = subscribeEvents(id, (event) => {
      // Streamed deltas render directly and must not keep resetting the reload debounce.
      if (event.type === 'invocation.chunk' && typeof event.invocationId === 'string' && typeof event.delta === 'string') {
        const entry = live.value[event.invocationId] ?? { text: '', reasoning: '' };
        if (event.kind === 'reasoning') entry.reasoning += event.delta;
        else entry.text += event.delta;
        live.value = { ...live.value, [event.invocationId]: entry };
        return;
      }
      scheduleReload(id);
    });
    // A round fired right before subscribing (e.g. straight from the home page)
    // emits no event we can see — pick it up with one delayed refresh.
    setTimeout(() => scheduleReload(id), 900);
  }

  function close(): void {
    unsubscribe?.();
    unsubscribe = null;
    detail.value = null;
  }

  /** Debounced reload so a burst of SSE events triggers one refresh. */
  function scheduleReload(id: string): void {
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      void api.getConsultation(id).then((d) => {
        detail.value = d;
        pruneLive(d);
      });
      void loadList(); // titles/ordering follow activity
    }, 250);
  }

  /** Public nudge: refresh the open consultation (and list) soon. */
  function refresh(): void {
    if (detail.value) scheduleReload(detail.value.consultation.id);
    else void loadList();
  }

  async function run(action: () => Promise<unknown>): Promise<void> {
    busy.value = true;
    error.value = null;
    try {
      await action();
      if (detail.value) detail.value = await api.getConsultation(detail.value.consultation.id);
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err);
    } finally {
      busy.value = false;
    }
  }

  /**
   * Fire a send without blocking the UI. Model calls can run for tens of
   * seconds; progress arrives via SSE, transport errors land in `error`.
   */
  function send(action: () => Promise<unknown>): void {
    error.value = null;
    void action()
      .then(() => {
        if (detail.value) scheduleReload(detail.value.consultation.id);
      })
      .catch((err) => {
        error.value = err instanceof Error ? err.message : String(err);
        if (detail.value) scheduleReload(detail.value.consultation.id);
      });
  }

  return { list, detail, busy, error, outgoing, live, noteOutgoing, loadList, open, close, run, send, refresh };
});
