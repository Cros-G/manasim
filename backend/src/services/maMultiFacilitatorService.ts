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
import {
  MultiFacilitatorContext,
  TrustEvaluatorOutput,
  StageEvaluatorOutput,
  StateUpdaterOutput,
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
      
      // 渲染提示词 - roleName 优先使用 role_name，否则回退到 role_info 或 name
      systemPrompt = maPromptService.renderPrompt(promptConfig.template, {
        roleName: context.scene.role_name || context.scene.role_info || context.scene.name,
        detailedBackground: context.scene.detailed_background || '',
        previousTrust: JSON.stringify(previousTrust, null, 2)
      });
      
      // 构建消息
      const messages = this.buildMessages(context.dialogHistory, systemPrompt);
      
      // 调用 AI
      const aiResult = await this.callAI(context.model, messages);
      rawResponse = aiResult.content;
      
      // 解析结果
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
      
      // 渲染提示词 - roleName 优先使用 role_name，否则回退到 role_info 或 name
      systemPrompt = maPromptService.renderPrompt(promptConfig.template, {
        roleName: context.scene.role_name || context.scene.role_info || context.scene.name,
        detailedBackground: context.scene.detailed_background || '',
        dialogProcedure: context.scene.dialog_procedure || '',
        endingSign: context.scene.ending_sign || ''
      });
      
      // 构建消息
      const messages = this.buildMessages(context.dialogHistory, systemPrompt);
      
      // 调用 AI
      const aiResult = await this.callAI(context.model, messages);
      rawResponse = aiResult.content;
      
      // 解析结果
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
   */
  async updateState(context: MultiFacilitatorContext): Promise<StateUpdaterOutput> {
    const startTime = Date.now();
    let systemPrompt = '';
    let rawResponse = '';
    
    try {
      // 获取提示词模板
      const promptConfig = await maPromptService.getPromptByType('facilitator_state');
      
      // 渲染提示词 - roleName 优先使用 role_name，否则回退到 role_info 或 name
      systemPrompt = maPromptService.renderPrompt(promptConfig.template, {
        roleName: context.scene.role_name || context.scene.role_info || context.scene.name,
        detailedBackground: context.scene.detailed_background || '',
        previousMentalState: JSON.stringify(context.currentPsychState, null, 2)
      });
      
      // 构建消息
      const messages = this.buildMessages(context.dialogHistory, systemPrompt);
      
      // 调用 AI
      const aiResult = await this.callAI(context.model, messages);
      rawResponse = aiResult.content;
      
      // 解析结果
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
   * 并行调用三个子任务，合并结果
   */
  async processParallel(context: MultiFacilitatorContext): Promise<MultiFacilitatorOutput> {
    const startTime = Date.now();
    
    console.log('🚀 [Multi-F] 开始并行调用三个子任务...');
    
    // 获取当前 variant
    const variant = await systemSettingsService.getActiveMAVariant();
    
    // 并行调用三个子任务
    const [trustResult, stageResult, stateResult] = await Promise.all([
      this.evaluateTrust(context),
      this.evaluateStage(context),
      this.updateState(context)
    ]);
    
    const totalMs = Date.now() - startTime;
    
    console.log(`✅ [Multi-F] 并行调用完成，耗时: ${totalMs}ms (Trust: ${trustResult.durationMs}ms, Stage: ${stageResult.durationMs}ms, State: ${stateResult.durationMs}ms)`);
    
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
    }
    
    return {
      stageInfo: {
        current_stage_id: stageResult.current_stage_id,
        current_stage_type: stageResult.current_stage_type,
        why_current_stage: stageResult.why_current_stage
      },
      mentalStateUpdate,
      timing: {
        trustMs: trustResult.durationMs,
        stageMs: stageResult.durationMs,
        stateMs: stateResult.durationMs,
        totalMs
      },
      // 三个子任务的审计信息
      auditInfos: {
        trust: trustResult.auditInfo,
        stage: stageResult.auditInfo,
        state: stateResult.auditInfo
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
