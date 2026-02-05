/**
 * ManaSim 评估服务
 * 
 * 负责生成和管理对话评估报告
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { manasimPromptService } from './manasimPromptService';
import { manasimConversationService } from './manasimConversationService';
import { manasimScenarioService } from './manasimScenarioService';
import { manasimCapabilityService } from './manasimCapabilityService';
import { openaiService } from './openaiService';
import { auditService } from './auditService';
import { systemSettingsService } from './systemSettingsService';
import {
  ManasimEvaluation,
  ManasimEvaluationRow,
  SubCapabilitySnapshot,
  SubCapabilitySummary,
  EvaluationAnalysisOutput,
  ManasimMessage
} from '../types/manasim';

// 最少对话轮数（3个来回 = 6条消息）
const MIN_MESSAGE_COUNT = 6;

// 单个子能力评估最大重试次数
const MAX_RETRY_COUNT = 3;

/**
 * 单个子能力评估结果（内部使用）
 */
interface SingleSubCapabilityResult {
  subCapabilityId: string;
  subCapabilityName: string;
  success: boolean;
  scenarioAnalysis?: {
    good_behaviors: string;
    bad_behaviors: string;
  } | undefined;
  evaluation?: {
    level: number;
    score: number;
    highlights: string[];
    improvements: string[];
  } | undefined;
  error?: string | undefined;
  rawOutput?: string | undefined;  // 保存原始输出用于审计
}

/**
 * 🌐 获取对话角色标签（支持多语言）
 * @param language 语言设置：'en' | 'zh' | undefined
 */
function getRoleLabels(language?: string): { learner: string; aiSubordinate: string } {
  if (language === 'en' || language === 'English') {
    return { learner: 'Learner', aiSubordinate: 'AI Subordinate' };
  }
  return { learner: '学员', aiSubordinate: 'AI扮演的下属' };
}

