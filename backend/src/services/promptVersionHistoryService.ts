import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';

export type SourceTable = 'ma_prompts' | 'ma_behavior_principles' | 'ma_eval_graders';

export interface VersionHistoryEntry {
  id: string;
  sourceTable: SourceTable;
  sourceId: string;
  version: number;
  content: string;
  editedAt: string;
}

interface HistoryRow {
  id: string;
  source_table: string;
  source_id: string;
  version: number;
  content: string;
  edited_at: string;
}

class PromptVersionHistoryService {

  async snapshot(sourceTable: SourceTable, sourceId: string, content: Record<string, any>): Promise<void> {
    const maxRow = await db.get<{ max_v: number | null }>(
      'SELECT MAX(version) as max_v FROM prompt_edit_history WHERE source_table = ? AND source_id = ?',
      [sourceTable, sourceId]
    );
    const nextVersion = ((maxRow?.max_v) ?? 0) + 1;

    await db.run(
      `INSERT INTO prompt_edit_history (id, source_table, source_id, version, content, edited_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [uuidv4(), sourceTable, sourceId, nextVersion, JSON.stringify(content), new Date().toISOString()]
    );
  }

  async getHistory(sourceTable: SourceTable, sourceId: string): Promise<VersionHistoryEntry[]> {
    const rows = await db.all<HistoryRow>(
      'SELECT * FROM prompt_edit_history WHERE source_table = ? AND source_id = ? ORDER BY version DESC',
      [sourceTable, sourceId]
    );
    return rows.map(r => ({
      id: r.id,
      sourceTable: r.source_table as SourceTable,
      sourceId: r.source_id,
      version: r.version,
      content: r.content,
      editedAt: r.edited_at
    }));
  }

  async getVersion(historyId: string): Promise<VersionHistoryEntry | null> {
    const row = await db.get<HistoryRow>(
      'SELECT * FROM prompt_edit_history WHERE id = ?',
      [historyId]
    );
    if (!row) return null;
    return {
      id: row.id,
      sourceTable: row.source_table as SourceTable,
      sourceId: row.source_id,
      version: row.version,
      content: row.content,
      editedAt: row.edited_at
    };
  }

  async rollback(historyId: string): Promise<void> {
    const entry = await this.getVersion(historyId);
    if (!entry) throw new Error('版本记录不存在');

    const parsed = JSON.parse(entry.content);

    switch (entry.sourceTable) {
      case 'ma_prompts':
        await this.rollbackMaPrompt(entry.sourceId, parsed);
        break;
      case 'ma_behavior_principles':
        await this.rollbackBehaviorPrinciple(entry.sourceId, parsed);
        break;
      case 'ma_eval_graders':
        await this.rollbackGrader(entry.sourceId, parsed);
        break;
    }
  }

  private async rollbackMaPrompt(sourceId: string, data: any): Promise<void> {
    const current = await db.get<any>('SELECT * FROM ma_prompts WHERE id = ?', [sourceId]);
    if (!current) throw new Error('原始记录不存在');

    await this.snapshot('ma_prompts', sourceId, {
      name: current.name,
      template: current.template,
      variables: current.variables,
      user_message: current.user_message
    });

    const now = new Date().toISOString();
    await db.run(
      `UPDATE ma_prompts SET name = ?, template = ?, variables = ?, user_message = ?, updated_at = ? WHERE id = ?`,
      [data.name, data.template, data.variables, data.user_message ?? null, now, sourceId]
    );
  }

  private async rollbackBehaviorPrinciple(sourceId: string, data: any): Promise<void> {
    const current = await db.get<any>('SELECT * FROM ma_behavior_principles WHERE id = ?', [sourceId]);
    if (!current) throw new Error('原始记录不存在');

    await this.snapshot('ma_behavior_principles', sourceId, {
      principles_content: current.principles_content
    });

    const now = new Date().toISOString();
    await db.run(
      `UPDATE ma_behavior_principles SET principles_content = ?, version = version + 1, updated_at = ? WHERE id = ?`,
      [data.principles_content, now, sourceId]
    );
  }

  private async rollbackGrader(sourceId: string, data: any): Promise<void> {
    const current = await db.get<any>('SELECT * FROM ma_eval_graders WHERE id = ?', [sourceId]);
    if (!current) throw new Error('原始记录不存在');

    await this.snapshot('ma_eval_graders', sourceId, {
      name: current.name,
      description: current.description,
      prompt_template: current.prompt_template
    });

    const now = new Date().toISOString();
    await db.run(
      `UPDATE ma_eval_graders SET name = ?, description = ?, prompt_template = ?, updated_at = ? WHERE id = ?`,
      [data.name, data.description, data.prompt_template, now, sourceId]
    );
  }
}

export const promptVersionHistoryService = new PromptVersionHistoryService();
