/**
 * MA 对话服务
 * 
 * 核心服务，协调 Facilitator 和 Customer 完成 Multi-Agent 对话流程：
 * 1. 接收用户消息
 * 2. 调用 Facilitator 判定环节和更新状态
 * 3. 调用 Customer 生成回复
 * 4. 保存消息和状态
 */

import { db } from '../models/database';
import { openaiService } from './openaiService';
import { maFacilitatorService } from './maFacilitatorService';
import { maCustomerService } from './maCustomerService';
import { maMultiFacilitatorService } from './maMultiFacilitatorService';
import { sceneService } from './sceneService';
import { psychologicalStateManager } from './psychologicalStateManager';
import { systemSettingsService } from './systemSettingsService';
import {
  MAReplyResult,
  FacilitatorInputVariables,
  CustomerInputVariables,
  AgentAuditInfo,
  FacilitatorMode,
  MultiFacilitatorContext,
  FacilitatorOutput
} from '../types/ma';
import { 
  ConversationRow, 
  MessageRow, 
  PsychologicalState,
  Scene
} from '../types';

class MAConversationService {
  /**
   * 处理 MA 回复
   * 核心流程：Facilitator -> Customer -> 保存
   * @param facilitatorMode 'single' | 'multi'，默认 'single'
   */
  async processMAReply(
    conversationId: string,
    _userMessage: string,  // 不再使用，因为已在调用前保存到数据库，getRecentMessages 会获取到
    model?: string,
    facilitatorMode: 'single' | 'multi' = 'single'
  ): Promise<MAReplyResult> {
    console.log('🚀 [MA] 开始处理 MA 回复, facilitatorMode:', facilitatorMode);
    
    // 1. 获取对话和场景信息
    const conversation = await this.getConversation(conversationId);
    const scene = await sceneService.getSceneById(conversation.task_id!);
    
    // 2. 获取当前心理状态
    const currentMentalState = await this.getCurrentMentalState(conversation);
    
    // 3. 获取模型配置
    const actualModel = model || await systemSettingsService.getPsychologicalStateModel();
    
    // 4. 获取最近消息历史（使用系统设置的记忆窗口大小）
    const memoryWindowSize = await systemSettingsService.getMemoryWindowSize();
    const recentMessages = await this.getRecentMessages(conversationId, memoryWindowSize);
    
    // 5. 格式化对话流程
    const dialogProcedure = this.formatDialogProcedureFromScene(scene);
    
    let facilitatorOutput: FacilitatorOutput;
    let facilitatorRawResponse: string;
    let facilitatorAuditInfo: AgentAuditInfo;
    let updatedMentalState: any;
    let multiFAuditInfos: MAReplyResult['multiFAuditInfos'];
    let multiFTiming: MAReplyResult['multiFTiming'];
    
    if (facilitatorMode === 'multi') {
      // ========== Multi-Facilitator 并行模式 ==========
      console.log('🔀 [MA] 使用 Multi-Facilitator 并行模式');
      
      // 获取全量消息，用于 State Updater 的对话历史文本变量
      const allMessages = await this.getAllMessages(conversationId);
      const fullDialogHistoryText = this.formatDialogHistoryText(allMessages);
      const recentFiveTurnsText = this.getRecentNTurnsText(allMessages, 5);
      
      const multiFContext: MultiFacilitatorContext = {
        conversationId,
        dialogHistory: recentMessages.map(m => ({ role: m.role, content: m.content })),
        fullDialogHistoryText,
        recentFiveTurnsText,
        currentPsychState: currentMentalState,
        scene: {
          role_info: scene.roleInfo,
          role_name: scene.roleName,
          name: scene.name,
          detailed_background: scene.roleInfo || '',
          dialog_procedure: dialogProcedure,
          ending_sign: scene.ending_sign || ''
        },
        model: actualModel,
        accumulatedExtractedInfo: (currentMentalState as any).extractedInfoHistory || [],
        accumulatedDivergenceLog: (currentMentalState as any).divergenceLog || []
      };
      
      const multiFResult = await maMultiFacilitatorService.processParallel(multiFContext);
      
      // 转换为 FacilitatorOutput 格式
      facilitatorOutput = {
        stageInfo: multiFResult.stageInfo,
        mentalStateUpdate: multiFResult.mentalStateUpdate
      };
      
      facilitatorRawResponse = JSON.stringify({
        trust: multiFResult.auditInfos.trust.parsedOutput,
        stage: multiFResult.auditInfos.stage.parsedOutput,
        state: multiFResult.auditInfos.state.parsedOutput,
        infoExtractor: multiFResult.auditInfos.infoExtractor.parsedOutput,
        divergence: multiFResult.auditInfos.divergence.parsedOutput
      });
      
      // 为兼容性创建一个汇总的审计信息
      facilitatorAuditInfo = {
        systemPrompt: '(Multi-F mode - 5 parallel calls)',
        apiRequestFull: '(Multi-F mode)',
        apiResponseFull: '(Multi-F mode)',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        responseTimeMs: multiFResult.timing.totalMs
      };
      
      // 更新心理状态（传入轮次号用于 progressSummary append）
      const turnNumber = this.countTurnNumber(allMessages);
      updatedMentalState = psychologicalStateManager.updatePsychologicalState(
        currentMentalState,
        multiFResult.mentalStateUpdate as any,
        turnNumber
      );

      // 关键修复：把 stageInfo 中的阶段信息更新到心理状态中（两个地方都要更新！）
      updatedMentalState.currentStage = facilitatorOutput.stageInfo.current_stage_type as any;
      if (!updatedMentalState.stage) {
        updatedMentalState.stage = { currentStage: '', why_current_stage: '', principles: '' };
      }
      updatedMentalState.stage.currentStage = facilitatorOutput.stageInfo.current_stage_type as any;
      updatedMentalState.stage.why_current_stage = facilitatorOutput.stageInfo.why_current_stage || '';

      // 累积信息提取结果
      psychologicalStateManager.appendExtractedInfo(
        updatedMentalState, turnNumber, multiFResult.infoExtractor.newItems
      );

      // 累积发散记录（代码拼接原话）
      if (multiFResult.divergenceDetector.hasDivergence) {
        const lastUserMsg = this.getLastMessageByRole(allMessages, 'user');
        const lastAssistantMsg = this.getLastMessageByRole(allMessages, 'assistant');
        psychologicalStateManager.appendDivergenceLog(updatedMentalState, {
          turn: turnNumber,
          userText: lastUserMsg,
          assistantText: lastAssistantMsg,
          direction: multiFResult.divergenceDetector.direction,
          degree: multiFResult.divergenceDetector.degree
        });
      }

      multiFAuditInfos = multiFResult.auditInfos;
      multiFTiming = multiFResult.timing;

      console.log('✅ [MA] Multi-F 完成:', facilitatorOutput.stageInfo.current_stage_type);
      
    } else {
      // ========== Single-Facilitator 模式（原有逻辑） ==========
      console.log('📍 [MA] Facilitator 阶段开始 (Single-F)');
      
      const facilitatorInput: FacilitatorInputVariables = {
        roleName: this.getRoleName(scene),
        detailedBackground: scene.roleInfo || '',
        goal: scene.visitGoal || '',
        timeSet: scene.time || '30分钟',
        dialogProcedure: dialogProcedure,
        endingSign: scene.ending_sign || '',
        previousMentalState: JSON.stringify(currentMentalState, null, 2)
      };
      
      const facilitatorPrompt = await maFacilitatorService.buildFacilitatorPrompt(facilitatorInput);
      
      // 构建 Facilitator 对话历史（recentMessages 已包含当前用户消息）
      const facilitatorMessages = this.buildChatMessages(facilitatorPrompt, recentMessages);
      
      // 调用 Facilitator AI
      const facilitatorResult = await this.callAI(actualModel, facilitatorMessages, 'facilitator', facilitatorPrompt);
      facilitatorRawResponse = facilitatorResult.response;
      facilitatorAuditInfo = facilitatorResult.auditInfo;
      
      // 解析 Facilitator 输出
      facilitatorOutput = maFacilitatorService.parseFacilitatorResponse(facilitatorRawResponse);
      console.log('✅ [MA] Facilitator 输出:', JSON.stringify(facilitatorOutput.stageInfo));

      // 更新心理状态（传入轮次号用于 progressSummary append）
      const singleFTurnNumber = recentMessages.filter(m => m.role === 'user').length;
      updatedMentalState = psychologicalStateManager.updatePsychologicalState(
        currentMentalState,
        facilitatorOutput.mentalStateUpdate as any,
        singleFTurnNumber
      );
      
      // 关键修复：把 stageInfo 中的阶段信息更新到心理状态中（两个地方都要更新！）
      updatedMentalState.currentStage = facilitatorOutput.stageInfo.current_stage_type as any;
      if (!updatedMentalState.stage) {
        updatedMentalState.stage = { currentStage: '', why_current_stage: '', principles: '' };
      }
      updatedMentalState.stage.currentStage = facilitatorOutput.stageInfo.current_stage_type as any;
      updatedMentalState.stage.why_current_stage = facilitatorOutput.stageInfo.why_current_stage || '';
    }

    // ========== Customer 阶段 ==========
    console.log('📍 [MA] Customer 阶段开始，环节类型:', facilitatorOutput.stageInfo.current_stage_type);
    
    // 获取 Other 环节专用变量
    const currentStageId = facilitatorOutput.stageInfo.current_stage_id;
    const stageSummary = this.getStageSummaryById(scene, currentStageId);
    const keyMessages = this.formatKeyMessagesForCustomer(scene);
    
    const customerInput: CustomerInputVariables = {
      roleName: this.getRoleName(scene),
      detailedBackground: scene.roleInfo || '',
      timeSet: scene.time || '30分钟',
      stageType: facilitatorOutput.stageInfo.current_stage_type,
      behaviorPrinciples: '',
      currentMentalState: this.serializeMentalStateForPrompt(updatedMentalState),
      current_stage_id: currentStageId,
      stageSummary,
      keyMessages,
      extractedInfo: this.formatExtractedInfoForCustomer(updatedMentalState),
      divergenceLog: this.formatDivergenceLogForCustomer(updatedMentalState)
    };
    
    const customerPrompt = await maCustomerService.buildCustomerPrompt(customerInput);
    
    // 构建 Customer 对话历史（recentMessages 已包含当前用户消息）
    const customerMessages = this.buildChatMessages(customerPrompt, recentMessages);
    
    // 调用 Customer AI
    const customerResult = await this.callAI(actualModel, customerMessages, 'customer', customerPrompt);
    const customerRawResponse = customerResult.response;
    
    // 解析 Customer 输出
    const customerOutput = maCustomerService.parseCustomerResponse(customerRawResponse);
    console.log('✅ [MA] Customer 输出:', customerOutput.strategy);
    
    // ========== 组装结果 ==========
    const result: MAReplyResult = {
      facilitatorOutput,
      facilitatorRawResponse,
      facilitatorAuditInfo,
      customerOutput,
      customerRawResponse,
      customerAuditInfo: customerResult.auditInfo,
      finalContent: customerOutput.content,
      updatedMentalState,
      modelUsed: actualModel,
      multiFAuditInfos,
      multiFTiming
    };
    
    console.log('🎉 [MA] MA 回复处理完成');
    return result;
  }

