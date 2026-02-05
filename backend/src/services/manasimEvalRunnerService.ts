/**
 * ManaSim Eval Runner 服务
 * 
 * 负责 Eval 的执行：
 * 1. 创建 Run 和 Trial 记录
 * 2. 并行执行 Trial（最多 10 个并发）
 * 3. 执行 Simulator 对话
 * 4. 调用 Grader 评分
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { manasimEvalDefinitionService } from './manasimEvalDefinitionService';
import { manasimConversationService } from './manasimConversationService';
import { manasimScenarioService } from './manasimScenarioService';
import { manasimSimulatorService } from './manasimSimulatorService';
import { manasimIntentService } from './manasimIntentService';  // 🔥 意图分类服务
import { manasimEvaluationService } from './manasimEvaluationService';  // 🆕 ManaSim 评估服务
import { openaiService } from './openaiService';
import { systemSettingsService } from './systemSettingsService';
import { auditService } from './auditService';
import {
  ManasimEvalRun,
  ManasimEvalRunRow,
  ManasimEvalTrial,
  ManasimEvalTrialRow,
  ManasimEvalTrialWithTask,
  ManasimEvalTrialGrade,
  ManasimEvalTrialGradeRow,
  EvalStatus,
  GraderType,
  EvalRunProgress,
  GraderOutput,
  GraderTemplateVariables,
  ManasimEvalGrader,
  NodeGraderVariables
} from '../types/manasimEval';

// 默认并发数（可通过设置覆盖）
const DEFAULT_MAX_CONCURRENT = 10;

/**
 * 🌐 获取对话角色标签（支持多语言）
 * @param language 语言设置：'en' | 'zh' | undefined
 */
function getRoleLabels(language?: string): { leader: string; subordinate: string; learner: string; aiSubordinate: string } {
  if (language === 'en' || language === 'English') {
    return {
      leader: 'Leader',
      subordinate: 'Subordinate',
      learner: 'Learner',
      aiSubordinate: 'AI Subordinate'
    };
  }
  return {
    leader: '领导',
    subordinate: '下属',
    learner: '学员',
    aiSubordinate: 'AI扮演的下属'
  };
}

/**
 * 简单的信号量实现
 */
class Semaphore {
  private permits: number;
  private waiting: Array<() => void> = [];

  constructor(permits: number) {
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.waiting.push(resolve);
    });
  }

  release(): void {
    if (this.waiting.length > 0) {
      const next = this.waiting.shift();
      if (next) next();
    } else {
      this.permits++;
    }
  }
}

class ManasimEvalRunnerService {

  // ============================================================================
  // 执行 Eval
  // ============================================================================

  /**
   * 执行 Eval
   * 返回 Run ID，执行在后台进行
   */
  async runEval(evalId: string): Promise<string> {
    // 1. 获取 Eval 定义
    const eval_ = await manasimEvalDefinitionService.getEvalWithTasks(evalId);
    if (!eval_) {
      throw new Error('Eval 不存在');
    }

    if (eval_.tasks.length === 0) {
      throw new Error('Eval 没有配置 Task');
    }

    // 2. 创建 Run 记录
    const runId = uuidv4();
    const now = new Date().toISOString();

    // 计算总 Trial 数
    const totalTrials = eval_.tasks.reduce((sum, task) => sum + task.trial_count, 0);

    await db.run(
      `INSERT INTO manasim_eval_runs 
       (id, eval_id, eval_name_snapshot, status, total_tasks, total_trials, started_at, created_at)
       VALUES (?, ?, ?, 'running', ?, ?, ?, ?)`,
      [runId, evalId, eval_.name, eval_.tasks.length, totalTrials, now, now]
    );

    // 3. 为每个 Task 创建 Trial 记录
    const trials: Array<{ id: string; taskId: string; trialNumber: number; graderIds: string[] }> = [];
    
    for (const task of eval_.tasks) {
      // 🔥 Phase 2: 获取合并后的 Grader（Eval 级 + Task 级）
      const effectiveGraders = await manasimEvalDefinitionService.getEffectiveGradersForTask(task.id);
      console.log(`[EvalRunner] Task ${task.id} 有效 Grader: ${effectiveGraders.length} 个 (Eval级+Task级)`);

      for (let i = 1; i <= task.trial_count; i++) {
        const trialId = uuidv4();
        await db.run(
          `INSERT INTO manasim_eval_trials 
           (id, run_id, task_id, trial_number, status, created_at)
           VALUES (?, ?, ?, ?, 'pending', ?)`,
          [trialId, runId, task.id, i, now]
        );

        // 为每个 Trial 创建 Grade 记录（使用合并后的 Grader）
        for (const grader of effectiveGraders) {
          const gradeId = uuidv4();
          await db.run(
            `INSERT INTO manasim_eval_trial_grades 
             (id, trial_id, grader_id, grader_name_snapshot, status, created_at)
             VALUES (?, ?, ?, ?, 'pending', ?)`,
            [gradeId, trialId, grader.id, grader.name, now]
          );
        }

        trials.push({
          id: trialId,
          taskId: task.id,
          trialNumber: i,
          graderIds: effectiveGraders.map(g => g.id)
        });
      }
    }

    // 4. 在后台执行所有 Trial
    this.executeTrials(runId, trials, eval_.tasks).catch(error => {
      console.error('[EvalRunner] 执行失败:', error);
      // 更新 Run 状态为失败
      db.run(
        `UPDATE manasim_eval_runs SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ?`,
        [error.message, new Date().toISOString(), runId]
      );
    });

    return runId;
  }

  /**
   * 并行执行所有 Trial
   */
  private async executeTrials(
    runId: string,
    trials: Array<{ id: string; taskId: string; trialNumber: number; graderIds: string[] }>,
    tasks: any[]
  ): Promise<void> {
    // 🔥 从设置获取并发数
    const settings = await systemSettingsService.getSettings();
    const maxConcurrent = settings.eval_max_concurrent || DEFAULT_MAX_CONCURRENT;
    const semaphore = new Semaphore(maxConcurrent);
    
    console.log(`[EvalRunner] 开始执行 ${trials.length} 个 Trial (并发数: ${maxConcurrent})`);

    // 构建 Task 查找表
    const taskMap = new Map(tasks.map(t => [t.id, t]));

    // 并行执行，使用信号量控制并发
    await Promise.all(
      trials.map(async (trial) => {
        await semaphore.acquire();
        try {
          const task = taskMap.get(trial.taskId);
          if (!task) {
            throw new Error(`Task ${trial.taskId} 不存在`);
          }
          await this.executeTrial(runId, trial.id, task);
        } finally {
          semaphore.release();
          // 更新进度
          await this.updateRunProgress(runId);
        }
      })
    );

    // 所有 Trial 完成后，更新 Run 状态
    const now = new Date().toISOString();
    await db.run(
      `UPDATE manasim_eval_runs SET status = 'completed', completed_at = ? WHERE id = ?`,
      [now, runId]
    );

    console.log(`[EvalRunner] Eval Run ${runId} 执行完成`);
  }

