import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { 
  ConversationEvaluation, 
  ConversationEvaluationRow, 
  EvaluationRequest,
  MessageRow,
  FactCheckItem,
  SkillEvaluationItem,
  Scene,
  KeyMessage,
  ObjectionQA,
  ObjectionQAPair
} from '../types';
import { systemSettingsService } from './systemSettingsService';
import { promptService } from './promptService';
import { openaiService } from './openaiService';
import { evaluationStandardService } from './evaluationStandardService';
import { auditService } from './auditService';

class EvaluationService {
  /**
   * 获取对话的所有评估记录
   */
  async getEvaluationsByConversation(conversationId: string): Promise<ConversationEvaluation[]> {
    const rows = await db.all<ConversationEvaluationRow>(
      'SELECT * FROM conversation_evaluations WHERE conversation_id = ? ORDER BY created_at DESC',
      [conversationId]
    );

    return rows.map(this.mapRowToEvaluation);
  }

  /**
   * 提取对话历史（纯对话内容，不包含心理状态等元数据）
   */
  async extractConversationHistory(conversationId: string): Promise<string> {
    const messageRows = await db.all<MessageRow>(
      'SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
      [conversationId]
    );

    if (messageRows.length === 0) {
      return '暂无对话记录';
    }

    return messageRows.map(row => {
      const roleLabel = row.role === 'user' ? '学员' : '客户';
      return `${roleLabel}: ${row.content}`;
    }).join('\n');
  }

  /**
   * 检查对话是否满足评估条件
   */
  async canEvaluateConversation(conversationId: string): Promise<boolean> {
    // 检查消息数量
    const messageCount = await db.get<{ count: number }>(
      'SELECT COUNT(*) as count FROM messages WHERE conversation_id = ?',
      [conversationId]
    );

    if ((messageCount?.count || 0) < 3) {
      return false;
    }

    // 检查是否存在激活的评估标准
    const activeStandard = await evaluationStandardService.getActiveStandard();
    if (!activeStandard) {
      return false;
    }

    // 检查是否存在激活的评估提示词
    try {
      await promptService.getActivePromptByCategory('fact_check');
      await promptService.getActivePromptByCategory('skill_evaluation');
      return true;
    } catch (error) {
      console.warn('没有找到激活的评估提示词:', error);
      return false;
    }
  }

  /**
   * 创建对话评估（两步流程）
   */
  async createEvaluation(request: EvaluationRequest): Promise<ConversationEvaluation> {
    const { conversation_id, model } = request;

    console.log('🎯 开始评估对话:', conversation_id);

    // 1. 检查评估条件
    const canEvaluate = await this.canEvaluateConversation(conversation_id);
    if (!canEvaluate) {
      throw new Error('无法进行评估：对话消息数量不足或没有激活的评估标准/提示词');
    }

    // 2. 获取评估模型
    const evaluationModel = model || await systemSettingsService.getEvaluationDefaultModel();
    console.log('📊 使用评估模型:', evaluationModel);

    // 3. 获取对话历史
    const conversationHistory = await this.extractConversationHistory(conversation_id);

    // 4. 获取对话所属的场景信息
    const scene = await this.getSceneByConversationId(conversation_id);
    if (!scene) {
      throw new Error('无法获取对话所属的场景信息');
    }

    // 5. 获取激活的评估标准
    const activeStandard = await evaluationStandardService.getActiveStandard();
    if (!activeStandard) {
      throw new Error('没有激活的评估标准');
    }

    // 6. 执行Step1：关键信息检查
    console.log('📝 Step1: 关键信息检查');
    const step1Result = await this.executeStep1FactCheck(
      conversationHistory,
      scene,
      evaluationModel,
      conversation_id
    );

    // 7. 执行Step2：整体销售技巧评估（传入Step1结果）
    console.log('📊 Step2: 整体销售技巧评估');
    const step2Result = await this.executeStep2SkillEvaluation(
      conversationHistory,
      activeStandard.id,
      evaluationModel,
      conversation_id,
      step1Result
    );

    // 8. 计算总分
    const totalScore = await this.calculateTotalScore(step2Result, activeStandard.id);
    console.log('🎯 总分:', totalScore);

    // 9. 保存评估结果
    const evaluationId = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO conversation_evaluations 
       (id, conversation_id, standard_id, step1_result, step2_result, total_score, 
        step1_model, step2_model, conversation_history, created_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        evaluationId,
        conversation_id,
        activeStandard.id,
        JSON.stringify(step1Result),
        JSON.stringify(step2Result),
        totalScore,
        evaluationModel,
        evaluationModel,
        conversationHistory,
        now
      ]
    );

