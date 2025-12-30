/**
 * MA 提示词 API 路由测试
 * 
 * 使用 Supertest 测试 API 端点：
 * - GET /api/ma/prompts
 * - GET /api/ma/prompts/type/:promptType
 * - PUT /api/ma/prompts/:id
 */

import request from 'supertest';
import express, { Express } from 'express';
import { maPromptRoutes } from '../../src/routes/maPromptRoutes';

// Mock 服务层
jest.mock('../../src/services/maPromptService', () => ({
  maPromptService: {
    getAllPrompts: jest.fn(),
    getPromptByType: jest.fn(),
    updatePrompt: jest.fn()
  }
}));

import { maPromptService } from '../../src/services/maPromptService';

describe('MA Prompt API Routes', () => {
  let app: Express;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/ma/prompts', maPromptRoutes);
    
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

  // ========== GET /api/ma/prompts 测试 ==========
  describe('GET /api/ma/prompts', () => {
    it('应该返回所有 MA 提示词', async () => {
      // Arrange
      const mockPrompts = [
        {
          id: '1',
          name: 'Facilitator 提示词',
          promptType: 'facilitator',
          template: '你是一个 Facilitator...',
          variables: ['roleName'],
          isActive: true,
          version: 1
        },
        {
          id: '2',
          name: 'Customer 提示词',
          promptType: 'customer',
          template: '你是一个 Customer...',
          variables: ['roleName', 'stageType'],
          isActive: true,
          version: 1
        }
      ];
      (maPromptService.getAllPrompts as jest.Mock).mockResolvedValue(mockPrompts);

      // Act
      const response = await request(app)
        .get('/api/ma/prompts')
        .expect(200);

      // Assert
      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0].promptType).toBe('facilitator');
      expect(response.body.data[1].promptType).toBe('customer');
    });

    it('当服务出错时应该返回 500', async () => {
      // Arrange
      (maPromptService.getAllPrompts as jest.Mock)
        .mockRejectedValue(new Error('数据库错误'));

      // Act
      const response = await request(app)
        .get('/api/ma/prompts')
        .expect(500);

      // Assert
      expect(response.body.message).toBe('数据库错误');
    });
  });

  // ========== GET /api/ma/prompts/type/:promptType 测试 ==========
  describe('GET /api/ma/prompts/type/:promptType', () => {
    it('应该返回 Facilitator 类型的提示词', async () => {
      // Arrange
      const mockPrompt = {
        id: '1',
        name: 'Facilitator 提示词',
        promptType: 'facilitator',
        template: '你是一个 Facilitator...',
        variables: ['roleName'],
        isActive: true,
        version: 1
      };
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue(mockPrompt);

      // Act
      const response = await request(app)
        .get('/api/ma/prompts/type/facilitator')
        .expect(200);

      // Assert
      expect(response.body.data.promptType).toBe('facilitator');
      expect(maPromptService.getPromptByType).toHaveBeenCalledWith('facilitator');
    });

    it('应该返回 Customer 类型的提示词', async () => {
      // Arrange
      const mockPrompt = {
        id: '2',
        name: 'Customer 提示词',
        promptType: 'customer',
        template: '你是一个 Customer...',
        variables: ['stageType'],
        isActive: true,
        version: 1
      };
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue(mockPrompt);

      // Act
      const response = await request(app)
        .get('/api/ma/prompts/type/customer')
        .expect(200);

      // Assert
      expect(response.body.data.promptType).toBe('customer');
    });

    it('当提示词类型无效时应该返回 400', async () => {
      // Act
      const response = await request(app)
        .get('/api/ma/prompts/type/invalid_type')
        .expect(400);

      // Assert
      expect(response.body.message).toContain('无效的提示词类型');
    });
  });

  // ========== PUT /api/ma/prompts/:id 测试 ==========
  describe('PUT /api/ma/prompts/:id', () => {
    it('应该成功更新提示词模板', async () => {
      // Arrange
      const updatedPrompt = {
        id: '1',
        name: 'Facilitator 提示词',
        promptType: 'facilitator',
        template: '更新后的模板内容',
        variables: ['roleName'],
        isActive: true,
        version: 2
      };
      (maPromptService.updatePrompt as jest.Mock).mockResolvedValue(updatedPrompt);

      // Act
      const response = await request(app)
        .put('/api/ma/prompts/1')
        .send({ template: '更新后的模板内容' })
        .expect(200);

      // Assert
      expect(response.body.data.template).toBe('更新后的模板内容');
      expect(response.body.data.version).toBe(2);
    });

    it('应该可以同时更新模板和变量', async () => {
      // Arrange
      const updatedPrompt = {
        id: '1',
        name: 'Facilitator 提示词',
        promptType: 'facilitator',
        template: '新模板 {{var1}}',
        variables: ['var1'],
        isActive: true,
        version: 2
      };
      (maPromptService.updatePrompt as jest.Mock).mockResolvedValue(updatedPrompt);

      // Act
      const response = await request(app)
        .put('/api/ma/prompts/1')
        .send({ 
          template: '新模板 {{var1}}',
          variables: ['var1']
        })
        .expect(200);

      // Assert
      expect(response.body.data.variables).toEqual(['var1']);
    });

    it('当缺少模板时应该返回 400', async () => {
      // Act
      const response = await request(app)
        .put('/api/ma/prompts/1')
        .send({})
        .expect(400);

      // Assert
      expect(response.body.message).toContain('不能为空');
    });

    it('当 ID 不存在时应该返回 404', async () => {
      // Arrange
      const notFoundError = new Error('提示词不存在') as any;
      notFoundError.statusCode = 404;
      (maPromptService.updatePrompt as jest.Mock).mockRejectedValue(notFoundError);

      // Act
      const response = await request(app)
        .put('/api/ma/prompts/nonexistent')
        .send({ template: '新内容' })
        .expect(404);

      // Assert
      expect(response.body.message).toBe('提示词不存在');
    });
  });
});

