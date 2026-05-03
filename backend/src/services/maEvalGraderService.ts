/**
 * MA Eval Grader 服务
 *
 * Grader CRUD 操作。Grader 是全局可复用的评分器模板，
 * 可关联到 Eval Definition 或 Task 级别。
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { promptVersionHistoryService } from './promptVersionHistoryService';
import type {
  MAEvalGrader,
  MAEvalGraderRow,
  CreateMAEvalGraderRequest,
  UpdateMAEvalGraderRequest,
  MAEvalGraderType,
  MALLMNodeType,
} from '../types/maEval';

class MAEvalGraderService {

  async getAllGraders(): Promise<MAEvalGrader[]> {
    const rows = await db.all<MAEvalGraderRow>(
      `SELECT * FROM ma_eval_graders ORDER BY is_preset DESC, created_at ASC`
    );
    return rows.map(this.mapRow);
  }

  async getActiveGraders(): Promise<MAEvalGrader[]> {
    const rows = await db.all<MAEvalGraderRow>(
      `SELECT * FROM ma_eval_graders WHERE is_active = 1
       ORDER BY is_preset DESC, created_at ASC`
    );
    return rows.map(this.mapRow);
  }

  async getGraderById(id: string): Promise<MAEvalGrader | null> {
    const row = await db.get<MAEvalGraderRow>(
      'SELECT * FROM ma_eval_graders WHERE id = ?', [id]
    );
    return row ? this.mapRow(row) : null;
  }

  async getGradersByIds(ids: string[]): Promise<MAEvalGrader[]> {
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(',');
    const rows = await db.all<MAEvalGraderRow>(
      `SELECT * FROM ma_eval_graders WHERE id IN (${placeholders})`, ids
    );
    return rows.map(this.mapRow);
  }

  async createGrader(data: CreateMAEvalGraderRequest): Promise<MAEvalGrader> {
    const id = uuidv4();
    const now = new Date().toISOString();
    const graderType: MAEvalGraderType = data.grader_type || 'conversation';
    const nodeTypes = data.applicable_node_types
      ? JSON.stringify(data.applicable_node_types)
      : null;

    await db.run(
      `INSERT INTO ma_eval_graders
       (id, name, description, prompt_template, grader_type, applicable_node_types,
        is_preset, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
      [id, data.name, data.description || null, data.prompt_template,
       graderType, nodeTypes, now, now]
    );

    return {
      id,
      name: data.name,
      description: data.description || null,
      prompt_template: data.prompt_template,
      grader_type: graderType,
      applicable_node_types: data.applicable_node_types || null,
      is_preset: false,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
  }

  async updateGrader(id: string, data: UpdateMAEvalGraderRequest): Promise<MAEvalGrader | null> {
    const existing = await db.get<MAEvalGraderRow>(
      'SELECT * FROM ma_eval_graders WHERE id = ?', [id]
    );
    if (!existing) return null;

    await promptVersionHistoryService.snapshot('ma_eval_graders', id, {
      name: existing.name,
      description: existing.description,
      prompt_template: existing.prompt_template
    });

    const sets: string[] = [];
    const params: any[] = [];

    if (data.name !== undefined) { sets.push('name = ?'); params.push(data.name); }
    if (data.description !== undefined) { sets.push('description = ?'); params.push(data.description); }
    if (data.prompt_template !== undefined) { sets.push('prompt_template = ?'); params.push(data.prompt_template); }
    if (data.is_active !== undefined) { sets.push('is_active = ?'); params.push(data.is_active ? 1 : 0); }
    if (data.grader_type !== undefined) { sets.push('grader_type = ?'); params.push(data.grader_type); }
    if (data.applicable_node_types !== undefined) {
      sets.push('applicable_node_types = ?');
      params.push(JSON.stringify(data.applicable_node_types));
    }

    if (sets.length === 0) return this.mapRow(existing);

    const now = new Date().toISOString();
    sets.push('updated_at = ?');
    params.push(now);
    params.push(id);

    await db.run(
      `UPDATE ma_eval_graders SET ${sets.join(', ')} WHERE id = ?`,
      params
    );

    const updated = await db.get<MAEvalGraderRow>(
      'SELECT * FROM ma_eval_graders WHERE id = ?', [id]
    );
    return updated ? this.mapRow(updated) : null;
  }

  async deleteGrader(id: string): Promise<void> {
    const existing = await db.get<{ id: string; is_preset: number }>(
      'SELECT id, is_preset FROM ma_eval_graders WHERE id = ?', [id]
    );
    if (!existing) throw new Error('Grader 不存在');
    if (existing.is_preset === 1) throw new Error('不能删除预置 Grader');

    await db.run('DELETE FROM ma_eval_graders WHERE id = ?', [id]);
  }

  private mapRow(row: MAEvalGraderRow): MAEvalGrader {
    let nodeTypes: MALLMNodeType[] | null = null;
    if (row.applicable_node_types) {
      try {
        nodeTypes = JSON.parse(row.applicable_node_types);
      } catch {
        nodeTypes = null;
      }
    }

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      prompt_template: row.prompt_template,
      grader_type: row.grader_type as MAEvalGraderType,
      applicable_node_types: nodeTypes,
      is_preset: row.is_preset === 1,
      is_active: row.is_active === 1,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }
}

export const maEvalGraderService = new MAEvalGraderService();
