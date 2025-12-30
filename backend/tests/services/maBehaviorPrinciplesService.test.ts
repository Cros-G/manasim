/**
 * MA 行为准则服务测试
 * 
 * 测试 maBehaviorPrinciplesService 的核心功能：
 * 1. 获取所有行为准则
 * 2. 根据环节类型获取行为准则
 * 3. 更新行为准则
 */

// Mock 数据库模块
jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn(),
  }
}));

import { db } from '../../src/models/database';
import { maBehaviorPrinciplesService } from '../../src/services/maBehaviorPrinciplesService';

describe('maBehaviorPrinciplesService', () => {
  // 每个测试前重置所有 mock
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== getAllPrinciples 测试 ==========
  describe('getAllPrinciples', () => {
    it('应该返回所有行为准则', async () => {
      // Arrange: 准备 mock 数据
      const mockRows = [
        {
          id: '1',
          stage_type: 'opening',
          principles_content: '开场行为准则内容',
          is_active: 1,
          version: 1,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        },
        {
          id: '2',
          stage_type: 'probing',
          principles_content: '探询行为准则内容',
          is_active: 1,
          version: 1,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        }
      ];
      (db.all as jest.Mock).mockResolvedValue(mockRows);

      // Act: 执行
      const result = await maBehaviorPrinciplesService.getAllPrinciples();

      // Assert: 验证
      expect(db.all).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(2);
      expect(result[0]!.stageType).toBe('opening');
      expect(result[0]!.principlesContent).toBe('开场行为准则内容');
      expect(result[0]!.isActive).toBe(true);
    });

    it('当数据库为空时应该返回空数组', async () => {
      // Arrange
      (db.all as jest.Mock).mockResolvedValue([]);

      // Act
      const result = await maBehaviorPrinciplesService.getAllPrinciples();

      // Assert
      expect(result).toEqual([]);
    });

    it('当数据库查询失败时应该抛出错误', async () => {
      // Arrange
      (db.all as jest.Mock).mockRejectedValue(new Error('Database error'));

      // Act & Assert
      await expect(maBehaviorPrinciplesService.getAllPrinciples())
        .rejects.toThrow('Database error');
    });
  });

  // ========== getPrincipleByStageType 测试 ==========
  describe('getPrincipleByStageType', () => {
    it('应该返回指定环节类型的行为准则', async () => {
      // Arrange
      const mockRow = {
        id: '1',
        stage_type: 'opening',
        principles_content: '开场行为准则内容',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      (db.get as jest.Mock).mockResolvedValue(mockRow);

      // Act
      const result = await maBehaviorPrinciplesService.getPrincipleByStageType('opening');

      // Assert
      expect(db.get).toHaveBeenCalledWith(
        expect.stringContaining('stage_type = ?'),
        ['opening']
      );
      expect(result.stageType).toBe('opening');
      expect(result.principlesContent).toBe('开场行为准则内容');
    });

    it('当环节类型不存在时应该抛出 NotFoundError', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act & Assert
      await expect(maBehaviorPrinciplesService.getPrincipleByStageType('opening'))
        .rejects.toThrow();
    });

    it('应该只返回激活的行为准则', async () => {
      // Arrange
      const mockRow = {
        id: '1',
        stage_type: 'opening',
        principles_content: '开场行为准则内容',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      (db.get as jest.Mock).mockResolvedValue(mockRow);

      // Act
      await maBehaviorPrinciplesService.getPrincipleByStageType('opening');

      // Assert: 验证 SQL 包含 is_active 条件
      expect(db.get).toHaveBeenCalledWith(
        expect.stringContaining('is_active = 1'),
        expect.anything()
      );
    });
  });

  // ========== updatePrinciple 测试 ==========
  describe('updatePrinciple', () => {
    it('应该成功更新行为准则', async () => {
      // Arrange
      const existingRow = {
        id: '1',
        stage_type: 'opening',
        principles_content: '旧内容',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      const updatedRow = {
        ...existingRow,
        principles_content: '新内容',
        version: 2,
        updated_at: '2024-01-02T00:00:00Z'
      };
      
      (db.get as jest.Mock)
        .mockResolvedValueOnce(existingRow)  // 第一次调用：检查存在
        .mockResolvedValueOnce(updatedRow);  // 第二次调用：返回更新后的数据
      (db.run as jest.Mock).mockResolvedValue({ changes: 1 });

      // Act
      const result = await maBehaviorPrinciplesService.updatePrinciple('1', {
        principlesContent: '新内容'
      });

      // Assert
      expect(db.run).toHaveBeenCalled();
      expect(result.principlesContent).toBe('新内容');
      expect(result.version).toBe(2);
    });

    it('当行为准则不存在时应该抛出 NotFoundError', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act & Assert
      await expect(maBehaviorPrinciplesService.updatePrinciple('nonexistent', {
        principlesContent: '新内容'
      })).rejects.toThrow();
    });

    it('更新时应该自增版本号', async () => {
      // Arrange
      const existingRow = {
        id: '1',
        stage_type: 'opening',
        principles_content: '旧内容',
        is_active: 1,
        version: 5,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      
      (db.get as jest.Mock)
        .mockResolvedValueOnce(existingRow)
        .mockResolvedValueOnce({ ...existingRow, version: 6 });
      (db.run as jest.Mock).mockResolvedValue({ changes: 1 });

      // Act
      await maBehaviorPrinciplesService.updatePrinciple('1', {
        principlesContent: '新内容'
      });

      // Assert: 验证 SQL 包含版本自增
      expect(db.run).toHaveBeenCalledWith(
        expect.stringContaining('version = version + 1'),
        expect.anything()
      );
    });
  });

  // ========== getActivePrincipleByStageType 测试 ==========
  describe('getActivePrincipleByStageType', () => {
    it('应该返回激活的行为准则', async () => {
      // Arrange
      const mockRow = {
        id: '1',
        stage_type: 'value_demonstration',
        principles_content: '信息传递行为准则',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      (db.get as jest.Mock).mockResolvedValue(mockRow);

      // Act
      const result = await maBehaviorPrinciplesService.getActivePrincipleByStageType('value_demonstration');

      // Assert
      expect(result).not.toBeNull();
      expect(result!.stageType).toBe('value_demonstration');
      expect(result!.isActive).toBe(true);
    });

    it('当没有激活的行为准则时应该返回 null', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act
      const result = await maBehaviorPrinciplesService.getActivePrincipleByStageType('opening');

      // Assert
      expect(result).toBeNull();
    });
  });
});

