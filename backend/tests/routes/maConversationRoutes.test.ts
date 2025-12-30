/**
 * MA 对话 API 路由测试
 * 
 * 使用 Supertest 测试 API 端点：
 * - POST /api/ma/conversations - 创建 MA 对话
 * - POST /api/ma/conversations/:id/messages - 发送消息获取 MA 回复
 * - GET /api/ma/conversations/:id - 获取对话详情
 */

import request from 'supertest';
import express, { Express } from 'express';
import { maConversationRoutes } from '../../src/routes/maConversationRoutes';

// Mock 数据库
jest.mock('../../src/models/database', () => ({
  db: {
    get: jest.fn(),
    all: jest.fn(),
    run: jest.fn()
  }
}));

// Mock 服务层
jest.mock('../../src/services/maConversationService', () => ({
  maConversationService: {
    processMAReply: jest.fn()
  }
}));

jest.mock('../../src/services/sceneService', () => ({
  sceneService: {
    getSceneById: jest.fn()
  }
}));

import { db } from '../../src/models/database';
import { maConversationService } from '../../src/services/maConversationService';
import { sceneService } from '../../src/services/sceneService';

describe('MA Conversation API Routes', () => {
  let app: Express;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/ma/conversations', maConversationRoutes);
    
    // 错误处理中间件
    app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(err.statusCode || 500).json({ 
        message: err.message || '服务器内部错误' 
      });
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== POST /api/ma/conversations 测试 ==========
  describe('POST /api/ma/conversations', () => {
    it('应该成功创建 MA 对话', async () => {
      // Arrange
      const mockScene = {
        id: 'scene-1',
        name: '测试场景',
        roleInfo: '角色信息'
      };
      
      (sceneService.getSceneById as jest.Mock).mockResolvedValue(mockScene);
      (db.run as jest.Mock).mockResolvedValue({ changes: 1 });
      (db.get as jest.Mock).mockResolvedValue({
        id: 'conv-1',
        name: '测试对话',
        task_id: 'scene-1',
        mode: 'multi_agent',
        psychological_state: '{}',
        created_at: new Date().toISOString()
      });

      // Act
      const response = await request(app)
        .post('/api/ma/conversations')
        .send({ name: '测试对话', sceneId: 'scene-1' })
        .expect(201);

      // Assert
      expect(response.body.data.mode).toBe('multi_agent');
      expect(response.body.data.task_id).toBe('scene-1');
    });

    it('当缺少 sceneId 时应该返回 400', async () => {
      // Act
      const response = await request(app)
        .post('/api/ma/conversations')
        .send({ name: '测试对话' })
        .expect(400);

      // Assert
      expect(response.body.message).toContain('场景');
    });

    it('当场景不存在时应该返回 404', async () => {
      // Arrange
      const notFoundError = new Error('场景不存在') as any;
      notFoundError.statusCode = 404;
      (sceneService.getSceneById as jest.Mock).mockRejectedValue(notFoundError);

      // Act
      const response = await request(app)
        .post('/api/ma/conversations')
        .send({ name: '测试对话', sceneId: 'nonexistent' })
        .expect(404);

      // Assert
      expect(response.body.message).toBe('场景不存在');
    });
  });

  // ========== POST /api/ma/conversations/:id/messages 测试 ==========
  describe('POST /api/ma/conversations/:id/messages', () => {
    const mockMAReplyResult = {
      facilitatorOutput: {
        stageInfo: {
          current_stage_id: 'opening_1',
          current_stage_type: 'opening',
          why_current_stage: '对话刚开始'
        },
        mentalStateUpdate: {
          trust: { score: 1, progressSummary: '初步建立信任' }
        }
      },
      facilitatorRawResponse: 'raw facilitator response',
      customerOutput: {
        strategy: '礼貌回应',
        content: '你好，请坐。'
      },
      customerRawResponse: 'raw customer response',
      finalContent: '你好，请坐。',
      updatedMentalState: {}
    };

    it('应该成功发送消息并获取 MA 回复', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue({
        id: 'conv-1',
        task_id: 'scene-1',
        mode: 'multi_agent'
      });
      (db.run as jest.Mock).mockResolvedValue({ changes: 1 });
      (maConversationService.processMAReply as jest.Mock)
        .mockResolvedValue(mockMAReplyResult);

      // Act
      const response = await request(app)
        .post('/api/ma/conversations/conv-1/messages')
        .send({ content: '你好' })
        .expect(200);

      // Assert
      expect(response.body.data.reply.content).toBe('你好，请坐。');
      expect(response.body.data.stageInfo.current_stage_type).toBe('opening');
      expect(maConversationService.processMAReply).toHaveBeenCalledWith(
        'conv-1',
        '你好',
        undefined
      );
    });

    it('当缺少消息内容时应该返回 400', async () => {
      // Act
      const response = await request(app)
        .post('/api/ma/conversations/conv-1/messages')
        .send({})
        .expect(400);

      // Assert
      expect(response.body.message).toContain('内容');
    });

    it('当对话不存在时应该返回 404', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act
      const response = await request(app)
        .post('/api/ma/conversations/nonexistent/messages')
        .send({ content: '你好' })
        .expect(404);

      // Assert
      expect(response.body.message).toContain('对话');
    });

    it('应该可以指定模型', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue({
        id: 'conv-1',
        task_id: 'scene-1',
        mode: 'multi_agent'
      });
      (db.run as jest.Mock).mockResolvedValue({ changes: 1 });
      (maConversationService.processMAReply as jest.Mock)
        .mockResolvedValue(mockMAReplyResult);

      // Act
      await request(app)
        .post('/api/ma/conversations/conv-1/messages')
        .send({ content: '你好', model: 'gpt-4' })
        .expect(200);

      // Assert
      expect(maConversationService.processMAReply).toHaveBeenCalledWith(
        'conv-1',
        '你好',
        'gpt-4'
      );
    });
  });

  // ========== GET /api/ma/conversations/:id 测试 ==========
  describe('GET /api/ma/conversations/:id', () => {
    it('应该返回对话详情和消息列表', async () => {
      // Arrange
      const mockConversation = {
        id: 'conv-1',
        name: '测试对话',
        task_id: 'scene-1',
        mode: 'multi_agent',
        psychological_state: '{}',
        created_at: '2024-01-01T00:00:00Z'
      };
      const mockMessages = [
        { id: 'msg-1', role: 'user', content: '你好' },
        { id: 'msg-2', role: 'assistant', content: '你好，请坐。' }
      ];
      
      (db.get as jest.Mock).mockResolvedValue(mockConversation);
      (db.all as jest.Mock).mockResolvedValue(mockMessages);

      // Act
      const response = await request(app)
        .get('/api/ma/conversations/conv-1')
        .expect(200);

      // Assert
      expect(response.body.data.conversation.id).toBe('conv-1');
      expect(response.body.data.messages).toHaveLength(2);
    });

    it('当对话不存在时应该返回 404', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act
      const response = await request(app)
        .get('/api/ma/conversations/nonexistent')
        .expect(404);

      // Assert
      expect(response.body.message).toContain('对话');
    });
  });
});