  /**
   * 格式化对话流程（供测试使用）
   */
  formatDialogProcedure(
    stageDetails: any[],
    keyMessages: any[],
    objectionQA: any[]
  ): string {
    if (!stageDetails || stageDetails.length === 0) {
      return '';
    }
    
    let result = '';
    
    stageDetails.forEach((stage, index) => {
      const stageName = stage.stage_name || stage.环节名称;
      const stageCode = stage.stage_code || stage.环节编码;
      const stageSummary = stage.stage_summary || stage.环节概括;
      
      result += `${index + 1}. ${stageName}\n`;
      result += `   - 环节编码：${stageCode}\n`;
      result += `   - 环节概括：${stageSummary}\n`;
      
      // 如果是信息传递环节，添加关键信息
      if (stageCode && stageCode.startsWith('value_demonstration') && keyMessages.length > 0) {
        result += `   - 需传递的关键信息：\n`;
        keyMessages.forEach(msg => {
          const content = msg.content || msg;
          result += `     - ${content}\n`;
        });
      }
      
      // 如果是异议处理环节，添加异议信息
      if (stageCode && stageCode.startsWith('objection_handling') && objectionQA.length > 0) {
        result += `   - 需处理的异议：\n`;
        objectionQA.forEach(qa => {
          const question = qa.question || qa;
          result += `     - ${question}\n`;
        });
      }
      
      result += '\n';
    });
    
    return result.trim();
  }

