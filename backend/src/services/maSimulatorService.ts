/**
 * MA Simulator 服务
 *
 * 负责 Multi-Agent Simulator（扮演销售角色的 AI）的 CRUD 操作。
 * 对话编排逻辑在 maSimulatorConversationService 中。
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  MASimulator,
  MASimulatorRow,
  CreateMASimulatorRequest,
  UpdateMASimulatorRequest
} from '../types/ma';

export class MASimulatorService {

  async getAllSimulators(): Promise<MASimulator[]> {
    const rows = await db.all<MASimulatorRow>(
      'SELECT * FROM ma_simulators ORDER BY sort_order ASC, created_at ASC'
    );
    return rows.map(this.mapRow);
  }

  async getActiveSimulators(): Promise<MASimulator[]> {
    const rows = await db.all<MASimulatorRow>(
      'SELECT * FROM ma_simulators WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC'
    );
    return rows.map(this.mapRow);
  }

  async getSimulatorById(id: string): Promise<MASimulator | null> {
    const row = await db.get<MASimulatorRow>(
      'SELECT * FROM ma_simulators WHERE id = ?',
      [id]
    );
    return row ? this.mapRow(row) : null;
  }

  async createSimulator(data: CreateMASimulatorRequest): Promise<MASimulator> {
    const id = uuidv4();
    const now = new Date().toISOString();
    const tags = data.tags || [];

    const maxOrder = await db.get<{ max_order: number | null }>(
      'SELECT MAX(sort_order) as max_order FROM ma_simulators'
    );
    const sortOrder = (maxOrder?.max_order ?? -1) + 1;

    await db.run(
      `INSERT INTO ma_simulators (id, name, description, system_prompt, model, tags, variant, sort_order, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        id,
        data.name,
        data.description || null,
        data.system_prompt,
        data.model || 'qwen-plus',
        JSON.stringify(tags),
        data.variant || null,
        sortOrder,
        now,
        now
      ]
    );

    return {
      id,
      name: data.name,
      description: data.description || null,
      system_prompt: data.system_prompt,
      model: data.model || 'qwen-plus',
      tags,
      variant: data.variant || null,
      sort_order: sortOrder,
      is_active: true,
      created_at: new Date(now),
      updated_at: new Date(now)
    };
  }

  async updateSimulator(id: string, data: UpdateMASimulatorRequest): Promise<MASimulator | null> {
    const existing = await this.getSimulatorById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const updates: string[] = [];
    const params: any[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      params.push(data.name);
    }
    if (data.description !== undefined) {
      updates.push('description = ?');
      params.push(data.description);
    }
    if (data.system_prompt !== undefined) {
      updates.push('system_prompt = ?');
      params.push(data.system_prompt);
    }
    if (data.model !== undefined) {
      updates.push('model = ?');
      params.push(data.model);
    }
    if (data.is_active !== undefined) {
      updates.push('is_active = ?');
      params.push(data.is_active ? 1 : 0);
    }
    if (data.tags !== undefined) {
      updates.push('tags = ?');
      params.push(JSON.stringify(data.tags));
    }
    if (data.variant !== undefined) {
      updates.push('variant = ?');
      params.push(data.variant);
    }
    if (data.sort_order !== undefined) {
      updates.push('sort_order = ?');
      params.push(data.sort_order);
    }

    if (updates.length === 0) {
      return existing;
    }

    updates.push('updated_at = ?');
    params.push(now);
    params.push(id);

    await db.run(
      `UPDATE ma_simulators SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    return this.getSimulatorById(id);
  }

  async deleteSimulator(id: string): Promise<boolean> {
    const existing = await this.getSimulatorById(id);
    if (!existing) return false;

    await db.run('DELETE FROM ma_simulators WHERE id = ?', [id]);
    return true;
  }

  private mapRow(row: MASimulatorRow): MASimulator {
    let tags: string[] = [];
    try {
      tags = row.tags ? JSON.parse(row.tags) : [];
    } catch {
      tags = [];
    }

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      system_prompt: row.system_prompt,
      model: row.model,
      tags,
      variant: (row.variant as MASimulator['variant']) || null,
      sort_order: row.sort_order,
      is_active: row.is_active === 1,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }
}

export const maSimulatorService = new MASimulatorService();
