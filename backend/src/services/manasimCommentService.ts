/**
 * ManaSim 消息点评服务
 * 
 * 负责对学员每句话进行实时点评
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  ManasimMessageComment,
  ManasimMessageCommentRow,
  ManasimMessage,
} from '../types/manasim';
import { manasimPromptService } from './manasimPromptService';
import { manasimConversationService } from './manasimConversationService';
import { manasimScenarioService } from './manasimScenarioService';
import { openaiService } from './openaiService';
import { systemSettingsService } from './systemSettingsService';
import { auditService } from './auditService';

class ManasimCommentService {
  /**
   * 生成消息点评
   * 
   * @param messageId 学员消息ID
   * @param conversationId 对话ID
   * @param model 可选，使用的模型
   * @returns 生成的点评
   */
  async generateComment(
    messageId: string,
    conversationId: string,
    model?: string
  ): Promise<ManasimMessageComment> {
    // 1. 获取对话信息和消息
    const { conversation, messages } = await manasimConversationService.getConversation(conversationId);

    // 2. 获取场景信息
    const { scenario } = await manasimScenarioService.getScenarioById(conversation.scenario_id);

    // 3. 找到当前消息
    const currentMessage = messages.find((m: ManasimMessage) => m.id === messageId);
    if (!currentMessage) {
      throw new Error(`消息不存在: ${messageId}`);
    }

    // 4. 构建对话历史（不包括当前消息）
    const messageIndex = messages.findIndex((m: ManasimMessage) => m.id === messageId);
    const historyMessages = messages.slice(0, messageIndex);
    const dialogHistory = historyMessages.length > 0 
      ? historyMessages.map((m: ManasimMessage) => {
          const role = m.role === 'user' || m.role === 'simulator' ? '学员' : '下属';
          return `${role}: ${m.content}`;
        }).join('\n')
      : '（这是第一轮对话）';

    // 6. 获取并渲染提示词
    const prompt = await manasimPromptService.getPromptByType('message_comment');
    const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
      scenario_background: scenario.background || '',
      key_points: scenario.key_points || '',
      dialog_history: dialogHistory,
      current_message: currentMessage.content,
    });

    // 7. 调用 AI 生成点评
    const actualModel = model || await systemSettingsService.getDefaultModel();
    console.log('[ManaSim Comment] 生成点评，使用模型:', actualModel);
    const startTime = Date.now();

    const client = openaiService.getClient(actualModel);
    const request = {
      model: actualModel,
      messages: [
        { role: 'user' as const, content: renderedPrompt }
      ],
      temperature: 0.7,
      max_tokens: 300, // 点评简短，限制 token
    };
    
    const completion = await client.chat.completions.create(request);
    const commentText = completion.choices[0]?.message?.content?.trim() || '';
    const durationMs = Date.now() - startTime;

    console.log('[ManaSim Comment] 点评生成完成，耗时:', durationMs, 'ms');

    // 8. 保存点评
    const commentId = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_message_comments 
       (id, message_id, conversation_id, comment, model_used, prompt_tokens, completion_tokens, duration_ms, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        commentId,
        messageId,
        conversationId,
        commentText,
        actualModel,
        completion.usage?.prompt_tokens || 0,
        completion.usage?.completion_tokens || 0,
        durationMs,
        now,
        now,
      ]
    );

    // 9. 记录审计日志
    await auditService.logAIInteraction({
      systemPrompt: renderedPrompt,
      userInput: currentMessage.content,
      aiRawOutput: commentText,
      aiParsedOutput: commentText,
      modelUsed: actualModel,
      isParsingSuccessful: true,
      promptTokens: completion.usage?.prompt_tokens || 0,
      completionTokens: completion.usage?.completion_tokens || 0,
      totalTokens: completion.usage?.total_tokens || 0,
      responseTimeMs: durationMs,
      callType: 'manasim_message_comment',
      promptId: prompt.id,
      promptName: prompt.name,
      apiRequestFull: request,
      apiResponseFull: completion,
    });

    return {
      id: commentId,
      message_id: messageId,
      conversation_id: conversationId,
      comment: commentText,
      model_used: actualModel,
      prompt_tokens: completion.usage?.prompt_tokens || 0,
      completion_tokens: completion.usage?.completion_tokens || 0,
      duration_ms: durationMs,
      created_at: new Date(now),
      updated_at: new Date(now),
    };
  }

  /**
   * 重新生成点评（覆盖现有）
   */
  async regenerateComment(
    messageId: string,
    conversationId: string,
    model?: string
  ): Promise<ManasimMessageComment> {
    // 删除现有点评
    await db.run('DELETE FROM manasim_message_comments WHERE message_id = ?', [messageId]);
    
    // 重新生成
    return this.generateComment(messageId, conversationId, model);
  }

  /**
   * 获取单条消息的点评
   */
  async getCommentByMessageId(messageId: string): Promise<ManasimMessageComment | null> {
    const row = await db.get<ManasimMessageCommentRow>(
      'SELECT * FROM manasim_message_comments WHERE message_id = ?',
      [messageId]
    );
    return row ? this.mapRowToComment(row) : null;
  }

  /**
   * 批量获取多条消息的点评
   */
  async getCommentsByMessageIds(messageIds: string[]): Promise<ManasimMessageComment[]> {
    if (messageIds.length === 0) return [];

    const placeholders = messageIds.map(() => '?').join(',');
    const rows = await db.all<ManasimMessageCommentRow>(
      `SELECT * FROM manasim_message_comments WHERE message_id IN (${placeholders})`,
      messageIds
    );
    return rows.map(this.mapRowToComment);
  }

  /**
   * 获取对话的所有点评
   */
  async getCommentsByConversationId(conversationId: string): Promise<ManasimMessageComment[]> {
    const rows = await db.all<ManasimMessageCommentRow>(
      'SELECT * FROM manasim_message_comments WHERE conversation_id = ? ORDER BY created_at ASC',
      [conversationId]
    );
    return rows.map(this.mapRowToComment);
  }

  private mapRowToComment(row: ManasimMessageCommentRow): ManasimMessageComment {
    return {
      id: row.id,
      message_id: row.message_id,
      conversation_id: row.conversation_id,
      comment: row.comment,
      model_used: row.model_used,
      prompt_tokens: row.prompt_tokens,
      completion_tokens: row.completion_tokens,
      duration_ms: row.duration_ms,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
    };
  }
}

export const manasimCommentService = new ManasimCommentService();

