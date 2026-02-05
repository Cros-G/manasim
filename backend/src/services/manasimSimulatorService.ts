/**
 * ManaSim Simulator 服务
 * 
 * 负责 Simulator 的 CRUD 操作和对话逻辑
 */

import { v4 as uuidv4 } from 'uuid';
import OpenAI from 'openai';
import { db } from '../models/database';
import { manasimScenarioService } from './manasimScenarioService';
import { manasimConversationService } from './manasimConversationService';
import { manasimIntentService } from './manasimIntentService';  // 🔥 意图分类
import { auditService } from './auditService';

// 创建 OpenAI 客户端（兼容阿里云通义千问）
const openai = new OpenAI({
  apiKey: process.env['ALI_API_KEY'] || process.env['DASHSCOPE_API_KEY'] || process.env['OPENAI_API_KEY'],
  baseURL: process.env['OPENAI_BASE_URL'] || 'https://dashscope.aliyuncs.com/compatible-mode/v1'
});

/**
 * 🌐 获取对话角色标签（支持多语言）
 * @param language 语言设置：'en' | 'zh' | undefined
 */
function getRoleLabels(language?: string): { leader: string; subordinate: string } {
  if (language === 'en' || language === 'English') {
    return { leader: 'Leader', subordinate: 'Subordinate' };
  }
  return { leader: '领导', subordinate: '下属' };
}

// ============================================================================
// 类型定义
// ============================================================================

export interface ManasimSimulator {
  id: string;
  name: string;
  description: string | null;
  system_prompt: string;
  model: string;
  tags: string[];  // 标签数组
  sort_order: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

/**
 * 解析后的 Simulator 回复结构
 * 支持策略+回复的格式：
 * 策略：[策略内容]
 * [回复内容]
 */
export interface ParsedSimulatorReply {
  strategy: string | null;  // 策略内容（如果有）
  content: string;          // 实际回复内容
  hasStrategy: boolean;     // 是否包含策略
}

/**
 * 解析 Simulator 回复，分离策略和回复内容
 * 格式：第一行 "策略：xxx"，第二行是回复内容
 */
export function parseStrategyReply(rawReply: string): ParsedSimulatorReply {
  const lines = rawReply.trim().split('\n');
  
  // 检查第一行是否以 "策略：" 或 "策略:" 开头
  const firstLine = lines[0]?.trim() || '';
  const strategyMatch = firstLine.match(/^策略[：:]\s*(.+)$/);
  
  if (strategyMatch && strategyMatch[1] && lines.length >= 2) {
    // 有策略格式
    const strategy = strategyMatch[1].trim();
    const content = lines.slice(1).join('\n').trim();
    return {
      strategy,
      content,
      hasStrategy: true
    };
  }
  
  // 无策略格式，返回原始内容
  return {
    strategy: null,
    content: rawReply.trim(),
    hasStrategy: false
  };
}

export interface ManasimSimulatorRow {
  id: string;
  name: string;
  description: string | null;
  system_prompt: string;
  model: string;
  tags: string;  // JSON 字符串
  sort_order: number;
  is_active: number; // SQLite boolean
  created_at: string;
  updated_at: string;
}

export interface CreateSimulatorRequest {
  name: string;
  description?: string;
  system_prompt: string;
  model?: string;
  tags?: string[];  // 标签数组
}

export interface UpdateSimulatorRequest {
  name?: string;
  description?: string;
  system_prompt?: string;
  model?: string;
  is_active?: boolean;
  tags?: string[];  // 标签数组
}

// ============================================================================
// Service 实现
// ============================================================================

class ManasimSimulatorService {
  /**
   * 获取所有 Simulator
   */
  async getAllSimulators(): Promise<ManasimSimulator[]> {
    const rows = await db.all<ManasimSimulatorRow>(
      'SELECT * FROM manasim_simulators ORDER BY sort_order ASC, created_at ASC'
    );
    return rows.map(this.mapRow);
  }

  /**
   * 获取所有启用的 Simulator
   */
  async getActiveSimulators(): Promise<ManasimSimulator[]> {
    const rows = await db.all<ManasimSimulatorRow>(
      'SELECT * FROM manasim_simulators WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC'
    );
    return rows.map(this.mapRow);
  }

