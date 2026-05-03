import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { 
  Conversation, 
  ConversationCreateRequest, 
  MessageCreateRequest,
  ConversationRow,
  MessageRow,
  RoleRow,
  TemplateRow,
  Message,
  PsychologicalState,
  SceneRow,
} from '../types';
import { NotFoundError, ValidationError } from '../middleware/errorHandler';
import { psychologicalStateInitializer } from './psychologicalStateInitializer';
import { openaiService } from './openaiService';
import { aiResponseParser } from './aiResponseParser';
import { psychologicalStateManager } from './psychologicalStateManager';
import { promptService } from './promptService';
import { auditService } from './auditService';
import { systemSettingsService } from './systemSettingsService';
import { sceneService } from './sceneService';

class ConversationService {
  async getAllConversations(): Promise<Conversation[]> {
    const conversationRows = await db.all<ConversationRow>(
      'SELECT * FROM conversations ORDER BY updated_at DESC'
    );
    
    const conversations: Conversation[] = [];
    for (const conversationRow of conversationRows) {
      const conversation = await this.buildConversationFromRow(conversationRow, false); // 不加载消息
      conversations.push(conversation);
    }
    
    return conversations;
  }

  async getConversationById(id: string): Promise<Conversation> {
    const conversationRow = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?', 
      [id]
    );
    
    if (!conversationRow) {
      throw new NotFoundError('对话不存在', { conversationId: id });
    }
    
