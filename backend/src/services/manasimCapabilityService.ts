/**
 * ManaSim 能力框架服务
 * 
 * 负责能力和子能力的 CRUD 操作
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  ManasimCapability,
  ManasimCapabilityRow,
  ManasimCapabilityWithSubs,
  ManasimSubCapability,
  ManasimSubCapabilityRow,
  CreateCapabilityRequest,
  UpdateCapabilityRequest,
  CreateSubCapabilityRequest,
  UpdateSubCapabilityRequest
} from '../types/manasim';

class ManasimCapabilityService {
  // ============================================================================
  // 能力 CRUD
  // ============================================================================

  /**
   * 获取所有能力（含子能力）
   */
  async getAllCapabilities(): Promise<ManasimCapabilityWithSubs[]> {
    const capRows = await db.all<ManasimCapabilityRow>(
      'SELECT * FROM manasim_capabilities ORDER BY sort_order ASC, created_at ASC'
    );

    const capabilities: ManasimCapabilityWithSubs[] = [];

    for (const row of capRows) {
      const subRows = await db.all<ManasimSubCapabilityRow>(
        'SELECT * FROM manasim_sub_capabilities WHERE capability_id = ? ORDER BY sort_order ASC, created_at ASC',
        [row.id]
      );

      capabilities.push({
        ...this.mapCapabilityRow(row),
        sub_capabilities: subRows.map(this.mapSubCapabilityRow)
      });
    }

    return capabilities;
  }

  /**
   * 获取单个能力（含子能力）
   */
  async getCapabilityById(id: string): Promise<ManasimCapabilityWithSubs | null> {
    const row = await db.get<ManasimCapabilityRow>(
      'SELECT * FROM manasim_capabilities WHERE id = ?',
      [id]
    );

    if (!row) return null;

    const subRows = await db.all<ManasimSubCapabilityRow>(
      'SELECT * FROM manasim_sub_capabilities WHERE capability_id = ? ORDER BY sort_order ASC, created_at ASC',
      [id]
    );

    return {
      ...this.mapCapabilityRow(row),
      sub_capabilities: subRows.map(this.mapSubCapabilityRow)
    };
  }

  /**
   * 创建能力
   */
  async createCapability(data: CreateCapabilityRequest): Promise<ManasimCapability> {
    const id = uuidv4();
    const now = new Date().toISOString();

    // 获取最大 sort_order
    const maxOrder = await db.get<{ max_order: number | null }>(
      'SELECT MAX(sort_order) as max_order FROM manasim_capabilities'
    );
    const sortOrder = (maxOrder?.max_order ?? -1) + 1;

    await db.run(
      `INSERT INTO manasim_capabilities (id, name, description, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, data.name, data.description || null, sortOrder, now, now]
    );

    return {
      id,
      name: data.name,
      description: data.description || null,
      sort_order: sortOrder,
      created_at: new Date(now),
      updated_at: new Date(now)
    };
  }

  /**
   * 更新能力
   */
  async updateCapability(id: string, data: UpdateCapabilityRequest): Promise<ManasimCapability | null> {
    const existing = await this.getCapabilityById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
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
    if (data.sort_order !== undefined) {
      updates.push('sort_order = ?');
      values.push(data.sort_order);
    }

    if (updates.length === 0) return existing;

    updates.push('updated_at = ?');
    values.push(now);
    values.push(id);

    await db.run(
      `UPDATE manasim_capabilities SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    return this.getCapabilityById(id);
  }

  /**
   * 删除能力
   * @returns 被引用的场景数量（0 表示可以安全删除）
   */
  async deleteCapability(id: string): Promise<{ deleted: boolean; referencedScenarios: number }> {
    // 检查是否被场景引用
    const refs = await db.get<{ count: number }>(
      'SELECT COUNT(*) as count FROM manasim_scenarios WHERE capability_id = ?',
      [id]
    );
    const referencedScenarios = refs?.count || 0;

    // 删除能力（子能力会级联删除）
    await db.run('DELETE FROM manasim_capabilities WHERE id = ?', [id]);

    return { deleted: true, referencedScenarios };
  }

  /**
   * 能力排序
   */
  async reorderCapabilities(ids: string[]): Promise<void> {
    for (let i = 0; i < ids.length; i++) {
      await db.run(
        'UPDATE manasim_capabilities SET sort_order = ?, updated_at = ? WHERE id = ?',
        [i, new Date().toISOString(), ids[i]]
      );
    }
  }

  // ============================================================================
  // 子能力 CRUD
  // ============================================================================

  /**
   * 创建子能力
   */
  async createSubCapability(capabilityId: string, data: CreateSubCapabilityRequest): Promise<ManasimSubCapability> {
    // 验证能力是否存在
    const capability = await this.getCapabilityById(capabilityId);
    if (!capability) {
      throw new Error(`能力 ${capabilityId} 不存在`);
    }

    const id = uuidv4();
    const now = new Date().toISOString();

    // 获取最大 sort_order
    const maxOrder = await db.get<{ max_order: number | null }>(
      'SELECT MAX(sort_order) as max_order FROM manasim_sub_capabilities WHERE capability_id = ?',
      [capabilityId]
    );
    const sortOrder = (maxOrder?.max_order ?? -1) + 1;

    const weight = data.weight ?? 1;

    await db.run(
      `INSERT INTO manasim_sub_capabilities 
       (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, weight, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, capabilityId, data.name, data.definition,
        data.level_1_criteria, data.level_2_criteria, data.level_3_criteria,
        data.level_4_criteria, data.level_5_criteria,
        weight, sortOrder, now, now
      ]
    );

    return {
      id,
      capability_id: capabilityId,
      name: data.name,
      definition: data.definition,
      level_1_criteria: data.level_1_criteria,
      level_2_criteria: data.level_2_criteria,
      level_3_criteria: data.level_3_criteria,
      level_4_criteria: data.level_4_criteria,
      level_5_criteria: data.level_5_criteria,
      weight,
      sort_order: sortOrder,
      created_at: new Date(now),
      updated_at: new Date(now)
    };
  }

  /**
   * 更新子能力
   */
  async updateSubCapability(id: string, data: UpdateSubCapabilityRequest): Promise<ManasimSubCapability | null> {
    const row = await db.get<ManasimSubCapabilityRow>(
      'SELECT * FROM manasim_sub_capabilities WHERE id = ?',
      [id]
    );
    if (!row) return null;

    const now = new Date().toISOString();
    const updates: string[] = [];
    const values: any[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      values.push(data.name);
    }
    if (data.definition !== undefined) {
      updates.push('definition = ?');
      values.push(data.definition);
    }
    if (data.level_1_criteria !== undefined) {
      updates.push('level_1_criteria = ?');
      values.push(data.level_1_criteria);
    }
    if (data.level_2_criteria !== undefined) {
      updates.push('level_2_criteria = ?');
      values.push(data.level_2_criteria);
    }
    if (data.level_3_criteria !== undefined) {
      updates.push('level_3_criteria = ?');
      values.push(data.level_3_criteria);
    }
    if (data.level_4_criteria !== undefined) {
      updates.push('level_4_criteria = ?');
      values.push(data.level_4_criteria);
    }
    if (data.level_5_criteria !== undefined) {
      updates.push('level_5_criteria = ?');
      values.push(data.level_5_criteria);
    }
    if (data.weight !== undefined) {
      updates.push('weight = ?');
      values.push(data.weight);
    }
    if (data.sort_order !== undefined) {
      updates.push('sort_order = ?');
      values.push(data.sort_order);
    }

    if (updates.length === 0) return this.mapSubCapabilityRow(row);

    updates.push('updated_at = ?');
    values.push(now);
    values.push(id);

    await db.run(
      `UPDATE manasim_sub_capabilities SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    const updated = await db.get<ManasimSubCapabilityRow>(
      'SELECT * FROM manasim_sub_capabilities WHERE id = ?',
      [id]
    );
    return updated ? this.mapSubCapabilityRow(updated) : null;
  }

  /**
   * 删除子能力
   */
  async deleteSubCapability(id: string): Promise<boolean> {
    // 先检查是否存在
    const existing = await db.get<ManasimSubCapabilityRow>(
      'SELECT id FROM manasim_sub_capabilities WHERE id = ?',
      [id]
    );
    if (!existing) return false;
    
    await db.run(
      'DELETE FROM manasim_sub_capabilities WHERE id = ?',
      [id]
    );
    return true;
  }

  /**
   * 子能力排序
   */
  async reorderSubCapabilities(capabilityId: string, ids: string[]): Promise<void> {
    for (let i = 0; i < ids.length; i++) {
      await db.run(
        'UPDATE manasim_sub_capabilities SET sort_order = ?, updated_at = ? WHERE id = ? AND capability_id = ?',
        [i, new Date().toISOString(), ids[i], capabilityId]
      );
    }
  }

  // ============================================================================
  // 选择器专用
  // ============================================================================

  /**
   * 获取能力列表（仅 id 和 name，用于下拉选择器）
   */
  async getForSelector(): Promise<{ id: string; name: string }[]> {
    const rows = await db.all<{ id: string; name: string }>(
      'SELECT id, name FROM manasim_capabilities ORDER BY sort_order ASC, created_at ASC'
    );
    return rows;
  }

  // ============================================================================
  // 辅助方法
  // ============================================================================

  private mapCapabilityRow(row: ManasimCapabilityRow): ManasimCapability {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      sort_order: row.sort_order,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }

  private mapSubCapabilityRow(row: ManasimSubCapabilityRow): ManasimSubCapability {
    return {
      id: row.id,
      capability_id: row.capability_id,
      name: row.name,
      definition: row.definition,
      level_1_criteria: row.level_1_criteria,
      level_2_criteria: row.level_2_criteria,
      level_3_criteria: row.level_3_criteria,
      level_4_criteria: row.level_4_criteria,
      level_5_criteria: row.level_5_criteria,
      weight: row.weight ?? 1,
      sort_order: row.sort_order,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }
}

export const manasimCapabilityService = new ManasimCapabilityService();