  /**
   * 执行单个 Trial
   */
  private async executeTrial(_runId: string, trialId: string, task: any): Promise<void> {
    console.log(`[EvalRunner] 开始执行 Trial ${trialId}`);
    const startTime = new Date().toISOString();

    try {
      // 1. 更新 Trial 状态为 running
      await db.run(
        `UPDATE manasim_eval_trials SET status = 'running', started_at = ? WHERE id = ?`,
        [startTime, trialId]
      );

      // 2. 创建对话（标记为 Eval 对话，不显示在主界面）
      const { conversationId } = await manasimConversationService.createConversation(
        task.scenario_id,
        `Eval Trial ${trialId.substring(0, 8)}`,
        true  // isEval = true
      );

      // 更新 Trial 的 conversation_id
      await db.run(
        `UPDATE manasim_eval_trials SET conversation_id = ? WHERE id = ?`,
        [conversationId, trialId]
      );

      // 3. 执行 Simulator 对话循环
      let turnCount = 0;
      let historyInfo: string[] = [];

      // 🔥 获取最大轮数：Task 配置优先，否则用系统设置
      const settings = await systemSettingsService.getSettings();
      const maxTurns = task.max_turns || settings.eval_max_turns || 20;
      const intentDetectionEnabled = settings.eval_intent_detection_enabled;
      
      console.log(`[EvalRunner] Trial ${trialId} - 配置: maxTurns=${maxTurns}, intentDetection=${intentDetectionEnabled}`);

      // 🔥 获取场景背景（用于意图分类）
      let scenarioBackground = '';
      if (intentDetectionEnabled) {
        const { scenario } = await manasimScenarioService.getScenarioById(task.scenario_id);
        scenarioBackground = scenario?.background || '';
      }

      while (turnCount < maxTurns) {
        turnCount++;
        console.log(`[EvalRunner] Trial ${trialId} - 第 ${turnCount} 轮 (maxTurns: ${maxTurns}, 意图检测: ${intentDetectionEnabled})`);

        // 更新当前轮数
        await db.run(
          `UPDATE manasim_eval_trials SET current_turn = ? WHERE id = ?`,
          [turnCount, trialId]
        );

        // 执行一轮 Simulator 对话（非流式）
        // 传入 Task 配置的模型和提示词语言
        // Phase 3: 传入 trialId 和 turnNumber 用于记录 LLM 调用
        const result = await this.runSimulatorTurnSync(
          conversationId,
          task.simulator_id,
          historyInfo,
          task.model,
          task.prompt_language,
          trialId,     // Phase 3
          turnCount    // Phase 3
        );

        if (result.error) {
          throw new Error(result.error);
        }

        // 更新历史信息
        if (result.new_info && result.new_info.length > 0) {
          historyInfo = [...historyInfo, ...result.new_info];
        }

        // 🔥 检测 AI 下属回复是否包含结束信号（受设置控制）
        // 修改说明：意图分类在 AI 下属回复之后执行，判断 AI 下属是否发出了结束信号
        if (intentDetectionEnabled && result.assistant_message) {
          try {
            // 获取对话历史（此时已包含 AI 下属的最新回复）
            const { messages } = await manasimConversationService.getConversation(conversationId);
            // 🌐 使用语言偏好获取角色标签
            const roleLabels = getRoleLabels(task.prompt_language);
            const dialogHistory = messages
              .map(m => {
                const role = (m.role === 'user' || (m.role as string) === 'simulator') ? roleLabels.leader : roleLabels.subordinate;
                return `${role}: ${m.content}`;
              })
              .join('\n');

            // 获取场景背景（如果还没获取）
            let background = scenarioBackground;
            if (!background) {
              const { scenario } = await manasimScenarioService.getScenarioById(task.scenario_id);
              background = scenario?.background || '';
            }

            // 调用意图分类服务（传入 AI 下属的回复，🔥 传递语言设置）
            const intentResult = await manasimIntentService.classifyIntent(
              result.assistant_message,
              dialogHistory,
              background,
              task.model,
              conversationId,
              task.prompt_language as 'zh' | 'en'  // 🔥 传递语言设置
            );

            console.log(`[EvalRunner] Trial ${trialId} - 意图分类（AI下属回复）: ${intentResult.classification} (${intentResult.reason || ''})`);

            // 如果是 ending，结束对话
            if (intentResult.classification === 'ending') {
              console.log(`[EvalRunner] Trial ${trialId} - 🛑 检测到结束信号，终止对话 (轮次: ${turnCount})`);
              break;
            }
          } catch (intentError) {
            console.error(`[EvalRunner] Trial ${trialId} - 意图分类失败，继续执行:`, intentError);
            // 意图分类失败不影响继续执行
          }
        }
      }

      // 4. 对话完成，更新状态为评分中
      await db.run(
        `UPDATE manasim_eval_trials SET grading_status = 'grading' WHERE id = ?`,
        [trialId]
      );

      // 执行 Grader 评分
      await this.runGraders(trialId, conversationId, task);
      
      // 评分完成
      await db.run(
        `UPDATE manasim_eval_trials SET grading_status = 'done' WHERE id = ?`,
        [trialId]
      );

      // 5. 更新 Trial 状态为 completed
      await db.run(
        `UPDATE manasim_eval_trials SET status = 'completed', completed_at = ? WHERE id = ?`,
        [new Date().toISOString(), trialId]
      );

      console.log(`[EvalRunner] Trial ${trialId} 完成`);
    } catch (error: any) {
      console.error(`[EvalRunner] Trial ${trialId} 失败:`, error);
      await db.run(
        `UPDATE manasim_eval_trials SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ?`,
        [error.message, new Date().toISOString(), trialId]
      );
    }
  }

  /**
   * 执行一轮 Simulator 对话（Eval 专用，使用非流式调用以提升性能）
   * Phase 3: 增加 trialId 和 turnNumber 参数，用于记录 LLM 调用
   * 🔥 返回 simulator_message 以支持自然结束模式
   * 🔥 返回 assistant_message 用于意图分类（判断 AI 下属是否发出结束信号）
   * 🔥 使用非流式调用 AI 下属，避免流式传输的额外开销
   */
  private async runSimulatorTurnSync(
    conversationId: string,
    simulatorId: string,
    historyInfo: string[],
    model?: string,
    promptLanguage?: string,
    trialId?: string,
    turnNumber?: number
  ): Promise<{ error?: string; new_info?: string[]; simulator_message?: string; assistant_message?: string }> {
    try {
      // 记录开始时间（使用 SQLite 兼容的格式 YYYY-MM-DD HH:MM:SS）
      const now = new Date();
      const turnStartTime = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')} ${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}:${String(now.getUTCSeconds()).padStart(2, '0')}`;
      
      // 收集输出
      let newInfo: string[] = [];
      let simulatorMessage = '';  // 🔥 记录 Simulator 的发言
      let assistantMessage = '';  // 🔥 记录 AI 下属的回复（用于意图分类）

      // 🔥 Eval 场景：使用非流式调用（useStreaming = false），性能提升 3-5 倍
      for await (const event of manasimSimulatorService.runSimulatorTurn(
        conversationId,
        simulatorId,
        historyInfo,
        model,
        promptLanguage,
        false  // 🔥 useStreaming = false，使用非流式调用
      )) {
        if (event.type === 'error') {
          return { error: event.message || '未知错误' };
        }
        if (event.type === 'info_extracted' && event.new_info) {
          newInfo = event.new_info;
        }
        // 🔥 捕获 Simulator 的发言
        if (event.type === 'simulator_done' && event.content) {
          simulatorMessage = event.content;
        }
        // 🔥 捕获 AI 下属的回复（用于意图分类）
        if (event.type === 'done' && event.assistant_message) {
          assistantMessage = event.assistant_message;
        }
      }

      // Phase 3: 从审计日志获取这一轮的所有 LLM 调用并记录
      if (trialId && turnNumber) {
        await this.recordLLMCallsFromAuditLogs(trialId, turnNumber, conversationId, turnStartTime);
      }

      return { new_info: newInfo, simulator_message: simulatorMessage, assistant_message: assistantMessage };
    } catch (error: any) {
      return { error: error.message || '执行失败' };
    }
  }

