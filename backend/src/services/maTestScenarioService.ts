/**
 * MA 测试场景服务（残局）
 * 负责 Multi-Agent 残局的创建、查询、更新、删除、加载等操作
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  MATestScenario,
  MATestScenarioRow,
  MAConversationSnapshot,
  CreateMATestScenarioRequest,
  UpdateMATestScenarioRequest
} from '../types/ma';
import { NotFoundError, ValidationError } from '../middleware/errorHandler';

class MATestScenarioService {
  
  /**
   * 创建 MA 对话快照
   */
  async createSnapshot(conversationId: string): Promise<MAConversationSnapshot> {
    // 1. 获取对话信息
    const conversation = await db.get<any>(
      `SELECT c.*, s.id as scene_id, s.name as scene_name, s.role_info, 
              s.script_info, s.ending_sign, s.visit_goal, s.time as scene_time
       FROM conversations c
       LEFT JOIN scenes s ON c.task_id = s.id
       WHERE c.id = ?`,
      [conversationId]
    );
    
    if (!conversation) {
      throw new NotFoundError('对话不存在', { conversationId });
    }
    
    // 2. 获取消息列表
    const messages = await db.all<any>(
      `SELECT id, role, content, timestamp, parsed_info, psychological_state
       FROM messages 
       WHERE conversation_id = ? 
       ORDER BY timestamp ASC`,
      [conversationId]
    );
    
    if (messages.length === 0) {
      throw new ValidationError('不能保存空对话为残局');
    }
    
    // 3. 残局保存逻辑：删除最后一轮对话（AI 回复 + 用户消息），回退到上一轮结束的状态
    let snapshotMessages = [...messages];
    let psychologicalState = conversation.psychological_state 
      ? JSON.parse(conversation.psychological_state) 
      : null;
    
    // 3.1 如果最后一条是 AI 消息，先删除它
    const lastMsg = snapshotMessages[snapshotMessages.length - 1];
    if (lastMsg && lastMsg.role === 'assistant') {
      console.log('📸 [MA残局保存] 步骤1: 删除最后一条AI回复');
      snapshotMessages.pop();
    }
    
    // 3.2 如果现在最后一条是用户消息，也删除它（删除整轮对话）
    const newLastMsg = snapshotMessages[snapshotMessages.length - 1];
    if (newLastMsg && newLastMsg.role === 'user') {
      console.log('📸 [MA残局保存] 步骤2: 删除最后一条用户消息');
      snapshotMessages.pop();
    }
    
    // 3.3 验证还有剩余消息
    if (snapshotMessages.length === 0) {
      throw new ValidationError('删除最后一轮对话后没有剩余消息，无法创建残局（至少需要完成一轮对话）');
    }
    
    // 3.4 回退心理状态到最后一条 AI 消息
    const lastRemainingAIMsg = [...snapshotMessages]
      .reverse()
      .find(m => m.role === 'assistant');
    
    if (lastRemainingAIMsg?.psychological_state) {
      try {
        psychologicalState = JSON.parse(lastRemainingAIMsg.psychological_state);
        console.log('✅ [MA残局保存] 心理状态已回退到消息:', lastRemainingAIMsg.id);
      } catch (e) {
        console.error('❌ [MA残局保存] 解析心理状态失败:', e);
      }
    }
    
    console.log(`📸 [MA残局保存] 完成：原消息 ${messages.length} 条 → 残局 ${snapshotMessages.length} 条`);
    
    // 4. 构建快照
    const lastMessage = snapshotMessages[snapshotMessages.length - 1];
    const snapshot: MAConversationSnapshot = {
      conversation_id: conversationId,
      conversation_name: conversation.name,
      
      scene: {
        id: conversation.scene_id,
        name: conversation.scene_name,
        roleName: conversation.role_name,
        roleInfo: conversation.role_info,
        scriptInfo: conversation.script_info ? JSON.parse(conversation.script_info) : null,
        endingSign: conversation.ending_sign,
        visitGoal: conversation.visit_goal,
        time: conversation.scene_time
      },
      
      messages: snapshotMessages.map(m => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        parsed_info: m.parsed_info,
        psychological_state: m.psychological_state
      })),
      
      current_psychological_state: psychologicalState,
      
      conversation_model: conversation.model || 'qwen-plus',
      
      snapshot_at: new Date().toISOString(),
      message_count: snapshotMessages.length,
      last_message_role: lastMessage.role,
      last_message_preview: lastMessage.content.substring(0, 100)
    };
    
    return snapshot;
  }
  
  /**
   * 创建测试场景（保存残局）
   */
  async createScenario(request: CreateMATestScenarioRequest): Promise<MATestScenario> {
    // 1. 验证必填字段
    if (!request.name?.trim()) {
      throw new ValidationError('残局名称不能为空');
    }
    
    if (!request.description?.trim()) {
      throw new ValidationError('残局描述不能为空');
    }
    
    if (!request.tags || request.tags.length === 0) {
      throw new ValidationError('至少需要一个标签');
    }
    
    // 2. 生成快照
    const snapshot = await this.createSnapshot(request.conversation_id);
    
    // 3. 准备数据
    const scenarioId = uuidv4();
    const now = new Date().toISOString();
    
    // 4. 插入数据库
    await db.run(
      `INSERT INTO ma_test_scenarios (
        id, name, description, tags,
        conversation_snapshot,
        source_conversation_id, scene_id, scene_name,
        message_count, last_message_role, last_message_preview,
        conversation_model,
        created_at, use_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        scenarioId,
        request.name.trim(),
        request.description.trim(),
        JSON.stringify(request.tags),
        JSON.stringify(snapshot),
        snapshot.conversation_id,
        snapshot.scene.id,
        snapshot.scene.name,
        snapshot.message_count,
        snapshot.last_message_role,
        snapshot.last_message_preview,
        snapshot.conversation_model,
        now,
        0
      ]
    );
    
    // 5. 返回创建的场景
    return this.getScenarioById(scenarioId);
  }
  
  /**
   * 获取所有测试场景（支持筛选）
   */
  async getAllScenarios(filters?: {
    tags?: string[];
    sceneId?: string;
    sortBy?: 'created_at' | 'use_count';
    order?: 'ASC' | 'DESC';
  }): Promise<MATestScenario[]> {
    let query = 'SELECT * FROM ma_test_scenarios WHERE 1=1';
    const params: any[] = [];
    
    // 按场景筛选
    if (filters?.sceneId) {
      query += ' AND scene_id = ?';
      params.push(filters.sceneId);
    }
    
    // 按标签筛选
    if (filters?.tags && filters.tags.length > 0) {
      const tagConditions = filters.tags.map(() => 'tags LIKE ?').join(' AND ');
      query += ` AND (${tagConditions})`;
      filters.tags.forEach(tag => {
        params.push(`%"${tag}"%`);
      });
    }
    
    // 排序
    const sortBy = filters?.sortBy || 'created_at';
    const order = filters?.order || 'DESC';
    query += ` ORDER BY ${sortBy} ${order}`;
    
    const rows = await db.all<MATestScenarioRow>(query, params);
    
    return rows.map(row => this.mapRowToScenario(row));
  }
  
  /**
   * 根据ID获取测试场景
   */
  async getScenarioById(id: string): Promise<MATestScenario> {
    const row = await db.get<MATestScenarioRow>(
      'SELECT * FROM ma_test_scenarios WHERE id = ?',
      [id]
    );
    
    if (!row) {
      throw new NotFoundError('MA测试场景不存在', { scenarioId: id });
    }
    
    return this.mapRowToScenario(row);
  }
  
  /**
   * 更新测试场景元数据
   */
  async updateScenario(id: string, updates: UpdateMATestScenarioRequest): Promise<MATestScenario> {
    await this.getScenarioById(id);
    
    const updateFields: string[] = [];
    const params: any[] = [];
    
    if (updates.name !== undefined) {
      if (!updates.name.trim()) {
        throw new ValidationError('残局名称不能为空');
      }
      updateFields.push('name = ?');
      params.push(updates.name.trim());
    }
    
    if (updates.description !== undefined) {
      if (!updates.description.trim()) {
        throw new ValidationError('残局描述不能为空');
      }
      updateFields.push('description = ?');
      params.push(updates.description.trim());
    }
    
    if (updates.tags !== undefined) {
      if (updates.tags.length === 0) {
        throw new ValidationError('至少需要一个标签');
      }
      updateFields.push('tags = ?');
      params.push(JSON.stringify(updates.tags));
    }
    
    if (updateFields.length === 0) {
      throw new ValidationError('没有需要更新的字段');
    }
    
    params.push(id);
    
    await db.run(
      `UPDATE ma_test_scenarios SET ${updateFields.join(', ')} WHERE id = ?`,
      params
    );
    
    return this.getScenarioById(id);
  }
  
  /**
   * 删除测试场景
   */
  async deleteScenario(id: string): Promise<void> {
    await this.getScenarioById(id);
    await db.run('DELETE FROM ma_test_scenarios WHERE id = ?', [id]);
  }
  
  /**
   * 增加使用次数
   */
  async incrementUseCount(id: string): Promise<void> {
    const now = new Date().toISOString();
    await db.run(
      `UPDATE ma_test_scenarios 
       SET use_count = use_count + 1, last_used_at = ?
       WHERE id = ?`,
      [now, id]
    );
  }
  
  /**
   * 获取场景的完整快照
   */
  async getScenarioSnapshot(id: string): Promise<MAConversationSnapshot> {
    const scenario = await this.getScenarioById(id);
    return scenario.conversation_snapshot;
  }
  
  /**
   * 将数据库行映射为 MATestScenario 对象
   */
  private mapRowToScenario(row: MATestScenarioRow): MATestScenario {
    const scenario: MATestScenario = {
      id: row.id,
      name: row.name,
      description: row.description || '',
      tags: row.tags ? JSON.parse(row.tags) : [],
      conversation_snapshot: JSON.parse(row.conversation_snapshot),
      scene_name: row.scene_name,
      message_count: row.message_count,
      last_message_role: row.last_message_role as 'user' | 'assistant',
      last_message_preview: row.last_message_preview,
      conversation_model: row.conversation_model,
      created_at: new Date(row.created_at),
      use_count: row.use_count
    };
    
    if (row.source_conversation_id) {
      scenario.source_conversation_id = row.source_conversation_id;
    }
    
    if (row.scene_id) {
      scenario.scene_id = row.scene_id;
    }
    
    if (row.created_by) {
      scenario.created_by = row.created_by;
    }
    
    if (row.last_used_at) {
      scenario.last_used_at = new Date(row.last_used_at);
    }
    
    return scenario;
  }
}

export const maTestScenarioService = new MATestScenarioService();