  /**
   * 获取单个 Simulator
   */
  async getSimulatorById(id: string): Promise<ManasimSimulator | null> {
    const row = await db.get<ManasimSimulatorRow>(
      'SELECT * FROM manasim_simulators WHERE id = ?',
      [id]
    );
    return row ? this.mapRow(row) : null;
  }

  /**
   * 创建 Simulator
   */
  async createSimulator(data: CreateSimulatorRequest): Promise<ManasimSimulator> {
    const id = uuidv4();
    const now = new Date().toISOString();
    const tags = data.tags || [];

    // 获取最大 sort_order
    const maxOrder = await db.get<{ max_order: number | null }>(
      'SELECT MAX(sort_order) as max_order FROM manasim_simulators'
    );
    const sortOrder = (maxOrder?.max_order ?? -1) + 1;

    await db.run(
      `INSERT INTO manasim_simulators (id, name, description, system_prompt, model, tags, sort_order, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        id,
        data.name,
        data.description || null,
        data.system_prompt,
        data.model || 'qwen-plus',
        JSON.stringify(tags),
        sortOrder,
        now,
        now
      ]
    );

    return {
      id,
      name: data.name,
      description: data.description || null,
      system_prompt: data.system_prompt,
      model: data.model || 'qwen-plus',
      tags,
      sort_order: sortOrder,
      is_active: true,
      created_at: new Date(now),
      updated_at: new Date(now)
    };
  }

  /**
   * 更新 Simulator
   */
  async updateSimulator(id: string, data: UpdateSimulatorRequest): Promise<ManasimSimulator | null> {
    const existing = await this.getSimulatorById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const updates: string[] = [];
    const params: any[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      params.push(data.name);
    }
    if (data.description !== undefined) {
      updates.push('description = ?');
      params.push(data.description);
    }
    if (data.system_prompt !== undefined) {
      updates.push('system_prompt = ?');
      params.push(data.system_prompt);
    }
    if (data.model !== undefined) {
      updates.push('model = ?');
      params.push(data.model);
    }
    if (data.is_active !== undefined) {
      updates.push('is_active = ?');
      params.push(data.is_active ? 1 : 0);
    }
    if (data.tags !== undefined) {
      updates.push('tags = ?');
      params.push(JSON.stringify(data.tags));
    }

    if (updates.length === 0) {
      return existing;
    }

    updates.push('updated_at = ?');
    params.push(now);
    params.push(id);

    await db.run(
      `UPDATE manasim_simulators SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    return this.getSimulatorById(id);
  }

  /**
   * 删除 Simulator
   */
  async deleteSimulator(id: string): Promise<boolean> {
    // 先检查是否存在
    const existing = await this.getSimulatorById(id);
    if (!existing) return false;

    await db.run(
      'DELETE FROM manasim_simulators WHERE id = ?',
      [id]
    );
    return true;
  }

  /**
   * 更新排序
   */
  async updateSortOrder(orderedIds: string[]): Promise<void> {
    for (let i = 0; i < orderedIds.length; i++) {
      await db.run(
        'UPDATE manasim_simulators SET sort_order = ? WHERE id = ?',
        [i, orderedIds[i]]
      );
    }
  }

  // ============================================================================
  // Simulator 对话逻辑
  // ============================================================================

  /**
   * 开启 Simulator 模式
   * 返回 AI 下属的 first_line，并标记对话为 Simulator 模式
   */
  async startSimulatorMode(
    conversationId: string,
    simulatorId: string
  ): Promise<{ firstMessage: string; simulatorName: string }> {
    // 1. 验证 Simulator 存在
    const simulator = await this.getSimulatorById(simulatorId);
    if (!simulator) {
      throw new Error('Simulator 不存在');
    }

    // 2. 获取对话信息
    const { conversation, messages } = await manasimConversationService.getConversation(conversationId);
    
    // 3. 标记对话为 Simulator 模式
    await db.run(
      'UPDATE manasim_conversations SET is_simulator_mode = 1, simulator_id = ?, updated_at = ? WHERE id = ?',
      [simulatorId, new Date().toISOString(), conversationId]
    );

    // 4. 获取 first_line（如果没有消息，获取场景的 first_line）
    let firstMessage = '';
    if (messages.length === 0) {
      const { partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);
      firstMessage = partner?.first_line || '';
    } else {
      // 如果已有消息，返回最后一条 assistant 消息
      const lastAssistantMsg = [...messages].reverse().find(m => m.role === 'assistant');
      firstMessage = lastAssistantMsg?.content || '';
    }

    return {
      firstMessage,
      simulatorName: simulator.name
    };
  }

  /**
   * 停止 Simulator 模式
   */
  async stopSimulatorMode(conversationId: string): Promise<void> {
    await db.run(
      'UPDATE manasim_conversations SET is_simulator_mode = 0, updated_at = ? WHERE id = ?',
      [new Date().toISOString(), conversationId]
    );
  }

  /**
   * 执行一轮 Simulator 对话
   * 1. Simulator LLM 生成回复
   * 2. 保存 Simulator 消息
   * 3. AI 下属 LLM 生成回复（流式或非流式）
   * 4. 保存 AI 下属消息
   * 
   * @param useStreaming - 是否使用流式调用（默认 true）。Eval 场景下建议设为 false 以提升性能
   */
  async *runSimulatorTurn(
    conversationId: string,
    simulatorId: string,
    historyInfo: string[] = [],
    overrideModel?: string,
    promptLanguage?: string,
    useStreaming: boolean = true  // 🔥 新增：流式/非流式切换，默认流式
  ): AsyncGenerator<{
    type: 'simulator_start' | 'simulator_chunk' | 'simulator_done' | 'assistant_start' | 'chunk' | 'facilitator_done' | 'info_extracted' | 'done' | 'error' | 'intent_classified' | 'llm_call';
    content?: string;
    facilitator_output?: any;
    updated_tmi_state?: any;
    new_info?: string[];
    model_used?: string;
    message?: string;
    assistant_message?: string;  // 🔥 AI 下属的回复（用于意图分类）
    // 🔥 策略解析相关
    strategy?: string | null;     // 解析出的策略内容
    hasStrategy?: boolean;        // 是否包含策略
    // 意图分类相关
    intent_classification?: 'normal' | 'abnormal' | 'ending';
    intent_reason?: string;
    // Phase 3: LLM 调用信息
    llm_call?: {
      node_type: 'simulator' | 'intent_classifier' | 'info_extractor' | 'behavior_driver' | 'subordinate_response';
      system_prompt: string;
      user_message: string;
      llm_output: string;
      model_used: string;
      prompt_tokens?: number;
      completion_tokens?: number;
      duration_ms?: number;
    };
  }> {
    console.log('🤖 [Simulator] 开始一轮对话');

    try {
      // 1. 获取 Simulator 配置
      const simulator = await this.getSimulatorById(simulatorId);
      if (!simulator) {
        throw new Error('Simulator 不存在');
      }

      // 2. 获取对话和场景信息（🔥 包含 Partner）
      const { conversation, messages } = await manasimConversationService.getConversation(conversationId);
      const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

      // 3. 构建 Simulator 的对话历史
      // 注意：simulator 和 user 的消息都是"领导"（学员）视角
      // 🌐 使用语言偏好获取角色标签
      const roleLabels = getRoleLabels(promptLanguage);
      const dialogHistory = messages
        .map(m => {
          // user 和 simulator 都是学员，显示为"领导"
          const role = (m.role === 'user' || (m.role as string) === 'simulator') ? roleLabels.leader : roleLabels.subordinate;
          return `${role}: ${m.content}`;
        })
        .join('\n');

      // 4. 渲染 Simulator 提示词（🔥 传入所有变量）
      const renderedPrompt = this.renderSimulatorPrompt(
        simulator.system_prompt,
        {
          // 场景变量
          background: scenario?.background || '',
          scenario_background: scenario?.background || '',  // 兼容两种命名
          learner_goal: scenario?.learner_goal || '',
          ai_partner_intro: scenario?.ai_partner_intro || '',
          // Partner 变量
          name: partner?.name || '',
          age: partner?.age?.toString() || '',
          position: partner?.position || '',
          career_length: partner?.career_length || '',
          tenure: partner?.tenure || '',
          // 对话历史
          dialog_history: dialogHistory
        }
      );

      // 5. 流式调用 Simulator LLM
      console.log('📝 [Simulator] 生成 Simulator 回复...');
      yield { type: 'simulator_start' };

      const startTime = Date.now();
      let simulatorReply = '';
      let promptTokens = 0;
      let completionTokens = 0;
      
      const simulatorStream = await openai.chat.completions.create({
        model: simulator.model,
        messages: [
          { role: 'system', content: renderedPrompt },
          { role: 'user', content: '请生成你的下一句回复。' }
        ],
        stream: true,
        stream_options: { include_usage: true }  // 请求 token 统计
      });

      for await (const chunk of simulatorStream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          simulatorReply += content;
          yield { type: 'simulator_chunk', content };
        }
        // 获取 token 统计（在最后一个 chunk 中）
        if (chunk.usage) {
          promptTokens = chunk.usage.prompt_tokens || 0;
          completionTokens = chunk.usage.completion_tokens || 0;
        }
      }

      const durationMs = Date.now() - startTime;
      console.log('✅ [Simulator] Simulator 回复生成完成:', simulatorReply.substring(0, 50));
      
      // 🔥 6. 保存 Simulator 消息（解析策略和回复）
      const parsedReply = await this.saveSimulatorMessage(conversationId, simulatorReply);
      console.log('📝 [Simulator] 解析结果:', parsedReply.hasStrategy ? `策略: ${parsedReply.strategy?.substring(0, 20)}...` : '无策略');
      
      // 🔥 yield simulator_done，包含策略信息
      yield { 
        type: 'simulator_done', 
        content: parsedReply.content,  // 🔥 返回解析后的纯回复
        strategy: parsedReply.strategy,
        hasStrategy: parsedReply.hasStrategy
      };

      // 🔥 记录 Simulator 审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: renderedPrompt,
        userInput: '请生成你的下一句回复。',
        aiRawOutput: simulatorReply,
        aiParsedOutput: parsedReply.content,  // 🔥 记录解析后的内容
        modelUsed: simulator.model,
        isParsingSuccessful: true,
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
        responseTimeMs: durationMs,
        callType: 'eval_simulator',  // 🔥 Simulator 调用类型
        promptId: simulator.id,
        promptName: simulator.name
      });