  /**
   * Phase 3: 从审计日志获取 LLM 调用并记录到 Trial
   */
  private async recordLLMCallsFromAuditLogs(
    trialId: string,
    turnNumber: number,
    conversationId: string,
    sinceTime: string
  ): Promise<void> {
    // 从审计日志获取这一轮的所有 LLM 调用
    const auditLogs = await db.all<{
      id: string;
      prompt_id: string | null;
      prompt_name: string | null;
      call_type: string | null;
      system_prompt: string;
      user_input: string;
      ai_raw_output: string;
      model_used: string;
      prompt_tokens: number | null;
      completion_tokens: number | null;
      response_time_ms: number | null;
    }>(
      `SELECT id, prompt_id, prompt_name, call_type, system_prompt, user_input, ai_raw_output, 
              model_used, prompt_tokens, completion_tokens, response_time_ms 
       FROM ai_audit_logs 
       WHERE conversation_id = ? AND created_at >= ?
       ORDER BY created_at ASC`,
      [conversationId, sinceTime]
    );

    if (auditLogs.length === 0) {
      console.log(`[EvalRunner] Turn ${turnNumber}: 没有找到审计日志记录`);
      return;
    }

    console.log(`[EvalRunner] Turn ${turnNumber}: 从审计日志获取 ${auditLogs.length} 条 LLM 调用`);

    for (const log of auditLogs) {
      // 使用 prompt_id 作为 node_type（如果存在）
      const nodeType = log.prompt_id || log.call_type || 'unknown';
      
      const llmCallData: {
        node_type: string;
        system_prompt: string;
        user_message: string;
        llm_output: string;
        model_used: string;
        prompt_tokens?: number;
        completion_tokens?: number;
        duration_ms?: number;
      } = {
        node_type: nodeType,
        system_prompt: log.system_prompt,
        user_message: log.user_input,
        llm_output: log.ai_raw_output,
        model_used: log.model_used
      };
      
      // 可选属性只在有值时添加
      if (log.prompt_tokens) llmCallData.prompt_tokens = log.prompt_tokens;
      if (log.completion_tokens) llmCallData.completion_tokens = log.completion_tokens;
      if (log.response_time_ms) llmCallData.duration_ms = log.response_time_ms;
      
      await this.recordLLMCall(trialId, turnNumber, llmCallData);
    }
  }

