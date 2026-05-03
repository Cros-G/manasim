/**
 * MA Eval Definition + Task 服务
 *
 * Eval Definition 和 Task 的 CRUD，以及 Grader 关联管理。
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import type {
  MAEvalDefinition,
  MAEvalDefinitionRow,
  MAEvalDefinitionWithTasks,
  CreateMAEvalDefinitionRequest,
  UpdateMAEvalDefinitionRequest,
  MAEvalTask,
  MAEvalTaskRow,
  MAEvalTaskWithDetails,
  CreateMAEvalTaskRequest,
  UpdateMAEvalTaskRequest,
  MAEvalNodeGraderConfig,
  MAEvalFacilitatorMode,
  MAEvalEndingMode,
} from '../types/maEval';

class MAEvalDefinitionService {

  // ===========================================================================
  // Eval Definition CRUD
  // ===========================================================================

  async getAllDefinitions(): Promise<MAEvalDefinition[]> {
    const rows = await db.all<MAEvalDefinitionRow>(
      'SELECT * FROM ma_eval_definitions ORDER BY created_at DESC'
    );
    return rows.map(this.mapDefinitionRow);
  }

  async getDefinitionById(id: string): Promise<MAEvalDefinitionWithTasks | null> {
    const row = await db.get<MAEvalDefinitionRow>(
      'SELECT * FROM ma_eval_definitions WHERE id = ?', [id]
    );
    if (!row) return null;

    const def = this.mapDefinitionRow(row);

    const taskRows = await db.all<MAEvalTaskRow & { scene_name: string; simulator_name: string }>(
      `SELECT t.*, s.name AS scene_name, sim.name AS simulator_name
       FROM ma_eval_tasks t
       LEFT JOIN scenes s ON t.scene_id = s.id
       LEFT JOIN ma_simulators sim ON t.simulator_id = sim.id
       WHERE t.eval_id = ?
       ORDER BY t.sort_order ASC, t.created_at ASC`,
      [id]
    );

    const evalGraderRows = await db.all<{ grader_id: string }>(
      'SELECT grader_id FROM ma_eval_definition_graders WHERE eval_id = ?', [id]
    );

    const tasks: MAEvalTaskWithDetails[] = [];
    for (const tr of taskRows) {
      const taskGraderRows = await db.all<{ grader_id: string }>(
        'SELECT grader_id FROM ma_eval_task_graders WHERE task_id = ? ORDER BY sort_order ASC', [tr.id]
      );
      const nodeGraderRows = await db.all<{ grader_id: string; node_type: string }>(
        'SELECT grader_id, node_type FROM ma_eval_task_node_graders WHERE task_id = ?', [tr.id]
      );

      tasks.push({
        ...this.mapTaskRow(tr),
        scene_name: tr.scene_name || '(未知场景)',
        simulator_name: tr.simulator_name || '(未知 Simulator)',
        grader_ids: taskGraderRows.map(r => r.grader_id),
        node_grader_configs: nodeGraderRows.map(r => ({
          grader_id: r.grader_id,
          node_type: r.node_type as any,
        })),
      });
    }

    return {
      ...def,
      tasks,
      grader_ids: evalGraderRows.map(r => r.grader_id),
    };
  }

  async createDefinition(data: CreateMAEvalDefinitionRequest): Promise<MAEvalDefinition> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO ma_eval_definitions (id, name, description, is_active, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, ?)`,
      [id, data.name, data.description || null, now, now]
    );

    return {
      id, name: data.name, description: data.description || null,
      is_active: true, created_at: now, updated_at: now,
    };
  }

  async updateDefinition(id: string, data: UpdateMAEvalDefinitionRequest): Promise<MAEvalDefinition | null> {
    const existing = await db.get<MAEvalDefinitionRow>(
      'SELECT * FROM ma_eval_definitions WHERE id = ?', [id]
    );
    if (!existing) return null;

    const sets: string[] = [];
    const params: any[] = [];

    if (data.name !== undefined) { sets.push('name = ?'); params.push(data.name); }
    if (data.description !== undefined) { sets.push('description = ?'); params.push(data.description); }
    if (data.is_active !== undefined) { sets.push('is_active = ?'); params.push(data.is_active ? 1 : 0); }

    if (sets.length === 0) return this.mapDefinitionRow(existing);

    const now = new Date().toISOString();
    sets.push('updated_at = ?');
    params.push(now, id);

    await db.run(
      `UPDATE ma_eval_definitions SET ${sets.join(', ')} WHERE id = ?`, params
    );

    const updated = await db.get<MAEvalDefinitionRow>(
      'SELECT * FROM ma_eval_definitions WHERE id = ?', [id]
    );
    return updated ? this.mapDefinitionRow(updated) : null;
  }

  async deleteDefinition(id: string): Promise<void> {
    await db.run('DELETE FROM ma_eval_definitions WHERE id = ?', [id]);
  }

  // ===========================================================================
  // Task CRUD
  // ===========================================================================

  async createTask(evalId: string, data: CreateMAEvalTaskRequest): Promise<MAEvalTask> {
    const id = uuidv4();
    const now = new Date().toISOString();

    const task: MAEvalTask = {
      id,
      eval_id: evalId,
      scene_id: data.scene_id,
      simulator_id: data.simulator_id,
      max_turns: data.max_turns ?? 20,
      trial_count: data.trial_count ?? 3,
      model: data.model ?? 'qwen-plus',
      facilitator_mode: data.facilitator_mode ?? 'multi',
      ending_mode: data.ending_mode ?? 'natural',
      sort_order: 0,
      created_at: now,
    };

    await db.run(
      `INSERT INTO ma_eval_tasks
       (id, eval_id, scene_id, simulator_id, max_turns, trial_count, model,
        facilitator_mode, ending_mode, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [task.id, task.eval_id, task.scene_id, task.simulator_id,
       task.max_turns, task.trial_count, task.model,
       task.facilitator_mode, task.ending_mode, task.sort_order, task.created_at]
    );

    if (data.grader_ids && data.grader_ids.length > 0) {
      await this.setTaskGraders(id, data.grader_ids);
    }
    if (data.node_grader_configs && data.node_grader_configs.length > 0) {
      await this.setTaskNodeGraders(id, data.node_grader_configs);
    }

    return task;
  }

  async updateTask(id: string, data: UpdateMAEvalTaskRequest): Promise<MAEvalTask | null> {
    const existing = await db.get<MAEvalTaskRow>(
      'SELECT * FROM ma_eval_tasks WHERE id = ?', [id]
    );
    if (!existing) return null;

    const sets: string[] = [];
    const params: any[] = [];

    if (data.scene_id !== undefined) { sets.push('scene_id = ?'); params.push(data.scene_id); }
    if (data.simulator_id !== undefined) { sets.push('simulator_id = ?'); params.push(data.simulator_id); }
    if (data.max_turns !== undefined) { sets.push('max_turns = ?'); params.push(data.max_turns); }
    if (data.trial_count !== undefined) { sets.push('trial_count = ?'); params.push(data.trial_count); }
    if (data.model !== undefined) { sets.push('model = ?'); params.push(data.model); }
    if (data.facilitator_mode !== undefined) { sets.push('facilitator_mode = ?'); params.push(data.facilitator_mode); }
    if (data.ending_mode !== undefined) { sets.push('ending_mode = ?'); params.push(data.ending_mode); }
    if (data.sort_order !== undefined) { sets.push('sort_order = ?'); params.push(data.sort_order); }

    if (sets.length === 0) return this.mapTaskRow(existing);

    params.push(id);
    await db.run(
      `UPDATE ma_eval_tasks SET ${sets.join(', ')} WHERE id = ?`, params
    );

    const updated = await db.get<MAEvalTaskRow>(
      'SELECT * FROM ma_eval_tasks WHERE id = ?', [id]
    );
    return updated ? this.mapTaskRow(updated) : null;
  }

  async deleteTask(id: string): Promise<void> {
    await db.run('DELETE FROM ma_eval_tasks WHERE id = ?', [id]);
  }

  // ===========================================================================
  // Grader 关联管理
  // ===========================================================================

  async setDefinitionGraders(evalId: string, graderIds: string[]): Promise<void> {
    await db.run('DELETE FROM ma_eval_definition_graders WHERE eval_id = ?', [evalId]);
    for (const gid of graderIds) {
      await db.run(
        'INSERT INTO ma_eval_definition_graders (id, eval_id, grader_id) VALUES (?, ?, ?)',
        [uuidv4(), evalId, gid]
      );
    }
  }

  async setTaskGraders(taskId: string, graderIds: string[]): Promise<void> {
    await db.run('DELETE FROM ma_eval_task_graders WHERE task_id = ?', [taskId]);
    for (let i = 0; i < graderIds.length; i++) {
      await db.run(
        'INSERT INTO ma_eval_task_graders (id, task_id, grader_id, sort_order) VALUES (?, ?, ?, ?)',
        [uuidv4(), taskId, graderIds[i], i]
      );
    }
  }

  async setTaskNodeGraders(taskId: string, configs: MAEvalNodeGraderConfig[]): Promise<void> {
    await db.run('DELETE FROM ma_eval_task_node_graders WHERE task_id = ?', [taskId]);
    for (const cfg of configs) {
      await db.run(
        'INSERT INTO ma_eval_task_node_graders (id, task_id, grader_id, node_type) VALUES (?, ?, ?, ?)',
        [uuidv4(), taskId, cfg.grader_id, cfg.node_type]
      );
    }
  }

  /**
   * 获取 Task 的有效 Grader IDs（Eval 级 + Task 级合并去重）
   */
  async getEffectiveGraderIds(taskId: string, evalId: string): Promise<string[]> {
    const evalGraders = await db.all<{ grader_id: string }>(
      'SELECT grader_id FROM ma_eval_definition_graders WHERE eval_id = ?', [evalId]
    );
    const taskGraders = await db.all<{ grader_id: string }>(
      'SELECT grader_id FROM ma_eval_task_graders WHERE task_id = ?', [taskId]
    );

    const idSet = new Set<string>();
    for (const r of evalGraders) idSet.add(r.grader_id);
    for (const r of taskGraders) idSet.add(r.grader_id);
    return Array.from(idSet);
  }

  // ===========================================================================
  // Row mappers
  // ===========================================================================

  private mapDefinitionRow(row: MAEvalDefinitionRow): MAEvalDefinition {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      is_active: row.is_active === 1,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  private mapTaskRow(row: MAEvalTaskRow): MAEvalTask {
    return {
      id: row.id,
      eval_id: row.eval_id,
      scene_id: row.scene_id,
      simulator_id: row.simulator_id,
      max_turns: row.max_turns,
      trial_count: row.trial_count,
      model: row.model,
      facilitator_mode: row.facilitator_mode as MAEvalFacilitatorMode,
      ending_mode: row.ending_mode as MAEvalEndingMode,
      sort_order: row.sort_order,
      created_at: row.created_at,
    };
  }
}

export const maEvalDefinitionService = new MAEvalDefinitionService();
