/**
 * ManaSim Eval 路由
 * 
 * 负责 Eval 系统的所有 API 端点
 */

import { Router, Request, Response, NextFunction } from 'express';
import { manasimEvalGraderService } from '../services/manasimEvalGraderService';
import { manasimEvalDefinitionService } from '../services/manasimEvalDefinitionService';
import { manasimEvalRunnerService } from '../services/manasimEvalRunnerService';
import { manasimEvalExportService } from '../services/manasimEvalExportService';
import { manasimConversationService } from '../services/manasimConversationService';
import {
  getGraderVariables,
  getDiagnoserVariables,
  validateTemplate,
  GraderType,
  DiagnoserType
} from '../constants/evalVariables';

const router = Router();

// ============================================================================
// 变量定义相关路由
// ============================================================================

/**
 * GET /variables/grader/:type - 获取指定类型 Grader 的可用变量
 */
router.get('/variables/grader/:type', (req: Request, res: Response) => {
  const type = req.params['type'] as GraderType;
  const validTypes = ['conversation', 'llm_node', 'evaluation'];
  
  if (!validTypes.includes(type)) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_TYPE', message: `无效的 Grader 类型: ${type}` }
    });
    return;
  }
  
  const variables = getGraderVariables(type);
  res.json({ success: true, data: variables });
});

/**
 * GET /variables/diagnoser/:type - 获取指定类型 Diagnoser 的可用变量
 */
router.get('/variables/diagnoser/:type', (req: Request, res: Response) => {
  const type = req.params['type'] as DiagnoserType;
  const validTypes = ['conversation', 'analysis', 'outcome', 'scenario'];
  
  if (!validTypes.includes(type)) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_TYPE', message: `无效的 Diagnoser 类型: ${type}` }
    });
    return;
  }
  
  const variables = getDiagnoserVariables(type);
  res.json({ success: true, data: variables });
});

/**
 * POST /variables/validate - 验证模板中的变量是否有效
 */
router.post('/variables/validate', (req: Request, res: Response) => {
  const { template, type, category } = req.body;
  
  if (!template || !type || !category) {
    res.status(400).json({
      success: false,
      error: { code: 'MISSING_PARAMS', message: '缺少必要参数: template, type, category' }
    });
    return;
  }
  
  let variables;
  if (category === 'grader') {
    variables = getGraderVariables(type as GraderType);
  } else if (category === 'diagnoser') {
    variables = getDiagnoserVariables(type as DiagnoserType);
  } else {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_CATEGORY', message: `无效的类别: ${category}` }
    });
    return;
  }
  
  const result = validateTemplate(template, variables);
  res.json({ success: true, data: result });
});

// ============================================================================
// Grader 相关路由
// ============================================================================

/**
 * GET /graders - 获取所有 Grader
 */
