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

class ManasimEvaluationService {
  /**
   * 生成评估报告
   */
  async generateEvaluation(conversationId: string): Promise<ManasimEvaluation> {
    // 1. 获取对话信息（包含消息）
    const { conversation, messages } = await manasimConversationService.getConversation(conversationId);
    if (!conversation) {
      throw new Error('对话不存在');
    }

    // 2. 检查对话轮数
    if (messages.length < MIN_MESSAGE_COUNT) {
      throw new Error(`对话轮数不足，至少需要 ${MIN_MESSAGE_COUNT / 2} 轮对话（${MIN_MESSAGE_COUNT} 条消息）`);
    }

    // 3. 获取场景和能力信息（包含 AI 陪练）
    const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);
    if (!scenario.capability_id) {
      throw new Error('请先为该场景设置能力标签');
    }

    // 4. 获取能力及子能力
    const capabilities = await manasimCapabilityService.getAllCapabilities();
    const capability = capabilities.find(c => c.id === scenario.capability_id);
    if (!capability) {
      throw new Error('关联的能力不存在');
    }
    if (capability.sub_capabilities.length === 0) {
      throw new Error('该能力下没有子能力，无法评估');
    }

    // 5. 准备提示词变量
    // 🔥 修复：Simulator 模式下 role='simulator' 也代表学员
    const dialogHistory = messages
      .map((m: ManasimMessage) => `${m.role === 'user' || m.role === 'simulator' ? '学员' : 'AI扮演的下属'}：${m.content}`)
      .join('\n\n');

    const subCapabilitiesSnapshot: SubCapabilitySnapshot[] = capability.sub_capabilities.map(sub => ({
      id: sub.id,
      name: sub.name,
      definition: sub.definition,
      level_1_criteria: sub.level_1_criteria,
      level_2_criteria: sub.level_2_criteria,
      level_3_criteria: sub.level_3_criteria,
      level_4_criteria: sub.level_4_criteria,
      level_5_criteria: sub.level_5_criteria,
      weight: sub.weight ?? 1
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
      // AI 陪练信息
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
    const analysisResult = await this.callAnalysisPrompt(conversationId, variables, subCapabilitiesSnapshot);
    
    // 7. 将能力分析结果格式化，作为谈话结果的输入
    const analysisForOutcome = this.formatAnalysisForOutcome(analysisResult, subCapabilitiesSnapshot);
    const outcomeVariables = {
      ...variables,
      analysis_summaries: analysisForOutcome
    };
    
    const outcomeResult = await this.callOutcomePrompt(conversationId, outcomeVariables);

    // 8. 保存评估结果
    const evaluation = await this.saveEvaluation({
      conversation_id: conversationId,
      capability_id: capability.id,
      capability_name: capability.name,
      sub_capabilities_snapshot: subCapabilitiesSnapshot,
      possible_outcome: outcomeResult,
      radar_scores: analysisResult.scores,
      sub_capability_summaries: analysisResult.summaries,
      encouragement: analysisResult.encouragement
    });

    return evaluation;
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
   */
  private async callAnalysisPrompt(
    conversationId: string,
    variables: Record<string, string>,
    subCapabilities: SubCapabilitySnapshot[]
  ): Promise<EvaluationAnalysisOutput> {
    const startTime = Date.now();
    const prompt = await manasimPromptService.getPromptByType('evaluation_analysis');
    const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, variables);

    // 从系统设置获取评估模型
    const model = await systemSettingsService.getEvaluationDefaultModel();
    const client = openaiService.getClient(model);
    
    const request = {
      model,
      messages: [
        { role: 'system' as const, content: renderedPrompt }
      ],
      temperature: 0.3  // 低温度提高 JSON 格式稳定性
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
      userInput: '[评估-能力分析]',
      aiRawOutput: rawOutput,
      aiParsedOutput: JSON.stringify(parsed),
      modelUsed: model,
      isParsingSuccessful: parsed.encouragement !== '评估生成遇到问题，请重试。',
      promptTokens: completion.usage?.prompt_tokens || 0,
      completionTokens: completion.usage?.completion_tokens || 0,
      totalTokens: completion.usage?.total_tokens || 0,
      responseTimeMs: durationMs,
      callType: 'manasim_evaluation_analysis',
      promptId: prompt.id,
      promptName: prompt.name,
      apiRequestFull: request,
      apiResponseFull: completion
    });

    return parsed;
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
