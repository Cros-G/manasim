/**
 * ManaSim Eval 执行服务
 * 
 * 负责执行 Scenario Eval（AI 下属行为评估）
 * - 变量准备
 * - 调用 AI
 * - 并行执行
 * - 结果保存
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { openaiService } from './openaiService';
import { manasimScenarioEvalService } from './manasimScenarioEvalService';
import { manasimConversationService } from './manasimConversationService';
import { manasimScenarioService } from './manasimScenarioService';
import { auditService } from './auditService';
import {
  ManasimEvalResult,
  ManasimEvalResultRow,
  EvalResultStatus,
  EvalExecutionStatus,
  EvalTemplateVariables,
  ManasimMessage
} from '../types/manasim';

class ManasimEvalExecutionService {
  // ============================================================================
  // 执行 Eval
  // ============================================================================

  /**
   * 并行执行多个 Eval
   * @returns 返回创建的 result IDs
   */
  async runEvals(conversationId: string, evalIds: string[]): Promise<string[]> {
    if (evalIds.length === 0) return [];

    // 1. 准备变量（只需要准备一次）
    const variables = await this.prepareVariables(conversationId);
    
    // 2. 获取默认模型
    const model = await this.getDefaultEvalModel();

    // 3. 为每个 Eval 创建 pending 状态的结果记录
    const resultIds: string[] = [];
    for (const evalId of evalIds) {
      const eval_ = await manasimScenarioEvalService.getEvalById(evalId);
      if (!eval_) continue;

      const resultId = await this.createPendingResult(conversationId, evalId, eval_.name);
      resultIds.push(resultId);
    }

    // 4. 并行执行（不等待完成，后台运行）
    this.executeEvalsInBackground(resultIds, evalIds, variables, model, conversationId);

    return resultIds;
  }

  /**
   * 后台并行执行 Eval
   */
  private async executeEvalsInBackground(
    resultIds: string[],
    evalIds: string[],
    variables: EvalTemplateVariables,
    model: string,
    conversationId: string
  ): Promise<void> {
    const promises = resultIds.map((resultId, index) => {
      const evalId = evalIds[index] as string | undefined;
      if (!evalId) return Promise.resolve();
      return this.executeSingleEval(resultId, evalId as string, variables, model, conversationId);
    });

    // 等待所有完成（结果已在各自的 promise 中保存）
    await Promise.allSettled(promises);
  }

  /**
   * 执行单个 Eval
   */
  private async executeSingleEval(
    resultId: string,
    evalId: string,
    variables: EvalTemplateVariables,
    model: string,
    conversationId: string
  ): Promise<void> {
    const startTime = Date.now();

    try {
      // 1. 获取 Eval 定义
      const eval_ = await manasimScenarioEvalService.getEvalById(evalId);
      if (!eval_) {
        throw new Error(`Eval not found: ${evalId}`);
      }

      // 2. 更新状态为 running
      await this.updateResultStatus(resultId, 'running');

      // 3. 渲染模板
      const renderedPrompt = this.renderTemplate(eval_.prompt_template, variables);

      // 4. 调用 AI
      const client = openaiService.getClient(model);
      const request = {
        model,
        messages: [
          { role: 'system' as const, content: renderedPrompt }
        ],
        temperature: 0.7
      };

      const completion = await client.chat.completions.create(request);
      const result = completion.choices[0]?.message?.content?.trim() || '无法生成评估结果';
      const durationMs = Date.now() - startTime;

      // 5. 保存成功结果
      await this.updateResultSuccess(resultId, result, model, durationMs, 
        completion.usage?.prompt_tokens || 0,
        completion.usage?.completion_tokens || 0
      );

      // 6. 审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: `[Scenario Eval: ${eval_.name}]`,
        aiRawOutput: result,
        aiParsedOutput: result,
        modelUsed: model,
        isParsingSuccessful: true,
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_scenario_eval',
        promptId: evalId,
        promptName: eval_.name,
        apiRequestFull: request,
        apiResponseFull: completion
      });

    } catch (error: any) {
      const durationMs = Date.now() - startTime;
      const errorMessage = error?.message || String(error);
      
      console.error(`[ScenarioEval] Eval ${evalId} failed:`, errorMessage);
      
      // 保存失败结果
      await this.updateResultFailed(resultId, errorMessage, durationMs);
    }
  }

  // ============================================================================
  // 结果管理
  // ============================================================================

  /**
   * 获取对话的所有 Eval 结果
   */
  async getResultsByConversation(conversationId: string): Promise<ManasimEvalResult[]> {
    const rows = await db.all<ManasimEvalResultRow>(
      `SELECT * FROM manasim_eval_results 
       WHERE conversation_id = ? 
       ORDER BY created_at DESC`,
      [conversationId]
    );
    return rows.map(this.mapResultRow);
  }

  /**
   * 获取最新一批 Eval 结果（用于轮询）
   */
  async getLatestResultsByIds(resultIds: string[]): Promise<EvalExecutionStatus[]> {
    if (resultIds.length === 0) return [];

    const placeholders = resultIds.map(() => '?').join(',');
    const rows = await db.all<ManasimEvalResultRow>(
      `SELECT * FROM manasim_eval_results WHERE id IN (${placeholders})`,
      resultIds
    );

    return rows.map(row => {
      const status: EvalExecutionStatus = {
        eval_id: row.eval_id || '',
        eval_name: row.eval_name,
        result_id: row.id,
        status: row.status as EvalResultStatus
      };
      if (row.result) status.result = row.result;
      if (row.error_message) status.error_message = row.error_message;
      if (row.duration_ms) status.duration_ms = row.duration_ms;
      return status;
    });
  }

  /**
   * 获取单个结果
   */
  async getResultById(resultId: string): Promise<ManasimEvalResult | null> {
    const row = await db.get<ManasimEvalResultRow>(
      'SELECT * FROM manasim_eval_results WHERE id = ?',
      [resultId]
    );
    return row ? this.mapResultRow(row) : null;
  }

  // ============================================================================
  // 私有方法
  // ============================================================================

  /**
   * 准备模板变量
   */
  private async prepareVariables(conversationId: string): Promise<EvalTemplateVariables> {
    // 获取对话和消息
    const { conversation, messages } = await manasimConversationService.getConversation(conversationId);
    if (!conversation) {
      throw new Error(`Conversation not found: ${conversationId}`);
    }

    // 获取场景
    const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

    // 格式化对话历史
    const dialogHistory = messages
      .map((m: ManasimMessage) => {
        const role = m.role === 'user' ? '学员（领导）' : 
                     m.role === 'simulator' ? '学员（Simulator）' : 
                     'AI 下属';
        return `${role}：${m.content}`;
      })
      .join('\n\n');

    // 格式化 TMI 状态
    let finalTmiState = '无';
    if (conversation.cognitive_state) {
      const cs = conversation.cognitive_state as any;
      if (cs.trust?.score !== undefined) {
        // 数值式
        finalTmiState = `Trust: ${cs.trust.score}/5 (${cs.trust.reason || ''})\n` +
                        `Mindset: ${cs.mindset.score}/5 (${cs.mindset.reason || ''})\n` +
                        `Interest: ${cs.interest.score}/5 (${cs.interest.reason || ''})`;
      } else if (cs.trust?.level) {
        // 语义式
        finalTmiState = `Trust: ${cs.trust.level} (${cs.trust.reason || ''})\n` +
                        `Mindset: ${cs.mindset?.level || 'N/A'} (${cs.mindset?.reason || ''})\n` +
                        `Interest: ${cs.interest?.level || 'N/A'} (${cs.interest?.reason || ''})`;
      }
    }

    return {
      dialog_history: dialogHistory,
      background: scenario.background || '',
      learner_goal: scenario.learner_goal || '',
      key_points: scenario.key_points || '',
      final_tmi_state: finalTmiState,
      first_line: partner?.first_line || ''
    };
  }

  /**
   * 渲染模板
   */
  private renderTemplate(template: string, variables: EvalTemplateVariables): string {
    let result = template;
    
    result = result.replace(/\{\{dialog_history\}\}/g, variables.dialog_history);
    result = result.replace(/\{\{background\}\}/g, variables.background);
    result = result.replace(/\{\{learner_goal\}\}/g, variables.learner_goal);
    result = result.replace(/\{\{key_points\}\}/g, variables.key_points);
    result = result.replace(/\{\{final_tmi_state\}\}/g, variables.final_tmi_state);
    result = result.replace(/\{\{first_line\}\}/g, variables.first_line);

    return result;
  }

  /**
   * 获取默认 Eval 模型
   */
  private async getDefaultEvalModel(): Promise<string> {
    const row = await db.get<{ manasim_eval_default_model: string | null }>(
      'SELECT manasim_eval_default_model FROM system_settings LIMIT 1'
    );
    return row?.manasim_eval_default_model || 'qwen-plus';
  }

  /**
   * 创建 pending 状态的结果记录
   */
  private async createPendingResult(
    conversationId: string, 
    evalId: string, 
    evalName: string
  ): Promise<string> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_eval_results 
       (id, conversation_id, eval_id, eval_name, status, created_at)
       VALUES (?, ?, ?, ?, 'pending', ?)`,
      [id, conversationId, evalId, evalName, now]
    );

    return id;
  }

  /**
   * 更新结果状态
   */
  private async updateResultStatus(resultId: string, status: EvalResultStatus): Promise<void> {
    await db.run(
      'UPDATE manasim_eval_results SET status = ? WHERE id = ?',
      [status, resultId]
    );
  }

  /**
   * 更新成功结果
   */
  private async updateResultSuccess(
    resultId: string,
    result: string,
    modelUsed: string,
    durationMs: number,
    promptTokens: number,
    completionTokens: number
  ): Promise<void> {
    await db.run(
      `UPDATE manasim_eval_results SET 
       status = 'completed',
       result = ?,
       model_used = ?,
       duration_ms = ?,
       prompt_tokens = ?,
       completion_tokens = ?
       WHERE id = ?`,
      [result, modelUsed, durationMs, promptTokens, completionTokens, resultId]
    );
  }

  /**
   * 更新失败结果
   */
  private async updateResultFailed(
    resultId: string,
    errorMessage: string,
    durationMs: number
  ): Promise<void> {
    await db.run(
      `UPDATE manasim_eval_results SET 
       status = 'failed',
       error_message = ?,
       duration_ms = ?
       WHERE id = ?`,
      [errorMessage, durationMs, resultId]
    );
  }

  /**
   * 映射数据库行
   */
  private mapResultRow(row: ManasimEvalResultRow): ManasimEvalResult {
    return {
      id: row.id,
      conversation_id: row.conversation_id,
      eval_id: row.eval_id,
      eval_name: row.eval_name,
      result: row.result,
      status: row.status as EvalResultStatus,
      error_message: row.error_message,
      model_used: row.model_used,
      prompt_tokens: row.prompt_tokens,
      completion_tokens: row.completion_tokens,
      duration_ms: row.duration_ms,
      created_at: new Date(row.created_at)
    };
  }
}

export const manasimEvalExecutionService = new ManasimEvalExecutionService();

