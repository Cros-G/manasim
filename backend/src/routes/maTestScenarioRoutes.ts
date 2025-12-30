/**
 * MA 测试场景（残局）路由
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { maTestScenarioService } from '../services/maTestScenarioService';
import { db } from '../models/database';
import { CreateMATestScenarioRequest, UpdateMATestScenarioRequest } from '../types/ma';

const router = Router();

/**
 * POST /api/ma/scenarios
 * 创建测试场景（保存残局）
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const request: CreateMATestScenarioRequest = req.body;
    const scenario = await maTestScenarioService.createScenario(request);
    
    return res.status(201).json({
      data: scenario,
      message: 'MA残局保存成功'
    });
  } catch (error: any) {
    console.error('创建MA残局失败:', error);
    return res.status(error.statusCode || 500).json({ 
      message: error.message || '创建MA残局失败' 
    });
  }
});

/**
 * GET /api/ma/scenarios
 * 获取所有测试场景
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const { tags, sceneId, sortBy, order } = req.query;
    
    const filters: {
      tags?: string[];
      sceneId?: string;
      sortBy?: 'created_at' | 'use_count';
      order?: 'ASC' | 'DESC';
    } = {};
    
    if (tags) {
      filters.tags = Array.isArray(tags) ? tags as string[] : [tags as string];
    }
    if (sceneId) {
      filters.sceneId = sceneId as string;
    }
    if (sortBy) {
      filters.sortBy = sortBy as 'created_at' | 'use_count';
    }
    if (order) {
      filters.order = order as 'ASC' | 'DESC';
    }
    
    const scenarios = await maTestScenarioService.getAllScenarios(filters);
    
    return res.json({
      data: scenarios,
      message: '获取MA残局列表成功'
    });
  } catch (error: any) {
    console.error('获取MA残局列表失败:', error);
    return res.status(500).json({ message: error.message || '获取MA残局列表失败' });
  }
});

/**
 * GET /api/ma/scenarios/:id
 * 获取单个测试场景详情
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const scenario = await maTestScenarioService.getScenarioById(id);
    
    return res.json({
      data: scenario,
      message: '获取MA残局详情成功'
    });
  } catch (error: any) {
    console.error('获取MA残局详情失败:', error);
    return res.status(error.statusCode || 500).json({ 
      message: error.message || '获取MA残局详情失败' 
    });
  }
});

/**
 * PUT /api/ma/scenarios/:id
 * 更新测试场景元数据
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const updates: UpdateMATestScenarioRequest = req.body;
    const scenario = await maTestScenarioService.updateScenario(id, updates);
    
    return res.json({
      data: scenario,
      message: '更新MA残局成功'
    });
  } catch (error: any) {
    console.error('更新MA残局失败:', error);
    return res.status(error.statusCode || 500).json({ 
      message: error.message || '更新MA残局失败' 
    });
  }
});

/**
 * DELETE /api/ma/scenarios/:id
 * 删除测试场景
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    await maTestScenarioService.deleteScenario(id);
    
    return res.json({
      message: '删除MA残局成功'
    });
  } catch (error: any) {
    console.error('删除MA残局失败:', error);
    return res.status(error.statusCode || 500).json({ 
      message: error.message || '删除MA残局失败' 
    });
  }
});

/**
 * POST /api/ma/scenarios/:id/load
 * 加载测试场景（创建新对话并恢复所有消息）
 */
router.post('/:id/load', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    
    // 1. 获取场景快照
    const snapshot = await maTestScenarioService.getScenarioSnapshot(id);
    
    // 2. 创建新的 MA 对话
    const conversationId = uuidv4();
    const conversationName = `【残局】${snapshot.conversation_name}`;
    const now = new Date().toISOString();
    
    console.log('💾 [MA加载残局] 创建新对话:', conversationId);
    
    await db.run(
      `INSERT INTO conversations (id, name, task_id, mode, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        conversationId,
        conversationName,
        snapshot.scene.id,
        'multi_agent',
        now,
        now
      ]
    );
    
    // 3. 恢复当前心理状态
    console.log('💾 [MA加载残局] 恢复心理状态');
    if (snapshot.current_psychological_state) {
      const psychStateJson = JSON.stringify(snapshot.current_psychological_state);
      await db.run(
        `UPDATE conversations SET psychological_state = ? WHERE id = ?`,
        [psychStateJson, conversationId]
      );
      console.log('✅ [MA加载残局] 心理状态恢复成功');
    }
    
    // 4. 恢复所有消息
    console.log('💾 [MA加载残局] 恢复消息，数量:', snapshot.messages.length);
    for (const message of snapshot.messages) {
      const messageId = uuidv4();
      await db.run(
        `INSERT INTO messages (id, conversation_id, role, content, timestamp, parsed_info, psychological_state)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          messageId,
          conversationId,
          message.role,
          message.content,
          message.timestamp,
          message.parsed_info || null,
          message.psychological_state || null
        ]
      );
    }
    
    // 5. 增加使用次数
    await maTestScenarioService.incrementUseCount(id);
    
    // 6. 返回新对话ID和快照数据
    return res.json({
      data: {
        new_conversation_id: conversationId,
        scenario_name: snapshot.conversation_name,
        snapshot: snapshot
      },
      message: 'MA残局加载成功'
    });
  } catch (error: any) {
    console.error('加载MA残局失败:', error);
    return res.status(error.statusCode || 500).json({ 
      message: error.message || '加载MA残局失败' 
    });
  }
});

export { router as maTestScenarioRoutes };

