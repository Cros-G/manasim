/**
 * ManaSim 对话服务
 * 
 * 核心服务，协调 Facilitator 和 Manager 完成对话流程：
 * 1. 接收用户消息
 * 2. 调用 Facilitator（并行三子任务）
 * 3. 调用 Manager 生成回复
 * 4. 保存消息和状态
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { manasimScenarioService } from './manasimScenarioService';
import { manasimFacilitatorService } from './manasimFacilitatorService';
import { manasimManagerService } from './manasimManagerService';
import { manasimIntentService } from './manasimIntentService';
import { systemSettingsService } from './systemSettingsService';
import { auditService } from './auditService';
import {
  ManasimConversation,
  ManasimMessage,
  ManasimConversationRow,
  ManasimMessageRow,
  ManasimCognitiveState,
  ManasimReplyResult,
  ManasimInitialStatus,
  // V2 TMI 状态模型类型
  ManasimTMIState,
  ManasimReplyResultV2,
  // V3 优化类型
  ManasimReplyResultV3,
  // TMI 维度类型
  TrustLevel,
  MindsetLevel,
  InterestLevel,
  PosturePattern,
  // 数值式 TMI 类型
  NumericTMIState,
  NumericTMIDefinition
} from '../types/manasim';

class ManasimConversationService {
  /**
   * 创建对话
   * @param scenarioId 场景 ID
   * @param name 对话名称
   * @param isEval 是否为 Eval 产生的对话（不显示在主界面）
   */
  async createConversation(
    scenarioId: string,
    name?: string,
    isEval: boolean = false
  ): Promise<{ conversationId: string; firstMessage: string }> {
    // 获取场景和陪练角色
    const { scenario, partner } = await manasimScenarioService.getScenarioById(scenarioId);

    if (!partner) {
      throw new Error(`场景 ${scenarioId} 没有配置陪练角色`);
    }

    // 🔀 根据 TMI 模式初始化认知状态
    let initialState: any;
    if (scenario.tmi_mode === 'numeric' && scenario.numeric_tmi_definition) {
      // 数值式 TMI：使用 numeric_tmi_definition 中的初始分值
      const numDef = scenario.numeric_tmi_definition;
      initialState = {
        trust: numDef.trust?.initial_score ?? 3,
        mindset: numDef.mindset?.initial_score ?? 3,
        interest: numDef.interest?.initial_score ?? 3,
        history_info: [],
        tmi_mode: 'numeric' as const
      };
      console.log('📊 [ManaSim] 创建数值式 TMI 对话，初始状态:', initialState);
    } else {
      // 语义式 TMI：使用原有逻辑
      initialState = this.getInitialCognitiveState(partner.initial_status);
    }

    // 创建对话
    const conversationId = uuidv4();
    const conversationName = name || `${scenario.task_title} - ${new Date().toLocaleString()}`;
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_conversations 
       (id, name, scenario_id, cognitive_state, is_eval, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        conversationId,
        conversationName,
        scenarioId,
        JSON.stringify(initialState),
        isEval ? 1 : 0,
        now,
        now
      ]
    );

    // 添加第一条消息（陪练的开场白）
    if (partner.first_line) {
      await this.saveMessage(conversationId, 'assistant', partner.first_line, initialState);
    }

    return {
      conversationId,
      firstMessage: partner.first_line || ''
    };
  }

  /**
   * 获取对话及其消息
   */
  async getConversation(conversationId: string): Promise<{
    conversation: ManasimConversation;
    messages: ManasimMessage[];
  }> {
    const row = await db.get<ManasimConversationRow>(
      'SELECT * FROM manasim_conversations WHERE id = ?',
      [conversationId]
    );

    if (!row) {
      throw new Error(`对话 ${conversationId} 不存在`);
    }

    const messageRows = await db.all<ManasimMessageRow>(
      'SELECT * FROM manasim_messages WHERE conversation_id = ? ORDER BY timestamp ASC',
      [conversationId]
    );

    return {
      conversation: this.mapRowToConversation(row),
      messages: messageRows.map(this.mapRowToMessage)
    };
  }

  /**
   * 获取所有对话列表（不包含 Eval 产生的对话）
   */
  async getAllConversations(): Promise<ManasimConversation[]> {
    const rows = await db.all<ManasimConversationRow>(
      'SELECT * FROM manasim_conversations WHERE is_eval = 0 OR is_eval IS NULL ORDER BY updated_at DESC'
    );
    return rows.map(this.mapRowToConversation);
  }

  /**
   * 处理用户消息并生成回复
   */
  async processReply(
    conversationId: string,
    userMessage: string,
    model?: string
  ): Promise<ManasimReplyResult> {
    console.log('🚀 [ManaSim] 开始处理回复');

    // 1. 获取对话信息
    const { conversation, messages } = await this.getConversation(conversationId);
    const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

    if (!partner) {
      throw new Error('场景没有配置陪练角色');
    }

    // 2. 保存用户消息
    await this.saveMessage(conversationId, 'user', userMessage);

    // 3. 获取模型配置
    const actualModel = model || await systemSettingsService.getDefaultModel();

    // 4. 格式化对话历史（🔥 从系统设置获取语言）
    const promptLanguage = await systemSettingsService.getActiveManasimLanguage();
    const allMessages = [...messages, { role: 'user' as const, content: userMessage }];
    const dialogHistory = this.formatDialogHistory(allMessages, promptLanguage);

    // 5. 调用 Facilitator（并行三子任务）
    console.log('📍 [ManaSim] Facilitator 阶段开始');
    const facilitatorOutput = await manasimFacilitatorService.processParallel(
      dialogHistory,
      userMessage,
      conversation.cognitive_state,
      partner.key_behaviours,
      partner.negative_behaviours,
      actualModel,
      conversationId  // 传递 conversationId 用于审计
    );
    console.log('✅ [ManaSim] Facilitator 完成，耗时:', facilitatorOutput.timing.total_ms, 'ms');

    // 6. 更新认知状态
    const updatedState = manasimFacilitatorService.updateCognitiveState(
      conversation.cognitive_state,
      facilitatorOutput.info_extractor,
      facilitatorOutput.behavior_driver,
      facilitatorOutput.trust_tracker
    );

    // 7. 调用 Manager 生成回复
    console.log('📍 [ManaSim] Manager 阶段开始');
    const managerResult = await manasimManagerService.generateReply(
      partner,
      updatedState,
      dialogHistory,
      actualModel,
      conversationId,  // 传递 conversationId 用于审计
      scenario  // 传递场景信息以支持所有变量
    );
    console.log('✅ [ManaSim] Manager 完成，耗时:', managerResult.durationMs, 'ms');

    // 8. 更新情绪状态
    if (managerResult.output.emotional_state_update) {
      updatedState.emotional_state = managerResult.output.emotional_state_update;
    }

    // 9. 清除触发的行为（每轮只触发一次）
    updatedState.triggered_behavior = null;

    // 10. 保存 AI 回复和状态
    await this.saveMessage(
      conversationId,
      'assistant',
      managerResult.output.content,
      updatedState,
      facilitatorOutput
    );

    // 11. 更新对话的认知状态
    await this.updateConversationState(conversationId, updatedState);

    console.log('🎉 [ManaSim] 回复处理完成');

    return {
      facilitator_output: facilitatorOutput,
      manager_output: managerResult.output,
      final_content: managerResult.output.content,
      updated_cognitive_state: updatedState,
      model_used: actualModel
    };
  }

  /**
   * 重新生成最后一条 AI 回复（V1 旧版本，保留兼容）
   */
  async regenerateLastReply(
    conversationId: string,
    model?: string
  ): Promise<ManasimReplyResult> {
    console.log('🔄 [ManaSim] 重新生成最后一条回复');

    // 1. 获取对话信息
    const { conversation, messages } = await this.getConversation(conversationId);

    // 2. 找到最后一条用户消息
    // 🔥 修复：Simulator 模式下 role='simulator' 代替了 role='user'
    const lastUserMessageIndex = [...messages].reverse().findIndex(m => m.role === 'user' || m.role === 'simulator');
    if (lastUserMessageIndex === -1) {
      throw new Error('没有找到用户消息，无法重新生成');
    }
    const actualIndex = messages.length - 1 - lastUserMessageIndex;
    const lastUserMessage = messages[actualIndex];

    // 3. 删除最后一条用户消息之后的所有 assistant 消息
    // 删除数据库中最后一条用户消息之后的 assistant 消息
    const lastAssistantMessages = messages.slice(actualIndex + 1);
    for (const msg of lastAssistantMessages) {
      if (msg.role === 'assistant') {
        await db.run('DELETE FROM manasim_messages WHERE id = ?', [msg.id]);
      }
    }

    // 4. 恢复到最后一条用户消息之前的认知状态
    // 找到最后一条用户消息之前的 assistant 消息的认知状态
    let previousState = conversation.cognitive_state;
    for (let i = actualIndex - 1; i >= 0; i--) {
      if (messages[i]?.cognitive_state) {
        previousState = messages[i]!.cognitive_state!;
        break;
      }
    }

    // 5. 更新对话的认知状态
    await this.updateConversationState(conversationId, previousState);

    // 6. 重新处理用户消息
    // 先删除原来的用户消息
    await db.run('DELETE FROM manasim_messages WHERE id = ?', [lastUserMessage!.id]);
    
    // 7. 调用 processReply 重新生成
    return this.processReply(conversationId, lastUserMessage!.content, model);
  }

  /**
   * 重新生成最后一条 AI 回复（V3 版本，使用 manager_v3 提示词）
   */
  async regenerateLastReplyV3(
    conversationId: string,
    model?: string
  ): Promise<ManasimReplyResultV3> {
    console.log('🔄 [ManaSim V3] 重新生成最后一条回复');

    // 1. 获取对话信息
    const { conversation, messages } = await this.getConversation(conversationId);

    // 2. 找到最后一条用户消息
    // 🔥 修复：Simulator 模式下 role='simulator' 代替了 role='user'
    const lastUserMessageIndex = [...messages].reverse().findIndex(m => m.role === 'user' || m.role === 'simulator');
    if (lastUserMessageIndex === -1) {
      throw new Error('没有找到用户消息，无法重新生成');
    }
    const actualIndex = messages.length - 1 - lastUserMessageIndex;
    const lastUserMessage = messages[actualIndex];

    // 3. 删除最后一条用户消息之后的所有 assistant 消息
    const lastAssistantMessages = messages.slice(actualIndex + 1);
    for (const msg of lastAssistantMessages) {
      if (msg.role === 'assistant') {
        await db.run('DELETE FROM manasim_messages WHERE id = ?', [msg.id]);
      }
    }

    // 4. 恢复到最后一条用户消息之前的认知状态
    let previousState = conversation.cognitive_state;
    for (let i = actualIndex - 1; i >= 0; i--) {
      if (messages[i]?.cognitive_state) {
        previousState = messages[i]!.cognitive_state!;
        break;
      }
    }

    // 5. 更新对话的认知状态
    await this.updateConversationState(conversationId, previousState);

    // 6. 删除原来的用户消息
    await db.run('DELETE FROM manasim_messages WHERE id = ?', [lastUserMessage!.id]);
    
    // 7. 调用 processMessageV3 重新生成（使用 V3 提示词）
    return this.processMessageV3(conversationId, lastUserMessage!.content, model);
  }

  /**
   * 准备编辑：删除最后一条用户消息及其后的 AI 回复，恢复状态
   * 前端调用此方法后，可以用正常的流式发送 API 发送新内容
   */
  async prepareEdit(conversationId: string): Promise<{ success: boolean; message: string }> {
    console.log('✏️ [ManaSim] 准备编辑：删除最后一轮对话');

    // 1. 获取对话信息
    const { conversation, messages } = await this.getConversation(conversationId);

    // 2. 找到最后一条用户消息
    const lastUserMessageIndex = [...messages].reverse().findIndex(m => m.role === 'user' || m.role === 'simulator');
    if (lastUserMessageIndex === -1) {
      throw new Error('没有找到用户消息，无法编辑');
    }
    const actualIndex = messages.length - 1 - lastUserMessageIndex;
    const lastUserMessage = messages[actualIndex];

    // 3. 删除最后一条用户消息之后的所有 assistant 消息
    const lastAssistantMessages = messages.slice(actualIndex + 1);
    for (const msg of lastAssistantMessages) {
      if (msg.role === 'assistant') {
        await db.run('DELETE FROM manasim_messages WHERE id = ?', [msg.id]);
      }
    }

    // 4. 恢复到最后一条用户消息之前的认知状态
    let previousState = conversation.cognitive_state;
    for (let i = actualIndex - 1; i >= 0; i--) {
      if (messages[i]?.cognitive_state) {
        previousState = messages[i]!.cognitive_state!;
        break;
      }
    }

    // 5. 更新对话的认知状态
    await this.updateConversationState(conversationId, previousState);

    // 6. 删除原来的用户消息
    await db.run('DELETE FROM manasim_messages WHERE id = ?', [lastUserMessage!.id]);
    
    console.log('✅ [ManaSim] 准备编辑完成，已删除最后一轮对话');
    return { success: true, message: '已准备好编辑' };
  }

  /**
   * 删除对话
   */
  async deleteConversation(conversationId: string): Promise<void> {
    const existing = await db.get<ManasimConversationRow>(
      'SELECT * FROM manasim_conversations WHERE id = ?',
      [conversationId]
    );

    if (!existing) {
      throw new Error(`对话 ${conversationId} 不存在`);
    }

    await db.run('DELETE FROM manasim_conversations WHERE id = ?', [conversationId]);
  }

  /**
   * 格式化对话历史
   * @param messages 消息数组
   * @param promptLanguage 可选的语言设置，默认中文
   */
  formatDialogHistory(messages: { role: 'user' | 'assistant' | 'simulator'; content: string }[], promptLanguage?: string): string {
    // 🌐 根据语言设置选择角色标签
    const isEnglish = promptLanguage === 'en' || promptLanguage === 'English';
    const leaderLabel = isEnglish ? 'Leader' : '领导';
    const subordinateLabel = isEnglish ? 'Subordinate' : '下属';
    return messages
      .map(m => `${m.role === 'assistant' ? subordinateLabel : leaderLabel}: ${m.content}`)
      .join('\n');
  }

  /**
   * 获取初始认知状态
   */
  getInitialCognitiveState(initialStatus: ManasimInitialStatus): ManasimCognitiveState {
    return {
      trust: {
        level: initialStatus.trust_level,
        summary: `初始信任度: ${initialStatus.trust_level}`
      },
      history_info: [],
      triggered_behavior: null,
      emotional_state: initialStatus.emotional_state
    };
  }

  /**
   * 保存消息
   * @returns messageId
   */
  private async saveMessage(
    conversationId: string,
    role: 'user' | 'assistant',
    content: string,
    cognitiveState?: ManasimCognitiveState,
    facilitatorOutput?: any
  ): Promise<string> {
    const messageId = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_messages 
       (id, conversation_id, role, content, cognitive_state, facilitator_output, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        messageId,
        conversationId,
        role,
        content,
        cognitiveState ? JSON.stringify(cognitiveState) : null,
        facilitatorOutput ? JSON.stringify(facilitatorOutput) : null,
        now
      ]
    );
    
    return messageId;
  }

  /**
   * 更新对话的认知状态
   */
  private async updateConversationState(
    conversationId: string,
    state: ManasimCognitiveState
  ): Promise<void> {
    const now = new Date().toISOString();

    await db.run(
      'UPDATE manasim_conversations SET cognitive_state = ?, updated_at = ? WHERE id = ?',
      [JSON.stringify(state), now, conversationId]
    );
  }

  /**
   * 映射数据库行到对话对象
   */
  private mapRowToConversation(row: ManasimConversationRow): ManasimConversation {
    let cognitiveState: ManasimCognitiveState = {
      trust: { level: 3, summary: '' },
      history_info: [],
      triggered_behavior: null,
      emotional_state: '中立'
    };

    try {
      cognitiveState = JSON.parse(row.cognitive_state);
    } catch {
      // 解析失败使用默认值
    }

    return {
      id: row.id,
      name: row.name,
      scenario_id: row.scenario_id,
      cognitive_state: cognitiveState,
      is_simulator_mode: row.is_simulator_mode === 1,
      simulator_id: row.simulator_id,
      is_eval: row.is_eval === 1,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }

  /**
   * 映射数据库行到消息对象
   */
  private mapRowToMessage(row: ManasimMessageRow): ManasimMessage {
    let cognitiveState: ManasimCognitiveState | undefined;
    let facilitatorOutput: any;
    let metadata: { strategy?: string; hasStrategy?: boolean } | undefined;

    if (row.cognitive_state) {
      try {
        cognitiveState = JSON.parse(row.cognitive_state);
      } catch {
        // 忽略
      }
    }

    if (row.facilitator_output) {
      try {
        facilitatorOutput = JSON.parse(row.facilitator_output);
      } catch {
        // 忽略
      }
    }

    // 🔥 解析 metadata（策略等额外信息）
    if (row.metadata) {
      try {
        metadata = JSON.parse(row.metadata);
      } catch {
        // 忽略
      }
    }

    return {
      id: row.id,
      conversation_id: row.conversation_id,
      role: row.role as 'user' | 'assistant' | 'simulator',
      content: row.content,
      cognitive_state: cognitiveState,
      facilitator_output: facilitatorOutput,
      timestamp: new Date(row.timestamp),
      metadata  // 🔥 包含策略信息
    };
  }

  // ============================================================================
  // V2 TMI 状态模型方法
  // ============================================================================

  /**
   * 获取 TMI 模型定义字符串
   * 用于传递给 tmi_updater 提示词
   */
  getTMIDefinition(): string {
    return `## Trust（信任维度）
定义：对新领导意图的判断
- guarded（警惕防御）：领导是来找茬的吗？
- professional（职业观望）：领导只是做他的工作
- safe（心理安全）：领导是真心帮我的

## Mindset（心态维度）
定义：对任务性质的定义
- burden（视作负担）：又来给我加活
- rationalizing（理解困境）：这事确实难办但有背景
- identity_match（自我投射）：这事非我不可

## Interest（利益维度）
定义：投入产出计算
- loss（拒斥/亏损）：做了也白做，还可能背锅
- negotiable（讨价还价）：如果条件合适可以谈
- mastery（掌控/成就）：这是我发挥价值的机会`;
  }

  /**
   * 获取姿态模式定义字符串
   * 用于传递给 behavior_driver_v2 提示词
   */
  getPosturePatterns(): string {
    return `## Posture Patterns（姿态模式）

### 1. polite_wall（礼貌墙）
触发条件：Trust 低 或 Mindset 低
行为指导：语气客气但坚决。使用"忙"、"手头有事"等理由推脱。不直接说"不"，但实际上在拒绝。

### 2. the_trap（被动陷阱）
触发条件：Trust 中/高，但 Interest 低
行为指导：表面答应但不主动。把皮球踢回给领导，让领导做决定。"您说怎么办就怎么办"。

### 3. the_haggle（讨价还价）
触发条件：Trust 高，Mindset 中/高，Interest 摇摆
行为指导：开始吐苦水，谈具体困难。试探领导能给什么支持和资源。开始真正地谈条件。

### 4. active_ownership（主动承担）
触发条件：三个维度都高
行为指导：角色转换，主动提出方案。展现ownership，开始思考如何解决问题而非是否要做。`;
  }

  /**
   * 从场景 TMIP 定义构建 TMI 定义字符串
   * 用于替代硬编码的 getTMIDefinition()
   */
  buildTMIDefinitionFromTMIP(tmipDefinition: any): string {
    // 边界情况处理
    if (!tmipDefinition) {
      return '';
    }

    const parts: string[] = [];

    // Trust 维度
    if (tmipDefinition.trust) {
      const trust = tmipDefinition.trust;
      parts.push(`## Trust（信任维度）`);
      parts.push(`定义：${trust.definition || ''}`);
      if (trust.levels && Array.isArray(trust.levels)) {
        for (const level of trust.levels) {
          parts.push(`- ${level.label}：${level.description || ''}`);
        }
      }
      parts.push('');
    }

    // Mindset 维度
    if (tmipDefinition.mindset) {
      const mindset = tmipDefinition.mindset;
      parts.push(`## Mindset（认知维度）`);
      parts.push(`定义：${mindset.definition || ''}`);
      if (mindset.levels && Array.isArray(mindset.levels)) {
        for (const level of mindset.levels) {
          parts.push(`- ${level.label}：${level.description || ''}`);
        }
      }
      parts.push('');
    }

    // Interest 维度
    if (tmipDefinition.interest) {
      const interest = tmipDefinition.interest;
      parts.push(`## Interest（利益维度）`);
      parts.push(`定义：${interest.definition || ''}`);
      if (interest.levels && Array.isArray(interest.levels)) {
        for (const level of interest.levels) {
          parts.push(`- ${level.label}：${level.description || ''}`);
        }
      }
    }

    return parts.join('\n');
  }

  /**
   * 从场景 TMIP 定义构建姿态模式字符串
   * 用于替代硬编码的 getPosturePatterns()
   */
  buildPosturePatternsFromTMIP(tmipDefinition: any): string {
    // 边界情况处理
    if (!tmipDefinition) {
      return '';
    }

    const parts: string[] = ['## Posture Patterns（姿态模式）', ''];

    const patterns = tmipDefinition.posture_patterns?.patterns;
    if (patterns && Array.isArray(patterns)) {
      patterns.forEach((pattern: any, index: number) => {
        parts.push(`### ${index + 1}. ${pattern.name}`);
        parts.push(`触发条件：${pattern.tmi_context || ''}`);
        parts.push(`行为指导：${pattern.behavior_guide || ''}`);
        parts.push('');
      });
    }

    return parts.join('\n');
  }

  /**
   * 从 TMIP 定义获取初始 TMI 状态（新方法，优先使用）
   * 如果没有 TMIP 定义，则 fallback 到老的 initial_status 推断
   */
  getInitialTMIStateV2(
    tmipDefinition?: any,
    fallbackInitialStatus?: ManasimInitialStatus
  ): ManasimTMIState {
    // 优先从 TMIP 定义读取
    if (tmipDefinition?.initial_state) {
      const { trust, mindset, interest } = tmipDefinition.initial_state;
      console.log('[ManaSim] 使用 TMIP initial_state:', { trust, mindset, interest });
      
      // 根据 TMIP 的 posture_patterns 匹配初始姿态
      const posturePattern = this.inferPostureFromTMIP(
        { trust, mindset, interest },
        tmipDefinition.posture_patterns
      );
      
      return {
        trust: {
          level: trust as TrustLevel,
          reason: `初始状态: ${trust}`
        },
        mindset: {
          level: mindset as MindsetLevel,
          reason: `初始状态: ${mindset}`
        },
        interest: {
          level: interest as InterestLevel,
          reason: `初始状态: ${interest}`
        },
        current_posture: posturePattern,
        history_info: []
      };
    }

    // Fallback: 使用老的 initial_status 推断（兼容性）
    if (fallbackInitialStatus) {
      console.log('[ManaSim] Fallback 到 initial_status 推断');
      return this.getInitialTMIState(fallbackInitialStatus);
    }

    // 默认最低状态
    console.log('[ManaSim] 使用默认最低初始状态');
    return {
      trust: { level: 'guarded', reason: '默认警惕状态' },
      mindset: { level: 'burden', reason: '默认视为负担' },
      interest: { level: 'loss', reason: '默认担心亏损' },
      current_posture: { pattern: 'polite_wall', behavior_guide: '语气客气但坚决' },
      history_info: []
    };
  }

  /**
   * 根据 TMIP 的 posture_patterns 匹配初始姿态
   * 解析 tmi_context 来判断哪个姿态匹配当前 TMI 状态
   */
  private inferPostureFromTMIP(
    tmiState: { trust: string; mindset: string; interest: string },
    posturePatterns?: { patterns?: Array<{ name: string; tmi_context: string; behavior_guide: string }> }
  ): { pattern: PosturePattern; behavior_guide: string } {
    
    if (posturePatterns?.patterns && posturePatterns.patterns.length > 0) {
      // 遍历场景定义的姿态模式，找到匹配的
      for (const pattern of posturePatterns.patterns) {
        const context = pattern.tmi_context || '';
        
        // 解析 tmi_context（如 "trust=doubtful or mindset=task_as_assignment"）
        // 支持 "or" 和 "," 分隔的条件
        const conditions = context.split(/\s+or\s+|,\s*/i);
        
        for (const condition of conditions) {
          // 解析单个条件（如 "trust=doubtful"）
          const match = condition.trim().match(/(\w+)\s*=\s*(\w+)/);
          if (match) {
            const [, dimension, value] = match;
            const currentValue = tmiState[dimension as keyof typeof tmiState];
            
            if (currentValue === value) {
              console.log(`[ManaSim] 匹配姿态 "${pattern.name}"，条件: ${condition}`);
              return {
                pattern: pattern.name as PosturePattern,
                behavior_guide: pattern.behavior_guide || ''
              };
            }
          }
        }
      }
      
      // 没有匹配到，使用第一个姿态作为默认
      const defaultPattern = posturePatterns.patterns[0];
      if (defaultPattern) {
        console.log(`[ManaSim] 未匹配到姿态，使用默认: "${defaultPattern.name}"`);
        return {
          pattern: defaultPattern.name as PosturePattern,
          behavior_guide: defaultPattern.behavior_guide || ''
        };
      }
    }
    
    // 没有 posture_patterns，回退到老逻辑
    return this.inferPostureFromTMILegacy(tmiState.trust, tmiState.mindset, tmiState.interest);
  }

  /**
   * [老逻辑] 根据 TMI 状态推断 posture（硬编码版本，用于没有 TMIP 的场景）
   */
  private inferPostureFromTMILegacy(trust: string, mindset: string, interest: string): {
    pattern: PosturePattern;
    behavior_guide: string;
  } {
    // Trust 低 或 Mindset 低 → polite_wall
    if (trust === 'guarded' || mindset === 'burden') {
      return {
        pattern: 'polite_wall',
        behavior_guide: '语气客气但坚决。使用"忙"等理由推脱。'
      };
    }
    // Trust 中高，Interest 低 → the_trap
    if (interest === 'loss') {
      return {
        pattern: 'the_trap',
        behavior_guide: '表面答应但不主动。把皮球踢回给领导。'
      };
    }
    // Trust 高，Mindset 中高，Interest 摇摆 → the_haggle
    if (interest === 'negotiable') {
      return {
        pattern: 'the_haggle',
        behavior_guide: '开始吐苦水，试探领导底线和支持力度。'
      };
    }
    // 全高 → active_ownership
    return {
      pattern: 'active_ownership',
      behavior_guide: '主动提出方案和需要的资源。'
    };
  }

  /**
   * [兼容方法] 将初始状态转化为 TMI 状态
   * 基于 initial_status 推断初始 TMI（老逻辑，保留兼容）
   */
  getInitialTMIState(initialStatus: ManasimInitialStatus): ManasimTMIState {
    // 根据 trust_level (1-5) 推断 Trust 维度
    let trustLevel: 'guarded' | 'professional' | 'safe' = 'guarded';
    let trustReason = '对领导意图持警惕态度';
    if (initialStatus.trust_level >= 4) {
      trustLevel = 'safe';
      trustReason = '对领导有较高信任';
    } else if (initialStatus.trust_level >= 2.5) {
      trustLevel = 'professional';
      trustReason = '保持职业化观望态度';
    }

    // 默认初始状态较低
    return {
      trust: {
        level: trustLevel,
        reason: trustReason
      },
      mindset: {
        level: 'burden',
        reason: '视任务为额外负担'
      },
      interest: {
        level: 'loss',
        reason: '担心投入产出不成比例'
      },
      current_posture: {
        pattern: 'polite_wall',
        behavior_guide: '语气客气但坚决。使用"忙"等理由推脱。'
      },
      history_info: []
    };
  }

  /**
   * 从对话的 cognitive_state 恢复 TMI 状态
   * 用于继续已有对话时恢复上一轮的状态
   */
  private recoverTMIStateFromCognitive(
    cognitiveState: ManasimCognitiveState | any
  ): ManasimTMIState {
    // 检测是否是新的 TMI 格式（trust.level 是字符串）
    const isNewTMIFormat = cognitiveState?.trust?.level && 
      typeof cognitiveState.trust.level === 'string';
    
    if (isNewTMIFormat) {
      // 新格式：直接使用存储的值
      return {
        trust: {
          level: cognitiveState.trust.level as TrustLevel,
          reason: cognitiveState.trust.reason || ''
        },
        mindset: {
          level: (cognitiveState.mindset?.level || 'burden') as MindsetLevel,
          reason: cognitiveState.mindset?.reason || ''
        },
        interest: {
          level: (cognitiveState.interest?.level || 'loss') as InterestLevel,
          reason: cognitiveState.interest?.reason || ''
        },
        current_posture: {
          pattern: (cognitiveState.current_posture?.pattern || 'polite_wall') as PosturePattern,
          behavior_guide: cognitiveState.current_posture?.behavior_guide || ''
        },
        history_info: cognitiveState.history_info || []
      };
    }

    // 老格式：从 trust.level (1-5) 反推 TMI trust level
    let trustLevel: TrustLevel = 'guarded';
    if (cognitiveState.trust.level >= 4) {
      trustLevel = 'safe';
    } else if (cognitiveState.trust.level >= 2.5) {
      trustLevel = 'professional';
    }

    // 从 emotional_state 反推 posture 和其他状态
    const emotionToPosture: Record<string, PosturePattern> = {
      '警惕/疏离': 'polite_wall',
      '警惕/客气': 'polite_wall',
      '怀疑/试探': 'the_trap',
      '犹豫/试探': 'the_haggle',
      '积极/投入': 'active_ownership',
      '中立': 'polite_wall',
      '平静': 'polite_wall'
    };
    const posture: PosturePattern = emotionToPosture[cognitiveState.emotional_state] || 'polite_wall';

    // 根据 posture 推断 mindset 和 interest
    let mindsetLevel: MindsetLevel = 'burden';
    let interestLevel: InterestLevel = 'loss';

    if (posture === 'active_ownership') {
      mindsetLevel = 'identity_match';
      interestLevel = 'mastery';
    } else if (posture === 'the_haggle') {
      mindsetLevel = 'rationalizing';
      interestLevel = 'negotiable';
    } else if (posture === 'the_trap') {
      mindsetLevel = 'rationalizing';
      interestLevel = 'loss';
    }

    const postureGuides: Record<PosturePattern, string> = {
      'polite_wall': '语气客气但坚决。使用"忙"等理由推脱。',
      'the_trap': '表面配合，实则设套。提出苛刻条件试探。',
      'the_haggle': '开始讨价还价，试探能获得什么支持。',
      'active_ownership': '主动承担责任，积极投入工作。'
    };

    return {
      trust: {
        level: trustLevel,
        reason: cognitiveState.trust.summary || '从历史状态恢复'
      },
      mindset: {
        level: mindsetLevel,
        reason: '从历史状态推断'
      },
      interest: {
        level: interestLevel,
        reason: '从历史状态推断'
      },
      current_posture: {
        pattern: posture,
        behavior_guide: postureGuides[posture]
      },
      history_info: cognitiveState.history_info || []
    };
  }

  /**
   * V2 版本：处理消息（使用 TMI 状态模型）
   */
  async processMessageV2(
    conversationId: string,
    userMessage: string,
    model?: string
  ): Promise<ManasimReplyResultV2> {
    console.log('🚀 [ManaSim V2] 开始处理回复（TMI 模型）');

    // 1. 获取对话信息
    const { conversation, messages } = await this.getConversation(conversationId);
    const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

    if (!partner) {
      throw new Error('场景没有配置陪练角色');
    }

    // 2. 保存用户消息
    await this.saveMessage(conversationId, 'user', userMessage);

    // 3. 获取模型配置
    const actualModel = model || await systemSettingsService.getDefaultModel();

    // 4. 格式化对话历史（🔥 从系统设置获取语言）
    const promptLanguage = await systemSettingsService.getActiveManasimLanguage();
    const allMessages = [...messages, { role: 'user' as const, content: userMessage }];
    const dialogHistory = this.formatDialogHistory(allMessages, promptLanguage);

    // 5. 获取或初始化 TMI 状态：优先从 TMIP 定义读取
    const currentTMIState = this.getInitialTMIStateV2(
      scenario?.tmip_definition,
      partner.initial_status
    );

    // 6. 构建 TMI 定义（优先使用场景 TMIP，fallback 到默认）
    const tmiDefinition = scenario?.tmip_definition 
      ? this.buildTMIDefinitionFromTMIP(scenario.tmip_definition)
      : this.getTMIDefinition();
    const posturePatterns = scenario?.tmip_definition
      ? this.buildPosturePatternsFromTMIP(scenario.tmip_definition)
      : this.getPosturePatterns();

    // 7. 调用 Facilitator V2
    console.log('📍 [ManaSim V2] Facilitator V2 阶段开始');
    const facilitatorOutput = await manasimFacilitatorService.processParallelV2(
      dialogHistory,
      userMessage,
      currentTMIState,
      tmiDefinition,
      posturePatterns,
      actualModel,
      conversationId
    );
    console.log('✅ [ManaSim V2] Facilitator 完成，耗时:', facilitatorOutput.timing.total_ms, 'ms');

    // 7. 更新 TMI 状态
    const updatedTMIState = manasimFacilitatorService.updateTMIState(
      currentTMIState,
      facilitatorOutput.info_extractor,
      facilitatorOutput.tmi_updater,
      facilitatorOutput.behavior_driver_v2
    );

    // 8. 调用 Manager V2 生成回复
    console.log('📍 [ManaSim V2] Manager V2 阶段开始');
    const managerResult = await manasimManagerService.generateReplyV2(
      partner,
      updatedTMIState,
      dialogHistory,
      actualModel,
      conversationId,
      scenario  // 传递场景信息以支持所有变量
    );
    console.log('✅ [ManaSim V2] Manager 完成，耗时:', managerResult.durationMs, 'ms');

    // 9. 保存 AI 回复
    // 将 TMI 状态转换为旧格式的 cognitive_state 以兼容现有存储
    // 保存完整的 TMI 状态（新格式，直接存字符串级别）
    const newFormatState = {
      trust: {
        level: updatedTMIState.trust.level,  // 直接保存字符串，如 "doubtful"
        reason: updatedTMIState.trust.reason
      },
      mindset: {
        level: updatedTMIState.mindset.level,
        reason: updatedTMIState.mindset.reason
      },
      interest: {
        level: updatedTMIState.interest.level,
        reason: updatedTMIState.interest.reason
      },
      current_posture: updatedTMIState.current_posture,
      history_info: updatedTMIState.history_info,
      triggered_behavior: null,
      emotional_state: managerResult.output.emotional_state
    };

    await this.saveMessage(
      conversationId,
      'assistant',
      managerResult.output.content,
      newFormatState as any
    );

    // 10. 更新对话状态
    await this.updateConversationState(conversationId, newFormatState as any);

    console.log('🎉 [ManaSim V2] 回复处理完成');

    return {
      facilitator_output: facilitatorOutput,
      manager_output: managerResult.output,
      final_content: managerResult.output.content,
      updated_tmi_state: updatedTMIState,
      model_used: actualModel
    };
  }

  /**
   * V3 优化版：处理消息
   * - 主流程：TMI 更新 + 行为驱动（1 次调用）→ Manager（1 次调用）
   * - 信息提取异步执行，不阻塞
   */
  async processMessageV3(
    conversationId: string,
    userMessage: string,
    model?: string
  ): Promise<ManasimReplyResultV3> {
    console.log('🚀 [ManaSim V3] 开始处理回复（优化版）');

    // 1. 获取对话信息
    const { conversation, messages } = await this.getConversation(conversationId);
    const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

    if (!partner) {
      throw new Error('场景没有配置陪练角色');
    }

    // 2. 保存用户消息
    await this.saveMessage(conversationId, 'user', userMessage);

    // 3. 获取模型配置
    const actualModel = model || await systemSettingsService.getDefaultModel();

    // 4. 格式化对话历史（🔥 从系统设置获取语言）
    const promptLanguage = await systemSettingsService.getActiveManasimLanguage();
    const allMessages = [...messages, { role: 'user' as const, content: userMessage }];
    const dialogHistory = this.formatDialogHistory(allMessages, promptLanguage);

    // 5. 获取或初始化 TMI 状态：优先从 TMIP 定义读取
    const currentTMIState = this.getInitialTMIStateV2(
      scenario?.tmip_definition,
      partner.initial_status
    );

    // 6. 构建 TMI 定义（优先使用场景 TMIP，fallback 到默认）
    const tmiDefinition = scenario?.tmip_definition 
      ? this.buildTMIDefinitionFromTMIP(scenario.tmip_definition)
      : this.getTMIDefinition();
    const posturePatterns = scenario?.tmip_definition
      ? this.buildPosturePatternsFromTMIP(scenario.tmip_definition)
      : this.getPosturePatterns();

    // 7. 调用 Facilitator V3（TMI 更新 + 行为驱动合并，信息提取异步）
    console.log('📍 [ManaSim V3] Facilitator V3 阶段开始');
    const facilitatorOutput = await manasimFacilitatorService.processV3(
      dialogHistory,
      userMessage,
      currentTMIState,
      tmiDefinition,
      posturePatterns,
      actualModel,
      conversationId,
      partner,   // 传递角色信息以支持所有变量
      scenario   // 传递场景信息以支持所有变量
    );
    console.log('✅ [ManaSim V3] Facilitator 完成，耗时:', facilitatorOutput.timing.total_ms, 'ms');

    // 7. 更新 TMI 状态
    const updatedTMIState = manasimFacilitatorService.updateTMIStateV3(
      currentTMIState,
      facilitatorOutput.tmi_behavior_driver,
      undefined,  // managerPosture
      scenario?.tmip_definition?.posture_patterns  // 场景 TMIP 姿态定义
    );

    // 8. 调用 Manager V3 生成回复（直接输出）
    console.log('📍 [ManaSim V3] Manager 阶段开始');
    const managerResult = await manasimManagerService.generateReplyV3(
      partner,
      updatedTMIState,
      dialogHistory,
      actualModel,
      conversationId,
      posturePatterns,  // 传入场景特化的姿态模式定义
      scenario,  // 传递场景信息以支持所有变量
      userMessage  // 本轮用户发言
    );
    console.log('✅ [ManaSim V3] Manager 完成，耗时:', managerResult.durationMs, 'ms');

    // 9. 保存 AI 回复
    // 根据 posture 推导情绪状态
    const postureToEmotion: Record<string, string> = {
      'polite_wall': '警惕/客气',
      'the_trap': '消极/敷衍',
      'the_haggle': '犹豫/试探',
      'active_ownership': '积极/投入'
    };
    const emotionalState = postureToEmotion[updatedTMIState.current_posture.pattern] || '平静';

    // 保存完整的 TMI 状态（新格式，直接存字符串级别）
    const newFormatState = {
      trust: {
        level: updatedTMIState.trust.level,  // 直接保存字符串
        reason: updatedTMIState.trust.reason
      },
      mindset: {
        level: updatedTMIState.mindset.level,
        reason: updatedTMIState.mindset.reason
      },
      interest: {
        level: updatedTMIState.interest.level,
        reason: updatedTMIState.interest.reason
      },
      current_posture: updatedTMIState.current_posture,
      history_info: updatedTMIState.history_info,
      triggered_behavior: null,
      emotional_state: emotionalState
    };

    await this.saveMessage(
      conversationId,
      'assistant',
      managerResult.output.content,
      newFormatState as any
    );

    // 10. 更新对话状态
    await this.updateConversationState(conversationId, newFormatState as any);

    console.log('🎉 [ManaSim V3] 回复处理完成（主流程 2 次 AI 调用）');

    return {
      facilitator_output: facilitatorOutput,
      manager_output: managerResult.output,
      final_content: managerResult.output.content,
      updated_tmi_state: updatedTMIState,
      model_used: actualModel
    };
  }

  /**
   * V3 流式处理消息 - AsyncGenerator 模式
   * yield 事件类型: facilitator_done | chunk | info_extracted | done | error
   */
  async *streamMessageV3(
    conversationId: string,
    userMessage: string,
    model: string | undefined,
    historyInfo: string[] = [],  // 前端传入的累积信息
    skipSaveUserMessage: boolean = false,  // Simulator 模式下跳过保存（已由 saveSimulatorMessage 保存）
    promptLanguage: string = 'zh'  // 提示词语言：zh | en
  ): AsyncGenerator<{
    type: 'intent_classified' | 'facilitator_done' | 'chunk' | 'info_extracted' | 'done' | 'error';
    content?: string;
    facilitator_output?: any;
    updated_tmi_state?: any;
    new_info?: string[];
    model_used?: string;
    message?: string;
    user_message_id?: string;  // 🔥 用于前端触发点评
    // 意图分类相关
    intent_classification?: 'normal' | 'abnormal' | 'ending';
    intent_reason?: string;
  }> {
    console.log('🚀 [ManaSim V3 Stream] 开始流式处理回复');

    try {
      // 1. 获取对话信息
      const { conversation, messages } = await this.getConversation(conversationId);
      const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

      if (!partner) {
        throw new Error('场景没有配置陪练角色');
      }

      // 🛡️ 1.5 Prompt Hacking 检测（仅在用户直接发言时检测，Simulator 模式跳过）
      // 放在分支之前，确保两种 TMI 模式都会执行检测
      if (!skipSaveUserMessage) {
        try {
          const hackModel = model || await systemSettingsService.getDefaultModel();
          const hackingResult = await manasimIntentService.detectPromptHacking(
            userMessage,
            hackModel,
            conversationId
          );
          
          if (hackingResult.isHacking) {
            console.log('🚨 [ManaSim V3 Stream] 检测到 Prompt Hacking，终止对话');
            yield {
              type: 'error',
              message: '检测到异常输入，请专注于管理对话练习。'
            };
            return;
          }
        } catch (hackingError) {
          console.error('[ManaSim V3 Stream] Prompt Hacking 检测失败，继续执行:', hackingError);
          // 检测失败不阻塞对话
        }
      }

      // 🔀 检测场景 TMI 模式，如果是数值式则走数值式流程
      if (scenario?.tmi_mode === 'numeric' && scenario.numeric_tmi_definition) {
        console.log('📊 [ManaSim V3 Stream] 检测到数值式 TMI 模式，切换到数值式流程');
        yield* this.streamMessageV3Numeric(conversationId, userMessage, model, historyInfo, conversation, messages, scenario, partner, skipSaveUserMessage, promptLanguage as 'zh' | 'en');
        return;
      }

      // 2. 保存用户消息（Simulator 模式下跳过，因为已由 saveSimulatorMessage 保存）
      let userMessageId: string | undefined;
      if (!skipSaveUserMessage) {
        userMessageId = await this.saveMessage(conversationId, 'user', userMessage);
      }

      // 3. 获取模型配置
      const actualModel = model || await systemSettingsService.getDefaultModel();

      // 4. 格式化对话历史（🔥 传递语言设置）
      const allMessages = [...messages, { role: 'user' as const, content: userMessage }];
      const dialogHistory = this.formatDialogHistory(allMessages, promptLanguage);

      // 5. 获取 TMI 状态：从对话历史恢复或使用初始状态
      // 检查是否有用户消息（有用户消息说明是继续对话，需要恢复状态）
      // 🔥 修复：Simulator 模式下 role='simulator' 代替了 role='user'
      const hasUserMessages = messages.some(m => m.role === 'user' || m.role === 'simulator');
      let currentTMIState: ManasimTMIState;
      
      if (hasUserMessages) {
        // 从对话的 cognitive_state 恢复 TMI 状态
        console.log('📋 [ManaSim V3 Stream] 从历史状态恢复 TMI');
        currentTMIState = this.recoverTMIStateFromCognitive(
          conversation.cognitive_state
        );
        // 优先使用前端传入的 history_info（更准确）
        if (historyInfo && historyInfo.length > 0) {
          currentTMIState.history_info = historyInfo;
        }
        console.log('📋 [ManaSim V3 Stream] 恢复的状态:', JSON.stringify(currentTMIState, null, 2));
      } else {
        // 首次对话：优先从 TMIP 定义读取初始状态
        console.log('📋 [ManaSim V3 Stream] 使用初始 TMI 状态');
        currentTMIState = this.getInitialTMIStateV2(
          scenario?.tmip_definition,
          partner.initial_status
        );
      }

      // 6. 构建 TMI 定义（优先使用场景 TMIP，fallback 到默认）
      const tmiDefinition = scenario?.tmip_definition 
        ? this.buildTMIDefinitionFromTMIP(scenario.tmip_definition)
        : this.getTMIDefinition();
      const posturePatterns = scenario?.tmip_definition
        ? this.buildPosturePatternsFromTMIP(scenario.tmip_definition)
        : this.getPosturePatterns();
      
      if (scenario?.tmip_definition) {
        console.log('📋 [ManaSim V3 Stream] 使用场景特化 TMIP 定义');
      } else {
        console.log('📋 [ManaSim V3 Stream] 使用默认 TMI 定义（场景无 TMIP）');
      }

      // 7. 并行调用：TMI 更新 + 信息提取
      const typedPromptLanguage = promptLanguage as 'zh' | 'en';  // 类型转换
      console.log(`📍 [ManaSim V3 Stream] Facilitator V3 阶段开始, 语言: ${typedPromptLanguage}`);
      const facilitatorStartTime = Date.now();
      const [facilitatorOutput, infoExtractorResult] = await Promise.all([
        manasimFacilitatorService.runTMIBehaviorDriverOnly(
          dialogHistory,
          userMessage,
          currentTMIState,
          tmiDefinition,
          posturePatterns,
          actualModel,
          conversationId,
          partner,   // 传递角色信息以支持所有变量
          scenario,  // 传递场景信息以支持所有变量
          typedPromptLanguage  // 🔥 传入提示词语言
        ),
        manasimFacilitatorService.runInfoExtractorDirect(
          dialogHistory,
          historyInfo,  // 使用前端传入的累积信息
          actualModel,
          conversationId,
          typedPromptLanguage  // 🔥 传入提示词语言
        )
      ]);
      const facilitatorMs = Date.now() - facilitatorStartTime;
      console.log('✅ [ManaSim V3 Stream] Facilitator 完成，耗时:', facilitatorMs, 'ms');
      console.log('📋 [ManaSim V3 Stream] 信息提取结果:', infoExtractorResult.new_info);

      // 7. 更新 TMI 状态
      const updatedTMIState = manasimFacilitatorService.updateTMIStateV3(
        currentTMIState,
        facilitatorOutput,
        undefined,  // managerPosture
        scenario?.tmip_definition?.posture_patterns  // 场景 TMIP 姿态定义
      );

      // yield Facilitator 完成事件（包含新提取的信息和耗时）
      yield {
        type: 'facilitator_done',
        facilitator_output: { 
          tmi_behavior_driver: facilitatorOutput,
          timing: { total_ms: facilitatorMs }
        },
        updated_tmi_state: updatedTMIState,
        new_info: infoExtractorResult.new_info
      };

      // 8. 流式调用 Manager V3（获取提示词信息用于审计）
      console.log('📍 [ManaSim V3 Stream] Manager 流式输出开始');
      const managerStartTime = Date.now();
      let fullContent = '';
      
      const { stream: managerStream, promptInfo } = await manasimManagerService.prepareV3Stream(
        partner,
        updatedTMIState,
        dialogHistory,
        actualModel,
        posturePatterns,  // 传入场景特化的姿态模式定义
        scenario,  // 传递场景信息以支持所有变量
        userMessage  // 本轮用户发言
      );
      
      for await (const chunk of managerStream) {
        fullContent += chunk;
        yield { type: 'chunk', content: chunk };
      }
      const managerDurationMs = Date.now() - managerStartTime;
      console.log('✅ [ManaSim V3 Stream] Manager 完成，耗时:', managerDurationMs, 'ms');

      // 9. 从 Manager 输出中提取 posture（支持场景特化姿态）
      const validPostures = scenario?.tmip_definition?.posture_patterns?.patterns?.map((p: any) => p.name);
      const { posture: managerPosture, cleanContent } = manasimFacilitatorService.extractPostureFromManagerOutput(fullContent, validPostures);
      console.log('📋 [ManaSim V3 Stream] 从 Manager 输出提取 posture:', managerPosture);
      
      // 更新 fullContent 为去掉 [posture] 标记的内容
      fullContent = cleanContent || fullContent;

      // 10. 使用 Manager 输出的 posture 更新 TMI 状态
      const finalTMIState = manasimFacilitatorService.updateTMIStateV3(
        currentTMIState,
        facilitatorOutput,
        managerPosture,  // 使用 Manager 输出的 posture
        scenario?.tmip_definition?.posture_patterns  // 场景 TMIP 姿态定义
      );

      // 10.5 合并信息提取结果到 history_info
      if (infoExtractorResult.new_info && infoExtractorResult.new_info.length > 0) {
        finalTMIState.history_info = [
          ...finalTMIState.history_info,
          ...infoExtractorResult.new_info
        ];
        console.log('📋 [ManaSim V3 Stream] 合并 history_info:', finalTMIState.history_info);
      }

      // 11. 保存 AI 回复
      const postureToEmotion: Record<string, string> = {
        'polite_wall': '警惕/客气',
        'the_trap': '消极/敷衍',
        'the_haggle': '犹豫/试探',
        'active_ownership': '积极/投入'
      };
      const emotionalState = postureToEmotion[finalTMIState.current_posture.pattern] || '平静';

      // 保存完整的 TMI 状态（新格式，直接存字符串级别）
      const newFormatState = {
        trust: {
          level: finalTMIState.trust.level,  // 直接保存字符串
          reason: finalTMIState.trust.reason
        },
        mindset: {
          level: finalTMIState.mindset.level,
          reason: finalTMIState.mindset.reason
        },
        interest: {
          level: finalTMIState.interest.level,
          reason: finalTMIState.interest.reason
        },
        current_posture: finalTMIState.current_posture,
        history_info: finalTMIState.history_info,
        triggered_behavior: null,
        emotional_state: emotionalState
      };

      await this.saveMessage(
        conversationId,
        'assistant',
        fullContent,  // 保留完整内容（含 [posture]），前端会渲染
        newFormatState as any
      );

      // 12. 更新对话状态
      await this.updateConversationState(conversationId, newFormatState as any);

      // 12.5 记录 Manager V3 Stream 审计日志
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: promptInfo.renderedPrompt,
        userInput: promptInfo.userMessage,  // 本轮用户发言
        aiRawOutput: fullContent,
        aiParsedOutput: fullContent,
        modelUsed: actualModel,
        isParsingSuccessful: fullContent.length > 0,
        responseTimeMs: managerDurationMs,
        callType: 'manasim_manager_v3_stream',
        promptId: promptInfo.id,
        promptName: promptInfo.name,
        // 流式调用构造模拟的 API 请求对象
        apiRequestFull: {
          model: actualModel,
          messages: [
            { role: 'system', content: promptInfo.renderedPrompt },
            { role: 'user', content: promptInfo.userMessage }  // 本轮用户发言
          ],
          stream: true,
          _note: '流式调用请求'
        },
        // 流式调用构造模拟的 API 响应对象
        apiResponseFull: {
          id: `stream-${conversationId}-${Date.now()}`,
          object: 'chat.completion',
          model: actualModel,
          choices: [{
            index: 0,
            message: { role: 'assistant', content: fullContent },
            finish_reason: 'stop'
          }],
          _note: '流式调用，此为重组后的响应'
        }
      });

      console.log('🎉 [ManaSim V3 Stream] 流式回复处理完成');

      // 🔍 13. 意图分类：在 AI 下属回复后判断是否结束（非 Simulator 模式）
      let intentClassification: 'normal' | 'abnormal' | 'ending' = 'normal';
      let intentReason: string = '';
      
      if (!skipSaveUserMessage && fullContent) {
        try {
          // 重新获取完整对话历史（包含 AI 刚说的话）
          const { messages: updatedMessages } = await this.getConversation(conversationId);
          const fullDialogHistory = this.formatDialogHistory(updatedMessages, promptLanguage as 'zh' | 'en');
          
          const intentResult = await manasimIntentService.classifyIntent(
            fullContent,  // 🔥 判断 AI 下属的回复
            fullDialogHistory,
            scenario?.background || '',
            actualModel,
            conversationId,
            promptLanguage as 'zh' | 'en'  // 🔥 传递语言设置
          );
          
          intentClassification = intentResult.classification;
          intentReason = intentResult.reason;
          console.log(`🔍 [ManaSim V3 Stream] 意图分类（AI下属回复）: ${intentClassification} (${intentReason})`);
        } catch (intentError) {
          console.error('[ManaSim V3 Stream] 意图分类失败，默认继续:', intentError);
        }
      }

      // yield 完成事件（使用最终的 TMI 状态，包含意图分类结果）
      const doneEvent: any = {
        type: 'done',
        facilitator_output: { ...facilitatorOutput, posture: managerPosture },
        updated_tmi_state: finalTMIState,
        model_used: actualModel,
        intent_classification: intentClassification,
        intent_reason: intentReason,
      };
      if (userMessageId) {
        doneEvent.user_message_id = userMessageId;  // 🔥 用于前端触发点评
      }
      yield doneEvent;
    } catch (error) {
      console.error('[ManaSim V3 Stream] 处理失败:', error);
      yield {
        type: 'error',
        message: error instanceof Error ? error.message : '处理失败'
      };
    }
  }

  // =====================================================
  // 数值式 TMI 流式处理方法
  // =====================================================

  /**
   * 数值式 TMI 模式 - 流式处理消息
   */
  private async *streamMessageV3Numeric(
    conversationId: string,
    userMessage: string,
    model: string | undefined,
    historyInfo: string[],
    conversation: ManasimConversation,
    messages: ManasimMessage[],
    scenario: any,
    partner: any,
    skipSaveUserMessage: boolean = false,  // Simulator 模式下跳过保存
    promptLanguage: 'zh' | 'en' = 'zh'  // 🔥 提示词语言
  ): AsyncGenerator<{
    type: 'intent_classified' | 'facilitator_done' | 'chunk' | 'info_extracted' | 'done' | 'error';
    content?: string;
    facilitator_output?: any;
    updated_tmi_state?: any;
    new_info?: string[];
    model_used?: string;
    message?: string;
    user_message_id?: string;  // 🔥 用于前端触发点评
    // 意图分类相关
    intent_classification?: 'normal' | 'abnormal' | 'ending';
    intent_reason?: string;
  }> {
    console.log(`📊 [ManaSim Numeric Stream] 开始数值式 TMI 流式处理, 语言: ${promptLanguage}`);

    try {
      // 1. 保存用户消息（Simulator 模式下跳过）
      let userMessageId: string | undefined;
      if (!skipSaveUserMessage) {
        userMessageId = await this.saveMessage(conversationId, 'user', userMessage);
      }

      // 2. 获取模型配置
      const actualModel = model || await systemSettingsService.getDefaultModel();

      // 3. 格式化对话历史（🔥 传递语言设置）
      const allMessages = [...messages, { role: 'user' as const, content: userMessage }];
      const dialogHistory = this.formatDialogHistory(allMessages, promptLanguage);

      // 4. 获取数值式 TMI 状态：从对话历史恢复或使用初始状态
      // 🔥 修复：Simulator 模式下 role='simulator' 代替了 role='user'
      const hasUserMessages = messages.some(m => m.role === 'user' || m.role === 'simulator');
      const numericTmiDefinition: NumericTMIDefinition = scenario.numeric_tmi_definition;
      let currentNumericTMIState: NumericTMIState;
      let lastRoundReasons: { trust_reason: string; mindset_reason: string; interest_reason: string } | undefined;

      if (hasUserMessages && conversation.cognitive_state) {
        // 从对话的 cognitive_state 恢复数值式 TMI 状态
        console.log('📋 [ManaSim Numeric Stream] 从历史状态恢复数值式 TMI');
        const cogState = conversation.cognitive_state as any;
        currentNumericTMIState = {
          trust: cogState.trust?.score ?? numericTmiDefinition.trust.initial_score,
          mindset: cogState.mindset?.score ?? numericTmiDefinition.mindset.initial_score,
          interest: cogState.interest?.score ?? numericTmiDefinition.interest.initial_score
        };
        // 🔥 同时恢复上一轮的 reason
        lastRoundReasons = {
          trust_reason: cogState.trust?.reason || '',
          mindset_reason: cogState.mindset?.reason || '',
          interest_reason: cogState.interest?.reason || ''
        };
        console.log('📋 [ManaSim Numeric Stream] 恢复的状态:', currentNumericTMIState);
        console.log('📋 [ManaSim Numeric Stream] 上一轮 reason:', lastRoundReasons);
      } else {
        // 首次对话：使用初始分值
        console.log('📋 [ManaSim Numeric Stream] 使用初始数值式 TMI 状态');
        currentNumericTMIState = {
          trust: numericTmiDefinition.trust.initial_score,
          mindset: numericTmiDefinition.mindset.initial_score,
          interest: numericTmiDefinition.interest.initial_score
        };
        // 首次对话没有上一轮 reason
        lastRoundReasons = undefined;
      }

      // 5. 并行调用：数值式 TMI 更新 + 信息提取 + Nudger
      console.log(`📍 [ManaSim Numeric Stream] Facilitator 阶段开始, 语言: ${promptLanguage}`);
      const facilitatorStartTime = Date.now();
      const [numericFacilitatorResult, infoExtractorResult, nudgerResult] = await Promise.all([
        manasimFacilitatorService.runNumericTMIBehaviorDriver(
          dialogHistory,
          userMessage,
          currentNumericTMIState,
          numericTmiDefinition,
          actualModel,
          conversationId,
          partner,
          scenario,
          lastRoundReasons,  // 🔥 传入上一轮 TMI 变化原因
          promptLanguage     // 🔥 传入提示词语言
        ),
        manasimFacilitatorService.runInfoExtractorDirect(
          dialogHistory,
          historyInfo,
          actualModel,
          conversationId,
          promptLanguage     // 🔥 传入提示词语言
        ),
        manasimFacilitatorService.runNudger(
          dialogHistory,
          userMessage,
          currentNumericTMIState,
          numericTmiDefinition,
          actualModel,
          conversationId,
          partner,
          scenario,
          promptLanguage
        )
      ]);
      const facilitatorMs = Date.now() - facilitatorStartTime;
      console.log('✅ [ManaSim Numeric Stream] Facilitator 完成，耗时:', facilitatorMs, 'ms');
      console.log('📋 [ManaSim Numeric Stream] TMI 更新结果:', numericFacilitatorResult.output.tmi_update);
      console.log('📋 [ManaSim Numeric Stream] Nudger 结果:', nudgerResult.output.has_issue ? '检测到问题' : '无问题', `(${nudgerResult.durationMs}ms)`);

      // 6. 获取更新后的数值式 TMI 状态
      const updatedNumericTMIState = numericFacilitatorResult.output.new_tmi_state;

      // yield Facilitator 完成事件（含 nudger 结果）
      yield {
        type: 'facilitator_done',
        facilitator_output: {
          tmi_behavior_driver: numericFacilitatorResult.output,
          nudger: nudgerResult.output,
          timing: { total_ms: facilitatorMs }
        },
        updated_tmi_state: updatedNumericTMIState,
        new_info: infoExtractorResult.new_info
      };

      // 7. 流式调用数值式 Manager（获取提示词信息用于审计）
      console.log('📍 [ManaSim Numeric Stream] Manager 流式输出开始');
      const managerStartTime = Date.now();
      let fullContent = '';

      // 🔥 计算累积后的完整 reason（历史 + 本轮，用分号分隔）
      const appendReason = (prev: string | undefined, curr: string | undefined): string => {
        if (!curr) return prev || '';
        if (!prev) return curr;
        return prev + '；' + curr;
      };
      
      const accumulatedReasons = {
        trust_reason: appendReason(lastRoundReasons?.trust_reason, numericFacilitatorResult.output.tmi_update.trust.reason),
        mindset_reason: appendReason(lastRoundReasons?.mindset_reason, numericFacilitatorResult.output.tmi_update.mindset.reason),
        interest_reason: appendReason(lastRoundReasons?.interest_reason, numericFacilitatorResult.output.tmi_update.interest.reason)
      };

      // Nudger 提醒：仅当检测到问题时注入
      const nudgerReminder = nudgerResult.output.has_issue ? nudgerResult.output.reminder : '';

      const { stream: managerStream, getUsage, promptInfo } = await manasimManagerService.prepareNumericStream(
        partner,
        updatedNumericTMIState,
        numericTmiDefinition,
        dialogHistory,
        actualModel,
        scenario,
        userMessage,  // 传入本轮用户发言
        accumulatedReasons,   // 🔥 传入累积后的完整 reason（历史 + 本轮）
        promptLanguage,       // 🔥 传入提示词语言
        nudgerReminder        // 🔥 Nudger 提醒
      );

      for await (const chunk of managerStream) {
        fullContent += chunk;
        yield { type: 'chunk', content: chunk };
      }
      const managerDurationMs = Date.now() - managerStartTime;
      const managerUsage = getUsage();  // 🔥 获取 token 统计
      console.log('✅ [ManaSim Numeric Stream] Manager 完成，耗时:', managerDurationMs, 'ms, tokens:', managerUsage.totalTokens);

      // 8. 合并信息提取结果到 history_info
      const updatedHistoryInfo = [
        ...historyInfo,
        ...(infoExtractorResult.new_info || [])
      ];

      // 9. 保存 AI 回复 - 使用数值式格式（使用已计算好的累积 reason）
      const newFormatState = {
        trust: {
          score: updatedNumericTMIState.trust,
          reason: accumulatedReasons.trust_reason
        },
        mindset: {
          score: updatedNumericTMIState.mindset,
          reason: accumulatedReasons.mindset_reason
        },
        interest: {
          score: updatedNumericTMIState.interest,
          reason: accumulatedReasons.interest_reason
        },
        history_info: updatedHistoryInfo,
        tmi_mode: 'numeric' as const
      };

      // 构建 facilitator_output 用于保存（包含当轮 TMI 更新信息 + nudger 结果）
      const facilitatorOutputForSave = {
        tmi_behavior_driver: numericFacilitatorResult.output,
        info_extractor: { new_info: infoExtractorResult.new_info || [] },
        nudger: nudgerResult.output,
        timing: { total_ms: facilitatorMs }
      };

      await this.saveMessage(
        conversationId,
        'assistant',
        fullContent,
        newFormatState as any,
        facilitatorOutputForSave  // 🔥 传递 facilitator_output
      );

      // 10. 更新对话状态
      await this.updateConversationState(conversationId, newFormatState as any);

      // 11. 记录 Manager Numeric Stream 审计日志（使用实际渲染的提示词）
      await auditService.logAIInteraction({
        conversationId,
        systemPrompt: promptInfo.renderedPrompt,  // 🔥 使用实际渲染的提示词
        userInput: userMessage,
        aiRawOutput: fullContent,
        aiParsedOutput: fullContent,
        modelUsed: actualModel,
        isParsingSuccessful: fullContent.length > 0,
        promptTokens: managerUsage.promptTokens,      // 🔥 token 统计
        completionTokens: managerUsage.completionTokens,
        totalTokens: managerUsage.totalTokens,
        responseTimeMs: managerDurationMs,
        callType: 'manasim_manager_numeric_stream',
        promptId: promptInfo.id,
        promptName: promptInfo.name,
        apiRequestFull: {
          model: actualModel,
          messages: [
            { role: 'system', content: promptInfo.renderedPrompt },  // 🔥 使用实际渲染的提示词
            { role: 'user', content: promptInfo.userMessage }
          ],
          stream: true,
          stream_options: { include_usage: true },  // 🔥 标注启用了 usage
          _note: '数值式流式调用请求'
        },
        apiResponseFull: {
          id: `numeric-stream-${conversationId}-${Date.now()}`,
          object: 'chat.completion',
          model: actualModel,
          choices: [{ index: 0, message: { role: 'assistant', content: fullContent }, finish_reason: 'stop' }],
          usage: managerUsage,  // 🔥 token 统计
          _note: '数值式流式调用，此为重组后的响应'
        }
      });

      console.log('🎉 [ManaSim Numeric Stream] 数值式流式回复处理完成');

      // 🔍 12. 意图分类：在 AI 下属回复后判断是否结束（非 Simulator 模式）
      let intentClassification: 'normal' | 'abnormal' | 'ending' = 'normal';
      let intentReason: string = '';
      
      if (!skipSaveUserMessage && fullContent) {
        try {
          // 重新获取完整对话历史（包含 AI 刚说的话）
          const { messages: updatedMessages } = await this.getConversation(conversationId);
          const fullDialogHistory = this.formatDialogHistory(updatedMessages, promptLanguage);
          
          const intentResult = await manasimIntentService.classifyIntent(
            fullContent,  // 🔥 判断 AI 下属的回复
            fullDialogHistory,
            scenario?.background || '',
            actualModel,
            conversationId,
            promptLanguage as 'zh' | 'en'  // 🔥 传递语言设置
          );
          
          intentClassification = intentResult.classification;
          intentReason = intentResult.reason;
          console.log(`🔍 [ManaSim Numeric Stream] 意图分类（AI下属回复）: ${intentClassification} (${intentReason})`);
        } catch (intentError) {
          console.error('[ManaSim Numeric Stream] 意图分类失败，默认继续:', intentError);
        }
      }

      // yield 完成事件（包含意图分类结果）
      const doneEvent: any = {
        type: 'done',
        facilitator_output: numericFacilitatorResult.output,
        updated_tmi_state: updatedNumericTMIState,
        model_used: actualModel,
        intent_classification: intentClassification,
        intent_reason: intentReason,
      };
      if (userMessageId) {
        doneEvent.user_message_id = userMessageId;  // 🔥 用于前端触发点评
      }
      yield doneEvent;
    } catch (error) {
      console.error('[ManaSim Numeric Stream] 处理失败:', error);
      yield {
        type: 'error',
        message: error instanceof Error ? error.message : '处理失败'
      };
    }
  }

  // =====================================================
  // 🔥 Eval 专用：非流式处理方法（性能优化）
  // =====================================================

  /**
   * 数值式 TMI 模式 - 非流式处理消息（Eval 专用，性能更好）
   * 
   * 与流式版本的区别：
   * - 使用非流式 API 调用，避免流式传输的额外开销
   * - 返回完整结果，而不是逐个 yield
   * - 用于 Eval 场景，不需要实时显示
   */
  async processMessageV3NumericNonStreaming(
    conversationId: string,
    userMessage: string,
    model: string | undefined,
    historyInfo: string[] = [],
    skipSaveUserMessage: boolean = false,
    promptLanguage: 'zh' | 'en' = 'zh'  // 🔥 提示词语言
  ): Promise<{
    success: boolean;
    content?: string;
    facilitator_output?: any;
    updated_tmi_state?: any;
    new_info?: string[];
    model_used?: string;
    error?: string;
  }> {
    console.log(`📊 [ManaSim Numeric NonStream] 开始数值式 TMI 非流式处理 (Eval 优化), 语言: ${promptLanguage}`);

    try {
      // 1. 获取对话信息
      const { conversation, messages } = await this.getConversation(conversationId);
      const { scenario, partner } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

      if (!scenario || !partner) {
        throw new Error('场景或角色信息不存在');
      }

      // 2. 保存用户消息（Simulator 模式下跳过）
      if (!skipSaveUserMessage) {
        await this.saveMessage(conversationId, 'user', userMessage);
      }

      // 3. 获取模型配置
      const actualModel = model || await systemSettingsService.getDefaultModel();

      // 4. 格式化对话历史（🔥 传递语言设置）
      const allMessages = [...messages, { role: 'user' as const, content: userMessage }];
      const dialogHistory = this.formatDialogHistory(allMessages, promptLanguage);

      // 5. 获取数值式 TMI 状态
      const hasUserMessages = messages.some(m => m.role === 'user' || m.role === 'simulator');
      const numericTmiDefinition = scenario.numeric_tmi_definition;
      if (!numericTmiDefinition) {
        throw new Error('场景缺少数值式 TMI 定义');
      }
      let currentNumericTMIState: NumericTMIState;
      let lastRoundReasons: { trust_reason: string; mindset_reason: string; interest_reason: string } | undefined;

      if (hasUserMessages && conversation.cognitive_state) {
        const cogState = conversation.cognitive_state as any;
        currentNumericTMIState = {
          trust: cogState.trust?.score ?? numericTmiDefinition.trust.initial_score,
          mindset: cogState.mindset?.score ?? numericTmiDefinition.mindset.initial_score,
          interest: cogState.interest?.score ?? numericTmiDefinition.interest.initial_score
        };
        lastRoundReasons = {
          trust_reason: cogState.trust?.reason || '',
          mindset_reason: cogState.mindset?.reason || '',
          interest_reason: cogState.interest?.reason || ''
        };
      } else {
        currentNumericTMIState = {
          trust: numericTmiDefinition.trust.initial_score,
          mindset: numericTmiDefinition.mindset.initial_score,
          interest: numericTmiDefinition.interest.initial_score
        };
        lastRoundReasons = undefined;
      }

      // 6. 并行调用：数值式 TMI 更新 + 信息提取 + Nudger
      console.log(`📍 [ManaSim Numeric NonStream] Facilitator 阶段开始, 语言: ${promptLanguage}`);
      const facilitatorStartTime = Date.now();
      const [numericFacilitatorResult, infoExtractorResult, nudgerResult] = await Promise.all([
        manasimFacilitatorService.runNumericTMIBehaviorDriver(
          dialogHistory,
          userMessage,
          currentNumericTMIState,
          numericTmiDefinition,
          actualModel,
          conversationId,
          partner,
          scenario,
          lastRoundReasons,
          promptLanguage     // 🔥 传入提示词语言
        ),
        manasimFacilitatorService.runInfoExtractorDirect(
          dialogHistory,
          historyInfo,
          actualModel,
          conversationId,
          promptLanguage     // 🔥 传入提示词语言
        ),
        manasimFacilitatorService.runNudger(
          dialogHistory,
          userMessage,
          currentNumericTMIState,
          numericTmiDefinition,
          actualModel,
          conversationId,
          partner,
          scenario,
          promptLanguage
        )
      ]);
      const facilitatorMs = Date.now() - facilitatorStartTime;
      console.log('✅ [ManaSim Numeric NonStream] Facilitator 完成，耗时:', facilitatorMs, 'ms');
      console.log('📋 [ManaSim Numeric NonStream] Nudger 结果:', nudgerResult.output.has_issue ? '检测到问题' : '无问题', `(${nudgerResult.durationMs}ms)`);

      // 7. 获取更新后的数值式 TMI 状态
      const updatedNumericTMIState = numericFacilitatorResult.output.new_tmi_state;

      // 8. 🔥 非流式调用数值式 Manager（关键优化点）
      console.log('📍 [ManaSim Numeric NonStream] Manager 非流式调用开始');

      // 计算累积后的完整 reason
      const appendReason = (prev: string | undefined, curr: string | undefined): string => {
        if (!curr) return prev || '';
        if (!prev) return curr;
        return prev + '；' + curr;
      };
      
      const accumulatedReasons = {
        trust_reason: appendReason(lastRoundReasons?.trust_reason, numericFacilitatorResult.output.tmi_update.trust.reason),
        mindset_reason: appendReason(lastRoundReasons?.mindset_reason, numericFacilitatorResult.output.tmi_update.mindset.reason),
        interest_reason: appendReason(lastRoundReasons?.interest_reason, numericFacilitatorResult.output.tmi_update.interest.reason)
      };

      // Nudger 提醒：仅当检测到问题时注入
      const nudgerReminder = nudgerResult.output.has_issue ? nudgerResult.output.reminder : '';

      // 🔥 使用非流式方法调用 Manager
      const managerResult = await manasimManagerService.generateReplyNumericWithReasons(
        partner,
        updatedNumericTMIState,
        numericTmiDefinition,
        dialogHistory,
        actualModel,
        conversationId,
        scenario,
        userMessage,
        accumulatedReasons,
        promptLanguage,  // 🔥 传入提示词语言
        nudgerReminder   // 🔥 Nudger 提醒
      );

      const fullContent = managerResult.output.content;
      console.log('✅ [ManaSim Numeric NonStream] Manager 完成，耗时:', managerResult.durationMs, 'ms');

      // 9. 合并信息提取结果
      const updatedHistoryInfo = [
        ...historyInfo,
        ...(infoExtractorResult.new_info || [])
      ];

      // 10. 保存 AI 回复
      const newFormatState = {
        trust: {
          score: updatedNumericTMIState.trust,
          reason: accumulatedReasons.trust_reason
        },
        mindset: {
          score: updatedNumericTMIState.mindset,
          reason: accumulatedReasons.mindset_reason
        },
        interest: {
          score: updatedNumericTMIState.interest,
          reason: accumulatedReasons.interest_reason
        },
        history_info: updatedHistoryInfo,
        tmi_mode: 'numeric' as const
      };

      const facilitatorOutputForSave = {
        tmi_behavior_driver: numericFacilitatorResult.output,
        info_extractor: { new_info: infoExtractorResult.new_info || [] },
        nudger: nudgerResult.output,
        timing: { total_ms: facilitatorMs }
      };

      await this.saveMessage(
        conversationId,
        'assistant',
        fullContent,
        newFormatState as any,
        facilitatorOutputForSave
      );

      // 11. 更新对话状态
      await this.updateConversationState(conversationId, newFormatState as any);

      console.log('🎉 [ManaSim Numeric NonStream] 非流式处理完成');

      return {
        success: true,
        content: fullContent,
        facilitator_output: facilitatorOutputForSave,
        updated_tmi_state: updatedNumericTMIState,
        new_info: infoExtractorResult.new_info,
        model_used: actualModel
      };
    } catch (error) {
      console.error('[ManaSim Numeric NonStream] 处理失败:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '处理失败'
      };
    }
  }
}

export const manasimConversationService = new ManasimConversationService();



