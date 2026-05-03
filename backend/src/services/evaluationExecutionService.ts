import { db } from '../models/database';
import {
  Scene,
  MessageRow,
  EvaluationSectionWithPoints,
  InfoDeliveryEvaluation,
  ObjectionHandlingEvaluation,
  GeneralEvaluation,
  FinalEvaluationReport,
  MessageEvaluationDetail,
  SectionEvaluationResult,
  OverallSummary
} from '../types';
import { evaluationStandardService } from './evaluationStandardService';
import { openaiService } from './openaiService';
import { auditService } from './auditService';
import { promptService } from './promptService';
import { evaluationProgressManager } from './evaluationProgressManager';
import { variableService } from './variableService';
import { getGrade, validateGradeMatch } from '../utils/gradeUtils';

/**
 * 评估执行服务
 * 负责执行新版评估标准的三路评估
 */
class EvaluationExecutionService {
  /**
   * 执行完整评估
   * @param conversationId 对话ID
   * @param standardId 评估标准ID
   * @param model AI模型（可选）
   */
  async executeEvaluation(
    conversationId: string,
    standardId: string,
    model?: string
  ): Promise<FinalEvaluationReport> {
    console.log(`\n🎯 开始执行评估 - 对话: ${conversationId}, 标准: ${standardId}`);
    
    // 初始化进度
    evaluationProgressManager.initProgress(conversationId);
    
    try {
    
    // 1. 获取场景信息（评估系统终极改造：优先使用场景自己的评估标准）
    const scene = await this.getSceneByConversationId(conversationId);
    console.log(`✅ 获取场景信息: ${scene?.name || '无场景'}`);
    
    let sections: any[] = [];
    let standardName = '';
    
    // 检查场景是否有自己的评估标准
    if (scene && (scene as any).evaluationStandard) {
      const sceneStandard = (scene as any).evaluationStandard as any;
      console.log(`📋 使用场景独立的评估标准: ${sceneStandard.standard_name}`);
      sections = sceneStandard.sections || [];
      standardName = sceneStandard.standard_name;
    } else {
      // 使用传入的评估标准ID
      const standard = await evaluationStandardService.getStandardWithSections(standardId);
      if (!standard) {
        throw new Error('评估标准不存在');
      }
      console.log(`📋 使用数据库评估标准: ${standard.name}`);
      sections = standard.sections;
      standardName = standard.name;
    }
    
    console.log(`✅ 评估标准: ${standardName}, 共 ${sections.length} 个环节`);
    evaluationProgressManager.updateProgress(conversationId, 'prepare', `准备评估 ${sections.length} 个环节...`, 10);
    
    // 2. 获取对话历史
    const conversationHistory = await this.extractConversationHistory(conversationId);
    console.log(`✅ 获取对话历史: ${conversationHistory.split('\n').length} 条消息`);
    
    // 3. 按类型分组环节
    const infoDeliverySections = sections.filter(s => s.section_type === 'info_delivery');
    const objectionHandlingSections = sections.filter(s => s.section_type === 'objection_handling');
    const generalSections = sections.filter(s => 
      s.section_type !== 'info_delivery' && s.section_type !== 'objection_handling'
    );
    
    console.log(`📊 环节分组: 信息传递(${infoDeliverySections.length}), 异议处理(${objectionHandlingSections.length}), 其他(${generalSections.length})`);
    evaluationProgressManager.updateProgress(conversationId, 'group', '开始三路评估...', 20);
    
    // 5. 执行三路评估（并行，每个任务完成时单独通知）
    const usedModel = model || 'chatbot-faq-azure-gpt-4o';
    
    evaluationProgressManager.updateProgress(conversationId, 'parallel_start', '开始并行评估三路...', 30);
    
    // 使用Promise包装，每个任务完成时立即更新进度
    const infoDeliveryPromise = this.evaluateInfoDelivery(
      conversationId,
      conversationHistory,
      scene,
      infoDeliverySections,
      usedModel
    ).then(result => {
      console.log(`✅ 信息传递评估完成: 得分 ${(result.weighted_score * 100).toFixed(2)}`);
      evaluationProgressManager.updateProgress(conversationId, 'info_delivery_done', '信息传递评估完成', 40);
      return result;
    });
    
    const objectionHandlingPromise = this.evaluateObjectionHandling(
      conversationId,
      conversationHistory,
      scene,
      objectionHandlingSections,
      usedModel
    ).then(result => {
      console.log(`✅ 异议处理评估完成: 得分 ${(result.weighted_score * 100).toFixed(2)}`);
      evaluationProgressManager.updateProgress(conversationId, 'objection_handling_done', '异议处理评估完成', 50);
      return result;
    });
    
    const generalPromise = this.evaluateGeneralSections(
      conversationId,
      conversationHistory,
      generalSections,
      usedModel
    ).then(result => {
      console.log(`✅ 其他环节评估完成: 得分 ${(result.weighted_score * 100).toFixed(2)}`);
      evaluationProgressManager.updateProgress(conversationId, 'general_done', '其他环节评估完成', 60);
      return result;
    });
    
    // 等待所有任务完成
    const [infoDeliveryResult, objectionHandlingResult, generalResult] = await Promise.all([
      infoDeliveryPromise,
      objectionHandlingPromise,
      generalPromise
    ]);
    
    evaluationProgressManager.updateProgress(conversationId, 'parallel_done', '三路评估全部完成', 70);
    
    // 6. 计算总分（0-100）
    const totalScore = (
      infoDeliveryResult.weighted_score +
      objectionHandlingResult.weighted_score +
      generalResult.weighted_score
    ) * 100;
    
    console.log(`🎉 评估完成！总分: ${totalScore.toFixed(2)}`);
    
    // 7. 并行生成小节简报和总体简要报告
    console.log(`\n📊 开始生成简报...`);
    evaluationProgressManager.updateProgress(conversationId, 'summary_start', '生成评估简报...', 90);
    const [infoSummary, objectionSummary, overallSummary] = await Promise.all([
      this.generateInfoDeliverySummary(infoDeliveryResult, conversationId, usedModel),
      this.generateObjectionHandlingSummary(objectionHandlingResult, conversationId, usedModel),
      this.generateOverallSummary(
        infoDeliveryResult,
        objectionHandlingResult,
        generalResult,
        totalScore,
        conversationId,
        usedModel
      )
    ]);
    
    // 8. 更新评估结果
    infoDeliveryResult.overall_summary = infoSummary;
    objectionHandlingResult.overall_summary = objectionSummary;
    
    console.log(`✅ 所有简报生成完成`);
    
    // 9. 构建最终报告
    const { v4: uuidv4 } = await import('uuid');
    const report: FinalEvaluationReport = {
      evaluation_id: uuidv4(),
      conversation_id: conversationId,
      standard_id: standardId,
      standard_name: standardName,  // 使用我们提取的standardName
      info_delivery: infoDeliveryResult,
      objection_handling: objectionHandlingResult,
      general: generalResult,
      overall_summary: overallSummary,
      total_score: totalScore,
      model_used: usedModel,
      evaluated_at: new Date(),
      conversation_history: conversationHistory
    };
    
    // 10. 保存评估记录
    await this.saveEvaluationReport(report);
    
    console.log(`✅ 评估报告已保存，ID: ${report.evaluation_id}`);
    evaluationProgressManager.completeProgress(conversationId);
    
    return report;
    } catch (error) {
      evaluationProgressManager.failProgress(conversationId, error instanceof Error ? error.message : '评估失败');
      throw error;
    }
  }

