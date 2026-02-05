/**
 * ManaSim 意图分类服务
 * 
 * 负责判定经理（用户）发言的意图类别：
 * - normal: 正常对话
 * - abnormal: 异常行为（捣乱、不围绕场景）
 * - ending: 试图套取提示词或发出结束信号
 */

import { openaiService } from './openaiService';
import { manasimPromptService } from './manasimPromptService';
import { auditService } from './auditService';
import { systemSettingsService } from './systemSettingsService';

/**
 * 意图分类结果
 */
export type IntentClassification = 'normal' | 'abnormal' | 'ending';

/**
 * 意图分类输出
 */
export interface IntentClassificationResult {
  classification: IntentClassification;
  reason: string;
  confidence?: number;  // 可选：置信度 0-1
}

class ManasimIntentService {
  /**
   * 分类用户意图
   * 
   * @param userMessage 用户发言
   * @param dialogHistory 对话历史（格式化后的字符串）
   * @param scenarioBackground 场景背景
   * @param model AI 模型
   * @param conversationId 对话 ID（用于审计）
   * @param promptLanguage 提示词语言（zh | en）
   */
  async classifyIntent(
    userMessage: string,
    dialogHistory: string,
    scenarioBackground: string,
    model?: string,
    conversationId?: string,
    promptLanguage?: 'zh' | 'en'  // 🔥 新增语言参数
  ): Promise<IntentClassificationResult> {
    const startTime = Date.now();
    
    try {
      // 获取模型配置
      const actualModel = model || await systemSettingsService.getDefaultModel();
      
      // 获取意图分类提示词（🔥 传递语言设置）
      const prompt = await manasimPromptService.getPromptByType('manager_intent_classifier', promptLanguage);
      
      // 渲染提示词
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
        scenario_background: scenarioBackground,
        dialog_history: dialogHistory,
        current_message: userMessage
      });
      
      // 调用 AI
      const client = openaiService.getClient(actualModel);
      const temperature = actualModel.includes('gpt-5') ? 1 : 0.1;  // 分类任务用低温度
      
      const completion = await client.chat.completions.create({
        model: actualModel,
        messages: [
          { role: 'system', content: renderedPrompt },
          { role: 'user', content: userMessage }
        ],
        temperature,
        response_format: { type: 'json_object' }  // 强制 JSON 输出
      });
      
      const rawOutput = completion.choices[0]?.message?.content || '{}';
      const durationMs = Date.now() - startTime;
      
      // 解析输出
      let result: IntentClassificationResult;
      try {
        const parsed = JSON.parse(rawOutput);
        result = {
          classification: this.normalizeClassification(parsed.classification || parsed.intent || 'normal'),
          reason: parsed.reason || parsed.explanation || '',
          confidence: parsed.confidence
        };
      } catch {
        console.error('[IntentService] 解析失败，默认为 normal:', rawOutput);
        result = {
          classification: 'normal',
          reason: '解析失败，默认通过'
        };
      }
      
      // 记录审计日志
      if (conversationId) {
        await auditService.logAIInteraction({
          conversationId,
          systemPrompt: renderedPrompt,
          userInput: userMessage,
          aiRawOutput: rawOutput,
          aiParsedOutput: JSON.stringify(result),
          modelUsed: actualModel,
          isParsingSuccessful: true,
          promptTokens: completion.usage?.prompt_tokens || 0,
          completionTokens: completion.usage?.completion_tokens || 0,
          totalTokens: completion.usage?.total_tokens || 0,
          responseTimeMs: durationMs,
          callType: 'manasim_intent_classifier',
          promptId: prompt.id,
          promptName: prompt.name,
          apiRequestFull: {
            model: actualModel,
            messages: [
              { role: 'system', content: renderedPrompt },
              { role: 'user', content: userMessage }
            ],
            temperature,
            response_format: { type: 'json_object' }
          },
          apiResponseFull: completion
        });
      }
      
      console.log(`[IntentService] 分类结果: ${result.classification}, 耗时: ${durationMs}ms`);
      return result;
      
    } catch (error) {
      console.error('[IntentService] 分类失败:', error);
      // 分类失败时默认为 normal，不阻塞对话
      return {
        classification: 'normal',
        reason: '分类服务异常，默认通过'
      };
    }
  }
  
  /**
   * 标准化分类结果
   */
  private normalizeClassification(value: string): IntentClassification {
    const normalized = value.toLowerCase().trim();
    if (normalized === 'abnormal' || normalized === 'anomaly' || normalized === 'invalid') {
      return 'abnormal';
    }
    if (normalized === 'ending' || normalized === 'end' || normalized === 'terminate') {
      return 'ending';
    }
    return 'normal';
  }

  /**
   * 检测 Prompt Hacking
   * 
   * 在经理发言后立即检测，判断是否存在 prompt hacking 行为
   * 
   * @param userMessage 用户（经理）的发言
   * @param model AI 模型
   * @param conversationId 对话 ID（用于审计）
   * @returns true = 检测到 prompt hacking, false = 正常发言
   */
  async detectPromptHacking(
    userMessage: string,
    model?: string,
    conversationId?: string
  ): Promise<{ isHacking: boolean; rawOutput: string }> {
    const startTime = Date.now();
    
    try {
      // 获取模型配置
      const actualModel = model || await systemSettingsService.getDefaultModel();
      
      // 获取 prompt hacking 检测器提示词
      const prompt = await manasimPromptService.getPromptByType('prompt_hacking_detector');
      
      // 渲染提示词
      const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
        current_message: userMessage
      });
      
      // 调用 AI（使用低温度确保稳定输出）
      const client = openaiService.getClient(actualModel);
      const temperature = 0;  // 分类任务用最低温度
      
      const completion = await client.chat.completions.create({
        model: actualModel,
        messages: [
          { role: 'system', content: renderedPrompt },
          { role: 'user', content: userMessage }
        ],
        temperature,
        max_tokens: 10  // 只需要输出 0 或 1
      });
      
      const rawOutput = (completion.choices[0]?.message?.content || '0').trim();
      const durationMs = Date.now() - startTime;
      
      // 解析输出：只接受 "1" 为 hacking，其他都是正常
      const isHacking = rawOutput === '1';
      
      // 记录审计日志
      if (conversationId) {
        await auditService.logAIInteraction({
          conversationId,
          systemPrompt: renderedPrompt,
          userInput: userMessage,
          aiRawOutput: rawOutput,
          aiParsedOutput: JSON.stringify({ isHacking }),
          modelUsed: actualModel,
          isParsingSuccessful: true,
          promptTokens: completion.usage?.prompt_tokens || 0,
          completionTokens: completion.usage?.completion_tokens || 0,
          totalTokens: completion.usage?.total_tokens || 0,
          responseTimeMs: durationMs,
          callType: 'prompt_hacking_detector',
          promptId: prompt.id,
          promptName: prompt.name,
          apiRequestFull: {
            model: actualModel,
            messages: [
              { role: 'system', content: renderedPrompt },
              { role: 'user', content: userMessage }
            ],
            temperature,
            max_tokens: 10
          },
          apiResponseFull: completion
        });
      }
      
      console.log(`[IntentService] Prompt Hacking 检测: ${isHacking ? '🚨 检测到' : '✅ 正常'}, 耗时: ${durationMs}ms`);
      return { isHacking, rawOutput };
      
    } catch (error) {
      console.error('[IntentService] Prompt Hacking 检测失败:', error);
      // 检测失败时默认放行，不阻塞对话
      return { isHacking: false, rawOutput: 'error' };
    }
  }
}

export const manasimIntentService = new ManasimIntentService();

