/**
 * ManaSim Scenario Eval 控制器
 * 
 * 处理 Scenario Eval（AI 下属行为评估）相关的 HTTP 请求
 */

import { Request, Response } from 'express';
import { manasimScenarioEvalService } from '../services/manasimScenarioEvalService';
import { manasimEvalExecutionService } from '../services/manasimEvalExecutionService';

class ManasimScenarioEvalController {
  // ============================================================================
  // Eval 定义 CRUD
  // ============================================================================

  /**
   * 获取场景的所有 Eval
   * GET /api/manasim/scenarios/:scenarioId/evals
   */
  async getEvalsByScenario(req: Request, res: Response): Promise<void> {
    try {
      const scenarioId = req.params['scenarioId'] as string;
      const evals = await manasimScenarioEvalService.getEvalsByScenario(scenarioId);
      res.json({ success: true, data: evals });
    } catch (error: any) {
      console.error('[ScenarioEvalController] getEvalsByScenario error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  /**
   * 获取单个 Eval
   * GET /api/manasim/evals/:evalId
   */
  async getEvalById(req: Request, res: Response): Promise<void> {
    try {
      const evalId = req.params['evalId'] as string;
      const eval_ = await manasimScenarioEvalService.getEvalById(evalId);
      if (!eval_) {
        res.status(404).json({ success: false, error: 'Eval not found' });
        return;
      }
      res.json({ success: true, data: eval_ });
    } catch (error: any) {
      console.error('[ScenarioEvalController] getEvalById error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  /**
   * 创建 Eval
   * POST /api/manasim/scenarios/:scenarioId/evals
   */
  async createEval(req: Request, res: Response): Promise<void> {
    try {
      const scenarioId = req.params['scenarioId'] as string;
      const { name, description, prompt_template } = req.body;

      if (!name || !prompt_template) {
        res.status(400).json({ success: false, error: 'name and prompt_template are required' });
        return;
      }

      const eval_ = await manasimScenarioEvalService.createEval(scenarioId, {
        name,
        description,
        prompt_template
      });

      res.json({ success: true, data: eval_ });
    } catch (error: any) {
      console.error('[ScenarioEvalController] createEval error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  /**
   * 更新 Eval
   * PUT /api/manasim/evals/:evalId
   */
  async updateEval(req: Request, res: Response): Promise<void> {
    try {
      const evalId = req.params['evalId'] as string;
      const { name, description, prompt_template, sort_order, is_active } = req.body;

      await manasimScenarioEvalService.updateEval(evalId, {
        name,
        description,
        prompt_template,
        sort_order,
        is_active
      });

      res.json({ success: true, message: 'Eval updated' });
    } catch (error: any) {
      console.error('[ScenarioEvalController] updateEval error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  /**
   * 删除 Eval
   * DELETE /api/manasim/evals/:evalId
   */
  async deleteEval(req: Request, res: Response): Promise<void> {
    try {
      const evalId = req.params['evalId'] as string;
      await manasimScenarioEvalService.deleteEval(evalId);
      res.json({ success: true, message: 'Eval deleted' });
    } catch (error: any) {
      console.error('[ScenarioEvalController] deleteEval error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  /**
   * 为场景添加预置 Eval 模板
   * POST /api/manasim/scenarios/:scenarioId/evals/add-presets
   */
  async addPresetEvals(req: Request, res: Response): Promise<void> {
    try {
      const scenarioId = req.params['scenarioId'] as string;
      const addedCount = await manasimScenarioEvalService.addPresetEvalsToScenario(scenarioId);
      res.json({ success: true, data: { added_count: addedCount } });
    } catch (error: any) {
      console.error('[ScenarioEvalController] addPresetEvals error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  /**
   * 获取预置模板列表
   * GET /api/manasim/evals/presets
   */
  async getPresetTemplates(_req: Request, res: Response): Promise<void> {
    try {
      const presets = manasimScenarioEvalService.getPresetTemplates();
      res.json({ success: true, data: presets });
    } catch (error: any) {
      console.error('[ScenarioEvalController] getPresetTemplates error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  // ============================================================================
  // Eval 执行
  // ============================================================================

  /**
   * 执行 Eval（并行）
   * POST /api/manasim/conversations/:conversationId/run-evals
   */
  async runEvals(req: Request, res: Response): Promise<void> {
    try {
      const conversationId = req.params['conversationId'] as string;
      const { eval_ids } = req.body;

      if (!eval_ids || !Array.isArray(eval_ids) || eval_ids.length === 0) {
        res.status(400).json({ success: false, error: 'eval_ids is required and must be a non-empty array' });
        return;
      }

      const resultIds = await manasimEvalExecutionService.runEvals(conversationId, eval_ids);
      res.json({ success: true, data: { result_ids: resultIds } });
    } catch (error: any) {
      console.error('[ScenarioEvalController] runEvals error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  /**
   * 获取 Eval 结果（轮询用）
   * POST /api/manasim/eval-results/poll
   */
  async pollResults(req: Request, res: Response): Promise<void> {
    try {
      const { result_ids } = req.body;

      if (!result_ids || !Array.isArray(result_ids)) {
        res.status(400).json({ success: false, error: 'result_ids is required and must be an array' });
        return;
      }

      const results = await manasimEvalExecutionService.getLatestResultsByIds(result_ids);
      res.json({ success: true, data: results });
    } catch (error: any) {
      console.error('[ScenarioEvalController] pollResults error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  /**
   * 获取对话的所有 Eval 结果
   * GET /api/manasim/conversations/:conversationId/eval-results
   */
  async getEvalResults(req: Request, res: Response): Promise<void> {
    try {
      const conversationId = req.params['conversationId'] as string;
      const results = await manasimEvalExecutionService.getResultsByConversation(conversationId);
      res.json({ success: true, data: results });
    } catch (error: any) {
      console.error('[ScenarioEvalController] getEvalResults error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }
}

export const manasimScenarioEvalController = new ManasimScenarioEvalController();

