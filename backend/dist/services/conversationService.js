"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.conversationService = void 0;
const uuid_1 = require("uuid");
const database_1 = require("../models/database");
const errorHandler_1 = require("../middleware/errorHandler");
const psychologicalStateInitializer_1 = require("./psychologicalStateInitializer");
const openaiService_1 = require("./openaiService");
const aiResponseParser_1 = require("./aiResponseParser");
const psychologicalStateManager_1 = require("./psychologicalStateManager");
const promptService_1 = require("./promptService");
const auditService_1 = require("./auditService");
const systemSettingsService_1 = require("./systemSettingsService");
const sceneService_1 = require("./sceneService");
class ConversationService {
    async getAllConversations() {
        const conversationRows = await database_1.db.all('SELECT * FROM conversations ORDER BY updated_at DESC');
        const conversations = [];
        for (const conversationRow of conversationRows) {
            const conversation = await this.buildConversationFromRow(conversationRow, false);
            conversations.push(conversation);
        }
        return conversations;
    }
    async getConversationById(id) {
        const conversationRow = await database_1.db.get('SELECT * FROM conversations WHERE id = ?', [id]);
        if (!conversationRow) {
            throw new errorHandler_1.NotFoundError('对话不存在', { conversationId: id });
        }
        return this.buildConversationFromRow(conversationRow, true);
    }
    async createConversation(conversationData) {
        const conversationId = (0, uuid_1.v4)();
        const now = new Date().toISOString();
        if (conversationData.template_id) {
            const template = await database_1.db.get('SELECT * FROM templates WHERE id = ?', [conversationData.template_id]);
            if (!template) {
                throw new errorHandler_1.NotFoundError('指定的模板不存在', { templateId: conversationData.template_id });
            }
            conversationData.task_id = template.task_id;
            conversationData.role_id = template.role_id;
        }
        if (!conversationData.task_id && !conversationData.template_id) {
            throw new errorHandler_1.ValidationError('请选择场景或模板');
        }
        if (conversationData.task_id) {
            const scene = await database_1.db.get('SELECT * FROM scenes WHERE id = ?', [conversationData.task_id]);
            if (!scene) {
                throw new errorHandler_1.NotFoundError('指定的场景不存在', { sceneId: conversationData.task_id });
            }
            if (scene.script_status !== 'completed') {
                throw new errorHandler_1.ValidationError(`场景剧本未完成生成，当前状态: ${scene.script_status}。请等待剧本生成完成后再创建对话。`);
            }
            if (!scene.script_info) {
                throw new errorHandler_1.ValidationError('场景缺少剧本信息，请重新生成剧本后再创建对话。');
            }
            if (!scene.role_info || scene.role_info.trim() === '') {
                console.warn('场景缺少角色信息，将使用默认角色信息');
            }
        }
        if (conversationData.role_id) {
            const role = await database_1.db.get('SELECT * FROM roles WHERE id = ?', [conversationData.role_id]);
            if (!role) {
                throw new errorHandler_1.NotFoundError('指定的角色不存在', { roleId: conversationData.role_id });
            }
        }
        await database_1.db.run(`INSERT INTO conversations (id, name, task_id, role_id, template_id, status, created_at, updated_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
            conversationId,
            conversationData.name,
            conversationData.task_id || null,
            conversationData.role_id || null,
            conversationData.template_id || null,
            'active',
            now,
            now
        ]);
        if (conversationData.task_id) {
            await this.initializePsychologicalStateFromScript(conversationId, conversationData.task_id);
        }
        return this.getConversationById(conversationId);
    }
    async updateConversation(id, updateData) {
        const existingConversation = await database_1.db.get('SELECT * FROM conversations WHERE id = ?', [id]);
        if (!existingConversation) {
            throw new errorHandler_1.NotFoundError('对话不存在', { conversationId: id });
        }
        const now = new Date().toISOString();
        await database_1.db.run('UPDATE conversations SET name = ?, updated_at = ? WHERE id = ?', [updateData.name || existingConversation.name, now, id]);
        return this.getConversationById(id);
    }
    async deleteConversation(id) {
        const conversation = await database_1.db.get('SELECT * FROM conversations WHERE id = ?', [id]);
        if (!conversation) {
            throw new errorHandler_1.NotFoundError('对话不存在', { conversationId: id });
        }
        await database_1.db.run('DELETE FROM conversations WHERE id = ?', [id]);
    }
    async updateConversationStatus(conversationId, status) {
        const now = new Date().toISOString();
        await database_1.db.run('UPDATE conversations SET status = ?, updated_at = ? WHERE id = ?', [status, now, conversationId]);
        console.log(`✅ 对话状态已更新: ${conversationId} -> ${status}`);
    }
    async sendMessage(conversationId, messageData) {
        const conversation = await database_1.db.get('SELECT * FROM conversations WHERE id = ?', [conversationId]);
        if (!conversation) {
            throw new errorHandler_1.NotFoundError('对话不存在', { conversationId });
        }
        const messageId = (0, uuid_1.v4)();
        const now = new Date().toISOString();
        await database_1.db.run('INSERT INTO messages (id, conversation_id, role, content, timestamp) VALUES (?, ?, ?, ?, ?)', [messageId, conversationId, messageData.role, messageData.content, now]);
        await database_1.db.run('UPDATE conversations SET updated_at = ? WHERE id = ?', [now, conversationId]);
        const messageRow = await database_1.db.get('SELECT * FROM messages WHERE id = ?', [messageId]);
        return this.buildMessageFromRow(messageRow);
    }
    async sendMessageWithAIReply(conversationId, userMessage, model, isTimeUp) {
        const actualModel = model || await systemSettingsService_1.systemSettingsService.getPsychologicalStateModel();
        const memoryWindowSize = await systemSettingsService_1.systemSettingsService.getMemoryWindowSize();
        const userMessageData = await this.sendMessage(conversationId, {
            role: 'user',
            content: userMessage
        });
        let systemPromptWithState = '';
        try {
            const conversationWithDetails = await this.getConversationById(conversationId);
            const scene = conversationWithDetails.scene;
            const role = conversationWithDetails.role;
            const messages = conversationWithDetails.messages;
            const templateId = conversationWithDetails.template?.id;
            const currentState = await this.getCurrentPsychologicalState(conversationId, scene, role, templateId);
            let promptInfo;
            if (isTimeUp) {
                console.log('⏰ 检测到"时间到了"标记，使用特殊提示词');
                const timeUpPrompt = await promptService_1.promptService.getPromptByName('时间到了');
                const stateText = psychologicalStateManager_1.psychologicalStateManager.generateStateText(currentState);
                systemPromptWithState = timeUpPrompt.template.replace(/<你此前的认知状态>\s*<\/你此前的认知状态>/, `<你此前的认知状态>\n${stateText}\n</你此前的认知状态>`);
                promptInfo = { id: timeUpPrompt.id, name: timeUpPrompt.name };
            }
            else {
                systemPromptWithState = await this.buildSystemPromptWithState(scene, role, currentState, templateId);
                const systemPrompt = await promptService_1.promptService.getActivePromptByCategory('system');
                if (systemPrompt) {
                    promptInfo = { id: systemPrompt.id, name: systemPrompt.name };
                }
            }
            console.log('=== 系统提示词调试 ===');
            console.log('系统提示词长度:', systemPromptWithState.length);
            console.log('系统提示词前200字符:', systemPromptWithState.substring(0, 200));
            console.log('使用的模型:', actualModel);
            console.log('提示词信息:', promptInfo);
            console.log('========================');
            const aiReplyContent = await this.generateAIResponseWithRetry(scene, role, messages, currentState, actualModel, memoryWindowSize, 3, systemPromptWithState, conversationId, userMessageData.id, promptInfo);
            if (isTimeUp) {
                console.log('⏰ "时间到了"模式：直接使用AI回复，不解析结构化格式');
                const aiMessageData = await this.sendMessage(conversationId, {
                    role: 'assistant',
                    content: aiReplyContent.trim()
                });
                await this.updateConversationStatus(conversationId, 'completed');
                console.log('⏰ 对话已结束（时间到了）');
                return {
                    userMessage: userMessageData,
                    aiMessage: aiMessageData
                };
            }
            const parsedResponse = aiResponseParser_1.aiResponseParser.parseResponse(aiReplyContent);
            if (!parsedResponse.isValid) {
                throw new Error('AI回复格式无效');
            }
            let updatedState = currentState;
            if (parsedResponse.psychologicalStateUpdate) {
                updatedState = psychologicalStateManager_1.psychologicalStateManager.updatePsychologicalState(updatedState, parsedResponse.psychologicalStateUpdate);
            }
            else {
                if (parsedResponse.progressStatus) {
                    updatedState = psychologicalStateManager_1.psychologicalStateManager.updateProgressStatus(updatedState, parsedResponse.progressStatus);
                }
                if (parsedResponse.keyPointsUpdate) {
                    updatedState = psychologicalStateManager_1.psychologicalStateManager.updateKeyPoints(updatedState, parsedResponse.keyPointsUpdate);
                }
            }
            const aiMessageData = await this.sendMessageWithState(conversationId, {
                role: 'assistant',
                content: parsedResponse.response || aiReplyContent
            }, updatedState, parsedResponse.progressStatus);
            await this.saveConversationState(conversationId, userMessageData.id, userMessage, updatedState, parsedResponse.progressStatus);
            return {
                userMessage: userMessageData,
                aiMessage: aiMessageData
            };
        }
        catch (error) {
            console.error('AI对话处理失败:', error);
            try {
                await auditService_1.auditService.logAIInteraction({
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
            }
            catch (auditError) {
                console.error('审计日志记录失败:', auditError);
            }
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
    async buildConversationFromRow(conversationRow, includeMessages = false) {
        const conversation = {
            id: conversationRow.id,
            name: conversationRow.name,
            status: conversationRow.status,
            messages: [],
            created_at: new Date(conversationRow.created_at),
            updated_at: new Date(conversationRow.updated_at)
        };
        if (conversationRow.task_id) {
            conversation.task_id = conversationRow.task_id;
        }
        if (conversationRow.role_id) {
            conversation.role_id = conversationRow.role_id;
        }
        if (conversationRow.template_id) {
            conversation.template_id = conversationRow.template_id;
        }
        if (conversationRow.psychological_state) {
            try {
                conversation.current_psychological_state = JSON.parse(conversationRow.psychological_state);
                console.log('🔍 [buildConversation] 从conversations表读取心理状态成功');
            }
            catch (error) {
                console.error('❌ [buildConversation] 解析心理状态失败:', error);
            }
        }
        if (conversationRow.progress_status) {
            try {
                conversation.current_progress_status = JSON.parse(conversationRow.progress_status);
                console.log('🔍 [buildConversation] 从conversations表读取进度状态成功');
            }
            catch (error) {
                console.error('❌ [buildConversation] 解析进度状态失败:', error);
            }
        }
        if (conversationRow.task_id) {
            try {
                const scene = await sceneService_1.sceneService.getSceneById(conversationRow.task_id);
                conversation.scene = scene;
                conversation.task = {
                    id: scene.id,
                    name: scene.name,
                    phases: [],
                    created_at: scene.created_at,
                    updated_at: scene.updated_at,
                    description: scene.description
                };
            }
            catch (error) {
                console.warn('加载场景信息失败:', error);
                const scene = await database_1.db.get('SELECT * FROM scenes WHERE id = ?', [conversationRow.task_id]);
                if (scene) {
                    conversation.scene = {
                        id: scene.id,
                        name: scene.name,
                        description: scene.description,
                        mode: scene.mode,
                        created_at: new Date(scene.created_at),
                        updated_at: new Date(scene.updated_at)
                    };
                }
            }
        }
        if (conversationRow.role_id) {
            const role = await database_1.db.get('SELECT * FROM roles WHERE id = ?', [conversationRow.role_id]);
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
            const template = await database_1.db.get('SELECT * FROM templates WHERE id = ?', [conversationRow.template_id]);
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
        if (includeMessages) {
            const messageRows = await database_1.db.all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC', [conversationRow.id]);
            conversation.messages = messageRows.map(this.buildMessageFromRow);
        }
        return conversation;
    }
    buildMessageFromRow(messageRow) {
        const message = {
            id: messageRow.id,
            conversation_id: messageRow.conversation_id,
            role: messageRow.role,
            content: messageRow.content,
            timestamp: new Date(messageRow.timestamp)
        };
        if (messageRow.psychological_state) {
            try {
                message.psychological_state = JSON.parse(messageRow.psychological_state);
            }
            catch (error) {
                console.warn('解析心理状态失败:', error);
            }
        }
        if (messageRow.progress_status) {
            try {
                message.progress_status = JSON.parse(messageRow.progress_status);
            }
            catch (error) {
                console.warn('解析进度状态失败:', error);
            }
        }
        return message;
    }
    async getCurrentPsychologicalState(conversationId, scene, role, templateId) {
        console.log('🔍 [心理状态读取] 开始获取心理状态, conversationId:', conversationId);
        console.log('📊 [心理状态读取] 步骤1: 尝试从conversations表读取');
        const conversation = await database_1.db.get('SELECT psychological_state FROM conversations WHERE id = ?', [conversationId]);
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
            }
            catch (error) {
                console.error('❌ [心理状态读取] 解析conversations表心理状态失败:', error);
            }
        }
        else {
            console.warn('⚠️  [心理状态读取] conversations表没有心理状态，降级到messages表');
        }
        console.log('📊 [心理状态读取] 步骤2: 尝试从messages表读取');
        const lastAIMessage = await database_1.db.get(`SELECT * FROM messages 
       WHERE conversation_id = ? AND role = 'assistant' AND psychological_state IS NOT NULL 
       ORDER BY timestamp DESC LIMIT 1`, [conversationId]);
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
            }
            catch (error) {
                console.error('❌ [心理状态读取] 解析messages表心理状态失败:', error);
            }
        }
        else {
            console.warn('⚠️  [心理状态读取] messages表也没有心理状态');
        }
        console.log('📊 [心理状态读取] 步骤3: 初始化新的心理状态');
        let fullScene = scene;
        if (scene?.id && !scene.scriptInfo) {
            try {
                const sceneRow = await database_1.db.get('SELECT * FROM scenes WHERE id = ?', [scene.id]);
                if (sceneRow?.script_info) {
                    fullScene = {
                        ...scene,
                        scriptInfo: JSON.parse(sceneRow.script_info)
                    };
                    console.log('✅ [心理状态读取] 成功加载场景剧本信息');
                }
            }
            catch (error) {
                console.error('❌ [心理状态读取] 获取场景剧本信息失败:', error);
            }
        }
        if (fullScene?.scriptInfo) {
            console.log('🎯 [心理状态读取] 使用剧本信息初始化心理状态');
            try {
                const initialState = await psychologicalStateInitializer_1.psychologicalStateInitializer.initializeFromScript(fullScene.scriptInfo);
                console.log('✅ [心理状态读取] 剧本初始化成功:', {
                    hasCustomerState: !!initialState.customerState,
                    concernPointsCount: initialState.customerState?.concernPoints?.length || 0,
                    objectionsCount: initialState.customerState?.keyObjections?.length || 0
                });
                return initialState;
            }
            catch (error) {
                console.error('❌ [心理状态读取] 剧本初始化失败，使用默认模板:', error);
            }
        }
        console.log('📝 [心理状态读取] 使用系统提示词模板初始化心理状态');
        const systemPrompt = await promptService_1.promptService.buildSystemPrompt(fullScene, role, templateId);
        return psychologicalStateManager_1.psychologicalStateManager.initializeFromPrompt(systemPrompt);
    }
    async generateAIResponseWithRetry(_task, _role, messages, _currentState, model, memoryWindowSize, maxRetries, systemPrompt, conversationId, userMessageId, promptInfo) {
        const userInput = messages[messages.length - 1]?.content || '';
        const recentMessages = messages.slice(-memoryWindowSize);
        const conversationHistory = recentMessages.map(message => ({
            role: message.role,
            content: message.content
        }));
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            const startTime = Date.now();
            const temperature = model.includes('gpt-5') ? 1 : 0.3;
            const requestParams = {
                model: model,
                messages: [
                    { role: 'system', content: systemPrompt },
                    ...conversationHistory
                ],
                temperature: temperature,
                top_p: 1,
                frequency_penalty: 0,
                presence_penalty: 0,
            };
            try {
                const client = openaiService_1.openaiService.getClient(model);
                const completion = await client.chat.completions.create(requestParams);
                const response = completion.choices[0]?.message?.content;
                if (!response) {
                    throw new Error('No response generated from OpenAI');
                }
                const responseTimeMs = Date.now() - startTime;
                const parsed = aiResponseParser_1.aiResponseParser.parseResponse(response);
                await auditService_1.auditService.logAIInteraction({
                    conversationId,
                    userMessageId,
                    systemPrompt: systemPrompt,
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
                    apiRequestFull: requestParams,
                    apiResponseFull: completion,
                    promptTokens: completion.usage?.prompt_tokens || 0,
                    completionTokens: completion.usage?.completion_tokens || 0,
                    totalTokens: completion.usage?.total_tokens || 0,
                    responseTimeMs: responseTimeMs,
                    callType: 'conversation',
                    promptId: promptInfo?.id || undefined,
                    promptName: promptInfo?.name || undefined
                });
                if (parsed.isValid) {
                    return response;
                }
                console.warn(`尝试 ${attempt}/${maxRetries}: AI回复格式无效，重试...`);
                console.log('AI原始回复:', response);
                console.log('解析结果:', JSON.stringify(parsed, null, 2));
            }
            catch (error) {
                const responseTimeMs = Date.now() - startTime;
                console.error(`=== AI调用失败详情 (尝试 ${attempt}/${maxRetries}) ===`);
                console.error('错误对象:', error);
                console.error('错误消息:', error instanceof Error ? error.message : String(error));
                console.error('错误堆栈:', error instanceof Error ? error.stack : 'N/A');
                console.error('使用的模型:', model);
                console.error('系统提示词长度:', systemPrompt?.length || 0);
                console.error('消息数量:', messages?.length || 0);
                console.error('===============================');
                try {
                    await auditService_1.auditService.logAIInteraction({
                        conversationId,
                        userMessageId,
                        systemPrompt: systemPrompt,
                        userInput,
                        aiRawOutput: `错误: ${error}`,
                        modelUsed: model,
                        isParsingSuccessful: false,
                        parsingError: `API调用失败: ${error}`,
                        retryCount: attempt - 1,
                        apiRequestFull: requestParams,
                        apiResponseFull: null,
                        responseTimeMs: responseTimeMs,
                        callType: 'conversation',
                        promptId: promptInfo?.id || undefined,
                        promptName: promptInfo?.name || undefined
                    });
                }
                catch (auditError) {
                    console.error('审计日志记录失败:', auditError);
                }
                if (attempt === maxRetries) {
                    throw error;
                }
            }
        }
        await auditService_1.auditService.logAIInteraction({
            conversationId,
            userMessageId,
            systemPrompt: systemPrompt,
            userInput,
            aiRawOutput: '所有重试均失败，未获得有效回复',
            modelUsed: model,
            isParsingSuccessful: false,
            parsingError: `超过最大重试次数(${maxRetries})，所有尝试均失败`,
            retryCount: maxRetries,
            callType: 'conversation',
            promptId: promptInfo?.id || undefined,
            promptName: promptInfo?.name || undefined
        });
        throw new Error('AI回复生成失败，超过最大重试次数');
    }
    async sendMessageWithState(conversationId, messageData, psychologicalState, progressStatus) {
        const messageId = (0, uuid_1.v4)();
        const now = new Date().toISOString();
        await database_1.db.run(`INSERT INTO messages (id, conversation_id, role, content, timestamp, psychological_state, progress_status) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`, [
            messageId,
            conversationId,
            messageData.role,
            messageData.content,
            now,
            JSON.stringify(psychologicalState),
            progressStatus ? JSON.stringify(progressStatus) : null
        ]);
        await database_1.db.run(`UPDATE conversations 
       SET updated_at = ?, 
           psychological_state = ?,
           progress_status = ?
       WHERE id = ?`, [
            now,
            JSON.stringify(psychologicalState),
            progressStatus ? JSON.stringify(progressStatus) : null,
            conversationId
        ]);
        const messageRow = await database_1.db.get('SELECT * FROM messages WHERE id = ?', [messageId]);
        return this.buildMessageFromRow(messageRow);
    }
    async saveConversationState(conversationId, messageId, userMessageContent, psychologicalState, progressStatus) {
        const stateId = (0, uuid_1.v4)();
        const now = new Date().toISOString();
        await database_1.db.run(`INSERT INTO conversation_states (id, conversation_id, message_id, user_message_content, psychological_state, progress_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`, [
            stateId,
            conversationId,
            messageId,
            userMessageContent,
            JSON.stringify(psychologicalState),
            progressStatus ? JSON.stringify(progressStatus) : '{}',
            now
        ]);
    }
    async buildSystemPromptWithState(scene, role, currentState, templateId) {
        try {
            console.log('=== 构建系统提示词调试 ===');
            console.log('当前心理状态:', JSON.stringify(currentState, null, 2));
            const stateText = psychologicalStateManager_1.psychologicalStateManager.generateStateText(currentState);
            console.log('生成的认知状态文本长度:', stateText.length);
            console.log('认知状态文本前200字符:', stateText.substring(0, 200));
            const systemPromptWithState = await promptService_1.promptService.buildSystemPrompt(scene, role, templateId, stateText);
            return systemPromptWithState;
        }
        catch (error) {
            console.error('构建包含心理状态的系统提示词失败:', error);
            return `你是一个AI陪练角色。

<你此前的认知状态>
初始状态
</你此前的认知状态>

请按照要求的格式回复，包含state_update和response两个部分。`;
        }
    }
    async initializePsychologicalStateFromScript(conversationId, sceneId) {
        try {
            const scene = await database_1.db.get('SELECT * FROM scenes WHERE id = ?', [sceneId]);
            if (!scene || !scene.script_info) {
                console.warn(`对话 ${conversationId} 的场景 ${sceneId} 缺少剧本信息，跳过心理状态初始化`);
                return;
            }
            let scriptInfo;
            try {
                scriptInfo = JSON.parse(scene.script_info);
            }
            catch (error) {
                console.error(`解析场景 ${sceneId} 的剧本信息失败:`, error);
                return;
            }
            const validation = psychologicalStateInitializer_1.psychologicalStateInitializer.validateScriptInfo(scriptInfo);
            if (!validation.valid) {
                console.error(`场景 ${sceneId} 的剧本信息无效: ${validation.error}`);
                return;
            }
            const initialState = await psychologicalStateInitializer_1.psychologicalStateInitializer.initializeFromScript(scriptInfo);
            const now = new Date().toISOString();
            await database_1.db.run(`UPDATE conversations 
         SET psychological_state = ?,
             updated_at = ?
         WHERE id = ?`, [
                JSON.stringify(initialState),
                now,
                conversationId
            ]);
            console.log(`✅ 对话 ${conversationId} 心理状态初始化成功，剧本摘要: ${psychologicalStateInitializer_1.psychologicalStateInitializer.getScriptSummary(scriptInfo)}`);
        }
        catch (error) {
            console.error(`对话 ${conversationId} 心理状态初始化失败:`, error);
        }
    }
    async regenerateLastMessage(conversationId, model) {
        console.log('🔄 [重说] 开始重新生成, conversationId:', conversationId);
        await database_1.db.run('BEGIN TRANSACTION');
        try {
            const messages = await database_1.db.all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC', [conversationId]);
            console.log('📊 [重说] 当前消息数量:', messages.length);
            if (messages.length === 0) {
                throw new errorHandler_1.ValidationError('对话中没有消息');
            }
            const lastMessage = messages[messages.length - 1];
            if (!lastMessage) {
                throw new errorHandler_1.ValidationError('对话中没有消息');
            }
            console.log('📊 [重说] 最后一条消息:', {
                id: lastMessage.id,
                role: lastMessage.role,
                contentPreview: lastMessage.content.substring(0, 50)
            });
            if (lastMessage.role !== 'assistant') {
                throw new errorHandler_1.ValidationError('最后一条消息不是AI回复，无法重说');
            }
            const userMessages = messages.filter(m => m.role === 'user');
            if (userMessages.length === 0) {
                throw new errorHandler_1.ValidationError('没有找到用户消息');
            }
            const lastUserMessage = userMessages[userMessages.length - 1];
            if (!lastUserMessage) {
                throw new errorHandler_1.ValidationError('没有找到用户消息');
            }
            console.log('📊 [重说] 最后一条用户消息:', {
                id: lastUserMessage.id,
                contentPreview: lastUserMessage.content.substring(0, 50)
            });
            console.log('🗑️  [重说] 删除最后一条AI消息, id:', lastMessage.id);
            await database_1.db.run('DELETE FROM messages WHERE id = ?', [lastMessage.id]);
            const aiMessages = messages.filter(m => m.role === 'assistant');
            let rolledBackState;
            if (aiMessages.length > 1) {
                const secondLastAIMessage = aiMessages[aiMessages.length - 2];
                if (!secondLastAIMessage) {
                    throw new Error('无法获取倒数第二条AI消息');
                }
                console.log('📊 [重说] 找到倒数第二条AI消息, id:', secondLastAIMessage.id);
                if (secondLastAIMessage.psychological_state) {
                    try {
                        rolledBackState = JSON.parse(secondLastAIMessage.psychological_state);
                        console.log('✅ [重说] 成功解析倒数第二条AI消息的心理状态');
                    }
                    catch (error) {
                        console.error('❌ [重说] 解析倒数第二条AI消息心理状态失败:', error);
                        throw new Error('心理状态解析失败');
                    }
                }
                else {
                    console.warn('⚠️  [重说] 倒数第二条AI消息没有心理状态，使用初始状态');
                    rolledBackState = await this.getInitialPsychologicalState(conversationId);
                }
            }
            else {
                console.log('📊 [重说] 这是第一条AI回复，使用初始心理状态');
                rolledBackState = await this.getInitialPsychologicalState(conversationId);
            }
            console.log('💾 [重说] 更新conversations表的心理状态（回滚）');
            await database_1.db.run('UPDATE conversations SET psychological_state = ?, updated_at = ? WHERE id = ?', [JSON.stringify(rolledBackState), new Date().toISOString(), conversationId]);
            await database_1.db.run('COMMIT');
            console.log('✅ [重说] 事务提交成功（删除消息 + 回滚状态）');
            console.log('🤖 [重说] 开始重新生成AI回复');
            const conversationWithDetails = await this.getConversationById(conversationId);
            const scene = conversationWithDetails.scene;
            const role = conversationWithDetails.role;
            const templateId = conversationWithDetails.template?.id;
            const actualModel = model || await systemSettingsService_1.systemSettingsService.getPsychologicalStateModel();
            const memoryWindowSize = await systemSettingsService_1.systemSettingsService.getMemoryWindowSize();
            const systemPromptWithState = await this.buildSystemPromptWithState(scene, role, rolledBackState, templateId);
            const systemPrompt = await promptService_1.promptService.getActivePromptByCategory('system');
            const promptInfo = systemPrompt ? { id: systemPrompt.id, name: systemPrompt.name } : undefined;
            const updatedMessageRows = await database_1.db.all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC', [conversationId]);
            const updatedMessages = updatedMessageRows.map(row => {
                const message = {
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
            const aiReplyContent = await this.generateAIResponseWithRetry(scene, role, updatedMessages, rolledBackState, actualModel, memoryWindowSize, 3, systemPromptWithState, conversationId, lastUserMessage.id, promptInfo);
            const parsedResponse = aiResponseParser_1.aiResponseParser.parseResponse(aiReplyContent);
            if (!parsedResponse.isValid) {
                throw new Error('AI回复格式无效');
            }
            let updatedState = rolledBackState;
            if (parsedResponse.psychologicalStateUpdate) {
                updatedState = psychologicalStateManager_1.psychologicalStateManager.updatePsychologicalState(updatedState, parsedResponse.psychologicalStateUpdate);
            }
            else {
                if (parsedResponse.progressStatus) {
                    updatedState = psychologicalStateManager_1.psychologicalStateManager.updateProgressStatus(updatedState, parsedResponse.progressStatus);
                }
                if (parsedResponse.keyPointsUpdate) {
                    updatedState = psychologicalStateManager_1.psychologicalStateManager.updateKeyPoints(updatedState, parsedResponse.keyPointsUpdate);
                }
            }
            const newAIMessage = await this.sendMessageWithState(conversationId, {
                role: 'assistant',
                content: parsedResponse.response || aiReplyContent
            }, updatedState, parsedResponse.progressStatus);
            await this.saveConversationState(conversationId, lastUserMessage.id, lastUserMessage.content, updatedState, parsedResponse.progressStatus);
            console.log('✅ [重说] 重新生成成功, 新消息id:', newAIMessage.id);
            return newAIMessage;
        }
        catch (error) {
            await database_1.db.run('ROLLBACK');
            console.error('❌ [重说] 失败，事务已回滚:', error);
            throw error;
        }
    }
    async getInitialPsychologicalState(conversationId) {
        console.log('🔍 [初始状态] 获取初始心理状态, conversationId:', conversationId);
        const conversation = await database_1.db.get('SELECT * FROM conversations WHERE id = ?', [conversationId]);
        if (!conversation) {
            throw new errorHandler_1.NotFoundError('对话不存在');
        }
        if (conversation.task_id) {
            const scene = await database_1.db.get('SELECT * FROM scenes WHERE id = ?', [conversation.task_id]);
            if (scene?.script_info) {
                try {
                    const scriptInfo = JSON.parse(scene.script_info);
                    if (scriptInfo.initialPsychologicalState) {
                        console.log('✅ [初始状态] 从scene的scriptInfo获取初始状态');
                        return scriptInfo.initialPsychologicalState;
                    }
                }
                catch (error) {
                    console.error('❌ [初始状态] 解析scriptInfo失败:', error);
                }
            }
        }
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
    async createSnapshot(conversationId, uiState) {
        const conversation = await this.getConversationById(conversationId);
        if (!conversation) {
            throw new errorHandler_1.NotFoundError('对话不存在', { conversationId });
        }
        let messages = await database_1.db.all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC', [conversationId]);
        if (messages.length === 0) {
            throw new errorHandler_1.ValidationError('不能保存空对话为残局');
        }
        console.log('📸 [创建快照] 原始消息数量:', messages.length);
        const lastMsgInList = messages[messages.length - 1];
        if (lastMsgInList && lastMsgInList.role === 'assistant') {
            console.log('📸 [残局保存] 检测到最后一条消息是AI回复，将删除并回退状态');
            console.log('📸 [残局保存] 最后一条AI消息ID:', lastMsgInList.id);
            console.log('📸 [残局保存] AI消息内容预览:', lastMsgInList.content.substring(0, 50));
            messages = messages.slice(0, -1);
            console.log('📸 [残局保存] 删除后剩余消息数量:', messages.length);
            if (messages.length === 0) {
                throw new errorHandler_1.ValidationError('删除AI回复后没有剩余消息，无法创建残局');
            }
        }
        else {
            console.log('📸 [残局保存] 最后一条消息是用户消息，无需删除');
        }
        console.log('📸 [创建快照] 步骤3: 获取回退后的心理状态');
        let currentPsychologicalState = {};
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
                    }
                    catch (error) {
                        console.error('❌ [残局保存] 解析心理状态失败:', error);
                    }
                }
                else {
                    console.warn('⚠️  [残局保存] 倒数第二条AI消息没有心理状态');
                }
            }
        }
        else {
            console.warn('⚠️  [残局保存] 没有AI消息，将使用空的初始心理状态');
            currentPsychologicalState = {};
        }
        if (!conversation.scene) {
            throw new errorHandler_1.ValidationError('对话没有关联场景，无法创建残局');
        }
        const scene = await sceneService_1.sceneService.getSceneById(conversation.scene.id);
        let role = undefined;
        if (conversation.role) {
            const roleRow = await database_1.db.get('SELECT * FROM roles WHERE id = ?', [conversation.role.id]);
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
        const systemPrompt = await promptService_1.promptService.getActivePromptByCategory('system');
        if (!systemPrompt) {
            throw new errorHandler_1.NotFoundError('系统提示词不存在');
        }
        const renderedSystemPrompt = await promptService_1.promptService.renderPrompt('system', { scene, role: role || {} });
        const personaPrompt = await promptService_1.promptService.getActivePromptByCategory('persona');
        if (!personaPrompt) {
            throw new errorHandler_1.NotFoundError('人设提示词不存在');
        }
        const renderedPersonaPrompt = await promptService_1.promptService.renderPrompt('persona', { scene, role: role || {} });
        const settings = await systemSettingsService_1.systemSettingsService.getSettings();
        const conversationModel = settings.default_model || 'chatbot-faq-azure-gpt-4o';
        const psychologicalModel = settings.psychological_state_model || 'chatbot-faq-azure-gpt-4o';
        const lastMessage = messages[messages.length - 1];
        if (!lastMessage) {
            throw new errorHandler_1.ValidationError('消息列表为空');
        }
        const lastMessagePreview = lastMessage.content.substring(0, 50);
        const snapshot = {
            conversation_id: conversationId,
            conversation_name: conversation.name,
            conversation_status: conversation.status,
            scene,
            role,
            messages,
            current_psychological_state: currentPsychologicalState,
            current_progress_status: {},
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
exports.conversationService = new ConversationService();
//# sourceMappingURL=conversationService.js.map