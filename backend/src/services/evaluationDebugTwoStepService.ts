/**
 * 评估提示词调试服务 - 两步式（整体评估报告生成）
 * 
 * Step 1: 三路并行评估（信息传递、异议处理、一般环节）
 * Step 2: 基于Step 1结果，流式生成总体报告
 */

import { conversationService } from './conversationService';
import { evaluationStandardService } from './evaluationStandardService';
import { promptService } from './promptService';
import { variableService } from './variableService';
import { openaiService } from './openaiService';
import { auditService } from './auditService';
import { systemSettingsService } from './systemSettingsService';

type VariantType = 'classic' | 'h';

interface ThreeWayRequest {
  conversationId: string;
  model?: string;
  variant?: VariantType;
}

interface ThreeWayResult {
  infoDelivery: {
    status: 'success' | 'error';
    output?: string;
    error?: string;
    elapsedTime: number;
  };
  objectionHandling: {
    status: 'success' | 'error';
    output?: string;
    error?: string;
    elapsedTime: number;
  };
  generalSections: {
    status: 'success' | 'error';
    output?: string;
    error?: string;
    elapsedTime: number;
  };
}

interface OverallSummaryRequest {
  conversationId: string;
  threeWayResults: ThreeWayResult;
  model?: string;
  variant?: VariantType;
}

class EvaluationDebugTwoStepService {
  /**
   * Step 1: 三路并行评估
   * - Classic: 信息传递、异议处理、一般环节
   * - H版: 诉求对齐、边界管理、一般环节
   */
  async executeThreeWayEvaluation(request: ThreeWayRequest): Promise<ThreeWayResult> {
    const { conversationId, model, variant = 'classic' } = request;
    const isHVariant = variant === 'h';
    
    console.log(`\n🎯 [两步调试-Step1] 开始三路并行评估: conversationId=${conversationId}, variant=${variant}`);
    
    // 获取评估模型
    const finalModel = model || await systemSettingsService.getEvaluationDefaultModel();
    console.log(`🤖 使用评估模型: ${finalModel}`);
    
    // 获取对话和场景信息
    const conversation = await conversationService.getConversationById(conversationId);
    if (!conversation) {
      throw new Error(`对话不存在: ${conversationId}`);
    }
    
    const sceneId = conversation.task_id || conversation.scene?.id;
    if (!sceneId) {
      throw new Error('对话未关联场景');
    }
    
    // 获取评估标准
    const activeStandard = await evaluationStandardService.getActiveStandard();
    if (!activeStandard) {
      throw new Error('未找到激活的评估标准');
    }
    
    const standardWithSections = await evaluationStandardService.getStandardWithSections(activeStandard.id);
    if (!standardWithSections) {
      throw new Error('无法加载评估标准详情');
    }
    
    // 格式化对话历史
    const conversationHistory = this.formatConversationHistory(conversation);
    
    // 并行执行三路评估（根据 variant 选择不同的提示词）
    const [infoDeliveryResult, objectionHandlingResult, generalSectionsResult] = await Promise.all([
      this.evaluateInfoDelivery(conversationHistory, sceneId, standardWithSections, finalModel, conversationId, isHVariant),
      this.evaluateObjectionHandling(conversationHistory, sceneId, standardWithSections, finalModel, conversationId, isHVariant),
      this.evaluateGeneralSections(conversationHistory, standardWithSections, finalModel, conversationId, isHVariant)
    ]);
    
    console.log(`✅ [两步调试-Step1] 三路评估全部完成`);
    
    return {
      infoDelivery: infoDeliveryResult,
      objectionHandling: objectionHandlingResult,
      generalSections: generalSectionsResult
    };
  }
  