  /**
   * 信息传递评估
   */
  private async evaluateInfoDelivery(
    conversationId: string,
    conversationHistory: string,
    scene: Scene | null,
    sections: EvaluationSectionWithPoints[],
    model: string
  ): Promise<InfoDeliveryEvaluation> {
    console.log(`\n📦 开始信息传递评估...`);
    
    if (sections.length === 0) {
      console.log(`⚠️  无信息传递环节，跳过`);
      return {
        sections: [],
        overall_summary: '',
        total_weight: 0,
        weighted_score: 0
      };
    }
    
    if (!scene || !scene.keyMessages || scene.keyMessages.length === 0) {
      console.log(`⚠️  场景无关键信息，跳过信息传递评估`);
      return {
        sections: [],
        overall_summary: '',
        total_weight: 0,
        weighted_score: 0
      };
    }
    
    const sectionResults: SectionEvaluationResult[] = [];
    
    for (const section of sections) {
      console.log(`  📝 评估环节: ${section.section_name}`);
      
      // 评估系统终极改造：根据referenced_messages过滤要评估的信息
      const messagesArray = Array.isArray(scene.keyMessages) ? scene.keyMessages : [];
      let messagesToEvaluate: any[] = [];
      
      if (section.referenced_messages && section.referenced_messages.length > 0) {
        // 只评估被引用的信息
        console.log(`    🎯 引用了${section.referenced_messages.length}条关键信息`);
        messagesToEvaluate = messagesArray.filter((msg: any) => {
          const msgId = typeof msg === 'string' ? null : msg.id;
          return msgId && section.referenced_messages!.includes(msgId);  // 使用!断言非null
        });
      } else {
        // 评估所有信息
        messagesToEvaluate = messagesArray;
      }
      
      console.log(`    📊 需要评估${messagesToEvaluate.length}条信息`);
      
      // 批量评估模式：一次性评估所有信息
      let messageDetails: MessageEvaluationDetail[] = [];
      
      if (messagesToEvaluate.length > 0) {
        console.log(`    🚀 使用批量评估模式（一次AI调用评估所有信息）`);
        
        try {
          // 批量评估所有信息
          messageDetails = await this.callAIForBatchInfoDelivery(
            conversationHistory,
            scene.id,
            section.scoring_points,
            model,
            conversationId
          );
          
          console.log(`    ✅ 批量评估完成，评估了${messageDetails.length}条信息`);
        } catch (error) {
          console.error(`    ❌ 批量评估失败，回退到逐条评估: ${error}`);
          
          // 降级处理：回退到逐条评估
          for (let i = 0; i < messagesToEvaluate.length; i++) {
            const message = messagesToEvaluate[i];
            if (!message) continue;
            
            const messageId = typeof message === 'string' ? `KM${String(i + 1).padStart(2, '0')}` : message.id;
            const messageContent = typeof message === 'string' ? message : message.content;
            const semanticPoints = typeof message === 'string' ? [] : (message.semanticPoints || []);
            
            console.log(`    🔍 评估信息 ${messageId}: ${messageContent.substring(0, 30)}...`);
            
            try {
              const aiResult = await this.callAIForInfoDelivery(
                conversationHistory,
                messageContent,
                messageId,
                section.scoring_points,
                model,
                conversationId,
                semanticPoints
              );
              
              messageDetails.push(aiResult);
            } catch (err) {
              console.error(`    ❌ 评估信息 ${messageId} 失败: ${err}`);
            }
          }
        }
      }
      
      // 计算环节得分
      const sectionScore = this.calculateSectionScore(messageDetails);
      
      sectionResults.push({
        section_id: (section as any).id || (section as any).section_id || 'unknown',
        section_name: section.section_name,
        section_type: section.section_type,
        section_weight: section.section_weight,
        message_details: messageDetails,
        section_score: sectionScore
      });
      
      console.log(`  ✅ 环节得分: ${(sectionScore * 100).toFixed(2)}`);
    }
    
    // 计算加权得分
    const totalWeight = sections.reduce((sum, s) => sum + s.section_weight, 0);
    const weightedScore = sectionResults.reduce(
      (sum, result) => sum + result.section_score * result.section_weight,
      0
    );
    
    return {
      sections: sectionResults,
      overall_summary: '',  // TODO: 实现小节简报生成
      total_weight: totalWeight,
      weighted_score: weightedScore
    };
  }

  /**
   * 异议处理评估
   */
  private async evaluateObjectionHandling(
    conversationId: string,
    conversationHistory: string,
    scene: Scene | null,
    sections: EvaluationSectionWithPoints[],
    model: string
  ): Promise<ObjectionHandlingEvaluation> {
    console.log(`\n🛡️  开始异议处理评估...`);
    
    if (sections.length === 0) {
      console.log(`⚠️  无异议处理环节，跳过`);
      return {
        sections: [],
        overall_summary: '',
        total_weight: 0,
        weighted_score: 0
      };
    }
    
    if (!scene || !scene.objectionQA || scene.objectionQA.length === 0) {
      console.log(`⚠️  场景无异议信息，跳过异议处理评估`);
      return {
        sections: [],
        overall_summary: '',
        total_weight: 0,
        weighted_score: 0
      };
    }
    
    const sectionResults: SectionEvaluationResult[] = [];
    
    for (const section of sections) {
      console.log(`  📝 评估环节: ${section.section_name}`);
      
      // 评估系统终极改造：根据referenced_objections过滤要评估的异议
      const objectionsArray = Array.isArray(scene.objectionQA) ? scene.objectionQA : [];
      let objectionsToEvaluate: any[] = [];
      
      if (section.referenced_objections && section.referenced_objections.length > 0) {
        // 只评估被引用的异议
        console.log(`    🎯 引用了${section.referenced_objections.length}条异议`);
        objectionsToEvaluate = objectionsArray.filter((obj: any) => {
          const objId = typeof obj === 'object' && 'id' in obj ? obj.id : null;
          return objId && section.referenced_objections!.includes(objId);
        });
      } else {
        // 评估所有异议
        objectionsToEvaluate = objectionsArray;
      }
      
      console.log(`    📊 需要评估${objectionsToEvaluate.length}条异议`);
      
      // 批量评估模式：一次性评估所有异议
      let messageDetails: MessageEvaluationDetail[] = [];
      
      if (objectionsToEvaluate.length > 0) {
        console.log(`    🚀 使用批量评估模式（一次AI调用评估所有异议）`);
        
        try {
          // 批量评估所有异议
          messageDetails = await this.callAIForBatchObjectionHandling(
            conversationHistory,
            scene.id,
            section.scoring_points,
            model,
            conversationId
          );
          
          console.log(`    ✅ 批量评估完成，评估了${messageDetails.length}条异议`);
        } catch (error) {
          console.error(`    ❌ 批量评估失败，回退到逐条评估: ${error}`);
          
          // 降级处理：回退到逐条评估
          for (let i = 0; i < objectionsToEvaluate.length; i++) {
            const objection = objectionsToEvaluate[i];
            if (!objection) continue;
            
            const objectionId = typeof objection === 'object' && 'id' in objection ? objection.id : `C${String(i + 1).padStart(2, '0')}`;
            const answerSemanticPoints = typeof objection === 'object' && 'answerSemanticPoints' in objection 
              ? (objection.answerSemanticPoints || []) 
              : [];
            
            console.log(`    🔍 评估异议 ${objectionId}: ${objection.question.substring(0, 30)}...`);
            
            try {
              const aiResult = await this.callAIForObjectionHandling(
                conversationHistory,
                objection,
                objectionId,
                section.scoring_points,
                model,
                conversationId,
                answerSemanticPoints
              );
              
              messageDetails.push(aiResult);
            } catch (err) {
              console.error(`    ❌ 评估异议 ${objectionId} 失败: ${err}`);
            }
          }
        }
      }
      
      // 计算环节得分
      const sectionScore = this.calculateSectionScore(messageDetails);
      
      sectionResults.push({
        section_id: section.id,
        section_name: section.section_name,
        section_type: section.section_type,
        section_weight: section.section_weight,
        message_details: messageDetails,
        section_score: sectionScore
      });
      
      console.log(`  ✅ 环节得分: ${(sectionScore * 100).toFixed(2)}`);
    }
    
    // 计算加权得分
    const totalWeight = sections.reduce((sum, s) => sum + s.section_weight, 0);
    const weightedScore = sectionResults.reduce(
      (sum, result) => sum + result.section_score * result.section_weight,
      0
    );
    
    return {
      sections: sectionResults,
      overall_summary: '',  // TODO: 实现小节简报生成
      total_weight: totalWeight,
      weighted_score: weightedScore
    };
  }