class ManasimEvaluationService {
  /**
   * 生成评估报告
   * @param conversationId 对话ID
   * @param promptLanguage 可选的语言设置，不传则使用系统全局设置
   * @param evaluationMode 评估模式：
   *   - 'unified'（整体评估）：一次调用评估所有子能力
   *   - 'independent'（独立评估）：每个子能力独立评估，有场景化分析
   *   默认 'independent'
   */
  async generateEvaluation(
    conversationId: string, 
    promptLanguage?: string,
    evaluationMode: 'unified' | 'independent' = 'independent'
  ): Promise<ManasimEvaluation> {
    // 1. 获取对话信息（包含消息）
    const { conversation, messages } = await manasimConversationService.getConversation(conversationId);
    if (!conversation) {
      throw new Error('对话不存在');
    }

    // 2. 检查对话轮数
    if (messages.length < MIN_MESSAGE_COUNT) {
      throw new Error(`对话轮数不足，至少需要 ${MIN_MESSAGE_COUNT / 2} 轮对话（${MIN_MESSAGE_COUNT} 条消息）`);
    }

    // 3. 获取场景和 AI 陪练
    const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

    // 4. 🆕 新架构：检查场景是否关联了 5 个子能力
    const canEvaluateResult = await manasimCapabilityService.canEvaluate(scenario.id);
    if (!canEvaluateResult.canEvaluate) {
      throw new Error(canEvaluateResult.reason || '场景必须关联 5 个子能力才能发起评估');
    }

    // 5. 🆕 获取场景关联的子能力（含权重）
    const scenarioSubCapabilities = await manasimCapabilityService.getScenarioSubCapabilities(scenario.id);

    // 6. 准备提示词变量
    // 🔥 修复：Simulator 模式下 role='simulator' 也代表学员
    // 🌐 使用语言偏好获取角色标签
    const roleLabels = getRoleLabels(promptLanguage);
    const dialogHistory = messages
      .map((m: ManasimMessage) => `${m.role === 'user' || m.role === 'simulator' ? roleLabels.learner : roleLabels.aiSubordinate}：${m.content}`)
      .join('\n\n');

    // 🆕 使用场景关联的子能力（含权重）
    const subCapabilitiesSnapshot: SubCapabilitySnapshot[] = scenarioSubCapabilities.map(sub => ({
      id: sub.id,
      name: sub.name,
      definition: sub.definition,
      level_1_criteria: sub.level_1_criteria,
      level_2_criteria: sub.level_2_criteria,
      level_3_criteria: sub.level_3_criteria,
      level_4_criteria: sub.level_4_criteria,
      level_5_criteria: sub.level_5_criteria,
      weight: sub.link_weight  // 🆕 使用场景关联的权重
    }));

    const subCapabilitiesList = subCapabilitiesSnapshot
      .map((sub, i) => `${i + 1}. ${sub.name}：${sub.definition}`)
      .join('\n');

    const subCapabilitiesWithCriteria = subCapabilitiesSnapshot
      .map((sub, i) => `
### 子能力${i + 1}: ${sub.name}（ID: ${sub.id}）
**定义**：${sub.definition}

**评分标准**：
- 等级1（最低）：${sub.level_1_criteria}
- 等级2：${sub.level_2_criteria}
- 等级3（中等）：${sub.level_3_criteria}
- 等级4：${sub.level_4_criteria}
- 等级5（最高）：${sub.level_5_criteria}
`).join('\n');

    const variables: Record<string, string> = {
      // 场景信息
      scenario_background: scenario.background,
      background_thirdperson: scenario.background_thirdperson,
      learner_goal: scenario.learner_goal,
      key_strategies: scenario.key_strategies,
      key_points: scenario.key_points || '',
      ai_partner_intro: scenario.ai_partner_intro,
      // 对话历史
      dialog_history: dialogHistory,
      // 能力评估相关
      sub_capabilities_list: subCapabilitiesList,
      sub_capabilities_with_criteria: subCapabilitiesWithCriteria,
      // AI 陪练信息（V3 子能力评估需要的变量）
      partner_name: partner?.name || '',
      partner_position: partner?.position || '',
      partner_bio: partner?.bio || '',
      partner_hidden_info: partner?.hidden_info || '',
      // AI 陪练信息（旧版本兼容）
      name: partner?.name || '',
      age: partner?.age?.toString() || '',
      position: partner?.position || '',
      career_length: partner?.career_length || '',
      tenure: partner?.tenure || '',
      bio: partner?.bio || '',
      hidden_info: partner?.hidden_info || '',
      key_behaviours: Array.isArray(partner?.key_behaviours) 
        ? partner.key_behaviours.map(kb => typeof kb === 'string' ? kb : kb.name).join('\n') 
        : (typeof partner?.key_behaviours === 'string' ? partner.key_behaviours : ''),
      first_line: partner?.first_line || ''
    };

    // 6. 串行调用：先能力分析，再谈话结果（结果需要依赖能力分析）
    // 根据 evaluationMode 参数选择整体评估或独立评估模式
    console.log(`[Evaluation] 使用 ${evaluationMode === 'unified' ? '整体评估' : '独立评估'} 模式进行能力分析`);
    const analysisResult = await this.callAnalysisPrompt(conversationId, variables, subCapabilitiesSnapshot, evaluationMode, promptLanguage);
    
    // 7. 将能力分析结果格式化，作为谈话结果的输入
    const analysisForOutcome = this.formatAnalysisForOutcome(analysisResult, subCapabilitiesSnapshot);
    const outcomeVariables = {
      ...variables,
      analysis_summaries: analysisForOutcome
    };
    
    const outcomeResult = await this.callOutcomePrompt(conversationId, outcomeVariables);

    // 8. 🆕 保存评估结果（新架构：使用场景 ID 和标题）
    const evaluation = await this.saveEvaluation({
      conversation_id: conversationId,
      capability_id: scenario.id,  // 🆕 改用场景 ID
      capability_name: scenario.task_title,  // 🆕 改用场景标题
      sub_capabilities_snapshot: subCapabilitiesSnapshot,
      possible_outcome: outcomeResult,
      radar_scores: analysisResult.scores,
      sub_capability_summaries: analysisResult.summaries,
      encouragement: analysisResult.encouragement
    });

    return evaluation;
  }

