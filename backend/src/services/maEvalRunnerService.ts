/**
 * MA Eval Runner 服务
 *
 * 执行 MA Eval：创建 Run → 并发执行 Trial → 对话循环 → Grader 评分
 * 每个 Trial = 创建对话 → Simulator vs Customer 轮次循环 → 录 LLM Calls → 评分
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { maSimulatorConversationService } from './maSimulatorConversationService';
import { maEvalDefinitionService } from './maEvalDefinitionService';
import { maEvalGraderService } from './maEvalGraderService';
import { openaiService } from './openaiService';
import { sceneService } from './sceneService';
import { psychologicalStateInitializer } from './psychologicalStateInitializer';
import type { MAEvalRun, MAEvalGraderOutput, MALLMNodeType } from '../types/maEval';

// ============================================================================
// Semaphore（与 ManaSim Runner 相同的并发控制模式）
// ============================================================================

class Semaphore {
  private permits: number;
  private waiting: Array<() => void> = [];

  constructor(permits: number) { this.permits = permits; }

  async acquire(): Promise<void> {
    if (this.permits > 0) { this.permits--; return; }
    return new Promise<void>(resolve => { this.waiting.push(resolve); });
  }

  release(): void {
    const next = this.waiting.shift();
    if (next) next(); else this.permits++;
  }
}

// ============================================================================
// call_type → MA node_type 映射
// ============================================================================

const CALL_TYPE_TO_NODE_TYPE: Record<string, MALLMNodeType> = {
  'ma_simulator': 'ma_simulator',
  'ma_facilitator_trust': 'ma_facilitator_trust',
  'ma_facilitator_stage': 'ma_facilitator_stage',
  'ma_facilitator_state': 'ma_facilitator_state',
  'ma_facilitator_info_extractor': 'ma_facilitator_info_extractor',
  'ma_facilitator_infoExtractor': 'ma_facilitator_info_extractor',
  'ma_facilitator_divergence': 'ma_facilitator_divergence',
  'ma_customer': 'ma_customer',
  'ma_intent_detector': 'ma_intent_detector',
};

// ============================================================================
// Runner
// ============================================================================

class MAEvalRunnerService {
  private activeRuns = new Map<string, boolean>();

  /**
   * 启动 Eval 执行（异步），同步返回 runId
   */
  async runEval(evalId: string): Promise<string> {
    const evalDef = await maEvalDefinitionService.getDefinitionById(evalId);
    if (!evalDef) throw new Error('Eval 不存在');
    if (evalDef.tasks.length === 0) throw new Error('Eval 没有配置 Task');

    const runId = uuidv4();
    const now = new Date().toISOString();

    let totalTrials = 0;
    for (const t of evalDef.tasks) totalTrials += t.trial_count;

    await db.run(
      `INSERT INTO ma_eval_runs
       (id, eval_id, eval_name_snapshot, status, total_trials, completed_trials, started_at, created_at)
       VALUES (?, ?, ?, 'running', ?, 0, ?, ?)`,
      [runId, evalId, evalDef.name, totalTrials, now, now]
    );

    const trials: { id: string; taskId: string; trialNumber: number }[] = [];
    for (const task of evalDef.tasks) {
      for (let n = 1; n <= task.trial_count; n++) {
        const trialId = uuidv4();
        await db.run(
          `INSERT INTO ma_eval_trials (id, run_id, task_id, trial_number, status, grading_status, created_at)
           VALUES (?, ?, ?, ?, 'pending', 'pending', ?)`,
          [trialId, runId, task.id, n, now]
        );

        const effectiveGraderIds = await maEvalDefinitionService.getEffectiveGraderIds(task.id, evalId);
        const graders = await maEvalGraderService.getGradersByIds(effectiveGraderIds);
        const convGraders = graders.filter(g => g.grader_type === 'conversation');

        for (const g of convGraders) {
          await db.run(
            `INSERT INTO ma_eval_trial_grades (id, trial_id, grader_id, grader_name_snapshot, status, created_at)
             VALUES (?, ?, ?, ?, 'pending', ?)`,
            [uuidv4(), trialId, g.id, g.name, now]
          );
        }

        trials.push({ id: trialId, taskId: task.id, trialNumber: n });
      }
    }

    this.activeRuns.set(runId, true);
    this.executeTrials(runId, evalId, evalDef.tasks, trials)
      .catch(err => {
        console.error(`[MA Eval Runner] Run ${runId} failed:`, err);
        db.run(
          `UPDATE ma_eval_runs SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ?`,
          [err.message, new Date().toISOString(), runId]
        ).catch(() => {});
      });

    return runId;
  }

  /**
   * 停止执行。若 run 在本进程中活跃则标记停止；否则直接将数据库状态置为 stopped（处理服务器重启后的僵尸 run）。
   *
   * Bug #8 修复：以前停止后 pending trial 永远不变状态，导致 completed_trials 卡死无法到 total_trials。
   * 现在统一把所有未完成的 trial 标 failed + 'Run was stopped'。
   * 注意：trial.status 字段 CHECK 限制在 ('pending','running','completed','failed') 内，因此用 failed
   * 而不是 stopped/cancelled。
   */
  async stopRun(runId: string): Promise<void> {
    const now = new Date().toISOString();

    if (this.activeRuns.has(runId)) {
      this.activeRuns.set(runId, false);
    } else {
      await db.run(
        `UPDATE ma_eval_runs SET status = 'stopped', completed_at = ? WHERE id = ? AND status = 'running'`,
        [now, runId]
      );
    }

    // 不论是否在本进程活跃，都要清理未完成的 trial
    await db.run(
      `UPDATE ma_eval_trials
       SET status = 'failed', error_message = 'Run was stopped', completed_at = ?
       WHERE run_id = ? AND status IN ('pending', 'running')`,
      [now, runId]
    );
  }

  /**
   * 检查 run 是否在本进程中活跃执行
   */
  isRunActive(runId: string): boolean {
    return this.activeRuns.has(runId);
  }

  /**
   * 获取进度
   */
  async getRunProgress(runId: string): Promise<MAEvalRun | null> {
    const row = await db.get<any>(
      'SELECT * FROM ma_eval_runs WHERE id = ?', [runId]
    );
    return row || null;
  }

  // ===========================================================================
  // 内部执行逻辑
  // ===========================================================================

  private async executeTrials(
    runId: string,
    evalId: string,
    tasks: any[],
    trials: { id: string; taskId: string; trialNumber: number }[]
  ): Promise<void> {
    const semaphore = new Semaphore(10);
    const taskMap = new Map(tasks.map(t => [t.id, t]));

    try {
      await Promise.all(
        trials.map(async trial => {
          if (!this.activeRuns.get(runId)) return;

          await semaphore.acquire();
          try {
            // Bug #8 修复（队列绕过）：在等待信号量期间 stopRun 可能已发生，
            // 必须二次检查；停了就不要进入 executeTrial（trial 已被 stopRun 标 failed）
            if (!this.activeRuns.get(runId)) return;

            const task = taskMap.get(trial.taskId);
            if (!task) throw new Error(`Task ${trial.taskId} not found`);
            await this.executeTrial(runId, trial.id, task, evalId);
          } catch (err: any) {
            console.error(`[MA Eval] Trial ${trial.id} error:`, err.message);
            await db.run(
              `UPDATE ma_eval_trials SET status = 'failed', error_message = ? WHERE id = ?`,
              [err.message, trial.id]
            );
          } finally {
            semaphore.release();
            await this.updateRunProgress(runId);
          }
        })
      );

      const isStopped = !this.activeRuns.get(runId);
      await db.run(
        `UPDATE ma_eval_runs SET status = ?, completed_at = ? WHERE id = ?`,
        [isStopped ? 'stopped' : 'completed', new Date().toISOString(), runId]
      );
    } finally {
      this.activeRuns.delete(runId);
    }
  }

  private async executeTrial(runId: string, trialId: string, task: any, evalId: string): Promise<void> {
    const now = new Date().toISOString();
    await db.run(
      `UPDATE ma_eval_trials SET status = 'running', started_at = ? WHERE id = ?`,
      [now, trialId]
    );

    const scene = await sceneService.getSceneById(task.scene_id);
    const scriptInfo = scene.scriptInfo
      ? (typeof scene.scriptInfo === 'string' ? JSON.parse(scene.scriptInfo) : scene.scriptInfo)
      : { concernPoints: [], keyObjections: [] };
    const initialState = await psychologicalStateInitializer.initializeFromScript(scriptInfo, scene.objectionQA as any[]);
    const conversationId = uuidv4();
    const createTime = new Date().toISOString();
    await db.run(
      `INSERT INTO conversations (id, name, task_id, mode, psychological_state, is_eval, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [conversationId, `[Eval] Trial`, task.scene_id, 'multi_agent', JSON.stringify(initialState), 1, createTime, createTime]
    );

    await db.run(
      `UPDATE ma_eval_trials SET conversation_id = ? WHERE id = ?`,
      [conversationId, trialId]
    );

    const maxTurns = task.max_turns || 20;
    const CLOSING_SATURATION = 3;
    let turnCount = 0;
    let consecutiveClosingCount = 0;
    let finalEndingReason = task.ending_mode === 'turns' ? 'max_turns' : '';

    // Bug #6 修复：用 SQLite 内置 rowid 做 audit_log 游标，避免同秒内时间字符串比较丢行。
    // trial 创建的是新 conversation_id，从 0 开始即可（任何 audit_log rowid 都 > 0）。
    let auditCursor = 0;

    while (turnCount < maxTurns) {
      if (!this.activeRuns.get(runId)) { finalEndingReason = 'stopped'; break; }

      turnCount++;

      await db.run(
        `UPDATE ma_eval_trials SET current_turn = ? WHERE id = ?`,
        [turnCount, trialId]
      );

      let shouldEnd = false;
      let endingReason = '';
      let stageType = '';

      const generator = maSimulatorConversationService.runSimulatorTurn(
        conversationId, task.simulator_id, {
          model: task.model,
          facilitatorMode: task.facilitator_mode || 'multi',
          useStreaming: false,
        }
      );

      for await (const event of generator) {
        if (event.type === 'done' && event.data) {
          shouldEnd = !!event.data.shouldEnd;
          endingReason = event.data.endingReason || '';
          stageType = event.data.stageType || '';
        }
        if (event.type === 'error') {
          throw new Error(`SimulatorTurn error: ${event.message}`);
        }
      }

      auditCursor = await this.recordLLMCallsFromAudit(trialId, turnCount, conversationId, auditCursor);

      if (stageType === 'closing') {
        consecutiveClosingCount++;
      } else {
        consecutiveClosingCount = 0;
      }

      if (task.ending_mode === 'natural') {
        if (shouldEnd) {
          finalEndingReason = endingReason || 'natural';
          console.log(`[MA Eval] Trial ${trialId} ended naturally (stage=ending) at turn ${turnCount}: ${finalEndingReason}`);
          break;
        }
        if (consecutiveClosingCount >= CLOSING_SATURATION) {
          finalEndingReason = `closing_saturation(${CLOSING_SATURATION}轮)`;
          console.log(`[MA Eval] Trial ${trialId} ended by closing saturation at turn ${turnCount}`);
          break;
        }
      }
    }

    // Bug #8 修复（停止时跳过 grader）：被 stopRun 中断的 trial 不应跑评分，
    // 否则空对话会被打分污染数据，且会浪费 LLM 调用成本
    if (finalEndingReason === 'stopped') {
      await db.run(
        `UPDATE ma_eval_trials
         SET status = 'failed', grading_status = 'pending', ending_reason = 'stopped',
             error_message = 'Run was stopped', completed_at = ?
         WHERE id = ?`,
        [new Date().toISOString(), trialId]
      );
      return;
    }

    await db.run(
      `UPDATE ma_eval_trials SET grading_status = 'grading', ending_reason = ? WHERE id = ?`,
      [finalEndingReason, trialId]
    );

    try {
      await this.runGraders(trialId, task, evalId, conversationId, finalEndingReason);
      await this.runNodeGraders(trialId, task, evalId);
    } catch (err: any) {
      console.error(`[MA Eval] Grading error for trial ${trialId}:`, err.message);
    }

    await db.run(
      `UPDATE ma_eval_trials SET status = 'completed', grading_status = 'done', completed_at = ? WHERE id = ?`,
      [new Date().toISOString(), trialId]
    );
  }

  // ===========================================================================
  // LLM Call 录制（从 ai_audit_logs 提取）
  // ===========================================================================

  /**
   * Bug #6 修复：用 SQLite 内置 rowid（单调递增 64 位整数）做游标，
   * 不再用 created_at 时间字符串比较。
   *
   * 旧实现的问题：turnStartTime 用 `toISOString()` 带毫秒，但 ai_audit_logs.created_at
   * 用 SQLite 默认 CURRENT_TIMESTAMP（精度只到秒）。字符串比较 `created_at >= ?` 在
   * 同秒内会漏掉某些 audit_log 行 → 节点级 grader 评不到那些被漏的 LLM 调用。
   *
   * @returns 本轮见到的最大 rowid（作为下一轮的 sinceRowid）；无新行时返回原 cursor
   */
  private async recordLLMCallsFromAudit(
    trialId: string, turnNumber: number,
    conversationId: string, sinceRowid: number
  ): Promise<number> {
    const logs = await db.all<any>(
      `SELECT rowid, id, call_type, system_prompt, user_input, ai_raw_output,
              model_used, prompt_tokens, completion_tokens, response_time_ms
       FROM ai_audit_logs
       WHERE conversation_id = ? AND rowid > ?
       ORDER BY rowid ASC`,
      [conversationId, sinceRowid]
    );

    let maxRowid = sinceRowid;

    for (const log of logs) {
      if (typeof log.rowid === 'number' && log.rowid > maxRowid) {
        maxRowid = log.rowid;
      }
      const nodeType = CALL_TYPE_TO_NODE_TYPE[log.call_type];
      if (!nodeType) continue;

      await db.run(
        `INSERT INTO ma_eval_trial_llm_calls
         (id, trial_id, turn_number, node_type, system_prompt, user_message, llm_output,
          model_used, prompt_tokens, completion_tokens, duration_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uuidv4(), trialId, turnNumber, nodeType,
         log.system_prompt || '', log.user_input || '', log.ai_raw_output || '',
         log.model_used, log.prompt_tokens, log.completion_tokens,
         log.response_time_ms, new Date().toISOString()]
      );
    }

    return maxRowid;
  }

  // ===========================================================================
  // 对话级 Grader 评分
  // ===========================================================================

  private async runGraders(
    trialId: string, task: any, _evalId: string, conversationId: string, endingReason = ''
  ): Promise<void> {
    const grades = await db.all<any>(
      'SELECT * FROM ma_eval_trial_grades WHERE trial_id = ? AND status = ?',
      [trialId, 'pending']
    );
    if (grades.length === 0) return;

    const variables = await this.prepareConversationVariables(task, conversationId);
    variables['ending_reason'] = endingReason;

    await Promise.all(grades.map(async grade => {
      try {
        const grader = await maEvalGraderService.getGraderById(grade.grader_id);
        if (!grader) {
          await db.run(
            `UPDATE ma_eval_trial_grades SET status = 'failed', error_message = 'Grader 不存在' WHERE id = ?`,
            [grade.id]
          );
          return;
        }

        await db.run(
          `UPDATE ma_eval_trial_grades SET status = 'running' WHERE id = ?`, [grade.id]
        );

        const rendered = this.renderTemplate(grader.prompt_template, variables);
        const model = task.model || 'qwen-plus';
        const startMs = Date.now();

        const client = openaiService.getClient(model);
        const completion = await client.chat.completions.create({
          model,
          messages: [
            { role: 'system' as const, content: rendered },
            { role: 'user' as const, content: '请评估并输出评分结果。' },
          ],
          temperature: 0.3,
        });

        const durationMs = Date.now() - startMs;
        const rawOutput = completion.choices[0]?.message?.content || '';
        const parsed = this.parseGraderOutput(rawOutput);

        if (parsed === null) {
          // Bug #5 修复：解析失败标 failed，并保留原始输出供排查
          await db.run(
            `UPDATE ma_eval_trial_grades SET
             status = 'failed', error_message = '无法解析 Grader 输出',
             model_used = ?, prompt_tokens = ?, completion_tokens = ?, duration_ms = ?,
             grader_llm_system_prompt = ?, grader_llm_user_message = ?, grader_llm_output = ?
             WHERE id = ?`,
            [model,
             completion.usage?.prompt_tokens || 0, completion.usage?.completion_tokens || 0,
             durationMs, rendered, '请评估并输出评分结果。', rawOutput, grade.id]
          );
        } else {
          await db.run(
            `UPDATE ma_eval_trial_grades SET
             score = ?, reason = ?, status = 'completed',
             model_used = ?, prompt_tokens = ?, completion_tokens = ?, duration_ms = ?,
             grader_llm_system_prompt = ?, grader_llm_user_message = ?, grader_llm_output = ?
             WHERE id = ?`,
            [parsed.score, parsed.reason, model,
             completion.usage?.prompt_tokens || 0, completion.usage?.completion_tokens || 0,
             durationMs, rendered, '请评估并输出评分结果。', rawOutput, grade.id]
          );
        }
      } catch (err: any) {
        await db.run(
          `UPDATE ma_eval_trial_grades SET status = 'failed', error_message = ? WHERE id = ?`,
          [err.message, grade.id]
        );
      }
    }));
  }

  // ===========================================================================
  // 节点级 Grader 评分
  // ===========================================================================

  private async runNodeGraders(trialId: string, task: any, _evalId: string): Promise<void> {
    const nodeGraderConfigs = await db.all<{ grader_id: string; node_type: string }>(
      'SELECT grader_id, node_type FROM ma_eval_task_node_graders WHERE task_id = ?', [task.id]
    );
    if (nodeGraderConfigs.length === 0) return;

    const llmCalls = await db.all<any>(
      'SELECT * FROM ma_eval_trial_llm_calls WHERE trial_id = ? ORDER BY turn_number ASC',
      [trialId]
    );

    for (const call of llmCalls) {
      const matchingConfigs = nodeGraderConfigs.filter(c => c.node_type === call.node_type);

      for (const config of matchingConfigs) {
        const grader = await maEvalGraderService.getGraderById(config.grader_id);
        if (!grader) continue;

        try {
          const variables: Record<string, string> = {
            node_type: call.node_type,
            turn_number: String(call.turn_number),
            system_prompt: call.system_prompt || '',
            user_message: call.user_message || '',
            llm_output: call.llm_output || '',
            dialog_history: '',
          };

          const rendered = this.renderTemplate(grader.prompt_template, variables);
          const model = task.model || 'qwen-plus';
          const startMs = Date.now();

          const client = openaiService.getClient(model);
          const completion = await client.chat.completions.create({
            model,
            messages: [
              { role: 'system' as const, content: rendered },
              { role: 'user' as const, content: '请评估并输出评分结果。' },
            ],
            temperature: 0.3,
          });

          const durationMs = Date.now() - startMs;
          const rawOutput = completion.choices[0]?.message?.content || '';
          const parsed = this.parseGraderOutput(rawOutput);

          if (parsed === null) {
            // Bug #5 修复：节点级 grader 解析失败同样标 failed
            await db.run(
              `INSERT INTO ma_eval_trial_node_grades
               (id, trial_id, llm_call_id, grader_id, grader_name_snapshot, node_type, turn_number,
                status, error_message, model_used, prompt_tokens, completion_tokens, duration_ms,
                grader_prompt, grader_output, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'failed', '无法解析 Grader 输出', ?, ?, ?, ?, ?, ?, ?)`,
              [uuidv4(), trialId, call.id, config.grader_id, grader.name,
               call.node_type, call.turn_number,
               model,
               completion.usage?.prompt_tokens || 0,
               completion.usage?.completion_tokens || 0,
               durationMs, rendered, rawOutput, new Date().toISOString()]
            );
          } else {
            await db.run(
              `INSERT INTO ma_eval_trial_node_grades
               (id, trial_id, llm_call_id, grader_id, grader_name_snapshot, node_type, turn_number,
                score, reason, status, model_used, prompt_tokens, completion_tokens, duration_ms,
                grader_prompt, grader_output, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?)`,
              [uuidv4(), trialId, call.id, config.grader_id, grader.name,
               call.node_type, call.turn_number, parsed.score, parsed.reason,
               model,
               completion.usage?.prompt_tokens || 0,
               completion.usage?.completion_tokens || 0,
               durationMs, rendered, rawOutput, new Date().toISOString()]
            );
          }
        } catch (err: any) {
          await db.run(
            `INSERT INTO ma_eval_trial_node_grades
             (id, trial_id, llm_call_id, grader_id, grader_name_snapshot, node_type, turn_number,
              status, error_message, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'failed', ?, ?)`,
            [uuidv4(), trialId, call.id, config.grader_id, grader?.name || '',
             call.node_type, call.turn_number, err.message, new Date().toISOString()]
          );
        }
      }
    }
  }

  // ===========================================================================
  // 变量准备
  // ===========================================================================

  private async prepareConversationVariables(
    task: any, conversationId: string
  ): Promise<Record<string, string>> {
    const conv = await db.get<any>(
      'SELECT * FROM conversations WHERE id = ?', [conversationId]
    );
    const scene = await sceneService.getSceneById(task.scene_id);

    const messages = await db.all<any>(
      'SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
      [conversationId]
    );

    const dialogHistory = messages
      .map((m: any) => `${m.role === 'user' ? '销售' : '客户'}: ${m.content}`)
      .join('\n');

    let psych: any = {};
    try {
      psych = conv?.psychological_state
        ? JSON.parse(conv.psychological_state)
        : {};
    } catch { /* ignore */ }

    const extractedInfo = psych.extractedInfoHistory
      ? (Array.isArray(psych.extractedInfoHistory)
        ? psych.extractedInfoHistory
            .flatMap((entry: any) =>
              (entry.items || []).map((item: any) =>
                `[Turn ${entry.turn}] [${item.type}] ${item.content} (${item.by})`
              )
            )
            .join('\n')
        : String(psych.extractedInfoHistory))
      : '';

    const divergenceLog = psych.divergenceLog
      ? (Array.isArray(psych.divergenceLog) ? psych.divergenceLog.join('\n') : String(psych.divergenceLog))
      : '';

    const keyMsgs: any[] = Array.isArray(scene.keyMessages) ? scene.keyMessages : [];
    const keyMessagesText = keyMsgs.map((k: any, i: number) => {
      if (typeof k === 'string') return `${i + 1}. ${k}`;
      const content = k.content || k.message || k.key || '';
      const sp = Array.isArray(k.semanticPoints) && k.semanticPoints.length
        ? `\n   语义点：${k.semanticPoints.join('；')}`
        : '';
      return `${i + 1}. ${content}${sp}`;
    }).join('\n') || '（无）';

    const objQAs: any[] = Array.isArray(scene.objectionQA) ? scene.objectionQA : [];
    const objectionQAText = objQAs.map((o: any, i: number) => {
      const q = o.question || o.q || '';
      const a = o.answer || o.a || '';
      const asp = Array.isArray(o.answerSemanticPoints) && o.answerSemanticPoints.length
        ? `\n   答案语义点：${o.answerSemanticPoints.join('；')}`
        : '';
      return `${i + 1}. 异议：${q}\n   解决方案：${a}${asp}`;
    }).join('\n') || '（无）';

    return {
      scene_name: scene.name || '',
      role_name: scene.roleName || '',
      role_info: scene.roleInfo || '',
      visit_goal: scene.visitGoal || '',
      key_messages: keyMessagesText,
      objection_qa: objectionQAText,
      variant: scene.variant || '',
      dialog_history: dialogHistory,
      turn_count: String(messages.filter((m: any) => m.role === 'user').length),
      psychological_state: conv?.psychological_state || '{}',
      extracted_info: extractedInfo,
      divergence_log: divergenceLog,
      concern_status: this.extractStatus(psych, 'concernPoints'),
      objection_status: this.extractStatus(psych, 'keyObjections'),
      trust_level: psych?.customerState?.trustLevel?.toString() || '',
      final_stage: psych?.stage || psych?.currentStage || '',
      commitment_status: psych?.customerState?.commitmentState || '',
      simulator_name: task.simulator_name || '',
      simulator_description: '',
      ending_reason: '',
      facilitator_mode: task.facilitator_mode || 'multi',
    };
  }

  private extractStatus(psych: any, key: string): string {
    const state = psych?.customerState;
    if (!state) return '';
    const items = state[key];
    if (!Array.isArray(items)) return '';
    return items.map((item: any) =>
      `${item.topic || item.name || ''}: ${item.status || ''}`
    ).join('\n');
  }

  // ===========================================================================
  // 模板渲染 & 输出解析
  // ===========================================================================

  private renderTemplate(template: string, variables: Record<string, string>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] || '');
  }

  /**
   * Bug #5 修复：解析失败必须返回 null，由调用方标 status='failed'。
   * 旧实现回退到 { score: 3, reason: '无法解析' } 并写 status='completed'，
   * 会让真正的失败被伪装成「3 分通过」从而污染 pass_rate 与平均分。
   */
  private parseGraderOutput(raw: string): MAEvalGraderOutput | null {
    try {
      const jsonMatch = raw.match(/\{[\s\S]*?"score"[\s\S]*?"reason"[\s\S]*?\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const scoreNum = Number(parsed.score);
        // 必须是有效数字；NaN（来自字符串如 "high"）或 score 缺失 → 视为解析失败
        if (Number.isFinite(scoreNum)) {
          return {
            score: Math.max(1, Math.min(5, scoreNum)),
            reason: String(parsed.reason || ''),
          };
        }
      }
    } catch { /* fall through */ }
    return null;
  }

  // ===========================================================================
  // 进度更新
  // ===========================================================================

  private async updateRunProgress(runId: string): Promise<void> {
    const result = await db.get<{ completed: number }>(
      `SELECT COUNT(CASE WHEN status IN ('completed', 'failed') THEN 1 END) as completed
       FROM ma_eval_trials WHERE run_id = ?`,
      [runId]
    );

    if (result) {
      await db.run(
        'UPDATE ma_eval_runs SET completed_trials = ? WHERE id = ?',
        [result.completed, runId]
      );
    }
  }
}

export const maEvalRunnerService = new MAEvalRunnerService();
