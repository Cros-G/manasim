/**
 * MA Simulator 路由
 *
 * CRUD API for Multi-Agent Simulators
 */

import { Router, Request, Response, NextFunction } from 'express';
import { maSimulatorService } from '../services/maSimulatorService';
import { maSimulatorConversationService } from '../services/maSimulatorConversationService';

const router = Router();

router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const simulators = await maSimulatorService.getAllSimulators();
    res.json({ success: true, data: simulators });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const simulator = await maSimulatorService.getSimulatorById(req.params['id']!);
    if (!simulator) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Simulator 不存在' } });
      return;
    }
    res.json({ success: true, data: simulator });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, description, system_prompt, model, tags, variant } = req.body;
    if (!name || !system_prompt) {
      res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'name 和 system_prompt 为必填' } });
      return;
    }
    const simulator = await maSimulatorService.createSimulator({
      name, description, system_prompt, model, tags, variant
    });
    res.status(201).json({ success: true, data: simulator });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const simulator = await maSimulatorService.updateSimulator(req.params['id']!, req.body);
    if (!simulator) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Simulator 不存在' } });
      return;
    }
    res.json({ success: true, data: simulator });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deleted = await maSimulatorService.deleteSimulator(req.params['id']!);
    if (!deleted) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Simulator 不存在' } });
      return;
    }
    res.json({ success: true, message: '删除成功' });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Simulator 对话 SSE 端点
// ============================================================================

/**
 * POST /api/ma/simulators/conversations/:conversationId/run-turn
 * 执行一轮 Simulator 对话（SSE 流式）
 */
router.post('/conversations/:conversationId/run-turn', async (req: Request, res: Response) => {
  const { conversationId } = req.params;
  const { simulatorId, model, facilitatorMode } = req.body as {
    simulatorId: string;
    model?: string;
    facilitatorMode?: 'single' | 'multi';
  };

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (!simulatorId) {
    res.write(`data: ${JSON.stringify({ type: 'error', message: 'simulatorId 为必填' })}\n\n`);
    res.end();
    return;
  }

  try {
    const opts: { model?: string; facilitatorMode?: 'single' | 'multi' } = {};
    if (model) opts.model = model;
    if (facilitatorMode) opts.facilitatorMode = facilitatorMode;

    const eventStream = maSimulatorConversationService.runSimulatorTurn(
      conversationId!, simulatorId, opts
    );

    for await (const event of eventStream) {
      const sseData: any = { type: event.type };
      if (event.content !== undefined) sseData.content = event.content;
      if (event.message !== undefined) sseData.message = event.message;
      if (event.data !== undefined) sseData.data = event.data;
      res.write(`data: ${JSON.stringify(sseData)}\n\n`);
    }

    res.end();
  } catch (error: any) {
    res.write(`data: ${JSON.stringify({ type: 'error', message: error.message || '未知错误' })}\n\n`);
    res.end();
  }
});

/**
 * POST /api/ma/simulators/conversations/:conversationId/start
 * 开启 Simulator 模式
 */
router.post('/conversations/:conversationId/start', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { simulatorId } = req.body;
    if (!simulatorId) {
      res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'simulatorId 为必填' } });
      return;
    }
    await maSimulatorConversationService.startSimulatorMode(req.params['conversationId']!, simulatorId);
    res.json({ success: true, message: 'Simulator 模式已开启' });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/ma/simulators/conversations/:conversationId/stop
 * 关闭 Simulator 模式
 */
router.post('/conversations/:conversationId/stop', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await maSimulatorConversationService.stopSimulatorMode(req.params['conversationId']!);
    res.json({ success: true, message: 'Simulator 模式已关闭' });
  } catch (error) {
    next(error);
  }
});

export { router as maSimulatorRoutes };
