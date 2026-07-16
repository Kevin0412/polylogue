import type { PromptTemplateService } from '../../prompts/prompt-service.ts';
import type { LlmClient } from './llm-client.ts';

export interface CoordinatorModel {
  modelId: string;
  channelId: string | null;
}

/** A structured-output repair function bound to the coordinator model. */
export function makeRepairFn(
  llm: LlmClient,
  prompts: PromptTemplateService,
  coord: CoordinatorModel,
  consultationId?: string,
): (raw: string, schemaHint: string) => Promise<string> {
  return async (raw, schemaHint) => {
    const rendered = prompts.render('structured_output_repair', { raw, schemaHint });
    const result = await llm.complete({
      modelId: coord.modelId,
      channelId: coord.channelId,
      messages: [{ role: 'user', content: rendered.text }],
      consultationId,
    });
    return result.text;
  };
}
