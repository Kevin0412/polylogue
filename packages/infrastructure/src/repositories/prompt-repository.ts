import type { PromptTemplate, PromptTemplateKey, PromptTemplateVersion } from '@polylogue/domain';
import type { PromptRepository } from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { toBool, fromBool } from '../db/mappers.ts';

interface TemplateRow {
  id: string;
  key: string;
  label: string;
  description: string;
  active_version_id: string | null;
  created_at: string;
  updated_at: string;
}

interface VersionRow {
  id: string;
  template_id: string;
  version: number;
  content: string;
  notes: string | null;
  is_default: number;
  created_at: string;
}

function toTemplate(row: TemplateRow): PromptTemplate {
  return {
    id: row.id,
    key: row.key as PromptTemplateKey,
    label: row.label,
    description: row.description,
    activeVersionId: row.active_version_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toVersion(row: VersionRow): PromptTemplateVersion {
  return {
    id: row.id,
    templateId: row.template_id,
    version: row.version,
    content: row.content,
    notes: row.notes,
    isDefault: toBool(row.is_default),
    createdAt: row.created_at,
  };
}

export class SqlitePromptRepository implements PromptRepository {
  constructor(private readonly db: Db) {}

  listTemplates(): PromptTemplate[] {
    return this.db.prepare('SELECT * FROM prompt_templates ORDER BY key').all().map((r) => toTemplate(r as TemplateRow));
  }

  getTemplate(id: string): PromptTemplate | null {
    const row = this.db.prepare('SELECT * FROM prompt_templates WHERE id = ?').get(id);
    return row ? toTemplate(row as TemplateRow) : null;
  }

  getTemplateByKey(key: string): PromptTemplate | null {
    const row = this.db.prepare('SELECT * FROM prompt_templates WHERE key = ?').get(key);
    return row ? toTemplate(row as TemplateRow) : null;
  }

  saveTemplate(template: PromptTemplate): void {
    this.db
      .prepare(
        `INSERT INTO prompt_templates (id, key, label, description, active_version_id, created_at, updated_at)
         VALUES (@id, @key, @label, @description, @activeVersionId, @createdAt, @updatedAt)
         ON CONFLICT(id) DO UPDATE SET
           label = excluded.label, description = excluded.description,
           active_version_id = excluded.active_version_id, updated_at = excluded.updated_at`,
      )
      .run(template);
  }

  listVersions(templateId: string): PromptTemplateVersion[] {
    return this.db
      .prepare('SELECT * FROM prompt_template_versions WHERE template_id = ? ORDER BY version DESC')
      .all(templateId)
      .map((r) => toVersion(r as VersionRow));
  }

  getVersion(id: string): PromptTemplateVersion | null {
    const row = this.db.prepare('SELECT * FROM prompt_template_versions WHERE id = ?').get(id);
    return row ? toVersion(row as VersionRow) : null;
  }

  nextVersionNumber(templateId: string): number {
    const row = this.db
      .prepare('SELECT COALESCE(MAX(version), 0) + 1 AS next FROM prompt_template_versions WHERE template_id = ?')
      .get(templateId) as { next: number };
    return row.next;
  }

  saveVersion(version: PromptTemplateVersion): void {
    this.db
      .prepare(
        `INSERT INTO prompt_template_versions (id, template_id, version, content, notes, is_default, created_at)
         VALUES (@id, @templateId, @version, @content, @notes, @isDefault, @createdAt)
         ON CONFLICT(id) DO UPDATE SET content = excluded.content, notes = excluded.notes`,
      )
      .run({
        id: version.id,
        templateId: version.templateId,
        version: version.version,
        content: version.content,
        notes: version.notes,
        isDefault: fromBool(version.isDefault),
        createdAt: version.createdAt,
      });
  }
}
