import { promptService } from './promptService';
import { sceneFormatterService } from './sceneFormatterService';
import { auditService } from './auditService';
import { systemSettingsService } from './systemSettingsService';
import { Role, Scene } from '../types';

/**
 * 心理状态生成服务
 * 负责为模板生成AI角色的心理状态
 */
class PsychologicalStateGeneratorService {
  
  /**
   * 为指定的场景和角色生成心理状态
   * @param scene 场景信息
   * @param role 角色信息
   * @param attempt 当前尝试次数
   * @returns 生成的心理状态JSON字符串
   */
  async generatePsychologicalState(scene: Scene, role: Role, attempt: number = 1): Promise<string> {
    try {
      // 1. 获取激活的人设模拟提示词
      const personaPrompt = await promptService.getActivePromptByCategory('persona');
      if (!personaPrompt) {
        throw new Error('未找到激活的人设模拟提示词');
      }

      // 2. 准备变量数据
      // 支持旧格式（role表）和新格式（scene.roleInfo）
      const roleInfo = scene.roleInfo || 
        `${role.personality || ''} ${role.speaking_style || ''} ${role.background || ''}`.trim() ||
        role.name || '';
      
      // 格式化 keyMessages
      let keyMessagesStr = '';
      if (scene.keyMessages && Array.isArray(scene.keyMessages)) {
        keyMessagesStr = scene.keyMessages.map((msg: any, index: number) => {
          const content = typeof msg === 'string' ? msg : msg.content || '';
          return `${index + 1}. ${content}`;
        }).join('\n');
      }
      
      // 格式化 objectionQA
      let objectionQAStr = '';
      if (scene.objectionQA && Array.isArray(scene.objectionQA)) {
        objectionQAStr = scene.objectionQA.map((qa: any, index: number) => {
          const question = qa.question || '';
          const answer = qa.answer || '';
          return `${index + 1}. ${question}\n   应对策略: ${answer}`;
        }).join('\n\n');
      }
      
      const variables = {
        // 旧变量（兼容）
        'role.name': role.name || '',
        'role.personality': role.personality || '',
        'role.speaking_style': role.speaking_style || '',
        'role.background': role.background || '',
        'scene.name': scene.name || '',
        'scene.description': scene.description || '',
        'scene.content': sceneFormatterService.formatSceneToYAML(scene),
        // 新变量（H版提示词使用）
        'role.info': roleInfo,
        'scene.visitGoal': scene.visitGoal || '',
        'scene.keyMessages': keyMessagesStr,
        'scene.objectionQA': objectionQAStr
      };

      // 3. 渲染提示词模板
      const renderedPrompt = this.replaceVariables(personaPrompt.template, variables);

      // 4. 调用AI生成内容
      // 使用简单的OpenAI API调用
      const aiResponse = await this.callOpenAI(renderedPrompt, scene, role, attempt);

      // 5. 从AI响应中提取JSON
      const extractedJson = this.extractJsonFromResponse(aiResponse);
      
      if (!extractedJson) {
        throw new Error('AI响应中未找到有效的JSON内容');
      }

      return extractedJson;

    } catch (error) {
      console.error('生成心理状态失败:', error);
      throw error;
    }
  }