router.get('/graders', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const graders = await manasimEvalGraderService.getAllGraders();
    res.json({ success: true, data: graders });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /graders/active - 获取所有启用的 Grader
 */
router.get('/graders/active', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const graders = await manasimEvalGraderService.getActiveGraders();
    res.json({ success: true, data: graders });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /graders/presets - 获取预置模板列表
 */
router.get('/graders/presets', (_req: Request, res: Response) => {
  const presets = manasimEvalGraderService.getPresetTemplates();
  res.json({ success: true, data: presets });
});

/**
 * POST /graders/add-presets - 添加预置 Grader
 */
router.post('/graders/add-presets', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const addedCount = await manasimEvalGraderService.addPresetGraders();
    res.json({ 
      success: true, 
      message: `成功添加 ${addedCount} 个预置 Grader`,
      added_count: addedCount
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /graders/:id - 获取单个 Grader
 */
router.get('/graders/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }
    const grader = await manasimEvalGraderService.getGraderById(id);
    if (!grader) {
      res.status(404).json({ 
        success: false, 
        error: { code: 'NOT_FOUND', message: 'Grader 不存在' }
      });
      return;
    }
    res.json({ success: true, data: grader });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /graders - 创建 Grader
 */
router.post('/graders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // 🔥 修复：添加 grader_type 和 applicable_node_types 参数
    const { name, description, prompt_template, grader_type, applicable_node_types } = req.body;
    
    // 验证必填字段
    if (!name || !prompt_template) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: '名称和提示词模板为必填项' }
      });
      return;
    }

    const grader = await manasimEvalGraderService.createGrader({
      name,
      description,
      prompt_template,
      grader_type,           // 🔥 传递 grader_type
      applicable_node_types  // 🔥 传递 applicable_node_types
    });
    res.status(201).json({ success: true, data: grader });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /graders/:id - 更新 Grader
 */
router.put('/graders/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    // 🔥 修复：添加 grader_type 和 applicable_node_types 参数
    const { name, description, prompt_template, is_active, grader_type, applicable_node_types } = req.body;
    
    // 检查 Grader 是否存在
    const existing = await manasimEvalGraderService.getGraderById(id);
    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Grader 不存在' }
      });
      return;
    }

    await manasimEvalGraderService.updateGrader(id, {
      name,
      description,
      prompt_template,
      is_active,
      grader_type,           // 🔥 传递 grader_type
      applicable_node_types  // 🔥 传递 applicable_node_types
    });

    const updated = await manasimEvalGraderService.getGraderById(id);
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /graders/:id - 删除 Grader
 */
router.delete('/graders/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    await manasimEvalGraderService.deleteGrader(id);
    res.json({ success: true, message: '删除成功' });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Eval 定义相关路由
// ============================================================================

/**
 * GET /definitions - 获取所有 Eval 定义
 */
router.get('/definitions', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const evals = await manasimEvalDefinitionService.getAllEvals();
    
    // 为每个 Eval 获取统计信息
    const evalsWithStats = await Promise.all(
      evals.map(async (eval_) => {
        const stats = await manasimEvalDefinitionService.getEvalStats(eval_.id);
        return { ...eval_, ...stats };
      })
    );
    
    res.json({ success: true, data: evalsWithStats });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /definitions/:id - 获取单个 Eval 定义（含 Tasks）
 */
router.get('/definitions/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const eval_ = await manasimEvalDefinitionService.getEvalWithTasks(id);
    if (!eval_) {
      res.status(404).json({ 
        success: false, 
        error: { code: 'NOT_FOUND', message: 'Eval 不存在' }
      });
      return;
    }
    res.json({ success: true, data: eval_ });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /definitions - 创建 Eval 定义
 */
router.post('/definitions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, description } = req.body;
    
    if (!name) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: '名称为必填项' }
      });
      return;
    }

    const eval_ = await manasimEvalDefinitionService.createEval({ name, description });
    res.status(201).json({ success: true, data: eval_ });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /definitions/:id - 更新 Eval 定义
 */
router.put('/definitions/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const existing = await manasimEvalDefinitionService.getEvalById(id);
    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Eval 不存在' }
      });
      return;
    }

    const { name, description, is_active } = req.body;
    await manasimEvalDefinitionService.updateEval(id, { name, description, is_active });

    const updated = await manasimEvalDefinitionService.getEvalById(id);
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /definitions/:id - 删除 Eval 定义
 */
router.delete('/definitions/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    await manasimEvalDefinitionService.deleteEval(id);
    res.json({ success: true, message: '删除成功' });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Eval-Grader 关联路由 (Phase 2: Eval 级 Grader)
// ============================================================================

/**
 * GET /definitions/:evalId/graders - 获取 Eval 级 Grader 列表
 */
router.get('/definitions/:evalId/graders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const evalId = req.params['evalId'];
    if (!evalId) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 Eval ID' }
      });
      return;
    }

    const graders = await manasimEvalDefinitionService.getGradersByEvalId(evalId);
    res.json({ success: true, data: graders });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /definitions/:evalId/graders - 设置 Eval 级 Grader（替换现有）
 */
router.put('/definitions/:evalId/graders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const evalId = req.params['evalId'];
    if (!evalId) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 Eval ID' }
      });
      return;
    }

    // 检查 Eval 是否存在
    const eval_ = await manasimEvalDefinitionService.getEvalById(evalId);
    if (!eval_) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Eval 不存在' }
      });
      return;
    }

    const { grader_ids } = req.body;
    if (!Array.isArray(grader_ids)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'grader_ids 必须是数组' }
      });
      return;
    }

    await manasimEvalDefinitionService.setEvalGraders(evalId, grader_ids);
    
    const updatedGraders = await manasimEvalDefinitionService.getGradersByEvalId(evalId);
    res.json({ success: true, data: updatedGraders });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /definitions/:evalId/graders/:graderId - 添加单个 Grader 到 Eval
 */
