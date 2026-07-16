import type { CoordinatorSettings, DispatchPlan, ExpertProfile } from '@polylogue/domain';

export interface NormalizedDispatch {
  expertId: string;
  prompt: string;
  purpose: string;
}

/** Apply hard settings to the model proposal before it is shown or executed. */
export function applyPlanPolicy(
  proposed: DispatchPlan,
  roster: ExpertProfile[],
  userMessage: string,
  roundIndex: number,
  settings: CoordinatorSettings,
): DispatchPlan {
  let strategy = proposed.strategy;
  if (strategy === 'no_call' && !(proposed.directAnswerAllowed && settings.allowDirectAnswer)) strategy = 'verbatim_broadcast';
  if (strategy === 'specialized' && !settings.allowSpecializedRewrite) strategy = 'verbatim_broadcast';
  if (settings.requireVerbatimUserText && strategy !== 'no_call') strategy = 'verbatim_broadcast';
  if (strategy === 'no_call') return { ...proposed, strategy, dispatches: [] };

  const validIds = new Set(roster.map((expert) => expert.id));
  const seen = new Set<string>();
  let dispatches = proposed.dispatches.filter((dispatch) => {
    if (!validIds.has(dispatch.expertId) || seen.has(dispatch.expertId)) return false;
    seen.add(dispatch.expertId);
    return true;
  });
  const forceAll = roundIndex === 0 && settings.firstRoundCallsAll;
  const target = forceAll ? roster.length : Math.min(settings.maxExperts, Math.max(settings.minExperts, dispatches.length));
  for (const expert of roster) {
    if (dispatches.length >= target) break;
    if (!seen.has(expert.id)) {
      seen.add(expert.id);
      dispatches.push({ expertId: expert.id, prompt: userMessage, purpose: 'coordinator policy selection', expectsNovelPerspective: true });
    }
  }
  if (!forceAll) dispatches = dispatches.slice(0, settings.maxExperts);
  if (strategy === 'verbatim_broadcast' || strategy === 'wrapped_broadcast') {
    dispatches = dispatches.map((dispatch) => ({ ...dispatch, prompt: userMessage }));
  }
  return { ...proposed, strategy, dispatches };
}

export function normalizePlan(plan: DispatchPlan, roster: ExpertProfile[], userMessage: string): NormalizedDispatch[] {
  const validIds = new Set(roster.map((expert) => expert.id));
  const verbatim = plan.strategy === 'verbatim_broadcast' || plan.strategy === 'wrapped_broadcast';
  return plan.dispatches
    .filter((dispatch) => validIds.has(dispatch.expertId))
    .map((dispatch) => ({
      expertId: dispatch.expertId,
      prompt: verbatim ? userMessage : dispatch.prompt,
      purpose: dispatch.purpose,
    }));
}