  /**
   * Step 2: 流式生成总体报告
   */
  async *generateOverallSummary(request: OverallSummaryRequest): AsyncGenerator<string, void, unknown> {
    const { conversationId, threeWayResults, model, variant = 'classic' } = request;
    const isHVariant = variant === 'h';
    
    console.log(`\n📝 [两步调试-Step2] 开始生成总体报告: conversationId=${conversationId}, variant=${variant}`);
    
    const startTime = Date.now();
    let fullResponse = '';
    
    try {
      // 1. 发送连接成功消息
      yield JSON.stringify({ type: 'connected', message: '连接成功' }) + '\n';
      
      // 2. 发送状态更新
      yield JSON.stringify({ type: 'status', message: '正在准备总体报告上下文...' }) + '\n';
      
      // 3. 获取提示词（根据 variant 选择）
      const promptId = isHVariant ? 'prompt_eval_h_overall_summary' : 'prompt_overall_summary';
      const prompt = await promptService.getPromptById(promptId);
      
      // 4. 构建输入数据（格式化三路评估结果）
      // const summariesText = this.formatThreeWayResults(threeWayResults); // 暂时不使用
      
      // 5. 准备变量并渲染prompt
      const variables = {
        value_demo_eval_details: threeWayResults.infoDelivery.output || '无',
        objection_handling_eval_details: threeWayResults.objectionHandling.output || '无',
        other_eval_results: threeWayResults.generalSections.output || '无',
        total_score: '待计算'
      };
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      // 6. 确定使用的模型
      const finalModel = model || await systemSettingsService.getEvaluationDefaultModel();
      
      // 7. 发送状态更新
      yield JSON.stringify({ type: 'status', message: '正在调用AI生成总体报告...' }) + '\n';
      yield JSON.stringify({ type: 'context', data: { conversationId, model: finalModel } }) + '\n';
      
      // 8. 流式获取AI响应
      const stream = await openaiService.getClient(finalModel).chat.completions.create({
        model: finalModel,
        messages: [
          { role: 'system', content: renderedPrompt }
        ],
        temperature: 0.3,
        stream: true
      });
      
      // 9. 逐块发送响应
      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          fullResponse += content;
          yield JSON.stringify({ type: 'chunk', content }) + '\n';
        }
      }
      
      // 10. 发送完成信号
      const elapsedTime = Date.now() - startTime;
      yield JSON.stringify({ 
        type: 'complete', 
        message: '总体报告生成完成',
        elapsedTime,
        responseLength: fullResponse.length
      }) + '\n';
      