router.post('/definitions/:evalId/graders/:graderId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const evalId = req.params['evalId'];
    const graderId = req.params['graderId'];
    
    if (!evalId || !graderId) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 Eval ID 或 Grader ID' }
      });
      return;
    }

    await manasimEvalDefinitionService.addGraderToEval(evalId, graderId);
    res.json({ success: true, message: '添加成功' });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /definitions/:evalId/graders/:graderId - 从 Eval 移除 Grader
 */
router.delete('/definitions/:evalId/graders/:graderId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const evalId = req.params['evalId'];
    const graderId = req.params['graderId'];
    
    if (!evalId || !graderId) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 Eval ID 或 Grader ID' }
      });
      return;
    }

    await manasimEvalDefinitionService.removeGraderFromEval(evalId, graderId);
    res.json({ success: true, message: '移除成功' });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// 🆕 评估级 Grader 路由（用于 ManaSim 评估输出质量评分）
// ============================================================================

/**
 * GET /definitions/:evalId/evaluation-graders - 获取 Eval 的评估级 Grader
 */
router.get('/definitions/:evalId/evaluation-graders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const evalId = req.params['evalId'];
    if (!evalId) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 Eval ID' }
      });
      return;
    }

    const graders = await manasimEvalDefinitionService.getEvaluationGraders(evalId);
    res.json({ success: true, data: graders });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /definitions/:evalId/evaluation-graders - 设置 Eval 的评估级 Grader
 */
router.put('/definitions/:evalId/evaluation-graders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const evalId = req.params['evalId'];
    if (!evalId) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 Eval ID' }
      });
      return;
    }

    const eval_ = await manasimEvalDefinitionService.getEvalById(evalId);
    if (!eval_) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Eval 不存在' }
      });
      return;
    }

    const { grader_ids } = req.body;
    if (!Array.isArray(grader_ids)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'grader_ids 必须是数组' }
      });
      return;
    }

    await manasimEvalDefinitionService.setEvaluationGraderIds(evalId, grader_ids);
    
    const updatedGraders = await manasimEvalDefinitionService.getEvaluationGraders(evalId);
    res.json({ success: true, data: updatedGraders });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Task 相关路由
// ============================================================================

/**
 * POST /definitions/:evalId/tasks - 添加 Task 到 Eval
 */
router.post('/definitions/:evalId/tasks', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const evalId = req.params['evalId'];
    if (!evalId) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 Eval ID' }
      });
      return;
    }

    // 检查 Eval 是否存在
    const eval_ = await manasimEvalDefinitionService.getEvalById(evalId);
    if (!eval_) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Eval 不存在' }
      });
      return;
    }

    const { scenario_id, simulator_id, max_turns, trial_count, model, prompt_language, ending_mode, grader_ids } = req.body;
    
    if (!scenario_id || !simulator_id) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: '场景和 Simulator 为必填项' }
      });
      return;
    }

    const task = await manasimEvalDefinitionService.createTask(evalId, {
      scenario_id,
      simulator_id,
      max_turns,
      trial_count,
      model,
      prompt_language,
      ending_mode,      // 🔥 添加结束模式
      grader_ids
    });
    res.status(201).json({ success: true, data: task });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /tasks/:id - 获取单个 Task（含 Graders）
 */
router.get('/tasks/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const task = await manasimEvalDefinitionService.getTaskWithGraders(id);
    if (!task) {
      res.status(404).json({ 
        success: false, 
        error: { code: 'NOT_FOUND', message: 'Task 不存在' }
      });
      return;
    }
    res.json({ success: true, data: task });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /tasks/:id - 更新 Task
 */
router.put('/tasks/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const existing = await manasimEvalDefinitionService.getTaskById(id);
    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Task 不存在' }
      });
      return;
    }

    const { scenario_id, simulator_id, max_turns, trial_count, model, prompt_language, ending_mode, sort_order } = req.body;
    await manasimEvalDefinitionService.updateTask(id, {
      scenario_id,
      simulator_id,
      max_turns,
      trial_count,
      model,
      prompt_language,
      ending_mode,      // 🔥 添加结束模式
      sort_order
    });

    const updated = await manasimEvalDefinitionService.getTaskWithGraders(id);
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /tasks/:id - 删除 Task
 */