      // 🔥 Phase 3: yield LLM 调用信息
      yield {
        type: 'llm_call',
        llm_call: {
          node_type: 'simulator',
          system_prompt: renderedPrompt,
          user_message: '请生成你的下一句回复。',
          llm_output: simulatorReply,
          model_used: simulator.model,
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          duration_ms: durationMs
        }
      };

      // 7. 调用 AI 下属
      console.log('📝 [Simulator] 生成 AI 下属回复...');
      yield { type: 'assistant_start' };

      if (useStreaming) {
        // 🔥 流式模式：用于正常对话，实时显示回复
        console.log('📝 [Simulator] 使用流式调用 AI 下属');
        const aiStream = manasimConversationService.streamMessageV3(
          conversationId,
          parsedReply.content,  // 🔥 用解析后的纯回复作为用户输入（不含策略）
          overrideModel,   // 使用指定的模型（或默认模型）
          historyInfo,
          true,            // skipSaveUserMessage: 跳过保存用户消息（已保存为 simulator）
          promptLanguage   // 提示词语言
        );

        // 🔥 收集 AI 下属回复，用于意图分类
        let assistantContent = '';
        let lastDoneEvent: any = null;

        console.log('📊 [Simulator] 开始收集 AI 下属回复事件...');
        
        for await (const event of aiStream) {
          console.log(`📊 [Simulator] 收到事件: type=${event.type}`);
          
          // 收集 AI 回复内容
          if (event.type === 'chunk' && event.content) {
            assistantContent += event.content;
          }
          // 暂存 done 事件，后面补充意图分类结果
          if (event.type === 'done') {
            console.log('📊 [Simulator] 收到 done 事件，暂存');
            lastDoneEvent = event;
            continue;  // 先不 yield，等意图分类完成后再 yield
          }
          yield event;
        }
        
        console.log(`📊 [Simulator] 事件收集完成, assistantContent 长度: ${assistantContent.length}, lastDoneEvent: ${lastDoneEvent ? '有' : '无'}`)

        // 🔍 在 AI 下属回复后进行意图分类
        let intentClassification: 'normal' | 'abnormal' | 'ending' = 'normal';
        let intentReason = '';
        
        console.log(`📊 [Simulator] 准备调用意图分类, assistantContent 长度: ${assistantContent.length}`);
        
        if (assistantContent) {
          try {
            // 获取完整对话历史
            const { messages: updatedMessages } = await manasimConversationService.getConversation(conversationId);
            console.log(`📊 [Simulator] 获取到 ${updatedMessages.length} 条消息`);
            
            const dialogHistory = updatedMessages
              .map(m => {
                const roleLabel = (m.role === 'user' || (m.role as string) === 'simulator') 
                  ? (promptLanguage === 'en' ? 'Leader' : '领导')
                  : (promptLanguage === 'en' ? 'Subordinate' : '下属');
                return `${roleLabel}: ${m.content}`;
              })
              .join('\n');
              
            console.log(`📊 [Simulator] 对话历史（最后200字）: ...${dialogHistory.slice(-200)}`);

            const intentResult = await manasimIntentService.classifyIntent(
              assistantContent,  // 判断 AI 下属的回复
              dialogHistory,
              scenario?.background || '',
              overrideModel,
              conversationId,
              promptLanguage as 'zh' | 'en'  // 🔥 传递语言设置
            );
            
            intentClassification = intentResult.classification;
            intentReason = intentResult.reason;
            console.log(`🔍 [Simulator] 意图分类结果: ${intentClassification} (${intentReason})`);
          } catch (intentError) {
            console.error('[Simulator] 意图分类失败，默认继续:', intentError);
          }
        } else {
          console.log('⚠️ [Simulator] assistantContent 为空，跳过意图分类');
        }

        // 🔥 yield 带有意图分类结果的 done 事件
        if (lastDoneEvent) {
          console.log(`📊 [Simulator] yield done 事件, intent_classification: ${intentClassification}`);
          yield {
            ...lastDoneEvent,
            intent_classification: intentClassification,
            intent_reason: intentReason,
            assistant_message: assistantContent  // 方便调用方使用
          };
        } else {
          console.log('⚠️ [Simulator] lastDoneEvent 为空，无法 yield done 事件！');
        }
      } else {
        // 🔥 非流式模式：用于 Eval 场景，性能更好
        console.log('📝 [Simulator] 使用非流式调用 AI 下属 (Eval 优化)');
        const result = await manasimConversationService.processMessageV3NumericNonStreaming(
          conversationId,
          parsedReply.content,  // 🔥 用解析后的纯回复作为用户输入（不含策略）
          overrideModel,   // 使用指定的模型（或默认模型）
          historyInfo,
          true,            // skipSaveUserMessage: 跳过保存用户消息（已保存为 simulator）
          (promptLanguage || 'zh') as 'zh' | 'en'   // 提示词语言（强制类型转换）
        );

        if (!result.success) {
          throw new Error(result.error || '非流式调用失败');
        }

        // 模拟流式事件输出（保持接口一致）
        if (result.facilitator_output) {
          yield {
            type: 'facilitator_done' as const,
            facilitator_output: result.facilitator_output,
            updated_tmi_state: result.updated_tmi_state,
            new_info: result.new_info || []  // 确保不是 undefined
          };
        }

        // 输出完整内容（非流式，所以一次性输出）
        if (result.content) {
          yield { type: 'chunk' as const, content: result.content };
        }

        // 🔍 在 AI 下属回复后进行意图分类（非流式模式）
        let intentClassification: 'normal' | 'abnormal' | 'ending' = 'normal';
        let intentReason = '';
        
        if (result.content) {
          try {
            // 获取完整对话历史
            const { messages: updatedMessages } = await manasimConversationService.getConversation(conversationId);
            const dialogHistory = updatedMessages
              .map(m => {
                const roleLabel = (m.role === 'user' || (m.role as string) === 'simulator') 
                  ? (promptLanguage === 'en' ? 'Leader' : '领导')
                  : (promptLanguage === 'en' ? 'Subordinate' : '下属');
                return `${roleLabel}: ${m.content}`;
              })
              .join('\n');

            const intentResult = await manasimIntentService.classifyIntent(
              result.content,  // 判断 AI 下属的回复
              dialogHistory,
              scenario?.background || '',
              overrideModel,
              conversationId,
              promptLanguage as 'zh' | 'en'  // 🔥 传递语言设置
            );
            
            intentClassification = intentResult.classification;
            intentReason = intentResult.reason;
            console.log(`🔍 [Simulator NonStream] 意图分类: ${intentClassification} (${intentReason})`);
          } catch (intentError) {
            console.error('[Simulator NonStream] 意图分类失败，默认继续:', intentError);
          }
        }

        // 完成事件（包含意图分类结果）
        yield {
          type: 'done' as const,
          facilitator_output: result.facilitator_output,
          updated_tmi_state: result.updated_tmi_state,
          model_used: result.model_used || '',  // 确保不是 undefined
          assistant_message: result.content || '',  // 🔥 AI 下属的回复
          intent_classification: intentClassification,
          intent_reason: intentReason
        };
      }