  /**
   * 从场景格式化对话流程
   */
  private formatDialogProcedureFromScene(scene: Scene): string {
    let stageDetails: any[] = [];
    
    // 尝试解析 stage_details
    if (scene.stage_details) {
      try {
        stageDetails = typeof scene.stage_details === 'string' 
          ? JSON.parse(scene.stage_details as unknown as string) 
          : scene.stage_details;
      } catch {
        console.warn('解析 stage_details 失败');
      }
    }
    
    // 获取关键信息和异议
    let keyMessages: any[] = [];
    let objectionQA: any[] = [];
    
    if (scene.keyMessages) {
      keyMessages = scene.keyMessages as any[];
    }
    
    if (scene.objectionQA) {
      objectionQA = scene.objectionQA as any[];
    }
    
    return this.formatDialogProcedure(stageDetails, keyMessages, objectionQA);
  }

  /**
   * 根据环节ID获取环节概况（用于 Other 环节）
   * @param scene 场景信息
   * @param stageId 环节ID，如 "value_demonstration_1"
   * @returns 环节概况文本
   */
  private getStageSummaryById(scene: Scene, stageId: string): string {
    if (!stageId) return '';
    
    let stageDetails: any[] = [];
    
    // 解析 stage_details
    if (scene.stage_details) {
      try {
        stageDetails = typeof scene.stage_details === 'string'
          ? JSON.parse(scene.stage_details as unknown as string)
          : scene.stage_details;
      } catch {
        console.warn('[getStageSummaryById] 解析 stage_details 失败');
        return '';
      }
    }
    
    // 根据 stageId（环节编码）查找对应的环节
    const matchedStage = stageDetails.find(stage => {
      const stageCode = stage.stage_code || stage.环节编码;
      return stageCode === stageId;
    });
    
    if (matchedStage) {
      const summary = matchedStage.stage_summary || matchedStage.环节概括 || '';
      console.log(`[getStageSummaryById] 找到环节 ${stageId} 的概况: ${summary.substring(0, 50)}...`);
      return summary;
    }
    
    console.log(`[getStageSummaryById] 未找到环节 ${stageId} 的概况`);
    return '';
  }

  /**
   * 格式化关键信息（用于 Other 环节）
   * @param scene 场景信息
   * @returns 格式化后的关键信息文本
   */
  private formatKeyMessagesForCustomer(scene: Scene): string {
    let keyMessages: any[] = [];
    
    if (scene.keyMessages) {
      keyMessages = scene.keyMessages as any[];
    }
    
    if (keyMessages.length === 0) {
      return '暂无待传递的关键信息';
    }
    
    // 格式化为列表形式
    return keyMessages.map((msg, index) => {
      // 兼容新旧格式
      const content = typeof msg === 'string' ? msg : (msg.content || msg);
      return `${index + 1}. ${content}`;
    }).join('\n');
  }

  /**
   * 获取对话信息
   */
  private async getConversation(conversationId: string): Promise<ConversationRow> {
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?',
      [conversationId]
    );
    
    if (!conversation) {
      throw new Error(`对话 ${conversationId} 不存在`);
    }
    
