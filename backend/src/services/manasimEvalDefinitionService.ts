/**
 * ManaSim Eval Definition 服务
 * 
 * 负责 Eval 定义、Task 定义、Task-Grader 关联的 CRUD 操作
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  ManasimEvalDefinition,
  ManasimEvalDefinitionRow,
  ManasimEvalDefinitionWithTasks,
  CreateEvalDefinitionRequest,
  UpdateEvalDefinitionRequest,
  ManasimEvalTask,
  ManasimEvalTaskRow,
  ManasimEvalTaskWithDetails,
  ManasimEvalTaskWithGraders,
  CreateEvalTaskRequest,
  UpdateEvalTaskRequest,
  ManasimEvalTaskGraderRow,
  ManasimEvalGrader,
  ManasimEvalGraderRow,
  ManasimEvalDefinitionGraderRow,
  GraderType,
  LLMNodeType
} from '../types/manasimEval';

class ManasimEvalDefinitionService {
  // ============================================================================
  // Eval 定义 CRUD
  // ============================================================================

  /**
   * 获取所有 Eval 定义（包含统计信息）
   */
  async getAllEvals(): Promise<any[]> {
    const rows = await db.all<ManasimEvalDefinitionRow & {
      task_count?: number;
      total_trials?: number;
      last_run_at?: string;
      last_run_status?: string;
    }>(
      `SELECT 
        e.*,
        (SELECT COUNT(*) FROM manasim_eval_tasks WHERE eval_id = e.id) as task_count,
        (SELECT SUM(trial_count) FROM manasim_eval_tasks WHERE eval_id = e.id) as total_trials,
        (SELECT MAX(created_at) FROM manasim_eval_runs WHERE eval_id = e.id) as last_run_at,
        (SELECT status FROM manasim_eval_runs WHERE eval_id = e.id ORDER BY created_at DESC LIMIT 1) as last_run_status
       FROM manasim_eval_definitions e
       ORDER BY e.created_at DESC`
    );
    return rows.map(row => ({
      ...this.mapEvalRow(row),
      task_count: row.task_count || 0,
      total_trials: row.total_trials || 0,
      last_run_at: row.last_run_at || null,
      last_run_status: row.last_run_status || null
    }));
  }

  /**
   * 获取所有启用的 Eval 定义
   */
  async getActiveEvals(): Promise<ManasimEvalDefinition[]> {
    const rows = await db.all<ManasimEvalDefinitionRow>(
      `SELECT * FROM manasim_eval_definitions 
       WHERE is_active = 1
       ORDER BY created_at DESC`
    );
    return rows.map(this.mapEvalRow);
  }

  /**
   * 获取单个 Eval 定义
   */
  async getEvalById(id: string): Promise<ManasimEvalDefinition | null> {
    const row = await db.get<ManasimEvalDefinitionRow>(
      'SELECT * FROM manasim_eval_definitions WHERE id = ?',
      [id]
    );
    return row ? this.mapEvalRow(row) : null;
  }

  /**
   * 获取 Eval 定义及其所有 Task（含 Grader）
   */
  async getEvalWithTasks(id: string): Promise<ManasimEvalDefinitionWithTasks | null> {
    const eval_ = await this.getEvalById(id);
    if (!eval_) return null;

    const tasks = await this.getTasksByEvalId(id);

    return {
      ...eval_,
      tasks
    };
  }

  /**
   * 创建 Eval 定义
   */
  async createEval(data: CreateEvalDefinitionRequest): Promise<ManasimEvalDefinition> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_eval_definitions 
       (id, name, description, is_active, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, ?)`,
      [id, data.name, data.description || null, now, now]
    );

    return {
      id,
      name: data.name,
      description: data.description || null,
      is_active: true,
      created_at: new Date(now),
      updated_at: new Date(now)
    };
  }

  /**
   * 更新 Eval 定义
   */
  async updateEval(id: string, data: UpdateEvalDefinitionRequest): Promise<void> {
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
    if (data.is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(data.is_active ? 1 : 0);
    }

    if (updates.length === 0) return;

    updates.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(id);

    await db.run(
      `UPDATE manasim_eval_definitions SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
  }

  /**
   * 删除 Eval 定义（级联删除 Tasks）
   */
  async deleteEval(id: string): Promise<void> {
    await db.run('DELETE FROM manasim_eval_definitions WHERE id = ?', [id]);
  }

  // ============================================================================
  // Task 定义 CRUD
  // ============================================================================

  /**
   * 获取 Eval 的所有 Task（含场景和 Simulator 信息）
   */
  async getTasksByEvalId(evalId: string): Promise<ManasimEvalTaskWithGraders[]> {
    // 获取 Tasks 及关联信息
    const rows = await db.all<ManasimEvalTaskRow & { scenario_title: string; simulator_name: string }>(
      `SELECT 
        t.*,
        s.task_title as scenario_title,
        sim.name as simulator_name
       FROM manasim_eval_tasks t
       LEFT JOIN manasim_scenarios s ON t.scenario_id = s.id
       LEFT JOIN manasim_simulators sim ON t.simulator_id = sim.id
       WHERE t.eval_id = ?
       ORDER BY t.sort_order ASC, t.created_at ASC`,
      [evalId]
    );

    // 为每个 Task 获取关联的 Graders
    const tasksWithGraders: ManasimEvalTaskWithGraders[] = [];
    for (const row of rows) {
      const graders = await this.getGradersByTaskId(row.id);
      tasksWithGraders.push({
        ...this.mapTaskRow(row),
        scenario_title: row.scenario_title || '未知场景',
        simulator_name: row.simulator_name || '未知 Simulator',
        graders
      });
    }

    return tasksWithGraders;
  }

  /**
   * 获取单个 Task
   */
  async getTaskById(id: string): Promise<ManasimEvalTaskWithDetails | null> {
    const row = await db.get<ManasimEvalTaskRow & { scenario_title: string; simulator_name: string }>(
      `SELECT 
        t.*,
        s.task_title as scenario_title,
        sim.name as simulator_name
       FROM manasim_eval_tasks t
       LEFT JOIN manasim_scenarios s ON t.scenario_id = s.id
       LEFT JOIN manasim_simulators sim ON t.simulator_id = sim.id
       WHERE t.id = ?`,
      [id]
    );

    if (!row) return null;

    return {
      ...this.mapTaskRow(row),
      scenario_title: row.scenario_title || '未知场景',
      simulator_name: row.simulator_name || '未知 Simulator'
    };
  }

  /**
   * 获取单个 Task（含 Graders）
   */
  async getTaskWithGraders(id: string): Promise<ManasimEvalTaskWithGraders | null> {
    const task = await this.getTaskById(id);
    if (!task) return null;

    const graders = await this.getGradersByTaskId(id);
    return { ...task, graders };
  }

  /**
   * 创建 Task
   */
  async createTask(evalId: string, data: CreateEvalTaskRequest): Promise<ManasimEvalTaskWithGraders> {
    const id = uuidv4();
    const now = new Date().toISOString();

    // 获取最大 sort_order
    const maxOrder = await db.get<{ max_order: number | null }>(
      'SELECT MAX(sort_order) as max_order FROM manasim_eval_tasks WHERE eval_id = ?',
      [evalId]
    );
    const sortOrder = (maxOrder?.max_order ?? -1) + 1;

    await db.run(
      `INSERT INTO manasim_eval_tasks 
       (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, model, prompt_language, ending_mode, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        evalId,
        data.scenario_id,
        data.simulator_id,
        data.max_turns || 10,
        data.trial_count || 1,
        data.model || 'qwen-plus',
        data.prompt_language || 'zh',
        data.ending_mode || 'turns',      // 🔥 默认为轮次限制模式
        sortOrder,
        now
      ]
    );

    // 添加 Graders
    if (data.grader_ids && data.grader_ids.length > 0) {
      await this.setTaskGraders(id, data.grader_ids);
    }

    const task = await this.getTaskWithGraders(id);
    return task!;
  }

  /**
   * 更新 Task
   */
  async updateTask(id: string, data: UpdateEvalTaskRequest): Promise<void> {
    const updates: string[] = [];
    const values: any[] = [];

    if (data.scenario_id !== undefined) {
      updates.push('scenario_id = ?');
      values.push(data.scenario_id);
    }
    if (data.simulator_id !== undefined) {
      updates.push('simulator_id = ?');
      values.push(data.simulator_id);
    }
    if (data.max_turns !== undefined) {
      updates.push('max_turns = ?');
      values.push(data.max_turns);
    }
    if (data.trial_count !== undefined) {
      updates.push('trial_count = ?');
      values.push(data.trial_count);
    }
    if (data.model !== undefined) {
      updates.push('model = ?');
      values.push(data.model);
    }
    if (data.prompt_language !== undefined) {
      updates.push('prompt_language = ?');
      values.push(data.prompt_language);
    }
    if (data.ending_mode !== undefined) {
      updates.push('ending_mode = ?');
      values.push(data.ending_mode);
    }
    if (data.sort_order !== undefined) {
      updates.push('sort_order = ?');
      values.push(data.sort_order);
    }

    if (updates.length === 0) return;

    values.push(id);

    await db.run(
      `UPDATE manasim_eval_tasks SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
  }

  /**
   * 删除 Task
   */
  async deleteTask(id: string): Promise<void> {
    await db.run('DELETE FROM manasim_eval_tasks WHERE id = ?', [id]);
  }

  // ============================================================================
  // Task-Grader 关联
  // ============================================================================

  /**
   * 获取 Task 关联的所有 Grader
   */
  async getGradersByTaskId(taskId: string): Promise<ManasimEvalGrader[]> {
    const rows = await db.all<ManasimEvalGraderRow>(
      `SELECT g.* 
       FROM manasim_eval_graders g
       INNER JOIN manasim_eval_task_graders tg ON g.id = tg.grader_id
       WHERE tg.task_id = ?
       ORDER BY tg.sort_order ASC`,
      [taskId]
    );

    return rows.map(row => this.mapGraderRow(row));
  }

  /**
   * 设置 Task 的 Graders（替换现有关联）
   */
  async setTaskGraders(taskId: string, graderIds: string[]): Promise<void> {
    // 删除现有关联
    await db.run('DELETE FROM manasim_eval_task_graders WHERE task_id = ?', [taskId]);

    // 添加新关联
    const now = new Date().toISOString();
    for (let i = 0; i < graderIds.length; i++) {
      const id = uuidv4();
      await db.run(
        `INSERT INTO manasim_eval_task_graders 
         (id, task_id, grader_id, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [id, taskId, graderIds[i], i, now]
      );
    }
  }

  /**
   * 添加 Grader 到 Task
   */
  async addGraderToTask(taskId: string, graderId: string): Promise<void> {
    // 检查是否已存在
    const existing = await db.get<ManasimEvalTaskGraderRow>(
      'SELECT * FROM manasim_eval_task_graders WHERE task_id = ? AND grader_id = ?',
      [taskId, graderId]
    );
    if (existing) return;

    // 获取最大 sort_order
    const maxOrder = await db.get<{ max_order: number | null }>(
      'SELECT MAX(sort_order) as max_order FROM manasim_eval_task_graders WHERE task_id = ?',
      [taskId]
    );
    const sortOrder = (maxOrder?.max_order ?? -1) + 1;

    const id = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_eval_task_graders 
       (id, task_id, grader_id, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, taskId, graderId, sortOrder, now]
    );
  }

  /**
   * 从 Task 移除 Grader
   */
  async removeGraderFromTask(taskId: string, graderId: string): Promise<void> {
    await db.run(
      'DELETE FROM manasim_eval_task_graders WHERE task_id = ? AND grader_id = ?',
      [taskId, graderId]
    );
  }

  // ============================================================================
  // Eval-Grader 关联 (Phase 2: Eval 级 Grader)
  // ============================================================================

  /**
   * 获取 Eval 关联的所有 Grader（Eval 级别）
   */
  async getGradersByEvalId(evalId: string): Promise<ManasimEvalGrader[]> {
    const rows = await db.all<ManasimEvalGraderRow>(
      `SELECT g.* 
       FROM manasim_eval_graders g
       INNER JOIN manasim_eval_definition_graders eg ON g.id = eg.grader_id
       WHERE eg.eval_id = ?
       ORDER BY eg.created_at ASC`,
      [evalId]
    );

    return rows.map(row => this.mapGraderRow(row));
  }

  /**
   * 设置 Eval 的 Graders（替换现有关联）
   */
  async setEvalGraders(evalId: string, graderIds: string[]): Promise<void> {
    // 删除现有关联
    await db.run('DELETE FROM manasim_eval_definition_graders WHERE eval_id = ?', [evalId]);

    // 添加新关联
    const now = new Date().toISOString();
    for (const graderId of graderIds) {
      const id = uuidv4();
      await db.run(
        `INSERT INTO manasim_eval_definition_graders 
         (id, eval_id, grader_id, created_at)
         VALUES (?, ?, ?, ?)`,
        [id, evalId, graderId, now]
      );
    }
  }

  // ============================================================================
  // 🆕 评估级 Grader 管理（用于 ManaSim 评估输出质量评分）
  // ============================================================================

  /**
   * 获取 Eval 的评估级 Grader IDs
   */
  async getEvaluationGraderIds(evalId: string): Promise<string[]> {
    const row = await db.get<{ evaluation_grader_ids: string | null }>(
      'SELECT evaluation_grader_ids FROM manasim_eval_definitions WHERE id = ?',
      [evalId]
    );
    if (!row?.evaluation_grader_ids) return [];
    try {
      return JSON.parse(row.evaluation_grader_ids);
    } catch {
      return [];
    }
  }

  /**
   * 获取 Eval 的评估级 Grader 完整信息
   */
  async getEvaluationGraders(evalId: string): Promise<ManasimEvalGrader[]> {
    const graderIds = await this.getEvaluationGraderIds(evalId);
    if (graderIds.length === 0) return [];

    const rows = await db.all<ManasimEvalGraderRow>(
      `SELECT * FROM manasim_eval_graders 
       WHERE id IN (${graderIds.map(() => '?').join(',')}) AND grader_type = 'evaluation'`,
      graderIds
    );
    return rows.map(row => this.mapGraderRow(row));
  }

  /**
   * 设置 Eval 的评估级 Grader IDs
   */
  async setEvaluationGraderIds(evalId: string, graderIds: string[]): Promise<void> {
    const now = new Date().toISOString();
    await db.run(
      `UPDATE manasim_eval_definitions 
       SET evaluation_grader_ids = ?, updated_at = ?
       WHERE id = ?`,
      [JSON.stringify(graderIds), now, evalId]
    );
  }

  /**
   * 添加 Grader 到 Eval
   */
  async addGraderToEval(evalId: string, graderId: string): Promise<void> {
    // 检查是否已存在
    const existing = await db.get<ManasimEvalDefinitionGraderRow>(
      'SELECT * FROM manasim_eval_definition_graders WHERE eval_id = ? AND grader_id = ?',
      [evalId, graderId]
    );
    if (existing) return;

    const id = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_eval_definition_graders 
       (id, eval_id, grader_id, created_at)
       VALUES (?, ?, ?, ?)`,
      [id, evalId, graderId, now]
    );
  }

  /**
   * 从 Eval 移除 Grader
   */
  async removeGraderFromEval(evalId: string, graderId: string): Promise<void> {
    await db.run(
      'DELETE FROM manasim_eval_definition_graders WHERE eval_id = ? AND grader_id = ?',
      [evalId, graderId]
    );
  }

  /**
   * 获取 Task 的所有有效 Grader（合并 Eval 级 + Task 级）
   * 这是 Phase 2 的核心：执行时使用此方法获取所有适用的 Grader
   */
  async getEffectiveGradersForTask(taskId: string): Promise<ManasimEvalGrader[]> {
    // 获取 Task 所属的 Eval ID
    const task = await db.get<{ eval_id: string }>(
      'SELECT eval_id FROM manasim_eval_tasks WHERE id = ?',
      [taskId]
    );
    if (!task) return [];

    // 获取 Eval 级 Grader
    const evalGraders = await this.getGradersByEvalId(task.eval_id);
    
    // 获取 Task 级 Grader
    const taskGraders = await this.getGradersByTaskId(taskId);

    // 合并去重（以 id 为 key）
    const graderMap = new Map<string, ManasimEvalGrader>();
    
    // 先添加 Eval 级
    for (const g of evalGraders) {
      graderMap.set(g.id, g);
    }
    
    // 再添加 Task 级（覆盖同名）
    for (const g of taskGraders) {
      graderMap.set(g.id, g);
    }

    return Array.from(graderMap.values());
  }

  // ============================================================================
  // 统计
  // ============================================================================

  /**
   * 获取 Eval 的统计信息
   */
  async getEvalStats(evalId: string): Promise<{ task_count: number; total_trials: number }> {
    const result = await db.get<{ task_count: number; total_trials: number }>(
      `SELECT 
        COUNT(*) as task_count,
        COALESCE(SUM(trial_count), 0) as total_trials
       FROM manasim_eval_tasks
       WHERE eval_id = ?`,
      [evalId]
    );

    return {
      task_count: result?.task_count || 0,
      total_trials: result?.total_trials || 0
    };
  }

  // ============================================================================
  // 辅助方法
  // ============================================================================

  private mapEvalRow(row: ManasimEvalDefinitionRow): ManasimEvalDefinition {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      is_active: row.is_active === 1,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }

  private mapTaskRow(row: ManasimEvalTaskRow): ManasimEvalTask {
    return {
      id: row.id,
      eval_id: row.eval_id,
      scenario_id: row.scenario_id,
      simulator_id: row.simulator_id,
      max_turns: row.max_turns,
      trial_count: row.trial_count,
      model: row.model || 'qwen-plus',
      prompt_language: (row.prompt_language || 'zh') as 'zh' | 'en',
      ending_mode: (row.ending_mode || 'turns') as 'turns' | 'natural',  // 🔥 结束模式
      sort_order: row.sort_order,
      created_at: new Date(row.created_at)
    };
  }

  // ============================================================================
  // Phase 3: Task-节点级 Grader 关联
  // ============================================================================

  /**
   * 获取 Task 配置的节点级 Grader
   */
  async getNodeGradersByTaskId(taskId: string): Promise<Array<{
    grader: ManasimEvalGrader;
    node_type: string;
  }>> {
    const rows = await db.all<ManasimEvalGraderRow & { node_type: string }>(
      `SELECT g.*, tng.node_type
       FROM manasim_eval_graders g
       INNER JOIN manasim_eval_task_node_graders tng ON g.id = tng.grader_id
       WHERE tng.task_id = ?`,
      [taskId]
    );

    return rows.map(row => ({
      grader: this.mapGraderRow(row),
      node_type: row.node_type
    }));
  }

  /**
   * 设置 Task 的节点级 Grader
   */
  async setTaskNodeGraders(
    taskId: string, 
    nodeGraders: Array<{ grader_id: string; node_type: string }>
  ): Promise<void> {
    // 删除现有关联
    await db.run('DELETE FROM manasim_eval_task_node_graders WHERE task_id = ?', [taskId]);

    // 🔥 过滤掉无效的配置（grader_id 或 node_type 为空）
    const validNodeGraders = nodeGraders.filter(
      ng => ng.grader_id && ng.grader_id.trim() !== '' && ng.node_type && ng.node_type.trim() !== ''
    );

    // 添加新关联
    const now = new Date().toISOString();
    for (const ng of validNodeGraders) {
      const id = uuidv4();
      await db.run(
        `INSERT INTO manasim_eval_task_node_graders 
         (id, task_id, grader_id, node_type, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [id, taskId, ng.grader_id, ng.node_type, now]
      );
    }
  }

  // ============================================================================
  // 辅助方法
  // ============================================================================

  /**
   * 映射 Grader 数据库行到对象（Phase 3）
   */
  private mapGraderRow(row: ManasimEvalGraderRow): ManasimEvalGrader {
    // 解析 applicable_node_types JSON
    let applicableNodeTypes: LLMNodeType[] | null = null;
    if (row.applicable_node_types) {
      try {
        applicableNodeTypes = JSON.parse(row.applicable_node_types);
      } catch {
        applicableNodeTypes = null;
      }
    }

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      prompt_template: row.prompt_template,
      is_preset: row.is_preset === 1,
      is_active: row.is_active === 1,
      grader_type: (row.grader_type || 'conversation') as GraderType,
      applicable_node_types: applicableNodeTypes,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }
}

export const manasimEvalDefinitionService = new ManasimEvalDefinitionService();

