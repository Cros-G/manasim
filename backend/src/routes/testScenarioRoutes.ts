import { Router, Request, Response } from 'express';
import { testScenarioService } from '../services/testScenarioService';
import { conversationService } from '../services/conversationService';
import { db } from '../models/database';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

/**
 * POST /api/scenarios
 * 创建测试场景（保存残局）
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { conversation_id, name, description, tags, ui_state } = req.body;
    
    // 验证必填字段
    if (!conversation_id) {
      return res.status(400).json({ message: '缺少conversation_id' });
    }
    
    if (!name) {
      return res.status(400).json({ message: '缺少name' });
    }
    
    if (!description) {
      return res.status(400).json({ message: '缺少description' });
    }
    
    if (!tags || !Array.isArray(tags)) {
      return res.status(400).json({ message: '缺少tags或格式错误' });
    }
    
    const scenario = await testScenarioService.createScenario(
      { conversation_id, name, description, tags },
      ui_state
    );
    
    return res.status(201).json({
      data: scenario,
      message: '残局保存成功'
    });
  } catch (error: any) {
    console.error('创建残局失败:', error);
    return res.status(500).json({ message: error.message || '创建残局失败' });
  }
});

/**
 * GET /api/scenarios
 * 获取测试场景列表（支持筛选）
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const { tags, scene_id, sort_by, order } = req.query;
    
    const filters: any = {};
    
    if (tags) {
      // tags可以是逗号分隔的字符串
      filters.tags = typeof tags === 'string' ? tags.split(',') : tags;
    }
    
    if (scene_id) {
      filters.sceneId = scene_id as string;
    }
    
    if (sort_by) {
      filters.sortBy = sort_by as 'created_at' | 'use_count';
    }
    
    if (order) {
      filters.order = order as 'ASC' | 'DESC';
    }
    
    const scenarios = await testScenarioService.getAllScenarios(filters);
    
    return res.json({
      data: scenarios,
      message: '获取残局列表成功'
    });
  } catch (error: any) {
    console.error('获取残局列表失败:', error);
    return res.status(500).json({ message: error.message || '获取残局列表失败' });
  }
});

/**
 * GET /api/scenarios/:id
 * 获取单个测试场景详情
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params['id'] as string;
    
    const scenario = await testScenarioService.getScenarioById(id);
    
    return res.json({
      data: scenario,
      message: '获取残局详情成功'
    });
  } catch (error: any) {
    console.error('获取残局详情失败:', error);
    return res.status(500).json({ message: error.message || '获取残局详情失败' });
  }
});

/**
 * PUT /api/scenarios/:id
 * 更新测试场景元数据
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params['id'] as string;
    const { name, description, tags } = req.body;
    
    const updates: any = {};
    
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (tags !== undefined) updates.tags = tags;
    
    const scenario = await testScenarioService.updateScenario(id, updates);
    
    return res.json({
      data: scenario,
      message: '更新残局成功'
    });
  } catch (error: any) {
    console.error('更新残局失败:', error);
    return res.status(500).json({ message: error.message || '更新残局失败' });
  }
});

/**
 * DELETE /api/scenarios/:id
 * 删除测试场景
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params['id'] as string;
    
    await testScenarioService.deleteScenario(id);
    
    return res.json({
      message: '删除残局成功'
    });
  } catch (error: any) {
    console.error('删除残局失败:', error);
    return res.status(500).json({ message: error.message || '删除残局失败' });
  }
});

/**
 * POST /api/scenarios/:id/load
 * 加载测试场景（创建新对话并恢复所有消息）
 */
router.post('/:id/load', async (req: Request, res: Response) => {
  try {
    const id = req.params['id'] as string;
    
    // 1. 获取场景快照
    const snapshot = await testScenarioService.getScenarioSnapshot(id);
    
    // 2. 创建新对话
    const conversationName = `【残局】${snapshot.conversation_name}`;
    const createRequest: any = {
      name: conversationName,
      task_id: snapshot.scene.id
    };
    
    if (snapshot.role?.id) {
      createRequest.role_id = snapshot.role.id;
    }
    
    const newConversation = await conversationService.createConversation(createRequest);
    
    // 3. 恢复当前心理状态（覆盖初始化的状态）
    console.log('💾 [加载残局] 步骤3: 恢复当前心理状态');
    console.log('💾 [加载残局] 快照中的心理状态:', {
      exists: !!snapshot.current_psychological_state,
      hasCustomerState: !!snapshot.current_psychological_state?.customerState,
      currentStage: snapshot.current_psychological_state?.stage?.currentStage || snapshot.current_psychological_state?.currentStage,
      trustScore: snapshot.current_psychological_state?.customerState?.trust?.score
    });
    
    if (snapshot.current_psychological_state) {
      const psychStateJson = JSON.stringify(snapshot.current_psychological_state);
      console.log('💾 [加载残局] 准备写入conversations表, 新对话ID:', newConversation.id);
      console.log('💾 [加载残局] 心理状态JSON长度:', psychStateJson.length);
      
      await db.run(
        `UPDATE conversations 
         SET psychological_state = ?, 
             progress_status = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          psychStateJson,
          snapshot.current_progress_status ? JSON.stringify(snapshot.current_progress_status) : null,
          new Date().toISOString(),
          newConversation.id
        ]
      );
      
      // 验证是否写入成功
      const verify = await db.get(
        'SELECT psychological_state FROM conversations WHERE id = ?',
        [newConversation.id]
      );
      console.log('✅ [加载残局] 写入后验证:', {
        written: !!verify,
        hasState: !!(verify as any)?.psychological_state,
        stateLength: (verify as any)?.psychological_state?.length
      });
    } else {
      console.warn('⚠️  [加载残局] 快照中没有心理状态！');
    }
    
    // 4. 恢复所有消息（直接插入数据库）
    for (const message of snapshot.messages) {
      const messageId = uuidv4();
      await db.run(
        `INSERT INTO messages (id, conversation_id, role, content, timestamp, psychological_state, progress_status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          messageId,
          newConversation.id,
          message.role,
          message.content,
          message.timestamp,
          message.psychological_state || null,
          message.progress_status || null
        ]
      );
    }
    
    // 5. 增加使用次数
    await testScenarioService.incrementUseCount(id);
    
    // 6. 返回新对话ID和快照数据
    return res.json({
      data: {
        new_conversation_id: newConversation.id,
        scenario_name: snapshot.conversation_name,
        snapshot: snapshot  // 返回完整快照供前端使用
      },
      message: '加载残局成功'
    });
  } catch (error: any) {
    console.error('加载残局失败:', error);
    return res.status(500).json({ message: error.message || '加载残局失败' });
  }
});

export { router as testScenarioRoutes };
