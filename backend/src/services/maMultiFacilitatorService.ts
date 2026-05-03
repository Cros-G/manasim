/**
 * MA Multi-Facilitator 服务
 * 
 * 负责：
 * 1. 并行调用三个子 Facilitator（信任度、环节、状态更新）
 * 2. 合并三个子任务的结果
 * 3. 记录各子任务的耗时
 */

import { maPromptService } from './maPromptService';
import { openaiService } from './openaiService';
import { systemSettingsService } from './systemSettingsService';
import { psychologicalStateManager } from './psychologicalStateManager';
import {
  MultiFacilitatorContext,
  TrustEvaluatorOutput,
  StageEvaluatorOutput,
  StateUpdaterOutput,
  InfoExtractorOutput,
  DivergenceDetectorOutput,
  MultiFacilitatorOutput,
  MAStageType,
  FacilitatorMentalStateUpdate,
  SubFacilitatorAuditInfo
} from '../types/ma';

class MAMultiFacilitatorService {
  /**
   * 信任度/愤怒度判定
   * - Classic 版：判定信任度（trust）
   * - H 版：判定愤怒度（anger）
   */
  async evaluateTrust(context: MultiFacilitatorContext): Promise<TrustEvaluatorOutput> {
    const startTime = Date.now();
    let systemPrompt = '';
    let rawResponse = '';
    
    try {
      // 获取提示词模板（会根据当前 variant 返回对应版本）
      const promptConfig = await maPromptService.getPromptByType('facilitator_trust');
      
      // 获取当前 variant
      const variant = await systemSettingsService.getActiveMAVariant();
      
      // 准备变量 - H 版使用 anger，Classic 版使用 trust
      let previousTrust: any;
      if (variant === 'h') {
        previousTrust = context.currentPsychState?.customerState?.anger || { score: 4, progressSummary: '' };
      } else {
        previousTrust = context.currentPsychState?.customerState?.trust || { score: 3, progressSummary: '' };
      }
      
      const renderVars: Record<string, string> = {
        role_name: context.scene.role_name || context.scene.role_info || context.scene.name,
        detailed_background: context.scene.detailed_background || '',
        previous_trust: JSON.stringify(previousTrust, null, 2),
        dialogHistory: context.fullDialogHistoryText || '',
        fullDialogHistoryText: context.fullDialogHistoryText || '',
        recent_five_turns_text: context.recentFiveTurnsText || '',
        '5turns_dialog_history': context.recentFiveTurnsText || '',
        ...this.extractStatusVars(context.currentPsychState)
      };

      systemPrompt = maPromptService.renderPrompt(promptConfig.template, renderVars);

      // 构建消息
      let messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      if (variant !== 'h' && context.fullDialogHistoryText) {
        messages = [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: promptConfig.userMessage || '请输出信任度评估。' }
        ];
      } else {
        messages = this.buildMessages(context.dialogHistory, systemPrompt);
      }
      
      const aiResult = await this.callAI(context.model, messages);
      rawResponse = aiResult.content;
      
      const parsed = this.parseJsonResponse(rawResponse);
      
      const durationMs = Date.now() - startTime;
      
      const auditInfo: SubFacilitatorAuditInfo = {
        subType: 'facilitator_trust',
        systemPrompt,
        rawResponse,
        parsedOutput: parsed,
        durationMs,
        model: context.model,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        apiRequestFull: aiResult.apiRequestFull,
        apiResponseFull: aiResult.apiResponseFull
      };
      
      // H 版返回 anger，Classic 版返回 trust
      if (variant === 'h' && parsed?.anger) {
        // H 版：将 anger 映射到 trust 字段（保持接口兼容）
        return {
          trust: {
            score: parsed.anger.score ?? 4,
            progressSummary: parsed.anger.progressSummary ?? ''
          },
          durationMs,
          auditInfo
        };
      }
      
      if (parsed?.trust) {
        return {
          trust: {
            score: parsed.trust.score ?? 3,
            progressSummary: parsed.trust.progressSummary ?? ''
          },
          durationMs,
          auditInfo
        };
      }
      
      // 解析失败，返回默认值
      console.warn('[Multi-F Trust] 解析失败，使用默认值');
      const defaultScore = variant === 'h' ? 4 : 3;
      return {
        trust: { score: defaultScore, progressSummary: '(解析失败)' },
        durationMs,
        auditInfo
      };
    } catch (error) {
      console.error('[Multi-F Trust] 执行失败:', error);
      const durationMs = Date.now() - startTime;
      return {
        trust: { score: 3, progressSummary: '(执行失败)' },
        durationMs,
        auditInfo: {
          subType: 'facilitator_trust',
          systemPrompt,
          rawResponse,
          parsedOutput: null,
          durationMs,
          model: context.model,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          apiRequestFull: null,
          apiResponseFull: null
        }
      };
    }
  }

  /**
   * 环节信息判定
   */
  async evaluateStage(context: MultiFacilitatorContext): Promise<StageEvaluatorOutput> {
    const startTime = Date.now();
    let systemPrompt = '';
    let rawResponse = '';
    
    try {
      // 获取提示词模板
      const promptConfig = await maPromptService.getPromptByType('facilitator_stage');
      
      // 获取当前 variant
      const variant = await systemSettingsService.getActiveMAVariant();
      
      const renderVars: Record<string, string> = {
        role_name: context.scene.role_name || context.scene.role_info || context.scene.name,
        detailed_background: context.scene.detailed_background || '',
        dialog_procedure: context.scene.dialog_procedure || '',
        ending_sign: context.scene.ending_sign || '',
        dialogHistory: context.fullDialogHistoryText || '',
        fullDialogHistoryText: context.fullDialogHistoryText || '',
        recent_five_turns_text: context.recentFiveTurnsText || '',
        '5turns_dialog_history': context.recentFiveTurnsText || '',
        ...this.extractStatusVars(context.currentPsychState)
      };
      
      systemPrompt = maPromptService.renderPrompt(promptConfig.template, renderVars);
      
      // 构建消息
      let messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      if (variant !== 'h' && context.fullDialogHistoryText) {
        // Classic 新方式：system prompt（含对话历史）+ 固定触发消息
        messages = [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: promptConfig.userMessage || '请输出环节判定。' }
        ];
      } else {
        messages = this.buildMessages(context.dialogHistory, systemPrompt);
      }
      
      const aiResult = await this.callAI(context.model, messages);
      rawResponse = aiResult.content;
      
      const parsed = this.parseJsonResponse(rawResponse);
      
      const durationMs = Date.now() - startTime;
      
      const auditInfo: SubFacilitatorAuditInfo = {
        subType: 'facilitator_stage',
        systemPrompt,
        rawResponse,
        parsedOutput: parsed,
        durationMs,
        model: context.model,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        apiRequestFull: aiResult.apiRequestFull,
        apiResponseFull: aiResult.apiResponseFull
      };
      
      // 只要有 current_stage_type 就认为解析成功（current_stage_id 可以为空）
      if (parsed?.current_stage_type) {
        // 规范化阶段类型（AI 可能输出英文全称，需转为 ID 格式）
        const normalizedStageType = this.normalizeStageType(parsed.current_stage_type);
        
        return {
          current_stage_id: parsed.current_stage_id || `${normalizedStageType}_1`,
          current_stage_type: normalizedStageType as MAStageType,
          why_current_stage: parsed.why_current_stage || '',
          durationMs,
          auditInfo
        };
      }
      
      // 解析失败，返回默认值（根据 variant 决定）
      console.warn('[Multi-F Stage] 解析失败（无 current_stage_type），使用默认值');
      const defaultStage = await this.getDefaultStageType();
      return {
        current_stage_id: `${defaultStage}_1`,
        current_stage_type: defaultStage,
        why_current_stage: '(解析失败)',
        durationMs,
        auditInfo
      };
    } catch (error) {
      console.error('[Multi-F Stage] 执行失败:', error);
      const durationMs = Date.now() - startTime;
      const defaultStage = await this.getDefaultStageType();
      return {
        current_stage_id: `${defaultStage}_1`,
        current_stage_type: defaultStage,
        why_current_stage: '(执行失败)',
        durationMs,
        auditInfo: {
          subType: 'facilitator_stage',
          systemPrompt,
          rawResponse,
          parsedOutput: null,
          durationMs,
          model: context.model,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          apiRequestFull: null,
          apiResponseFull: null
        }
      };
    }
  }

  /**
   * 根据当前 variant 获取默认阶段类型
   */
  private async getDefaultStageType(): Promise<MAStageType> {
    try {
      const variant = await systemSettingsService.getActiveMAVariant();
      return variant === 'h' ? 'emotional_containment' : 'opening';
    } catch {
      return 'opening';
    }
  }

  /**
   * 认知状态更新
   * - Classic 版：对话历史作为模板变量注入 system prompt，发固定 user 消息触发
   * - H 版：保持原方式（对话历史作为 user/assistant 消息对）
   */
  async updateState(context: MultiFacilitatorContext): Promise<StateUpdaterOutput> {
    const startTime = Date.now();
    let systemPrompt = '';
    let rawResponse = '';
    
    try {
      // 获取当前 variant，决定走哪套逻辑
      const variant = await systemSettingsService.getActiveMAVariant();
      
      // 获取提示词模板
      const promptConfig = await maPromptService.getPromptByType('facilitator_state');
      
      const renderVars: Record<string, string> = {
        role_name: context.scene.role_name || context.scene.role_info || context.scene.name,
        detailed_background: context.scene.detailed_background || '',
        previous_mental_state: this.serializePsychStateForPrompt(context.currentPsychState),
        previous_mental_state_concise: psychologicalStateManager.serializeMarkdownConcise(context.currentPsychState),
        dialogHistory: context.fullDialogHistoryText || '',
        fullDialogHistoryText: context.fullDialogHistoryText || '',
        recent_five_turns_text: context.recentFiveTurnsText || '',
        recent_one_turn_text: context.recentFiveTurnsText || '',
        '5turns_dialog_history': context.recentFiveTurnsText || '',
        ...this.extractStatusVars(context.currentPsychState)
      };

      systemPrompt = maPromptService.renderPrompt(promptConfig.template, renderVars);

      // 构建消息
      let messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      if (variant !== 'h' && context.fullDialogHistoryText) {
        // Classic 新方式：system prompt（含对话历史）+ 固定触发消息
        messages = [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: promptConfig.userMessage || '请输出认知状态的更新。' }
        ];
      } else {
        messages = this.buildMessages(context.dialogHistory, systemPrompt);
      }
      
      const aiResult = await this.callAI(context.model, messages);
      rawResponse = aiResult.content;
      
      const parsed = this.parseJsonResponse(rawResponse);
      
      const durationMs = Date.now() - startTime;
      
      const auditInfo: SubFacilitatorAuditInfo = {
        subType: 'facilitator_state',
        systemPrompt,
        rawResponse,
        parsedOutput: parsed,
        durationMs,
        model: context.model,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        apiRequestFull: aiResult.apiRequestFull,
        apiResponseFull: aiResult.apiResponseFull
      };
      
      return {
        // Classic 版字段
        concernPoints: parsed?.concernPoints,
        keyObjections: parsed?.keyObjections,
        commitment: parsed?.commitment,
        // H 版字段
        anger: parsed?.anger,
        demands: parsed?.demands,
        escalations: parsed?.escalations,
        durationMs,
        auditInfo
      };
    } catch (error) {
      console.error('[Multi-F State] 执行失败:', error);
      const durationMs = Date.now() - startTime;
      return {
        durationMs,
        auditInfo: {
          subType: 'facilitator_state',
          systemPrompt,
          rawResponse,
          parsedOutput: null,
          durationMs,
          model: context.model,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          apiRequestFull: null,
          apiResponseFull: null
        }
      };
    }
  }

  /**
   * 信息提取器：从当轮对话中提取关注点、异议、关键信息等
   */
  async extractInfo(context: MultiFacilitatorContext): Promise<InfoExtractorOutput> {
    const startTime = Date.now();
    let systemPrompt = '';
    let rawResponse = '';

    const emptyAudit = (durationMs: number): SubFacilitatorAuditInfo => ({
      subType: 'facilitator_info_extractor',
      systemPrompt,
      rawResponse,
      parsedOutput: null,
      durationMs,
      model: context.model,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      apiRequestFull: null,
      apiResponseFull: null
    });

    try {
      const promptConfig = await maPromptService.getPromptByType('facilitator_info_extractor');
      const variant = await systemSettingsService.getActiveMAVariant();

      const hasExtractedHistory = Array.isArray(context.accumulatedExtractedInfo) && context.accumulatedExtractedInfo.length > 0;

      const renderVars: Record<string, string> = {
        role_name: context.scene.role_name || context.scene.role_info || context.scene.name,
        detailed_background: context.scene.detailed_background || '',
        previous_mental_state: this.serializePsychStateForPrompt(context.currentPsychState),
        previous_mental_state_concise: psychologicalStateManager.serializeMarkdownConcise(context.currentPsychState),
        accumulated_extracted_info: hasExtractedHistory
          ? JSON.stringify(context.accumulatedExtractedInfo, null, 2)
          : '(暂无历史提取信息)',
        dialogHistory: context.fullDialogHistoryText || '(暂无对话历史)',
        fullDialogHistoryText: context.fullDialogHistoryText || '(暂无对话历史)',
        recent_five_turns_text: context.recentFiveTurnsText || '(暂无对话历史)',
        recent_one_turn_text: context.recentFiveTurnsText || '(暂无对话历史)',
        '5turns_dialog_history': context.recentFiveTurnsText || '',
        ...this.extractStatusVars(context.currentPsychState)
      };

      systemPrompt = maPromptService.renderPrompt(promptConfig.template, renderVars);

      let messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      if (variant !== 'h' && context.fullDialogHistoryText) {
        messages = [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: promptConfig.userMessage || '请提取本轮对话中的关键信息。' }
        ];
      } else {
        messages = this.buildMessages(context.dialogHistory, systemPrompt);
      }

      const aiResult = await this.callAI(context.model, messages);
      rawResponse = aiResult.content;

      const parsed = this.parseJsonResponse(rawResponse);
      const durationMs = Date.now() - startTime;

      const auditInfo: SubFacilitatorAuditInfo = {
        subType: 'facilitator_info_extractor',
        systemPrompt,
        rawResponse,
        parsedOutput: parsed,
        durationMs,
        model: context.model,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        apiRequestFull: aiResult.apiRequestFull,
        apiResponseFull: aiResult.apiResponseFull
      };

      const newItems = Array.isArray(parsed?.newItems) ? parsed.newItems : [];

      return { newItems, durationMs, auditInfo };
    } catch (error) {
      console.error('[Multi-F InfoExtractor] 执行失败:', error);
      const durationMs = Date.now() - startTime;
      return { newItems: [], durationMs, auditInfo: emptyAudit(durationMs) };
    }
  }

  /**
   * 发散判定器：判定对话是否偏离 AI 人设知识、关注点和异议
   * LLM 只输出分析结论，原话由调用方代码拼接
   */
  async detectDivergence(context: MultiFacilitatorContext): Promise<DivergenceDetectorOutput> {
    const startTime = Date.now();
    let systemPrompt = '';
    let rawResponse = '';

    const emptyAudit = (durationMs: number): SubFacilitatorAuditInfo => ({
      subType: 'facilitator_divergence',
      systemPrompt,
      rawResponse,
      parsedOutput: null,
      durationMs,
      model: context.model,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      apiRequestFull: null,
      apiResponseFull: null
    });

    try {
      const promptConfig = await maPromptService.getPromptByType('facilitator_divergence');
      const variant = await systemSettingsService.getActiveMAVariant();

      const hasDivergenceHistory = Array.isArray(context.accumulatedDivergenceLog) && context.accumulatedDivergenceLog.length > 0;

      const renderVars: Record<string, string> = {
        role_name: context.scene.role_name || context.scene.role_info || context.scene.name,
        detailed_background: context.scene.detailed_background || '',
        previous_mental_state: this.serializePsychStateForPrompt(context.currentPsychState),
        previous_mental_state_concise: psychologicalStateManager.serializeMarkdownConcise(context.currentPsychState),
        accumulated_divergence_log: hasDivergenceHistory
          ? JSON.stringify(context.accumulatedDivergenceLog, null, 2)
          : '(暂无历史发散记录)',
        dialogHistory: context.fullDialogHistoryText || '(暂无对话历史)',
        fullDialogHistoryText: context.fullDialogHistoryText || '(暂无对话历史)',
        recent_five_turns_text: context.recentFiveTurnsText || '(暂无对话历史)',
        recent_one_turn_text: context.recentFiveTurnsText || '(暂无对话历史)',
        '5turns_dialog_history': context.recentFiveTurnsText || '',
        ...this.extractStatusVars(context.currentPsychState)
      };

      systemPrompt = maPromptService.renderPrompt(promptConfig.template, renderVars);

      let messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      if (variant !== 'h' && context.fullDialogHistoryText) {
        messages = [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: promptConfig.userMessage || '请判定本轮对话的发散程度。' }
        ];
      } else {
        messages = this.buildMessages(context.dialogHistory, systemPrompt);
      }

      const aiResult = await this.callAI(context.model, messages);
      rawResponse = aiResult.content;

      const parsed = this.parseJsonResponse(rawResponse);
      const durationMs = Date.now() - startTime;

      const auditInfo: SubFacilitatorAuditInfo = {
        subType: 'facilitator_divergence',
        systemPrompt,
        rawResponse,
        parsedOutput: parsed,
        durationMs,
        model: context.model,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        apiRequestFull: aiResult.apiRequestFull,
        apiResponseFull: aiResult.apiResponseFull
      };

      const validDegrees = ['none', 'slight', 'moderate', 'severe'] as const;
      const degree = validDegrees.includes(parsed?.degree) ? parsed.degree : 'none';

      return {
        hasDivergence: !!parsed?.hasDivergence,
        direction: parsed?.direction || '',
        degree,
        reasoning: parsed?.reasoning || '',
        durationMs,
        auditInfo
      };
    } catch (error) {
      console.error('[Multi-F Divergence] 执行失败:', error);
      const durationMs = Date.now() - startTime;
      return {
        hasDivergence: false,
        direction: '',
        degree: 'none',
        reasoning: '(执行失败)',
        durationMs,
        auditInfo: emptyAudit(durationMs)
      };
    }
  }

  /**
   * 并行调用五个子任务，合并结果
   */
  async processParallel(context: MultiFacilitatorContext): Promise<MultiFacilitatorOutput> {
    const startTime = Date.now();
    
    console.log('🚀 [Multi-F] 开始并行调用五个子任务...');
    
    // 获取当前 variant
    const variant = await systemSettingsService.getActiveMAVariant();
    
    // 并行调用五个子任务
    const [trustResult, stageResult, stateResult, infoResult, divergenceResult] = await Promise.all([
      this.evaluateTrust(context),
      this.evaluateStage(context),
      this.updateState(context),
      this.extractInfo(context),
      this.detectDivergence(context)
    ]);
    
    const totalMs = Date.now() - startTime;
    
    console.log(`✅ [Multi-F] 并行调用完成，耗时: ${totalMs}ms (Trust: ${trustResult.durationMs}ms, Stage: ${stageResult.durationMs}ms, State: ${stateResult.durationMs}ms, Info: ${infoResult.durationMs}ms, Div: ${divergenceResult.durationMs}ms)`);
    
    // 合并结果 - 构建 mentalStateUpdate
    const mentalStateUpdate: FacilitatorMentalStateUpdate = {} as any;
    const mentalStateUpdateAny = mentalStateUpdate as any;
    
    if (variant === 'h') {
      // ========== H 版：使用 anger 而不是 trust ==========
      // trustResult.trust 实际上包含的是 anger 数据（来自 H 版 facilitator_trust 提示词）
      mentalStateUpdateAny.anger = {
        score: trustResult.trust.score,
        progressSummary: trustResult.trust.progressSummary
      };
      console.log('[Multi-F] H 版 anger 更新:', mentalStateUpdateAny.anger);
      
      // demands 和 escalations 来自 stateResult
      if (stateResult.demands && stateResult.demands.length > 0) {
        mentalStateUpdateAny.demands = stateResult.demands;
        console.log('[Multi-F] H 版 demands 更新:', stateResult.demands.length, '个');
      }
      if (stateResult.escalations && stateResult.escalations.length > 0) {
        mentalStateUpdateAny.escalations = stateResult.escalations;
        console.log('[Multi-F] H 版 escalations 更新:', stateResult.escalations.length, '个');
      }
    } else {
      // ========== Classic 版：使用 trust ==========
      mentalStateUpdate.trust = trustResult.trust;
      
      if (stateResult.concernPoints && stateResult.concernPoints.length > 0) {
        mentalStateUpdate.concernPoints = stateResult.concernPoints as any;
      }
      if (stateResult.keyObjections && stateResult.keyObjections.length > 0) {
        mentalStateUpdate.keyObjections = stateResult.keyObjections as any;
      }
      // Bug #4 修复：commitment 字段以前在合并时被丢弃，导致客户的成交意愿状态永远停留在初始值
      if (stateResult.commitment) {
        mentalStateUpdateAny.commitment = stateResult.commitment;
      }
    }
    
    return {
      stageInfo: {
        current_stage_id: stageResult.current_stage_id,
        current_stage_type: stageResult.current_stage_type,
        why_current_stage: stageResult.why_current_stage
      },
      mentalStateUpdate,
      infoExtractor: infoResult,
      divergenceDetector: divergenceResult,
      timing: {
        trustMs: trustResult.durationMs,
        stageMs: stageResult.durationMs,
        stateMs: stateResult.durationMs,
        infoExtractorMs: infoResult.durationMs,
        divergenceMs: divergenceResult.durationMs,
        totalMs
      },
      auditInfos: {
        trust: trustResult.auditInfo,
        stage: stageResult.auditInfo,
        state: stateResult.auditInfo,
        infoExtractor: infoResult.auditInfo,
        divergence: divergenceResult.auditInfo
      }
    };
  }

  /**
   * 构建消息数组（系统提示词 + 对话历史）
   */
  private buildMessages(
    dialogHistory: Array<{ role: string; content: string }>,
    systemPrompt: string
  ): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt }
    ];
    
    // 添加对话历史
    for (const msg of dialogHistory) {
      messages.push({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content
      });
    }
    
    return messages;
  }

  /**
   * 序列化心理状态，剥离 extractedInfoHistory/divergenceLog（它们通过独立变量注入）
   */
  private serializePsychStateForPrompt(state: any): string {
    return psychologicalStateManager.serializeMarkdownFull(state);
  }

  /**
   * 从心理状态中提取 concernStatus / objectionStatus 摘要
   * 供 facilitator prompt 模板使用（与 maCustomerService 保持格式一致）
   */
  private extractStatusVars(state: any): { concern_status: string; objection_status: string } {
    const cs = state?.customerState || state || {};

    const concerns = cs.concernPoints || [];
    const concern_status = concerns.length > 0
      ? concerns.map((c: any) => `${c.id} (${c.concern || '未知'}): ${c.status}`).join(', ')
      : '(无关注点)';

    const objections = cs.keyObjections || [];
    const objection_status = objections.length > 0
      ? objections.map((o: any) => `${o.id} (${o.objection || '未知'}): ${o.status}`).join(', ')
      : '(无异议)';

    return { concern_status, objection_status };
  }

  /**
   * 调用 AI API，返回内容、token 统计和完整请求/响应
   */
  private async callAI(
    model: string,
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
  ): Promise<{ 
    content: string; 
    promptTokens: number; 
    completionTokens: number; 
    totalTokens: number;
    apiRequestFull: any;
    apiResponseFull: any;
  }> {
    const client = openaiService.getClient(model);
    
    const requestParams = {
      model: model,
      messages: messages,
      temperature: model.includes('gpt-5') ? 1 : 0.3
    };
    
    const completion = await client.chat.completions.create(requestParams);
    
    return {
      content: completion.choices[0]?.message?.content || '',
      promptTokens: completion.usage?.prompt_tokens || 0,
      completionTokens: completion.usage?.completion_tokens || 0,
      totalTokens: completion.usage?.total_tokens || 0,
      apiRequestFull: requestParams,
      apiResponseFull: completion
    };
  }

  /**
   * 规范化阶段类型
   * AI 可能输出英文全称（如 "Emotional Containment"），需转为 ID 格式（如 "emotional_containment"）
   */
  private normalizeStageType(stageType: string): string {
    // 英文全称到 ID 的映射表
    const stageTypeMap: Record<string, string> = {
      // Classic 版
      'Opening': 'opening',
      'Probing': 'probing',
      'Needs Discovery': 'probing',
      'Value Demonstration': 'value_demonstration',
      'Objection Handling': 'objection_handling',
      'Closing': 'closing',
      'Ending': 'ending',
      'Other': 'other',
      // H 版
      'Emotional Containment': 'emotional_containment',
      'Issue Framing': 'issue_framing',
      'Option Offering': 'option_offering',
      'Boundary Escalation': 'boundary_escalation',
      'Closure & Documentation': 'closure_documentation',
      'Closure Documentation': 'closure_documentation',
      'Closure and Documentation': 'closure_documentation',
    };

    // 先检查是否已经是 ID 格式
    const validIds = [
      'opening', 'probing', 'value_demonstration', 'objection_handling', 'closing', 'ending', 'other',
      'emotional_containment', 'issue_framing', 'option_offering', 'boundary_escalation', 'closure_documentation'
    ];
    
    if (validIds.includes(stageType)) {
      return stageType;
    }

    // 尝试从映射表获取
    const normalized = stageTypeMap[stageType];
    if (normalized) {
      console.log(`[Multi-F Stage] 规范化阶段类型: "${stageType}" → "${normalized}"`);
      return normalized;
    }

    // 尝试转换（去空格，小写，加下划线）
    const fallback = stageType.toLowerCase().replace(/\s+/g, '_').replace(/&/g, '');
    console.warn(`[Multi-F Stage] 未知阶段类型: "${stageType}"，尝试转换为: "${fallback}"`);
    return fallback;
  }

  /**
   * 解析 JSON 响应（支持 markdown 代码块包裹）
   */
  private parseJsonResponse(response: string): any {
    try {
      // 尝试提取 JSON 代码块
      const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1] : response;
      
      if (!jsonStr) {
        return null;
      }
      
      // 尝试直接匹配 JSON 对象
      const objectMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (objectMatch) {
        return JSON.parse(objectMatch[0]);
      }
      
      return null;
    } catch (error) {
      console.warn('[Multi-F] JSON 解析失败:', error);
      return null;
    }
  }
}


export const maMultiFacilitatorService = new MAMultiFacilitatorService();
