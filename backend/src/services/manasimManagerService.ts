/**
 * ManaSim Manager 服务
 * 
 * 负责生成 Manager（下属角色）的回复
 * 根据认知状态和触发的反应模式生成回复
 */

import { openaiService } from './openaiService';
import { manasimPromptService } from './manasimPromptService';
import { auditService } from './auditService';
import {
  ManagerInputVariables,
  ManagerOutput,
  ManasimPartner,
  ManasimScenario,
  ManasimCognitiveState,
  // V2 类型
  ManasimTMIState,
  ManagerV2Output,
  // V3 类型
  ManagerV3Output,
  // 数值式 TMI 类型
  NumericTMIState,
  NumericTMIDefinition
} from '../types/manasim';

class ManasimManagerService {
  /**
   * 生成 Manager 回复
   */
  async generateReply(
    partner: ManasimPartner,
    cognitiveState: ManasimCognitiveState,
    dialogHistory: string,
    model: string,
    conversationId?: string,
    scenario?: ManasimScenario | null
  ): Promise<{ output: ManagerOutput; rawResponse: string; durationMs: number }> {
    const startTime = Date.now();

    try {
      // 构建输入变量（旧方法，保持兼容）
      const inputVars = this.buildManagerInputVariables(partner, cognitiveState, dialogHistory);
      // 构建所有可用变量（新方法）
      const allVars = this.buildAllPromptVariables(partner, scenario, null, dialogHistory);

      // 获取并渲染提示词（合并旧变量和新的全量变量）
      const prompt = await manasimPromptService.getPromptByType('manager');
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
        ...allVars,  // 所有场景和角色变量
        // 覆盖特定于 V1 的变量
        cognitive_state: inputVars.cognitive_state,
        triggered_reaction: inputVars.triggered_reaction || '无特定触发反应'
      });

      // 调用 AI
      const { content: rawResponse, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, dialogHistory);
      const output = this.parseManagerResponse(rawResponse);
      const durationMs = Date.now() - startTime;