      console.log('🎉 [Simulator] 一轮对话完成');
    } catch (error) {
      console.error('[Simulator] 对话失败:', error);
      yield {
        type: 'error',
        message: error instanceof Error ? error.message : '对话失败'
      };
    }
  }

  /**
   * 保存 Simulator 消息
   * 🔥 支持策略解析：如果回复包含策略，只保存回复内容到 content，策略保存到 metadata
   */
  private async saveSimulatorMessage(
    conversationId: string,
    rawContent: string
  ): Promise<ParsedSimulatorReply> {
    const messageId = uuidv4();
    const now = new Date().toISOString();

    // 🔥 解析策略和回复
    const parsed = parseStrategyReply(rawContent);
    
    // 准备 metadata
    const metadata = parsed.hasStrategy ? JSON.stringify({
      strategy: parsed.strategy,
      hasStrategy: true
    }) : null;

    await db.run(
      `INSERT INTO manasim_messages 
       (id, conversation_id, role, content, metadata, timestamp)
       VALUES (?, ?, 'simulator', ?, ?, ?)`,
      [messageId, conversationId, parsed.content, metadata, now]  // 🔥 只保存回复内容
    );

    // 更新对话的 updated_at
    await db.run(
      'UPDATE manasim_conversations SET updated_at = ? WHERE id = ?',
      [now, conversationId]
    );

    return parsed;  // 🔥 返回解析结果供后续使用
  }

  /**
   * 渲染 Simulator 提示词
   * 🔥 支持所有 Scenario 和 Partner 变量
   */
  private renderSimulatorPrompt(
    template: string,
    variables: Record<string, string>
  ): string {
    let result = template;
    
    // 遍历所有变量进行替换
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
      result = result.replace(regex, value);
    }
    
    // 🔥 检查是否有未渲染的变量（用于调试）
    const unreplaced = result.match(/\{\{[^}]+\}\}/g);
    if (unreplaced && unreplaced.length > 0) {
      console.warn('⚠️ [Simulator] 存在未渲染的变量:', unreplaced);
    }
    
    return result;
  }

  // ============================================================================
  // 辅助方法
  // ============================================================================

  private mapRow(row: ManasimSimulatorRow): ManasimSimulator {
    // 解析 tags JSON 字符串
    let tags: string[] = [];
    try {
      tags = row.tags ? JSON.parse(row.tags) : [];
    } catch {
      tags = [];
    }

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      system_prompt: row.system_prompt,
      model: row.model,
      tags,
      sort_order: row.sort_order,
      is_active: row.is_active === 1,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }
}

export const manasimSimulatorService = new ManasimSimulatorService();

