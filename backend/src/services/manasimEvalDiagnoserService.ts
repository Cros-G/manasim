/**
 * ManaSim Eval 诊断器服务
 * 
 * 功能：
 * - 诊断器 CRUD
 * - 根据诊断器类型执行诊断
 */

import { db } from '../models/database';
import { v4 as uuidv4 } from 'uuid';

// 诊断器类型
export type DiagnoserType = 'conversation' | 'analysis' | 'outcome' | 'scenario';

// 诊断器接口
export interface Diagnoser {
  id: string;
  name: string;
  diagnoser_type: DiagnoserType;
  description: string | null;
  target_prompts: string[];
  system_prompt: string;
  user_message_template: string;
  variables: string[];
  is_preset: boolean;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

// 数据库行接口
interface DiagnoserRow {
  id: string;
  name: string;
  diagnoser_type: string;
  description: string | null;
  target_prompts: string;  // JSON
  system_prompt: string;
  user_message_template: string;
  variables: string;  // JSON
  is_preset: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

class ManasimEvalDiagnoserService {
  
  /**
   * 获取所有诊断器
   */
  async getAllDiagnosers(): Promise<Diagnoser[]> {
    const rows = await db.all<DiagnoserRow>(
      `SELECT * FROM manasim_eval_diagnosers ORDER BY diagnoser_type, name`
    );
    return rows.map(this.mapRowToDiagnoser);
  }

  /**
   * 获取激活的诊断器
   */
  async getActiveDiagnosers(): Promise<Diagnoser[]> {
    const rows = await db.all<DiagnoserRow>(
      `SELECT * FROM manasim_eval_diagnosers WHERE is_active = 1 ORDER BY diagnoser_type, name`
    );
    return rows.map(this.mapRowToDiagnoser);
  }

  /**
   * 按类型获取诊断器
   */
  async getDiagnosersByType(type: DiagnoserType): Promise<Diagnoser[]> {
    const rows = await db.all<DiagnoserRow>(
      `SELECT * FROM manasim_eval_diagnosers WHERE diagnoser_type = ? AND is_active = 1`,
      [type]
    );
    return rows.map(this.mapRowToDiagnoser);
  }

  /**
   * 按 ID 获取诊断器
   */
  async getDiagnoserById(id: string): Promise<Diagnoser | null> {
    const row = await db.get<DiagnoserRow>(
      `SELECT * FROM manasim_eval_diagnosers WHERE id = ?`,
      [id]
    );
    return row ? this.mapRowToDiagnoser(row) : null;
  }

  /**
   * 创建诊断器
   */
  async createDiagnoser(data: {
    name: string;
    diagnoser_type: DiagnoserType;
    description?: string;
    target_prompts?: string[];
    system_prompt: string;
    user_message_template: string;
    variables?: string[];
  }): Promise<string> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_eval_diagnosers 
       (id, name, diagnoser_type, description, target_prompts, system_prompt, user_message_template, variables, is_preset, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.name,
        data.diagnoser_type,
        data.description || null,
        JSON.stringify(data.target_prompts || []),
        data.system_prompt,
        data.user_message_template,
        JSON.stringify(data.variables || []),
        0,  // 非预置
        1,  // 默认激活
        now,
        now
      ]
    );

    return id;
  }

  /**
   * 更新诊断器
   */
  async updateDiagnoser(id: string, data: Partial<{
    name: string;
    description: string;
    target_prompts: string[];
    system_prompt: string;
    user_message_template: string;
    variables: string[];
    is_active: boolean;
  }>): Promise<void> {
    const updates: string[] = [];
    const values: any[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      values.push(data.name);
    }
    if (data.description !== undefined) {
      updates.push('description = ?');
      values.push(data.description);
    }
    if (data.target_prompts !== undefined) {
      updates.push('target_prompts = ?');
      values.push(JSON.stringify(data.target_prompts));
    }
    if (data.system_prompt !== undefined) {
      updates.push('system_prompt = ?');
      values.push(data.system_prompt);
    }
    if (data.user_message_template !== undefined) {
      updates.push('user_message_template = ?');
      values.push(data.user_message_template);
    }
    if (data.variables !== undefined) {
      updates.push('variables = ?');
      values.push(JSON.stringify(data.variables));
    }
    if (data.is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(data.is_active ? 1 : 0);
    }

    if (updates.length > 0) {
      updates.push('updated_at = ?');
      values.push(new Date().toISOString());
      values.push(id);

      await db.run(
        `UPDATE manasim_eval_diagnosers SET ${updates.join(', ')} WHERE id = ?`,
        values
      );
    }
  }

  /**
   * 删除诊断器（非预置）
   */
  async deleteDiagnoser(id: string): Promise<void> {
    const diagnoser = await this.getDiagnoserById(id);
    if (!diagnoser) {
      throw new Error(`诊断器 ${id} 不存在`);
    }
    if (diagnoser.is_preset) {
      throw new Error('预置诊断器不能删除');
    }

    await db.run(`DELETE FROM manasim_eval_diagnosers WHERE id = ?`, [id]);
  }

  /**
   * 映射数据库行到诊断器对象
   */
  private mapRowToDiagnoser(row: DiagnoserRow): Diagnoser {
    return {
      id: row.id,
      name: row.name,
      diagnoser_type: row.diagnoser_type as DiagnoserType,
      description: row.description,
      target_prompts: JSON.parse(row.target_prompts || '[]'),
      system_prompt: row.system_prompt,
      user_message_template: row.user_message_template,
      variables: JSON.parse(row.variables || '[]'),
      is_preset: Boolean(row.is_preset),
      is_active: Boolean(row.is_active),
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }
}

export const manasimEvalDiagnoserService = new ManasimEvalDiagnoserService();

