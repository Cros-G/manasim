/**
 * MA Simulator 对话编排服务
 *
 * 负责 Simulator（AI 销售）与 Customer AI 的自动对话循环。
 * 流程：Simulator LLM 生成销售话术 → 保存为 user 消息 → Facilitator 分析 → Customer AI 回复
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { openaiService } from './openaiService';
import { maSimulatorService } from './maSimulatorService';
import { maConversationService } from './maConversationService';
import { maCustomerService } from './maCustomerService';
import { sceneService } from './sceneService';
import { auditService } from './auditService';
import type { ConversationRow, MessageRow } from '../types';

export type SimTurnEventType =
  | 'simulator_start'
  | 'simulator_chunk'
  | 'simulator_done'
  | 'facilitator_done'
  | 'customer_chunk'
  | 'done'
  | 'error';

export interface SimTurnEvent {
  type: SimTurnEventType;
  content?: string;
  message?: string;
  data?: any;
}

/**
 * 解析 Simulator 回复：分离策略和回复内容
 */
export function parseStrategyReply(rawReply: string): { strategy: string | null; content: string } {
  const lines = rawReply.trim().split('\n');
  const firstLine = lines[0]?.trim() || '';
  const strategyMatch = firstLine.match(/^策略[：:]\s*(.+)$/);

  if (strategyMatch && strategyMatch[1] && lines.length >= 2) {
    return {
      strategy: strategyMatch[1].trim(),
      content: lines.slice(1).join('\n').trim()
    };
  }
  return { strategy: null, content: rawReply.trim() };
}

const ENDING_DETECT_PROMPT_FALLBACK = `你是对话结束检测器。分析以下销售对话的最新几轮，判断对话是否应该自然结束。

判断标准：
1. "ending" — 客户明确给出承诺/同意下一步、明确拒绝不再讨论、或双方已礼貌告别
2. "normal" — 对话仍在正常推进中，双方仍有话题需要讨论

输出严格 JSON 格式：
{"classification":"normal或ending","reason":"简短原因"}`;

export type ConversationEndingResult = {
  shouldEnd: boolean;
  reason: string;
};

class MASimulatorConversationService {

  /**
   * 开启 Simulator 模式
   */
  async startSimulatorMode(conversationId: string, simulatorId: string): Promise<void> {
    const sim = await maSimulatorService.getSimulatorById(simulatorId);
    if (!sim) throw new Error(`Simulator ${simulatorId} 不存在`);

    await db.run(
      'UPDATE conversations SET is_simulator_mode = 1, simulator_id = ?, updated_at = ? WHERE id = ?',
      [simulatorId, new Date().toISOString(), conversationId]
    );
  }

  /**
   * 关闭 Simulator 模式
   */
  async stopSimulatorMode(conversationId: string): Promise<void> {
    await db.run(
      'UPDATE conversations SET is_simulator_mode = 0, updated_at = ? WHERE id = ?',
      [new Date().toISOString(), conversationId]
    );
  }