router.delete('/tasks/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    await manasimEvalDefinitionService.deleteTask(id);
    res.json({ success: true, message: '删除成功' });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /tasks/:id/graders - 更新 Task 的 Graders
 */
router.put('/tasks/:id/graders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const existing = await manasimEvalDefinitionService.getTaskById(id);
    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Task 不存在' }
      });
      return;
    }

    const { grader_ids } = req.body;
    if (!Array.isArray(grader_ids)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'grader_ids 必须是数组' }
      });
      return;
    }

    await manasimEvalDefinitionService.setTaskGraders(id, grader_ids);

    const updated = await manasimEvalDefinitionService.getTaskWithGraders(id);
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Phase 3: Task 节点级 Grader 路由
// ============================================================================

/**
 * GET /tasks/:id/node-graders - 获取 Task 的节点级 Grader 配置
 */
router.get('/tasks/:id/node-graders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const nodeGraders = await manasimEvalDefinitionService.getNodeGradersByTaskId(id);
    res.json({ success: true, data: nodeGraders });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /tasks/:id/node-graders - 设置 Task 的节点级 Grader（替换现有）
 * 请求体: { node_graders: [{ grader_id: string, node_type: string }] }
 */
router.put('/tasks/:id/node-graders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const existing = await manasimEvalDefinitionService.getTaskById(id);
    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Task 不存在' }
      });
      return;
    }

    const { node_graders } = req.body;
    if (!Array.isArray(node_graders)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'node_graders 必须是数组' }
      });
      return;
    }

    await manasimEvalDefinitionService.setTaskNodeGraders(id, node_graders);

    const updated = await manasimEvalDefinitionService.getNodeGradersByTaskId(id);
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// 执行相关路由
// ============================================================================

/**
 * POST /definitions/:id/run - 执行 Eval
 */
router.post('/definitions/:id/run', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const runId = await manasimEvalRunnerService.runEval(id);
    const run = await manasimEvalRunnerService.getRunById(runId);

    res.status(201).json({
      success: true,
      data: run,
      message: 'Eval 开始执行'
    });
  } catch (error: any) {
    if (error.message === 'Eval 不存在' || error.message === 'Eval 没有配置 Task') {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: error.message }
      });
      return;
    }
    next(error);
  }
});

/**
 * GET /runs - 获取所有执行记录
 */
router.get('/runs', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const runs = await manasimEvalRunnerService.getAllRuns();
    res.json({ success: true, data: runs });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /runs/:id - 获取执行详情
 */
router.get('/runs/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const run = await manasimEvalRunnerService.getRunById(id);
    if (!run) {
      res.status(404).json({ 
        success: false, 
        error: { code: 'NOT_FOUND', message: 'Run 不存在' }
      });
      return;
    }

    // 获取所有 Trial
    const trials = await manasimEvalRunnerService.getTrialsByRunId(id);

    // 为每个 Trial 获取评分（包括对话级和节点级）+ 业务过程 LLM 调用汇总
    const trialsWithGrades = await Promise.all(
      trials.map(async (trial) => {
        const grades = await manasimEvalRunnerService.getGradesByTrialId(trial.id);
        const nodeGrades = await manasimEvalRunnerService.getNodeGradesByTrialId(trial.id);
        
        // 🔥 获取业务过程的 LLM 调用汇总（不包括 Grader 调用）
        const llmCalls = await manasimEvalRunnerService.getLLMCallsByTrialId(trial.id);
        const llmCallsSummary = {
          totalCalls: llmCalls.length,
          totalPromptTokens: llmCalls.reduce((sum: number, c: any) => sum + (c.prompt_tokens || 0), 0),
          totalCompletionTokens: llmCalls.reduce((sum: number, c: any) => sum + (c.completion_tokens || 0), 0),
          totalDurationMs: llmCalls.reduce((sum: number, c: any) => sum + (c.duration_ms || 0), 0),
        };
        
        return { ...trial, grades, node_grades: nodeGrades, llm_calls_summary: llmCallsSummary };
      })
    );

    res.json({ 
      success: true, 
      data: { 
        ...run, 
        trials: trialsWithGrades 
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /runs/:id/progress - 获取执行进度（轮询用）
 */
router.get('/runs/:id/progress', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const progress = await manasimEvalRunnerService.getRunProgress(id);
    if (!progress) {
      res.status(404).json({ 
        success: false, 
        error: { code: 'NOT_FOUND', message: 'Run 不存在' }
      });
      return;
    }

    res.json({ success: true, data: progress });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /runs/:id/stop - 停止执行
 */
router.post('/runs/:id/stop', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    await manasimEvalRunnerService.stopRun(id);
    res.json({ success: true, message: '已停止执行' });
  } catch (error: any) {
    if (error.message === 'Run 不存在') {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: error.message }
      });
      return;
    }
    if (error.message === '只能停止正在执行的 Run') {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_STATUS', message: error.message }
      });
      return;
    }
    next(error);
  }
});