  /**
   * 🆕 为 Eval 系统生成评估（返回原始输出和变量，供 Grader 使用）
   * 不保存到 manasim_evaluations 表，由调用方决定如何处理
   * @param conversationId 对话ID
   * @param model 可选的模型覆盖
   * @param promptLanguage 可选的语言设置
   */
  async generateEvaluationForEval(
    conversationId: string,
    model?: string,
    promptLanguage?: string
  ): Promise<{
    analysisOutput: string;       // 能力分析原始 JSON 输出
    outcomeOutput: string;        // 可能结果原始文本输出
    variables: Record<string, string>;  // 评估变量（供 Grader 使用）
    canEvaluate: boolean;         // 是否可评估
    skipReason?: string;          // 跳过原因
  }> {
    // 1. 获取对话信息
    const { conversation, messages } = await manasimConversationService.getConversation(conversationId);
    if (!conversation) {
      return { analysisOutput: '', outcomeOutput: '', variables: {}, canEvaluate: false, skipReason: '对话不存在' };
    }

    // 2. 检查对话轮数（Eval 场景可能轮数不足，降低阈值）
    if (messages.length < 4) {  // 至少 2 轮对话
      return { analysisOutput: '', outcomeOutput: '', variables: {}, canEvaluate: false, skipReason: '对话轮数不足' };
    }

    // 3. 获取场景和 AI 陪练
    const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

    // 4. 检查场景是否关联了 5 个子能力
    const canEvaluateResult = await manasimCapabilityService.canEvaluate(scenario.id);
    if (!canEvaluateResult.canEvaluate) {
      return { 
        analysisOutput: '', outcomeOutput: '', variables: {}, 
        canEvaluate: false, 
        skipReason: canEvaluateResult.reason || '场景未关联 5 个子能力' 
      };
    }

    // 5. 获取场景关联的子能力
    const scenarioSubCapabilities = await manasimCapabilityService.getScenarioSubCapabilities(scenario.id);

    // 6. 准备提示词变量
    // 🌐 使用语言偏好获取角色标签
    const roleLabels = getRoleLabels(promptLanguage);
    const dialogHistory = messages
      .map((m: ManasimMessage) => `${m.role === 'user' || m.role === 'simulator' ? roleLabels.learner : roleLabels.aiSubordinate}：${m.content}`)
      .join('\n\n');

    const subCapabilitiesSnapshot: SubCapabilitySnapshot[] = scenarioSubCapabilities.map(sub => ({
      id: sub.id,
      name: sub.name,
      definition: sub.definition,
      level_1_criteria: sub.level_1_criteria,
      level_2_criteria: sub.level_2_criteria,
      level_3_criteria: sub.level_3_criteria,
      level_4_criteria: sub.level_4_criteria,
      level_5_criteria: sub.level_5_criteria,
      weight: sub.link_weight
    }));

    const subCapabilitiesWithCriteria = subCapabilitiesSnapshot
      .map((sub, i) => `
### 子能力${i + 1}: ${sub.name}（ID: ${sub.id}）
**定义**：${sub.definition}

**评分标准**：
- 等级1（最低）：${sub.level_1_criteria}
- 等级2：${sub.level_2_criteria}
- 等级3（中等）：${sub.level_3_criteria}
- 等级4：${sub.level_4_criteria}
- 等级5（最高）：${sub.level_5_criteria}
`).join('\n');

    const variables: Record<string, string> = {
      scenario_title: scenario.task_title || '',  // 🔴 grader 模板需要
      scenario_background: scenario.background,
      background_thirdperson: scenario.background_thirdperson,
      learner_goal: scenario.learner_goal,
      key_strategies: scenario.key_strategies,
      key_points: scenario.key_points || '',
      ai_partner_intro: scenario.ai_partner_intro,
      dialog_history: dialogHistory,
      sub_capabilities_with_criteria: subCapabilitiesWithCriteria,
      partner_name: partner?.name || '',
      partner_bio: partner?.bio || '',
      hidden_info: partner?.hidden_info || '',
      name: partner?.name || '',
      age: partner?.age?.toString() || '',
      position: partner?.position || '',
      career_length: partner?.career_length || '',
      tenure: partner?.tenure || ''
    };

    // 7. 调用评估模型
    const actualModel = model || await systemSettingsService.getEvaluationDefaultModel();

    // 8. 执行能力分析
    const analysisPrompt = await manasimPromptService.getPromptByType('evaluation_analysis');
    const renderedAnalysisPrompt = manasimPromptService.renderPrompt(analysisPrompt.template, variables);
    
    const client = openaiService.getClient(actualModel);
    const analysisCompletion = await client.chat.completions.create({
      model: actualModel,
      messages: [{ role: 'system', content: renderedAnalysisPrompt }],
      temperature: 0.3
    });
    const analysisOutput = analysisCompletion.choices[0]?.message?.content?.trim() || '';

    // 记录审计
    await auditService.logAIInteraction({
      conversationId,
      systemPrompt: renderedAnalysisPrompt,
      userInput: '[Eval-评估-能力分析]',
      aiRawOutput: analysisOutput,
      aiParsedOutput: analysisOutput,
      modelUsed: actualModel,
      isParsingSuccessful: true,
      promptTokens: analysisCompletion.usage?.prompt_tokens || 0,
      completionTokens: analysisCompletion.usage?.completion_tokens || 0,
      totalTokens: analysisCompletion.usage?.total_tokens || 0,
      responseTimeMs: 0,
      callType: 'eval_manasim_analysis',
      promptId: analysisPrompt.id,
      promptName: analysisPrompt.name
    });

    // 9. 解析能力分析结果并格式化
    const parsedAnalysis = this.parseAnalysisOutput(analysisOutput, subCapabilitiesSnapshot);
    const analysisForOutcome = this.formatAnalysisForOutcome(parsedAnalysis, subCapabilitiesSnapshot);

    // 10. 执行可能结果
    const outcomePrompt = await manasimPromptService.getPromptByType('evaluation_outcome');
    const outcomeVariables = { ...variables, analysis_summaries: analysisForOutcome };
    const renderedOutcomePrompt = manasimPromptService.renderPrompt(outcomePrompt.template, outcomeVariables);

    const outcomeCompletion = await client.chat.completions.create({
      model: actualModel,
      messages: [{ role: 'system', content: renderedOutcomePrompt }],
      temperature: 0.7
    });
    const outcomeOutput = outcomeCompletion.choices[0]?.message?.content?.trim() || '';

    // 记录审计
    await auditService.logAIInteraction({
      conversationId,
      systemPrompt: renderedOutcomePrompt,
      userInput: '[Eval-评估-可能结果]',
      aiRawOutput: outcomeOutput,
      aiParsedOutput: outcomeOutput,
      modelUsed: actualModel,
      isParsingSuccessful: true,
      promptTokens: outcomeCompletion.usage?.prompt_tokens || 0,
      completionTokens: outcomeCompletion.usage?.completion_tokens || 0,
      totalTokens: outcomeCompletion.usage?.total_tokens || 0,
      responseTimeMs: 0,
      callType: 'eval_manasim_outcome',
      promptId: outcomePrompt.id,
      promptName: outcomePrompt.name
    });

    return {
      analysisOutput,
      outcomeOutput,
      variables: {
        ...variables,
        // 🔴 同时支持 _output 和 _result 两种变量名（grader 模板可能用任一种）
        evaluation_analysis_output: analysisOutput,
        evaluation_analysis_result: analysisOutput,
        evaluation_outcome_output: outcomeOutput,
        evaluation_outcome_result: outcomeOutput
      },
      canEvaluate: true
    };
  }

