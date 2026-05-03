import { openaiService } from './openaiService';
import { promptService } from './promptService';
import { auditService } from './auditService';
import { systemSettingsService } from './systemSettingsService';
import { ScriptInfo, ScriptConcernPoint, ScriptKeyObjection } from '../types';

export interface ScriptGenerationRequest {
  roleInfo: string;
  keyMessages: string[];
  objectionQA: Array<{ question: string; answer: string; answerSemanticPoints?: string[] }>;
  visitGoal: string;
}

export interface ScriptGenerationResult {
  success: boolean;
  scriptInfo?: ScriptInfo;
  error?: string;
  rawResponse?: string;
}

class ScriptGenerationService {
  /**
   * 生成场景剧本信息
   */
  async generateScript(request: ScriptGenerationRequest, sceneId?: string): Promise<ScriptGenerationResult> {
    try {
      // 1. 获取激活的persona提示词
      const personaPrompt = await promptService.getActivePromptByCategory('persona');
      if (!personaPrompt) {
        return {
          success: false,
          error: '未找到激活的人设模拟提示词，请先在系统设置中配置'
        };
      }

      // 2. 构建提示词变量
      const variables = this.buildPromptVariables(request);
      
      // 3. 替换提示词中的变量
      const finalPrompt = this.replaceVariables(personaPrompt.template, variables);

      // 4. 调用AI生成剧本
      const aiResponse = await this.callAI(finalPrompt, sceneId);
      
      // 5. 解析AI返回的JSON
      const parseResult = this.parseScriptFromResponse(aiResponse);
      
      if (parseResult.success && parseResult.scriptInfo) {
        return {
          success: true,
          scriptInfo: parseResult.scriptInfo,
          rawResponse: aiResponse
        };
      } else {
        return {
          success: false,
          error: parseResult.error || '剧本解析失败',
          rawResponse: aiResponse
        };
      }
    } catch (error) {
      console.error('剧本生成失败:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '剧本生成过程中发生未知错误'
      };
    }
  }

  /**
   * 构建提示词变量
   */
  private buildPromptVariables(request: ScriptGenerationRequest): Record<string, string> {
    return {
      'role.info': request.roleInfo || '',
      'scene.visitGoal': request.visitGoal || '',
      'scene.keyMessages': this.formatKeyMessages(request.keyMessages),
      'scene.objectionQA': this.formatObjectionQA(request.objectionQA)
    };
  }

  /**
   * 格式化关键信息
   */
  private formatKeyMessages(keyMessages: string[]): string {
    if (!keyMessages || keyMessages.length === 0) {
      return '暂无关键信息';
    }
    return keyMessages.map((msg, index) => `${index + 1}. ${msg}`).join('\n');
  }

  /**
   * 格式化异议信息
   */
  private formatObjectionQA(objectionQA: Array<{ question: string; answer: string; answerSemanticPoints?: string[] }>): string {
    if (!objectionQA || objectionQA.length === 0) {
      return '暂无异议信息';
    }
    return objectionQA.map((qa, index) => {
      let text = `${index + 1}. 问题：${qa.question}\n   回应策略：${qa.answer}`;
      if (qa.answerSemanticPoints && qa.answerSemanticPoints.length > 0) {
        const points = qa.answerSemanticPoints.map((p, i) => `${i + 1}. ${p}`).join('\n      ');
        text += `\n   语义点：\n      ${points}`;
      }
      return text;
    }).join('\n\n');
  }

  /**
   * 替换提示词中的变量
   */
  private replaceVariables(template: string, variables: Record<string, string>): string {
    let result = template;
    for (const [key, value] of Object.entries(variables)) {
      const placeholder = `\${${key}}`;
      result = result.replace(new RegExp(placeholder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), value);
    }
    return result;
  }

