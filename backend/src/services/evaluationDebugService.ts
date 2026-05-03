/**
 * 评估提示词调试服务
 * 
 * 功能：允许用户单独测试特定的评估提示词，查看原始的流式输出结果
 * 用途：调试和优化提示词
 */

import { conversationService } from './conversationService';
import { evaluationStandardService } from './evaluationStandardService';
import { promptService } from './promptService';
import { variableService } from './variableService';
import { openaiService } from './openaiService';
import { auditService } from './auditService';
import { systemSettingsService } from './systemSettingsService';

// Classic 版提示词类型
export type ClassicPromptType = 'info_delivery_batch' | 'info_delivery_overall' | 'objection_handling_batch' | 'general_sections_batch';

// H 版提示词类型
export type HVariantPromptType = 'h_general_sections_batch' | 'h_demand_alignment_batch' | 'h_boundary_management_batch' | 'h_overall_summary';

// 所有提示词类型
export type PromptType = ClassicPromptType | HVariantPromptType;

interface DebugRequest {
  conversationId: string;
  promptType: PromptType;
  model?: string;
  standardId?: string;  // 可选：指定评估标准ID。不传则使用激活的标准
  global?: boolean;     // 可选：是否使用英文版提示词（默认false使用中文）
}

interface DebugContext {
  conversationId: string;
  sceneId: string;
  conversationHistory: string;
  promptTemplate: string;
  renderedPrompt: string;
  model: string;
  promptType: PromptType;
  promptId: string;        // 提示词ID
  promptName: string;      // 提示词名称
}

class EvaluationDebugService {
  /**
   * 调试评估提示词
   * 返回异步生成器，用于流式输出
   */
  async *debugPrompt(request: DebugRequest): AsyncGenerator<string, void, unknown> {
    const startTime = Date.now();
    let fullResponse = '';
    let tokenUsage: any = null;
    
    try {
      // 1. 验证和准备上下文
      yield JSON.stringify({ type: 'status', message: '正在准备评估上下文...' }) + '\n';
      const context = await this.prepareDebugContext(request);
      
      // 2. 调用OpenAI API（流式）
      yield JSON.stringify({ type: 'status', message: '正在调用AI进行评估...' }) + '\n';
      
      const apiRequest = {
        model: context.model,
        messages: [
          { role: 'system' as const, content: context.renderedPrompt }
        ],
        temperature: 0.3,
        stream: true as const
      };
      
      yield JSON.stringify({ type: 'context', data: {
        conversationId: context.conversationId,
        sceneId: context.sceneId,
        model: context.model,
        promptType: request.promptType,
        promptId: context.promptId,
        apiRequest
      }}) + '\n';
      
      // 3. 流式获取AI响应
      const stream = await openaiService.getClient(context.model).chat.completions.create(apiRequest);
      
      // 4. 逐块发送响应
      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          fullResponse += content;
          yield JSON.stringify({ type: 'chunk', content }) + '\n';
        }
      }
      
      // 5. 发送完成信号
      const elapsedTime = Date.now() - startTime;
      yield JSON.stringify({ 
        type: 'complete', 
        message: '评估完成',
        elapsedTime,
        responseLength: fullResponse.length
      }) + '\n';
      