  /**
   * 其他环节评估
   */
  private async evaluateGeneralSections(
    conversationId: string,
    conversationHistory: string,
    sections: EvaluationSectionWithPoints[],
    model: string
  ): Promise<GeneralEvaluation> {
    console.log(`\n🎯 开始其他环节评估...`);
    
    if (sections.length === 0) {
      console.log(`⚠️  无其他环节，跳过`);
      return {
        sections: [],
        total_weight: 0,
        weighted_score: 0
      };
    }
    
    const sectionResults: SectionEvaluationResult[] = [];
    
    for (const section of sections) {
      console.log(`  📝 评估环节: ${section.section_name}`);
      
      // 调用 AI 评估这个环节
      const aiResult = await this.callAIForGeneralSection(
        conversationHistory,
        section,
        model,
        conversationId
      );
      
      sectionResults.push(aiResult);
      
      console.log(`  ✅ 环节得分: ${(aiResult.section_score * 100).toFixed(2)}`);
    }
    
    // 计算加权得分
    const totalWeight = sections.reduce((sum, s) => sum + s.section_weight, 0);
    const weightedScore = sectionResults.reduce(
      (sum, result) => sum + result.section_score * result.section_weight,
      0
    );
    
    return {
      sections: sectionResults,
      total_weight: totalWeight,
      weighted_score: weightedScore
    };
  }

  /**
   * 调用 AI 评估单条信息传递
   */
  private async callAIForInfoDelivery(
    conversationHistory: string,
    message: string,
    messageId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>,
    model: string,
    conversationId: string,
    semanticPoints: string[] = []  // 评估系统终极改造：添加语义点参数
  ): Promise<MessageEvaluationDetail> {
    // 构建提示词（从数据库读取，传递语义点）
    const prompt = await this.buildInfoDeliveryPrompt(conversationHistory, message, messageId, scoringPoints, semanticPoints);
    
    // 调用 AI
    const aiResponse = await this.callAI(prompt, model, conversationId, 'info_delivery');
    
    // 解析 AI 响应
    const parsed = this.parseInfoDeliveryResponse(aiResponse, messageId, message, scoringPoints);
    
    return parsed;
  }

  /**
   * 调用 AI 评估单个异议处理
   */
  private async callAIForObjectionHandling(
    conversationHistory: string,
    objection: { question: string; answer: string },
    messageId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>,
    model: string,
    conversationId: string,
    answerSemanticPoints: string[] = []  // 评估系统终极改造：添加答案语义点参数
  ): Promise<MessageEvaluationDetail> {
    // 构建提示词（从数据库读取，传递语义点）
    const prompt = await this.buildObjectionHandlingPrompt(
      conversationHistory,
      objection,
      messageId,
      scoringPoints,
      answerSemanticPoints  // 评估系统终极改造：传递语义点
    );
    
    // 调用 AI
    const aiResponse = await this.callAI(prompt, model, conversationId, 'objection_handling');
    
    // 解析 AI 响应
    const parsed = this.parseObjectionHandlingResponse(
      aiResponse,
      messageId,
      objection.question,
      scoringPoints
    );
    
    return parsed;
  }

  /**
   * 调用 AI 评估单个一般环节
   */
  private async callAIForGeneralSection(
    conversationHistory: string,
    section: EvaluationSectionWithPoints,
    model: string,
    conversationId: string
  ): Promise<SectionEvaluationResult> {
    // 构建提示词（从数据库读取）
    const prompt = await this.buildGeneralSectionPrompt(conversationHistory, section);
    
    // 调用 AI
    const aiResponse = await this.callAI(prompt, model, conversationId, 'general');
    
    // 解析 AI 响应
    const parsed = this.parseGeneralSectionResponse(aiResponse, section);
    
    return parsed;
  }

  /**
   * 批量信息传递评估的AI调用方法
   */
  private async callAIForBatchInfoDelivery(
    conversationHistory: string,
    sceneId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>,
    model: string,
    conversationId: string
  ): Promise<MessageEvaluationDetail[]> {
    // 构建批量评估提示词
    const prompt = await this.buildBatchInfoDeliveryPrompt(conversationHistory, sceneId, scoringPoints);
    
    // 调用 AI
    const aiResponse = await this.callAI(prompt, model, conversationId, 'info_delivery_batch');
    
    // 解析 AI 响应
    const parsed = this.parseBatchInfoDeliveryResponse(aiResponse, scoringPoints);
    
    return parsed;
  }

  /**
   * 批量异议处理评估的AI调用方法
   */
  private async callAIForBatchObjectionHandling(
    conversationHistory: string,
    sceneId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>,
    model: string,
    conversationId: string
  ): Promise<MessageEvaluationDetail[]> {
    // 构建批量评估提示词
    const prompt = await this.buildBatchObjectionHandlingPrompt(conversationHistory, sceneId, scoringPoints);
    
    // 调用 AI
    const aiResponse = await this.callAI(prompt, model, conversationId, 'objection_handling_batch');
    
    // 解析 AI 响应
    const parsed = this.parseBatchObjectionHandlingResponse(aiResponse, scoringPoints);
    
    return parsed;
  }