  /**
   * 调用AI生成内容
   */
  private async callAI(prompt: string, sceneId?: string): Promise<string> {
    // 从系统设置中获取心理状态模型
    const model = await systemSettingsService.getPsychologicalStateModel();
    console.log('🎭 剧本生成使用的模型:', model);
    const userInput = `生成剧本信息 - 场景ID: ${sceneId || 'unknown'}`;
    
    try {
      // 获取对应的 OpenAI 客户端
      const client = openaiService.getClient(model);
      
      // GPT-5/GPT-5.1 模型只支持 temperature=1
      const temperature = model.includes('gpt-5') ? 1 : 0.3;
      
      const startTime = Date.now();
      
      // 直接调用 API 以获取完整的 usage 信息
      const completion = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: userInput }
        ],
        temperature: temperature,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0,
      });
      
      const responseTimeMs = Date.now() - startTime;
      
      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('AI 没有返回内容');
      }

      // 尝试解析剧本信息以验证成功性
      const parseResult = this.parseScriptFromResponse(response);
      const isParsingSuccessful = parseResult.success;

      // 记录审计日志（包含 token 统计）
      await auditService.logAIInteraction({
        conversationId: undefined, // 剧本生成不属于特定对话
        userMessageId: undefined,
        aiMessageId: undefined,
        systemPrompt: prompt,
        userInput: userInput,
        aiRawOutput: response,
        aiParsedOutput: isParsingSuccessful ? JSON.stringify(parseResult.scriptInfo) : undefined,
        modelUsed: model,
        isParsingSuccessful: isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : parseResult.error,
        retryCount: 0,
        // 添加 token 统计
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: responseTimeMs
      });

      return response;
    } catch (error) {
      console.error('AI调用失败:', error);
      
      // 记录失败的审计日志
      await auditService.logAIInteraction({
        conversationId: undefined,
        userMessageId: undefined,
        aiMessageId: undefined,
        systemPrompt: prompt,
        userInput: userInput,
        aiRawOutput: '',
        aiParsedOutput: undefined,
        modelUsed: model,
        isParsingSuccessful: false,
        parsingError: `AI调用失败: ${error instanceof Error ? error.message : '未知错误'}`,
        retryCount: 0
      });
      
      throw new Error(`AI调用失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 从AI响应中解析剧本信息
   */
  private parseScriptFromResponse(response: string): { success: boolean; scriptInfo?: ScriptInfo; error?: string } {
    try {
      // 1. 提取JSON内容
      const jsonContent = this.extractJsonFromResponse(response);
      if (!jsonContent) {
        return {
          success: false,
          error: '未在AI响应中找到JSON格式的剧本信息'
        };
      }

      // 2. 解析JSON
      let parsedData: any;
      try {
        parsedData = JSON.parse(jsonContent);
      } catch (parseError) {
        return {
          success: false,
          error: `JSON解析失败: ${parseError instanceof Error ? parseError.message : '格式错误'}`
        };
      }

      // 3. 验证和转换数据结构
      const validationResult = this.validateAndTransformScript(parsedData);
      if (validationResult.success && validationResult.scriptInfo) {
        return {
          success: true,
          scriptInfo: validationResult.scriptInfo
        };
      } else {
        return {
          success: false,
          error: validationResult.error || '数据验证失败'
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `解析过程中发生错误: ${error instanceof Error ? error.message : '未知错误'}`
      };
    }
  }

  /**
   * 从响应中提取JSON内容
   */
  private extractJsonFromResponse(response: string): string | null {
    // 匹配 ```json ... ``` 格式
    const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonMatch && jsonMatch[1]) {
      return jsonMatch[1].trim();
    }

    // 如果没有找到标准格式，尝试匹配纯JSON对象
    const objectMatch = response.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      return objectMatch[0];
    }

    return null;
  }

  /**
   * 验证和转换剧本数据结构
   * 支持两种格式：
   * - 经典版：concernPoints + keyObjections
   * - H版：demands + escalations (会转换为兼容格式)
   */
  private validateAndTransformScript(data: any): { success: boolean; scriptInfo?: ScriptInfo; error?: string } {
    try {
      // 验证基本结构
      if (!data || typeof data !== 'object') {
        return { success: false, error: '剧本数据必须是一个对象' };
      }

      // 检测是 H 版格式还是经典版格式
      const isHVariant = Array.isArray(data.demands) || Array.isArray(data.escalations);
      
      let concernPoints: ScriptConcernPoint[];
      let keyObjections: ScriptKeyObjection[];

      if (isHVariant) {
        // H版格式：demands + escalations
        console.log('📋 检测到 H 版剧本格式，进行转换...');
        
        // 转换 demands → concernPoints
        const demands = data.demands || [];
        concernPoints = demands.map((d: any, index: number) => {
          return {
            id: d.id || `D0${index + 1}`,
            concern: d.demand || '',
            reason: d.reason || '',
            interestPoint: ''
          };
        });

        // 转换 escalations → keyObjections
        const escalations = data.escalations || [];
        keyObjections = escalations.map((e: any, index: number) => {
          return {
            id: e.id || `E0${index + 1}`,
            objection: e.tactic || '',
            solutionPath: e.counter || '',
            linkedTo: []
          };
        });

        // 保存 initialAnger 到第一个 concernPoint 的 interestPoint 字段（hack）
        if (data.initialAnger !== undefined && concernPoints.length > 0 && concernPoints[0]) {
          concernPoints[0].interestPoint = `初始愤怒程度: ${data.initialAnger}/5`;
        }

      } else {
        // 经典版格式：concernPoints + keyObjections
        if (!Array.isArray(data.concernPoints)) {
          return { success: false, error: '缺少concernPoints/demands字段或格式错误' };
        }

        if (!Array.isArray(data.keyObjections)) {
          return { success: false, error: '缺少keyObjections/escalations字段或格式错误' };
        }

        // 转换concernPoints
        concernPoints = data.concernPoints.map((cp: any, index: number) => {
          if (!cp.id || !cp.concern) {
            throw new Error(`concernPoints[${index}]缺少必要字段id或concern`);
          }
          return {
            id: cp.id,
            concern: cp.concern,
            reason: cp.reason || '',
            interestPoint: cp.interestPoint || ''
          };
        });

        // 转换keyObjections
        keyObjections = data.keyObjections.map((ko: any, index: number) => {
          if (!ko.id || !ko.objection) {
            throw new Error(`keyObjections[${index}]缺少必要字段id或objection`);
          }
          return {
            id: ko.id,
            objection: ko.objection,
            solutionPath: ko.solutionPath || '',
            linkedTo: Array.isArray(ko.linkedTo) ? ko.linkedTo : []
          };
        });
      }

      const scriptInfo: ScriptInfo = {
        concernPoints,
        keyObjections
      };

      return { success: true, scriptInfo };
    } catch (error) {
      return {
        success: false,
        error: `数据验证失败: ${error instanceof Error ? error.message : '未知错误'}`
      };
    }
  }
}

export const scriptGenerationService = new ScriptGenerationService();