  /**
   * Phase 3: 记录 LLM 调用到数据库
   */
  private async recordLLMCall(
    trialId: string,
    turnNumber: number,
    llmCall: {
      node_type: string;
      system_prompt: string;
      user_message: string;
      llm_output: string;
      model_used: string;
      prompt_tokens?: number;
      completion_tokens?: number;
      duration_ms?: number;
    }
  ): Promise<void> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_eval_trial_llm_calls 
       (id, trial_id, turn_number, node_type, system_prompt, user_message, llm_output, 
        model_used, prompt_tokens, completion_tokens, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        trialId,
        turnNumber,
        llmCall.node_type,
        llmCall.system_prompt,
        llmCall.user_message,
        llmCall.llm_output,
        llmCall.model_used,
        llmCall.prompt_tokens || null,
        llmCall.completion_tokens || null,
        llmCall.duration_ms || null,
        now
      ]
    );

    console.log(`[EvalRunner] 记录 LLM 调用: ${llmCall.node_type} (Turn ${turnNumber})`);
  }

  /**
   * 执行所有 Grader 评分（包括对话级、节点级、评估级）
   */
  private async runGraders(trialId: string, conversationId: string, task: any): Promise<void> {
    console.log(`[EvalRunner] 开始评分 Trial ${trialId}`);

    // 准备变量
    const variables = await this.prepareGraderVariables(conversationId, task);
    // 优先使用 Task 配置的模型，否则使用系统默认模型
    const model = task.model || await systemSettingsService.getDefaultModel();
    console.log(`[EvalRunner] 使用模型: ${model}`);

    // 获取所有待评分的 Grade 记录（对话级）
    const grades = await db.all<ManasimEvalTrialGradeRow>(
      `SELECT * FROM manasim_eval_trial_grades WHERE trial_id = ?`,
      [trialId]
    );

    // 并行评分（对话级）
    await Promise.all(
      grades.map(async (grade) => {
        await this.runSingleGrader(grade, variables, model);
      })
    );

    // Phase 3: 执行节点级 Grader
    await this.runNodeGraders(trialId, task, model);

    // 🆕 Phase 4: 执行 ManaSim 评估 + 评估级 Grader
    await this.runManasimEvaluation(trialId, conversationId, task, model);
  }

  /**
   * 🆕 执行 ManaSim 评估（能力分析 + 可能结果）并运行评估级 Grader
   */
  private async runManasimEvaluation(
    trialId: string, 
    conversationId: string, 
    task: any, 
    model: string
  ): Promise<void> {
    // 1. 获取 Eval 定义的评估级 Grader 配置
    const evalDefinition = await db.get<{ evaluation_grader_ids: string | null }>(
      `SELECT ed.evaluation_grader_ids 
       FROM manasim_eval_definitions ed
       JOIN manasim_eval_tasks t ON t.eval_id = ed.id
       WHERE t.id = ?`,
      [task.id]
    );

    // 如果没有配置评估级 Grader，跳过
    if (!evalDefinition?.evaluation_grader_ids) {
      console.log(`[EvalRunner] Trial ${trialId} - 未配置评估级 Grader，跳过 ManaSim 评估`);
      return;
    }

    const evaluationGraderIds: string[] = JSON.parse(evalDefinition.evaluation_grader_ids || '[]');
    if (evaluationGraderIds.length === 0) {
      console.log(`[EvalRunner] Trial ${trialId} - 评估级 Grader 列表为空，跳过`);
      return;
    }

    console.log(`[EvalRunner] Trial ${trialId} - 开始执行 ManaSim 评估...`);

    // 2. 更新评估状态
    await db.run(
      `UPDATE manasim_eval_trials SET evaluation_status = 'running' WHERE id = ?`,
      [trialId]
    );

    try {
      // 3. 执行 ManaSim 评估（能力分析 + 可能结果）
      // 🌐 传入语言设置，确保对话历史使用正确的角色标签
      const evalResult = await manasimEvaluationService.generateEvaluationForEval(conversationId, model, task.prompt_language);

      if (!evalResult.canEvaluate) {
        console.log(`[EvalRunner] Trial ${trialId} - 跳过评估: ${evalResult.skipReason}`);
        await db.run(
          `UPDATE manasim_eval_trials 
           SET evaluation_status = 'skipped', evaluation_error = ? 
           WHERE id = ?`,
          [evalResult.skipReason, trialId]
        );
        return;
      }

      // 4. 保存评估原始输出
      await db.run(
        `UPDATE manasim_eval_trials 
         SET evaluation_analysis_result = ?, evaluation_outcome_result = ?, evaluation_status = 'completed'
         WHERE id = ?`,
        [evalResult.analysisOutput, evalResult.outcomeOutput, trialId]
      );

      console.log(`[EvalRunner] Trial ${trialId} - ManaSim 评估完成，开始评估级 Grader 评分`);

      // 5. 执行评估级 Grader
      for (const graderId of evaluationGraderIds) {
        await this.runEvaluationGrader(trialId, graderId, evalResult.variables, model);
      }

      console.log(`[EvalRunner] Trial ${trialId} - 评估级 Grader 评分完成`);
    } catch (error: any) {
      console.error(`[EvalRunner] Trial ${trialId} - ManaSim 评估失败:`, error);
      await db.run(
        `UPDATE manasim_eval_trials SET evaluation_status = 'failed', evaluation_error = ? WHERE id = ?`,
        [error.message, trialId]
      );
    }
  }

  /**
   * 🆕 执行单个评估级 Grader
   */
  private async runEvaluationGrader(
    trialId: string,
    graderId: string,
    variables: Record<string, string>,
    model: string
  ): Promise<void> {
    const gradeId = uuidv4();
    const now = new Date().toISOString();

    try {
      // 获取 Grader 信息
      const grader = await db.get<ManasimEvalGrader>(
        `SELECT * FROM manasim_eval_graders WHERE id = ? AND grader_type = 'evaluation'`,
        [graderId]
      );

      if (!grader) {
        console.error(`[EvalRunner] 评估级 Grader ${graderId} 不存在或类型不匹配`);
        return;
      }

      // 创建评分记录（复用 trial_grades 表，通过 grader_type 区分）
      await db.run(
        `INSERT INTO manasim_eval_trial_grades 
         (id, trial_id, grader_id, grader_name_snapshot, status, created_at)
         VALUES (?, ?, ?, ?, 'running', ?)`,
        [gradeId, trialId, graderId, grader.name, now]
      );

      // 渲染模板
      const prompt = this.renderTemplate(grader.prompt_template, variables);

      // 调用 LLM
      const startTime = Date.now();
      const client = openaiService.getClient(model);
      const completion = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: '请评估并输出评分结果。' }
        ],
        temperature: 0.3
      });

      const durationMs = Date.now() - startTime;
      const rawOutput = completion.choices[0]?.message?.content || '';

      // 解析输出
      const output = this.parseGraderOutput(rawOutput);

      // 更新评分记录（包含 LLM 原始调用记录）
      const userMessage = '请评估并输出评分结果。';
      await db.run(
        `UPDATE manasim_eval_trial_grades 
         SET status = 'completed', score = ?, reason = ?, model_used = ?,
             prompt_tokens = ?, completion_tokens = ?, duration_ms = ?,
             grader_llm_system_prompt = ?, grader_llm_user_message = ?, grader_llm_output = ?
         WHERE id = ?`,
        [
          output.score,
          output.reason,
          model,
          completion.usage?.prompt_tokens || 0,
          completion.usage?.completion_tokens || 0,
          durationMs,
          prompt,           // 🔥 保存渲染后的 system prompt
          userMessage,      // 🔥 保存 user message
          rawOutput,        // 🔥 保存 LLM 原始输出
          gradeId
        ]
      );

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId: trialId,
        systemPrompt: prompt,
        userInput: userMessage,
        aiRawOutput: rawOutput,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful: true,
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'eval_grader_evaluation',
        promptId: graderId,
        promptName: grader.name
      });

      console.log(`[EvalRunner] 评估级 Grader ${grader.name}: ${output.score}分`);
    } catch (error: any) {
      console.error(`[EvalRunner] 评估级 Grader ${graderId} 失败:`, error);
      await db.run(
        `UPDATE manasim_eval_trial_grades SET status = 'failed', error_message = ? WHERE id = ?`,
        [error.message, gradeId]
      );
    }
  }

  /**
   * Phase 3: 执行节点级 Grader
   */
  private async runNodeGraders(trialId: string, task: any, model: string): Promise<void> {
    // 获取 Task 配置的节点级 Grader
    const nodeGraders = await manasimEvalDefinitionService.getNodeGradersByTaskId(task.id);
    
    if (nodeGraders.length === 0) {
      console.log(`[EvalRunner] Task ${task.id} 没有配置节点级 Grader，跳过`);
      return;
    }

    console.log(`[EvalRunner] 开始节点级评分，共 ${nodeGraders.length} 个 Grader 配置`);

    // 🔥 获取完整场景和人设信息（用于节点级 Grader）
    const trial = await db.get<{ conversation_id: string }>(
      `SELECT conversation_id FROM manasim_eval_trials WHERE id = ?`,
      [trialId]
    );
    
    // 默认空值
    let scenarioInfo: {
      scenario_title: string;
      scenario_background: string;
      background_thirdperson: string;
      learner_goal: string;
      key_points: string;
      // 🔥 存储原始消息数组，而不是格式化字符串
      messages: Array<{ role: string; content: string }>;
      // Partner 信息
      partner_name: string;
      partner_bio: string;
      bio: string;
      first_line: string;
      hidden_info: string;
      name: string;
      age: string;
      position: string;
      career_length: string;
      tenure: string;
      // 🌐 语言设置
      prompt_language: string;
    } = {
      scenario_title: '',
      scenario_background: '',
      background_thirdperson: '',
      learner_goal: '',
      key_points: '',
      messages: [],
      partner_name: '',
      partner_bio: '',
      bio: '',
      first_line: '',
      hidden_info: '',
      name: '',
      age: '',
      position: '',
      career_length: '',
      tenure: '',
      // 🌐 语言设置
      prompt_language: task.prompt_language || 'zh'
    };
    
    if (trial?.conversation_id) {
      try {
        const { conversation, messages } = await manasimConversationService.getConversation(trial.conversation_id);
        const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);
        
        // 场景信息
        scenarioInfo.scenario_title = scenario?.task_title || '未知场景';
        scenarioInfo.scenario_background = scenario?.background || '';
        scenarioInfo.background_thirdperson = scenario?.background_thirdperson || '';
        scenarioInfo.learner_goal = scenario?.learner_goal || '';
        scenarioInfo.key_points = scenario?.key_points || '';
        // 🔥 保存原始消息数组，用于后续根据 turn_number 动态截取
        scenarioInfo.messages = messages.map(m => ({ role: m.role, content: m.content }));
        
        // Partner 信息
        if (partner) {
          scenarioInfo.partner_name = partner.name || '';
          scenarioInfo.partner_bio = partner.bio || '';
          scenarioInfo.bio = partner.bio || '';
          scenarioInfo.first_line = partner.first_line || '';
          scenarioInfo.hidden_info = partner.hidden_info || '';
          scenarioInfo.name = partner.name || '';
          scenarioInfo.age = partner.age ? String(partner.age) : '';
          scenarioInfo.position = partner.position || '';
          scenarioInfo.career_length = partner.career_length || '';
          scenarioInfo.tenure = partner.tenure || '';
        }
      } catch (e) {
        console.warn(`[EvalRunner] 获取节点级 Grader 上下文信息失败:`, e);
      }
    }

    // 获取 Trial 的所有 LLM 调用记录
    const llmCalls = await db.all<{
      id: string;
      turn_number: number;
      node_type: string;
      system_prompt: string;
      user_message: string;
      llm_output: string;
    }>(
      `SELECT id, turn_number, node_type, system_prompt, user_message, llm_output 
       FROM manasim_eval_trial_llm_calls 
       WHERE trial_id = ?
       ORDER BY turn_number ASC`,
      [trialId]
    );

    if (llmCalls.length === 0) {
      console.log(`[EvalRunner] Trial ${trialId} 没有 LLM 调用记录，跳过节点级评分`);
      return;
    }

    // 为每个 LLM 调用匹配相应的 Grader
    for (const llmCall of llmCalls) {
      // 找出适用于此节点类型的 Grader
      // 匹配时忽略语言后缀（-en, -zh），以支持多语言配置
      const normalizeNodeType = (nodeType: string) => nodeType.replace(/-en$|-zh$/, '');
      const normalizedCallType = normalizeNodeType(llmCall.node_type);
      
      const applicableGraders = nodeGraders.filter(ng => {
        const normalizedConfigType = normalizeNodeType(ng.node_type);
        return normalizedConfigType === normalizedCallType || ng.node_type === llmCall.node_type;
      });
      
      for (const { grader } of applicableGraders) {
        // 🔥 传递场景上下文信息
        await this.runSingleNodeGrader(trialId, llmCall, grader, model, scenarioInfo);
      }
    }
  }

  /**
   * Phase 3: 执行单个节点级 Grader
   */
  private async runSingleNodeGrader(
    trialId: string,
    llmCall: {
      id: string;
      turn_number: number;
      node_type: string;
      system_prompt: string;
      user_message: string;
      llm_output: string;
    },
    grader: ManasimEvalGrader,
    model: string,
    // 🔥 完整场景和人设上下文（包含原始消息数组）
    scenarioContext: {
      scenario_title: string;
      scenario_background: string;
      background_thirdperson: string;
      learner_goal: string;
      key_points: string;
      messages: Array<{ role: string; content: string }>;
      partner_name: string;
      partner_bio: string;
      bio: string;
      first_line: string;
      hidden_info: string;
      name: string;
      age: string;
      position: string;
      // 🌐 语言设置
      prompt_language: string;
      career_length: string;
      tenure: string;
    }
  ): Promise<void> {
    const gradeId = uuidv4();
    const now = new Date().toISOString();

    try {
      // 创建评分记录
      await db.run(
        `INSERT INTO manasim_eval_trial_node_grades 
         (id, trial_id, llm_call_id, grader_id, grader_name_snapshot, node_type, turn_number, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'running', ?)`,
        [gradeId, trialId, llmCall.id, grader.id, grader.name, llmCall.node_type, llmCall.turn_number, now]
      );

      // 🔥 根据 turn_number 动态计算对话历史和当前轮消息
      // 
      // 【重要】Eval 场景中的实际消息结构（有开场白！）：
      // 
      // 索引 0: assistant (开场白，不属于任何 Turn)
      // 索引 1: simulator (Turn 1 领导发言)
      // 索引 2: assistant (Turn 1 AI 下属回复) ← Turn 1 的核心评估内容
      // 索引 3: simulator (Turn 2 领导发言)
      // 索引 4: assistant (Turn 2 AI 下属回复) ← Turn 2 的核心评估内容
      // ...
      //
      // 规律（考虑开场白偏移）：
      // - Turn N 的领导发言索引 = 2*N - 1
      // - Turn N 的 AI 下属回复索引 = 2*N
      //
      const turnNumber = llmCall.turn_number;
      const currentTurnLeaderIdx = 2 * turnNumber - 1;      // Turn 1 → 1, Turn 2 → 3
      const currentTurnAssistantIdx = 2 * turnNumber;       // Turn 1 → 2, Turn 2 → 4
      
      // 🔥 dialog_history：截至当前轮 AI 下属回复之前的所有对话
      // 包含：开场白 + 前 N-1 轮完整对话 + 当前轮领导发言
      const historyEndIdx = currentTurnAssistantIdx;  // 不包含当前轮的 AI 下属消息
      const historyMessages = scenarioContext.messages.slice(0, historyEndIdx);
      // 🌐 使用语言偏好获取角色标签
      const nodeRoleLabels = getRoleLabels(scenarioContext.prompt_language);
      const dialogHistory = historyMessages
        .map(m => {
          const role = m.role === 'assistant' ? nodeRoleLabels.subordinate : nodeRoleLabels.leader;
          return `${role}: ${m.content}`;
        })
        .join('\n') || (scenarioContext.prompt_language === 'en' || scenarioContext.prompt_language === 'English' ? '(First turn, no dialog history)' : '（第一轮，无历史对话）');
      
      // 🔥 当前轮领导说的话（在 AI 下属回复之前）
      const currentLeaderMessage = scenarioContext.messages[currentTurnLeaderIdx]?.content || '';
      
      // 🔥 当前轮 AI 下属说的话（这是被评估的核心内容！）
      const currentAssistantMessage = scenarioContext.messages[currentTurnAssistantIdx]?.content || '';

      // 🔥 准备节点级变量（包含完整场景和人设信息）
      const variables: NodeGraderVariables = {
        // 节点信息
        node_type: llmCall.node_type,
        turn_number: llmCall.turn_number,
        // LLM 输入输出（支持两种写法）
        llm_system_prompt: llmCall.system_prompt,
        system_prompt: llmCall.system_prompt,
        llm_user_message: llmCall.user_message,
        user_message: llmCall.user_message,
        llm_output: llmCall.llm_output,
        // 🔥 对话上下文（修正后的）
        dialog_history: dialogHistory,                         // 截至当前轮之前的对话
        current_leader_message: currentLeaderMessage,          // 当前轮领导说的话
        current_assistant_message: currentAssistantMessage,    // 当前轮 AI 下属说的话
        // 🔥 完整场景信息
        scenario_title: scenarioContext.scenario_title,
        scenario_background: scenarioContext.scenario_background,
        background_thirdperson: scenarioContext.background_thirdperson,
        learner_goal: scenarioContext.learner_goal,
        key_points: scenarioContext.key_points,
        // 🔥 完整角色信息
        partner_name: scenarioContext.partner_name,
        partner_bio: scenarioContext.partner_bio,
        bio: scenarioContext.bio,
        first_line: scenarioContext.first_line,
        hidden_info: scenarioContext.hidden_info,
        name: scenarioContext.name,
        age: scenarioContext.age,
        position: scenarioContext.position,
        career_length: scenarioContext.career_length,
        tenure: scenarioContext.tenure
      };

      // 渲染模板
      const prompt = this.renderTemplate(grader.prompt_template, variables);

      // 调用 LLM
      const startTime = Date.now();
      const client = openaiService.getClient(model);
      const completion = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: '请评估并输出评分结果。' }
        ],
        temperature: 0.3
      });

      const durationMs = Date.now() - startTime;
      const rawOutput = completion.choices[0]?.message?.content || '';

      // 解析输出
      const output = this.parseGraderOutput(rawOutput);

      // 更新评分记录（包含 Grader 的 LLM 输入输出）
      await db.run(
        `UPDATE manasim_eval_trial_node_grades 
         SET status = 'completed', score = ?, reason = ?, model_used = ?,
             prompt_tokens = ?, completion_tokens = ?, duration_ms = ?,
             grader_prompt = ?, grader_output = ?
         WHERE id = ?`,
        [
          output.score,
          output.reason,
          model,
          completion.usage?.prompt_tokens || 0,
          completion.usage?.completion_tokens || 0,
          durationMs,
          prompt,       // 🔥 保存 Grader 发送给 LLM 的完整 prompt
          rawOutput,    // 🔥 保存 LLM 返回的原始输出
          gradeId
        ]
      );

      console.log(`[EvalRunner] 节点级评分完成: ${grader.name} -> ${llmCall.node_type} (Turn ${llmCall.turn_number}): ${output.score}分`);
    } catch (error: any) {
      console.error(`[EvalRunner] 节点级评分失败:`, error);
      await db.run(
        `UPDATE manasim_eval_trial_node_grades SET status = 'failed', error_message = ? WHERE id = ?`,
        [error.message, gradeId]
      );
    }
  }

  /**
   * 执行单个 Grader 评分
   */
  private async runSingleGrader(
    grade: ManasimEvalTrialGradeRow,
    variables: GraderTemplateVariables,
    model: string
  ): Promise<void> {
    try {
      // 更新状态为 running
      await db.run(
        `UPDATE manasim_eval_trial_grades SET status = 'running' WHERE id = ?`,
        [grade.id]
      );

      // 获取 Grader 模板
      const grader = await db.get<{ prompt_template: string }>(
        `SELECT prompt_template FROM manasim_eval_graders WHERE id = ?`,
        [grade.grader_id]
      );

      if (!grader) {
        throw new Error('Grader 不存在');
      }

      // 渲染模板
      const prompt = this.renderTemplate(grader.prompt_template, variables);

      // 🔥 DEBUG: 检查渲染后的 prompt 是否包含对话历史
      console.log(`[EvalRunner] Grader ${grade.grader_name_snapshot} - prompt 长度: ${prompt.length}`);
      if (!prompt.includes('领导:') && !prompt.includes('下属:')) {
        console.error(`[EvalRunner] ⚠️⚠️⚠️ prompt 中没有对话内容！Grader=${grade.grader_name_snapshot}`);
        console.error(`[EvalRunner] prompt 前500字符: ${prompt.substring(0, 500)}`);
        console.error(`[EvalRunner] variables.dialog_history 长度: ${(variables as any).dialog_history?.length || 0}`);
      }

      // 调用 LLM
      const startTime = Date.now();
      const client = openaiService.getClient(model);
      const completion = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: '请评估并输出评分结果。' }
        ],
        temperature: 0.3
      });

      const durationMs = Date.now() - startTime;
      const rawOutput = completion.choices[0]?.message?.content || '';

      // 解析输出
      const output = this.parseGraderOutput(rawOutput);

      // 🔥 记录审计日志
      await auditService.logAIInteraction({
        conversationId: grade.trial_id,  // 使用 trial_id 作为关联
        systemPrompt: prompt,
        userInput: '请评估并输出评分结果。',
        aiRawOutput: rawOutput,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful: output.score !== 3 || output.reason !== '解析失败，默认3分',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'eval_grader',  // 🔥 Grader 调用类型
        promptId: grade.grader_id || undefined,
        promptName: grade.grader_name_snapshot || undefined
      });

      // 保存结果（包含 LLM 原始调用记录）
      const userMessage = '请评估并输出评分结果。';
      await db.run(
        `UPDATE manasim_eval_trial_grades 
         SET status = 'completed', score = ?, reason = ?, model_used = ?,
             prompt_tokens = ?, completion_tokens = ?, duration_ms = ?,
             grader_llm_system_prompt = ?, grader_llm_user_message = ?, grader_llm_output = ?
         WHERE id = ?`,
        [
          output.score,
          output.reason,
          model,
          completion.usage?.prompt_tokens || 0,
          completion.usage?.completion_tokens || 0,
          durationMs,
          prompt,           // 🔥 保存渲染后的 system prompt
          userMessage,      // 🔥 保存 user message
          rawOutput,        // 🔥 保存 LLM 原始输出
          grade.id
        ]
      );
    } catch (error: any) {
      console.error(`[EvalRunner] Grader ${grade.id} 评分失败:`, error);
      await db.run(
        `UPDATE manasim_eval_trial_grades SET status = 'failed', error_message = ? WHERE id = ?`,
        [error.message, grade.id]
      );
    }
  }

  /**
   * 准备 Grader 模板变量
   */
  private async prepareGraderVariables(
    conversationId: string,
    task: any
  ): Promise<GraderTemplateVariables> {
    // 获取对话和场景信息
    const { conversation, messages } = await manasimConversationService.getConversation(conversationId);
    const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

    // 🔥 DEBUG: 检查 messages 是否有内容
    console.log(`[EvalRunner] prepareGraderVariables - conversationId: ${conversationId}`);
    console.log(`[EvalRunner] prepareGraderVariables - messages 数量: ${messages.length}`);
    if (messages.length > 0) {
      console.log(`[EvalRunner] prepareGraderVariables - 第一条消息: ${messages[0]?.content?.substring(0, 100)}...`);
    }

    // 🌐 使用语言偏好获取角色标签
    const graderRoleLabels = getRoleLabels(task.prompt_language);
    // 构建对话历史
    const dialogHistory = messages
      .map(m => {
        const role = m.role === 'assistant' ? graderRoleLabels.subordinate : graderRoleLabels.leader;
        return `${role}: ${m.content}`;
      })
      .join('\n');
    
    // 🔥 DEBUG: 检查 dialogHistory 是否有内容
    console.log(`[EvalRunner] prepareGraderVariables - dialogHistory 长度: ${dialogHistory.length}`);
    if (dialogHistory.length === 0) {
      console.error(`[EvalRunner] ⚠️⚠️⚠️ dialogHistory 为空！conversationId=${conversationId}`);
    }

    // 获取最终 TMI 状态
    const lastAssistantMsg = messages.filter(m => m.role === 'assistant').pop();
    let finalTmiState = '无';
    if (lastAssistantMsg?.cognitive_state) {
      const state = lastAssistantMsg.cognitive_state;
      if ('trust' in state && typeof state.trust === 'object') {
        // V2/V3 TMI 状态
        finalTmiState = JSON.stringify(state, null, 2);
      } else {
        // V1 状态
        finalTmiState = JSON.stringify(state, null, 2);
      }
    }

    // 获取 Simulator 名称
    const simulator = await manasimSimulatorService.getSimulatorById(task.simulator_id);

    // 获取数值式 TMI 定义（如果场景是数值式模式）
    let numericTmiDefinition = '无';
    if (scenario?.tmi_mode === 'numeric' && scenario.numeric_tmi_definition) {
      numericTmiDefinition = JSON.stringify(scenario.numeric_tmi_definition, null, 2);
    }

    return {
      // 场景信息
      scenario_title: scenario?.task_title || '未知场景',
      scenario_background: scenario?.background || '',
      background_thirdperson: scenario?.background_thirdperson || scenario?.background || '', // 🔥 兼容某些 Grader 使用
      learner_goal: scenario?.learner_goal || '',
      key_points: scenario?.key_points || '',
      // 角色信息（完整版，兼容不同模板写法）
      partner_name: partner?.name || '未知',
      partner_bio: partner?.bio || '',
      bio: partner?.bio || '',  // 🔥 别名，兼容某些 Grader
      first_line: partner?.first_line || '',
      hidden_info: partner?.hidden_info || '',
      // 🔥 新增：角色详细信息（兼容评估级模板写法）
      name: partner?.name || '未知',
      age: partner?.age?.toString() || '',
      position: partner?.position || '',
      career_length: partner?.career_length || '',
      tenure: partner?.tenure || '',
      // 对话数据
      dialog_history: dialogHistory,
      turn_count: Math.floor(messages.length / 2),
      final_tmi_state: finalTmiState,
      numeric_tmi_definition: numericTmiDefinition,
      // 其他
      simulator_name: simulator?.name || '未知 Simulator'
    };
  }

  /**
   * 渲染模板
   * Phase 3: 改为接受通用的 Record 类型，支持对话级和节点级变量
   */
  private renderTemplate(template: string, variables: Record<string, any>): string {
    let result = template;
    
    for (const [key, value] of Object.entries(variables)) {
      const placeholder = `{{${key}}}`;
      const valueStr = String(value ?? '');
      if (template.includes(placeholder) && valueStr.length === 0) {
        console.warn(`[EvalRunner] ⚠️ 变量 ${key} 的值为空！`);
      }
      result = result.replace(new RegExp(placeholder, 'g'), valueStr);
    }
    
    // 检查是否还有未被替换的变量
    const unreplacedPlaceholders = result.match(/\{\{[^}]+\}\}/g) || [];
    if (unreplacedPlaceholders.length > 0) {
      console.error(`[EvalRunner] ⚠️⚠️⚠️ 模板中有未被替换的变量: ${unreplacedPlaceholders.join(', ')}`);
    }
    
    return result;
  }

  /**
   * 解析 Grader 输出
   * 🔥 增强版：清理特殊字符，多种方式尝试解析
   */
  private parseGraderOutput(rawOutput: string): GraderOutput {
    // 🔥 Step 1: 清理可能导致 JSON 解析失败的特殊字符
    let cleanedOutput = rawOutput
      .replace(/^\uFEFF/, '')           // 移除 BOM
      .replace(/[\u200B-\u200D\uFEFF]/g, '')  // 移除零宽字符
      .replace(/[\x00-\x1F\x7F]/g, ' ')  // 移除控制字符
      .trim();
    
    try {
      // 🔥 Step 2: 尝试提取 JSON（使用非贪婪匹配）
      // 匹配第一个完整的 JSON 对象
      const jsonMatch = cleanedOutput.match(/\{[^{}]*"score"\s*:\s*\d[^{}]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          score: Math.min(5, Math.max(1, parseInt(parsed.score) || 3)),
          reason: parsed.reason || '无评分理由'
        };
      }
      
      // 🔥 Step 3: 尝试贪婪匹配（兼容嵌套 JSON 的情况）
      const greedyMatch = cleanedOutput.match(/\{[\s\S]*\}/);
      if (greedyMatch) {
        const parsed = JSON.parse(greedyMatch[0]);
        return {
          score: Math.min(5, Math.max(1, parseInt(parsed.score) || 3)),
          reason: parsed.reason || '无评分理由'
        };
      }
    } catch (e) {
      console.error('[EvalRunner] 解析 Grader 输出失败:', e);
      console.error('[EvalRunner] 原始输出:', rawOutput.substring(0, 200));
      console.error('[EvalRunner] 清理后输出:', cleanedOutput.substring(0, 200));
    }

    // 🔥 Step 4: 尝试修复常见的 JSON 格式错误
    try {
      // 修复缺少引号的 reason 值：{"score": 5, "reason": 未提及任何..."}
      const fixedOutput = cleanedOutput
        .replace(/"reason"\s*:\s*([^"}\n][^"}\n]*)"?\}/g, '"reason": "$1"}');
      
      const fixedMatch = fixedOutput.match(/\{[^{}]*"score"\s*:\s*\d[^{}]*\}/);
      if (fixedMatch) {
        try {
          const parsed = JSON.parse(fixedMatch[0]);
          console.log('[EvalRunner] ✅ 修复 JSON 格式后解析成功');
          return {
            score: Math.min(5, Math.max(1, parseInt(parsed.score) || 3)),
            reason: parsed.reason || '无评分理由'
          };
        } catch (e3) {
          // 修复后仍然失败，继续下一步
        }
      }
    } catch (e2) {
      console.error('[EvalRunner] JSON 修复尝试失败:', e2);
    }

    // 🔥 Step 5: 尝试用正则直接提取 score 和 reason
    try {
      const scoreMatch = cleanedOutput.match(/"score"\s*:\s*(\d)/);
      // 匹配 reason 的值，可能有引号也可能没有
      const reasonMatch = cleanedOutput.match(/"reason"\s*:\s*"?([^"}]+)"?\s*\}/);
      if (scoreMatch && scoreMatch[1]) {
        return {
          score: Math.min(5, Math.max(1, parseInt(scoreMatch[1], 10) || 3)),
          reason: reasonMatch?.[1]?.trim() || '正则提取成功，但无评分理由'
        };
      }
    } catch (e2) {
      console.error('[EvalRunner] 正则提取也失败:', e2);
    }

    // 默认返回
    return {
      score: 3,
      reason: '评分解析失败: ' + rawOutput.substring(0, 100)
    };
  }

  /**
   * 更新 Run 进度
   */
  private async updateRunProgress(runId: string): Promise<void> {
    const result = await db.get<{ completed: number; total: number }>(
      `SELECT 
        COUNT(CASE WHEN status IN ('completed', 'failed') THEN 1 END) as completed,
        COUNT(*) as total
       FROM manasim_eval_trials WHERE run_id = ?`,
      [runId]
    );

    if (result) {
      await db.run(
        `UPDATE manasim_eval_runs SET completed_trials = ? WHERE id = ?`,
        [result.completed, runId]
      );
    }
  }

  // ============================================================================
  // 查询
  // ============================================================================

  /**
   * 获取所有 Run
   */
  async getAllRuns(): Promise<ManasimEvalRun[]> {
    const rows = await db.all<ManasimEvalRunRow>(
      `SELECT * FROM manasim_eval_runs ORDER BY created_at DESC`
    );
    return rows.map(this.mapRunRow);
  }

  /**
   * 获取 Eval 的所有 Run
   */
  async getRunsByEvalId(evalId: string): Promise<ManasimEvalRun[]> {
    const rows = await db.all<ManasimEvalRunRow>(
      `SELECT * FROM manasim_eval_runs WHERE eval_id = ? ORDER BY created_at DESC`,
      [evalId]
    );
    return rows.map(this.mapRunRow);
  }

  /**
   * 获取 Run 详情
   */
  async getRunById(id: string): Promise<ManasimEvalRun | null> {
    const row = await db.get<ManasimEvalRunRow>(
      `SELECT * FROM manasim_eval_runs WHERE id = ?`,
      [id]
    );
    return row ? this.mapRunRow(row) : null;
  }

  /**
   * 获取 Run 进度
   */
  async getRunProgress(id: string): Promise<EvalRunProgress | null> {
    const run = await this.getRunById(id);
    if (!run) return null;

    return {
      id: run.id,
      status: run.status,
      total_tasks: run.total_tasks,
      completed_tasks: run.completed_tasks,
      total_trials: run.total_trials,
      completed_trials: run.completed_trials,
      error_message: run.error_message
    };
  }

  /**
   * 🔥 停止正在执行的 Run
   */
  async stopRun(id: string): Promise<void> {
    const run = await this.getRunById(id);
    if (!run) {
      throw new Error('Run 不存在');
    }

    if (run.status !== 'running') {
      throw new Error('只能停止正在执行的 Run');
    }

    // 更新状态为 failed
    await db.run(
      `UPDATE manasim_eval_runs 
       SET status = 'failed', error_message = '用户手动停止', completed_at = ? 
       WHERE id = ?`,
      [new Date().toISOString(), id]
    );

    // 更新所有未完成的 Trial 为 failed
    await db.run(
      `UPDATE manasim_eval_trials 
       SET status = 'failed', error_message = '用户手动停止', completed_at = ? 
       WHERE run_id = ? AND status IN ('pending', 'running')`,
      [new Date().toISOString(), id]
    );

    console.log(`[EvalRunner] Run ${id} 已被手动停止`);
  }

  /**
   * 🔥 删除 Run（及其所有关联数据）
   */
  async deleteRun(id: string): Promise<void> {
    // 检查 Run 是否存在
    const run = await this.getRunById(id);
    if (!run) {
      throw new Error('Run 不存在');
    }

    // 检查 Run 是否正在执行
    if (run.status === 'running') {
      throw new Error('无法删除正在执行的 Run');
    }

    // 获取所有 Trial ID
    const trials = await db.all<{ id: string }>(
      'SELECT id FROM manasim_eval_trials WHERE run_id = ?',
      [id]
    );
    const trialIds = trials.map(t => t.id);

    // 开始删除（按照外键依赖顺序）
    if (trialIds.length > 0) {
      const placeholders = trialIds.map(() => '?').join(',');
      
      // 1. 删除诊断报告
      await db.run(
        `DELETE FROM manasim_eval_diagnosis_reports WHERE trial_id IN (${placeholders})`,
        trialIds
      );

      // 2. 删除节点级评分
      await db.run(
        `DELETE FROM manasim_eval_trial_node_grades WHERE trial_id IN (${placeholders})`,
        trialIds
      );

      // 3. 删除 LLM 调用记录
      await db.run(
        `DELETE FROM manasim_eval_trial_llm_calls WHERE trial_id IN (${placeholders})`,
        trialIds
      );

      // 4. 删除评分记录
      await db.run(
        `DELETE FROM manasim_eval_trial_grades WHERE trial_id IN (${placeholders})`,
        trialIds
      );
    }

    // 5. 删除 Trial 记录
    await db.run('DELETE FROM manasim_eval_trials WHERE run_id = ?', [id]);

    // 6. 删除 Run 记录
    await db.run('DELETE FROM manasim_eval_runs WHERE id = ?', [id]);

    console.log(`[EvalRunner] 已删除 Run ${id} 及其 ${trialIds.length} 个 Trial`);
  }

  /**
   * 获取 Run 的所有 Trial（包含场景和 Simulator 名称）
   */
  async getTrialsByRunId(runId: string): Promise<ManasimEvalTrialWithTask[]> {
    const rows = await db.all<ManasimEvalTrialRow & { scenario_title?: string; simulator_name?: string; max_turns?: number }>(
      `SELECT 
        t.*,
        s.task_title as scenario_title,
        sim.name as simulator_name,
        task.max_turns as max_turns
       FROM manasim_eval_trials t
       LEFT JOIN manasim_eval_tasks task ON t.task_id = task.id
       LEFT JOIN manasim_scenarios s ON task.scenario_id = s.id
       LEFT JOIN manasim_simulators sim ON task.simulator_id = sim.id
       WHERE t.run_id = ? 
       ORDER BY t.created_at ASC`,
      [runId]
    );
    return rows.map(row => ({
      ...this.mapTrialRow(row),
      scenario_title: row.scenario_title || '未知场景',
      simulator_name: row.simulator_name || '未知 Simulator',
      max_turns: row.max_turns || 10
    }));
  }

  /**
   * 获取 Trial 详情（包含场景、Simulator 名称）
   */
  async getTrialById(id: string): Promise<ManasimEvalTrialWithTask | null> {
    const row = await db.get<ManasimEvalTrialRow & { scenario_title?: string; simulator_name?: string; max_turns?: number }>(
      `SELECT 
        t.*,
        s.task_title as scenario_title,
        sim.name as simulator_name,
        task.max_turns as max_turns
       FROM manasim_eval_trials t
       LEFT JOIN manasim_eval_tasks task ON t.task_id = task.id
       LEFT JOIN manasim_scenarios s ON task.scenario_id = s.id
       LEFT JOIN manasim_simulators sim ON task.simulator_id = sim.id
       WHERE t.id = ?`,
      [id]
    );
    if (!row) return null;
    return {
      ...this.mapTrialRow(row),
      scenario_title: row.scenario_title || '未知场景',
      simulator_name: row.simulator_name || '未知 Simulator',
      max_turns: row.max_turns || 10
    };
  }

  /**
   * 获取 Trial 详情（包含对话历史）
   * 🔥 扩展 2: 从审计日志获取所有 LLM 调用记录
   */
  async getTrialWithConversation(id: string): Promise<any | null> {
    const trial = await this.getTrialById(id);
    if (!trial) return null;

    // 获取对话历史
    let messages: any[] = [];
    if (trial.conversation_id) {
      const { messages: convMessages } = await manasimConversationService.getConversation(trial.conversation_id);
      messages = convMessages || [];
    }

    // 获取评分（对话级）
    const grades = await this.getGradesByTrialId(id);

    // 🔥 从 manasim_eval_trial_llm_calls 获取 LLM 调用记录（与 node_grades.llm_call_id 关联）
    const llmCalls = await this.getLLMCallsByTrialId(id);

    // Phase 3: 获取节点级评分
    const nodeGrades = await this.getNodeGradesByTrialId(id);

    return {
      ...trial,
      messages,
      grades,
      llm_calls: llmCalls,
      node_grades: nodeGrades
    };
  }

  /**
   * 获取 Trial 的 LLM 调用记录（从 manasim_eval_trial_llm_calls 表）
   */
  async getLLMCallsByTrialId(trialId: string): Promise<any[]> {
    const rows = await db.all(
      `SELECT * FROM manasim_eval_trial_llm_calls WHERE trial_id = ? ORDER BY turn_number ASC, created_at ASC`,
      [trialId]
    );
    
    // 映射 node_type 到更友好的显示名称
    return rows.map((row: any) => ({
      ...row,
      total_tokens: (row.prompt_tokens || 0) + (row.completion_tokens || 0),
      node_type_display: this.mapNodeTypeToDisplay(row.node_type)
    }));
  }

  /**
   * 映射 node_type 到友好的显示名称
   */
  private mapNodeTypeToDisplay(nodeType: string): string {
    const mapping: Record<string, string> = {
      'sim_novice': '🤖 Simulator',
      'sim_professional': '🤖 Simulator',
      'sim_challenging': '🤖 Simulator',
      'simulator': '🤖 Simulator',
      'eval_simulator': '🤖 Simulator',
      'prompt-numeric-tmi-behavior': '🧠 TMI 状态更新',
      'prompt-numeric-tmi-behavior-en': '🧠 TMI 状态更新',
      'manasim-prompt-info-extractor': '📝 信息提取',
      'manasim-prompt-info-extractor-en': '📝 信息提取',
      'prompt-numeric-manager': '💬 下属回复（数值式）',
      'prompt-numeric-manager-en': '💬 下属回复（数值式）',
      'prompt-intent-classifier-zh': '🎯 意图分类',
      'prompt-intent-classifier-en': '🎯 意图分类',
    };
    
    // 先尝试精确匹配
    if (mapping[nodeType]) {
      return mapping[nodeType];
    }
    
    // 🔥 检测 UUID 格式的 Simulator ID（格式：xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx）
    // 这是因为审计日志中 Simulator 使用其 ID 作为 prompt_id
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(nodeType)) {
      return '🤖 Simulator';
    }
    
    return nodeType;
  }

  /**
   * 🔥 扩展 2: 从审计日志获取 LLM 调用记录
   * 按时间排序，包含所有节点类型
   */
  async getLLMCallsFromAuditLogs(conversationId: string): Promise<any[]> {
    const rows = await db.all(
      `SELECT 
        id,
        call_type as node_type,
        system_prompt,
        user_input as user_message,
        ai_raw_output as llm_output,
        model_used,
        prompt_tokens,
        completion_tokens,
        total_tokens,
        response_time_ms as duration_ms,
        prompt_id,
        prompt_name,
        created_at
       FROM ai_audit_logs 
       WHERE conversation_id = ?
       ORDER BY created_at ASC`,
      [conversationId]
    );
    
    // 映射 call_type 到更友好的节点名称
    return rows.map((row: any) => ({
      ...row,
      node_type_display: this.mapCallTypeToDisplay(row.node_type)
    }));
  }

  /**
   * 映射 call_type 到友好的显示名称
   */
  private mapCallTypeToDisplay(callType: string): string {
    const mapping: Record<string, string> = {
      'manasim_manager_stream': '💬 下属回复',
      'manasim_manager_numeric_stream': '💬 下属回复（数值式）',
      'manasim_facilitator': '🧠 TMI 分析',
      'manasim_facilitator_tmi_behavior': '🧠 TMI 行为驱动',
      'manasim_info_extractor': '📝 信息提取',
      'manasim_intent_classifier': '🎯 意图分类',
      'eval_simulator': '🤖 Simulator',
      'eval_grader': '📊 Grader',
    };
    return mapping[callType] || callType;
  }

  /**
   * Phase 3: 获取 Trial 的节点级评分
   */
  async getNodeGradesByTrialId(trialId: string): Promise<any[]> {
    const rows = await db.all(
      `SELECT * FROM manasim_eval_trial_node_grades WHERE trial_id = ? ORDER BY turn_number ASC, created_at ASC`,
      [trialId]
    );
    return rows;
  }

  /**
   * 获取 Trial 的所有评分（包含 grader_type）
   */
  async getGradesByTrialId(trialId: string): Promise<ManasimEvalTrialGrade[]> {
    const rows = await db.all<ManasimEvalTrialGradeRow>(
      `SELECT tg.*, COALESCE(g.grader_type, 'conversation') as grader_type
       FROM manasim_eval_trial_grades tg
       LEFT JOIN manasim_eval_graders g ON tg.grader_id = g.id
       WHERE tg.trial_id = ? 
       ORDER BY tg.created_at ASC`,
      [trialId]
    );
    return rows.map(this.mapGradeRow);
  }

  // ============================================================================
  // 辅助方法
  // ============================================================================

  private mapRunRow(row: ManasimEvalRunRow): ManasimEvalRun {
    return {
      id: row.id,
      eval_id: row.eval_id,
      eval_name_snapshot: row.eval_name_snapshot,
      status: row.status as EvalStatus,
      total_tasks: row.total_tasks,
      completed_tasks: row.completed_tasks,
      total_trials: row.total_trials,
      completed_trials: row.completed_trials,
      error_message: row.error_message,
      started_at: row.started_at ? new Date(row.started_at) : null,
      completed_at: row.completed_at ? new Date(row.completed_at) : null,
      created_at: new Date(row.created_at)
    };
  }

  private mapTrialRow(row: ManasimEvalTrialRow): ManasimEvalTrial {
    return {
      id: row.id,
      run_id: row.run_id,
      task_id: row.task_id,
      trial_number: row.trial_number,
      conversation_id: row.conversation_id,
      status: row.status as EvalStatus,
      error_message: row.error_message,
      started_at: row.started_at ? new Date(row.started_at) : null,
      completed_at: row.completed_at ? new Date(row.completed_at) : null,
      created_at: new Date(row.created_at),
      current_turn: row.current_turn || 0,
      grading_status: row.grading_status as any,
      // 🆕 评估结果字段（确保 undefined 转为 null）
      evaluation_analysis_result: row.evaluation_analysis_result ?? null,
      evaluation_outcome_result: row.evaluation_outcome_result ?? null,
      evaluation_status: (row.evaluation_status as any) ?? null,
      evaluation_error: row.evaluation_error ?? null
    };
  }

  private mapGradeRow(row: ManasimEvalTrialGradeRow): ManasimEvalTrialGrade {
    return {
      id: row.id,
      trial_id: row.trial_id,
      grader_id: row.grader_id,
      grader_name_snapshot: row.grader_name_snapshot,
      grader_type: (row.grader_type || 'conversation') as GraderType,  // 🔥 区分对话级/评估级
      score: row.score,
      reason: row.reason,
      status: row.status as EvalStatus,
      error_message: row.error_message,
      model_used: row.model_used,
      prompt_tokens: row.prompt_tokens,
      completion_tokens: row.completion_tokens,
      duration_ms: row.duration_ms,
      created_at: new Date(row.created_at),
      // 🔥 Grader LLM 调用记录
      grader_llm_system_prompt: row.grader_llm_system_prompt || null,
      grader_llm_user_message: row.grader_llm_user_message || null,
      grader_llm_output: row.grader_llm_output || null
    };
  }
}

export const manasimEvalRunnerService = new ManasimEvalRunnerService();