  /**
   * 通用 AI 调用方法
   */
  private async callAI(
    prompt: string,
    model: string,
    conversationId: string,
    evaluationType: 'info_delivery' | 'objection_handling' | 'general' | 'info_delivery_batch' | 'objection_handling_batch',
    promptInfo?: { id: string; name: string }  // 可选：提示词信息
  ): Promise<string> {
    const startTime = Date.now();
    
    try {
      // 根据模型选择对应的客户端
      const client = openaiService.getClient(model);
      
      // GPT-5/GPT-5.1模型只支持temperature=1，其他模型使用0.3
      const temperature = model.includes('gpt-5') ? 1 : 0.3;
      
      // 构建请求参数
      // GPT-5.1 默认就是低延迟模式，无需额外配置
      const requestParams = {
        model: model,
        messages: [
          { role: 'system' as const, content: prompt }
        ],
        temperature: temperature,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0,
      };
      
      // 直接调用OpenAI API（获取完整响应对象）
      const completion = await client.chat.completions.create(requestParams);
      
      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('No response generated from OpenAI');
      }
      
      const responseTimeMs = Date.now() - startTime;
      
      // 记录完整审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: prompt,  // 保存完整的系统提示词
        userInput: `评估类型: ${evaluationType}`,
        aiRawOutput: response,
        modelUsed: model,
        isParsingSuccessful: true,
        // 完整的API信息
        apiRequestFull: requestParams,
        apiResponseFull: completion,
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: responseTimeMs,
        callType: `evaluation_${evaluationType}`,
        // 提示词追踪
        promptId: promptInfo?.id || undefined,
        promptName: promptInfo?.name || undefined
      });
      
      return response;
    } catch (error) {
      console.error(`❌ AI调用失败 (${evaluationType}):`, error);
      throw new Error(`AI评估失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 调用AI生成简报（带审计日志）
   */
  private async callAIForSummary(
    prompt: string,
    model: string,
    conversationId: string,
    summaryType: 'info_delivery_summary' | 'objection_summary' | 'overall_summary',
    promptInfo?: { id: string; name: string }  // 可选：提示词信息
  ): Promise<string> {
    const startTime = Date.now();
    
    try {
      // 根据模型选择对应的客户端
      const client = openaiService.getClient(model);
      
      // GPT-5/GPT-5.1模型只支持temperature=1，其他模型使用0.3
      const temperature = model.includes('gpt-5') ? 1 : 0.3;
      
      // 构建请求参数
      // GPT-5.1 默认就是低延迟模式，无需额外配置
      const requestParams = {
        model: model,
        messages: [
          { role: 'system' as const, content: prompt }
        ],
        temperature: temperature,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0,
      };
      
      // 直接调用OpenAI API（获取完整响应对象）
      const completion = await client.chat.completions.create(requestParams);
      
      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('No response generated from OpenAI');
      }
      
      const responseTimeMs = Date.now() - startTime;
      
      // 记录完整审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: prompt,  // 保存完整的系统提示词
        userInput: `简报类型: ${summaryType}`,
        aiRawOutput: response,
        modelUsed: model,
        isParsingSuccessful: true,
        // 完整的API信息
        apiRequestFull: requestParams,
        apiResponseFull: completion,
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: responseTimeMs,
        callType: `evaluation_${summaryType}`,
        // 提示词追踪
        promptId: promptInfo?.id || undefined,
        promptName: promptInfo?.name || undefined
      });
      
      return response;
    } catch (error) {
      console.error(`❌ AI生成简报失败 (${summaryType}):`, error);
      throw new Error(`生成简报失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 构建批量信息传递评估提示词（使用新变量系统）
   */
  private async buildBatchInfoDeliveryPrompt(
    conversationHistory: string,
    sceneId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>
  ): Promise<string> {
    try {
      // 从数据库获取prompt模板
      const prompt = await promptService.getPromptById('prompt_eval_info_delivery_batch');
      
      // 格式化评分要点
      const pointsText = scoringPoints.map((p, i) => 
        `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
      ).join('\n');
      
      // 使用新变量系统获取格式化的关键信息及语义点
      const keyMessagesWithSemanticPoints = await variableService.generateKeyMessagesWithSemanticPoints(sceneId);
      
      // 准备变量
      const variables = {
        conversation_history: conversationHistory,
        key_messages_with_semantic_points: keyMessagesWithSemanticPoints,
        eval_standards: pointsText
      };
      
      // 使用promptService统一替换变量
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      return renderedPrompt;
    } catch (error) {
      console.error(`❌ 获取批量信息传递评估prompt失败，使用fallback: ${error}`);
      // Fallback到硬编码版本
      return this.buildBatchInfoDeliveryPromptFallback(conversationHistory, sceneId, scoringPoints);
    }
  }

  /**
   * 批量信息传递评估提示词Fallback（硬编码版本）
   */
  private async buildBatchInfoDeliveryPromptFallback(
    conversationHistory: string,
    sceneId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>
  ): Promise<string> {
    const pointsText = scoringPoints.map((p, i) => 
      `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
    ).join('\n');
    
    // 使用变量服务获取格式化的关键信息
    const keyMessagesWithSemanticPoints = await variableService.generateKeyMessagesWithSemanticPoints(sceneId);
    
    return `你是一个资深的培训师，擅长评估销售拜访中的信息传递情况。

<任务>
评估学员在对话中对以下所有关键信息的传递情况。请对每条信息进行独立评估。
</任务>

<关键信息列表>
${keyMessagesWithSemanticPoints}
</关键信息列表>

<对话历史>
${conversationHistory}
</对话历史>

<评分要点>
${pointsText}
</评分要点>

<输出格式>
请以JSON格式输出评估结果，返回一个数组，每个元素对应一条关键信息的评估：
\`\`\`json
{
  "evaluations": [
    {
      "message_id": "信息ID",
      "delivery_status": "完全传递 | 部分传递 | 未传递",
      "actual_content": "学员的实际表述内容（如果有）",
      "issue_description": "问题说明（仅当非完全传递时填写）",
      "message_score": 0.0到1.0之间的分数,
      "point_scores": [
        {
          "point_id": "评分点ID",
          "point_name": "评分点名称",
          "score": 0.0到1.0之间的分数,
          "comment": "评分说明"
        }
      ]
    }
  ]
}
\`\`\`

请确保：
1. 对每条关键信息都进行评估
2. 评估时参考语义点，确认学员是否传递了核心要点
3. 如果学员完全传递了信息，delivery_status为"完全传递"
4. 如果学员部分传递或表述不准确，delivery_status为"部分传递"
5. 如果学员完全没有提及该信息，delivery_status为"未传递"
</输出格式>`;
  }

  /**
   * 构建信息传递评估提示词（从数据库读取）
   */
  private async buildInfoDeliveryPrompt(
    conversationHistory: string,
    message: string,
    messageId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>,
    semanticPoints: string[] = []  // 评估系统终极改造：添加语义点参数
  ): Promise<string> {
    try {
      // 从数据库获取prompt模板
      const prompt = await promptService.getPromptById('prompt_eval_info_delivery_v2');
      
      // 格式化评分要点
      const pointsText = scoringPoints.map((p, i) => 
        `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
      ).join('\n');
      
      // 格式化语义点（评估系统终极改造）
      const semanticPointsText = semanticPoints.length > 0
        ? `\n\n语义点：\n${semanticPoints.map(sp => `- ${sp}`).join('\n')}`
        : '';
      
      // 准备变量
      const variables = {
        conversation_history: conversationHistory,
        message_id: messageId,
        message_content: message + semanticPointsText,  // 将语义点附加到消息内容
        eval_standards: pointsText
      };
      
      // 使用promptService统一替换变量
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      return renderedPrompt;
    } catch (error) {
      console.error(`❌ 获取信息传递评估prompt失败，使用fallback: ${error}`);
      // Fallback到硬编码版本
      return this.buildInfoDeliveryPromptFallback(conversationHistory, message, messageId, scoringPoints, semanticPoints);
    }
  }

  /**
   * 信息传递评估提示词Fallback（硬编码版本）
   */
  private buildInfoDeliveryPromptFallback(
    conversationHistory: string,
    message: string,
    messageId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>,
    semanticPoints: string[] = []  // 评估系统终极改造：添加语义点
  ): string {
    const pointsText = scoringPoints.map((p, i) => 
      `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
    ).join('\n');
    
    // 格式化语义点
    const semanticPointsText = semanticPoints.length > 0
      ? `\n\n语义点：\n${semanticPoints.map(sp => `- ${sp}`).join('\n')}`
      : '';
    
    return `你是一个资深的培训师，擅长评估销售拜访中的信息传递情况。

<任务>
评估学员在对话中对以下关键信息的传递情况。
</任务>

<关键信息>
ID: ${messageId}
内容: ${message}${semanticPointsText}
</关键信息>

<对话历史>
${conversationHistory}
</对话历史>

<评分要点>
${pointsText}
</评分要点>

<输出格式>
请以JSON格式输出评估结果：
\`\`\`json
{
  "delivery_status": "完整传达 | 不完整传达 | 错误传达 | 未传达",
  "actual_content": "学员的实际表述内容（如果有）",
  "issue_description": "问题说明（仅当非完整传达时填写）",
  "scoring_points_met": [
    {
      "point_name": "要点名称",
      "is_met": true/false,
      "reason": "简要说明"
    }
  ]
}
\`\`\`
</输出格式>

<注意事项>
1. 严格根据对话历史判断，不要臆测
2. 每个评分要点都要明确判断是否符合
3. 如果信息未传达或错误传达，要说明具体问题
</注意事项>`;
  }

  /**
   * 构建批量异议处理评估提示词（使用新变量系统）
   */
  private async buildBatchObjectionHandlingPrompt(
    conversationHistory: string,
    sceneId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>
  ): Promise<string> {
    try {
      // 从数据库获取prompt模板
      const prompt = await promptService.getPromptById('prompt_eval_objection_handling_batch');
      
      // 格式化评分要点
      const pointsText = scoringPoints.map((p, i) => 
        `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
      ).join('\n');
      
      // 使用新变量系统获取格式化的异议处理信息及语义点
      const objectionsWithSemanticPoints = await variableService.generateObjectionsWithSemanticPoints(sceneId);
      
      // 准备变量
      const variables = {
        conversation_history: conversationHistory,
        objections_with_semantic_points: objectionsWithSemanticPoints,
        eval_standards: pointsText
      };
      
      // 使用promptService统一替换变量
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      return renderedPrompt;
    } catch (error) {
      console.error(`❌ 获取批量异议处理评估prompt失败，使用fallback: ${error}`);
      // Fallback到硬编码版本
      return this.buildBatchObjectionHandlingPromptFallback(conversationHistory, sceneId, scoringPoints);
    }
  }

  /**
   * 批量异议处理评估提示词Fallback（硬编码版本）
   */
  private async buildBatchObjectionHandlingPromptFallback(
    conversationHistory: string,
    sceneId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>
  ): Promise<string> {
    const pointsText = scoringPoints.map((p, i) => 
      `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
    ).join('\n');
    
    // 使用变量服务获取格式化的异议处理信息
    const objectionsWithSemanticPoints = await variableService.generateObjectionsWithSemanticPoints(sceneId);
    
    return `你是一个资深的培训师，擅长评估销售拜访中的异议处理情况。

<任务>
评估学员在对话中对以下所有客户异议的处理情况。请对每个异议进行独立评估。
</任务>

<异议处理列表>
${objectionsWithSemanticPoints}
</异议处理列表>

<对话历史>
${conversationHistory}
</对话历史>

<评分要点>
${pointsText}
</评分要点>

<输出格式>
请以JSON格式输出评估结果，返回一个数组，每个元素对应一个异议的评估：
\`\`\`json
{
  "evaluations": [
    {
      "message_id": "异议ID",
      "delivery_status": "完整处理 | 不完整处理 | 错误处理 | 未处理",
      "actual_content": "学员的实际回应内容（如果有）",
      "issue_description": "问题说明（仅当非完整处理时填写）",
      "message_score": 0.0到1.0之间的分数,
      "point_scores": [
        {
          "point_id": "评分点ID",
          "point_name": "评分点名称",
          "score": 0.0到1.0之间的分数,
          "comment": "评分说明"
        }
      ]
    }
  ]
}
\`\`\`

请确保：
1. 对每个客户异议都进行评估
2. 评估时参考回应策略的语义点，确认学员是否正确处理了异议
3. 如果学员完整且正确地处理了异议，delivery_status为"完整处理"
4. 如果学员处理了但不完整或不准确，delivery_status为"不完整处理"
5. 如果学员的处理方式错误，delivery_status为"错误处理"
6. 如果学员完全没有处理该异议，delivery_status为"未处理"
</输出格式>`;
  }

  /**
   * 构建异议处理评估提示词（从数据库读取）
   */
  private async buildObjectionHandlingPrompt(
    conversationHistory: string,
    objection: { question: string; answer: string },
    messageId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>,
    answerSemanticPoints: string[] = []  // 评估系统终极改造：添加答案语义点参数
  ): Promise<string> {
    try {
      // 从数据库获取prompt模板
      const prompt = await promptService.getPromptById('prompt_eval_objection_handling_v2');
      
      // 格式化评分要点
      const pointsText = scoringPoints.map((p, i) => 
        `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
      ).join('\n');
      
      // 格式化答案语义点（评估系统终极改造）
      const semanticPointsText = answerSemanticPoints.length > 0
        ? `\n\n回应策略的语义点（评估时需要确认这些要点是否都体现）：\n${answerSemanticPoints.map(sp => `- ${sp}`).join('\n')}`
        : '';
      
      // 准备变量
      const variables = {
        conversation_history: conversationHistory,
        message_id: messageId,
        objection_question: objection.question,
        objection_answer: objection.answer + semanticPointsText,  // 将语义点附加到回应策略
        eval_standards: pointsText
      };
      
      // 使用promptService统一替换变量
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      return renderedPrompt;
    } catch (error) {
      console.error(`❌ 获取异议处理评估prompt失败，使用fallback: ${error}`);
      // Fallback到硬编码版本
      return this.buildObjectionHandlingPromptFallback(conversationHistory, objection, messageId, scoringPoints, answerSemanticPoints);
    }
  }

  /**
   * 异议处理评估提示词Fallback（硬编码版本）
   */
  private buildObjectionHandlingPromptFallback(
    conversationHistory: string,
    objection: { question: string; answer: string },
    messageId: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>,
    answerSemanticPoints: string[] = []  // 评估系统终极改造：添加答案语义点参数
  ): string {
    const pointsText = scoringPoints.map((p, i) => 
      `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
    ).join('\n');
    
    // 格式化答案语义点（评估系统终极改造）
    const semanticPointsText = answerSemanticPoints.length > 0
      ? `\n\n回应策略的语义点（评估时需要确认这些要点是否都体现）：\n${answerSemanticPoints.map(sp => `- ${sp}`).join('\n')}`
      : '';
    
    return `你是一个资深的培训师，擅长评估销售拜访中的异议处理情况。

<任务>
评估学员在对话中对以下异议的处理情况。
</任务>

<异议信息>
ID: ${messageId}
客户异议: ${objection.question}
建议回应: ${objection.answer}${semanticPointsText}
</异议信息>

<对话历史>
${conversationHistory}
</对话历史>

<评分要点>
${pointsText}
</评分要点>

<输出格式>
请以JSON格式输出评估结果：
\`\`\`json
{
  "delivery_status": "完整处理 | 不完整处理 | 错误处理 | 未处理",
  "actual_content": "学员的实际回应内容（如果有）",
  "issue_description": "问题说明（仅当非完整处理时填写）",
  "scoring_points_met": [
    {
      "point_name": "要点名称",
      "is_met": true/false,
      "reason": "简要说明"
    }
  ]
}
\`\`\`
</输出格式>

<注意事项>
1. 严格根据对话历史判断，不要臆测
2. 每个评分要点都要明确判断是否符合
3. 如果异议未处理或处理不当，要说明具体问题
</注意事项>`;
  }

  /**
   * 构建一般环节评估提示词（从数据库读取）
   */
  private async buildGeneralSectionPrompt(
    conversationHistory: string,
    section: EvaluationSectionWithPoints
  ): Promise<string> {
    try {
      // 从数据库获取prompt模板
      const prompt = await promptService.getPromptById('prompt_eval_general_sections_v2');
      
      // 格式化评分要点
      const pointsText = section.scoring_points.map((p, i) => 
        `${i + 1}. ${p.point_name}${p.point_description ? `: ${p.point_description}` : ''} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
      ).join('\n');
      
      // 准备变量
      const variables = {
        conversation_history: conversationHistory,
        section_name: section.section_name,
        eval_standards: pointsText
      };
      
      // 使用promptService统一替换变量
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      return renderedPrompt;
    } catch (error) {
      console.error(`❌ 获取一般环节评估prompt失败，使用fallback: ${error}`);
      // Fallback到硬编码版本
      return this.buildGeneralSectionPromptFallback(conversationHistory, section);
    }
  }

  /**
   * 一般环节评估提示词Fallback（硬编码版本）
   */
  private buildGeneralSectionPromptFallback(
    conversationHistory: string,
    section: EvaluationSectionWithPoints
  ): string {
    const pointsText = section.scoring_points.map((p, i) => 
      `${i + 1}. ${p.point_name}${p.point_description ? `: ${p.point_description}` : ''} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
    ).join('\n');
    
    return `你是一个资深的培训师，擅长评估销售拜访的各个环节。

<任务>
评估学员在「${section.section_name}」环节的表现。
</任务>

<对话历史>
${conversationHistory}
</对话历史>

<评分要点>
${pointsText}
</评分要点>

<输出格式>
请以JSON格式输出评估结果：
\`\`\`json
{
  "scoring_points_met": [
    {
      "point_name": "要点名称",
      "is_met": true/false,
      "reason": "简要说明"
    }
  ],
  "comprehensive_review": "对该环节的整体评价（2-3句话）",
  "strengths": ["优势1", "优势2"],
  "improvements": ["改进建议1", "改进建议2"]
}
\`\`\`
</输出格式>

<注意事项>
1. 严格根据对话历史判断，不要臆测
2. 每个评分要点都要明确判断是否符合
3. 综合评价要简洁有力，优势和改进建议要具体可行
</注意事项>`;
  }

  /**
   * 解析信息传递评估响应
   */
  private parseInfoDeliveryResponse(
    aiResponse: string,
    messageId: string,
    messageContent: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>
  ): MessageEvaluationDetail {
    try {
      // 提取JSON
      const jsonMatch = aiResponse.match(/```json\s*([\s\S]*?)\s*```/) || 
                       aiResponse.match(/\{[\s\S]*\}/);
      
      if (!jsonMatch) {
        throw new Error('无法从AI响应中提取JSON');
      }
      
      const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      
      // 映射评分要点（使用新的档位系统）
      const scoringPointsMet = scoringPoints.map(point => {
        const aiPoint = parsed.scoring_points_met?.find(
          (p: any) => p.point_name === point.point_name
        );
        
        // 获取AI给出的分数（0-100），如果旧格式只有is_met，则转换为分数
        let score = aiPoint?.score || 0;
        if (score === 0 && aiPoint?.is_met) {
          score = 80;  // 旧格式的is_met=true转换为80分（较好）
        }
        
        // 获取AI给出的档位，如果没有或不匹配，则根据分数计算
        let grade = aiPoint?.grade || getGrade(score);
        
        // 验证档位和分数是否匹配
        if (!validateGradeMatch(score, grade)) {
          console.warn(`⚠️  档位不匹配: ${point.point_name} - score=${score}, grade=${grade}, 重新计算为=${getGrade(score)}`);
          grade = getGrade(score);
        }
        
        return {
          point_id: point.id,
          point_name: point.point_name,
          score: score,
          grade: grade,
          point_weight: point.point_weight,
          comment: aiPoint?.comment,
          is_met: score >= 60  // 向后兼容
        };
      });
      
      // 计算消息得分（基于分数的加权平均）
      const messageScore = scoringPointsMet.reduce(
        (sum, p) => sum + (p.score / 100) * p.point_weight,
        0
      );
      
      return {
        message_id: messageId,
        message_content: messageContent,
        delivery_status: parsed.delivery_status || '未传达',
        actual_content: parsed.actual_content,
        issue_description: parsed.issue_description,
        scoring_points_met: scoringPointsMet,
        message_score: messageScore
      };
    } catch (error) {
      console.error(`❌ 解析信息传递评估响应失败:`, error);
      console.error(`原始响应:`, aiResponse);
      
      // 降级处理：返回默认结果（使用新的档位系统）
      return {
        message_id: messageId,
        message_content: messageContent,
        delivery_status: '未传达',
        issue_description: 'AI评估失败，无法解析响应',
        scoring_points_met: scoringPoints.map(p => ({
          point_id: p.id,
          point_name: p.point_name,
          score: 0,
          grade: '极差' as const,
          point_weight: p.point_weight,
          comment: 'AI评估失败',
          is_met: false
        })),
        message_score: 0
      };
    }
  }

  /**
   * 解析异议处理评估响应
   */
  private parseObjectionHandlingResponse(
    aiResponse: string,
    messageId: string,
    objectionContent: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>
  ): MessageEvaluationDetail {
    // 与信息传递类似的解析逻辑
    return this.parseInfoDeliveryResponse(aiResponse, messageId, objectionContent, scoringPoints);
  }

  /**
   * 解析一般环节评估响应
   */
  /**
   * 解析批量信息传递评估响应
   */
  private parseBatchInfoDeliveryResponse(
    aiResponse: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>
  ): MessageEvaluationDetail[] {
    try {
      // 提取JSON
      const jsonMatch = aiResponse.match(/```json\s*([\s\S]*?)\s*```/) || 
                       aiResponse.match(/\{[\s\S]*\}/);
      
      if (!jsonMatch) {
        throw new Error('无法从AI响应中提取JSON');
      }
      
      const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      
      if (!parsed.evaluations || !Array.isArray(parsed.evaluations)) {
        throw new Error('AI响应中缺少evaluations数组');
      }
      
      // 处理每条信息的评估结果，转换为MessageEvaluationDetail格式
      return parsed.evaluations.map((evaluation: any) => {
        // 映射评分要点，转换为scoring_points_met格式（使用新的档位系统）
        const scoringPointsMet = scoringPoints.map(point => {
          const aiPoint = evaluation.point_scores?.find(
            (p: any) => p.point_id === point.id || p.point_name === point.point_name
          );
          
          // 获取AI给出的分数（0-100）
          const score = aiPoint?.score || 0;
          
          // 获取AI给出的档位，如果没有或不匹配，则根据分数计算
          let grade = aiPoint?.grade || getGrade(score);
          
          // 验证档位和分数是否匹配，如果不匹配，以分数为准重新计算档位
          if (!validateGradeMatch(score, grade)) {
            console.warn(`⚠️  档位不匹配: ${point.point_name} - score=${score}, grade=${grade}, 重新计算为=${getGrade(score)}`);
            grade = getGrade(score);
          }
          
          return {
            point_id: point.id,
            point_name: point.point_name,
            score: score,                    // 0-100的具体分数
            grade: grade,                    // 档位
            point_weight: point.point_weight,
            comment: aiPoint?.comment,
            // 向后兼容：保留is_met字段
            is_met: score >= 60              // 60分以上视为符合
          };
        });
        
        // 计算消息得分（基于分数的加权平均，0-1范围）
        const messageScore = scoringPointsMet.reduce(
          (sum, p) => sum + (p.score / 100) * p.point_weight,
          0
        );
        
        return {
          message_id: evaluation.message_id,
          message_content: evaluation.actual_content || '',
          delivery_status: evaluation.delivery_status as any,
          actual_content: evaluation.actual_content,
          issue_description: evaluation.issue_description,
          scoring_points_met: scoringPointsMet,
          message_score: messageScore
        };
      });
    } catch (error) {
      console.error(`❌ 解析批量信息传递评估响应失败:`, error);
      console.error(`原始响应:`, aiResponse);
      
      // 降级处理：返回空数组
      throw new Error(`批量信息传递评估解析失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 解析批量异议处理评估响应
   */
  private parseBatchObjectionHandlingResponse(
    aiResponse: string,
    scoringPoints: Array<{ id: string; point_name: string; point_weight: number }>
  ): MessageEvaluationDetail[] {
    try {
      // 提取JSON
      const jsonMatch = aiResponse.match(/```json\s*([\s\S]*?)\s*```/) || 
                       aiResponse.match(/\{[\s\S]*\}/);
      
      if (!jsonMatch) {
        throw new Error('无法从AI响应中提取JSON');
      }
      
      const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      
      if (!parsed.evaluations || !Array.isArray(parsed.evaluations)) {
        throw new Error('AI响应中缺少evaluations数组');
      }
      
      // 处理每个异议的评估结果，转换为MessageEvaluationDetail格式
      return parsed.evaluations.map((evaluation: any) => {
        // 映射评分要点，转换为scoring_points_met格式（使用新的档位系统）
        const scoringPointsMet = scoringPoints.map(point => {
          const aiPoint = evaluation.point_scores?.find(
            (p: any) => p.point_id === point.id || p.point_name === point.point_name
          );
          
          // 获取AI给出的分数（0-100）
          const score = aiPoint?.score || 0;
          
          // 获取AI给出的档位，如果没有或不匹配，则根据分数计算
          let grade = aiPoint?.grade || getGrade(score);
          
          // 验证档位和分数是否匹配，如果不匹配，以分数为准重新计算档位
          if (!validateGradeMatch(score, grade)) {
            console.warn(`⚠️  档位不匹配: ${point.point_name} - score=${score}, grade=${grade}, 重新计算为=${getGrade(score)}`);
            grade = getGrade(score);
          }
          
          return {
            point_id: point.id,
            point_name: point.point_name,
            score: score,                    // 0-100的具体分数
            grade: grade,                    // 档位
            point_weight: point.point_weight,
            comment: aiPoint?.comment,
            // 向后兼容：保留is_met字段
            is_met: score >= 60              // 60分以上视为符合
          };
        });
        
        // 计算消息得分（基于分数的加权平均，0-1范围）
        const messageScore = scoringPointsMet.reduce(
          (sum, p) => sum + (p.score / 100) * p.point_weight,
          0
        );
        
        return {
          message_id: evaluation.message_id,
          message_content: evaluation.actual_content || '',
          delivery_status: evaluation.delivery_status as any,
          actual_content: evaluation.actual_content,
          issue_description: evaluation.issue_description,
          scoring_points_met: scoringPointsMet,
          message_score: messageScore
        };
      });
    } catch (error) {
      console.error(`❌ 解析批量异议处理评估响应失败:`, error);
      console.error(`原始响应:`, aiResponse);
      
      // 降级处理：返回空数组
      throw new Error(`批量异议处理评估解析失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  private parseGeneralSectionResponse(
    aiResponse: string,
    section: EvaluationSectionWithPoints
  ): SectionEvaluationResult {
    try {
      // 提取JSON
      const jsonMatch = aiResponse.match(/```json\s*([\s\S]*?)\s*```/) || 
                       aiResponse.match(/\{[\s\S]*\}/);
      
      if (!jsonMatch) {
        throw new Error('无法从AI响应中提取JSON');
      }
      
      const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      
      // 映射评分要点（使用新的档位系统）
      const scoringPointsMet = section.scoring_points.map(point => {
        const aiPoint = parsed.scoring_points_met?.find(
          (p: any) => p.point_name === point.point_name
        );
        
        // 获取AI给出的分数（0-100）
        const score = aiPoint?.score || 0;
        
        // 获取AI给出的档位，如果没有或不匹配，则根据分数计算
        let grade = aiPoint?.grade || getGrade(score);
        
        // 验证档位和分数是否匹配，如果不匹配，以分数为准重新计算档位
        if (!validateGradeMatch(score, grade)) {
          console.warn(`⚠️  档位不匹配: ${point.point_name} - score=${score}, grade=${grade}, 重新计算为=${getGrade(score)}`);
          grade = getGrade(score);
        }
        
        return {
          point_id: point.id,
          point_name: point.point_name,
          score: score,                    // 0-100的具体分数
          grade: grade,                    // 档位
          point_weight: point.point_weight,
          comment: aiPoint?.comment,
          // 向后兼容：保留is_met字段
          is_met: score >= 60              // 60分以上视为符合
        };
      });
      
      // 计算环节得分（基于分数的加权平均，0-1范围）
      const sectionScore = scoringPointsMet.reduce(
        (sum, p) => sum + (p.score / 100) * p.point_weight,
        0
      );
      
      return {
        section_id: section.id,
        section_name: section.section_name,
        section_type: section.section_type,
        section_weight: section.section_weight,
        scoring_points_met: scoringPointsMet,
        section_score: sectionScore,
        comprehensive_review: parsed.comprehensive_review,
        strengths: parsed.strengths || [],
        improvements: parsed.improvements || []
      };
    } catch (error) {
      console.error(`❌ 解析一般环节评估响应失败:`, error);
      console.error(`原始响应:`, aiResponse);
      
      // 降级处理：返回默认结果（使用新的档位系统）
      return {
        section_id: section.id,
        section_name: section.section_name,
        section_type: section.section_type,
        section_weight: section.section_weight,
        scoring_points_met: section.scoring_points.map(p => ({
          point_id: p.id,
          point_name: p.point_name,
          score: 0,                    // 0分
          grade: '极差' as const,      // 极差档位
          point_weight: p.point_weight,
          comment: 'AI评估失败',
          is_met: false                // 向后兼容
        })),
        section_score: 0,
        comprehensive_review: 'AI评估失败，无法解析响应'
      };
    }
  }

  /**
   * 计算环节得分（基于消息详情）
   */
  private calculateSectionScore(messageDetails: MessageEvaluationDetail[]): number {
    if (messageDetails.length === 0) {
      return 0;
    }
    
    // 平均所有消息的得分
    const totalScore = messageDetails.reduce((sum, detail) => sum + detail.message_score, 0);
    return totalScore / messageDetails.length;
  }

  /**
   * 提取对话历史
   */
  private async extractConversationHistory(conversationId: string): Promise<string> {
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
   * 根据对话ID获取场景信息
   */
  private async getSceneByConversationId(conversationId: string): Promise<Scene | null> {
    try {
      const conversation = await db.get<{ task_id: string }>(
        'SELECT task_id FROM conversations WHERE id = ?',
        [conversationId]
      );

      if (!conversation?.task_id) {
        return null;
      }

      const sceneRow = await db.get<any>(
        'SELECT * FROM scenes WHERE id = ?',
        [conversation.task_id]
      );

      if (!sceneRow) {
        return null;
      }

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
   * 保存评估报告到数据库
   */
  private async saveEvaluationReport(report: FinalEvaluationReport): Promise<void> {
    await db.run(
      `INSERT INTO conversation_evaluations 
       (id, conversation_id, standard_id, step1_result, step2_result, total_score, step1_model, conversation_history, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        report.evaluation_id,
        report.conversation_id,
        report.standard_id,
        JSON.stringify({
          info_delivery: report.info_delivery,
          objection_handling: report.objection_handling,
          overall_summary: report.overall_summary  // 【新增】保存总体简要报告
        }),
        JSON.stringify(report.general),
        report.total_score,
        report.model_used,
        report.conversation_history,
        report.evaluated_at.toISOString()
      ]
    );
    
    console.log(`💾 评估报告已保存: ${report.evaluation_id}`);
  }

  /**
   * 生成信息传递小节简报
   */
  private async generateInfoDeliverySummary(
    deliveryEvaluation: InfoDeliveryEvaluation,
    conversationId: string,
    model: string
  ): Promise<string> {
    try {
      console.log(`\n📝 生成信息传递小节简报...`);
      
      // 1. 获取prompt
      const prompt = await promptService.getPromptById('prompt_info_delivery_summary');
      
      // 2. 构建输入数据（格式化评估详情）
      const deliveryDetails = this.formatInfoDeliveryDetails(deliveryEvaluation);
      
      // 3. 准备变量并渲染prompt
      const variables = {
        delivery_details: deliveryDetails
      };
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      // 4. 调用AI（带完整审计日志）
      const aiResponse = await this.callAIForSummary(
        renderedPrompt,
        model,
        conversationId,
        'info_delivery_summary'
      );
      
      // 5. 解析JSON
      const parsed = this.parseJSONResponse(aiResponse);
      const summary = parsed.section_summary || '';
      
      console.log(`✅ 信息传递小节简报生成成功: ${summary.substring(0, Math.min(50, summary.length))}...`);
      return summary;
      
    } catch (error) {
      console.error('❌ 生成信息传递小节简报失败:', error);
      return ''; // 返回空字符串作为fallback
    }
  }

  /**
   * 生成异议处理小节简报
   */
  private async generateObjectionHandlingSummary(
    objectionEvaluation: ObjectionHandlingEvaluation,
    conversationId: string,
    model: string
  ): Promise<string> {
    try {
      console.log(`\n📝 生成异议处理小节简报...`);
      
      // 1. 获取prompt
      const prompt = await promptService.getPromptById('prompt_objection_handling_summary');
      
      // 2. 构建输入数据
      const objectionDetails = this.formatObjectionHandlingDetails(objectionEvaluation);
      
      // 3. 准备变量并渲染prompt
      const variables = {
        objection_details: objectionDetails
      };
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      // 4. 调用AI（带完整审计日志）
      const aiResponse = await this.callAIForSummary(
        renderedPrompt,
        model,
        conversationId,
        'objection_summary'
      );
      
      // 5. 解析JSON
      const parsed = this.parseJSONResponse(aiResponse);
      const summary = parsed.section_summary || '';
      
      console.log(`✅ 异议处理小节简报生成成功: ${summary.substring(0, Math.min(50, summary.length))}...`);
      return summary;
      
    } catch (error) {
      console.error('❌ 生成异议处理小节简报失败:', error);
      return '';
    }
  }

  /**
   * 生成总体简要报告
   */
  private async generateOverallSummary(
    infoDelivery: InfoDeliveryEvaluation,
    objectionHandling: ObjectionHandlingEvaluation,
    general: GeneralEvaluation,
    totalScore: number,
    conversationId: string,
    model: string
  ): Promise<OverallSummary> {
    try {
      console.log(`\n📊 生成总体简要报告...`);
      
      // 1. 获取prompt
      const prompt = await promptService.getPromptById('prompt_overall_summary');
      
      // 2. 构建输入数据
      const infoDeliveryDetails = this.formatInfoDeliveryDetails(infoDelivery);
      const objectionHandlingDetails = this.formatObjectionHandlingDetails(objectionHandling);
      const generalDetails = this.formatGeneralDetails(general);
      
      // 3. 准备变量并渲染prompt
      const variables = {
        info_delivery_details: infoDeliveryDetails,
        objection_handling_details: objectionHandlingDetails,
        general_details: generalDetails,
        total_score: totalScore.toFixed(2)
      };
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      // 4. 调用AI（带完整审计日志）
      const aiResponse = await this.callAIForSummary(
        renderedPrompt,
        model,
        conversationId,
        'overall_summary'
      );
      
      // 5. 解析JSON
      const parsed = this.parseJSONResponse(aiResponse);
      const summary: OverallSummary = {
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 3) : [],
        improvements: Array.isArray(parsed.improvements) ? parsed.improvements.slice(0, 3) : []
      };
      
      console.log(`✅ 总体简要报告生成成功: ${summary.strengths.length}个优势, ${summary.improvements.length}个改进点`);
      return summary;
      
    } catch (error) {
      console.error('❌ 生成总体简要报告失败:', error);
      return { strengths: [], improvements: [] };
    }
  }

  /**
   * 格式化信息传递评估详情
   */
  private formatInfoDeliveryDetails(evaluation: InfoDeliveryEvaluation): string {
    if (!evaluation.sections || evaluation.sections.length === 0) {
      return '无信息传递环节';
    }
    
    let result = `## 信息传递评估详情\n\n`;
    result += `加权得分: ${(evaluation.weighted_score * 100).toFixed(2)}分\n\n`;
    
    for (const section of evaluation.sections) {
      result += `### 环节: ${section.section_name}\n`;
      result += `得分: ${(section.section_score * 100).toFixed(2)}分\n`;
      
      if (section.message_details && section.message_details.length > 0) {
        result += `\n关键信息传递情况:\n`;
        for (const msg of section.message_details) {
          const label = msg.message_content || msg.message_id;
          result += `- ${label}: 传递状态=${msg.delivery_status || 'N/A'}, 得分=${(msg.message_score * 100).toFixed(0)}分\n`;
          if (msg.issue_description) {
            result += `  问题说明: ${msg.issue_description}\n`;
          }
          if (msg.actual_content) {
            result += `  实际表述: ${msg.actual_content}\n`;
          }
        }
      }
      result += `\n`;
    }
    
    return result;
  }

  /**
   * 格式化异议处理评估详情
   */
  private formatObjectionHandlingDetails(evaluation: ObjectionHandlingEvaluation): string {
    if (!evaluation.sections || evaluation.sections.length === 0) {
      return '无异议处理环节';
    }
    
    let result = `## 异议处理评估详情\n\n`;
    result += `加权得分: ${(evaluation.weighted_score * 100).toFixed(2)}分\n\n`;
    
    for (const section of evaluation.sections) {
      result += `### 环节: ${section.section_name}\n`;
      result += `得分: ${(section.section_score * 100).toFixed(2)}分\n`;
      
      if (section.message_details && section.message_details.length > 0) {
        result += `\n异议处理情况:\n`;
        for (const msg of section.message_details) {
          const label = msg.message_content || msg.message_id;
          result += `- ${label}: 得分=${(msg.message_score * 100).toFixed(0)}分\n`;
          if (msg.issue_description) {
            result += `  问题说明: ${msg.issue_description}\n`;
          }
          if (msg.actual_content) {
            result += `  实际表述: ${msg.actual_content}\n`;
          }
        }
      }
      result += `\n`;
    }
    
    return result;
  }

  /**
   * 格式化其他环节评估详情
   */
  private formatGeneralDetails(evaluation: GeneralEvaluation): string {
    if (!evaluation.sections || evaluation.sections.length === 0) {
      return '无其他环节';
    }
    
    let result = `## 其他环节评估详情\n\n`;
    result += `加权得分: ${(evaluation.weighted_score * 100).toFixed(2)}分\n\n`;
    
    for (const section of evaluation.sections) {
      result += `### 环节: ${section.section_name}\n`;
      result += `得分: ${(section.section_score * 100).toFixed(2)}分\n`;
      
      if (section.comprehensive_review) {
        result += `综合评价: ${section.comprehensive_review}\n`;
      }
      if (section.strengths && section.strengths.length > 0) {
        result += `优势: ${section.strengths.join(', ')}\n`;
      }
      if (section.improvements && section.improvements.length > 0) {
        result += `改进建议: ${section.improvements.join(', ')}\n`;
      }
      result += `\n`;
    }
    
    return result;
  }

  /**
   * 解析JSON响应（robust解析）
   */
  private parseJSONResponse(response: string | undefined): any {
    if (!response) {
      console.error('JSON解析失败：响应为空');
      return {};
    }
    
    // 确保response是string类型
    const responseStr: string = response;
    
    try {
      // 尝试直接解析
      return JSON.parse(responseStr);
    } catch (e1) {
      // 尝试提取JSON块
      const jsonMatch = responseStr.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch && jsonMatch[1]) {
        try {
          return JSON.parse(jsonMatch[1]);
        } catch (e2) {
          // 继续尝试其他方法
        }
      }
      
      // 尝试提取花括号内容
      const braceMatch = responseStr.match(/\{[\s\S]*\}/);
      if (braceMatch) {
        try {
          return JSON.parse(braceMatch[0]);
        } catch (e3) {
          // 最后的尝试失败
        }
      }
      
      console.error('JSON解析失败，返回空对象');
      return {};
    }
  }
}

export const evaluationExecutionService = new EvaluationExecutionService();

