/**
 * ManaSim Facilitator 服务
 * 
 * 负责三个并行子任务：
 * 1. 信息提取器 (info_extractor) - 提取对话中的事实信息
 * 2. 行为驱动器 (behavior_driver) - 判定学员发言属于哪个 KB、什么水平
 * 3. 信任度追踪器 (trust_tracker) - 更新信任度
 */

import { openaiService } from './openaiService';
import { manasimPromptService } from './manasimPromptService';
import { auditService } from './auditService';
import {
  InfoExtractorOutput,
  BehaviorDriverOutput,
  TrustTrackerOutput,
  ManasimFacilitatorOutput,
  ManasimCognitiveState,
  PositiveKeyBehavior,
  NegativeKeyBehavior,
  KBLevel,
  // V2 TMI 状态模型类型
  ManasimTMIState,
  TrustLevel,
  MindsetLevel,
  InterestLevel,
  PosturePattern,
  TMIUpdaterOutput,
  BehaviorDriverV2Output,
  ManasimFacilitatorV2Output,
  // 场景和角色类型
  ManasimPartner,
  ManasimScenario,
  // V3 合并优化类型
  TMIBehaviorDriverOutput,
  TMIUpdatePartial,
  ManasimFacilitatorV3Output,
  // 数值式 TMI 类型
  NumericTMIState,
  NumericTMIDefinition,
  NumericTMIBehaviorDriverOutput,
  // Nudger 类型
  NudgerOutput
} from '../types/manasim';

class ManasimFacilitatorService {
  /**
   * 并行处理三个子任务
   */
  async processParallel(
    dialogHistory: string,
    learnerLastMessage: string,
    currentState: ManasimCognitiveState,
    keyBehaviours: PositiveKeyBehavior[],
    negativeBehaviours: NegativeKeyBehavior[],
    model: string,
    conversationId?: string
  ): Promise<ManasimFacilitatorOutput> {
    const startTime = Date.now();

    // 并行调用三个子任务
    const [infoResult, behaviorResult, trustResult] = await Promise.all([
      this.runInfoExtractor(dialogHistory, currentState.history_info, model, conversationId),
      this.runBehaviorDriver(dialogHistory, learnerLastMessage, keyBehaviours, negativeBehaviours, model, conversationId),
      this.runTrustTracker(dialogHistory, currentState.trust, model, conversationId)
    ]);

    const totalMs = Date.now() - startTime;

    return {
      info_extractor: infoResult.output,
      behavior_driver: behaviorResult.output,
      trust_tracker: trustResult.output,
      timing: {
        info_extractor_ms: infoResult.durationMs,
        behavior_driver_ms: behaviorResult.durationMs,
        trust_tracker_ms: trustResult.durationMs,
        total_ms: totalMs
      }
    };
  }

  // ============================================================================
  // V2 TMI 状态模型 - 并行处理
  // ============================================================================

  /**
   * V2 并行处理两个子任务（TMI 更新器 + 信息提取器）
   * 行为驱动器依赖 TMI 更新结果，需要串行执行
   */
  async processParallelV2(
    dialogHistory: string,
    learnerLastMessage: string,
    currentState: ManasimTMIState,
    tmiDefinition: string,
    posturePatterns: string,
    model: string,
    conversationId?: string
  ): Promise<ManasimFacilitatorV2Output> {
    const startTime = Date.now();

    // 并行调用信息提取器和 TMI 更新器
    const [infoResult, tmiResult] = await Promise.all([
      this.runInfoExtractor(dialogHistory, currentState.history_info, model, conversationId),
      this.runTMIUpdater(dialogHistory, learnerLastMessage, currentState, tmiDefinition, model, conversationId)
    ]);

    // 串行调用行为驱动器 V2（依赖 TMI 更新结果）
    const updatedTMI: ManasimTMIState = {
      ...currentState,
      trust: {
        level: tmiResult.output.tmi_update.trust.level,
        reason: tmiResult.output.tmi_update.trust.reason
      },
      mindset: {
        level: tmiResult.output.tmi_update.mindset.level,
        reason: tmiResult.output.tmi_update.mindset.reason
      },
      interest: {
        level: tmiResult.output.tmi_update.interest.level,
        reason: tmiResult.output.tmi_update.interest.reason
      }
    };

    const behaviorResult = await this.runBehaviorDriverV2(
      updatedTMI,
      posturePatterns,
      model,
      conversationId
    );

    const totalMs = Date.now() - startTime;

    return {
      info_extractor: infoResult.output,
      tmi_updater: tmiResult.output,
      behavior_driver_v2: behaviorResult.output,
      timing: {
        info_extractor_ms: infoResult.durationMs,
        tmi_updater_ms: tmiResult.durationMs,
        behavior_driver_v2_ms: behaviorResult.durationMs,
        total_ms: totalMs
      }
    };
  }

  /**
   * 运行 TMI 更新器
   */
  async runTMIUpdater(
    dialogHistory: string,
    learnerLastMessage: string,
    currentState: ManasimTMIState,
    tmiDefinition: string,
    model: string,
    conversationId?: string
  ): Promise<{ output: TMIUpdaterOutput; durationMs: number }> {
    const startTime = Date.now();

    try {
      const prompt = await manasimPromptService.getPromptByType('tmi_updater');
      const currentTMIStateStr = JSON.stringify({
        trust: currentState.trust,
        mindset: currentState.mindset,
        interest: currentState.interest
      }, null, 2);

      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
        tmi_definition: tmiDefinition,
        current_tmi_state: currentTMIStateStr,
        dialog_history: dialogHistory,
        learner_last_message: learnerLastMessage
      });