    return this.buildConversationFromRow(conversationRow, true); // 加载消息
  }

  async createConversation(conversationData: ConversationCreateRequest): Promise<Conversation> {
    const conversationId = uuidv4();
    const now = new Date().toISOString();
    
    // 如果使用模板，获取模板信息
    if (conversationData.template_id) {
      const template = await db.get<TemplateRow>(
        'SELECT * FROM templates WHERE id = ?', 
        [conversationData.template_id]
      );
      if (!template) {
        throw new NotFoundError('指定的模板不存在', { templateId: conversationData.template_id });
      }
      
      // 从模板获取任务和角色ID
      conversationData.task_id = template.task_id;
      conversationData.role_id = template.role_id;
    }
    
    // 新模式：只验证场景存在（场景包含所有必要信息）
    if (!conversationData.task_id && !conversationData.template_id) {
      throw new ValidationError('请选择场景或模板');
    }
    
    if (conversationData.task_id) {
      const scene = await db.get<SceneRow>('SELECT * FROM scenes WHERE id = ?', [conversationData.task_id]);
      if (!scene) {
        throw new NotFoundError('指定的场景不存在', { sceneId: conversationData.task_id });
      }
      
      // 检查场景剧本状态
      if (scene.script_status !== 'completed') {
        throw new ValidationError(`场景剧本未完成生成，当前状态: ${scene.script_status}。请等待剧本生成完成后再创建对话。`);
      }
      
      // 验证剧本信息
      if (!scene.script_info) {
        throw new ValidationError('场景缺少剧本信息，请重新生成剧本后再创建对话。');
      }
      
      // 验证场景是否包含必要的角色信息
      if (!scene.role_info || scene.role_info.trim() === '') {
        console.warn('场景缺少角色信息，将使用默认角色信息');
      }
    }
    
    // 向后兼容：如果指定了role_id，仍然验证其存在性
    if (conversationData.role_id) {
      const role = await db.get<RoleRow>('SELECT * FROM roles WHERE id = ?', [conversationData.role_id]);
      if (!role) {
        throw new NotFoundError('指定的角色不存在', { roleId: conversationData.role_id });
      }
    }
    
    await db.run(
      `INSERT INTO conversations (id, name, task_id, role_id, template_id, status, created_at, updated_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        conversationId, 
        conversationData.name, 
        conversationData.task_id || null, 
        conversationData.role_id || null, 
        conversationData.template_id || null, 
        'active', 
        now, 
        now
      ]
    );
    
    // 如果使用场景且有剧本信息，初始化心理状态
    if (conversationData.task_id) {
      await this.initializePsychologicalStateFromScript(conversationId, conversationData.task_id);
    }
    
    return this.getConversationById(conversationId);
  }

  async updateConversation(id: string, updateData: Partial<ConversationCreateRequest>): Promise<Conversation> {
    // 检查对话是否存在
    const existingConversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?', 
      [id]
    );
    if (!existingConversation) {
      throw new NotFoundError('对话不存在', { conversationId: id });
    }
    
    const now = new Date().toISOString();
    
    // 更新对话信息（主要是名称）
    await db.run(
      'UPDATE conversations SET name = ?, updated_at = ? WHERE id = ?',
      [updateData.name || existingConversation.name, now, id]
    );
    
    return this.getConversationById(id);
  }

  async deleteConversation(id: string): Promise<void> {
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?', 
      [id]
    );
    if (!conversation) {
      throw new NotFoundError('对话不存在', { conversationId: id });
    }
    
    // 由于设置了外键约束，删除对话会级联删除相关消息
    await db.run('DELETE FROM conversations WHERE id = ?', [id]);
  }

  /**
   * 更新对话状态
   * @param conversationId 对话ID
   * @param status 新状态 ('active' | 'completed')
   */
  async updateConversationStatus(conversationId: string, status: 'active' | 'completed'): Promise<void> {
    const now = new Date().toISOString();
    
    await db.run(
      'UPDATE conversations SET status = ?, updated_at = ? WHERE id = ?',
      [status, now, conversationId]
    );
    
    console.log(`✅ 对话状态已更新: ${conversationId} -> ${status}`);
  }

  async sendMessage(conversationId: string, messageData: MessageCreateRequest): Promise<Message> {
    // 检查对话是否存在
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?', 
      [conversationId]
    );
    if (!conversation) {
      throw new NotFoundError('对话不存在', { conversationId });
    }
    
    const messageId = uuidv4();
    const now = new Date().toISOString();
    
    await db.run(
      'INSERT INTO messages (id, conversation_id, role, content, timestamp) VALUES (?, ?, ?, ?, ?)',
      [messageId, conversationId, messageData.role, messageData.content, now]
    );
    
    // 更新对话的最后更新时间
    await db.run(
      'UPDATE conversations SET updated_at = ? WHERE id = ?',
      [now, conversationId]
    );
    
    // 返回创建的消息
    const messageRow = await db.get<MessageRow>(
      'SELECT * FROM messages WHERE id = ?', 
      [messageId]
    );
    
    return this.buildMessageFromRow(messageRow!);
  }

  async sendMessageWithAIReply(conversationId: string, userMessage: string, model?: string, isTimeUp?: boolean): Promise<{ userMessage: Message, aiMessage: Message }> {
    // 0. 获取系统设置（模型和记忆窗口大小）
    const actualModel = model || await systemSettingsService.getPsychologicalStateModel();
    const memoryWindowSize = await systemSettingsService.getMemoryWindowSize();
    
    // 1. 发送用户消息
    const userMessageData = await this.sendMessage(conversationId, {
      role: 'user',
      content: userMessage
    });

    // 声明变量以便在catch块中使用
    let systemPromptWithState = '';

    try {
      // 2. 获取对话完整信息
      const conversationWithDetails = await this.getConversationById(conversationId);
      const scene = conversationWithDetails.scene;
      const role = conversationWithDetails.role;
      const messages = conversationWithDetails.messages;
      const templateId = conversationWithDetails.template?.id;

      // 3. 获取或初始化心理状态
      const currentState = await this.getCurrentPsychologicalState(conversationId, scene, role, templateId);

      // 4. 构建包含心理状态的系统提示词，并获取提示词信息
      let promptInfo: { id: string; name: string } | undefined;
      
      // 如果是"时间到了"，使用特殊提示词
      if (isTimeUp) {
        console.log('⏰ 检测到"时间到了"标记，使用特殊提示词');
        const timeUpPrompt = await promptService.getPromptByName('时间到了');
        const stateText = psychologicalStateManager.generateStateText(currentState);
        // 将认知状态插入到"时间到了"提示词中
        systemPromptWithState = timeUpPrompt.template.replace(
          /<你此前的认知状态>\s*<\/你此前的认知状态>/,
          `<你此前的认知状态>\n${stateText}\n</你此前的认知状态>`
        );
        promptInfo = { id: timeUpPrompt.id, name: timeUpPrompt.name };
      } else {
        systemPromptWithState = await this.buildSystemPromptWithState(scene, role, currentState, templateId);
        // 获取系统提示词信息
        const systemPrompt = await promptService.getActivePromptByCategory('system');
        if (systemPrompt) {
          promptInfo = { id: systemPrompt.id, name: systemPrompt.name };
        }
      }
      
      // 5. 生成AI回复（带重试机制）
      console.log('=== 系统提示词调试 ===');
      console.log('系统提示词长度:', systemPromptWithState.length);
      console.log('系统提示词前200字符:', systemPromptWithState.substring(0, 200));
      console.log('使用的模型:', actualModel);
      console.log('提示词信息:', promptInfo);
      console.log('========================');
      
      const aiReplyContent = await this.generateAIResponseWithRetry(
        scene, role, messages, currentState, actualModel, memoryWindowSize, 3, systemPromptWithState, conversationId, userMessageData.id, promptInfo
      );

      // 5. 如果是"时间到了"，直接使用AI回复，不解析结构化格式
      if (isTimeUp) {
        console.log('⏰ "时间到了"模式：直接使用AI回复，不解析结构化格式');
        
        // 保存AI消息（不更新心理状态）
        const aiMessageData = await this.sendMessage(conversationId, {
          role: 'assistant',
          content: aiReplyContent.trim()
        });

        // 更新对话状态为 'completed'
        await this.updateConversationStatus(conversationId, 'completed');
        console.log('⏰ 对话已结束（时间到了）');

        return {
          userMessage: userMessageData,
          aiMessage: aiMessageData
        };
      }

      // 6. 正常模式：解析AI回复
      const parsedResponse = aiResponseParser.parseResponse(aiReplyContent);
      if (!parsedResponse.isValid) {
        throw new Error('AI回复格式无效');
      }

      // 7. 更新心理状态
      let updatedState = currentState;
      
      // 优先使用新的心理状态更新格式
      if (parsedResponse.psychologicalStateUpdate) {
        updatedState = psychologicalStateManager.updatePsychologicalState(updatedState, parsedResponse.psychologicalStateUpdate);
      } else {
        // 向后兼容：使用旧格式更新
        if (parsedResponse.progressStatus) {
          updatedState = psychologicalStateManager.updateProgressStatus(updatedState, parsedResponse.progressStatus);
        }
        if (parsedResponse.keyPointsUpdate) {
          updatedState = psychologicalStateManager.updateKeyPoints(updatedState, parsedResponse.keyPointsUpdate);
        }
      }

      // 8. 保存AI消息和心理状态
      const aiMessageData = await this.sendMessageWithState(conversationId, {
        role: 'assistant',
        content: parsedResponse.response || aiReplyContent
      }, updatedState, parsedResponse.progressStatus);

      // 9. 保存状态历史记录
      await this.saveConversationState(conversationId, userMessageData.id, userMessage, updatedState, parsedResponse.progressStatus);

      return {
        userMessage: userMessageData,
        aiMessage: aiMessageData
      };

    } catch (error) {
      console.error('AI对话处理失败:', error);
      
      // 记录失败的审计日志
      try {
        await auditService.logAIInteraction({
          conversationId,
          userMessageId: userMessageData.id,
          systemPrompt: systemPromptWithState || '系统提示词构建失败',
          userInput: userMessage,
          aiRawOutput: `处理失败: ${error instanceof Error ? error.message : String(error)}`,
          modelUsed: actualModel,
          isParsingSuccessful: false,
          parsingError: `对话处理失败: ${error instanceof Error ? error.message : String(error)}`,
          retryCount: 0
        });
      } catch (auditError) {
        console.error('审计日志记录失败:', auditError);
      }
      
      // 降级处理：返回错误消息
      const fallbackReply = '抱歉，我正在重新组织语言，请稍后再试。';
      const aiMessageData = await this.sendMessage(conversationId, {
        role: 'assistant',
        content: fallbackReply
      });

      return {
        userMessage: userMessageData,
        aiMessage: aiMessageData
      };
    }
  }

  private async buildConversationFromRow(conversationRow: ConversationRow, includeMessages: boolean = false): Promise<Conversation> {
    const conversation: Conversation = {
      id: conversationRow.id,
      name: conversationRow.name,
      status: conversationRow.status as 'active' | 'completed',
      messages: [],
      created_at: new Date(conversationRow.created_at),
      updated_at: new Date(conversationRow.updated_at)
    };

    // 添加可选字段
    if (conversationRow.task_id) {
      conversation.task_id = conversationRow.task_id;
    }
    if (conversationRow.role_id) {
      conversation.role_id = conversationRow.role_id;
    }
    if (conversationRow.template_id) {
      conversation.template_id = conversationRow.template_id;
    }

    // 添加当前心理状态（从conversations表读取）
    if (conversationRow.psychological_state) {
      try {
        conversation.current_psychological_state = JSON.parse(conversationRow.psychological_state);
        console.log('🔍 [buildConversation] 从conversations表读取心理状态成功');
      } catch (error) {
        console.error('❌ [buildConversation] 解析心理状态失败:', error);
      }
    }
    if (conversationRow.progress_status) {
      try {
        conversation.current_progress_status = JSON.parse(conversationRow.progress_status);
        console.log('🔍 [buildConversation] 从conversations表读取进度状态成功');
      } catch (error) {
        console.error('❌ [buildConversation] 解析进度状态失败:', error);
      }
    }

    // 获取关联信息
    if (conversationRow.task_id) {
      try {
        // 使用sceneService获取完整的场景信息（包括新字段）
        const scene = await sceneService.getSceneById(conversationRow.task_id);
        
        // 设置scene属性（新）
        conversation.scene = scene;
        
        // 保留task属性（向后兼容）
        conversation.task = {
          id: scene.id,
          name: scene.name,
          phases: [], // 对话列表不需要详细phases
          created_at: scene.created_at,
          updated_at: scene.updated_at,
          description: scene.description
        };
      } catch (error) {
        console.warn('加载场景信息失败:', error);
        // 降级处理：使用简单查询
        const scene = await db.get<any>('SELECT * FROM scenes WHERE id = ?', [conversationRow.task_id]);
        if (scene) {
          conversation.scene = {
            id: scene.id,
            name: scene.name,
            description: scene.description,
            mode: scene.mode as 'phases' | 'goals' | 'freeform',
            created_at: new Date(scene.created_at),
            updated_at: new Date(scene.updated_at)
          };
        }
      }
    }

    if (conversationRow.role_id) {
      const role = await db.get<RoleRow>('SELECT * FROM roles WHERE id = ?', [conversationRow.role_id]);
      if (role) {
        conversation.role = {
          id: role.id,
          name: role.name,
          personality: role.personality,
          speaking_style: role.speaking_style,
          background: role.background,
          created_at: new Date(role.created_at),
          updated_at: new Date(role.updated_at)
        };
      }
    }

    if (conversationRow.template_id) {
      const template = await db.get<TemplateRow>('SELECT * FROM templates WHERE id = ?', [conversationRow.template_id]);
      if (template) {
        conversation.template = {
          id: template.id,
          name: template.name,
          task_id: template.task_id,
          role_id: template.role_id,
          created_at: new Date(template.created_at),
          updated_at: new Date(template.updated_at)
        };
        if (template.description) {
          conversation.template.description = template.description;
        }
      }
    }

    // 加载消息（如果需要）
    if (includeMessages) {
      const messageRows = await db.all<MessageRow>(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
        [conversationRow.id]
      );
      
      conversation.messages = messageRows.map(this.buildMessageFromRow);
    }

    return conversation;
  }

  private buildMessageFromRow(messageRow: MessageRow): Message {
    const message: Message = {
      id: messageRow.id,
      conversation_id: messageRow.conversation_id,
      role: messageRow.role as 'user' | 'assistant',
      content: messageRow.content,
      timestamp: new Date(messageRow.timestamp)
    };

    // 添加心理状态信息（如果存在）
    if (messageRow.psychological_state) {
      try {
        message.psychological_state = JSON.parse(messageRow.psychological_state);
      } catch (error) {
        console.warn('解析心理状态失败:', error);
      }
    }

    if (messageRow.progress_status) {
      try {
        message.progress_status = JSON.parse(messageRow.progress_status);
      } catch (error) {
        console.warn('解析进度状态失败:', error);
      }
    }

    return message;
  }

  /**
   * 获取当前心理状态
   */
  private async getCurrentPsychologicalState(conversationId: string, scene: any, role: any, templateId?: string): Promise<PsychologicalState> {
    console.log('🔍 [心理状态读取] 开始获取心理状态, conversationId:', conversationId);
    
    // 1. 优先从conversations表获取当前心理状态（最新、最准确）
    console.log('📊 [心理状态读取] 步骤1: 尝试从conversations表读取');
    const conversation = await db.get<ConversationRow>(
      'SELECT psychological_state FROM conversations WHERE id = ?',
      [conversationId]
    );
    
    console.log('📊 [心理状态读取] conversations表查询结果:', {
      found: !!conversation,
      hasState: !!conversation?.psychological_state,
      stateLength: conversation?.psychological_state?.length
    });
    
    if (conversation?.psychological_state) {
      try {
        const state = JSON.parse(conversation.psychological_state);
        console.log('✅ [心理状态读取] 成功从conversations表解析心理状态:', {
          hasCustomerState: !!state.customerState,
          currentStage: state.stage?.currentStage || state.currentStage,
          trustScore: state.customerState?.trust?.score
        });
        return state;
      } catch (error) {
        console.error('❌ [心理状态读取] 解析conversations表心理状态失败:', error);
      }
    } else {
      console.warn('⚠️  [心理状态读取] conversations表没有心理状态，降级到messages表');
    }
    
    // 2. 降级：从最近的AI消息中获取心理状态
    console.log('📊 [心理状态读取] 步骤2: 尝试从messages表读取');
    const lastAIMessage = await db.get<MessageRow>(
      `SELECT * FROM messages 
       WHERE conversation_id = ? AND role = 'assistant' AND psychological_state IS NOT NULL 
       ORDER BY timestamp DESC LIMIT 1`,
      [conversationId]
    );

    console.log('📊 [心理状态读取] messages表查询结果:', {
      found: !!lastAIMessage,
      hasState: !!lastAIMessage?.psychological_state,
      stateLength: lastAIMessage?.psychological_state?.length
    });

    if (lastAIMessage && lastAIMessage.psychological_state) {
      try {
        const state = JSON.parse(lastAIMessage.psychological_state);
        console.log('✅ [心理状态读取] 成功从messages表解析心理状态:', {
          hasCustomerState: !!state.customerState,
          currentStage: state.stage?.currentStage || state.currentStage
        });
        return state;
      } catch (error) {
        console.error('❌ [心理状态读取] 解析messages表心理状态失败:', error);
      }
    } else {
      console.warn('⚠️  [心理状态读取] messages表也没有心理状态');
    }

    // 如果没有历史状态，需要获取完整的场景信息（包括剧本）
    console.log('📊 [心理状态读取] 步骤3: 初始化新的心理状态');
    let fullScene = scene;
    if (scene?.id && !scene.scriptInfo) {
      try {
        const sceneRow = await db.get<SceneRow>('SELECT * FROM scenes WHERE id = ?', [scene.id]);
        if (sceneRow?.script_info) {
          fullScene = {
            ...scene,
            scriptInfo: JSON.parse(sceneRow.script_info)
          };
          console.log('✅ [心理状态读取] 成功加载场景剧本信息');
        }
      } catch (error) {
        console.error('❌ [心理状态读取] 获取场景剧本信息失败:', error);
      }
    }

    // 从剧本或system prompt初始化心理状态
    if (fullScene?.scriptInfo) {
      console.log('🎯 [心理状态读取] 使用剧本信息初始化心理状态');
      try {
        const initialState = await psychologicalStateInitializer.initializeFromScript(fullScene.scriptInfo, fullScene.objectionQA as any[]);
        console.log('✅ [心理状态读取] 剧本初始化成功:', {
          hasCustomerState: !!initialState.customerState,
          concernPointsCount: initialState.customerState?.concernPoints?.length || 0,
          objectionsCount: initialState.customerState?.keyObjections?.length || 0
        });
        return initialState;
      } catch (error) {
        console.error('❌ [心理状态读取] 剧本初始化失败，使用默认模板:', error);
      }
    }
    
    // 如果没有剧本，从system prompt模板初始化
    console.log('📝 [心理状态读取] 使用系统提示词模板初始化心理状态');
    const systemPrompt = await promptService.buildSystemPrompt(fullScene, role, templateId);
    return psychologicalStateManager.initializeFromPrompt(systemPrompt);
  }

  /**
   * 生成AI回复（带重试机制）
   */
  private async generateAIResponseWithRetry(
    _task: any, 
    _role: any, 
    messages: Message[], 
    _currentState: PsychologicalState, 
    model: string, 
    memoryWindowSize: number,
    maxRetries: number,
    systemPrompt: string,
    conversationId?: string,
    userMessageId?: string,
    promptInfo?: { id: string; name: string }  // 新增：提示词信息
  ): Promise<string> {
    const userInput = messages[messages.length - 1]?.content || '';
    
    // 构建对话历史（限制窗口大小）
    const recentMessages = messages.slice(-memoryWindowSize);
    const conversationHistory = recentMessages.map(message => ({
      role: message.role as 'user' | 'assistant',
      content: message.content
    }));
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const startTime = Date.now();
      
      // GPT-5/GPT-5.1模型只支持temperature=1，其他模型使用0.3
      const temperature = model.includes('gpt-5') ? 1 : 0.3;
      
      // 构建完整的请求参数
      // GPT-5.1 默认就是低延迟模式，无需额外配置
      const requestParams = {
        model: model,
        messages: [
          { role: 'system' as const, content: systemPrompt },
          ...conversationHistory
        ],
        temperature: temperature,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0,
      };
      
      try {
        // 根据模型选择正确的客户端
        const client = openaiService.getClient(model);
        // 直接调用OpenAI API（以便获取完整的响应对象）
        const completion = await client.chat.completions.create(requestParams);
        
        const response = completion.choices[0]?.message?.content;
        if (!response) {
          throw new Error('No response generated from OpenAI');
        }
        
        const responseTimeMs = Date.now() - startTime;
        
        // 验证回复格式
        const parsed = aiResponseParser.parseResponse(response);
        
        // 记录完整的审计日志
        await auditService.logAIInteraction({
          conversationId,
          userMessageId,
          systemPrompt: systemPrompt,  // 保存完整的系统提示词
          userInput,
          aiRawOutput: response,
          aiParsedOutput: parsed.isValid ? JSON.stringify({
            progressStatus: parsed.progressStatus,
            keyPointsUpdate: parsed.keyPointsUpdate,
            response: parsed.response
          }) : undefined,
          modelUsed: model,
          isParsingSuccessful: parsed.isValid,
          parsingError: parsed.isValid ? undefined : `解析失败: ${JSON.stringify(parsed)}`,
          retryCount: attempt - 1,
          // 新增：完整信息
          apiRequestFull: requestParams,
          apiResponseFull: completion,
          promptTokens: completion.usage?.prompt_tokens || 0,
          completionTokens: completion.usage?.completion_tokens || 0,
          totalTokens: completion.usage?.total_tokens || 0,
          responseTimeMs: responseTimeMs,
          callType: 'conversation',
          // 提示词追踪
          promptId: promptInfo?.id || undefined,
          promptName: promptInfo?.name || undefined
        });
        
        if (parsed.isValid) {
          return response;
        }

        console.warn(`尝试 ${attempt}/${maxRetries}: AI回复格式无效，重试...`);
        console.log('AI原始回复:', response);
        console.log('解析结果:', JSON.stringify(parsed, null, 2));
        
      } catch (error) {
        const responseTimeMs = Date.now() - startTime;
        
        console.error(`=== AI调用失败详情 (尝试 ${attempt}/${maxRetries}) ===`);
        console.error('错误对象:', error);
        console.error('错误消息:', error instanceof Error ? error.message : String(error));
        console.error('错误堆栈:', error instanceof Error ? error.stack : 'N/A');
        console.error('使用的模型:', model);
        console.error('系统提示词长度:', systemPrompt?.length || 0);
        console.error('消息数量:', messages?.length || 0);
        console.error('===============================');
        
        // 记录错误的审计日志
        try {
          await auditService.logAIInteraction({
            conversationId,
            userMessageId,
            systemPrompt: systemPrompt,  // 保存完整的系统提示词
            userInput,
            aiRawOutput: `错误: ${error}`,
            modelUsed: model,
            isParsingSuccessful: false,
            parsingError: `API调用失败: ${error}`,
            retryCount: attempt - 1,
            // 新增：完整信息（失败情况）
            apiRequestFull: requestParams,
            apiResponseFull: null,
            responseTimeMs: responseTimeMs,
            callType: 'conversation',
            // 提示词追踪
            promptId: promptInfo?.id || undefined,
            promptName: promptInfo?.name || undefined
          });
        } catch (auditError) {
          console.error('审计日志记录失败:', auditError);
        }
        
        if (attempt === maxRetries) {
          throw error;
        }
      }
    }
    
    // 记录最终失败的审计日志
    await auditService.logAIInteraction({
      conversationId,
      userMessageId,
      systemPrompt: systemPrompt,  // 保存完整的系统提示词
      userInput,
      aiRawOutput: '所有重试均失败，未获得有效回复',
      modelUsed: model,
      isParsingSuccessful: false,
      parsingError: `超过最大重试次数(${maxRetries})，所有尝试均失败`,
      retryCount: maxRetries,
      callType: 'conversation',
      // 提示词追踪
      promptId: promptInfo?.id || undefined,
      promptName: promptInfo?.name || undefined
    });
    
    throw new Error('AI回复生成失败，超过最大重试次数');
  }

  /**
   * 发送消息并保存心理状态
   */
  private async sendMessageWithState(
    conversationId: string, 
    messageData: MessageCreateRequest, 
    psychologicalState: PsychologicalState,
    progressStatus: any
  ): Promise<Message> {
    const messageId = uuidv4();
    const now = new Date().toISOString();
    
    await db.run(
      `INSERT INTO messages (id, conversation_id, role, content, timestamp, psychological_state, progress_status) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        messageId, 
        conversationId, 
        messageData.role, 
        messageData.content, 
        now,
        JSON.stringify(psychologicalState),
        progressStatus ? JSON.stringify(progressStatus) : null
      ]
    );
    
    // 更新对话的最后更新时间和当前心理状态
    await db.run(
      `UPDATE conversations 
       SET updated_at = ?, 
           psychological_state = ?,
           progress_status = ?
       WHERE id = ?`,
      [
        now, 
        JSON.stringify(psychologicalState),
        progressStatus ? JSON.stringify(progressStatus) : null,
        conversationId
      ]
    );
    
    // 返回创建的消息
    const messageRow = await db.get<MessageRow>(
      'SELECT * FROM messages WHERE id = ?', 
      [messageId]
    );
    
    return this.buildMessageFromRow(messageRow!);
  }

  /**
   * 保存对话状态历史
   */
  private async saveConversationState(
    conversationId: string,
    messageId: string,
    userMessageContent: string,
    psychologicalState: PsychologicalState,
    progressStatus: any
  ): Promise<void> {
    const stateId = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO conversation_states (id, conversation_id, message_id, user_message_content, psychological_state, progress_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        stateId,
        conversationId,
        messageId,
        userMessageContent,
        JSON.stringify(psychologicalState),
        progressStatus ? JSON.stringify(progressStatus) : '{}',
        now
      ]
    );
  }


  /**
   * 构建包含心理状态的系统提示词
   */
  private async buildSystemPromptWithState(scene: any, role: any, currentState: PsychologicalState, templateId?: string): Promise<string> {
    try {
      console.log('=== 构建系统提示词调试 ===');
      console.log('当前心理状态:', JSON.stringify(currentState, null, 2));
      
      // 生成当前认知状态文本
      const stateText = psychologicalStateManager.generateStateText(currentState);
      console.log('生成的认知状态文本长度:', stateText.length);
      console.log('认知状态文本前200字符:', stateText.substring(0, 200));
      
      // 无论是第一次还是后续对话，都要将认知状态注入到系统提示词中
      const systemPromptWithState = await promptService.buildSystemPrompt(scene, role, templateId, stateText);
      
      return systemPromptWithState;
    } catch (error) {
      console.error('构建包含心理状态的系统提示词失败:', error);
      // 降级处理：返回基础模板
      return `你是一个AI陪练角色。

<你此前的认知状态>
初始状态
</你此前的认知状态>

请按照要求的格式回复，包含state_update和response两个部分。`;
    }
  }

  /**
   * 从场景剧本初始化对话的心理状态
   */
  private async initializePsychologicalStateFromScript(conversationId: string, sceneId: string): Promise<void> {
    try {
      // 1. 获取场景剧本信息
      const scene = await db.get<SceneRow>('SELECT * FROM scenes WHERE id = ?', [sceneId]);
      if (!scene || !scene.script_info) {
        console.warn(`对话 ${conversationId} 的场景 ${sceneId} 缺少剧本信息，跳过心理状态初始化`);
        return;
      }

      // 2. 解析剧本信息
      let scriptInfo;
      try {
        scriptInfo = JSON.parse(scene.script_info);
      } catch (error) {
        console.error(`解析场景 ${sceneId} 的剧本信息失败:`, error);
        return;
      }

      // 3. 验证剧本信息
      const validation = psychologicalStateInitializer.validateScriptInfo(scriptInfo);
      if (!validation.valid) {
        console.error(`场景 ${sceneId} 的剧本信息无效: ${validation.error}`);
        return;
      }

      // 4. 初始化心理状态（尝试解析 objection_qa 以注入语义点）
      let objectionQAForInit: any[] | undefined;
      if (scene.objection_qa) {
        try {
          objectionQAForInit = JSON.parse(scene.objection_qa);
        } catch {
          // 解析失败不影响主流程
        }
      }
      const initialState = await psychologicalStateInitializer.initializeFromScript(scriptInfo, objectionQAForInit);
      const now = new Date().toISOString();
      
      // 5. 将初始心理状态保存到conversations表
      await db.run(
        `UPDATE conversations 
         SET psychological_state = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          JSON.stringify(initialState),
          now,
          conversationId
        ]
      );

      console.log(`✅ 对话 ${conversationId} 心理状态初始化成功，剧本摘要: ${psychologicalStateInitializer.getScriptSummary(scriptInfo)}`);
      
    } catch (error) {
      console.error(`对话 ${conversationId} 心理状态初始化失败:`, error);
      // 不抛出错误，允许对话创建继续，只是没有初始化的心理状态
    }
  }

  /**
   * 重新生成最后一条AI回复
   * 1. 删除最后一条AI消息
   * 2. 回滚心理状态到倒数第二条AI消息
   * 3. 基于用户的最后一条消息重新生成AI回复
   */
  async regenerateLastMessage(conversationId: string, model?: string): Promise<Message> {
    console.log('🔄 [重说] 开始重新生成, conversationId:', conversationId);
    
    // 开始事务
    await db.run('BEGIN TRANSACTION');
    
    try {
      // 步骤1: 获取对话的所有消息
      const messages = await db.all<MessageRow>(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
        [conversationId]
      );
      
      console.log('📊 [重说] 当前消息数量:', messages.length);
      
      if (messages.length === 0) {
        throw new ValidationError('对话中没有消息');
      }
      
      // 步骤2: 验证最后一条消息是AI消息
      const lastMessage = messages[messages.length - 1];
      if (!lastMessage) {
        throw new ValidationError('对话中没有消息');
      }
      
      console.log('📊 [重说] 最后一条消息:', {
        id: lastMessage.id,
        role: lastMessage.role,
        contentPreview: lastMessage.content.substring(0, 50)
      });
      
      if (lastMessage.role !== 'assistant') {
        throw new ValidationError('最后一条消息不是AI回复，无法重说');
      }
      
      // 步骤3: 获取最后一条用户消息
      const userMessages = messages.filter(m => m.role === 'user');
      if (userMessages.length === 0) {
        throw new ValidationError('没有找到用户消息');
      }
      const lastUserMessage = userMessages[userMessages.length - 1];
      if (!lastUserMessage) {
        throw new ValidationError('没有找到用户消息');
      }
      
      console.log('📊 [重说] 最后一条用户消息:', {
        id: lastUserMessage.id,
        contentPreview: lastUserMessage.content.substring(0, 50)
      });
      
      // 步骤4: 删除最后一条AI消息
      console.log('🗑️  [重说] 删除最后一条AI消息, id:', lastMessage.id);
      await db.run(
        'DELETE FROM messages WHERE id = ?',
        [lastMessage.id]
      );
      
      // 步骤5: 查询倒数第二条AI消息的心理状态（用于回滚）
      const aiMessages = messages.filter(m => m.role === 'assistant');
      let rolledBackState: PsychologicalState;
      
      if (aiMessages.length > 1) {
        // 有倒数第二条AI消息，使用其心理状态
        const secondLastAIMessage = aiMessages[aiMessages.length - 2];
        if (!secondLastAIMessage) {
          throw new Error('无法获取倒数第二条AI消息');
        }
        
        console.log('📊 [重说] 找到倒数第二条AI消息, id:', secondLastAIMessage.id);
        
        if (secondLastAIMessage.psychological_state) {
          try {
            rolledBackState = JSON.parse(secondLastAIMessage.psychological_state);
            console.log('✅ [重说] 成功解析倒数第二条AI消息的心理状态');
          } catch (error) {
            console.error('❌ [重说] 解析倒数第二条AI消息心理状态失败:', error);
            throw new Error('心理状态解析失败');
          }
        } else {
          console.warn('⚠️  [重说] 倒数第二条AI消息没有心理状态，使用初始状态');
          rolledBackState = await this.getInitialPsychologicalState(conversationId);
        }
      } else {
        // 这是第一条AI回复，使用初始心理状态
        console.log('📊 [重说] 这是第一条AI回复，使用初始心理状态');
        rolledBackState = await this.getInitialPsychologicalState(conversationId);
      }
      
      // 步骤6: 更新conversations表的心理状态（回滚）
      console.log('💾 [重说] 更新conversations表的心理状态（回滚）');
      await db.run(
        'UPDATE conversations SET psychological_state = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(rolledBackState), new Date().toISOString(), conversationId]
      );
      
      // 提交事务（删除和回滚状态）
      await db.run('COMMIT');
      console.log('✅ [重说] 事务提交成功（删除消息 + 回滚状态）');
      
      // 步骤7: 调用现有逻辑重新生成AI回复
      console.log('🤖 [重说] 开始重新生成AI回复');
      
      // 获取对话完整信息
      const conversationWithDetails = await this.getConversationById(conversationId);
      const scene = conversationWithDetails.scene;
      const role = conversationWithDetails.role;
      const templateId = conversationWithDetails.template?.id;
      
      // 获取系统设置
      const actualModel = model || await systemSettingsService.getPsychologicalStateModel();
      const memoryWindowSize = await systemSettingsService.getMemoryWindowSize();
      
      // 构建系统提示词并获取提示词信息
      const systemPromptWithState = await this.buildSystemPromptWithState(scene, role, rolledBackState, templateId);
      const systemPrompt = await promptService.getActivePromptByCategory('system');
      const promptInfo = systemPrompt ? { id: systemPrompt.id, name: systemPrompt.name } : undefined;
      
      // 重新获取消息列表（已删除最后一条AI消息）
      const updatedMessageRows = await db.all<MessageRow>(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
        [conversationId]
      );
      
      // 转换MessageRow到Message（将timestamp从string转为Date）
      const updatedMessages: Message[] = updatedMessageRows.map(row => {
        const message: Message = {
          id: row.id,
          conversation_id: row.conversation_id,
          role: row.role,
          content: row.content,
          timestamp: new Date(row.timestamp)
        };
        if (row.psychological_state) {
          message.psychological_state = JSON.parse(row.psychological_state);
        }
        if (row.progress_status) {
          message.progress_status = row.progress_status;
        }
        return message;
      });
      
      // 生成AI回复
      const aiReplyContent = await this.generateAIResponseWithRetry(
        scene, role, updatedMessages, rolledBackState, actualModel, memoryWindowSize, 3, systemPromptWithState, conversationId, lastUserMessage.id, promptInfo
      );
      
      // 解析AI回复
      const parsedResponse = aiResponseParser.parseResponse(aiReplyContent);
      if (!parsedResponse.isValid) {
        throw new Error('AI回复格式无效');
      }
      
      // 更新心理状态
      let updatedState = rolledBackState;
      if (parsedResponse.psychologicalStateUpdate) {
        updatedState = psychologicalStateManager.updatePsychologicalState(updatedState, parsedResponse.psychologicalStateUpdate);
      } else {
        if (parsedResponse.progressStatus) {
          updatedState = psychologicalStateManager.updateProgressStatus(updatedState, parsedResponse.progressStatus);
        }
        if (parsedResponse.keyPointsUpdate) {
          updatedState = psychologicalStateManager.updateKeyPoints(updatedState, parsedResponse.keyPointsUpdate);
        }
      }
      
      // 保存新的AI消息
      const newAIMessage = await this.sendMessageWithState(conversationId, {
        role: 'assistant',
        content: parsedResponse.response || aiReplyContent
      }, updatedState, parsedResponse.progressStatus);
      
      // 保存状态历史记录
      await this.saveConversationState(conversationId, lastUserMessage.id, lastUserMessage.content, updatedState, parsedResponse.progressStatus);
      
      console.log('✅ [重说] 重新生成成功, 新消息id:', newAIMessage.id);
      
      return newAIMessage;
      
    } catch (error) {
      // 回滚事务
      await db.run('ROLLBACK');
      console.error('❌ [重说] 失败，事务已回滚:', error);
      throw error;
    }
  }
  
  /**
   * 获取初始心理状态
   * 从scene的scriptInfo中获取，如果没有则返回默认空状态
   */
  private async getInitialPsychologicalState(conversationId: string): Promise<PsychologicalState> {
    console.log('🔍 [初始状态] 获取初始心理状态, conversationId:', conversationId);
    
    // 获取对话信息
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?',
      [conversationId]
    );
    
    if (!conversation) {
      throw new NotFoundError('对话不存在');
    }
    
    // 如果有scene，从scene的scriptInfo获取初始状态
    if (conversation.task_id) {
      const scene = await db.get<SceneRow>(
        'SELECT * FROM scenes WHERE id = ?',
        [conversation.task_id]
      );
      
      if (scene?.script_info) {
        try {
          const scriptInfo = JSON.parse(scene.script_info);
          if (scriptInfo.initialPsychologicalState) {
            console.log('✅ [初始状态] 从scene的scriptInfo获取初始状态');
            return scriptInfo.initialPsychologicalState;
          }
        } catch (error) {
          console.error('❌ [初始状态] 解析scriptInfo失败:', error);
        }
      }
    }
    
    // 返回默认空状态
    console.log('⚠️  [初始状态] 使用默认空状态');
    return {
      stage: {
        currentStage: 'opening',
        why_current_stage: '',
        principles: ''
      },
      customerState: {
        trust: { score: 0, progressSummary: '' },
        concernPoints: [],
        keyObjections: [],
        commitment: { willingnessStatus: '', briefing: '' }
      }
    };
  }

  /**
   * 创建对话快照（用于残局功能）
   * 核心方法：保存对话的完整状态，包括所有消息、心理状态、提示词等
   */
  async createSnapshot(conversationId: string, uiState: any): Promise<any> {
    // 1. 获取对话基础信息
    const conversation = await this.getConversationById(conversationId);
    
    if (!conversation) {
      throw new NotFoundError('对话不存在', { conversationId });
    }

    // 2. 获取所有消息（包含心理状态）
    let messages = await db.all<MessageRow>(
      'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
      [conversationId]
    );

    if (messages.length === 0) {
      throw new ValidationError('不能保存空对话为残局');
    }

    console.log('📸 [创建快照] 原始消息数量:', messages.length);

    // 2.5 残局保存逻辑：删除最后一条AI消息，并恢复到之前的状态
    const lastMsgInList = messages[messages.length - 1];
    if (lastMsgInList && lastMsgInList.role === 'assistant') {
      console.log('📸 [残局保存] 检测到最后一条消息是AI回复，将删除并回退状态');
      console.log('📸 [残局保存] 最后一条AI消息ID:', lastMsgInList.id);
      console.log('📸 [残局保存] AI消息内容预览:', lastMsgInList.content.substring(0, 50));
      
      // 删除最后一条AI消息
      messages = messages.slice(0, -1);
      console.log('📸 [残局保存] 删除后剩余消息数量:', messages.length);
      
      if (messages.length === 0) {
        throw new ValidationError('删除AI回复后没有剩余消息，无法创建残局');
      }
    } else {
      console.log('📸 [残局保存] 最后一条消息是用户消息，无需删除');
    }

    // 3. 获取回退后的心理状态
    console.log('📸 [创建快照] 步骤3: 获取回退后的心理状态');
    let currentPsychologicalState: any = {};
    
    // 3.1 由于删除了最后一条AI消息，需要从当前最后一条消息获取心理状态
    // 优先从剩余消息中最后一条AI消息获取（因为AI消息才有更新后的心理状态）
    const remainingAIMessages = messages.filter(m => m.role === 'assistant');
    
    if (remainingAIMessages.length > 0) {
      const lastRemainingAIMessage = remainingAIMessages[remainingAIMessages.length - 1];
      if (lastRemainingAIMessage) {
        console.log('📸 [残局保存] 从倒数第二条AI消息获取心理状态');
        console.log('📸 [残局保存] AI消息ID:', lastRemainingAIMessage.id);
        
        if (lastRemainingAIMessage.psychological_state) {
          try {
            currentPsychologicalState = JSON.parse(lastRemainingAIMessage.psychological_state);
            console.log('✅ [残局保存] 从倒数第二条AI消息获取心理状态成功:', {
              hasCustomerState: !!currentPsychologicalState.customerState,
              currentStage: currentPsychologicalState.stage?.currentStage || currentPsychologicalState.currentStage,
              trustScore: currentPsychologicalState.customerState?.trust?.score
            });
          } catch (error) {
            console.error('❌ [残局保存] 解析心理状态失败:', error);
          }
        } else {
          console.warn('⚠️  [残局保存] 倒数第二条AI消息没有心理状态');
        }
      }
    } else {
      // 3.2 如果没有AI消息了（说明只有用户首次发送的消息），使用初始状态
      console.warn('⚠️  [残局保存] 没有AI消息，将使用空的初始心理状态');
      currentPsychologicalState = {};
    }

    // 4. 获取场景完整数据
    if (!conversation.scene) {
      throw new ValidationError('对话没有关联场景，无法创建残局');
    }
    
    const scene = await sceneService.getSceneById(conversation.scene.id);

    // 5. 获取角色完整数据（如果有）
    let role = undefined;
    if (conversation.role) {
      const roleRow = await db.get<RoleRow>(
        'SELECT * FROM roles WHERE id = ?',
        [conversation.role.id]
      );
      
      if (roleRow) {
        role = {
          id: roleRow.id,
          name: roleRow.name,
          personality: roleRow.personality,
          speaking_style: roleRow.speaking_style,
          background: roleRow.background,
          created_at: new Date(roleRow.created_at),
          updated_at: new Date(roleRow.updated_at)
        };
      }
    }

    // 6. 获取并渲染系统提示词
    const systemPrompt = await promptService.getActivePromptByCategory('system' as any);
    if (!systemPrompt) {
      throw new NotFoundError('系统提示词不存在');
    }
    const renderedSystemPrompt = await promptService.renderPrompt(
      'system' as any,
      { scene, role: role || {} }
    );

    // 7. 获取并渲染人设提示词
    const personaPrompt = await promptService.getActivePromptByCategory('persona' as any);
    if (!personaPrompt) {
      throw new NotFoundError('人设提示词不存在');
    }
    const renderedPersonaPrompt = await promptService.renderPrompt(
      'persona' as any,
      { scene, role: role || {} }
    );

    // 8. 获取模型配置
    const settings = await systemSettingsService.getSettings();
    const conversationModel = settings.default_model || 'chatbot-faq-azure-gpt-4o';
    const psychologicalModel = settings.psychological_state_model || 'chatbot-faq-azure-gpt-4o';

    // 9. 准备最后一条消息信息
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage) {
      throw new ValidationError('消息列表为空');
    }
    const lastMessagePreview = lastMessage.content.substring(0, 50);

    // 10. 组装完整快照
    const snapshot = {
      conversation_id: conversationId,
      conversation_name: conversation.name,
      conversation_status: conversation.status,
      
      scene,
      role,
      
      messages,
      
      current_psychological_state: currentPsychologicalState,
      current_progress_status: {}, // TODO: 从哪里获取？
      
      system_prompt_snapshot: {
        prompt_id: systemPrompt.id,
        prompt_name: systemPrompt.name,
        template: systemPrompt.template,
        rendered_content: renderedSystemPrompt
      },
      
      persona_prompt_snapshot: {
        prompt_id: personaPrompt.id,
        prompt_name: personaPrompt.name,
        template: personaPrompt.template,
        rendered_content: renderedPersonaPrompt
      },
      
      conversation_model: conversationModel,
      psychological_model: psychologicalModel,
      
      ui_state: uiState || {
        can_evaluate: messages.length > 0,
        conversation_ending_triggered: false,
        show_conversation_ending: false,
        input_disabled: false
      },
      
      snapshot_at: new Date().toISOString(),
      message_count: messages.length,
      last_message_role: lastMessage.role,
      last_message_preview: lastMessagePreview
    };

    return snapshot;
  }
}

export const conversationService = new ConversationService();