      // 11. 记录审计日志
      await this.logOverallSummaryAudit(conversationId, renderedPrompt, fullResponse, finalModel, elapsedTime, prompt.id, prompt.name);
      
    } catch (error: any) {
      console.error('❌ [两步调试-Step2] 生成总体报告失败:', error);
      
      // 发送错误信息
      yield JSON.stringify({ 
        type: 'error', 
        message: error.message || '生成总体报告失败'
      }) + '\n';
      
      throw error;
    }
  }
  
  /**
   * 评估信息传递 / H版诉求对齐
   */
  private async evaluateInfoDelivery(
    conversationHistory: string,
    sceneId: string,
    standard: any,
    model: string,
    _conversationId: string,
    isHVariant: boolean = false
  ): Promise<{ status: 'success' | 'error'; output?: string; error?: string; elapsedTime: number }> {
    const startTime = Date.now();
    const label = isHVariant ? '诉求对齐' : '信息传递';
    
    try {
      console.log(`  📦 [${label}] 开始评估...`);
      
      // 获取提示词和变量（根据 variant 选择）
      const promptId = isHVariant ? 'prompt_eval_h_demand_alignment_batch' : 'prompt_eval_info_delivery_batch';
      const prompt = await promptService.getPromptById(promptId);
      const keyMessages = await variableService.generateKeyMessagesWithSemanticPoints(sceneId);
      
      // 获取评分要点（H版使用 issue_framing 和 option_offering）
      const sectionTypes = isHVariant 
        ? ['issue_framing', 'option_offering'] 
        : ['info_delivery'];
      const sections = standard.sections.filter((s: any) => sectionTypes.includes(s.section_type));
      const section = sections[0]; // 使用第一个匹配的 section
      const scoringPoints = section?.scoring_points || [];
      const pointsText = scoringPoints.map((p: any, i: number) => 
        `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
      ).join('\n');
      
      const variables = {
        conversation_history: conversationHistory,
        key_messages_with_semantic_points: keyMessages,
        eval_standards: pointsText
      };
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      // 调用AI
      const response = await openaiService.getClient(model).chat.completions.create({
        model,
        messages: [{ role: 'system', content: renderedPrompt }],
        temperature: 0.3
      });
      
      const output = response.choices[0]?.message?.content || '';
      const elapsedTime = Date.now() - startTime;
      
      console.log(`  ✅ [${label}] 评估完成 (${elapsedTime}ms)`);
      
      // 记录审计日志
      const callType = isHVariant 
        ? 'evaluation_debug_two_step_h_demand_alignment' 
        : 'evaluation_debug_two_step_info_delivery';
      await auditService.logAIInteraction({
        conversationId: _conversationId,
        userInput: `(两步调试-${label}评估)`,
        systemPrompt: renderedPrompt,
        aiRawOutput: output,
        aiParsedOutput: output.substring(0, 500),
        modelUsed: model,
        isParsingSuccessful: true,
        promptTokens: response.usage?.prompt_tokens || 0,
        completionTokens: response.usage?.completion_tokens || 0,
        totalTokens: response.usage?.total_tokens || 0,
        responseTimeMs: elapsedTime,
        callType,
        // 提示词追踪
        promptId: prompt.id,
        promptName: prompt.name
      });
      
      return { status: 'success', output, elapsedTime };
      
    } catch (error: any) {
      const elapsedTime = Date.now() - startTime;
      console.error(`  ❌ [${label}] 评估失败:`, error);
      return { status: 'error', error: error.message, elapsedTime };
    }
  }
  
  /**
   * 评估异议处理 / H版边界管理
   */
  private async evaluateObjectionHandling(
    conversationHistory: string,
    sceneId: string,
    standard: any,
    model: string,
    _conversationId: string,
    isHVariant: boolean = false
  ): Promise<{ status: 'success' | 'error'; output?: string; error?: string; elapsedTime: number }> {
    const startTime = Date.now();
    const label = isHVariant ? '边界管理' : '异议处理';
    
    try {
      console.log(`  🛡️  [${label}] 开始评估...`);
      
      // 获取提示词和变量（根据 variant 选择）
      const promptId = isHVariant ? 'prompt_eval_h_boundary_management_batch' : 'prompt_eval_objection_handling_batch';
      const prompt = await promptService.getPromptById(promptId);
      const objections = await variableService.generateObjectionsWithSemanticPoints(sceneId);
      
      // 获取评分要点（H版使用 boundary_escalation）
      const sectionType = isHVariant ? 'boundary_escalation' : 'objection_handling';
      const section = standard.sections.find((s: any) => s.section_type === sectionType);
      const scoringPoints = section?.scoring_points || [];
      const pointsText = scoringPoints.map((p: any, i: number) => 
        `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
      ).join('\n');
      
      const variables = {
        conversation_history: conversationHistory,
        objections_with_semantic_points: objections,
        eval_standards: pointsText
      };
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      // 调用AI
      const response = await openaiService.getClient(model).chat.completions.create({
        model,
        messages: [{ role: 'system', content: renderedPrompt }],
        temperature: 0.3
      });
      
      const output = response.choices[0]?.message?.content || '';
      const elapsedTime = Date.now() - startTime;
      
      console.log(`  ✅ [${label}] 评估完成 (${elapsedTime}ms)`);
      
      // 记录审计日志
      const callType = isHVariant 
        ? 'evaluation_debug_two_step_h_boundary_management' 
        : 'evaluation_debug_two_step_objection_handling';
      await auditService.logAIInteraction({
        conversationId: _conversationId,
        userInput: `(两步调试-${label}评估)`,
        systemPrompt: renderedPrompt,
        aiRawOutput: output,
        aiParsedOutput: output.substring(0, 500),
        modelUsed: model,
        isParsingSuccessful: true,
        promptTokens: response.usage?.prompt_tokens || 0,
        completionTokens: response.usage?.completion_tokens || 0,
        totalTokens: response.usage?.total_tokens || 0,
        responseTimeMs: elapsedTime,
        callType,
        // 提示词追踪
        promptId: prompt.id,
        promptName: prompt.name
      });
      
      return { status: 'success', output, elapsedTime };
      
    } catch (error: any) {
      const elapsedTime = Date.now() - startTime;
      console.error(`  ❌ [${label}] 评估失败:`, error);
      return { status: 'error', error: error.message, elapsedTime };
    }
  }
  
  /**
   * 评估一般环节
   */
  private async evaluateGeneralSections(
    conversationHistory: string,
    standard: any,
    model: string,
    _conversationId: string,
    isHVariant: boolean = false
  ): Promise<{ status: 'success' | 'error'; output?: string; error?: string; elapsedTime: number }> {
    const startTime = Date.now();
    const label = isHVariant ? '一般环节(H版)' : '一般环节';
    
    try {
      console.log(`  🎯 [${label}] 开始评估...`);
      
      // 获取提示词（根据 variant 选择）
      const promptId = isHVariant ? 'prompt_eval_h_general_sections_batch' : 'prompt_eval_general_sections_batch';
      const prompt = await promptService.getPromptById(promptId);
      
      // 获取一般环节（H版排除 issue_framing, option_offering, boundary_escalation）
      const sections = standard.sections || [];
      const excludeTypes = isHVariant 
        ? ['issue_framing', 'option_offering', 'boundary_escalation'] 
        : ['info_delivery', 'objection_handling'];
      const generalSections = sections.filter((s: any) => 
        !excludeTypes.includes(s.section_type)
      );
      
      if (generalSections.length === 0) {
        return { status: 'success', output: '无一般环节', elapsedTime: Date.now() - startTime };
      }
      
      // 格式化一般环节及其评分要点
      const sectionsText = generalSections.map((s: any, i: number) => {
        const points = s.scoring_points || [];
        const pointsText = points.map((p: any, j: number) => 
          `   ${j + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`
        ).join('\n');
        return `${i + 1}. 环节：${s.section_name} (ID: ${s.id})\n   评分要点：\n${pointsText}`;
      }).join('\n\n');
      
      const variables = {
        conversation_history: conversationHistory,
        general_sections_with_points: sectionsText,
        eval_standards: '' // 已包含在sections中
      };
      const renderedPrompt = promptService.replaceTemplateVariables(prompt.template, variables);
      
      // 调用AI
      const response = await openaiService.getClient(model).chat.completions.create({
        model,
        messages: [{ role: 'system', content: renderedPrompt }],
        temperature: 0.3
      });
      
      const output = response.choices[0]?.message?.content || '';
      const elapsedTime = Date.now() - startTime;
      
      console.log(`  ✅ [${label}] 评估完成 (${elapsedTime}ms)`);
      
      // 记录审计日志
      const callType = isHVariant 
        ? 'evaluation_debug_two_step_h_general_sections' 
        : 'evaluation_debug_two_step_general_sections';
      await auditService.logAIInteraction({
        conversationId: _conversationId,
        userInput: `(两步调试-${label}评估)`,
        systemPrompt: renderedPrompt,
        aiRawOutput: output,
        aiParsedOutput: output.substring(0, 500),
        modelUsed: model,
        isParsingSuccessful: true,
        promptTokens: response.usage?.prompt_tokens || 0,
        completionTokens: response.usage?.completion_tokens || 0,
        totalTokens: response.usage?.total_tokens || 0,
        responseTimeMs: elapsedTime,
        callType,
        // 提示词追踪
        promptId: prompt.id,
        promptName: prompt.name
      });
      
      return { status: 'success', output, elapsedTime };
      
    } catch (error: any) {
      const elapsedTime = Date.now() - startTime;
      console.error(`  ❌ [${label}] 评估失败:`, error);
      return { status: 'error', error: error.message, elapsedTime };
    }
  }
  
  /**
   * 格式化对话历史
   */
  private formatConversationHistory(conversation: any): string {
    const messages = conversation.messages || [];
    return messages.map((msg: any) => {
      const role = msg.role === 'user' ? '学员' : '客户';
      return `${role}: ${msg.content}`;
    }).join('\n\n');
  }
  
  
  /**
   * 记录总体报告审计日志
   */
  private async logOverallSummaryAudit(
    conversationId: string,
    systemPrompt: string,
    response: string,
    model: string,
    elapsedTime: number,
    promptId: string,
    promptName: string
  ): Promise<void> {
    try {
      await auditService.logAIInteraction({
        conversationId,
        userInput: '(两步调试-总体报告生成)',
        systemPrompt,
        aiRawOutput: response,
        aiParsedOutput: response.substring(0, 500),
        modelUsed: model,
        isParsingSuccessful: true,
        promptTokens: 0, // 流式API无法获取token信息
        completionTokens: 0,
        totalTokens: 0,
        responseTimeMs: elapsedTime,
        callType: 'evaluation_debug_two_step_overall_summary',
        apiRequestFull: JSON.stringify({ model, temperature: 0.3, stream: true }),
        apiResponseFull: JSON.stringify({ response }),
        // 提示词追踪
        promptId,
        promptName
      });
      
      console.log(`✅ 总体报告审计日志已记录`);
    } catch (error) {
      console.error('❌ 记录审计日志失败:', error);
    }
  }
}

export const evaluationDebugTwoStepService = new EvaluationDebugTwoStepService();