      const { content, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, learnerLastMessage);
      const output = this.parseTMIUpdaterResponse(content, currentState);
      const durationMs = Date.now() - startTime;
      const isParsingSuccessful = output.reasoning !== '解析失败，保持原状态';

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: learnerLastMessage,
        aiRawOutput: content,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : 'TMI 更新器 JSON 解析失败',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_tmi_updater',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,      // 完整的 LLM API 请求
        apiResponseFull: completion   // 完整的 LLM API 响应
      });

      return { output, durationMs };
    } catch (error) {
      console.error('[ManaSim V2] TMI 更新器调用失败:', error);
      return {
        output: {
          tmi_update: {
            trust: { ...currentState.trust, changed: false },
            mindset: { ...currentState.mindset, changed: false },
            interest: { ...currentState.interest, changed: false }
          },
          reasoning: '调用失败'
        },
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 运行行为驱动器 V2
   */
  async runBehaviorDriverV2(
    currentState: ManasimTMIState,
    posturePatterns: string,
    model: string,
    conversationId?: string
  ): Promise<{ output: BehaviorDriverV2Output; durationMs: number }> {
    const startTime = Date.now();

    try {
      const prompt = await manasimPromptService.getPromptByType('behavior_driver_v2');
      const currentTMIStateStr = JSON.stringify({
        trust: currentState.trust,
        mindset: currentState.mindset,
        interest: currentState.interest
      }, null, 2);

      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
        posture_patterns: posturePatterns,
        current_tmi_state: currentTMIStateStr
      });

      const { content, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, currentTMIStateStr);
      const output = this.parseBehaviorDriverV2Response(content);
      const durationMs = Date.now() - startTime;
      const isParsingSuccessful = output.reasoning !== '解析失败，使用默认姿态';

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: currentTMIStateStr,
        aiRawOutput: content,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : '行为驱动器 V2 JSON 解析失败',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_behavior_driver_v2',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,      // 完整的 LLM API 请求
        apiResponseFull: completion   // 完整的 LLM API 响应
      });

      return { output, durationMs };
    } catch (error) {
      console.error('[ManaSim V2] 行为驱动器 V2 调用失败:', error);
      return {
        output: {
          posture: {
            pattern: 'polite_wall',
            behavior_guide: '语气客气但坚决。使用"忙"等理由推脱。'
          },
          reasoning: '调用失败'
        },
        durationMs: Date.now() - startTime
      };
    }
  }

  // ============================================================================
  // V1 原有方法
  // ============================================================================

  /**
   * 运行信息提取器
   */
  private async runInfoExtractor(
    dialogHistory: string,
    historyInfo: string[],
    model: string,
    conversationId?: string,
    promptLanguage?: 'zh' | 'en'  // 🔥 新增：提示词语言
  ): Promise<{ output: InfoExtractorOutput; durationMs: number }> {
    const startTime = Date.now();

    try {
      const prompt = await manasimPromptService.getPromptByType('info_extractor', promptLanguage);
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
        dialog_history: dialogHistory,
        history_info: JSON.stringify(historyInfo)
      });

      const { content, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, dialogHistory);
      const output = this.parseInfoExtractorResponse(content);
      const durationMs = Date.now() - startTime;
      const isParsingSuccessful = output.reasoning !== '解析失败';

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: dialogHistory,
        aiRawOutput: content,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : '信息提取器 JSON 解析失败',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_info_extractor',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,      // 完整的 LLM API 请求
        apiResponseFull: completion   // 完整的 LLM API 响应
      });

      return {
        output,
        durationMs
      };
    } catch (error) {
      console.error('[ManaSim] 信息提取器调用失败:', error);
      return {
        output: { new_info: [], reasoning: '调用失败' },
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 运行行为驱动器
   */
  private async runBehaviorDriver(
    dialogHistory: string,
    learnerLastMessage: string,
    keyBehaviours: PositiveKeyBehavior[],
    negativeBehaviours: NegativeKeyBehavior[],
    model: string,
    conversationId?: string
  ): Promise<{ output: BehaviorDriverOutput; durationMs: number }> {
    const startTime = Date.now();

    try {
      const prompt = await manasimPromptService.getPromptByType('behavior_driver');
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
        dialog_history: dialogHistory,
        learner_last_message: learnerLastMessage,
        key_behaviours: JSON.stringify(keyBehaviours, null, 2),
        negative_behaviours: JSON.stringify(negativeBehaviours, null, 2)
      });

      const { content, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, dialogHistory);
      const output = this.parseBehaviorDriverResponse(content);
      const durationMs = Date.now() - startTime;
      const isParsingSuccessful = output.reasoning !== '解析失败';

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: `学员最新发言: ${learnerLastMessage}\n\n对话历史:\n${dialogHistory}`,
        aiRawOutput: content,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : '行为驱动器 JSON 解析失败',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_behavior_driver',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,      // 完整的 LLM API 请求
        apiResponseFull: completion   // 完整的 LLM API 响应
      });

      return {
        output,
        durationMs
      };
    } catch (error) {
      console.error('[ManaSim] 行为驱动器调用失败:', error);
      return {
        output: { triggered: false, reasoning: '调用失败' },
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 运行信任度追踪器
   */
  private async runTrustTracker(
    dialogHistory: string,
    currentTrust: { level: number; summary: string },
    model: string,
    conversationId?: string
  ): Promise<{ output: TrustTrackerOutput; durationMs: number }> {
    const startTime = Date.now();

    try {
      const prompt = await manasimPromptService.getPromptByType('trust_tracker');
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
        dialog_history: dialogHistory,
        current_trust_level: String(currentTrust.level),
        current_trust_summary: currentTrust.summary
      });

      const { content, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, dialogHistory);
      const output = this.parseTrustTrackerResponse(content);
      const durationMs = Date.now() - startTime;
      const isParsingSuccessful = output.reasoning !== '解析失败';

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: dialogHistory,
        aiRawOutput: content,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : '信任度追踪器 JSON 解析失败',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_trust_tracker',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,      // 完整的 LLM API 请求
        apiResponseFull: completion   // 完整的 LLM API 响应
      });

      return {
        output,
        durationMs
      };
    } catch (error) {
      console.error('[ManaSim] 信任度追踪器调用失败:', error);
      return {
        output: { trust_level: currentTrust.level, trust_summary: currentTrust.summary, reasoning: '调用失败' },
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 调用 AI（带完整返回，包含请求和响应）
   */
  private async callAIWithCompletion(model: string, systemPrompt: string, dialogHistory: string): Promise<{ content: string; completion: any; request: any }> {
    const client = openaiService.getClient(model);
    const temperature = model.includes('gpt-5') ? 1 : 0.3;

    const request = {
      model,
      messages: [
        { role: 'system' as const, content: systemPrompt },
        { role: 'user' as const, content: dialogHistory }
      ],
      temperature
    };

    const completion = await client.chat.completions.create(request);

    return {
      content: completion.choices[0]?.message?.content || '',
      completion,
      request  // 返回原始请求对象
    };
  }

  /**
   * 解析信息提取器响应
   */
  parseInfoExtractorResponse(rawResponse: string): InfoExtractorOutput {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);
      return {
        new_info: parsed.new_info || [],
        reasoning: parsed.reasoning || ''
      };
    } catch {
      console.warn('[ManaSim] 信息提取器 JSON 解析失败');
      return { new_info: [], reasoning: '解析失败' };
    }
  }

  /**
   * 解析行为驱动器响应
   */
  parseBehaviorDriverResponse(rawResponse: string): BehaviorDriverOutput {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);
      
      const result: BehaviorDriverOutput = {
        triggered: Boolean(parsed.triggered),
        reasoning: parsed.reasoning || ''
      };

      if (result.triggered) {
        result.kb_id = parsed.kb_id;
        result.kb_name = parsed.kb_name;
        result.reaction = parsed.reaction;
        if (parsed.level) {
          result.level = parsed.level as KBLevel;
        }
      }

      return result;
    } catch {
      console.warn('[ManaSim] 行为驱动器 JSON 解析失败');
      return { triggered: false, reasoning: '解析失败' };
    }
  }

  /**
   * 解析信任度追踪器响应
   */
  parseTrustTrackerResponse(rawResponse: string): TrustTrackerOutput {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);
      return {
        trust_level: typeof parsed.trust_level === 'number' ? parsed.trust_level : 3,
        trust_summary: parsed.trust_summary || '',
        reasoning: parsed.reasoning || ''
      };
    } catch {
      console.warn('[ManaSim] 信任度追踪器 JSON 解析失败');
      return { trust_level: 3, trust_summary: '解析失败', reasoning: '解析失败' };
    }
  }

  /**
   * 从 AI 响应中提取 JSON
   */
  extractJsonFromResponse(response: string): string {
    // 尝试从 markdown 代码块中提取
    const codeBlockMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch && codeBlockMatch[1]) {
      return codeBlockMatch[1].trim();
    }

    // 尝试提取大括号包裹的 JSON
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return jsonMatch[0];
    }

    return response.trim();
  }

  /**
   * 更新认知状态
   */
  updateCognitiveState(
    currentState: ManasimCognitiveState,
    infoOutput: InfoExtractorOutput,
    behaviorOutput: BehaviorDriverOutput,
    trustOutput: TrustTrackerOutput
  ): ManasimCognitiveState {
    return {
      trust: {
        level: trustOutput.trust_level,
        summary: trustOutput.trust_summary
      },
      history_info: [...currentState.history_info, ...infoOutput.new_info],
      triggered_behavior: behaviorOutput.triggered
        ? {
            kb_id: behaviorOutput.kb_id!,
            kb_name: behaviorOutput.kb_name!,
            level: behaviorOutput.level,
            reaction: behaviorOutput.reaction!
          }
        : null,
      emotional_state: currentState.emotional_state  // 由 Manager 更新
    };
  }

  // ============================================================================
  // V2 TMI 状态模型方法
  // ============================================================================

  /**
   * 解析 TMI 更新器响应
   */
  parseTMIUpdaterResponse(rawResponse: string, currentState: ManasimTMIState): TMIUpdaterOutput {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);
      
      // 有效的 TMI 级别值
      const validTrustLevels: TrustLevel[] = ['guarded', 'professional', 'safe'];
      const validMindsetLevels: MindsetLevel[] = ['burden', 'rationalizing', 'identity_match'];
      const validInterestLevels: InterestLevel[] = ['loss', 'negotiable', 'mastery'];
      
      // 解析 trust 更新
      const trustUpdate = parsed.tmi_update?.trust;
      const trustLevel = validTrustLevels.includes(trustUpdate?.level) 
        ? trustUpdate.level as TrustLevel 
        : currentState.trust.level;
      
      // 解析 mindset 更新
      const mindsetUpdate = parsed.tmi_update?.mindset;
      const mindsetLevel = validMindsetLevels.includes(mindsetUpdate?.level)
        ? mindsetUpdate.level as MindsetLevel
        : currentState.mindset.level;
      
      // 解析 interest 更新
      const interestUpdate = parsed.tmi_update?.interest;
      const interestLevel = validInterestLevels.includes(interestUpdate?.level)
        ? interestUpdate.level as InterestLevel
        : currentState.interest.level;
      
      return {
        tmi_update: {
          trust: {
            level: trustLevel,
            reason: trustUpdate?.reason || currentState.trust.reason,
            changed: Boolean(trustUpdate?.changed)
          },
          mindset: {
            level: mindsetLevel,
            reason: mindsetUpdate?.reason || currentState.mindset.reason,
            changed: Boolean(mindsetUpdate?.changed)
          },
          interest: {
            level: interestLevel,
            reason: interestUpdate?.reason || currentState.interest.reason,
            changed: Boolean(interestUpdate?.changed)
          }
        },
        reasoning: parsed.reasoning || ''
      };
    } catch {
      console.warn('[ManaSim V2] TMI 更新器 JSON 解析失败，保持原状态');
      return {
        tmi_update: {
          trust: { ...currentState.trust, changed: false },
          mindset: { ...currentState.mindset, changed: false },
          interest: { ...currentState.interest, changed: false }
        },
        reasoning: '解析失败，保持原状态'
      };
    }
  }

  /**
   * 解析行为驱动器 V2 响应
   */
  parseBehaviorDriverV2Response(rawResponse: string): BehaviorDriverV2Output {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);
      
      // 有效的姿态模式值
      const validPatterns: PosturePattern[] = ['polite_wall', 'the_trap', 'the_haggle', 'active_ownership'];
      
      const pattern = validPatterns.includes(parsed.posture?.pattern)
        ? parsed.posture.pattern as PosturePattern
        : 'polite_wall';  // 默认最保守的模式
      
      return {
        posture: {
          pattern,
          behavior_guide: parsed.posture?.behavior_guide || this.getDefaultBehaviorGuide(pattern)
        },
        reasoning: parsed.reasoning || ''
      };
    } catch {
      console.warn('[ManaSim V2] 行为驱动器 V2 JSON 解析失败，使用默认 polite_wall');
      return {
        posture: {
          pattern: 'polite_wall',
          behavior_guide: '语气客气但坚决。使用"忙"等理由推脱。'
        },
        reasoning: '解析失败，使用默认姿态'
      };
    }
  }

  /**
   * 获取行为指导（支持场景特化姿态）
   * @param pattern 姿态名称
   * @param posturePatterns 场景 TMIP 的姿态定义（可选）
   */
  getBehaviorGuide(
    pattern: string, 
    posturePatterns?: { patterns?: Array<{ name: string; behavior_guide: string }> }
  ): string {
    // 优先从场景 TMIP 获取
    if (posturePatterns?.patterns) {
      const found = posturePatterns.patterns.find(p => p.name === pattern);
      if (found?.behavior_guide) {
        return found.behavior_guide;
      }
    }
    
    // 回退到默认硬编码值
    const defaultGuides: Record<string, string> = {
      'polite_wall': '语气客气但坚决。使用"忙"等理由推脱。',
      'the_trap': '表面答应但不主动。把皮球踢回给领导。',
      'the_haggle': '开始吐苦水，谈具体困难。试探支持力度。',
      'active_ownership': '主动提出方案，展现ownership。'
    };
    return defaultGuides[pattern] || '';
  }
  
  /**
   * [兼容] 获取默认的行为指导（无场景 TMIP）
   */
  private getDefaultBehaviorGuide(pattern: PosturePattern): string {
    return this.getBehaviorGuide(pattern);
  }

  /**
   * 更新 TMI 状态
   */
  updateTMIState(
    currentState: ManasimTMIState,
    infoOutput: InfoExtractorOutput,
    tmiUpdate: TMIUpdaterOutput,
    behaviorOutput: BehaviorDriverV2Output
  ): ManasimTMIState {
    return {
      trust: {
        level: tmiUpdate.tmi_update.trust.level,
        reason: tmiUpdate.tmi_update.trust.reason
      },
      mindset: {
        level: tmiUpdate.tmi_update.mindset.level,
        reason: tmiUpdate.tmi_update.mindset.reason
      },
      interest: {
        level: tmiUpdate.tmi_update.interest.level,
        reason: tmiUpdate.tmi_update.interest.reason
      },
      current_posture: behaviorOutput.posture,
      history_info: [...currentState.history_info, ...infoOutput.new_info]
    };
  }

  // ============================================================================
  // V3 优化：TMI 更新 + 行为驱动合并为一次调用
  // ============================================================================

  // 信息提取器结果缓存（conversationId -> result）
  private infoExtractorCache: Map<string, InfoExtractorOutput> = new Map();

  /**
   * V3 处理流程：
   * - 主流程：TMI 更新 + 行为驱动（1 次 AI 调用）
   * - 后台：信息提取器（异步，完成后缓存结果供前端轮询）
   */
  async processV3(
    dialogHistory: string,
    learnerLastMessage: string,
    currentState: ManasimTMIState,
    tmiDefinition: string,
    posturePatterns: string,
    model: string,
    conversationId?: string,
    partner?: ManasimPartner | null,
    scenario?: ManasimScenario | null
  ): Promise<ManasimFacilitatorV3Output> {
    const startTime = Date.now();

    // 清除该对话的旧缓存
    if (conversationId) {
      this.infoExtractorCache.delete(conversationId);
    }

    // 异步执行信息提取（不阻塞主流程，完成后放入缓存）
    this.runInfoExtractorAsync(dialogHistory, currentState.history_info, model, conversationId);

    // 主流程：TMI 更新 + 行为驱动（合并为 1 次调用）
    const tmiBehaviorResult = await this.runTMIBehaviorDriver(
      dialogHistory,
      learnerLastMessage,
      currentState,
      tmiDefinition,
      posturePatterns,
      model,
      conversationId,
      partner,
      scenario
    );

    const totalMs = Date.now() - startTime;

    return {
      tmi_behavior_driver: tmiBehaviorResult.output,
      info_extractor_pending: true,
      timing: {
        tmi_behavior_driver_ms: tmiBehaviorResult.durationMs,
        total_ms: totalMs
      }
    };
  }

  /**
   * 获取信息提取器缓存结果（供前端轮询）
   */
  getInfoExtractorResult(conversationId: string): InfoExtractorOutput | null {
    return this.infoExtractorCache.get(conversationId) || null;
  }

  /**
   * 清除信息提取器缓存
   */
  clearInfoExtractorCache(conversationId: string): void {
    this.infoExtractorCache.delete(conversationId);
  }

  /**
   * 直接运行信息提取器（同步，返回结果）
   */
  async runInfoExtractorDirect(
    dialogHistory: string,
    historyInfo: string[],
    model: string,
    conversationId?: string,
    promptLanguage?: 'zh' | 'en'  // 🔥 新增：提示词语言
  ): Promise<InfoExtractorOutput> {
    const result = await this.runInfoExtractor(dialogHistory, historyInfo, model, conversationId, promptLanguage);
    return result.output;
  }

  /**
   * 仅运行 TMI 更新 + 行为驱动（返回 output）
   */
  async runTMIBehaviorDriverOnly(
    dialogHistory: string,
    learnerLastMessage: string,
    currentState: ManasimTMIState,
    tmiDefinition: string,
    posturePatterns: string,
    model: string,
    conversationId?: string,
    partner?: ManasimPartner | null,
    scenario?: ManasimScenario | null,
    promptLanguage?: 'zh' | 'en'  // 🔥 新增：提示词语言
  ): Promise<TMIBehaviorDriverOutput> {
    const result = await this.runTMIBehaviorDriver(
      dialogHistory,
      learnerLastMessage,
      currentState,
      tmiDefinition,
      posturePatterns,
      model,
      conversationId,
      partner,
      scenario,
      promptLanguage
    );
    return result.output;
  }

  /**
   * 运行 TMI 更新 + 行为驱动（合并）
   */
  async runTMIBehaviorDriver(
    dialogHistory: string,
    learnerLastMessage: string,
    currentState: ManasimTMIState,
    tmiDefinition: string,
    posturePatterns: string,
    model: string,
    conversationId?: string,
    partner?: ManasimPartner | null,
    scenario?: ManasimScenario | null,
    promptLanguage?: 'zh' | 'en'  // 🔥 新增：提示词语言
  ): Promise<{ output: TMIBehaviorDriverOutput; durationMs: number }> {
    const startTime = Date.now();

    try {
      const prompt = await manasimPromptService.getPromptByType('tmi_behavior_driver', promptLanguage);
      const currentTMIStateStr = JSON.stringify({
        trust: currentState.trust,
        mindset: currentState.mindset,
        interest: currentState.interest
      }, null, 2);

      // 构建所有变量（包括场景和角色信息）
      const allVariables: Record<string, string> = {
        // 核心 TMI 变量
        tmi_definition: tmiDefinition,
        posture_patterns: posturePatterns,
        current_tmi_state: currentTMIStateStr,
        dialog_history: dialogHistory,
        learner_last_message: learnerLastMessage,
        // 场景信息
        task_title: scenario?.task_title || '',
        scenario_background: scenario?.background || '',
        background: scenario?.background || '',
        background_thirdperson: scenario?.background_thirdperson || '',
        learner_goal: scenario?.learner_goal || '',
        key_strategies: scenario?.key_strategies || '',
        key_points: scenario?.key_points || '',
        ai_partner_intro: scenario?.ai_partner_intro || '',
        // 角色信息
        name: partner?.name || '',
        age: String(partner?.age || ''),
        position: partner?.position || '',
        bio: partner?.bio || '',
        hidden_info: partner?.hidden_info || '',
        career_length: partner?.career_length || '',
        tenure: partner?.tenure || '',
        verbal_language_styles: partner?.verbal_language_styles || '',
        non_verbal_language_styles: partner?.non_verbal_language_styles || '',
        first_line: partner?.first_line || '',
      };

      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, allVariables);

      const { content, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, learnerLastMessage);
      const output = this.parseTMIBehaviorDriverResponse(content, currentState);
      const durationMs = Date.now() - startTime;
      const isParsingSuccessful = output.reasoning !== '解析失败';

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: learnerLastMessage,
        aiRawOutput: content,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : 'TMI 行为驱动合并 JSON 解析失败',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_tmi_behavior_driver',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,      // 完整的 LLM API 请求
        apiResponseFull: completion   // 完整的 LLM API 响应
      });

      return { output, durationMs };
    } catch (error) {
      console.error('[ManaSim V3] TMI 行为驱动合并调用失败:', error);
      return {
        output: {
          tmi_update: {},
          posture: 'polite_wall',
          reasoning: '调用失败'
        },
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 解析 TMI 行为驱动响应（只解析 tmi_update，不包含 posture）
   * posture 由 Manager 输出，在 streamMessageV3 中解析
   */
  parseTMIBehaviorDriverResponse(rawResponse: string, _currentState: ManasimTMIState): TMIBehaviorDriverOutput {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);

      // 解析 tmi_update（只包含有变化的维度）
      // 🔥 不再硬编码有效级别，接受任何字符串值（支持场景特化的 TMIP 级别）
      const tmiUpdate: TMIUpdatePartial = {};
      
      if (parsed.tmi_update?.trust?.level && typeof parsed.tmi_update.trust.level === 'string') {
        tmiUpdate.trust = {
          level: parsed.tmi_update.trust.level as any,
          reason: parsed.tmi_update.trust.reason || ''
        };
        console.log('[ManaSim V3] TMI 更新 trust:', parsed.tmi_update.trust.level);
      }
      
      if (parsed.tmi_update?.mindset?.level && typeof parsed.tmi_update.mindset.level === 'string') {
        tmiUpdate.mindset = {
          level: parsed.tmi_update.mindset.level as any,
          reason: parsed.tmi_update.mindset.reason || ''
        };
        console.log('[ManaSim V3] TMI 更新 mindset:', parsed.tmi_update.mindset.level);
      }
      
      if (parsed.tmi_update?.interest?.level && typeof parsed.tmi_update.interest.level === 'string') {
        tmiUpdate.interest = {
          level: parsed.tmi_update.interest.level as any,
          reason: parsed.tmi_update.interest.reason || ''
        };
        console.log('[ManaSim V3] TMI 更新 interest:', parsed.tmi_update.interest.level);
      }

      // posture 不再由 TMI 输出，使用占位符，后续由 Manager 输出覆盖
      return {
        tmi_update: tmiUpdate,
        posture: 'polite_wall',  // 占位符，会被 Manager 输出覆盖
        reasoning: parsed.reasoning || ''
      };
    } catch {
      console.warn('[ManaSim V3] TMI 行为驱动 JSON 解析失败');
      return {
        tmi_update: {},
        posture: 'polite_wall',
        reasoning: '解析失败'
      };
    }
  }

  /**
   * 异步运行信息提取器（完成后缓存结果供前端轮询）
   */
  private runInfoExtractorAsync(
    dialogHistory: string,
    historyInfo: string[],
    model: string,
    conversationId?: string
  ): void {
    // 异步执行，不等待结果
    // 标记信息提取器正在运行（需要从 controller 导入）
    const { setInfoExtractorRunning } = require('../controllers/manasimController');
    if (conversationId) {
      setInfoExtractorRunning(conversationId, true);
    }
    
    this.runInfoExtractor(dialogHistory, historyInfo, model, conversationId)
      .then(result => {
        console.log('[ManaSim V3] 信息提取器后台完成，耗时:', result.durationMs, 'ms');
        console.log('[ManaSim V3] 信息提取器结果:', JSON.stringify(result.output));
        // 将结果放入缓存，供前端轮询
        if (conversationId) {
          this.infoExtractorCache.set(conversationId, result.output);
          console.log('[ManaSim V3] 信息提取结果已缓存，conversationId:', conversationId);
        }
      })
      .catch(error => {
        console.error('[ManaSim V3] 信息提取器后台执行失败:', error);
      });
  }

  /**
   * V3 更新 TMI 状态
   * @param currentState 当前状态
   * @param tmiBehaviorOutput TMI 行为驱动输出
   * @param managerPosture Manager 输出的姿态模式（可选，会覆盖 TMI 输出）
   * @param posturePatterns 场景 TMIP 的姿态定义（用于获取 behavior_guide）
   */
  updateTMIStateV3(
    currentState: ManasimTMIState,
    tmiBehaviorOutput: TMIBehaviorDriverOutput,
    managerPosture?: PosturePattern,
    posturePatterns?: { patterns?: Array<{ name: string; behavior_guide: string }> }
  ): ManasimTMIState {
    const update = tmiBehaviorOutput.tmi_update;
    const finalPosture = managerPosture || tmiBehaviorOutput.posture;
    
    return {
      trust: update.trust 
        ? { level: update.trust.level, reason: update.trust.reason }
        : currentState.trust,
      mindset: update.mindset
        ? { level: update.mindset.level, reason: update.mindset.reason }
        : currentState.mindset,
      interest: update.interest
        ? { level: update.interest.level, reason: update.interest.reason }
        : currentState.interest,
      current_posture: {
        pattern: finalPosture,
        behavior_guide: this.getBehaviorGuide(finalPosture, posturePatterns)
      },
      history_info: currentState.history_info  // 信息由异步任务更新
    };
  }

  /**
   * 从 Manager 输出中提取 posture
   * Manager 输出格式: [posture_pattern]\n内容
   * 支持场景特化的姿态名（如 wait_and_see, testing_thoughts 等）
   */
  extractPostureFromManagerOutput(
    content: string,
    validPatterns?: string[]  // 可选：场景允许的姿态列表
  ): { posture: PosturePattern; cleanContent: string } {
    // 默认的有效姿态（老系统）
    const defaultPatterns = ['polite_wall', 'the_trap', 'the_haggle', 'active_ownership'];
    const allValidPatterns = validPatterns && validPatterns.length > 0 
      ? [...validPatterns, ...defaultPatterns]  // 合并场景特化和默认
      : defaultPatterns;
    
    // 匹配第一行的 [xxx]，xxx 为任意英文字母/数字/下划线
    const match = content.match(/^\s*\[(\w+)\]\s*\n?([\s\S]*)/);
    
    if (match && match[1]) {
      const extractedPosture = match[1];
      // 检查是否是有效姿态
      if (allValidPatterns.includes(extractedPosture)) {
        return {
          posture: extractedPosture as PosturePattern,
          cleanContent: match[2]?.trim() || ''
        };
      }
      // 即使不在预定义列表中，也接受（支持动态姿态）
      console.log(`[ManaSim] 提取到未预定义的姿态: ${extractedPosture}，将使用`);
      return {
        posture: extractedPosture as PosturePattern,
        cleanContent: match[2]?.trim() || ''
      };
    }
    
    // 没有匹配到，返回默认值
    return {
      posture: 'polite_wall',
      cleanContent: content.trim()
    };
  }

  // =====================================================
  // 数值式 TMI 相关方法
  // =====================================================

  /**
   * 运行数值式 TMI 行为驱动（更新 TMI 分值）
   * @param lastRoundReasons - 上一轮 TMI 变化的原因（可选，用于参考）
   */
  async runNumericTMIBehaviorDriver(
    dialogHistory: string,
    learnerLastMessage: string,
    currentState: NumericTMIState,
    numericTmiDefinition: NumericTMIDefinition,
    model: string,
    conversationId?: string,
    partner?: ManasimPartner | null,
    scenario?: ManasimScenario | null,
    lastRoundReasons?: { trust_reason: string; mindset_reason: string; interest_reason: string },
    promptLanguage?: 'zh' | 'en'  // 🔥 新增：提示词语言
  ): Promise<{ output: NumericTMIBehaviorDriverOutput; durationMs: number }> {
    const startTime = Date.now();

    try {
      const prompt = await manasimPromptService.getPromptByType('tmi_behavior_driver_numeric', promptLanguage);
      
      // 当前数值式 TMI 状态
      const currentNumericTMIStateStr = JSON.stringify({
        trust: currentState.trust,
        mindset: currentState.mindset,
        interest: currentState.interest
      }, null, 2);

      // 数值式 TMI 定义（包括加减分方向、满分/1分标准）
      const numericTmiDefinitionStr = JSON.stringify({
        trust: {
          initial_score: numericTmiDefinition.trust.initial_score,
          increase_direction: numericTmiDefinition.trust.increase_direction,
          decrease_direction: numericTmiDefinition.trust.decrease_direction,
          score_5_criteria: numericTmiDefinition.trust.score_5_criteria,
          score_1_criteria: numericTmiDefinition.trust.score_1_criteria
        },
        mindset: {
          initial_score: numericTmiDefinition.mindset.initial_score,
          increase_direction: numericTmiDefinition.mindset.increase_direction,
          decrease_direction: numericTmiDefinition.mindset.decrease_direction,
          score_5_criteria: numericTmiDefinition.mindset.score_5_criteria,
          score_1_criteria: numericTmiDefinition.mindset.score_1_criteria
        },
        interest: {
          initial_score: numericTmiDefinition.interest.initial_score,
          increase_direction: numericTmiDefinition.interest.increase_direction,
          decrease_direction: numericTmiDefinition.interest.decrease_direction,
          score_5_criteria: numericTmiDefinition.interest.score_5_criteria,
          score_1_criteria: numericTmiDefinition.interest.score_1_criteria
        }
      }, null, 2);

      // 构建所有变量
      const allVariables: Record<string, string> = {
        // 核心数值式 TMI 变量（JSON 格式，用于兼容）
        current_numeric_tmi_state: currentNumericTMIStateStr,
        numeric_tmi_definition: numericTmiDefinitionStr,
        dialog_history: dialogHistory,
        learner_last_message: learnerLastMessage,
        
        // 🔥 数值式 TMI 细粒度变量 - Trust
        trust_score: String(currentState.trust),
        trust_definition: numericTmiDefinition.trust.definition || '',
        trust_increase_direction: numericTmiDefinition.trust.increase_direction || '',
        trust_decrease_direction: numericTmiDefinition.trust.decrease_direction || '',
        trust_score_5_criteria: numericTmiDefinition.trust.score_5_criteria || '',
        trust_score_1_criteria: numericTmiDefinition.trust.score_1_criteria || '',
        
        // 🔥 数值式 TMI 细粒度变量 - Mindset
        mindset_score: String(currentState.mindset),
        mindset_definition: numericTmiDefinition.mindset.definition || '',
        mindset_increase_direction: numericTmiDefinition.mindset.increase_direction || '',
        mindset_decrease_direction: numericTmiDefinition.mindset.decrease_direction || '',
        mindset_score_5_criteria: numericTmiDefinition.mindset.score_5_criteria || '',
        mindset_score_1_criteria: numericTmiDefinition.mindset.score_1_criteria || '',
        
        // 🔥 数值式 TMI 细粒度变量 - Interest
        interest_score: String(currentState.interest),
        interest_definition: numericTmiDefinition.interest.definition || '',
        interest_increase_direction: numericTmiDefinition.interest.increase_direction || '',
        interest_decrease_direction: numericTmiDefinition.interest.decrease_direction || '',
        interest_score_5_criteria: numericTmiDefinition.interest.score_5_criteria || '',
        interest_score_1_criteria: numericTmiDefinition.interest.score_1_criteria || '',
        
        // 🔥 上一轮 TMI 变化的原因（供参考）
        // 提供两套变量名：带 last_ 前缀和不带，兼容不同写法
        last_trust_reason: lastRoundReasons?.trust_reason || '',
        last_mindset_reason: lastRoundReasons?.mindset_reason || '',
        last_interest_reason: lastRoundReasons?.interest_reason || '',
        trust_reason: lastRoundReasons?.trust_reason || '',
        mindset_reason: lastRoundReasons?.mindset_reason || '',
        interest_reason: lastRoundReasons?.interest_reason || '',
        
        // 场景信息
        task_title: scenario?.task_title || '',
        scenario_background: scenario?.background || '',
        background: scenario?.background || '',
        background_thirdperson: scenario?.background_thirdperson || '',
        learner_goal: scenario?.learner_goal || '',
        key_strategies: scenario?.key_strategies || '',
        key_points: scenario?.key_points || '',
        ai_partner_intro: scenario?.ai_partner_intro || '',
        // 角色信息
        name: partner?.name || '',
        age: String(partner?.age || ''),
        position: partner?.position || '',
        bio: partner?.bio || '',
        hidden_info: partner?.hidden_info || '',
        career_length: partner?.career_length || '',
        tenure: partner?.tenure || '',
        verbal_language_styles: partner?.verbal_language_styles || '',
        non_verbal_language_styles: partner?.non_verbal_language_styles || '',
        first_line: partner?.first_line || '',
      };

      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, allVariables);

      const { content, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, learnerLastMessage);
      const output = this.parseNumericTMIBehaviorDriverResponse(content, currentState);
      const durationMs = Date.now() - startTime;
      const isParsingSuccessful = output.reasoning !== '解析失败';

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: learnerLastMessage,
        aiRawOutput: content,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : '数值式 TMI 行为驱动 JSON 解析失败',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_numeric_tmi_behavior_driver',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,
        apiResponseFull: completion
      });

      return { output, durationMs };
    } catch (error) {
      console.error('[ManaSim Numeric] TMI 行为驱动调用失败:', error);
      return {
        output: {
          tmi_update: {
            trust: { score: currentState.trust, reason: '调用失败' },
            mindset: { score: currentState.mindset, reason: '调用失败' },
            interest: { score: currentState.interest, reason: '调用失败' }
          },
          new_tmi_state: currentState,
          reasoning: '调用失败'
        },
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 解析数值式 TMI 行为驱动响应
   * 支持两种格式：
   * 1. 嵌套格式: { tmi_update: { trust: { score, reason }, ... }, reasoning }
   * 2. 扁平格式: { trust, trust_reason, mindset, mindset_reason, ... }
   * 
   * 注意：现在是直接替换模式，LLM 输出目标分数（1-5），不再是变化量
   */
  parseNumericTMIBehaviorDriverResponse(rawResponse: string, currentState: NumericTMIState): NumericTMIBehaviorDriverOutput {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);

      // 限制分数在 1-5 范围内
      const clampScore = (score: number, fallback: number): number => {
        const num = Number(score);
        if (isNaN(num)) return fallback;
        return Math.max(1, Math.min(5, Math.round(num)));
      };

      let trustScore: number;
      let mindsetScore: number;
      let interestScore: number;
      let trustReason: string;
      let mindsetReason: string;
      let interestReason: string;
      let reasoning: string;

      // 检测是嵌套格式还是扁平格式
      if (parsed.tmi_update) {
        // 嵌套格式
        const tmiUpdate = parsed.tmi_update;
        trustScore = clampScore(tmiUpdate.trust?.score, currentState.trust);
        mindsetScore = clampScore(tmiUpdate.mindset?.score, currentState.mindset);
        interestScore = clampScore(tmiUpdate.interest?.score, currentState.interest);
        trustReason = tmiUpdate.trust?.reason || '';
        mindsetReason = tmiUpdate.mindset?.reason || '';
        interestReason = tmiUpdate.interest?.reason || '';
        reasoning = parsed.reasoning || '';
      } else {
        // 扁平格式 (LLM 常用返回格式)
        trustScore = clampScore(parsed.trust, currentState.trust);
        mindsetScore = clampScore(parsed.mindset, currentState.mindset);
        interestScore = clampScore(parsed.interest, currentState.interest);
        trustReason = parsed.trust_reason || '';
        mindsetReason = parsed.mindset_reason || '';
        interestReason = parsed.interest_reason || '';
        reasoning = parsed.reasoning || `T:${trustScore} M:${mindsetScore} I:${interestScore}`;
      }

      const newTmiState: NumericTMIState = {
        trust: trustScore,
        mindset: mindsetScore,
        interest: interestScore
      };

      console.log(`[ManaSim Numeric] TMI 直接替换: T:${trustScore} M:${mindsetScore} I:${interestScore}`);

      return {
        tmi_update: {
          trust: { score: trustScore, reason: trustReason },
          mindset: { score: mindsetScore, reason: mindsetReason },
          interest: { score: interestScore, reason: interestReason }
        },
        new_tmi_state: newTmiState,
        reasoning
      };
    } catch (error) {
      console.error('[ManaSim Numeric] 解析 TMI 行为驱动响应失败:', error);
      return {
        tmi_update: {
          trust: { score: currentState.trust, reason: '解析失败' },
          mindset: { score: currentState.mindset, reason: '解析失败' },
          interest: { score: currentState.interest, reason: '解析失败' }
        },
        new_tmi_state: currentState,
        reasoning: '解析失败'
      };
    }
  }

  // ============================================================================
  // Nudger：检测 AI 下属回复方向是否偏离
  // ============================================================================

  /**
   * 运行 Nudger
   * 
   * 基于场景和当前对话，检测 AI 下属接下来的回复是否可能偏离合理方向。
   * 如果检测到问题，返回一段提醒文本供 Manager 参考。
   * 
   * 设计为不阻塞主流程：出错时返回空提醒，不影响对话继续。
   */
  async runNudger(
    dialogHistory: string,
    learnerLastMessage: string,
    currentState: NumericTMIState,
    numericTmiDefinition: NumericTMIDefinition,
    model: string,
    conversationId?: string,
    partner?: ManasimPartner | null,
    scenario?: ManasimScenario | null,
    promptLanguage?: 'zh' | 'en'
  ): Promise<{ output: NudgerOutput; durationMs: number }> {
    const startTime = Date.now();

    try {
      const prompt = await manasimPromptService.getPromptByType('nudger', promptLanguage);

      const allVariables: Record<string, string> = {
        dialog_history: dialogHistory,
        learner_last_message: learnerLastMessage,
        // TMI 当前分数
        trust_score: String(currentState.trust),
        mindset_score: String(currentState.mindset),
        interest_score: String(currentState.interest),
        // TMI 定义
        trust_definition: numericTmiDefinition.trust.definition || '',
        trust_increase_direction: numericTmiDefinition.trust.increase_direction || '',
        trust_decrease_direction: numericTmiDefinition.trust.decrease_direction || '',
        mindset_definition: numericTmiDefinition.mindset.definition || '',
        mindset_increase_direction: numericTmiDefinition.mindset.increase_direction || '',
        mindset_decrease_direction: numericTmiDefinition.mindset.decrease_direction || '',
        interest_definition: numericTmiDefinition.interest.definition || '',
        interest_increase_direction: numericTmiDefinition.interest.increase_direction || '',
        interest_decrease_direction: numericTmiDefinition.interest.decrease_direction || '',
        // 场景信息
        task_title: scenario?.task_title || '',
        scenario_background: scenario?.background || '',
        background: scenario?.background || '',
        background_thirdperson: scenario?.background_thirdperson || '',
        learner_goal: scenario?.learner_goal || '',
        ai_partner_intro: scenario?.ai_partner_intro || '',
        // 角色信息
        name: partner?.name || '',
        position: partner?.position || '',
        bio: partner?.bio || '',
        hidden_info: partner?.hidden_info || '',
      };

      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, allVariables);
      const { content, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, learnerLastMessage);
      const output = this.parseNudgerResponse(content);
      const durationMs = Date.now() - startTime;
      const isParsingSuccessful = output.reasoning !== '解析失败';

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: learnerLastMessage,
        aiRawOutput: content,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : 'Nudger JSON 解析失败',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_nudger',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,
        apiResponseFull: completion
      });

      console.log(`[Nudger] 完成, 耗时: ${durationMs}ms, 检测到问题: ${output.has_issue}`);
      return { output, durationMs };
    } catch (error) {
      console.error('[Nudger] 调用失败:', error);
      // 不阻塞主流程，返回空提醒
      return {
        output: { has_issue: false, reminder: '', reasoning: '调用失败' },
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 解析 Nudger 响应
   * 
   * 期望 JSON 格式:
   * { "has_issue": true/false, "reminder": "提醒内容", "reasoning": "分析过程" }
   * 
   * 解析失败时返回无问题（不阻塞主流程）。
   */
  parseNudgerResponse(rawResponse: string): NudgerOutput {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);
      return {
        has_issue: Boolean(parsed.has_issue),
        reminder: parsed.reminder || '',
        reasoning: parsed.reasoning || ''
      };
    } catch {
      console.warn('[Nudger] JSON 解析失败，返回空提醒');
      return { has_issue: false, reminder: '', reasoning: '解析失败' };
    }
  }
}

export const manasimFacilitatorService = new ManasimFacilitatorService();



