/**
 * 流程概述生成服务
 * 根据评估标准生成练习场景的流程概述
 */

import { variableService } from './variableService';
import { promptService } from './promptService';
import { openaiService } from './openaiService';
import { systemSettingsService } from './systemSettingsService';
import { auditService } from './auditService';

interface GenerateRequest {
  standardId: string;
  model?: string;
}

class ProcessOverviewService {
  /**
   * 生成流程概述（流式输出）
   */
  async *generateProcessOverview(request: GenerateRequest): AsyncGenerator<string, void, unknown> {
    const startTime = Date.now();
    let renderedPrompt = '';
    let finalModel = '';
    let prompt: any = null; // 提升到外部作用域以便在catch块中使用
    const { standardId, model } = request;
    
    try {
      // 1. 验证和准备数据
      yield JSON.stringify({ type: 'status', message: '正在加载评估标准...' }) + '\n';
      
      // 2. 生成 YAML
      const evaluationStandardYaml = await variableService.generateEvaluationStandardYaml(standardId);
      
      if (evaluationStandardYaml.includes('失败') || evaluationStandardYaml.includes('不存在')) {
        throw new Error(evaluationStandardYaml);
      }
      
      yield JSON.stringify({ type: 'status', message: '正在构建提示词...' }) + '\n';
      
      // 3. 获取激活的流程概述提示词
      prompt = await promptService.getActivePromptByCategory('process_overview');
      if (!prompt) {
        throw new Error('未找到激活的流程概述提示词，请在提示词管理页面激活一个流程概述提示词');
      }
      
      console.log(`📝 使用流程概述提示词: ${prompt.name} (${prompt.id})`);
      
      // 4. 替换变量
      renderedPrompt = promptService.replaceTemplateVariables(
        prompt.template,
        { evaluation_standard_yaml: evaluationStandardYaml }
      );
      
      // 5. 确定使用的模型
      // 优先使用请求中指定的模型，否则使用系统设置的流程概述模型
      finalModel = model || await systemSettingsService.getProcessOverviewModel();
      
      yield JSON.stringify({ type: 'status', message: '正在生成流程概述...' }) + '\n';
      yield JSON.stringify({ type: 'context', data: { standardId, model: finalModel }}) + '\n';
      
      // 6. 流式调用 OpenAI
      const stream = await openaiService.getClient(finalModel).chat.completions.create({
        model: finalModel,
        messages: [
          { role: 'system', content: renderedPrompt }
        ],
        temperature: 0.7, // 稍高温度以获得更有创意的场景推断
        stream: true,
        stream_options: { include_usage: true } // 获取token使用量
      });
      
      // 7. 逐块发送响应
      let fullResponse = '';
      let tokenUsage: { prompt_tokens: number; completion_tokens: number; total_tokens: number } | undefined;
      
      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          fullResponse += content;
          yield JSON.stringify({ type: 'chunk', content }) + '\n';
        }
        
        // 最后一个chunk包含usage信息
        if (chunk.usage) {
          tokenUsage = {
            prompt_tokens: chunk.usage.prompt_tokens,
            completion_tokens: chunk.usage.completion_tokens,
            total_tokens: chunk.usage.total_tokens
          };
        }
      }
      
      // 8. 记录审计日志
      const elapsedTime = Date.now() - startTime;
      
      try {
        await auditService.logAIInteraction({
          conversationId: `process_overview_${standardId}`,
          userInput: `流程概述生成 - 评估标准: ${standardId}`,
          systemPrompt: renderedPrompt,
          aiRawOutput: fullResponse,
          aiParsedOutput: fullResponse.substring(0, 500), // 前500字符作为预览
          modelUsed: finalModel,
          isParsingSuccessful: true,
          promptTokens: tokenUsage?.prompt_tokens || 0,
          completionTokens: tokenUsage?.completion_tokens || 0,
          totalTokens: tokenUsage?.total_tokens || 0,
          responseTimeMs: elapsedTime,
          callType: 'process_overview',
          // 提示词追踪
          promptId: prompt.id,
          promptName: prompt.name
        });
        
        console.log(`✅ 流程概述审计已记录 - 耗时: ${elapsedTime}ms, Token: ${tokenUsage?.total_tokens || 0}`);
      } catch (auditError) {
        console.error('⚠️ 审计记录失败:', auditError);
        // 不影响主流程，继续执行
      }
      
      // 9. 发送完成信号
      yield JSON.stringify({ 
        type: 'complete', 
        message: '流程概述生成完成',
        elapsedTime,
        responseLength: fullResponse.length,
        tokenUsage
      }) + '\n';
      
    } catch (error: any) {
      console.error('❌ 生成流程概述失败:', error);
      
      // 记录失败的审计日志
      const elapsedTime = Date.now() - startTime;
      try {
        await auditService.logAIInteraction({
          conversationId: `process_overview_${standardId}`,
          userInput: `流程概述生成失败 - 评估标准: ${standardId}`,
          systemPrompt: renderedPrompt || '(提示词构建失败)',
          aiRawOutput: `错误: ${error.message}`,
          modelUsed: finalModel || '(未确定)',
          isParsingSuccessful: false,
          parsingError: error.message || '生成失败',
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          responseTimeMs: elapsedTime,
          callType: 'process_overview',
          // 提示词追踪
          promptId: prompt?.id || undefined,
          promptName: prompt?.name || undefined
        });
        
        console.log(`⚠️ 流程概述失败审计已记录 - 耗时: ${elapsedTime}ms`);
      } catch (auditError) {
        console.error('⚠️ 失败审计记录失败:', auditError);
      }
      
      yield JSON.stringify({ 
        type: 'error', 
        message: error.message || '生成失败',
        details: error.stack
      }) + '\n';
      
      throw error;
    }
  }
}

export const processOverviewService = new ProcessOverviewService();