    return conversation;
  }

  /**
   * 获取当前心理状态
   * 根据当前激活的 variant 返回正确的默认状态
   */
  private async getCurrentMentalState(conversation: ConversationRow): Promise<PsychologicalState> {
    if (conversation.psychological_state) {
      try {
        return JSON.parse(conversation.psychological_state);
      } catch {
        console.warn('解析心理状态失败，使用默认状态');
      }
    }
    
    // 根据 variant 返回不同的默认状态
    try {
      const variant = await systemSettingsService.getActiveMAVariant();
      
      if (variant === 'h') {
        // h 版（harassment 骚扰应对）- 完整的初始状态
        // 注意：实际使用时会从场景数据中提取 C01、C02、OBJ01 等
        return {
          currentStage: 'emotional_containment',
          customerState: {
            anger: { 
              score: 4, 
              progressSummary: '带着不满和情绪致电投诉' 
            },
            demands: [
              {
                id: 'C01',
                demand: '彻底解决问题',
                status: 'unmet',
                progressSummary: '尚未被满足'
              }
            ],
            escalations: [
              {
                id: 'E01',
                tactic: '威胁投诉/举报',
                status: 'unvoiced',  // 初始状态：未使用
                progressSummary: '尚未使用'
              }
            ]
          }
        } as any;
      }
    } catch {
      // 获取 variant 失败，使用 classic 默认值
    }
    
    // classic 版（销售场景）
    return {
      currentStage: 'opening',
      customerState: {
        trust: { score: 0, progressSummary: '初始接触，尚未建立信任' },
        concernPoints: [],
        keyObjections: [],
        commitment: { willingnessStatus: '', briefing: '尚未表达明确意愿' }
      }
    };
  }

  /**
   * 获取最近消息
   */
  private async getRecentMessages(conversationId: string, limit: number): Promise<MessageRow[]> {
    const messages = await db.all<MessageRow>(
      'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp DESC LIMIT ?',
      [conversationId, limit]
    );
    
    return messages.reverse();  // 按时间正序
  }

  /**
   * 获取全量消息（按时间正序）
   */
  private async getAllMessages(conversationId: string): Promise<MessageRow[]> {
    return db.all<MessageRow>(
      'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
      [conversationId]
    );
  }

  /**
   * 计算当前对话轮次（1轮 = 用户发1条消息）
   */
  private countTurnNumber(messages: MessageRow[]): number {
    return messages.filter(m => m.role === 'user').length;
  }

  /**
   * 将消息数组格式化为「客户:/销售:」文本
   * MA 中 user=销售（学员），assistant=客户（AI 扮演）
   */
  private formatDialogHistoryText(messages: MessageRow[]): string {
    return messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => {
        const label = m.role === 'user' ? '销售' : '客户';
        return `${label}: ${m.content}`;
      })
      .join('\n');
  }

  /**
   * 从全量消息中取最近 N 轮（1轮 = 1条user + 1条assistant）并格式化为文本
   * 不满 N 轮则返回全部
   */
  private getRecentNTurnsText(allMessages: MessageRow[], turns: number): string {
    const dialogMessages = allMessages.filter(m => m.role === 'user' || m.role === 'assistant');
    const messageCount = turns * 2; // 每轮 = user + assistant
    const sliced = dialogMessages.length > messageCount
      ? dialogMessages.slice(-messageCount)
      : dialogMessages;
    return this.formatDialogHistoryText(sliced);
  }

  /**
   * 取指定角色的最后一条消息文本
   */
  private getLastMessageByRole(messages: MessageRow[], role: 'user' | 'assistant'): string {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]!.role === role) return messages[i]!.content;
    }
    return '';
  }

  /**
   * 序列化心理状态为 JSON，剥离 extractedInfoHistory 和 divergenceLog
   * 这两类数据通过独立变量 {{extractedInfo}} / {{divergenceLog}} 注入，不应出现在 {{currentMentalState}} 中
   */
  private serializeMentalStateForPrompt(state: any): string {
    if (!state) return '{}';
    const { extractedInfoHistory, divergenceLog, ...clean } = state;
    return JSON.stringify(clean, null, 2);
  }

  /**
   * 将累积的提取信息格式化为 Customer 可读的文本
   */
  private formatExtractedInfoForCustomer(state: any): string {
    const history = state.extractedInfoHistory as Array<{ turn: number; items: any[] }> | undefined;
    if (!history || history.length === 0) return '';

    const lines: string[] = [];
    for (const entry of history) {
      for (const item of entry.items) {
        lines.push(`[Turn ${entry.turn}] [${item.category}] ${item.content}`);
      }
    }
    return lines.join('\n');
  }

  /**
   * 将累积的发散记录格式化为 Customer 可读的文本
   */
  private formatDivergenceLogForCustomer(state: any): string {
    const log = state.divergenceLog as Array<{ turn: number; userText: string; assistantText: string; direction: string; degree: string }> | undefined;
    if (!log || log.length === 0) return '';

    return log
      .map(entry => entry.direction)
      .filter(Boolean)
      .join('\n');
  }

  /**
   * 构建聊天消息数组
   * 注意：recentMessages 已经包含当前用户消息（因为在调用前已保存到数据库）
   */
  private buildChatMessages(
    systemPrompt: string,
    recentMessages: MessageRow[]
  ): Array<{ role: 'system' | 'user' | 'assistant', content: string }> {
    const messages: Array<{ role: 'system' | 'user' | 'assistant', content: string }> = [
      { role: 'system', content: systemPrompt }
    ];
    
    for (const msg of recentMessages) {
      messages.push({
        role: msg.role as 'user' | 'assistant',
        content: msg.content
      });
    }
    
    return messages;
  }

  /**
   * 调用 AI
   */
  private async callAI(
    model: string,
    messages: Array<{ role: 'system' | 'user' | 'assistant', content: string }>,
    agentType: 'facilitator' | 'customer',
    systemPrompt: string
  ): Promise<{ response: string; auditInfo: AgentAuditInfo }> {
    console.log(`🤖 [MA] 调用 ${agentType} AI, 模型: ${model}`);
    
    const client = openaiService.getClient(model);
    
    // GPT-5/GPT-5.1 只支持 temperature=1
    const temperature = model.includes('gpt-5') ? 1 : 0.3;
    
    const requestParams = {
      model: model,
      messages: messages,
      temperature: temperature,
      top_p: 1,
      frequency_penalty: 0,
      presence_penalty: 0,
    };
    
    const startTime = Date.now();
    const completion = await client.chat.completions.create(requestParams);
    const responseTimeMs = Date.now() - startTime;
    
    const response = completion.choices[0]?.message?.content;
    if (!response) {
      throw new Error(`${agentType} AI 没有返回内容`);
    }
    
    console.log(`✅ [MA] ${agentType} AI 返回, tokens: ${completion.usage?.total_tokens}`);
    
    return {
      response,
      auditInfo: {
        systemPrompt,
        apiRequestFull: requestParams,
        apiResponseFull: completion,
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs
      }
    };
  }

  /**
   * 获取角色名称
   * 优先使用场景中设置的 roleName，否则从 roleInfo 中提取，最后返回默认值
   */
  private getRoleName(scene: Scene): string {
    // 优先使用场景中直接设置的 roleName
    if (scene.roleName) {
      return scene.roleName;
    }
    
    // 回退：尝试从 roleInfo 中提取称呼
    return this.extractRoleName(scene.roleInfo || '');
  }

  /**
   * 从角色信息中提取角色名称（回退方法）
   */
  private extractRoleName(roleInfo: string): string {
    // 尝试从角色信息中提取称呼
    const match = roleInfo.match(/称呼[：:]\s*(.+?)(?:\n|$)/);
    if (match && match[1]) {
      return match[1].trim();
    }
    
    // 默认返回"客户"
    return '客户';
  }

  /**
   * 重新生成最后一条 AI 回复
   * 1. 删除最后一条 AI 消息
   * 2. 回滚心理状态到倒数第二条 AI 消息
   * 3. 重新生成 AI 回复
   */
  async regenerateLastReply(conversationId: string, model?: string, facilitatorMode: 'single' | 'multi' = 'single'): Promise<MAReplyResult> {
    console.log('🔄 [MA重说] 开始重新生成, conversationId:', conversationId, 'facilitatorMode:', facilitatorMode);
    
    // 开始事务
    await db.run('BEGIN TRANSACTION');
    
    try {
      // 步骤1: 获取对话的所有消息
      const messages = await db.all<MessageRow>(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
        [conversationId]
      );
      
      console.log('📊 [MA重说] 当前消息数量:', messages.length);
      
      if (messages.length === 0) {
        throw new Error('对话中没有消息');
      }
      
      // 步骤2: 验证最后一条消息是 AI 消息
      const lastMessage = messages[messages.length - 1];
      if (!lastMessage) {
        throw new Error('对话中没有消息');
      }
      
      console.log('📊 [MA重说] 最后一条消息:', {
        id: lastMessage.id,
        role: lastMessage.role,
        contentPreview: lastMessage.content.substring(0, 50)
      });
      
      if (lastMessage.role !== 'assistant') {
        throw new Error('最后一条消息不是AI回复，无法重说');
      }
      
      // 步骤3: 获取最后一条用户消息
      const userMessages = messages.filter(m => m.role === 'user');
      if (userMessages.length === 0) {
        throw new Error('没有找到用户消息');
      }
      const lastUserMessage = userMessages[userMessages.length - 1];
      if (!lastUserMessage) {
        throw new Error('没有找到用户消息');
      }
      
      console.log('📊 [MA重说] 最后一条用户消息:', {
        id: lastUserMessage.id,
        contentPreview: lastUserMessage.content.substring(0, 50)
      });
      
      // 步骤4: 删除最后一条 AI 消息
      console.log('🗑️  [MA重说] 删除最后一条AI消息, id:', lastMessage.id);
      await db.run('DELETE FROM messages WHERE id = ?', [lastMessage.id]);
      
      // 步骤5: 查询倒数第二条 AI 消息的心理状态（用于回滚）
      const aiMessages = messages.filter(m => m.role === 'assistant');
      let rolledBackState: PsychologicalState;
      
      if (aiMessages.length > 1) {
        // 有倒数第二条 AI 消息，使用其心理状态
        const secondLastAIMessage = aiMessages[aiMessages.length - 2];
        if (!secondLastAIMessage) {
          throw new Error('无法获取倒数第二条AI消息');
        }
        
        console.log('📊 [MA重说] 找到倒数第二条AI消息, id:', secondLastAIMessage.id);
        
        if (secondLastAIMessage.psychological_state) {
          try {
            rolledBackState = JSON.parse(secondLastAIMessage.psychological_state);
            console.log('✅ [MA重说] 成功解析倒数第二条AI消息的心理状态');
          } catch (error) {
            console.error('❌ [MA重说] 解析倒数第二条AI消息心理状态失败:', error);
            throw new Error('心理状态解析失败');
          }
        } else {
          console.warn('⚠️  [MA重说] 倒数第二条AI消息没有心理状态，使用初始状态');
          rolledBackState = await this.getInitialPsychologicalState(conversationId);
        }
      } else {
        // 这是第一条 AI 回复，使用初始心理状态
        console.log('📊 [MA重说] 这是第一条AI回复，使用初始心理状态');
        rolledBackState = await this.getInitialPsychologicalState(conversationId);
      }
      
      // 步骤6: 更新 conversations 表的心理状态（回滚）
      console.log('💾 [MA重说] 更新conversations表的心理状态（回滚）');
      await db.run(
        'UPDATE conversations SET psychological_state = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(rolledBackState), new Date().toISOString(), conversationId]
      );
      
      // 提交事务（删除和回滚状态）
      await db.run('COMMIT');
      console.log('✅ [MA重说] 事务提交成功（删除消息 + 回滚状态）');
      
      // 步骤7: 重新生成 AI 回复
      console.log('🤖 [MA重说] 开始重新生成AI回复, facilitatorMode:', facilitatorMode);
      const maReply = await this.processMAReply(conversationId, lastUserMessage.content, model, facilitatorMode);
      
      console.log('✅ [MA重说] 重新生成成功');
      return maReply;
      
    } catch (error) {
      // 回滚事务
      await db.run('ROLLBACK');
      console.error('❌ [MA重说] 失败，事务已回滚:', error);
      throw error;
    }
  }

  /**
   * 获取初始心理状态
   * 根据 variant 返回不同结构的心理状态
   */
  private async getInitialPsychologicalState(conversationId: string): Promise<PsychologicalState> {
    console.log('🔍 [初始状态] 获取初始心理状态, conversationId:', conversationId);
    
    // 获取当前 variant
    const variant = await systemSettingsService.getActiveMAVariant();
    console.log('🔍 [初始状态] 当前 variant:', variant);
    
    // 获取对话关联的场景
    const conversation = await this.getConversation(conversationId);
    
    if (conversation.task_id) {
      try {
        const scene = await sceneService.getSceneById(conversation.task_id);
        
        if (scene.scriptInfo) {
          const scriptInfo = typeof scene.scriptInfo === 'string'
            ? JSON.parse(scene.scriptInfo)
            : scene.scriptInfo;
          
          // ========== H 版：使用 demands/escalations ==========
          if (variant === 'h') {
            // 从 concernPoints 提取 demands（核心诉求）
            const demands = (scriptInfo.concernPoints || []).map((cp: any, index: number) => ({
              id: cp.id || `C${String(index + 1).padStart(2, '0')}`,
              demand: cp.concern || cp.demand || '',
              status: 'unmet',
              progressSummary: '尚未被满足'
            }));
            
            // 从 keyObjections 提取 escalations（升级话术）
            const escalations = (scriptInfo.keyObjections || []).map((ko: any, index: number) => ({
              id: ko.id || `E${String(index + 1).padStart(2, '0')}`,
              tactic: ko.objection || ko.question || '',
              status: 'unvoiced',
              progressSummary: '尚未使用'
            }));
            
            console.log('✅ [初始状态] H 版从场景获取初始状态, demands:', demands.length, ', escalations:', escalations.length);
            return {
              currentStage: 'emotional_containment',
              customerState: {
                anger: { score: scriptInfo.initialAnger || 4, progressSummary: '带着不满和情绪致电投诉' },
                demands,
                escalations
              }
            } as any;
          }
          
          // ========== Classic 版：使用 concernPoints/keyObjections ==========
          const concernPoints = (scriptInfo.concernPoints || []).map((cp: any) => ({
            id: cp.id,
            concern: cp.concern,
            interestPoint: cp.interestPoint
              ? (Array.isArray(cp.interestPoint) ? cp.interestPoint : [cp.interestPoint])
              : [],
            status: 'dormant',
            progressSummary: ''
          }));
          
          const keyObjections = (scriptInfo.keyObjections || []).map((ko: any) => ({
            id: ko.id,
            objection: ko.objection,
            solutionPath: ko.solutionPath
              ? (Array.isArray(ko.solutionPath) ? ko.solutionPath : [ko.solutionPath])
              : [],
            linkedTo: ko.linkedTo || [],
            status: 'unvoiced',
            progressSummary: ''
          }));
          
          console.log('✅ [初始状态] Classic 版从场景获取初始状态');
          return {
            customerState: {
              trust: { score: 0, progressSummary: '' },
              concernPoints,
              keyObjections,
              commitment: { willingnessStatus: '', briefing: '' }
            }
          };
        }
      } catch (error) {
        console.error('❌ [初始状态] 从场景获取状态失败:', error);
      }
    }
    
    // 返回默认空状态（根据 variant）
    console.log('⚠️  [初始状态] 使用默认空状态, variant:', variant);
    
    if (variant === 'h') {
      return {
        currentStage: 'emotional_containment',
        customerState: {
          anger: { score: 4, progressSummary: '带着不满和情绪致电投诉' },
          demands: [],
          escalations: []
        }
      } as any;
    }
    
    return {
      customerState: {
        trust: { score: 0, progressSummary: '' },
        concernPoints: [],
        keyObjections: [],
        commitment: { willingnessStatus: '', briefing: '' }
      }
    };
  }

  // ============================================================================
  // 流式处理方法（用于 SSE）
  // ============================================================================

  /**
   * 流式处理 MA 回复 - 第一阶段：Facilitator
   * 返回 Facilitator 结果和后续 Customer 调用所需的上下文
   * 
   * @param conversationId 对话ID
   * @param model 模型名称
   * @param facilitatorMode 'single' | 'multi' - single 为单一 Facilitator，multi 为并行三子任务
   */
  async processFacilitatorStage(
    conversationId: string,
    model?: string,
    facilitatorMode: FacilitatorMode = 'single'
  ): Promise<{
    facilitatorOutput: any;
    facilitatorRawResponse: string;
    facilitatorAuditInfo: AgentAuditInfo;
    updatedMentalState: PsychologicalState;
    customerContext: {
      model: string;
      customerPrompt: string;
      customerMessages: Array<{ role: 'system' | 'user' | 'assistant', content: string }>;
    };
    multiFTiming?: MAReplyResult['multiFTiming'];
    multiFAuditInfos?: MAReplyResult['multiFAuditInfos'];
  }> {
    console.log(`🚀 [MA-Stream] Facilitator 阶段开始 (mode: ${facilitatorMode})`);
    
    // 1. 获取对话和场景信息
    const conversation = await this.getConversation(conversationId);
    const scene = await sceneService.getSceneById(conversation.task_id!);
    
    // 2. 获取当前心理状态
    const currentMentalState = await this.getCurrentMentalState(conversation);
    
    // 3. 获取模型配置
    const actualModel = model || await systemSettingsService.getPsychologicalStateModel();
    
    // 4. 获取最近消息（使用系统设置的记忆窗口大小）
    const memoryWindowSize = await systemSettingsService.getMemoryWindowSize();
    const recentMessages = await this.getRecentMessages(conversationId, memoryWindowSize);
    
    // 4.1 计算对话轮次（用于 progressSummary append）
    const allMessagesForTurn = await this.getAllMessages(conversationId);
    const streamTurnNumber = this.countTurnNumber(allMessagesForTurn);
    
    // 5. 格式化对话流程
    const dialogProcedure = this.formatDialogProcedureFromScene(scene);
    
    let facilitatorOutput: any;
    let facilitatorRawResponse: string;
    let facilitatorAuditInfo: AgentAuditInfo;
    let multiFTiming: MAReplyResult['multiFTiming'];
    let multiFAuditInfos: MAReplyResult['multiFAuditInfos'];
    
    if (facilitatorMode === 'multi') {
      // ============ Multi-Facilitator 并行模式 ============
      console.log('🔀 [MA-Stream] 使用 Multi-Facilitator 并行模式');
      
      // 获取全量消息，用于 State Updater 的对话历史文本变量
      const allMessages = await this.getAllMessages(conversationId);
      const fullDialogHistoryText = this.formatDialogHistoryText(allMessages);
      const recentFiveTurnsText = this.getRecentNTurnsText(allMessages, 5);
      
      // 构建 Multi-F 上下文
      const multiFContext: MultiFacilitatorContext = {
        conversationId,
        dialogHistory: recentMessages.map(m => ({
          role: m.role,
          content: m.content
        })),
        fullDialogHistoryText,
        recentFiveTurnsText,
        currentPsychState: currentMentalState,
        scene: {
          id: scene.id,
          name: scene.name,
          role_info: scene.roleInfo,
          role_name: scene.roleName,
          detailed_background: scene.roleInfo,
          dialog_procedure: dialogProcedure,
          ending_sign: scene.ending_sign
        },
        model: actualModel,
        accumulatedExtractedInfo: (currentMentalState as any).extractedInfoHistory || [],
        accumulatedDivergenceLog: (currentMentalState as any).divergenceLog || []
      };
      
      // 并行调用五个子任务
      const startTime = Date.now();
      const multiFResult = await maMultiFacilitatorService.processParallel(multiFContext);
      
      // 转换为统一格式
      facilitatorOutput = {
        stageInfo: multiFResult.stageInfo,
        mentalStateUpdate: multiFResult.mentalStateUpdate
      };
      
      // 暂存 infoExtractor 和 divergenceDetector 用于后续处理
      (facilitatorOutput as any)._infoExtractor = multiFResult.infoExtractor;
      (facilitatorOutput as any)._divergenceDetector = multiFResult.divergenceDetector;
      
      facilitatorRawResponse = JSON.stringify({
        mode: 'multi',
        timing: multiFResult.timing,
        result: facilitatorOutput
      });
      
      facilitatorAuditInfo = {
        systemPrompt: '(Multi-F mode - 5 parallel calls)',
        apiRequestFull: '(Multi-F mode)',
        apiResponseFull: '(Multi-F mode)',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        responseTimeMs: Date.now() - startTime
      };
      
      multiFTiming = multiFResult.timing;
      multiFAuditInfos = multiFResult.auditInfos;
      
      console.log(`✅ [MA-Stream] Multi-F 完成: ${facilitatorOutput.stageInfo.current_stage_type} (总耗时: ${multiFTiming.totalMs}ms)`);
      
    } else {
      // ============ Single-Facilitator 模式（原有逻辑） ============
      const facilitatorInput: FacilitatorInputVariables = {
        roleName: this.getRoleName(scene),
        detailedBackground: scene.roleInfo || '',
        goal: scene.visitGoal || '',
        timeSet: scene.time || '30分钟',
        dialogProcedure: dialogProcedure,
        endingSign: scene.ending_sign || '',
        previousMentalState: JSON.stringify(currentMentalState, null, 2)
      };
      
      const facilitatorPrompt = await maFacilitatorService.buildFacilitatorPrompt(facilitatorInput);
      const facilitatorMessages = this.buildChatMessages(facilitatorPrompt, recentMessages);
      
      const facilitatorResult = await this.callAI(actualModel, facilitatorMessages, 'facilitator', facilitatorPrompt);
      facilitatorRawResponse = facilitatorResult.response;
      
      facilitatorOutput = maFacilitatorService.parseFacilitatorResponse(facilitatorRawResponse);
      facilitatorAuditInfo = facilitatorResult.auditInfo;
      
      console.log('✅ [MA-Stream] Facilitator 完成:', facilitatorOutput.stageInfo.current_stage_type);
    }
    
    // 更新心理状态（传入轮次号用于 progressSummary append）
    const updatedMentalState = psychologicalStateManager.updatePsychologicalState(
      currentMentalState,
      facilitatorOutput.mentalStateUpdate as any,
      streamTurnNumber
    );
    
    // 关键修复：把 stageInfo 中的阶段信息更新到心理状态中（两个地方都要更新！）
    updatedMentalState.currentStage = facilitatorOutput.stageInfo.current_stage_type as any;
    if (!updatedMentalState.stage) {
      (updatedMentalState as any).stage = { currentStage: '', why_current_stage: '', principles: '' };
    }
    (updatedMentalState as any).stage.currentStage = facilitatorOutput.stageInfo.current_stage_type as any;
    (updatedMentalState as any).stage.why_current_stage = facilitatorOutput.stageInfo.why_current_stage || '';

    // Multi-F 模式：累积信息提取和发散记录
    if ((facilitatorOutput as any)._infoExtractor) {
      psychologicalStateManager.appendExtractedInfo(
        updatedMentalState, streamTurnNumber, (facilitatorOutput as any)._infoExtractor.newItems
      );
    }
    if ((facilitatorOutput as any)._divergenceDetector?.hasDivergence) {
      const streamAllMessages = await this.getAllMessages(conversationId);
      const lastUserMsg = this.getLastMessageByRole(streamAllMessages, 'user');
      const lastAssistantMsg = this.getLastMessageByRole(streamAllMessages, 'assistant');
      psychologicalStateManager.appendDivergenceLog(updatedMentalState, {
        turn: streamTurnNumber,
        userText: lastUserMsg,
        assistantText: lastAssistantMsg,
        direction: (facilitatorOutput as any)._divergenceDetector.direction,
        degree: (facilitatorOutput as any)._divergenceDetector.degree
      });
    }
    
    // 准备 Customer 上下文
    const currentStageIdForCustomer = facilitatorOutput.stageInfo.current_stage_id;
    const stageSummaryForCustomer = this.getStageSummaryById(scene, currentStageIdForCustomer);
    const keyMessagesForCustomer = this.formatKeyMessagesForCustomer(scene);
    
    const customerInput: CustomerInputVariables = {
      roleName: this.getRoleName(scene),
      detailedBackground: scene.roleInfo || '',
      timeSet: scene.time || '30分钟',
      stageType: facilitatorOutput.stageInfo.current_stage_type,
      behaviorPrinciples: '',
      currentMentalState: this.serializeMentalStateForPrompt(updatedMentalState),
      current_stage_id: currentStageIdForCustomer,
      stageSummary: stageSummaryForCustomer,
      keyMessages: keyMessagesForCustomer,
      extractedInfo: this.formatExtractedInfoForCustomer(updatedMentalState),
      divergenceLog: this.formatDivergenceLogForCustomer(updatedMentalState)
    };
    
    const customerPrompt = await maCustomerService.buildCustomerPrompt(customerInput);
    const customerMessages = this.buildChatMessages(customerPrompt, recentMessages);
    
    return {
      facilitatorOutput,
      facilitatorRawResponse,
      facilitatorAuditInfo,
      updatedMentalState,
      customerContext: {
        model: actualModel,
        customerPrompt,
        customerMessages
      },
      multiFTiming,
      multiFAuditInfos
    };
  }

  /**
   * 流式调用 Customer AI
   * 返回一个 AsyncGenerator，每次 yield 一个内容块
   */
  async *streamCustomerAI(
    model: string,
    messages: Array<{ role: 'system' | 'user' | 'assistant', content: string }>,
    systemPrompt: string
  ): AsyncGenerator<{ type: 'chunk' | 'done'; content?: string; auditInfo?: AgentAuditInfo; fullContent?: string }> {
    console.log('🤖 [MA-Stream] Customer AI 流式调用开始');
    
    const client = openaiService.getClient(model);
    const temperature = model.includes('gpt-5') ? 1 : 0.3;
    
    const requestParams = {
      model: model,
      messages: messages,
      temperature: temperature,
      top_p: 1,
      frequency_penalty: 0,
      presence_penalty: 0,
      stream: true as const,
      stream_options: { include_usage: true }
    };
    
    const startTime = Date.now();
    let fullContent = '';
    let usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
    
    const stream = await client.chat.completions.create(requestParams);
    
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || '';
      if (content) {
        fullContent += content;
        yield { type: 'chunk', content };
      }
      
      // 获取 usage 信息（通常在最后一个 chunk）
      if (chunk.usage) {
        usage = {
          prompt_tokens: chunk.usage.prompt_tokens || 0,
          completion_tokens: chunk.usage.completion_tokens || 0,
          total_tokens: chunk.usage.total_tokens || 0
        };
      }
    }
    
    const responseTimeMs = Date.now() - startTime;
    console.log('✅ [MA-Stream] Customer AI 流式完成, tokens:', usage.total_tokens);
    
    yield {
      type: 'done',
      fullContent,
      auditInfo: {
        systemPrompt,
        apiRequestFull: { ...requestParams, stream: true },
        apiResponseFull: { content: fullContent, usage },
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
        responseTimeMs
      }
    };
  }
}

export const maConversationService = new MAConversationService();