  /**
   * 调用OpenAI API生成心理状态
   */
  private async callOpenAI(prompt: string, scene: Scene, role: Role, attempt: number = 1): Promise<string> {
    const model = await systemSettingsService.getPsychologicalStateModel();
    const userInput = `生成心理状态 - 场景: ${scene.name}, 角色: ${role.name}`;
    
    try {
      // 导入OpenAI服务
      const { openaiService } = await import('./openaiService');
      
      // 构建消息数组
      const messages = [
        {
          id: 'system-prompt',
          conversation_id: 'psychological-state-generation',
          role: 'user' as const,
          content: prompt,
          timestamp: new Date()
        }
      ];
      
      // 调用OpenAI服务生成回复
      const response = await openaiService.generateResponse(
        undefined, // task
        undefined, // role  
        messages,
        10, // memoryWindowSize
        model,
        prompt // customSystemPrompt
      );
      
      // 尝试提取JSON内容
      const extractedJson = this.extractJsonFromResponse(response);
      const isParsingSuccessful = extractedJson !== null;
      
      // 记录审计日志
      await auditService.logAIInteraction({
        conversationId: undefined, // 心理状态生成不属于特定对话
        userMessageId: undefined,
        aiMessageId: undefined,
        systemPrompt: prompt,
        userInput: userInput,
        aiRawOutput: response,
        aiParsedOutput: isParsingSuccessful ? extractedJson : undefined,
        modelUsed: model,
        isParsingSuccessful: isParsingSuccessful,
        parsingError: isParsingSuccessful ? undefined : '未找到有效的JSON内容',
        retryCount: attempt - 1
      });
      
      return response;
    } catch (error) {
      console.error('调用OpenAI API失败:', error);
      
      // 记录失败的审计日志
      const fallbackResponse = `{
        "关注点编号": "1",
        "关注原因": "API调用失败，使用默认心理状态",
        "关注点描述": "由于技术原因无法生成详细心理状态，请稍后重试",
        "回应程度": "",
        "回应情况总结": ""
      }`;
      
      await auditService.logAIInteraction({
        conversationId: undefined,
        userMessageId: undefined,
        aiMessageId: undefined,
        systemPrompt: prompt,
        userInput: userInput,
        aiRawOutput: fallbackResponse,
        aiParsedOutput: fallbackResponse,
        modelUsed: model,
        isParsingSuccessful: false,
        parsingError: `API调用失败: ${error instanceof Error ? error.message : String(error)}`,
        retryCount: attempt - 1
      });
      
      return fallbackResponse;
    }
  }

  /**
   * 替换模板中的变量
   */
  private replaceVariables(template: string, variables: Record<string, string>): string {
    let result = template;
    
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\$\\{${key}\\}`, 'g');
      result = result.replace(regex, value || '');
    }
    
    return result;
  }

  /**
   * 从AI响应中提取JSON内容
   * 查找```json```包裹的内容
   */
  private extractJsonFromResponse(response: string): string | null {
    try {
      // 匹配```json```包裹的内容
      const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/i);
      
      if (jsonMatch && jsonMatch[1]) {
        const jsonContent = jsonMatch[1].trim();
        
        // 验证是否为有效JSON
        JSON.parse(jsonContent);
        
        return jsonContent;
      }

      // 如果没找到```json```标记，尝试查找任何JSON对象
      const objectMatch = response.match(/\{[\s\S]*\}/);
      if (objectMatch) {
        const jsonContent = objectMatch[0].trim();
        
        // 验证是否为有效JSON
        JSON.parse(jsonContent);
        
        return jsonContent;
      }

      return null;
    } catch (error) {
      console.error('JSON解析失败:', error);
      return null;
    }
  }

  /**
   * 带重试机制的心理状态生成
   * @param scene 场景信息
   * @param role 角色信息
   * @param maxRetries 最大重试次数
   * @returns 生成的心理状态JSON字符串
   */
  async generateWithRetry(scene: Scene, role: Role, maxRetries: number = 3): Promise<string> {
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`尝试生成心理状态 (第${attempt}次)`);
        const result = await this.generatePsychologicalState(scene, role, attempt);
        console.log(`心理状态生成成功 (第${attempt}次尝试)`);
        return result;
      } catch (error) {
        lastError = error as Error;
        console.error(`第${attempt}次生成失败:`, error);
        
        if (attempt < maxRetries) {
          // 等待一段时间后重试
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        }
      }
    }
    
    throw new Error(`心理状态生成失败，已重试${maxRetries}次: ${lastError?.message}`);
  }
}

export const psychologicalStateGeneratorService = new PsychologicalStateGeneratorService();
