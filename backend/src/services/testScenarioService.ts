import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  TestScenario,
  TestScenarioRow,
  TestScenarioCreateRequest,
  TestScenarioUpdateRequest,
  ConversationSnapshot
} from '../types';
import { NotFoundError, ValidationError } from '../middleware/errorHandler';
import { conversationService } from './conversationService';

/**
 * 测试场景服务（残局）
 * 负责残局的创建、查询、更新、删除等操作
 */
class TestScenarioService {
  
  /**
   * 创建测试场景（保存残局）
   */
  async createScenario(request: TestScenarioCreateRequest, uiState?: any): Promise<TestScenario> {
    // 1. 验证必填字段
    if (!request.name || !request.name.trim()) {
      throw new ValidationError('残局名称不能为空');
    }
    
    if (!request.description || !request.description.trim()) {
      throw new ValidationError('残局描述不能为空');
    }
    
    if (!request.tags || request.tags.length === 0) {
      throw new ValidationError('至少需要一个标签');
    }
    
    // 2. 生成快照
    const snapshot = await conversationService.createSnapshot(
      request.conversation_id,
      uiState
    );
    
    // 3. 准备数据
    const scenarioId = uuidv4();
    const now = new Date().toISOString();
    
    // 4. 插入数据库
    await db.run(
      `INSERT INTO test_scenarios (
        id, name, description, tags,
        conversation_snapshot,
        source_conversation_id, scene_id, scene_name,
        message_count, last_message_role, last_message_preview,
        conversation_model, psychological_model,
        created_at, use_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        snapshot.psychological_model,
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
  }): Promise<TestScenario[]> {
    let query = 'SELECT * FROM test_scenarios WHERE 1=1';
    const params: any[] = [];
    
    // 按场景筛选
    if (filters?.sceneId) {
      query += ' AND scene_id = ?';
      params.push(filters.sceneId);
    }
    
    // 按标签筛选（需要JSON查询）
    // SQLite的JSON支持有限，这里简化处理
    if (filters?.tags && filters.tags.length > 0) {
      // 使用LIKE查询（简单但不完美）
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
    
    const rows = await db.all<TestScenarioRow>(query, params);
    
    return rows.map(row => this.mapRowToScenario(row));
  }
  
  /**
   * 根据ID获取测试场景
   */
  async getScenarioById(id: string): Promise<TestScenario> {
    const row = await db.get<TestScenarioRow>(
      'SELECT * FROM test_scenarios WHERE id = ?',
      [id]
    );
    
    if (!row) {
      throw new NotFoundError('测试场景不存在', { scenarioId: id });
    }
    
    return this.mapRowToScenario(row);
  }
  
  /**
   * 更新测试场景元数据
   */
  async updateScenario(id: string, updates: TestScenarioUpdateRequest): Promise<TestScenario> {
    // 验证场景存在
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
      `UPDATE test_scenarios SET ${updateFields.join(', ')} WHERE id = ?`,
      params
    );
    
    return this.getScenarioById(id);
  }
  
  /**
   * 删除测试场景
   */
  async deleteScenario(id: string): Promise<void> {
    // 验证场景存在
    await this.getScenarioById(id);
    
    await db.run('DELETE FROM test_scenarios WHERE id = ?', [id]);
  }
  
  /**
   * 增加使用次数
   */
  async incrementUseCount(id: string): Promise<void> {
    const now = new Date().toISOString();
    
    await db.run(
      `UPDATE test_scenarios 
       SET use_count = use_count + 1, last_used_at = ?
       WHERE id = ?`,
      [now, id]
    );
  }
  
  /**
   * 获取场景的完整快照
   */
  async getScenarioSnapshot(id: string): Promise<ConversationSnapshot> {
    const scenario = await this.getScenarioById(id);
    return scenario.conversation_snapshot;
  }
  
  /**
   * 将数据库行映射为TestScenario对象
   */
  private mapRowToScenario(row: TestScenarioRow): TestScenario {
    const scenario: TestScenario = {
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
      psychological_model: row.psychological_model,
      created_at: new Date(row.created_at),
      use_count: row.use_count
    };
    
    // 只在值存在时设置可选属性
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

export const testScenarioService = new TestScenarioService();