  /**
   * 执行一轮 Simulator 对话（AsyncGenerator，输出 SSE 事件）
   *
   * 1. Simulator LLM 生成销售话术
   * 2. 保存为 user 消息
   * 3. Facilitator 分析（同步）
   * 4. Customer AI 回复（流式）
   * 5. 保存 assistant 消息
   */
  async *runSimulatorTurn(
    conversationId: string,
    simulatorId: string,
    options: {
      model?: string;
      facilitatorMode?: 'single' | 'multi';
      useStreaming?: boolean;
    } = {}
  ): AsyncGenerator<SimTurnEvent> {
    const { model, facilitatorMode = 'multi', useStreaming = true } = options;

    try {
      // 1. 加载 Simulator、对话、场景
      const simulator = await maSimulatorService.getSimulatorById(simulatorId);
      if (!simulator) {
        yield { type: 'error', message: 'Simulator 不存在' };
        return;
      }

      const conversation = await db.get<ConversationRow>(
        'SELECT * FROM conversations WHERE id = ?', [conversationId]
      );
      if (!conversation) {
        yield { type: 'error', message: '对话不存在' };
        return;
      }

      const scene = await sceneService.getSceneById(conversation.task_id!);

      // 2. 构建对话历史
      const allMessages = await db.all<MessageRow>(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
        [conversationId]
      );
      const dialogHistory = allMessages
        .filter(m => m.role === 'user' || m.role === 'assistant')
        .map(m => `${m.role === 'user' ? '销售' : '客户'}: ${m.content}`)
        .join('\n');

      // 3. 渲染 Simulator prompt
      const simulatorBriefing = (scene as any).simulatorBriefing || scene.roleInfo || '';

      const renderedPrompt = this.renderSimulatorPrompt(simulator.system_prompt, {
        roleName: scene.roleName || '',
        simulatorBriefing,
        detailedBackground: simulatorBriefing,
        visitGoal: scene.visitGoal || '',
        keyMessages: this.formatKeyMessages(scene.keyMessages),
        objectionQA: this.formatObjectionQA(scene.objectionQA),
        dialogProcedure: this.formatStageDetailsForSimulator(scene.stage_details),
        dialog_history: dialogHistory || '（对话尚未开始）'
      });

      // 4. 调用 Simulator LLM
      if (useStreaming) yield { type: 'simulator_start' };

      const simModel = model || simulator.model || 'qwen-plus';
      const client = openaiService.getClient(simModel);
      const simStart = Date.now();

      const simResponse = await client.chat.completions.create({
        model: simModel,
        messages: [
          { role: 'system', content: renderedPrompt },
          { role: 'user', content: '请生成你的下一句回复。' }
        ],
        temperature: 0.7,
        stream: false
      });

      const rawSimReply = (simResponse as any).choices?.[0]?.message?.content || '';
      const parsed = parseStrategyReply(rawSimReply);
      const simDurationMs = Date.now() - simStart;

      if (useStreaming) {
        yield {
          type: 'simulator_done',
          content: parsed.content,
          data: { strategy: parsed.strategy, durationMs: simDurationMs }
        };
      }

      // 5. 保存 Simulator 的输出为 user 消息
      const userMsgId = uuidv4();
      const nowStr = new Date().toISOString();

      await db.run(
        `INSERT INTO messages (id, conversation_id, role, content, parsed_info, timestamp)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          userMsgId, conversationId, 'user', parsed.content,
          JSON.stringify({ source: 'simulator', strategy: parsed.strategy, simulatorId }),
          nowStr
        ]
      );

      // 记录 Simulator LLM 审计
      await auditService.logAIInteraction({
        conversationId,
        userMessageId: userMsgId,
        aiMessageId: '',
        systemPrompt: renderedPrompt,
        userInput: '请生成你的下一句回复。',
        aiRawOutput: rawSimReply,
        aiParsedOutput: JSON.stringify(parsed),
        modelUsed: simModel,
        isParsingSuccessful: true,
        promptTokens: (simResponse as any).usage?.prompt_tokens,
        completionTokens: (simResponse as any).usage?.completion_tokens,
        totalTokens: (simResponse as any).usage?.total_tokens,
        responseTimeMs: simDurationMs,
        callType: 'ma_simulator'
      });

      // 6-8. Facilitator + Customer AI
      let customerContent: string;
      let customerStrategy: string;
      let updatedMentalState: any;
      let facDurationMs: number;
      let custDurationMs: number;
      let aiMsgId: string;
      let aiNow: string;
      let stageInfo: any;
      let auditInfosForLog: any = null;
      let customerAuditForLog: any = null;

      if (useStreaming) {
        // === 流式路径：Facilitator(同步) → Customer AI(流式) ===
        const facStart = Date.now();
        const facilitatorResult = await maConversationService.processFacilitatorStage(
          conversationId, model, facilitatorMode
        );
        facDurationMs = Date.now() - facStart;

        yield {
          type: 'facilitator_done',
          data: {
            stageInfo: facilitatorResult.facilitatorOutput.stageInfo,
            mentalStateUpdate: facilitatorResult.facilitatorOutput.mentalStateUpdate,
            facilitatorMs: facDurationMs,
            facilitatorMode,
            multiFTiming: facilitatorResult.multiFTiming
          }
        };

        const custStart = Date.now();
        let customerFullContent = '';

        const stream = maConversationService.streamCustomerAI(
          facilitatorResult.customerContext.model,
          facilitatorResult.customerContext.customerMessages,
          facilitatorResult.customerContext.customerPrompt
        );

        for await (const chunk of stream) {
          if (chunk.type === 'chunk' && chunk.content) {
            yield { type: 'customer_chunk', content: chunk.content };
          } else if (chunk.type === 'done') {
            customerFullContent = chunk.fullContent || '';
            customerAuditForLog = {
              ...chunk.auditInfo,
              rawResponse: chunk.fullContent || '',
              model: facilitatorResult.customerContext.model,
            };
          }
        }

        custDurationMs = Date.now() - custStart;

        const customerOutput = maCustomerService.parseCustomerResponse(customerFullContent);
        customerContent = customerOutput.content;
        customerStrategy = customerOutput.strategy;
        updatedMentalState = facilitatorResult.updatedMentalState;
        stageInfo = facilitatorResult.facilitatorOutput.stageInfo;
        auditInfosForLog = facilitatorResult.multiFAuditInfos;

        aiMsgId = uuidv4();
        aiNow = new Date().toISOString();

        await db.run(
          `INSERT INTO messages (id, conversation_id, role, content, timestamp, parsed_info, psychological_state)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            aiMsgId, conversationId, 'assistant', customerContent, aiNow,
            JSON.stringify({ strategy: customerStrategy, emotion: customerOutput.emotion, stageInfo }),
            JSON.stringify(updatedMentalState)
          ]
        );
      } else {
        // === 非流式路径：processMAReply 一次性完成 ===
        const batchStart = Date.now();
        const maReply = await maConversationService.processMAReply(
          conversationId, parsed.content, simModel, facilitatorMode
        );
        const batchDurationMs = Date.now() - batchStart;

        customerContent = maReply.finalContent;
        customerStrategy = maReply.customerOutput.strategy;
        updatedMentalState = maReply.updatedMentalState;
        stageInfo = maReply.facilitatorOutput.stageInfo;
        facDurationMs = maReply.facilitatorAuditInfo?.responseTimeMs || batchDurationMs;
        custDurationMs = maReply.customerAuditInfo?.responseTimeMs || 0;
        auditInfosForLog = maReply.multiFAuditInfos;
        customerAuditForLog = {
          ...maReply.customerAuditInfo,
          rawResponse: maReply.customerRawResponse,
          model: simModel,
        };

        aiMsgId = uuidv4();
        aiNow = new Date().toISOString();

        await db.run(
          `INSERT INTO messages (id, conversation_id, role, content, timestamp, parsed_info, psychological_state)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            aiMsgId, conversationId, 'assistant', customerContent, aiNow,
            JSON.stringify({ strategy: customerStrategy, stageInfo }),
            JSON.stringify(updatedMentalState)
          ]
        );
      }

      await db.run(
        'UPDATE conversations SET psychological_state = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(updatedMentalState), aiNow, conversationId]
      );

      // 9. 审计日志——非关键路径，失败不阻断 done 事件
      try {
        if (auditInfosForLog) {
          const infos = auditInfosForLog;
          for (const [key, info] of Object.entries(infos) as [string, any][]) {
            if (info) {
              await auditService.logAIInteraction({
                conversationId, userMessageId: userMsgId, aiMessageId: aiMsgId,
                systemPrompt: info.systemPrompt, userInput: parsed.content,
                aiRawOutput: info.rawResponse,
                aiParsedOutput: JSON.stringify(info.parsedOutput, null, 2),
                modelUsed: info.model, isParsingSuccessful: !!info.parsedOutput,
                promptTokens: info.promptTokens, completionTokens: info.completionTokens,
                totalTokens: info.totalTokens, responseTimeMs: info.durationMs,
                callType: `ma_facilitator_${key}`
              });
            }
          }
        }

        if (customerAuditForLog) {
          await auditService.logAIInteraction({
            conversationId, userMessageId: userMsgId, aiMessageId: aiMsgId,
            systemPrompt: customerAuditForLog.systemPrompt,
            userInput: parsed.content,
            aiRawOutput: customerAuditForLog.rawResponse,
            aiParsedOutput: JSON.stringify({ strategy: customerStrategy, content: customerContent }),
            modelUsed: customerAuditForLog.model,
            isParsingSuccessful: true,
            promptTokens: customerAuditForLog.promptTokens,
            completionTokens: customerAuditForLog.completionTokens,
            totalTokens: customerAuditForLog.totalTokens,
            responseTimeMs: custDurationMs,
            callType: 'ma_customer'
          });
        }
      } catch (auditErr: any) {
        console.error('[MASimulator] 审计日志记录失败（不影响对话）:', auditErr.message);
      }

      // 10. 结束判定：直接使用 Stage Facilitator 的判定结果
      const stageType = stageInfo?.current_stage_type || '';
      const shouldEnd = stageType === 'ending';
      const endingReason = shouldEnd ? (stageInfo?.why_current_stage || 'ending') : '';

      // 11. 完成
      yield {
        type: 'done',
        data: {
          simulatorMessage: {
            id: userMsgId, role: 'user', content: parsed.content,
            strategy: parsed.strategy, timestamp: nowStr
          },
          customerReply: {
            id: aiMsgId, role: 'assistant', content: customerContent,
            strategy: customerStrategy, timestamp: aiNow
          },
          updatedPsychologicalState: updatedMentalState,
          timing: {
            simulatorMs: simDurationMs,
            facilitatorMs: facDurationMs,
            customerMs: custDurationMs,
            totalMs: simDurationMs + facDurationMs + custDurationMs
          },
          shouldEnd,
          endingReason,
          stageType
        }
      };
    } catch (error: any) {
      yield { type: 'error', message: error.message || '未知错误' };
    }
  }

  /**
   * 检测对话是否应该自然结束（客户承诺/拒绝/告别）
   * endingSign: 场景定义的结束标志，注入提示词
   */
  async detectConversationEnding(
    conversationId: string,
    model?: string,
    endingSign?: string
  ): Promise<ConversationEndingResult> {
    try {
      const messages = await db.all<MessageRow>(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp DESC LIMIT 6',
        [conversationId]
      );

      if (messages.length < 2) return { shouldEnd: false, reason: '对话刚开始' };

      const recentDialog = messages.reverse()
        .filter(m => m.role === 'user' || m.role === 'assistant')
        .map(m => `${m.role === 'user' ? '销售' : '客户'}: ${m.content}`)
        .join('\n');

      // 从数据库读取结束检测提示词，fallback 到硬编码
      let promptTemplate = ENDING_DETECT_PROMPT_FALLBACK;
      try {
        const row = await db.get<{ template: string }>(
          "SELECT template FROM ma_prompts WHERE id = 'ma-ending-detector' AND is_active = 1"
        );
        if (row?.template) promptTemplate = row.template;
      } catch { /* fallback */ }

      const systemPrompt = promptTemplate.replace(
        /\{\{endingSign\}\}/g,
        endingSign || '客户明确给出承诺、明确拒绝或双方礼貌告别'
      );

      const actualModel = model || 'qwen-plus';
      const client = openaiService.getClient(actualModel);

      const completion = await client.chat.completions.create({
        model: actualModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: recentDialog }
        ],
        temperature: 0.1,
        response_format: { type: 'json_object' }
      });

      const raw = completion.choices?.[0]?.message?.content || '{}';
      const parsed = JSON.parse(raw);
      const classification = (parsed.classification || 'normal').toLowerCase();

      return {
        shouldEnd: classification === 'ending',
        reason: parsed.reason || ''
      };
    } catch (err: any) {
      console.warn('[MASimulator] 结束检测失败:', err.message);
      return { shouldEnd: false, reason: '检测异常，继续对话' };
    }
  }

  private renderSimulatorPrompt(template: string, vars: Record<string, string>): string {
    let result = template;
    for (const [key, value] of Object.entries(vars)) {
      result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
    }
    return result;
  }

  private formatKeyMessages(keyMessages: any): string {
    if (!keyMessages) return '（无）';
    const msgs = Array.isArray(keyMessages) ? keyMessages : [];
    return msgs.map((m: any, i: number) => {
      if (typeof m === 'string') return `${i + 1}. ${m}`;
      return `${i + 1}. ${m.title || m.message || m.content || JSON.stringify(m)}`;
    }).join('\n') || '（无）';
  }

  private formatObjectionQA(objectionQA: any): string {
    if (!objectionQA) return '（无）';
    const qas = Array.isArray(objectionQA) ? objectionQA : [];
    if (qas.length === 0) return '（无）';
    return qas.map((qa: any, i: number) => {
      const q = qa.question || qa.objection || '';
      const a = qa.answer || qa.solution || '';
      return `${i + 1}. 异议：${q}\n   解决方案：${a}`;
    }).join('\n') || '（无）';
  }

  private formatStageDetailsForSimulator(stageDetails: any): string {
    if (!stageDetails) return '（无流程信息）';
    let details: any[] = [];
    try {
      details = typeof stageDetails === 'string' ? JSON.parse(stageDetails) : stageDetails;
    } catch {
      return '（无流程信息）';
    }
    if (!Array.isArray(details) || details.length === 0) return '（无流程信息）';

    return details.map((d: any, i: number) => {
      const name = d.stage_name || d['环节名称'] || `阶段${i + 1}`;
      const summary = d.stage_summary || d['环节概括'] || '';
      return `阶段 ${i + 1}「${name}」— ${summary}`;
    }).join('\n');
  }
}

export const maSimulatorConversationService = new MASimulatorConversationService();