      // 判断解析是否成功（检查是否有实际内容）
      const isParsingSuccessful = output.content.length > 0;

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: dialogHistory,
        aiRawOutput: rawResponse,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : 'Manager 输出内容为空',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_manager',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,      // 完整的 LLM API 请求
        apiResponseFull: completion   // 完整的 LLM API 响应
      });

      return {
        output,
        rawResponse,
        durationMs
      };
    } catch (error) {
      console.error('[ManaSim] Manager 调用失败:', error);
      return {
        output: {
          strategy: '默认回复',
          content: '嗯，我知道了。',
          emotional_state_update: ''
        },
        rawResponse: '',
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 构建 Manager 输入变量
   */
  buildManagerInputVariables(
    partner: ManasimPartner,
    cognitiveState: ManasimCognitiveState,
    dialogHistory: string
  ): ManagerInputVariables {
    return {
      name: partner.name,
      age: partner.age,
      position: partner.position,
      career_length: partner.career_length || '',
      tenure: partner.tenure || '',
      bio: partner.bio,
      hidden_info: partner.hidden_info,
      verbal_language_styles: partner.verbal_language_styles,
      non_verbal_language_styles: partner.non_verbal_language_styles,
      dialog_history: dialogHistory,
      cognitive_state: JSON.stringify(cognitiveState, null, 2),
      triggered_reaction: cognitiveState.triggered_behavior
        ? `${cognitiveState.triggered_behavior.kb_name}（${cognitiveState.triggered_behavior.level || '负向'}）：${cognitiveState.triggered_behavior.reaction}`
        : null
    };
  }

  /**
   * 构建所有可用于提示词渲染的变量
   * 这是一个统一的方法，确保所有场景和角色字段都可以在任何提示词中使用
   */
  buildAllPromptVariables(
    partner: ManasimPartner,
    scenario?: ManasimScenario | null,
    tmiState?: ManasimTMIState | null,
    dialogHistory?: string,
    posturePatterns?: string
  ): Record<string, string> {
    // 角色信息 - 所有字段
    const partnerVars: Record<string, string> = {
      name: partner.name || '',
      age: String(partner.age || ''),
      position: partner.position || '',
      career_length: partner.career_length || '',
      tenure: partner.tenure || '',
      bio: partner.bio || '',
      hidden_info: partner.hidden_info || '',
      verbal_language_styles: partner.verbal_language_styles || '',
      non_verbal_language_styles: partner.non_verbal_language_styles || '',
      first_line: partner.first_line || '',
      key_behaviours: JSON.stringify(partner.key_behaviours || [], null, 2),
      negative_behaviours: JSON.stringify(partner.negative_behaviours || [], null, 2),
      initial_status: JSON.stringify(partner.initial_status || {}, null, 2),
      initial_emotional_state: (partner.initial_status as any)?.emotional_state || '',
      // 别名（用于兼容不同提示词）
      partner_name: partner.name || '',
      partner_position: partner.position || '',
      partner_bio: partner.bio || '',
    };

    // 场景信息 - 所有字段
    const scenarioVars: Record<string, string> = scenario ? {
      task_title: scenario.task_title || '',
      scenario_background: scenario.background || '',
      background: scenario.background || '',
      background_thirdperson: scenario.background_thirdperson || '',
      learner_goal: scenario.learner_goal || '',
      key_strategies: scenario.key_strategies || '',
      key_points: scenario.key_points || '',
      ai_partner_intro: scenario.ai_partner_intro || '',
    } : {
      task_title: '',
      scenario_background: '',
      background: '',
      background_thirdperson: '',
      learner_goal: '',
      key_strategies: '',
      key_points: '',
      ai_partner_intro: '',
    };

    // TMI 状态信息
    const tmiVars: Record<string, string> = tmiState ? {
      current_tmi_state: JSON.stringify({
        trust: tmiState.trust,
        mindset: tmiState.mindset,
        interest: tmiState.interest
      }, null, 2),
      current_posture: tmiState.current_posture?.pattern || '',
      behavior_guide: tmiState.current_posture?.behavior_guide || '',
      history_info: Array.isArray(tmiState.history_info) ? tmiState.history_info.join('\n') : (tmiState.history_info || ''),
    } : {
      current_tmi_state: '',
      current_posture: '',
      behavior_guide: '',
      history_info: '',
    };

    // 对话历史
    const dialogVars: Record<string, string> = {
      dialog_history: dialogHistory || '',
    };

    // 姿态模式
    const postureVars: Record<string, string> = {
      available_postures: posturePatterns || this.getDefaultPosturePatterns(),
    };

    // 合并所有变量
    return {
      ...partnerVars,
      ...scenarioVars,
      ...tmiVars,
      ...dialogVars,
      ...postureVars,
    };
  }

  /**
   * 解析 Manager 响应
   */
  parseManagerResponse(rawResponse: string): ManagerOutput {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);
      return {
        strategy: parsed.strategy || '',
        content: parsed.content || '',
        emotional_state_update: parsed.emotional_state_update || ''
      };
    } catch {
      // JSON 解析失败，将原始响应作为内容返回
      console.warn('[ManaSim] Manager JSON 解析失败，使用原始响应');
      return {
        strategy: '',
        content: rawResponse.trim(),
        emotional_state_update: ''
      };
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
   * 调用 AI（带完整返回）
   * @param userMessage 本轮用户（学员）发言，作为 user message 传入
   */
  private async callAIWithCompletion(model: string, systemPrompt: string, userMessage: string): Promise<{ content: string; completion: any; request: any }> {
    const client = openaiService.getClient(model);
    const temperature = model.includes('gpt-5') ? 1 : 0.5;  // Manager 需要更多创造性

    const request = {
      model,
      messages: [
        { role: 'system' as const, content: systemPrompt },
        { role: 'user' as const, content: userMessage }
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

  // ============================================================================
  // V2 TMI 状态模型方法
  // ============================================================================

  /**
   * V2: 生成 Manager 回复（使用 TMI 状态模型）
   */
  async generateReplyV2(
    partner: ManasimPartner,
    tmiState: ManasimTMIState,
    dialogHistory: string,
    model: string,
    conversationId?: string,
    scenario?: ManasimScenario | null
  ): Promise<{ output: ManagerV2Output; rawResponse: string; durationMs: number }> {
    const startTime = Date.now();

    try {
      // 构建所有可用变量
      const allVars = this.buildAllPromptVariables(partner, scenario, tmiState, dialogHistory);

      // 获取并渲染 V2 提示词
      const prompt = await manasimPromptService.getPromptByType('manager_v2');
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, allVars);

      // 调用 AI
      const { content: rawResponse, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, dialogHistory);
      const output = this.parseManagerV2Response(rawResponse);
      const durationMs = Date.now() - startTime;

      // 判断解析是否成功
      const isParsingSuccessful = output.content.length > 0;

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: dialogHistory,
        aiRawOutput: rawResponse,
        aiParsedOutput: JSON.stringify(output),
        modelUsed: model,
        isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : 'Manager V2 输出内容为空',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_manager_v2',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,      // 完整的 LLM API 请求
        apiResponseFull: completion   // 完整的 LLM API 响应
      });

      return {
        output,
        rawResponse,
        durationMs
      };
    } catch (error) {
      console.error('[ManaSim V2] Manager V2 调用失败:', error);
      return {
        output: {
          strategy: '默认回复',
          content: '嗯，我知道了。',
          emotional_state: '平静'
        },
        rawResponse: '',
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 解析 Manager V2 响应
   */
  parseManagerV2Response(rawResponse: string): ManagerV2Output {
    try {
      const jsonStr = this.extractJsonFromResponse(rawResponse);
      const parsed = JSON.parse(jsonStr);
      return {
        strategy: parsed.strategy || '',
        content: parsed.content || '',
        emotional_state: parsed.emotional_state || '平静'
      };
    } catch {
      console.warn('[ManaSim V2] Manager V2 JSON 解析失败，使用原始响应');
      return {
        strategy: '',
        content: rawResponse.trim(),
        emotional_state: '平静'
      };
    }
  }

  // ============================================================================
  // V3：直接输出回复
  // ============================================================================

  /**
   * V3 流式生成回复（返回生成器和提示词信息，用于审计）
   */
  async prepareV3Stream(
    partner: ManasimPartner,
    tmiState: ManasimTMIState,
    dialogHistory: string,
    model: string,
    posturePatterns?: string,  // 场景特化的姿态模式定义
    scenario?: ManasimScenario | null,
    userMessage?: string  // 本轮用户（学员）发言
  ): Promise<{
    stream: AsyncGenerator<string, void, unknown>;
    promptInfo: { id: string; name: string; renderedPrompt: string; userMessage: string };
  }> {
    // 构建所有可用变量
    const allVars = this.buildAllPromptVariables(partner, scenario, tmiState, dialogHistory, posturePatterns);

    // 获取并渲染 V3 提示词
    const prompt = await manasimPromptService.getPromptByType('manager_v3');
    const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, allVars);
    
    // user message 是本轮用户发言
    const actualUserMessage = userMessage || '请根据以上对话生成回复';

    // 创建流式生成器
    async function* streamGenerator(): AsyncGenerator<string, void, unknown> {
      console.log('[Manager V3 Stream] 开始流式生成，模型:', model);
      let chunkCount = 0;
      for await (const chunk of openaiService.chatStream(model, renderedPrompt, actualUserMessage)) {
        chunkCount++;
        console.log(`[Manager V3 Stream] chunk #${chunkCount}:`, chunk.substring(0, 20));
        yield chunk;
      }
      console.log(`[Manager V3 Stream] 流式生成完成，共 ${chunkCount} 个 chunk`);
    }

    return {
      stream: streamGenerator(),
      promptInfo: {
        id: prompt.id,
        name: prompt.name,
        renderedPrompt,
        userMessage: actualUserMessage  // 本轮用户发言
      }
    };
  }

  /**
   * V3 流式生成回复（简化版，兼容旧调用）
   */
  async *generateReplyV3Stream(
    partner: ManasimPartner,
    tmiState: ManasimTMIState,
    dialogHistory: string,
    model: string,
    posturePatterns?: string,
    scenario?: ManasimScenario | null
  ): AsyncGenerator<string, void, unknown> {
    const { stream } = await this.prepareV3Stream(partner, tmiState, dialogHistory, model, posturePatterns, scenario);
    yield* stream;
  }

  /**
   * 获取默认的姿态模式定义（用于没有 TMIP 的场景）
   */
  private getDefaultPosturePatterns(): string {
    return `## 可用姿态模式

### 1. polite_wall (礼貌墙)
触发条件：Trust 低 或 Mindset 低
行为指导：语气客气但坚决。使用"忙"等理由推脱。

### 2. the_trap (设套)
触发条件：表面配合，实则设套
行为指导：表面答应但不主动。把皮球踢回给领导。

### 3. the_haggle (讨价还价)
触发条件：Interest 摇摆
行为指导：开始吐苦水，谈具体困难。试探支持力度。

### 4. active_ownership (主动担当)
触发条件：Trust/Mindset/Interest 都高
行为指导：主动提出方案，展现ownership。`;
  }

  /**
   * V3 生成回复 - 直接输出，无需解析 JSON
   */
  async generateReplyV3(
    partner: ManasimPartner,
    tmiState: ManasimTMIState,
    dialogHistory: string,
    model: string,
    conversationId?: string,
    posturePatterns?: string,  // 场景特化的姿态模式定义
    scenario?: ManasimScenario | null,
    userMessage?: string  // 本轮用户（学员）发言
  ): Promise<{ output: ManagerV3Output; rawResponse: string; durationMs: number }> {
    const startTime = Date.now();

    try {
      // 构建所有可用变量
      const allVars = this.buildAllPromptVariables(partner, scenario, tmiState, dialogHistory, posturePatterns);

      // 获取并渲染 V3 提示词
      const prompt = await manasimPromptService.getPromptByType('manager_v3');
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, allVars);

      // 调用 AI - user message 是本轮用户发言，而不是整个对话历史
      const { content: rawResponse, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, userMessage || '请根据以上对话生成回复');
      
      // V3: 直接使用原始输出作为回复内容
      const content = rawResponse.trim();
      const output: ManagerV3Output = { content };
      const durationMs = Date.now() - startTime;

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: userMessage || '请根据以上对话生成回复',  // 本轮用户发言
        aiRawOutput: rawResponse,
        aiParsedOutput: content,
        modelUsed: model,
        isParsingSuccessful: content.length > 0,
        parsingError: content.length > 0 ? undefined : 'Manager V3 输出内容为空',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_manager_v3',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,      // 完整的 LLM API 请求
        apiResponseFull: completion   // 完整的 LLM API 响应
      });

      return {
        output,
        rawResponse,
        durationMs
      };
    } catch (error) {
      console.error('[ManaSim V3] Manager V3 调用失败:', error);
      return {
        output: { content: '嗯，我知道了。' },
        rawResponse: '',
        durationMs: Date.now() - startTime
      };
    }
  }

  // =====================================================
  // 数值式 TMI 相关方法
  // =====================================================

  /**
   * 数值式 TMI 模式 - 生成下属回复
   */
  async generateReplyNumeric(
    partner: ManasimPartner,
    numericTmiState: NumericTMIState,
    numericTmiDefinition: NumericTMIDefinition,
    dialogHistory: string,
    model: string,
    conversationId?: string,
    scenario?: ManasimScenario | null,
    userMessage?: string
  ): Promise<{ output: ManagerV3Output; rawResponse: string; durationMs: number }> {
    const startTime = Date.now();

    try {
      // 构建数值式 TMI 状态字符串
      const currentNumericTMIStateStr = JSON.stringify({
        trust: numericTmiState.trust,
        mindset: numericTmiState.mindset,
        interest: numericTmiState.interest
      }, null, 2);

      // 构建数值式 TMI 定义字符串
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

      // 构建所有变量（包括场景和角色信息）
      const scenarioVars: Record<string, string> = {
        task_title: scenario?.task_title || '',
        scenario_background: scenario?.background || '',
        background: scenario?.background || '',
        background_thirdperson: scenario?.background_thirdperson || '',
        learner_goal: scenario?.learner_goal || '',
        key_strategies: scenario?.key_strategies || '',
        key_points: scenario?.key_points || '',
        ai_partner_intro: scenario?.ai_partner_intro || '',
      };

      const partnerVars: Record<string, string> = {
        name: partner.name,
        age: String(partner.age),
        position: partner.position,
        bio: partner.bio,
        hidden_info: partner.hidden_info || '',
        career_length: partner.career_length || '',
        tenure: partner.tenure || '',
        verbal_language_styles: partner.verbal_language_styles || '',
        non_verbal_language_styles: partner.non_verbal_language_styles || '',
        first_line: partner.first_line || '',
      };

      const allVars: Record<string, string> = {
        ...scenarioVars,
        ...partnerVars,
        current_numeric_tmi_state: currentNumericTMIStateStr,
        numeric_tmi_definition: numericTmiDefinitionStr,
        dialog_history: dialogHistory,
        
        // 🔥 数值式 TMI 细粒度变量 - Trust
        trust_score: String(numericTmiState.trust),
        trust_definition: numericTmiDefinition.trust.definition || '',
        trust_increase_direction: numericTmiDefinition.trust.increase_direction || '',
        trust_decrease_direction: numericTmiDefinition.trust.decrease_direction || '',
        trust_score_5_criteria: numericTmiDefinition.trust.score_5_criteria || '',
        trust_score_1_criteria: numericTmiDefinition.trust.score_1_criteria || '',
        
        // 🔥 数值式 TMI 细粒度变量 - Mindset
        mindset_score: String(numericTmiState.mindset),
        mindset_definition: numericTmiDefinition.mindset.definition || '',
        mindset_increase_direction: numericTmiDefinition.mindset.increase_direction || '',
        mindset_decrease_direction: numericTmiDefinition.mindset.decrease_direction || '',
        mindset_score_5_criteria: numericTmiDefinition.mindset.score_5_criteria || '',
        mindset_score_1_criteria: numericTmiDefinition.mindset.score_1_criteria || '',
        
        // 🔥 数值式 TMI 细粒度变量 - Interest
        interest_score: String(numericTmiState.interest),
        interest_definition: numericTmiDefinition.interest.definition || '',
        interest_increase_direction: numericTmiDefinition.interest.increase_direction || '',
        interest_decrease_direction: numericTmiDefinition.interest.decrease_direction || '',
        interest_score_5_criteria: numericTmiDefinition.interest.score_5_criteria || '',
        interest_score_1_criteria: numericTmiDefinition.interest.score_1_criteria || '',
      };

      // 获取并渲染数值式 Manager 提示词
      const prompt = await manasimPromptService.getPromptByType('manager_numeric');
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, allVars);

      // 调用 AI
      const { content: rawResponse, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, userMessage || '请根据以上对话生成回复');
      
      // 直接使用原始输出作为回复内容
      const content = rawResponse.trim();
      const output: ManagerV3Output = { content };
      const durationMs = Date.now() - startTime;

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: userMessage || '请根据以上对话生成回复',
        aiRawOutput: rawResponse,
        aiParsedOutput: content,
        modelUsed: model,
        isParsingSuccessful: content.length > 0,
        parsingError: content.length > 0 ? undefined : 'Manager Numeric 输出内容为空',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_manager_numeric',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,
        apiResponseFull: completion
      });

      return {
        output,
        rawResponse,
        durationMs
      };
    } catch (error) {
      console.error('[ManaSim Numeric] Manager Numeric 调用失败:', error);
      return {
        output: { content: '嗯，我知道了。' },
        rawResponse: '',
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 🔥 Eval 专用：数值式 TMI 模式 - 非流式生成下属回复（支持 TMI Reasons）
   * 
   * 与 generateReplyNumeric 的区别：
   * - 支持传入 tmiReasons 参数（与流式版本 prepareNumericStream 一致）
   * - 用于 Eval 场景的非流式调用，性能更好
   */
  async generateReplyNumericWithReasons(
    partner: ManasimPartner,
    numericTmiState: NumericTMIState,
    numericTmiDefinition: NumericTMIDefinition,
    dialogHistory: string,
    model: string,
    conversationId?: string,
    scenario?: ManasimScenario | null,
    userMessage?: string,
    tmiReasons?: { trust_reason: string; mindset_reason: string; interest_reason: string },
    promptLanguage?: 'zh' | 'en',  // 🔥 提示词语言
    nudgerReminder?: string         // 🔥 Nudger 提醒
  ): Promise<{ output: ManagerV3Output; rawResponse: string; durationMs: number }> {
    const startTime = Date.now();

    try {
      // 构建数值式 TMI 状态字符串
      const currentNumericTMIStateStr = JSON.stringify({
        trust: numericTmiState.trust,
        mindset: numericTmiState.mindset,
        interest: numericTmiState.interest
      }, null, 2);

      // 构建数值式 TMI 定义字符串
      const numericTmiDefinitionStr = JSON.stringify({
        trust: numericTmiDefinition.trust,
        mindset: numericTmiDefinition.mindset,
        interest: numericTmiDefinition.interest
      }, null, 2);

      // 构建所有变量（包括场景和角色信息）
      const scenarioVars: Record<string, string> = {
        task_title: scenario?.task_title || '',
        scenario_background: scenario?.background || '',
        background: scenario?.background || '',
        background_thirdperson: scenario?.background_thirdperson || '',
        learner_goal: scenario?.learner_goal || '',
        key_strategies: scenario?.key_strategies || '',
        key_points: scenario?.key_points || '',
        ai_partner_intro: scenario?.ai_partner_intro || '',
      };

      const partnerVars: Record<string, string> = {
        name: partner.name,
        age: String(partner.age),
        position: partner.position,
        bio: partner.bio,
        hidden_info: partner.hidden_info || '',
        career_length: partner.career_length || '',
        tenure: partner.tenure || '',
        verbal_language_styles: partner.verbal_language_styles || '',
        non_verbal_language_styles: partner.non_verbal_language_styles || '',
        first_line: partner.first_line || '',
      };

      const allVars: Record<string, string> = {
        ...scenarioVars,
        ...partnerVars,
        current_numeric_tmi_state: currentNumericTMIStateStr,
        numeric_tmi_definition: numericTmiDefinitionStr,
        dialog_history: dialogHistory,
        
        // 数值式 TMI 细粒度变量 - Trust
        trust_score: String(numericTmiState.trust),
        trust_definition: numericTmiDefinition.trust.definition || '',
        trust_increase_direction: numericTmiDefinition.trust.increase_direction || '',
        trust_decrease_direction: numericTmiDefinition.trust.decrease_direction || '',
        trust_score_5_criteria: numericTmiDefinition.trust.score_5_criteria || '',
        trust_score_1_criteria: numericTmiDefinition.trust.score_1_criteria || '',
        
        // 数值式 TMI 细粒度变量 - Mindset
        mindset_score: String(numericTmiState.mindset),
        mindset_definition: numericTmiDefinition.mindset.definition || '',
        mindset_increase_direction: numericTmiDefinition.mindset.increase_direction || '',
        mindset_decrease_direction: numericTmiDefinition.mindset.decrease_direction || '',
        mindset_score_5_criteria: numericTmiDefinition.mindset.score_5_criteria || '',
        mindset_score_1_criteria: numericTmiDefinition.mindset.score_1_criteria || '',
        
        // 数值式 TMI 细粒度变量 - Interest
        interest_score: String(numericTmiState.interest),
        interest_definition: numericTmiDefinition.interest.definition || '',
        interest_increase_direction: numericTmiDefinition.interest.increase_direction || '',
        interest_decrease_direction: numericTmiDefinition.interest.decrease_direction || '',
        interest_score_5_criteria: numericTmiDefinition.interest.score_5_criteria || '',
        interest_score_1_criteria: numericTmiDefinition.interest.score_1_criteria || '',
        
        // 🔥 本轮 TMI 变化的原因（与流式版本一致）
        trust_reason: tmiReasons?.trust_reason || '',
        mindset_reason: tmiReasons?.mindset_reason || '',
        interest_reason: tmiReasons?.interest_reason || '',

        // 🔥 Nudger 提醒（与流式版本一致）
        nudger: nudgerReminder || '',
      };

      // 获取并渲染数值式 Manager 提示词（支持多语言）
      const prompt = await manasimPromptService.getPromptByType('manager_numeric', promptLanguage);
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, allVars);
      const actualUserMessage = userMessage || (promptLanguage === 'en' ? 'Please generate a response based on the conversation above.' : '请根据以上对话生成回复');

      // 🔥 非流式调用 AI
      const { content: rawResponse, completion, request } = await this.callAIWithCompletion(model, renderedPrompt, actualUserMessage);
      
      const content = rawResponse.trim();
      const output: ManagerV3Output = { content };
      const durationMs = Date.now() - startTime;

      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: actualUserMessage,
        aiRawOutput: rawResponse,
        aiParsedOutput: content,
        modelUsed: model,
        isParsingSuccessful: content.length > 0,
        parsingError: content.length > 0 ? undefined : 'Manager Numeric NonStream 输出内容为空',
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_manager_numeric',  // 使用相同的 callType 以便统计
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,
        apiResponseFull: completion
      });

      console.log(`[ManaSim Numeric NonStream] Manager 完成，耗时: ${durationMs}ms`);

      return {
        output,
        rawResponse,
        durationMs
      };
    } catch (error) {
      console.error('[ManaSim Numeric NonStream] Manager 调用失败:', error);
      return {
        output: { content: '嗯，我知道了。' },
        rawResponse: '',
        durationMs: Date.now() - startTime
      };
    }
  }

  /**
   * 数值式 TMI 模式 - 准备流式生成（返回生成器和提示词信息，用于审计）
   * @param tmiReasons - 本轮 TMI 变化的原因（来自 tmi_behavior_driver_numeric 输出）
   */
  async prepareNumericStream(
    partner: ManasimPartner,
    numericTmiState: NumericTMIState,
    numericTmiDefinition: NumericTMIDefinition,
    dialogHistory: string,
    model: string,
    scenario?: ManasimScenario | null,
    userMessage?: string,
    tmiReasons?: { trust_reason: string; mindset_reason: string; interest_reason: string },
    promptLanguage?: 'zh' | 'en',  // 🔥 提示词语言
    nudgerReminder?: string         // 🔥 Nudger 提醒（空字符串 = 无提醒）
  ): Promise<{
    stream: AsyncGenerator<string, void, unknown>;
    getUsage: () => { promptTokens: number; completionTokens: number; totalTokens: number };  // 🔥 token 统计
    promptInfo: { id: string; name: string; renderedPrompt: string; userMessage: string };
  }> {
    // 构建数值式 TMI 状态字符串
    const currentNumericTMIStateStr = JSON.stringify({
      trust: numericTmiState.trust,
      mindset: numericTmiState.mindset,
      interest: numericTmiState.interest
    }, null, 2);

    // 构建数值式 TMI 定义字符串
    const numericTmiDefinitionStr = JSON.stringify({
      trust: numericTmiDefinition.trust,
      mindset: numericTmiDefinition.mindset,
      interest: numericTmiDefinition.interest
    }, null, 2);

    // 构建所有变量
    const scenarioVars: Record<string, string> = {
      task_title: scenario?.task_title || '',
      scenario_background: scenario?.background || '',
      background: scenario?.background || '',
      background_thirdperson: scenario?.background_thirdperson || '',
      learner_goal: scenario?.learner_goal || '',
      key_strategies: scenario?.key_strategies || '',
      key_points: scenario?.key_points || '',
      ai_partner_intro: scenario?.ai_partner_intro || '',
    };

    const partnerVars: Record<string, string> = {
      name: partner.name,
      age: String(partner.age),
      position: partner.position,
      bio: partner.bio,
      hidden_info: partner.hidden_info || '',
      career_length: partner.career_length || '',
      tenure: partner.tenure || '',
      verbal_language_styles: partner.verbal_language_styles || '',
      non_verbal_language_styles: partner.non_verbal_language_styles || '',
      first_line: partner.first_line || '',
    };

    const allVars: Record<string, string> = {
      ...scenarioVars,
      ...partnerVars,
      current_numeric_tmi_state: currentNumericTMIStateStr,
      numeric_tmi_definition: numericTmiDefinitionStr,
      dialog_history: dialogHistory,
      
      // 🔥 数值式 TMI 细粒度变量 - Trust
      trust_score: String(numericTmiState.trust),
      trust_definition: numericTmiDefinition.trust.definition || '',
      trust_increase_direction: numericTmiDefinition.trust.increase_direction || '',
      trust_decrease_direction: numericTmiDefinition.trust.decrease_direction || '',
      trust_score_5_criteria: numericTmiDefinition.trust.score_5_criteria || '',
      trust_score_1_criteria: numericTmiDefinition.trust.score_1_criteria || '',
      
      // 🔥 数值式 TMI 细粒度变量 - Mindset
      mindset_score: String(numericTmiState.mindset),
      mindset_definition: numericTmiDefinition.mindset.definition || '',
      mindset_increase_direction: numericTmiDefinition.mindset.increase_direction || '',
      mindset_decrease_direction: numericTmiDefinition.mindset.decrease_direction || '',
      mindset_score_5_criteria: numericTmiDefinition.mindset.score_5_criteria || '',
      mindset_score_1_criteria: numericTmiDefinition.mindset.score_1_criteria || '',
      
      // 🔥 数值式 TMI 细粒度变量 - Interest
      interest_score: String(numericTmiState.interest),
      interest_definition: numericTmiDefinition.interest.definition || '',
      interest_increase_direction: numericTmiDefinition.interest.increase_direction || '',
      interest_decrease_direction: numericTmiDefinition.interest.decrease_direction || '',
      interest_score_5_criteria: numericTmiDefinition.interest.score_5_criteria || '',
      interest_score_1_criteria: numericTmiDefinition.interest.score_1_criteria || '',
      
      // 🔥 本轮 TMI 变化的原因（来自 tmi_behavior_driver_numeric）
      trust_reason: tmiReasons?.trust_reason || '',
      mindset_reason: tmiReasons?.mindset_reason || '',
      interest_reason: tmiReasons?.interest_reason || '',
      
      // 🔥 Nudger 提醒（检测到方向偏离时注入）
      nudger: nudgerReminder || '',
    };

    // 获取并渲染数值式 Manager 提示词（支持多语言）
    const prompt = await manasimPromptService.getPromptByType('manager_numeric', promptLanguage);
    const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, allVars);

    // user message 是本轮用户发言
    const actualUserMessage = userMessage || (promptLanguage === 'en' ? 'Please generate a response based on the conversation above.' : '请根据以上对话生成回复');

    // 🔥 使用带 token 统计的流式方法
    const { stream: rawStream, getUsage } = openaiService.chatStreamWithUsage(model, renderedPrompt, actualUserMessage);

    // 包装流式生成器（添加日志）
    async function* streamGenerator(): AsyncGenerator<string, void, unknown> {
      console.log('[Manager Numeric Stream] 开始流式生成，模型:', model);
      let chunkCount = 0;
      for await (const chunk of rawStream) {
        chunkCount++;
        yield chunk;
      }
      console.log(`[Manager Numeric Stream] 流式生成完成，共 ${chunkCount} 个 chunk`);
    }

    return {
      stream: streamGenerator(),
      getUsage,  // 🔥 返回 getUsage 函数，供调用方获取 token 统计
      promptInfo: {
        id: prompt.id,
        name: prompt.name,
        renderedPrompt,
        userMessage: actualUserMessage
      }
    };
  }

  /**
   * 数值式 TMI 模式 - 流式生成下属回复（简化版，兼容旧调用）
   */
  async *generateReplyNumericStream(
    partner: ManasimPartner,
    numericTmiState: NumericTMIState,
    numericTmiDefinition: NumericTMIDefinition,
    dialogHistory: string,
    model: string,
    scenario?: ManasimScenario | null
  ): AsyncGenerator<string, void, unknown> {
    const { stream } = await this.prepareNumericStream(
      partner, numericTmiState, numericTmiDefinition, dialogHistory, model, scenario
    );
    yield* stream;
  }
}

export const manasimManagerService = new ManasimManagerService();