  /**
   * 获取已保存的评估
   */
  async getEvaluation(conversationId: string): Promise<ManasimEvaluation | null> {
    const row = await db.get<ManasimEvaluationRow>(
      'SELECT * FROM manasim_evaluations WHERE conversation_id = ?',
      [conversationId]
    );

    if (!row) return null;
    return this.rowToEvaluation(row);
  }

  /**
   * 调用谈话可能结果提示词
   */
  private async callOutcomePrompt(conversationId: string, variables: Record<string, string>): Promise<string> {
    const startTime = Date.now();
    const prompt = await manasimPromptService.getPromptByType('evaluation_outcome');
    const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, variables);

    // 从系统设置获取评估模型
    const model = await systemSettingsService.getEvaluationDefaultModel();
    const client = openaiService.getClient(model);
    
    const request = {
      model,
      messages: [
        { role: 'system' as const, content: renderedPrompt }
      ],
      temperature: 0.7
    };
    
    const completion = await client.chat.completions.create(request);
    const rawOutput = completion.choices[0]?.message?.content?.trim() || '无法生成评估结果';
    const durationMs = Date.now() - startTime;

    // 审计日志
    await auditService.logAIInteraction({
      conversationId,
      systemPrompt: renderedPrompt,
      userInput: '[评估-谈话可能结果]',
      aiRawOutput: rawOutput,
      aiParsedOutput: rawOutput,
      modelUsed: model,
      isParsingSuccessful: true,
      promptTokens: completion.usage?.prompt_tokens || 0,
      completionTokens: completion.usage?.completion_tokens || 0,
      totalTokens: completion.usage?.total_tokens || 0,
      responseTimeMs: durationMs,
      callType: 'manasim_evaluation_outcome',
      promptId: prompt.id,
      promptName: prompt.name,
      apiRequestFull: request,
      apiResponseFull: completion
    });

