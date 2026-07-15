import type { Clock } from '@polylogue/shared';
import { newId, NotFoundError } from '@polylogue/shared';
import type { PromptTemplate, PromptTemplateKey, PromptTemplateVersion } from '@polylogue/domain';
import { PROMPT_TEMPLATE_KEYS } from '@polylogue/domain';
import type { PromptRepository } from '../ports/repositories.ts';
import { DEFAULT_PROMPTS } from './defaults.ts';

export type PromptVars = Record<string, string | number | boolean | null | undefined>;

/**
 * Minimal template renderer: `{{key}}` substitution plus `{{#key}}...{{/key}}`
 * optional sections (included only when the value is a non-empty string). Kept
 * deliberately tiny — we do not need a full templating engine.
 */
export function renderTemplate(content: string, vars: PromptVars): string {
  const sectioned = content.replace(
    /\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,
    (_m, key: string, body: string) => {
      const value = vars[key];
      return value != null && String(value).trim() !== '' ? body : '';
    },
  );
  return sectioned.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => {
    const value = vars[key];
    return value == null ? '' : String(value);
  });
}

export interface RenderedPrompt {
  text: string;
  templateVersionId: string;
}

export interface TemplateWithVersions {
  template: PromptTemplate;
  versions: PromptTemplateVersion[];
  activeVersion: PromptTemplateVersion | null;
}

export class PromptTemplateService {
  constructor(
    private readonly repo: PromptRepository,
    private readonly clock: Clock,
  ) {}

  /** Seed any missing templates from the shipped defaults. Idempotent. */
  seedDefaults(): void {
    for (const key of PROMPT_TEMPLATE_KEYS) {
      if (this.repo.getTemplateByKey(key)) continue;
      const def = DEFAULT_PROMPTS[key];
      const now = this.clock.now();
      const templateId = newId('tmpl');
      const versionId = newId('tmplv');
      this.repo.saveTemplate({
        id: templateId,
        key,
        label: def.label,
        description: def.description,
        activeVersionId: versionId,
        createdAt: now,
        updatedAt: now,
      });
      this.repo.saveVersion({
        id: versionId,
        templateId,
        version: 1,
        content: def.content,
        notes: 'shipped default',
        isDefault: true,
        createdAt: now,
      });
    }
  }

  getActiveVersion(key: PromptTemplateKey): { template: PromptTemplate; version: PromptTemplateVersion } {
    const template = this.repo.getTemplateByKey(key);
    if (!template) throw new NotFoundError('PromptTemplate', key);
    const version = template.activeVersionId ? this.repo.getVersion(template.activeVersionId) : null;
    if (!version) throw new NotFoundError('PromptTemplateVersion', template.activeVersionId ?? key);
    return { template, version };
  }

  render(key: PromptTemplateKey, vars: PromptVars): RenderedPrompt {
    const { version } = this.getActiveVersion(key);
    return { text: renderTemplate(version.content, vars), templateVersionId: version.id };
  }

  list(): TemplateWithVersions[] {
    return this.repo.listTemplates().map((template) => {
      const versions = this.repo.listVersions(template.id);
      const activeVersion = template.activeVersionId
        ? versions.find((v) => v.id === template.activeVersionId) ?? null
        : null;
      return { template, versions, activeVersion };
    });
  }

  createVersion(templateId: string, content: string, notes: string | null): PromptTemplateVersion {
    const template = this.repo.getTemplate(templateId);
    if (!template) throw new NotFoundError('PromptTemplate', templateId);
    const now = this.clock.now();
    const version: PromptTemplateVersion = {
      id: newId('tmplv'),
      templateId,
      version: this.repo.nextVersionNumber(templateId),
      content,
      notes,
      isDefault: false,
      createdAt: now,
    };
    this.repo.saveVersion(version);
    this.repo.saveTemplate({ ...template, activeVersionId: version.id, updatedAt: now });
    return version;
  }

  setActiveVersion(templateId: string, versionId: string): void {
    const template = this.repo.getTemplate(templateId);
    if (!template) throw new NotFoundError('PromptTemplate', templateId);
    const version = this.repo.getVersion(versionId);
    if (!version || version.templateId !== templateId) throw new NotFoundError('PromptTemplateVersion', versionId);
    this.repo.saveTemplate({ ...template, activeVersionId: versionId, updatedAt: this.clock.now() });
  }

  /** Create a fresh version whose content matches the shipped default and activate it. */
  restoreDefault(key: PromptTemplateKey): PromptTemplateVersion {
    const template = this.repo.getTemplateByKey(key);
    if (!template) throw new NotFoundError('PromptTemplate', key);
    return this.createVersion(template.id, DEFAULT_PROMPTS[key].content, 'restored default');
  }
}
