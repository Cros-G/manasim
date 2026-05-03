/**
 * MA Eval 路由
 *
 * 挂载在 /api/ma/eval 下。
 * 当前包含 Grader CRUD，后续会扩展 Definition/Task/Run 路由。
 */

import { Router, Request, Response } from 'express';
import { db } from '../models/database';
import { maEvalGraderService } from '../services/maEvalGraderService';
import { maEvalDefinitionService } from '../services/maEvalDefinitionService';
import { maEvalRunnerService } from '../services/maEvalRunnerService';
import { maEvalExportService } from '../services/maEvalExportService';
import * as maEvalQuery from '../services/maEvalQueryService';
import type {
  CreateMAEvalGraderRequest, UpdateMAEvalGraderRequest,
  CreateMAEvalDefinitionRequest, UpdateMAEvalDefinitionRequest,
  CreateMAEvalTaskRequest, UpdateMAEvalTaskRequest,
} from '../types/maEval';

const router = Router();

// ============================================================================
// Grader CRUD — /api/ma/eval/graders
// ============================================================================

router.get('/graders', async (_req: Request, res: Response): Promise<void> => {
  try {
    const graders = await maEvalGraderService.getAllGraders();
    res.json({ success: true, data: graders });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/graders/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const grader = await maEvalGraderService.getGraderById(req.params['id']!);
    if (!grader) {
      res.status(404).json({ success: false, error: 'Grader 不存在' });
      return;
    }
    res.json({ success: true, data: grader });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/graders', async (req: Request, res: Response): Promise<void> => {
  try {
    const data: CreateMAEvalGraderRequest = req.body;
    if (!data.name || !data.prompt_template) {
      res.status(400).json({ success: false, error: 'name 和 prompt_template 为必填' });
      return;
    }
    const grader = await maEvalGraderService.createGrader(data);
    res.status(201).json({ success: true, data: grader });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/graders/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const data: UpdateMAEvalGraderRequest = req.body;
    const grader = await maEvalGraderService.updateGrader(req.params['id']!, data);
    if (!grader) {
      res.status(404).json({ success: false, error: 'Grader 不存在' });
      return;
    }
    res.json({ success: true, data: grader });
  } catch (err: any) {
    if (err.message.includes('预置')) {
      res.status(403).json({ success: false, error: err.message });
      return;
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/graders/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    await maEvalGraderService.deleteGrader(req.params['id']!);
    res.json({ success: true, message: '删除成功' });
  } catch (err: any) {
    if (err.message.includes('预置')) {
      res.status(403).json({ success: false, error: err.message });
      return;
    }
    if (err.message.includes('不存在')) {
      res.status(404).json({ success: false, error: err.message });
      return;
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

// ============================================================================
// Definition CRUD — /api/ma/eval/definitions
// ============================================================================

router.get('/definitions', async (_req: Request, res: Response): Promise<void> => {
  try {
    const defs = await maEvalDefinitionService.getAllDefinitions();
    res.json({ success: true, data: defs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/definitions/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const def = await maEvalDefinitionService.getDefinitionById(req.params['id']!);
    if (!def) {
      res.status(404).json({ success: false, error: 'Eval 不存在' });
      return;
    }
    res.json({ success: true, data: def });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/definitions', async (req: Request, res: Response): Promise<void> => {
  try {
    const data: CreateMAEvalDefinitionRequest = req.body;
    if (!data.name) {
      res.status(400).json({ success: false, error: 'name 为必填' });
      return;
    }
    const def = await maEvalDefinitionService.createDefinition(data);
    res.status(201).json({ success: true, data: def });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/definitions/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const data: UpdateMAEvalDefinitionRequest = req.body;
    const def = await maEvalDefinitionService.updateDefinition(req.params['id']!, data);
    if (!def) {
      res.status(404).json({ success: false, error: 'Eval 不存在' });
      return;
    }
    res.json({ success: true, data: def });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/definitions/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    await maEvalDefinitionService.deleteDefinition(req.params['id']!);
    res.json({ success: true, message: '删除成功' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Eval-level Grader 关联
router.put('/definitions/:id/graders', async (req: Request, res: Response): Promise<void> => {
  try {
    const { grader_ids } = req.body;
    if (!Array.isArray(grader_ids)) {
      res.status(400).json({ success: false, error: 'grader_ids 必须为数组' });
      return;
    }
    await maEvalDefinitionService.setDefinitionGraders(req.params['id']!, grader_ids);
    res.json({ success: true, message: '更新成功' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ============================================================================
// Task CRUD — /api/ma/eval/definitions/:evalId/tasks
// ============================================================================

router.post('/definitions/:evalId/tasks', async (req: Request, res: Response): Promise<void> => {
  try {
    const data: CreateMAEvalTaskRequest = req.body;
    if (!data.scene_id || !data.simulator_id) {
      res.status(400).json({ success: false, error: 'scene_id 和 simulator_id 为必填' });
      return;
    }
    const task = await maEvalDefinitionService.createTask(req.params['evalId']!, data);
    res.status(201).json({ success: true, data: task });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/tasks/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const data: UpdateMAEvalTaskRequest = req.body;
    const task = await maEvalDefinitionService.updateTask(req.params['id']!, data);
    if (!task) {
      res.status(404).json({ success: false, error: 'Task 不存在' });
      return;
    }
    res.json({ success: true, data: task });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/tasks/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    await maEvalDefinitionService.deleteTask(req.params['id']!);
    res.json({ success: true, message: '删除成功' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Task-level Grader 关联
router.put('/tasks/:id/graders', async (req: Request, res: Response): Promise<void> => {
  try {
    const { grader_ids } = req.body;
    if (!Array.isArray(grader_ids)) {
      res.status(400).json({ success: false, error: 'grader_ids 必须为数组' });
      return;
    }
    await maEvalDefinitionService.setTaskGraders(req.params['id']!, grader_ids);
    res.json({ success: true, message: '更新成功' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Task 节点级 Grader 关联
router.put('/tasks/:id/node-graders', async (req: Request, res: Response): Promise<void> => {
  try {
    const { configs } = req.body;
    if (!Array.isArray(configs)) {
      res.status(400).json({ success: false, error: 'configs 必须为数组' });
      return;
    }
    const flatConfigs = configs.flatMap((c: any) =>
      (c.node_types || [c.node_type]).map((nt: string) => ({ grader_id: c.grader_id, node_type: nt }))
    );
    await maEvalDefinitionService.setTaskNodeGraders(req.params['id']!, flatConfigs);
    res.json({ success: true, message: '更新成功' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ============================================================================
// Run / Execute — /api/ma/eval/runs
// ============================================================================

router.post('/definitions/:evalId/run', async (req: Request, res: Response): Promise<void> => {
  try {
    const runId = await maEvalRunnerService.runEval(req.params['evalId']!);
    res.status(201).json({ success: true, data: { run_id: runId } });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.post('/runs/:id/stop', async (req: Request, res: Response): Promise<void> => {
  try {
    await maEvalRunnerService.stopRun(req.params['id']!);
    res.json({ success: true, message: '已发送停止信号' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/runs/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const runId = req.params['id']!;
    const run = await db.get<any>('SELECT status FROM ma_eval_runs WHERE id = ?', [runId]);
    if (!run) { res.status(404).json({ success: false, error: 'Run 不存在' }); return; }
    if (run.status === 'running' && maEvalRunnerService.isRunActive(runId)) {
      res.status(400).json({ success: false, error: '运行中的 Run 不能删除，请先停止' }); return;
    }

    const trialIds = (await db.all<{ id: string }>('SELECT id FROM ma_eval_trials WHERE run_id = ?', [runId])).map(t => t.id);
    if (trialIds.length > 0) {
      const ph = trialIds.map(() => '?').join(',');

      // Bug #9 修复：先收集 eval 对话 id，删 trials 之前删 conversations
      // 否则 messages/audit_logs 留在 DB，长期堆积
      const conversationRows = await db.all<{ conversation_id: string | null }>(
        `SELECT conversation_id FROM ma_eval_trials WHERE id IN (${ph})`, trialIds
      );
      const conversationIds = conversationRows
        .map(r => r.conversation_id)
        .filter((id): id is string => !!id);

      await db.run(`DELETE FROM ma_eval_trial_node_grades WHERE trial_id IN (${ph})`, trialIds);
      await db.run(`DELETE FROM ma_eval_trial_grades WHERE trial_id IN (${ph})`, trialIds);
      await db.run(`DELETE FROM ma_eval_trial_llm_calls WHERE trial_id IN (${ph})`, trialIds);

      if (conversationIds.length > 0) {
        const cph = conversationIds.map(() => '?').join(',');
        // SQLite 默认 foreign_keys 关闭，CASCADE 不会触发，必须手动按依赖顺序删
        await db.run(`DELETE FROM messages WHERE conversation_id IN (${cph})`, conversationIds);
        await db.run(`DELETE FROM ai_audit_logs WHERE conversation_id IN (${cph})`, conversationIds);
        await db.run(`DELETE FROM conversations WHERE id IN (${cph})`, conversationIds);
      }
    }
    await db.run('DELETE FROM ma_eval_trials WHERE run_id = ?', [runId]);
    await db.run('DELETE FROM ma_eval_runs WHERE id = ?', [runId]);
    res.json({ success: true, message: '删除成功' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/runs/batch-delete', async (req: Request, res: Response): Promise<void> => {
  try {
    const { run_ids } = req.body;
    if (!Array.isArray(run_ids) || run_ids.length === 0) {
      res.status(400).json({ success: false, error: 'run_ids 必须为非空数组' }); return;
    }
    const ph = run_ids.map(() => '?').join(',');
    const reallyRunning = run_ids.filter((id: string) => maEvalRunnerService.isRunActive(id));
    if (reallyRunning.length > 0) {
      res.status(400).json({ success: false, error: `有 ${reallyRunning.length} 个正在执行的 Run，请先停止` }); return;
    }

    const trialIds = (await db.all<{ id: string }>(
      `SELECT id FROM ma_eval_trials WHERE run_id IN (${ph})`, run_ids
    )).map(t => t.id);

    if (trialIds.length > 0) {
      const tph = trialIds.map(() => '?').join(',');

      // Bug #9 修复：批量删 Run 时同样级联清理 eval conversations
      const conversationRows = await db.all<{ conversation_id: string | null }>(
        `SELECT conversation_id FROM ma_eval_trials WHERE id IN (${tph})`, trialIds
      );
      const conversationIds = conversationRows
        .map(r => r.conversation_id)
        .filter((id): id is string => !!id);

      await db.run(`DELETE FROM ma_eval_trial_node_grades WHERE trial_id IN (${tph})`, trialIds);
      await db.run(`DELETE FROM ma_eval_trial_grades WHERE trial_id IN (${tph})`, trialIds);
      await db.run(`DELETE FROM ma_eval_trial_llm_calls WHERE trial_id IN (${tph})`, trialIds);

      if (conversationIds.length > 0) {
        const cph = conversationIds.map(() => '?').join(',');
        await db.run(`DELETE FROM messages WHERE conversation_id IN (${cph})`, conversationIds);
        await db.run(`DELETE FROM ai_audit_logs WHERE conversation_id IN (${cph})`, conversationIds);
        await db.run(`DELETE FROM conversations WHERE id IN (${cph})`, conversationIds);
      }
    }
    await db.run(`DELETE FROM ma_eval_trials WHERE run_id IN (${ph})`, run_ids);
    await db.run(`DELETE FROM ma_eval_runs WHERE id IN (${ph})`, run_ids);
    res.json({ success: true, message: `已删除 ${run_ids.length} 条记录` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/runs', async (_req: Request, res: Response): Promise<void> => {
  try {
    const runs = await db.all<any>(
      `SELECT r.*, 
        (SELECT COUNT(*) FROM ma_eval_trials WHERE run_id = r.id AND status IN ('completed','failed')) as completed_trials_live
       FROM ma_eval_runs r ORDER BY r.created_at DESC`
    );
    res.json({ success: true, data: runs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/runs/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const run = await maEvalQuery.getRunById(req.params['id']!);
    if (!run) {
      res.status(404).json({ success: false, error: 'Run 不存在' });
      return;
    }
    const trials = await maEvalQuery.getTrialsByRunId(req.params['id']!);
    const trialsEnriched = await Promise.all(trials.map(maEvalQuery.enrichTrialForRunList));
    res.json({ success: true, data: { ...run, trials: trialsEnriched } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/trials/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const data = await maEvalQuery.getTrialWithFullDetail(req.params['id']!);
    if (!data) {
      res.status(404).json({ success: false, error: 'Trial 不存在' });
      return;
    }
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Export endpoints
router.get('/runs/:id/export/json', async (req: Request, res: Response): Promise<void> => {
  try {
    const data = await maEvalExportService.exportRunAsJson(req.params['id']!);
    res.setHeader('Content-Disposition', `attachment; filename="ma-eval-run-${req.params['id']!.slice(0, 8)}.json"`);
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/runs/:id/export/csv', async (req: Request, res: Response): Promise<void> => {
  try {
    const csv = await maEvalExportService.exportRunAsCsv(req.params['id']!);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ma-eval-run-${req.params['id']!.slice(0, 8)}.csv"`);
    res.send('\uFEFF' + csv);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// SSE progress endpoint
router.get('/runs/:id/progress', async (req: Request, res: Response): Promise<void> => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  });

  const runId = req.params['id']!;
  const interval = setInterval(async () => {
    try {
      const run = await maEvalRunnerService.getRunProgress(runId);
      if (!run) {
        res.write(`data: ${JSON.stringify({ error: 'Run not found' })}\n\n`);
        clearInterval(interval);
        res.end();
        return;
      }

      res.write(`data: ${JSON.stringify(run)}\n\n`);

      if (['completed', 'failed', 'stopped'].includes(run.status)) {
        clearInterval(interval);
        res.end();
      }
    } catch {
      clearInterval(interval);
      res.end();
    }
  }, 2000);

  req.on('close', () => { clearInterval(interval); });
});

export default router;