/**
 * DELETE /runs/:id - 删除执行记录
 */
router.delete('/runs/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    await manasimEvalRunnerService.deleteRun(id);
    res.json({ success: true, message: '删除成功' });
  } catch (error: any) {
    if (error.message === 'Run 不存在') {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: error.message }
      });
      return;
    }
    if (error.message === '无法删除正在执行的 Run') {
      res.status(400).json({
        success: false,
        error: { code: 'CANNOT_DELETE_RUNNING', message: error.message }
      });
      return;
    }
    next(error);
  }
});

/**
 * GET /trials/:id - 获取 Trial 详情（含对话记录）
 */
router.get('/trials/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    // 使用新方法获取 Trial 详情（包含对话历史）
    const trialWithConversation = await manasimEvalRunnerService.getTrialWithConversation(id);
    if (!trialWithConversation) {
      res.status(404).json({ 
        success: false, 
        error: { code: 'NOT_FOUND', message: 'Trial 不存在' }
      });
      return;
    }

    res.json({ 
      success: true, 
      data: trialWithConversation
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// 导出相关路由
// ============================================================================

/**
 * GET /runs/:id/export - 导出执行报告
 * Query params: format=json|csv (默认 json)
 */
router.get('/runs/:id/export', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const format = (req.query['format'] as string) || 'json';
    
    // 获取完整的 Run 数据
    const run = await manasimEvalRunnerService.getRunById(id);
    if (!run) {
      res.status(404).json({ 
        success: false, 
        error: { code: 'NOT_FOUND', message: 'Run 不存在' }
      });
      return;
    }

    // 获取所有 Trial 及其评分 + 对话记录
    const trials = await manasimEvalRunnerService.getTrialsByRunId(id);
    const trialsWithGrades = await Promise.all(
      trials.map(async (trial) => {
        const grades = await manasimEvalRunnerService.getGradesByTrialId(trial.id);
        const task = await manasimEvalDefinitionService.getTaskById(trial.task_id);

        let messages: Array<{ role: string; content: string }> = [];
        if (trial.conversation_id) {
          try {
            const conv = await manasimConversationService.getConversation(trial.conversation_id);
            messages = (conv.messages || []).map(m => ({ role: m.role, content: m.content }));
          } catch {
            // 对话可能已被删除
          }
        }

        return {
          ...trial,
          grades,
          messages,
          scenario_title: task?.scenario_title || '',
          simulator_name: task?.simulator_name || ''
        };
      })
    );

    const runData = {
      ...run,
      trials: trialsWithGrades
    } as any; // 类型兼容

    if (format === 'csv') {
      const csv = manasimEvalExportService.exportRunToCSV(runData);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="eval-run-${id}.csv"`);
      // 添加 BOM 以支持 Excel 正确识别 UTF-8
      res.send('\uFEFF' + csv);
    } else {
      const json = manasimEvalExportService.exportRunToJSON(runData);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="eval-run-${id}.json"`);
      res.send(json);
    }
  } catch (error) {
    next(error);
  }
});

/**
 * GET /definitions/:id/export - 导出 Eval 定义（完整版）
 */
