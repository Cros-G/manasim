import OpenAI from 'openai';
import dotenv from 'dotenv';
import { Role, Message } from '../types';
import { promptService } from './promptService';

// 加载环境变量
dotenv.config();

class OpenAIService {
  private openaiClient: OpenAI;
  private aliyunClient?: OpenAI;

  constructor() {
    // 主客户端配置（使用新的内部API - GPT-5.1）
    const apiKey = 'sk-nlAgWW-C3lIX4AUfRMMT3Q';
    const baseURL = 'http://10.121.4.15:32125/v1';

    this.openaiClient = new OpenAI({
      apiKey: apiKey,
      baseURL: baseURL,
    });

    // 阿里云百炼客户端 (兼容OpenAI API格式)
    const aliyunApiKey = process.env['ALI_API_KEY'];
    if (aliyunApiKey) {
      this.aliyunClient = new OpenAI({
        apiKey: aliyunApiKey,
        baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      });
    }
  }

  /**
   * 根据模型名称获取对应的客户端
   */
  public getClient(model: string): OpenAI {
    if (model.startsWith('qwen-')) {
      if (!this.aliyunClient) {
        throw new Error('阿里云API密钥未配置');
      }
      return this.aliyunClient;
    }
    return this.openaiClient;
  }

  /**
   * 根据任务、角色和对话历史生成AI回复
   */
  async generateResponse(
    task: any | undefined,
    role: Role | undefined,
    messages: Message[],
    memoryWindowSize: number = 10,
    model: string = 'chatbot-roleplay-gpt-5-1',
    customSystemPrompt?: string
  ): Promise<string> {
    try {
      // 使用自定义系统提示词或默认构建
      const systemPrompt = customSystemPrompt || await promptService.buildSystemPrompt(task, role);
      
      // 构建对话历史（限制窗口大小）
      const conversationHistory = this.buildConversationHistory(messages, memoryWindowSize);
      
      // 根据模型选择对应的客户端
      const client = this.getClient(model);
      
      // GPT-5/GPT-5.1模型只支持temperature=1，其他模型使用0.3
      const temperature = model.includes('gpt-5') ? 1 : 0.3;
      
      // 调用AI API
      // GPT-5.1 默认就是低延迟模式（reasoning effort = none），无需额外配置
      const completion = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...conversationHistory
        ],
        temperature: temperature,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0,
      });

      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('No response generated from OpenAI');
      }

      return response.trim();
    } catch (error) {
      console.error('OpenAI API Error:', error);
      
      // 提供友好的错误信息
      if (error instanceof Error) {
        if (error.message.includes('rate limit')) {
          throw new Error('AI服务暂时繁忙，请稍后再试');
        } else if (error.message.includes('insufficient_quota')) {
          throw new Error('AI服务配额不足，请联系管理员');
        } else if (error.message.includes('invalid_api_key')) {
          throw new Error('AI服务配置错误，请联系管理员');
        }
      }
      
      throw new Error('AI服务暂时不可用，请稍后再试');
    }
  }


  /**
   * 构建对话历史
   */
  private buildConversationHistory(
    messages: Message[], 
    memoryWindowSize: number
  ): Array<{ role: 'user' | 'assistant', content: string }> {
    // 取最近的N条消息，但排除最后一条（因为那是刚发送的用户消息，还没有AI回复）
    const recentMessages = messages.slice(-memoryWindowSize);
    
    return recentMessages.map(message => ({
      role: message.role,
      content: message.content
    }));
  }

  /**
   * 健康检查 - 验证AI服务连接
   */
  async healthCheck(): Promise<boolean> {
    try {
      const completion = await this.openaiClient.chat.completions.create({
        model: 'chatbot-faq-azure-gpt-4o',
        messages: [{ role: 'user', content: 'Hello' }],
        max_tokens: 5,
      });
      
      return !!completion.choices[0]?.message?.content;
    } catch (error) {
      console.error('OpenAI health check failed:', error);
      return false;
    }
  }

  /**
   * 流式生成（返回 AsyncIterable）
   */
  async *chatStream(
    model: string,
    systemPrompt: string,
    userMessage: string
  ): AsyncGenerator<string, void, unknown> {
    const client = this.getClient(model);
    const temperature = model.includes('gpt-5') ? 1 : 0.3;

    const stream = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage }
      ],
      temperature,
      stream: true
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        yield content;
      }
    }
  }

  /**
   * 流式生成（带 token 统计）
   * 返回 { stream, getUsage } - stream 是内容生成器，getUsage 在流结束后返回 token 统计
   */
  chatStreamWithUsage(
    model: string,
    systemPrompt: string,
    userMessage: string
  ): { stream: AsyncGenerator<string, void, unknown>; getUsage: () => { promptTokens: number; completionTokens: number; totalTokens: number } } {
    const client = this.getClient(model);
    const temperature = model.includes('gpt-5') ? 1 : 0.3;

    let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

    async function* streamGenerator(): AsyncGenerator<string, void, unknown> {
      const stream = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage }
        ],
        temperature,
        stream: true,
        stream_options: { include_usage: true }  // 🔥 启用 usage 统计
      });

      for await (const chunk of stream) {
        // 🔥 流的最后一个 chunk 包含 usage 信息
        if (chunk.usage) {
          usage = {
            promptTokens: chunk.usage.prompt_tokens || 0,
            completionTokens: chunk.usage.completion_tokens || 0,
            totalTokens: chunk.usage.total_tokens || 0
          };
        }
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          yield content;
        }
      }
    }

    return {
      stream: streamGenerator(),
      getUsage: () => usage
    };
  }
}

export const openaiService = new OpenAIService();
