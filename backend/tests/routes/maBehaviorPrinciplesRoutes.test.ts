/**
 * MA 行为准则 API 路由测试
 * 
 * 使用 Supertest 测试 API 端点：
 * - GET /api/ma/behavior-principles
 * - GET /api/ma/behavior-principles/:stageType
 * - PUT /api/ma/behavior-principles/:id
 */

import request from 'supertest';
import express, { Express } from 'express';
import { maBehaviorPrinciplesRoutes } from '../../src/routes/maBehaviorPrinciplesRoutes';

// Mock 服务层
jest.mock('../../src/services/maBehaviorPrinciplesService', () => ({
  maBehaviorPrinciplesService: {
    getAllPrinciples: jest.fn(),
    getPrincipleByStageType: jest.fn(),
    updatePrinciple: jest.fn()
  }
}));

import { maBehaviorPrinciplesService } from '../../src/services/maBehaviorPrinciplesService';

describe('MA Behavior Principles API Routes', () => {
  let app: Express;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/ma/behavior-principles', maBehaviorPrinciplesRoutes);
    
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

  // ========== GET /api/ma/behavior-principles 测试 ==========
  describe('GET /api/ma/behavior-principles', () => {
    it('应该返回所有行为准则', async () => {
      // Arrange
      const mockPrinciples = [
        {
          id: '1',
          stageType: 'opening',
          principlesContent: '开场行为准则',
          isActive: true,
          version: 1
        },
        {
          id: '2',
          stageType: 'probing',
          principlesContent: '探询行为准则',
          isActive: true,
          version: 1
        }
      ];
      (maBehaviorPrinciplesService.getAllPrinciples as jest.Mock)
        .mockResolvedValue(mockPrinciples);

      // Act
      const response = await request(app)
        .get('/api/ma/behavior-principles')
        .expect(200);

      // Assert
      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0].stageType).toBe('opening');
      expect(maBehaviorPrinciplesService.getAllPrinciples).toHaveBeenCalledTimes(1);
    });

    it('当服务出错时应该返回 500', async () => {
      // Arrange
      (maBehaviorPrinciplesService.getAllPrinciples as jest.Mock)
        .mockRejectedValue(new Error('数据库错误'));

      // Act
      const response = await request(app)
        .get('/api/ma/behavior-principles')
        .expect(500);

      // Assert
      expect(response.body.message).toBe('数据库错误');
    });
  });

  // ========== GET /api/ma/behavior-principles/stage/:stageType 测试 ==========
  describe('GET /api/ma/behavior-principles/stage/:stageType', () => {
    it('应该返回指定环节类型的行为准则', async () => {
      // Arrange
      const mockPrinciple = {
        id: '1',
        stageType: 'opening',
        principlesContent: '开场行为准则内容',
        isActive: true,
        version: 1
      };
      (maBehaviorPrinciplesService.getPrincipleByStageType as jest.Mock)
        .mockResolvedValue(mockPrinciple);

      // Act
      const response = await request(app)
        .get('/api/ma/behavior-principles/stage/opening')
        .expect(200);

      // Assert
      expect(response.body.data.stageType).toBe('opening');
      expect(response.body.data.principlesContent).toBe('开场行为准则内容');
      expect(maBehaviorPrinciplesService.getPrincipleByStageType)
        .toHaveBeenCalledWith('opening');
    });

    it('当环节类型无效时应该返回 400', async () => {
      // Act
      const response = await request(app)
        .get('/api/ma/behavior-principles/stage/invalid_type')
        .expect(400);

      // Assert
      expect(response.body.message).toContain('无效的环节类型');
    });

    it('应该支持所有有效的环节类型', async () => {
      // Arrange
      const validStageTypes = [
        'opening',
        'probing',
        'value_demonstration',
        'objection_handling',
        'closing',
        'ending'
      ];

      for (const stageType of validStageTypes) {
        (maBehaviorPrinciplesService.getPrincipleByStageType as jest.Mock)
          .mockResolvedValue({
            id: '1',
            stageType,
            principlesContent: `${stageType} 行为准则`,
            isActive: true,
            version: 1
          });

        // Act
        const response = await request(app)
          .get(`/api/ma/behavior-principles/stage/${stageType}`)
          .expect(200);

        // Assert
        expect(response.body.data.stageType).toBe(stageType);
      }
    });
  });

  // ========== PUT /api/ma/behavior-principles/:id 测试 ==========
  describe('PUT /api/ma/behavior-principles/:id', () => {
    it('应该成功更新行为准则', async () => {
      // Arrange
      const updatedPrinciple = {
        id: '1',
        stageType: 'opening',
        principlesContent: '更新后的行为准则内容',
        isActive: true,
        version: 2
      };
      (maBehaviorPrinciplesService.updatePrinciple as jest.Mock)
        .mockResolvedValue(updatedPrinciple);

      // Act
      const response = await request(app)
        .put('/api/ma/behavior-principles/1')
        .send({ principlesContent: '更新后的行为准则内容' })
        .expect(200);

      // Assert
      expect(response.body.data.principlesContent).toBe('更新后的行为准则内容');
      expect(response.body.data.version).toBe(2);
      expect(maBehaviorPrinciplesService.updatePrinciple)
        .toHaveBeenCalledWith('1', { principlesContent: '更新后的行为准则内容' });
    });

    it('当缺少内容时应该返回 400', async () => {
      // Act
      const response = await request(app)
        .put('/api/ma/behavior-principles/1')
        .send({})
        .expect(400);

      // Assert
      expect(response.body.message).toContain('不能为空');
    });

    it('当 ID 不存在时应该返回 404', async () => {
      // Arrange
      const notFoundError = new Error('行为准则不存在') as any;
      notFoundError.statusCode = 404;
      (maBehaviorPrinciplesService.updatePrinciple as jest.Mock)
        .mockRejectedValue(notFoundError);

      // Act
      const response = await request(app)
        .put('/api/ma/behavior-principles/nonexistent')
        .send({ principlesContent: '新内容' })
        .expect(404);

      // Assert
      expect(response.body.message).toBe('行为准则不存在');
    });
  });
});

