/**
 * ManaSim Simulator 控制器
 * 
 * 处理 Simulator 的 CRUD 操作
 */

import { Request, Response, NextFunction } from 'express';
import { manasimSimulatorService } from '../services/manasimSimulatorService';
import { systemSettingsService } from '../services/systemSettingsService';

// ============================================================================
// Simulator CRUD API
// ============================================================================

/**
 * 获取所有 Simulator
 */
export async function getAllSimulators(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const simulators = await manasimSimulatorService.getAllSimulators();
    res.json({ success: true, data: simulators });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取所有启用的 Simulator（供前端选择使用）
 */
export async function getActiveSimulators(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const simulators = await manasimSimulatorService.getActiveSimulators();
    res.json({ success: true, data: simulators });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取单个 Simulator
 */
export async function getSimulatorById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const simulator = await manasimSimulatorService.getSimulatorById(id);
    
    if (!simulator) {
      res.status(404).json({ success: false, error: 'Simulator 不存在' });
      return;
    }
    
    res.json({ success: true, data: simulator });
  } catch (error) {
    next(error);
  }
}

/**
 * 创建 Simulator
 */
export async function createSimulator(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { name, description, system_prompt, model, tags } = req.body;
    
    // 验证必填字段
    if (!name || typeof name !== 'string' || name.trim() === '') {
      res.status(400).json({ success: false, error: 'Simulator 名称不能为空' });
      return;
    }
    
    if (!system_prompt || typeof system_prompt !== 'string' || system_prompt.trim() === '') {
      res.status(400).json({ success: false, error: '系统提示词不能为空' });
      return;
    }
    
    const simulator = await manasimSimulatorService.createSimulator({
      name: name.trim(),
      description: description?.trim(),
      system_prompt: system_prompt.trim(),
      model: model?.trim(),
      tags: tags  // 支持标签
    });
    
    res.status(201).json({ success: true, data: simulator });
  } catch (error) {
    next(error);
  }
}

/**
 * 更新 Simulator
 */
export async function updateSimulator(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const { name, description, system_prompt, model, is_active, tags } = req.body;
    
    const simulator = await manasimSimulatorService.updateSimulator(id, {
      name: name?.trim(),
      description: description?.trim(),
      system_prompt: system_prompt?.trim(),
      model: model?.trim(),
      is_active,
      tags  // 支持标签
    });
    
    if (!simulator) {
      res.status(404).json({ success: false, error: 'Simulator 不存在' });
      return;
    }
    
    res.json({ success: true, data: simulator });
  } catch (error) {
    next(error);
  }
}

/**
 * 删除 Simulator
 */
export async function deleteSimulator(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const deleted = await manasimSimulatorService.deleteSimulator(id);
    
    if (!deleted) {
      res.status(404).json({ success: false, error: 'Simulator 不存在' });
      return;
    }
    
    res.json({ success: true, message: '删除成功' });
  } catch (error) {
    next(error);
  }
}

/**
 * 更新排序
 */
export async function updateSortOrder(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { ids } = req.body;
    
    if (!Array.isArray(ids)) {
      res.status(400).json({ success: false, error: 'ids 必须是数组' });
      return;
    }
    
    await manasimSimulatorService.updateSortOrder(ids);
    res.json({ success: true, message: '排序更新成功' });
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// Simulator 对话 API
// ============================================================================

/**
 * 开启 Simulator 模式
 */
export async function startSimulatorMode(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = req.params['conversationId'] as string;
    const { simulator_id } = req.body;
    
    if (!simulator_id) {
      res.status(400).json({ success: false, error: '请选择 Simulator' });
      return;
    }
    
    const result = await manasimSimulatorService.startSimulatorMode(conversationId, simulator_id);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 停止 Simulator 模式
 */
export async function stopSimulatorMode(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = req.params['conversationId'] as string;
    await manasimSimulatorService.stopSimulatorMode(conversationId);
    res.json({ success: true, message: '已停止 Simulator 模式' });
  } catch (error) {
    next(error);
  }
}

/**
 * 执行一轮 Simulator 对话（流式）
 */
export async function runSimulatorTurn(
  req: Request,
  res: Response,
  _next: NextFunction
): Promise<void> {
  const conversationId = req.params['conversationId'] as string;
  const { simulator_id, history_info } = req.body;

  if (!simulator_id) {
    res.status(400).json({ success: false, error: '请选择 Simulator' });
    return;
  }

  // 设置 SSE 响应头
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  try {
    // 🔥 获取系统设置的提示词语言
    const promptLanguage = await systemSettingsService.getActiveManasimLanguage();
    console.log(`[Simulator API] 使用提示词语言: ${promptLanguage}`);
    
    const stream = manasimSimulatorService.runSimulatorTurn(
      conversationId,
      simulator_id,
      history_info || [],
      undefined,  // overrideModel
      promptLanguage  // 🔥 传递语言设置
    );

    for await (const event of stream) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (error) {
    console.error('[Simulator API] 流式处理失败:', error);
    res.write(`data: ${JSON.stringify({
      type: 'error',
      message: error instanceof Error ? error.message : '处理失败'
    })}\n\n`);
    res.end();
  }
}