    return rawOutput;
  }

  /**
   * 调用能力分析提示词
   * 支持两种评估模式：
   *   - 'unified'（整体评估）：一次调用评估所有子能力
   *   - 'independent'（独立评估）：每个子能力独立评估
   * @param evaluationMode 评估模式
   * @param promptLanguage 可选的语言设置
   */
  private async callAnalysisPrompt(
    conversationId: string,
    variables: Record<string, string>,
    subCapabilities: SubCapabilitySnapshot[],
    evaluationMode: 'unified' | 'independent' = 'independent',
    promptLanguage?: string
  ): Promise<EvaluationAnalysisOutput> {
    // 获取评估模型
    const model = await systemSettingsService.getEvaluationDefaultModel();
    
    if (evaluationMode === 'unified') {
      // 整体评估：一次调用评估所有子能力
      return this.callAnalysisPromptUnified(conversationId, variables, subCapabilities, model, promptLanguage);
    } else {
      // 独立评估（默认）：每个子能力独立评估，有场景化分析
      return this.callAnalysisPromptIndependent(conversationId, variables, subCapabilities, model);
    }
  }


  // ============================================================================
  // 整体评估方法（Unified）：一次调用评估所有子能力
  // ============================================================================

  /**
   * 整体评估：一次性评估所有子能力（使用 evaluation_analysis 提示词）
   * 特点：单次调用，简单快速，但无场景化分析
   */
  private async callAnalysisPromptUnified(
    conversationId: string,
    variables: Record<string, string>,
    subCapabilities: SubCapabilitySnapshot[],
    model: string,
    promptLanguage?: string
  ): Promise<EvaluationAnalysisOutput> {
    console.log(`[Evaluation:Unified] 开始整体评估 ${subCapabilities.length} 个子能力...`);
    const startTime = Date.now();

    // 转换语言参数类型
    const lang: 'zh' | 'en' | undefined = promptLanguage === 'zh' || promptLanguage === 'en' ? promptLanguage : undefined;

    try {
      const prompt = await manasimPromptService.getPromptByType('evaluation_analysis', lang);
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, variables);

      const client = openaiService.getClient(model);
      const request = {
        model,
        messages: [{ role: 'system' as const, content: renderedPrompt }],
        temperature: 0.3
      };

      const completion = await client.chat.completions.create(request);
      const rawOutput = completion.choices[0]?.message?.content?.trim() || '';
      const durationMs = Date.now() - startTime;

      // 解析 JSON
      const parsed = this.parseAnalysisOutput(rawOutput, subCapabilities);

      // 审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: '[评估-能力分析(整体评估)]',
        aiRawOutput: rawOutput,
        aiParsedOutput: JSON.stringify(parsed),
        modelUsed: model,
        isParsingSuccessful: true,
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_evaluation_analysis_unified',
        promptId: prompt.id,
        promptName: prompt.name,
        apiRequestFull: request,
        apiResponseFull: completion
      });

      console.log(`[Evaluation:Unified] 整体评估完成, 耗时 ${durationMs}ms`);
      return parsed;

    } catch (error) {
      console.error('[Evaluation:Unified] 整体评估失败:', error);
      
      // 返回默认值
      const defaultScores: Record<string, number> = {};
      const defaultSummaries: Record<string, SubCapabilitySummary> = {};
      
      for (const sub of subCapabilities) {
        defaultScores[sub.id] = 50;
        defaultSummaries[sub.id] = { highlights: [], improvements: [] };
      }

      return {
        scores: defaultScores,
        summaries: defaultSummaries,
        encouragement: '评估生成遇到问题，请重试。'
      };
    }
  }

  // ============================================================================
  // 独立评估方法（Independent）：每个子能力独立评估，有场景化分析
  // ============================================================================

  /**
   * 评估单个子能力（带重试）
   * @param subCapability 子能力快照
   * @param variables 通用变量（场景、对话历史等）
   * @param model AI 模型
   * @param conversationId 对话 ID（用于审计）
   */
  private async evaluateSingleSubCapability(
    subCapability: SubCapabilitySnapshot,
    variables: Record<string, string>,
    model: string,
    conversationId: string
  ): Promise<SingleSubCapabilityResult> {
    const subCapabilityVariables = {
      ...variables,
      sub_capability_name: subCapability.name,
      sub_capability_definition: subCapability.definition,
      level_1_criteria: subCapability.level_1_criteria,
      level_2_criteria: subCapability.level_2_criteria,
      level_3_criteria: subCapability.level_3_criteria,
      level_4_criteria: subCapability.level_4_criteria,
      level_5_criteria: subCapability.level_5_criteria
    };

    let lastError: string = '';
    let lastRawOutput: string = '';

    // 重试逻辑
    for (let attempt = 1; attempt <= MAX_RETRY_COUNT; attempt++) {
      try {
        const startTime = Date.now();
        const prompt = await manasimPromptService.getPromptByType('sub_capability_evaluator');
        const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, subCapabilityVariables);

        const client = openaiService.getClient(model);
        const request = {
          model,
          messages: [{ role: 'system' as const, content: renderedPrompt }],
          temperature: 0.3
        };

        const completion = await client.chat.completions.create(request);
        const rawOutput = completion.choices[0]?.message?.content?.trim() || '';
        lastRawOutput = rawOutput;
        const durationMs = Date.now() - startTime;

        // 解析 JSON
        const parsed = this.parseSingleSubCapabilityOutput(rawOutput);

        // 审计日志（包含完整的 scenario_analysis）
        await auditService.logAIInteraction({
          conversationId,
          systemPrompt: renderedPrompt,
          userInput: `[评估-子能力:${subCapability.name}] 第${attempt}次尝试`,
          aiRawOutput: rawOutput,
          aiParsedOutput: JSON.stringify(parsed),
          modelUsed: model,
          isParsingSuccessful: parsed.success,
          promptTokens: completion.usage?.prompt_tokens || 0,
          completionTokens: completion.usage?.completion_tokens || 0,
          totalTokens: completion.usage?.total_tokens || 0,
          responseTimeMs: durationMs,
          callType: 'manasim_sub_capability_evaluation',
          promptId: prompt.id,
          promptName: `${prompt.name} - ${subCapability.name}`
        });

        if (parsed.success) {
          console.log(`[Evaluation:Independent] ✅ ${subCapability.name} 评估成功 (尝试 ${attempt}/${MAX_RETRY_COUNT})`);
          return {
            subCapabilityId: subCapability.id,
            subCapabilityName: subCapability.name,
            success: true,
            scenarioAnalysis: parsed.scenarioAnalysis,
            evaluation: parsed.evaluation,
            rawOutput
          };
        }

        lastError = parsed.error || 'JSON 解析失败';
        console.warn(`[Evaluation:Independent] ⚠️ ${subCapability.name} 评估失败 (尝试 ${attempt}/${MAX_RETRY_COUNT}): ${lastError}`);

      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        console.error(`[Evaluation:Independent] ❌ ${subCapability.name} 调用失败 (尝试 ${attempt}/${MAX_RETRY_COUNT}):`, lastError);
      }
    }

    // 3 次都失败
    console.error(`[Evaluation:Independent] ❌❌❌ ${subCapability.name} 评估彻底失败，返回空结果`);
    return {
      subCapabilityId: subCapability.id,
      subCapabilityName: subCapability.name,
      success: false,
      error: `评估失败（已重试 ${MAX_RETRY_COUNT} 次）: ${lastError}`,
      rawOutput: lastRawOutput
    };
  }

  /**
   * 解析单个子能力评估输出
   */
  private parseSingleSubCapabilityOutput(content: string): {
    success: boolean;
    scenarioAnalysis?: { good_behaviors: string; bad_behaviors: string } | undefined;
    evaluation?: { level: number; score: number; highlights: string[]; improvements: string[] } | undefined;
    error?: string | undefined;
  } {
    let jsonStr = content;

    // 提取 JSON
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch && jsonMatch[1]) {
      jsonStr = jsonMatch[1].trim();
    }

    // 修复 JSON 格式问题
    jsonStr = this.fixLLMJson(jsonStr);

    try {
      const parsed = JSON.parse(jsonStr);

      // 验证必要字段
      if (!parsed.evaluation || typeof parsed.evaluation.score !== 'number') {
        return { success: false, error: '缺少 evaluation.score 字段' };
      }

      const scenarioAnalysis = parsed.scenario_analysis ? {
        good_behaviors: String(parsed.scenario_analysis.good_behaviors || ''),
        bad_behaviors: String(parsed.scenario_analysis.bad_behaviors || '')
      } : undefined;

      return {
        success: true,
        scenarioAnalysis,
        evaluation: {
          level: Number(parsed.evaluation.level) || 3,
          score: Math.min(100, Math.max(0, Number(parsed.evaluation.score))),
          highlights: Array.isArray(parsed.evaluation.highlights) 
            ? parsed.evaluation.highlights.map(String).slice(0, 3) 
            : [],
          improvements: Array.isArray(parsed.evaluation.improvements) 
            ? parsed.evaluation.improvements.map(String).slice(0, 3) 
            : []
        }
      };
    } catch (error) {
      return { 
        success: false, 
        error: `JSON 解析错误: ${error instanceof Error ? error.message : String(error)}` 
      };
    }
  }

  /**
   * 生成鼓励语
   */
  private async generateEncouragement(
    results: SingleSubCapabilityResult[],
    learnerGoal: string,
    model: string,
    conversationId: string
  ): Promise<string> {
    // 汇总评估结果
    const summaryLines: string[] = [];
    for (const result of results) {
      if (result.success && result.evaluation) {
        const scoreLevel = result.evaluation.score >= 80 ? '优秀' : 
                          result.evaluation.score >= 60 ? '良好' : 
                          result.evaluation.score >= 40 ? '一般' : '需改进';
        summaryLines.push(`- ${result.subCapabilityName}: ${scoreLevel}（${result.evaluation.score}分）`);
        if (result.evaluation.highlights.length > 0) {
          summaryLines.push(`  亮点: ${result.evaluation.highlights.join('；')}`);
        }
        if (result.evaluation.improvements.length > 0) {
          summaryLines.push(`  待提升: ${result.evaluation.improvements.join('；')}`);
        }
      } else {
        summaryLines.push(`- ${result.subCapabilityName}: 评估失败`);
      }
    }

    const evaluationSummary = summaryLines.join('\n');

    try {
      const startTime = Date.now();
      const prompt = await manasimPromptService.getPromptByType('encouragement_generator');
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
        learner_goal: learnerGoal,
        evaluation_summary: evaluationSummary
      });

      const client = openaiService.getClient(model);
      const completion = await client.chat.completions.create({
        model,
        messages: [{ role: 'system', content: renderedPrompt }],
        temperature: 0.7,
        max_tokens: 200
      });

      const rawOutput = completion.choices[0]?.message?.content?.trim() || '继续加油！';
      const durationMs = Date.now() - startTime;

      // 审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: '[评估-鼓励语生成]',
        aiRawOutput: rawOutput,
        aiParsedOutput: rawOutput,
        modelUsed: model,
        isParsingSuccessful: true,
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: durationMs,
        callType: 'manasim_encouragement_generation',
        promptId: prompt.id,
        promptName: prompt.name
      });

      return rawOutput;
    } catch (error) {
      console.error('[Evaluation:Independent] 鼓励语生成失败:', error);
      return '你的表现有亮点也有提升空间，继续练习会越来越好！';
    }
  }

  /**
   * 独立评估：并行评估所有子能力，每个子能力有场景化分析
   */
  private async callAnalysisPromptIndependent(
    conversationId: string,
    variables: Record<string, string>,
    subCapabilities: SubCapabilitySnapshot[],
    model: string
  ): Promise<EvaluationAnalysisOutput> {
    console.log(`[Evaluation:Independent] 开始并行评估 ${subCapabilities.length} 个子能力...`);
    const startTime = Date.now();

    // 并行评估所有子能力
    const results = await Promise.all(
      subCapabilities.map(sub => this.evaluateSingleSubCapability(sub, variables, model, conversationId))
    );

    // 聚合结果
    const scores: Record<string, number> = {};
    const summaries: Record<string, SubCapabilitySummary> = {};

    for (const result of results) {
      if (result.success && result.evaluation) {
        scores[result.subCapabilityId] = result.evaluation.score;
        summaries[result.subCapabilityId] = {
          highlights: result.evaluation.highlights,
          improvements: result.evaluation.improvements
        };
      } else {
        // 评估失败：分数设为 -1（前端显示 ?），空亮点/待提升
        scores[result.subCapabilityId] = -1;  // -1 表示评估失败
        summaries[result.subCapabilityId] = {
          highlights: [],
          improvements: ['评估失败，请重试']
        };
      }
    }

    // 生成鼓励语
    const encouragement = await this.generateEncouragement(
      results,
      variables['learner_goal'] || '',
      model,
      conversationId
    );

    const totalMs = Date.now() - startTime;
    const successCount = results.filter(r => r.success).length;
    console.log(`[Evaluation:Independent] 评估完成: ${successCount}/${subCapabilities.length} 成功, 耗时 ${totalMs}ms`);

    return { scores, summaries, encouragement };
  }

  /**
   * 修复 LLM 输出的 JSON 格式问题
   */
  private fixLLMJson(s: string): string {
    // 1. 中文弯双引号 → 英文双引号
    s = s.replace(/[\u201c\u201d]/g, '"');
    // 2. 中文弯单引号 → 英文单引号
    s = s.replace(/[\u2018\u2019]/g, "'");
    // 3. 中文全角逗号 → 英文逗号
    s = s.replace(/\uff0c/g, ',');
    // 4. 修复 ",X 模式（逗号后没有引号直接跟中文字符，说明漏了引号）
    s = s.replace(/"([,])\s*([^\s"\[\]\{\}])/g, '"$1"$2');
    return s;
  }

  /**
   * 解析能力分析输出
   */
  private parseAnalysisOutput(
    content: string,
    subCapabilities: SubCapabilitySnapshot[]
  ): EvaluationAnalysisOutput {
    // 尝试提取 JSON
    let jsonStr = content;
    
    // 如果被 ```json 包裹，提取内部内容
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch && jsonMatch[1]) {
      jsonStr = jsonMatch[1].trim();
    }

    // 预处理：修复 LLM 输出的各种 JSON 格式问题
    jsonStr = this.fixLLMJson(jsonStr);

    try {
      const parsed = JSON.parse(jsonStr);
      
      // 验证并规范化
      const scores: Record<string, number> = {};
      const summaries: Record<string, SubCapabilitySummary> = {};

      for (const sub of subCapabilities) {
        // 🔥 支持按 ID 或名称查找（LLM 可能返回任意一种）
        const rawScore = parsed.scores?.[sub.id] ?? parsed.scores?.[sub.name] ?? 50;
        scores[sub.id] = Math.min(100, Math.max(0, Number(rawScore) || 50));

        // 总结：支持按 ID 或名称查找
        const rawSummary = parsed.summaries?.[sub.id] || parsed.summaries?.[sub.name] || {};
        summaries[sub.id] = {
          highlights: Array.isArray(rawSummary.highlights) 
            ? rawSummary.highlights.slice(0, 3) 
            : [],
          improvements: Array.isArray(rawSummary.improvements) 
            ? rawSummary.improvements.slice(0, 3) 
            : []
        };
      }

      return {
        scores,
        summaries,
        encouragement: parsed.encouragement || '继续加油！'
      };
    } catch (error) {
      console.error('[Evaluation] JSON 解析失败:', error, '\n原始内容:', content);
      
      // 返回默认值
      const defaultScores: Record<string, number> = {};
      const defaultSummaries: Record<string, SubCapabilitySummary> = {};
      
      for (const sub of subCapabilities) {
        defaultScores[sub.id] = 50;
        defaultSummaries[sub.id] = { highlights: [], improvements: [] };
      }

      return {
        scores: defaultScores,
        summaries: defaultSummaries,
        encouragement: '评估生成遇到问题，请重试。'
      };
    }
  }

  /**
   * 将能力分析结果格式化为文本，供谈话结果提示词使用
   * 重点突出做得不好的地方（improvements）
   */
  private formatAnalysisForOutcome(
    analysisResult: EvaluationAnalysisOutput,
    subCapabilities: SubCapabilitySnapshot[]
  ): string {
    const lines: string[] = [];
    
    for (const sub of subCapabilities) {
      const score = analysisResult.scores[sub.id] ?? 50;
      const summary = analysisResult.summaries[sub.id];
      
      if (!summary) continue;
      
      const scoreLevel = score >= 80 ? '优秀' : score >= 60 ? '良好' : score >= 40 ? '一般' : '需改进';
      
      let line = `【${sub.name}】${scoreLevel}（${score}分）`;
      
      // 重点列出做得不好的地方
      if (summary.improvements && summary.improvements.length > 0) {
        line += `\n  待提升：${summary.improvements.join('；')}`;
      }
      
      // 如果分数较低，额外强调
      if (score < 60 && summary.improvements && summary.improvements.length > 0) {
        line += `\n  ⚠️ 此项表现不足，可能影响对话效果`;
      }
      
      // 亮点也简要提及
      if (summary.highlights && summary.highlights.length > 0) {
        line += `\n  亮点：${summary.highlights.join('；')}`;
      }
      
      lines.push(line);
    }
    
    return lines.join('\n\n');
  }

  /**
   * 保存评估结果（覆盖已有）
   */
  private async saveEvaluation(data: {
    conversation_id: string;
    capability_id: string;
    capability_name: string;
    sub_capabilities_snapshot: SubCapabilitySnapshot[];
    possible_outcome: string;
    radar_scores: Record<string, number>;
    sub_capability_summaries: Record<string, SubCapabilitySummary>;
    encouragement: string;
  }): Promise<ManasimEvaluation> {
    const now = new Date().toISOString();
    const id = uuidv4();

    // 使用 REPLACE 实现覆盖
    await db.run(
      `INSERT OR REPLACE INTO manasim_evaluations 
       (id, conversation_id, capability_id, capability_name, sub_capabilities_snapshot,
        possible_outcome, radar_scores, sub_capability_summaries, encouragement,
        created_at, updated_at)
       VALUES (
         COALESCE((SELECT id FROM manasim_evaluations WHERE conversation_id = ?), ?),
         ?, ?, ?, ?, ?, ?, ?, ?,
         COALESCE((SELECT created_at FROM manasim_evaluations WHERE conversation_id = ?), ?),
         ?
       )`,
      [
        data.conversation_id, id,  // id: 复用已有或新建
        data.conversation_id,
        data.capability_id,
        data.capability_name,
        JSON.stringify(data.sub_capabilities_snapshot),
        data.possible_outcome,
        JSON.stringify(data.radar_scores),
        JSON.stringify(data.sub_capability_summaries),
        data.encouragement,
        data.conversation_id, now,  // created_at: 复用已有或新建
        now  // updated_at: 总是更新
      ]
    );

    // 返回保存的结果
    const saved = await this.getEvaluation(data.conversation_id);
    if (!saved) {
      throw new Error('保存评估结果失败');
    }
    return saved;
  }

  /**
   * 数据库行转换为评估对象
   */
  private rowToEvaluation(row: ManasimEvaluationRow): ManasimEvaluation {
    return {
      id: row.id,
      conversation_id: row.conversation_id,
      capability_id: row.capability_id,
      capability_name: row.capability_name,
      sub_capabilities_snapshot: JSON.parse(row.sub_capabilities_snapshot),
      possible_outcome: row.possible_outcome || '',
      radar_scores: row.radar_scores ? JSON.parse(row.radar_scores) : {},
      sub_capability_summaries: row.sub_capability_summaries 
        ? JSON.parse(row.sub_capability_summaries) 
        : {},
      encouragement: row.encouragement || '',
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }
}

export const manasimEvaluationService = new ManasimEvaluationService();
