import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { AIAuditLog, AIAuditLogRow } from '../types';

const LIST_COLUMNS = `
  id, conversation_id, model_used, call_type, prompt_id, prompt_name,
  is_parsing_successful, retry_count,
  prompt_tokens, completion_tokens, total_tokens, response_time_ms,
  user_input, created_at
`;

class AuditService {
  /**
   * 记录AI交互审计日志
   */
  async logAIInteraction(data: {
    conversationId?: string | undefined;
    userMessageId?: string | undefined;
    aiMessageId?: string | undefined;
    systemPrompt: string;              // 简化版标签，用于快速查看
    userInput: string;                 // 简化版描述，用于快速查看
    aiRawOutput: string;               // AI返回的文本内容
    aiParsedOutput?: string | undefined;
    modelUsed: string;
    isParsingSuccessful: boolean;
    parsingError?: string | undefined;
    retryCount?: number;
    
    // 新增字段：完整的API信息
    apiRequestFull?: any;              // 完整的API请求对象
    apiResponseFull?: any;             // 完整的API响应对象
    promptTokens?: number;             // prompt使用的token数
    completionTokens?: number;         // completion使用的token数
    totalTokens?: number;              // 总token数
    responseTimeMs?: number;           // 响应时间（毫秒）
    callType?: string;                 // 调用类型标签
    
    // 提示词追踪字段
    promptId?: string | undefined;     // 提示词ID
    promptName?: string | undefined;   // 提示词名称
  }): Promise<string> {
    const id = uuidv4();
    
    await db.run(
      `INSERT INTO ai_audit_logs (
        id, conversation_id, user_message_id, ai_message_id,
        system_prompt, user_input, ai_raw_output, ai_parsed_output,
        model_used, is_parsing_successful, parsing_error, retry_count,
        api_request_full, api_response_full,
        prompt_tokens, completion_tokens, total_tokens,
        response_time_ms, call_type,
        prompt_id, prompt_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.conversationId || null,
        data.userMessageId || null,
        data.aiMessageId || null,
        data.systemPrompt,
        data.userInput,
        data.aiRawOutput,
        data.aiParsedOutput || null,
        data.modelUsed,
        data.isParsingSuccessful ? 1 : 0,
        data.parsingError || null,
        data.retryCount || 0,
        // 新字段：如果提供了对象，序列化为JSON字符串
        data.apiRequestFull ? JSON.stringify(data.apiRequestFull) : null,
        data.apiResponseFull ? JSON.stringify(data.apiResponseFull) : null,
        data.promptTokens || 0,
        data.completionTokens || 0,
        data.totalTokens || 0,
        data.responseTimeMs || 0,
        data.callType || null,
        // 提示词追踪字段
        data.promptId || null,
        data.promptName || null
      ]
    );

    return id;
  }

  /**
   * 获取审计日志列表（轻量字段 + 服务端分页）
   */
  async getAllAuditLogs(options: {
    page?: number;
    pageSize?: number;
    callType?: string;
  } = {}): Promise<{ data: AIAuditLog[]; total: number; page: number; pageSize: number }> {
    const page = Math.max(1, options.page || 1);
    const pageSize = Math.min(100, Math.max(1, options.pageSize || 20));
    const offset = (page - 1) * pageSize;

    let whereClause = '';
    const params: any[] = [];
    if (options.callType) {
      whereClause = 'WHERE call_type = ?';
      params.push(options.callType);
    }

    const countRow = await db.get<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM ai_audit_logs ${whereClause}`,
      params
    );
    const total = countRow?.cnt || 0;

    const rows = await db.all<AIAuditLogRow>(
      `SELECT ${LIST_COLUMNS} FROM ai_audit_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    return { data: rows.map(this.mapRowToAuditLog), total, page, pageSize };
  }

  /**
   * 根据对话ID获取审计日志
   */
  async getAuditLogsByConversation(conversationId: string): Promise<AIAuditLog[]> {
    const rows = await db.all<AIAuditLogRow>(
      `SELECT * FROM ai_audit_logs WHERE conversation_id = ? ORDER BY created_at DESC`,
      [conversationId]
    );

    return rows.map(this.mapRowToAuditLog);
  }

  /**
   * 获取解析失败的审计日志（轻量 + 分页）
   */
  async getFailedParsingLogs(options: {
    page?: number;
    pageSize?: number;
  } = {}): Promise<{ data: AIAuditLog[]; total: number; page: number; pageSize: number }> {
    const page = Math.max(1, options.page || 1);
    const pageSize = Math.min(100, Math.max(1, options.pageSize || 20));
    const offset = (page - 1) * pageSize;

    const countRow = await db.get<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM ai_audit_logs WHERE is_parsing_successful = 0`
    );
    const total = countRow?.cnt || 0;

    const rows = await db.all<AIAuditLogRow>(
      `SELECT ${LIST_COLUMNS} FROM ai_audit_logs WHERE is_parsing_successful = 0 ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [pageSize, offset]
    );

    return { data: rows.map(this.mapRowToAuditLog), total, page, pageSize };
  }

  /**
   * 按 ID 获取单条审计日志完整详情
   */
  async getAuditLogById(id: string): Promise<AIAuditLog | null> {
    const row = await db.get<AIAuditLogRow>(
      `SELECT * FROM ai_audit_logs WHERE id = ?`,
      [id]
    );
    return row ? this.mapRowToAuditLog(row) : null;
  }

  /**
   * 清理旧的审计日志（保留最近1000条）
   */
  async cleanupOldLogs(): Promise<void> {
    await db.run(`
      DELETE FROM ai_audit_logs 
      WHERE id NOT IN (
        SELECT id FROM ai_audit_logs 
        ORDER BY created_at DESC 
        LIMIT 1000
      )
    `);
  }

  /**
   * 将数据库行映射为审计日志对象
   */
  private mapRowToAuditLog(row: AIAuditLogRow): AIAuditLog {
    return {
      id: row.id,
      conversation_id: row.conversation_id,
      user_message_id: row.user_message_id,
      ai_message_id: row.ai_message_id,
      system_prompt: row.system_prompt,
      user_input: row.user_input,
      ai_raw_output: row.ai_raw_output,
      ai_parsed_output: row.ai_parsed_output,
      model_used: row.model_used,
      is_parsing_successful: row.is_parsing_successful === 1,
      parsing_error: row.parsing_error || null,
      retry_count: row.retry_count,
      
      // 新字段
      api_request_full: row.api_request_full || null,
      api_response_full: row.api_response_full || null,
      prompt_tokens: row.prompt_tokens || 0,
      completion_tokens: row.completion_tokens || 0,
      total_tokens: row.total_tokens || 0,
      response_time_ms: row.response_time_ms || 0,
      call_type: row.call_type || null,
      
      // 提示词追踪字段
      prompt_id: row.prompt_id || null,
      prompt_name: row.prompt_name || null,
      
      created_at: new Date(row.created_at)
    };
  }
}

export const auditService = new AuditService();