      // 6. 记录审计日志
      await this.logDebugAudit(context, fullResponse, tokenUsage, elapsedTime);
      
    } catch (error: any) {
      console.error('❌ 调试评估失败:', error);
      
      // 发送错误信息
      yield JSON.stringify({ 
        type: 'error', 
        message: error.message || '评估失败',
        details: error.stack
      }) + '\n';
      
      // 记录错误日志
      const elapsedTime = Date.now() - startTime;
      await this.logDebugAudit(
        await this.prepareDebugContext(request).catch(() => null as any),
        fullResponse || '(评估失败，无响应)',
        tokenUsage,
        elapsedTime,
        error
      );
      
      throw error;
    }
  }
  
  /**
   * 准备调试上下文
   */
  private async prepareDebugContext(request: DebugRequest): Promise<DebugContext> {
    const { conversationId, promptType, model, standardId } = request;
    
    // 1. 获取对话信息
    const conversation = await conversationService.getConversationById(conversationId);
    if (!conversation) {
      throw new Error(`对话不存在: ${conversationId}`);
    }
    
    // 获取场景ID（从task_id或scene对象）
    const sceneId = conversation.task_id || conversation.scene?.id;
    if (!sceneId) {
      throw new Error('对话未关联场景');
    }
    
    // 3. 获取评估标准和评分要点
    // 优先使用指定的标准ID，否则使用激活的标准（向后兼容）
    let targetStandard;
    if (standardId) {
      // 使用指定的评估标准
      targetStandard = await evaluationStandardService.getStandardById(standardId);
      if (!targetStandard) {
        throw new Error(`指定的评估标准不存在: ${standardId}`);
      }
      console.log(`🎯 使用指定的评估标准: ${targetStandard.name} (${standardId})`);
    } else {
      // 使用激活的评估标准（默认行为）
      targetStandard = await evaluationStandardService.getActiveStandard();
      if (!targetStandard) {
        throw new Error('未找到激活的评估标准');
      }
      console.log(`✅ 使用激活的评估标准: ${targetStandard.name} (${targetStandard.id})`);
    }
    
    const standardWithSections = await evaluationStandardService.getStandardWithSections(targetStandard.id);
    if (!standardWithSections) {
      throw new Error('无法加载评估标准详情');
    }
    
    // 4. 根据promptType获取对应的环节和评分要点
    const section = this.getSectionByPromptType(standardWithSections, promptType);
    if (!section) {
      throw new Error(`未找到对应的评估环节: ${promptType}`);
    }
    
    // 获取评分要点
    let scoringPoints: any[] = [];
    if (Array.isArray(section)) {
      // general_sections_batch 返回多个环节，需要加载每个环节的评分要点
      for (const s of section) {
        const points = await evaluationStandardService.getScoringPointsBySectionId(s.id);
        s.scoring_points = points; // 将评分要点附加到环节对象上
      }
      scoringPoints = []; // general_sections_batch 不需要单独的 scoringPoints
    } else {
      // 单个环节
      scoringPoints = await evaluationStandardService.getScoringPointsBySectionId(section.id);
    }
    
    // 5. 格式化对话历史
    const conversationHistory = this.formatConversationHistory(conversation);
    
    // 6. 获取提示词模板（根据 global 标志选择语言版本）
    const promptId = this.getPromptIdByType(promptType, request.global);
    const prompt = await promptService.getPromptById(promptId);
    console.log(`📝 使用提示词: ${prompt.name} (${promptId}) [${request.global ? '英文' : '中文'}]`);
    
    // 7. 构建提示词（传入 section 以使用评估标准中引用的数据）
    const renderedPrompt = await this.buildPrompt(
      promptType,
      prompt.template,
      conversationHistory,
      sceneId,
      scoringPoints,
      section  // 传入 section，包含 referenced_objections 和 referenced_messages
    );
    
    // 8. 确定使用的模型（优先使用传入的model，否则使用系统设置的评估默认模型）
    const finalModel = model || await systemSettingsService.getEvaluationDefaultModel();
    console.log(`🤖 使用评估模型: ${finalModel}`);
    
    return {
      conversationId,
      sceneId,
      conversationHistory,
      promptTemplate: prompt.template,
      renderedPrompt,
      model: finalModel,
      promptType,
      promptId: prompt.id,
      promptName: prompt.name
    };
  }
  
  /**
   * 根据promptType获取对应的评估环节
   */
  private getSectionByPromptType(standard: any, promptType: PromptType): any {
    const sections = standard.sections || [];
    
    // ========== Classic 版 ==========
    if (promptType === 'info_delivery_batch' || promptType === 'info_delivery_overall') {
      return sections.find((s: any) => s.section_type === 'info_delivery');
    } else if (promptType === 'objection_handling_batch') {
      return sections.find((s: any) => s.section_type === 'objection_handling');
    } else if (promptType === 'general_sections_batch') {
      // 一般环节：返回所有非info_delivery和非objection_handling的环节
      return sections.filter((s: any) => 
        s.section_type !== 'info_delivery' && s.section_type !== 'objection_handling'
      );
    }
    
    // ========== H 版 ==========
    else if (promptType === 'h_general_sections_batch') {
      // H版一般环节：情绪承接、结束记录
      return sections.filter((s: any) => 
        s.section_type === 'emotional_containment' || s.section_type === 'closure_documentation'
      );
    } else if (promptType === 'h_demand_alignment_batch') {
      // H版诉求对齐：事实对齐、选项呈现（引用核心诉求）
      return sections.filter((s: any) => 
        s.section_type === 'issue_framing' || s.section_type === 'option_offering'
      );
    } else if (promptType === 'h_boundary_management_batch') {
      // H版边界管理（引用升级话术）
      return sections.find((s: any) => s.section_type === 'boundary_escalation');
    } else if (promptType === 'h_overall_summary') {
      // H版总体简报：返回所有环节
      return sections;
    }
    
    return null;
  }
  
  /**
   * 根据promptType获取提示词ID
   */
  private getPromptIdByType(promptType: PromptType, global?: boolean): string {
    // 根据 global 标志选择中文或英文提示词
    const suffix = global ? '_en' : '';
    
    const promptIdMap: Record<PromptType, string> = {
      // Classic 版提示词
      'info_delivery_batch': `prompt_eval_info_delivery_batch${suffix}`,
      'info_delivery_overall': `prompt_eval_info_delivery_overall${suffix}`,
      'objection_handling_batch': `prompt_eval_objection_handling_batch${suffix}`,
      'general_sections_batch': `prompt_eval_general_sections_batch${suffix}`,
      // H 版提示词
      'h_general_sections_batch': `prompt_eval_h_general_sections_batch${suffix}`,
      'h_demand_alignment_batch': `prompt_eval_h_demand_alignment_batch${suffix}`,
      'h_boundary_management_batch': `prompt_eval_h_boundary_management_batch${suffix}`,
      'h_overall_summary': `prompt_eval_h_overall_summary${suffix}`
    };
    
    return promptIdMap[promptType];
  }
  
  /**
   * 格式化对话历史
   */
  private formatConversationHistory(conversation: any): string {
    const messages = conversation.messages || [];
    return messages
      .map((msg: any) => `${msg.role === 'user' ? '学员' : '客户'}: ${msg.content}`)
      .join('\n');
  }
  
  /**
   * 构建提示词
   */
  private async buildPrompt(
    promptType: PromptType,
    template: string,
    conversationHistory: string,
    sceneId: string,
    scoringPoints: any[],
    section?: any  // 用于 general_sections_batch 传递多个环节
  ): Promise<string> {
    // 格式化评分要点（包含完整的评分描述）
    const pointsText = scoringPoints.map((p, i) => {
      let text = `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`;
      if (p.point_description) {
        text += `\n\n${p.point_description}`;
      }
      return text;
    }).join('\n\n');
    
    // 准备变量
    const variables: Record<string, string> = {
      conversation_history: conversationHistory,
      eval_standards: pointsText
    };
    
    // 根据promptType添加特定变量（始终从场景中获取数据）
    // ========== Classic 版 ==========
    if (promptType === 'info_delivery_batch' || promptType === 'info_delivery_overall') {
      const keyMessages = await variableService.generateKeyMessagesWithSemanticPoints(sceneId);
      variables['key_messages_with_semantic_points'] = keyMessages;
    } else if (promptType === 'objection_handling_batch') {
      const objections = await variableService.generateObjectionsWithSemanticPoints(sceneId);
      variables['objections_with_semantic_points'] = objections;
    } else if (promptType === 'general_sections_batch') {
      // 一般环节：使用评估标准中的一般环节及其评分要点
      if (Array.isArray(section) && section.length > 0) {
        const sectionsText = this.formatSectionsWithPoints(section);
        variables['general_sections_with_points'] = sectionsText;
      }
    }
    // ========== H 版 ==========
    else if (promptType === 'h_general_sections_batch') {
      // H版一般环节：情绪承接、结束记录
      if (Array.isArray(section) && section.length > 0) {
        const sectionsText = this.formatSectionsWithPoints(section);
        variables['general_sections_with_points'] = sectionsText;
      }
    } else if (promptType === 'h_demand_alignment_batch') {
      // H版诉求对齐：需要核心诉求（从场景的 keyMessages 获取）
      const keyMessages = await variableService.generateKeyMessagesWithSemanticPoints(sceneId);
      variables['key_messages_with_semantic_points'] = keyMessages;
      // 同时添加评分维度
      if (Array.isArray(section) && section.length > 0) {
        const sectionsText = this.formatSectionsWithPoints(section);
        variables['eval_standards'] = sectionsText;
      }
    } else if (promptType === 'h_boundary_management_batch') {
      // H版边界管理：需要升级话术（从场景的 objectionQA 获取）
      const objections = await variableService.generateObjectionsWithSemanticPoints(sceneId);
      variables['objections_with_semantic_points'] = objections;
      // 同时添加评分维度
      if (section && !Array.isArray(section)) {
        const points = await evaluationStandardService.getScoringPointsBySectionId(section.id);
        variables['eval_standards'] = this.formatScoringPoints(points);
      }
    } else if (promptType === 'h_overall_summary') {
      // H版总体简报：需要所有环节的评估结果
      // 这个比较特殊，通常在前端已经有了各环节的评估结果，直接传入
      // 这里只设置占位符，实际使用时由前端传入
      if (Array.isArray(section) && section.length > 0) {
        const sectionsText = this.formatSectionsWithPoints(section);
        variables['all_section_results'] = sectionsText;
      }
    }
    
    // 替换变量
    return promptService.replaceTemplateVariables(template, variables);
  }
  
  /**
   * 格式化环节及其评分要点
   */
  private formatSectionsWithPoints(sections: any[]): string {
    return sections.map((s: any, i: number) => {
      const points = s.scoring_points || [];
      const pointsText = points.map((p: any, j: number) => {
        let text = `   ${j + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`;
        if (p.point_description) {
          // 将描述按行缩进
          const descLines = p.point_description.split('\n').map((line: string) => `      ${line}`).join('\n');
          text += `\n${descLines}`;
        }
        return text;
      }).join('\n\n');
      return `${i + 1}. 环节：${s.section_name} (ID: ${s.id})\n   评分要点：\n${pointsText}`;
    }).join('\n\n');
  }
  
  /**
   * 格式化评分要点
   */
  private formatScoringPoints(points: any[]): string {
    return points.map((p, i) => {
      let text = `${i + 1}. ${p.point_name} (权重: ${(p.point_weight * 100).toFixed(0)}%)`;
      if (p.point_description) {
        text += `\n   ${p.point_description}`;
      }
      return text;
    }).join('\n\n');
  }
  
  /**
   * 记录审计日志
   */
  private async logDebugAudit(
    context: DebugContext | null,
    response: string,
    tokenUsage: any,
    elapsedTime: number,
    error?: Error
  ): Promise<void> {
    if (!context) {
      console.warn('⚠️  无法记录审计日志：上下文为空');
      return;
    }
    
    try {
      // 根据 promptType 确定 callType
      const callTypeMap: Record<PromptType, string> = {
        // Classic 版
        'info_delivery_batch': 'evaluation_debug_info_delivery_batch',
        'info_delivery_overall': 'evaluation_debug_info_delivery_overall',
        'objection_handling_batch': 'evaluation_debug_objection_handling',
        'general_sections_batch': 'evaluation_debug_general_sections',
        // H 版
        'h_general_sections_batch': 'evaluation_debug_h_general_sections',
        'h_demand_alignment_batch': 'evaluation_debug_h_demand_alignment',
        'h_boundary_management_batch': 'evaluation_debug_h_boundary_management',
        'h_overall_summary': 'evaluation_debug_h_overall_summary'
      };
      const callType = callTypeMap[context.promptType] || 'evaluation_debug_unknown';
      
      console.log(`🔍 [调试] promptType=${context.promptType}, callType=${callType}`);
      
      await auditService.logAIInteraction({
        conversationId: context.conversationId,
        userInput: '(调试模式，无用户输入)',
        systemPrompt: context.renderedPrompt,
        aiRawOutput: response.substring(0, 1000), // 截取前1000字符
        aiParsedOutput: response.substring(0, 500), // 截取前500字符
        modelUsed: context.model,
        isParsingSuccessful: true,
        promptTokens: tokenUsage?.prompt_tokens || 0,
        completionTokens: tokenUsage?.completion_tokens || 0,
        totalTokens: tokenUsage?.total_tokens || 0,
        responseTimeMs: elapsedTime,
        callType: callType,
        apiRequestFull: JSON.stringify({
          model: context.model,
          messages: [{ role: 'system', content: context.renderedPrompt }],
          temperature: 0.3,
          stream: true
        }),
        apiResponseFull: JSON.stringify({
          response: response,
          error: error?.message
        }),
        // 提示词追踪
        promptId: context.promptId,
        promptName: context.promptName
      });
      
      console.log(`✅ 调试审计日志已记录: ${callType}`);
    } catch (auditError) {
      console.error('❌ 记录审计日志失败:', auditError);
    }
  }
}

export const evaluationDebugService = new EvaluationDebugService();