router.get('/definitions/:id/export', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: '缺少 ID 参数' }
      });
      return;
    }

    const eval_ = await manasimEvalDefinitionService.getEvalWithTasks(id);
    if (!eval_) {
      res.status(404).json({ 
        success: false, 
        error: { code: 'NOT_FOUND', message: 'Eval 不存在' }
      });
      return;
    }

    // 🔥 获取评估级 Grader IDs
    const evaluationGraderIds = await manasimEvalDefinitionService.getEvaluationGraderIds(id);

    // 🔥 获取每个 Task 的节点级 Grader 配置
    const tasksWithNodeGraders = await Promise.all(
      eval_.tasks.map(async (task) => {
        const nodeGraders = await manasimEvalDefinitionService.getNodeGradersByTaskId(task.id);
        return {
          ...task,
          node_grader_configs: nodeGraders.map(ng => ({
            grader_id: ng.grader.id,
            node_type: ng.node_type
          }))
        };
      })
    );

    // 🔥 构建完整的导出数据
    const exportData = {
      ...eval_,
      evaluation_grader_ids: evaluationGraderIds,
      tasks: tasksWithNodeGraders
    };

    const json = manasimEvalExportService.exportEvalDefinition(exportData as any);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="eval-definition-${id}.json"`);
    res.send(json);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /definitions/import - 导入 Eval 定义（完整版）
 */
router.post('/definitions/import', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const importData = req.body;
    
    // 验证导入数据
    const validation = manasimEvalExportService.validateImportData(importData);
    if (!validation.valid) {
      res.status(400).json({
        success: false,
        error: { 
          code: 'VALIDATION_ERROR', 
          message: '导入数据格式无效',
          details: validation.errors
        }
      });
      return;
    }

    // 创建 Eval
    const eval_ = await manasimEvalDefinitionService.createEval({
      name: importData.name,
      description: importData.description
    });

    // 🔥 设置评估级 Grader IDs（如果有）
    if (importData.evaluation_grader_ids && importData.evaluation_grader_ids.length > 0) {
      await manasimEvalDefinitionService.setEvaluationGraderIds(eval_.id, importData.evaluation_grader_ids);
    }

    // 创建 Tasks
    for (const taskData of importData.tasks || []) {
      // 🔥 创建 Task（包含新字段）
      const task = await manasimEvalDefinitionService.createTask(eval_.id, {
        scenario_id: taskData.scenario_id,
        simulator_id: taskData.simulator_id,
        max_turns: taskData.max_turns || 10,
        trial_count: taskData.trial_count || 1,
        model: taskData.model || 'qwen-plus',
        prompt_language: taskData.prompt_language || 'zh',
        ending_mode: taskData.ending_mode || 'turns',
        grader_ids: taskData.grader_ids || []
      });

      // 🔥 添加节点级 Grader 配置（如果有）
      if (taskData.node_grader_configs && taskData.node_grader_configs.length > 0) {
        try {
          await manasimEvalDefinitionService.setTaskNodeGraders(
            task.id,
            taskData.node_grader_configs
          );
        } catch (e) {
          // 忽略节点级 Grader 添加失败（可能 Grader 不存在）
          console.warn(`[Import] 添加节点级 Grader 配置失败:`, e);
        }
      }
    }

    // 返回创建的 Eval（含 Tasks）
    const createdEval = await manasimEvalDefinitionService.getEvalWithTasks(eval_.id);
    res.status(201).json({ 
      success: true, 
      data: createdEval,
      message: `成功导入 Eval，包含 ${importData.tasks?.length || 0} 个 Task`
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// 🔥 智能诊断相关路由
// ============================================================================

/**
 * POST /diagnose - 对低分 Trial 进行智能诊断
 * 
 * 分析对话任务中的问题根源，特别关注：
 * - TMI 状态更新节点
 * - 数值式下属回复节点
 */
router.post('/diagnose', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { trial_id, grade_id } = req.body;
    
    if (!trial_id) {
      res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAM', message: 'trial_id 是必填项' }
      });
      return;
    }

    // 调用诊断服务
    const { manasimEvalDiagnosisService } = await import('../services/manasimEvalDiagnosisService');
    const diagnosis = await manasimEvalDiagnosisService.diagnose(trial_id, grade_id);
    
    res.json({ success: true, data: diagnosis });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /diagnose/trial/:trialId - 获取 Trial 的所有诊断报告
 */
router.get('/diagnose/trial/:trialId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const trialId = req.params['trialId'] as string;
    const { manasimEvalDiagnosisService } = await import('../services/manasimEvalDiagnosisService');
    const reports = await manasimEvalDiagnosisService.getDiagnosisReportsByTrialId(trialId);
    res.json({ success: true, data: reports });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /diagnose/:id - 获取单个诊断报告
 */
router.get('/diagnose/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'] as string;
    const { manasimEvalDiagnosisService } = await import('../services/manasimEvalDiagnosisService');
    const report = await manasimEvalDiagnosisService.getDiagnosisReportById(id);
    
    if (!report) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: '诊断报告不存在' }
      });
      return;
    }
    
    res.json({ success: true, data: report });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// 🆕 诊断器管理路由
// ============================================================================

/**
 * GET /diagnosers - 获取所有诊断器
 */
router.get('/diagnosers', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { manasimEvalDiagnoserService } = await import('../services/manasimEvalDiagnoserService');
    const diagnosers = await manasimEvalDiagnoserService.getAllDiagnosers();
    res.json({ success: true, data: diagnosers });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /diagnosers/active - 获取激活的诊断器
 */
router.get('/diagnosers/active', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { manasimEvalDiagnoserService } = await import('../services/manasimEvalDiagnoserService');
    const diagnosers = await manasimEvalDiagnoserService.getActiveDiagnosers();
    res.json({ success: true, data: diagnosers });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /diagnosers/type/:type - 按类型获取诊断器
 */
router.get('/diagnosers/type/:type', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const diagnoserType = req.params['type'] as string;
    const { manasimEvalDiagnoserService } = await import('../services/manasimEvalDiagnoserService');
    const diagnosers = await manasimEvalDiagnoserService.getDiagnosersByType(diagnoserType as any);
    res.json({ success: true, data: diagnosers });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /diagnosers/:id - 获取单个诊断器
 */
router.get('/diagnosers/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'] as string;
    const { manasimEvalDiagnoserService } = await import('../services/manasimEvalDiagnoserService');
    const diagnoser = await manasimEvalDiagnoserService.getDiagnoserById(id);
    
    if (!diagnoser) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: '诊断器不存在' }
      });
      return;
    }
    
    res.json({ success: true, data: diagnoser });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /diagnosers - 创建诊断器
 */
router.post('/diagnosers', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, diagnoser_type, description, target_prompts, system_prompt, user_message_template, variables } = req.body;
    
    if (!name || !diagnoser_type || !system_prompt || !user_message_template) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_PARAMS', message: '缺少必要参数' }
      });
      return;
    }

    const { manasimEvalDiagnoserService } = await import('../services/manasimEvalDiagnoserService');
    const id = await manasimEvalDiagnoserService.createDiagnoser({
      name,
      diagnoser_type,
      description,
      target_prompts,
      system_prompt,
      user_message_template,
      variables
    });
    
    res.json({ success: true, data: { id } });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /diagnosers/:id - 更新诊断器
 */
router.put('/diagnosers/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'] as string;
    const { manasimEvalDiagnoserService } = await import('../services/manasimEvalDiagnoserService');
    await manasimEvalDiagnoserService.updateDiagnoser(id, req.body);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /diagnosers/:id - 删除诊断器（非预置）
 */
router.delete('/diagnosers/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params['id'] as string;
    const { manasimEvalDiagnoserService } = await import('../services/manasimEvalDiagnoserService');
    await manasimEvalDiagnoserService.deleteDiagnoser(id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /diagnose-with-diagnoser - 使用指定诊断器执行诊断
 */
router.post('/diagnose-with-diagnoser', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { diagnoser_id, trial_id, grade_id, scenario_id, extra_data } = req.body;
    
    if (!diagnoser_id) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_PARAMS', message: '缺少诊断器 ID' }
      });
      return;
    }

    const { manasimEvalDiagnosisService } = await import('../services/manasimEvalDiagnosisService');
    const diagnosis = await manasimEvalDiagnosisService.diagnoseWithDiagnoser(diagnoser_id, {
      trialId: trial_id,
      gradeId: grade_id,
      scenarioId: scenario_id,
      extraData: extra_data
    });
    
    res.json({ success: true, data: diagnosis });
  } catch (error) {
    next(error);
  }
});

export default router;