    console.log('✅ 评估完成，ID:', evaluationId);

    // 10. 返回评估结果
    const evaluationRow = await db.get<ConversationEvaluationRow>(
      'SELECT * FROM conversation_evaluations WHERE id = ?',
      [evaluationId]
    );

    return this.mapRowToEvaluation(evaluationRow!);
  }

  /**
   * Step1: 关键信息检查
   */
  private async executeStep1FactCheck(
    conversationHistory: string,
    scene: Scene,
    model: string,
    conversationId: string
  ): Promise<FactCheckItem[]> {
    try {
      // 1. 获取关键信息检查提示词（通过名称）
      const factCheckPrompt = await promptService.getActivePromptByName('关键信息检查');
      if (!factCheckPrompt) {
        throw new Error('未找到激活的关键信息检查提示词');
      }

      // 2. 格式化关键信息和异议信息
      const keyMessages = this.formatKeyMessagesForPrompt(scene.keyMessages || []);
      const objections = this.formatObjectionsForPrompt(scene.objectionQA || []);

      // 3. 替换变量
      let renderedPrompt = factCheckPrompt.template;
      renderedPrompt = renderedPrompt.replace(/\$\{conversation\.history\}/g, conversationHistory);
      renderedPrompt = renderedPrompt.replace(/\$\{key_messages\}/g, keyMessages);
      renderedPrompt = renderedPrompt.replace(/\$\{objections\}/g, objections);

      // 4. 调用AI
      const messages = [
        {
          id: uuidv4(),
          conversation_id: conversationId,
          role: 'user' as const,
          content: renderedPrompt,
          timestamp: new Date()
        }
      ];

      const aiResponse = await openaiService.generateResponse(
        undefined,
        undefined,
        messages,
        0,
        model,
        ''
      );

      // 5. 解析JSON结果
      const parsedResult = this.parseFactCheckResult(aiResponse);

      // 6. 记录审计日志
      await auditService.logAIInteraction({
        conversationId: conversationId,
        userMessageId: undefined,
        aiMessageId: undefined,
        systemPrompt: renderedPrompt,
        userInput: '关键信息检查',
        aiRawOutput: aiResponse,
        aiParsedOutput: JSON.stringify(parsedResult),
        modelUsed: model,
        isParsingSuccessful: parsedResult.length > 0,
        parsingError: parsedResult.length === 0 ? '解析失败' : undefined,
        retryCount: 0,
        // 提示词追踪
        promptId: factCheckPrompt.id,
        promptName: factCheckPrompt.name
      });

      return parsedResult;
    } catch (error) {
      console.error('Step1执行失败:', error);
      throw new Error(`关键信息检查失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * Step2: 整体销售技巧评估
   */
  private async executeStep2SkillEvaluation(
    conversationHistory: string,
    standardId: string,
    model: string,
    conversationId: string,
    factCheckResults: FactCheckItem[]
  ): Promise<SkillEvaluationItem[]> {
    try {
      // 1. 获取整体销售技巧评估提示词（通过名称）
      const skillEvalPrompt = await promptService.getActivePromptByName('整体销售技巧评估');
      if (!skillEvalPrompt) {
        throw new Error('未找到激活的整体销售技巧评估提示词');
      }

      // 2. 格式化评估标准为Markdown
      const evalsMarkdown = await evaluationStandardService.formatStandardForPrompt(standardId);

      // 3. 格式化Step1结果为JSON字符串
      const factCheckResultsJson = JSON.stringify(factCheckResults, null, 2);

      // 4. 替换变量
      let renderedPrompt = skillEvalPrompt.template;
      renderedPrompt = renderedPrompt.replace(/\$\{conversation\.history\}/g, conversationHistory);
      renderedPrompt = renderedPrompt.replace(/\$\{evals\}/g, evalsMarkdown);
      renderedPrompt = renderedPrompt.replace(/\$\{fact_check_results\}/g, factCheckResultsJson);

      // 5. 调用AI
      const messages = [
        {
          id: uuidv4(),
          conversation_id: conversationId,
          role: 'user' as const,
          content: renderedPrompt,
          timestamp: new Date()
        }
      ];

      const aiResponse = await openaiService.generateResponse(
        undefined,
        undefined,
        messages,
        0,
        model,
        ''
      );

      // 6. 解析JSON结果
      const parsedResult = this.parseSkillEvaluationResult(aiResponse);

      // 7. 记录审计日志
      await auditService.logAIInteraction({
        conversationId: conversationId,
        userMessageId: undefined,
        aiMessageId: undefined,
        systemPrompt: renderedPrompt,
        userInput: '整体销售技巧评估',
        aiRawOutput: aiResponse,
        aiParsedOutput: JSON.stringify(parsedResult),
        modelUsed: model,
        isParsingSuccessful: parsedResult.length > 0,
        parsingError: parsedResult.length === 0 ? '解析失败' : undefined,
        retryCount: 0,
        // 提示词追踪
        promptId: skillEvalPrompt.id,
        promptName: skillEvalPrompt.name
      });

      return parsedResult;
    } catch (error) {
      console.error('Step2执行失败:', error);
      throw new Error(`整体销售技巧评估失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 解析Step1的JSON结果
   */
  private parseFactCheckResult(aiResponse: string): FactCheckItem[] {
    try {
      // 提取JSON内容（可能在```json```代码块中）
      const jsonMatch = aiResponse.match(/```json\s*([\s\S]*?)\s*```/) || 
                       aiResponse.match(/\[[\s\S]*\]/);
      
      if (!jsonMatch) {
        console.warn('未找到JSON格式的关键信息检查结果');
        return [];
      }

      const jsonStr = jsonMatch[1] || jsonMatch[0];
      const parsed = JSON.parse(jsonStr);

      if (!Array.isArray(parsed)) {
        console.warn('关键信息检查结果不是数组');
        return [];
      }

      return parsed as FactCheckItem[];
    } catch (error) {
      console.error('解析关键信息检查结果失败:', error);
      return [];
    }
  }

  /**
   * 解析Step2的JSON结果
   */
  private parseSkillEvaluationResult(aiResponse: string): SkillEvaluationItem[] {
    try {
      // 提取JSON内容
      const jsonMatch = aiResponse.match(/```json\s*([\s\S]*?)\s*```/) || 
                       aiResponse.match(/\[[\s\S]*\]/);
      
      if (!jsonMatch) {
        console.warn('未找到JSON格式的技巧评估结果');
        return [];
      }

      const jsonStr = jsonMatch[1] || jsonMatch[0];
      const parsed = JSON.parse(jsonStr);

      if (!Array.isArray(parsed)) {
        console.warn('技巧评估结果不是数组');
        return [];
      }

      return parsed as SkillEvaluationItem[];
    } catch (error) {
      console.error('解析技巧评估结果失败:', error);
      return [];
    }
  }

  /**
   * 计算总分（加权平均）
   */
  private async calculateTotalScore(
    skillEvaluationResults: SkillEvaluationItem[],
    standardId: string
  ): Promise<number> {
    if (skillEvaluationResults.length === 0) {
      return 0;
    }

    // 获取评估标准的所有维度（包含权重）
    const criteria = await evaluationStandardService.getCriteriaByStandardId(standardId);
    
    // 创建维度名称到权重的映射
    const weightMap = new Map<string, number>();
    criteria.forEach(c => {
      weightMap.set(c.phase_name, c.weight);
    });

    // 计算加权总分
    let totalWeightedScore = 0;
    let totalWeight = 0;

    for (const item of skillEvaluationResults) {
      const weight = weightMap.get(item.评估维度) || 0;
      totalWeightedScore += item.得分 * weight;
      totalWeight += weight;
    }

    // 返回加权平均分（归一化到5分制）
    if (totalWeight === 0) {
      return 0;
    }

    return Math.round((totalWeightedScore / totalWeight) * 100) / 100;
  }

  /**
   * 格式化关键信息为提示词格式（兼容新旧格式）
   * 评估系统终极改造：包含语义点信息
   */
  private formatKeyMessagesForPrompt(keyMessages: string[] | KeyMessage[]): string {
    if (keyMessages.length === 0) {
      return '暂无关键信息';
    }

    // 判断是旧格式（字符串数组）还是新格式（KeyMessage数组）
    if (typeof keyMessages[0] === 'string') {
      return (keyMessages as string[]).map((msg, index) => {
        return `${index + 1}. ${msg}`;
      }).join('\n');
    } else {
      return (keyMessages as KeyMessage[]).map((msg, index) => {
        let text = `${index + 1}. ${msg.content}`;
        // 评估系统终极改造：添加语义点
        if (msg.semanticPoints && msg.semanticPoints.length > 0) {
          text += `\n   语义点（评估时需要确认这些要点是否都传达）：\n${msg.semanticPoints.map(sp => `   - ${sp}`).join('\n')}`;
        }
        return text;
      }).join('\n\n');
    }
  }

  /**
   * 格式化异议信息为提示词格式（兼容新旧格式）
   * 评估系统终极改造：包含答案语义点信息
   */
  private formatObjectionsForPrompt(objectionQA: ObjectionQAPair[] | ObjectionQA[]): string {
    if (objectionQA.length === 0) {
      return '暂无异议处理信息';
    }

    return objectionQA.map((qa, index) => {
      let text = `${index + 1}. 异议：${qa.question}\n   解决方案：${qa.answer}`;
      // 评估系统终极改造：添加答案语义点
      if ('answerSemanticPoints' in qa && qa.answerSemanticPoints && qa.answerSemanticPoints.length > 0) {
        text += `\n   回应策略的语义点（评估时需要确认这些要点是否都体现）：\n${qa.answerSemanticPoints.map(sp => `   - ${sp}`).join('\n')}`;
      }
      return text;
    }).join('\n\n');
  }

  /**
   * 根据对话ID获取场景信息
   */
  private async getSceneByConversationId(conversationId: string): Promise<Scene | null> {
    try {
      // 从conversations表获取task_id
      const conversation = await db.get<{ task_id: string }>(
        'SELECT task_id FROM conversations WHERE id = ?',
        [conversationId]
      );

      if (!conversation?.task_id) {
        return null;
      }

      // 从scenes表获取场景信息
      const sceneRow = await db.get<any>(
        'SELECT * FROM scenes WHERE id = ?',
        [conversation.task_id]
      );

      if (!sceneRow) {
        return null;
      }

      // 解析JSON字段
      const scene: Scene = {
        id: sceneRow.id,
        name: sceneRow.name,
        description: sceneRow.description,
        mode: sceneRow.mode,
        created_at: new Date(sceneRow.created_at),
        updated_at: new Date(sceneRow.updated_at),
        roleInfo: sceneRow.role_info,
        keyMessages: sceneRow.key_messages ? JSON.parse(sceneRow.key_messages) : [],
        objectionQA: sceneRow.objection_qa ? JSON.parse(sceneRow.objection_qa) : [],
        visitGoal: sceneRow.visit_goal
      };

      return scene;
    } catch (error) {
      console.error('获取场景信息失败:', error);
      return null;
    }
  }

  /**
   * 将数据库行转换为评估对象
   */
  private mapRowToEvaluation(row: ConversationEvaluationRow): ConversationEvaluation {
    const evaluation: ConversationEvaluation = {
      id: row.id,
      conversation_id: row.conversation_id,
      conversation_history: row.conversation_history,
      created_at: new Date(row.created_at)
    };

    if (row.standard_id) {
      evaluation.standard_id = row.standard_id;
    }
    
    // 解析step1_result：包含info_delivery, objection_handling, overall_summary
    if (row.step1_result) {
      const step1Data = JSON.parse(row.step1_result);
      
      // 如果是新格式（三路评估）
      if (step1Data.info_delivery || step1Data.objection_handling || step1Data.overall_summary) {
        evaluation.info_delivery = step1Data.info_delivery;
        evaluation.objection_handling = step1Data.objection_handling;
        evaluation.overall_summary = step1Data.overall_summary;
      } else {
        // 兼容旧格式（关键信息检查）
        evaluation.step1_result = step1Data;
      }
    }
    
    // 解析step2_result：包含general（其他环节评估）
    if (row.step2_result) {
      const step2Data = JSON.parse(row.step2_result);
      
      // 如果是新格式（三路评估）
      if (Array.isArray(step2Data)) {
        // 将数组格式转换为GeneralEvaluation格式
        evaluation.general = {
          sections: step2Data,
          total_weight: 0,
          weighted_score: 0
        };
      } else if (step2Data.sections) {
        // 已经是GeneralEvaluation格式
        evaluation.general = step2Data;
      } else {
        // 兼容旧格式（整体销售技巧评估）
        evaluation.step2_result = step2Data;
      }
    }
    
    if (row.total_score !== undefined && row.total_score !== null) {
      evaluation.total_score = row.total_score;
    }
    if (row.step1_model) {
      evaluation.step1_model = row.step1_model;
    }
    if (row.step2_model) {
      evaluation.step2_model = row.step2_model;
    }

    return evaluation;
  }
}

export const evaluationService = new EvaluationService();

