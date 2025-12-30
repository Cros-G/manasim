/**
 * MA 提示词服务测试
 * 
 * 测试 maPromptService 的核心功能：
 * 1. 获取 Facilitator 提示词模板
 * 2. 获取 Customer 提示词模板
 * 3. 更新提示词模板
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
import { maPromptService } from '../../src/services/maPromptService';

describe('maPromptService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== getAllPrompts 测试 ==========
  describe('getAllPrompts', () => {
    it('应该返回所有 MA 提示词', async () => {
      // Arrange
      const mockRows = [
        {
          id: '1',
          name: 'Facilitator 提示词',
          prompt_type: 'facilitator',
          template: '你是一个 Facilitator...',
          variables: '["roleName", "detailedBackground"]',
          is_active: 1,
          version: 1,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        },
        {
          id: '2',
          name: 'Customer 提示词',
          prompt_type: 'customer',
          template: '你是一个 Customer...',
          variables: '["roleName", "stageType"]',
          is_active: 1,
          version: 1,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        }
      ];
      (db.all as jest.Mock).mockResolvedValue(mockRows);

      // Act
      const result = await maPromptService.getAllPrompts();

      // Assert
      expect(db.all).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(2);
      expect(result[0]!.promptType).toBe('facilitator');
      expect(result[0]!.variables).toEqual(['roleName', 'detailedBackground']);
    });

    it('当数据库为空时应该返回空数组', async () => {
      // Arrange
      (db.all as jest.Mock).mockResolvedValue([]);

      // Act
      const result = await maPromptService.getAllPrompts();

      // Assert
      expect(result).toEqual([]);
    });
  });

  // ========== getPromptByType 测试 ==========
  describe('getPromptByType', () => {
    it('应该返回 Facilitator 类型的提示词', async () => {
      // Arrange
      const mockRow = {
        id: '1',
        name: 'Facilitator 提示词',
        prompt_type: 'facilitator',
        template: '你是一个 Facilitator...',
        variables: '["roleName"]',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      (db.get as jest.Mock).mockResolvedValue(mockRow);

      // Act
      const result = await maPromptService.getPromptByType('facilitator');

      // Assert
      expect(db.get).toHaveBeenCalledWith(
        expect.stringContaining('prompt_type = ?'),
        ['facilitator']
      );
      expect(result.promptType).toBe('facilitator');
    });

    it('应该返回 Customer 类型的提示词', async () => {
      // Arrange
      const mockRow = {
        id: '2',
        name: 'Customer 提示词',
        prompt_type: 'customer',
        template: '你是一个 Customer...',
        variables: '["roleName"]',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      (db.get as jest.Mock).mockResolvedValue(mockRow);

      // Act
      const result = await maPromptService.getPromptByType('customer');

      // Assert
      expect(result.promptType).toBe('customer');
    });

    it('当提示词不存在时应该抛出 NotFoundError', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act & Assert
      await expect(maPromptService.getPromptByType('facilitator'))
        .rejects.toThrow();
    });

    it('应该只返回激活的提示词', async () => {
      // Arrange
      const mockRow = {
        id: '1',
        name: 'Facilitator 提示词',
        prompt_type: 'facilitator',
        template: '你是一个 Facilitator...',
        variables: '[]',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      (db.get as jest.Mock).mockResolvedValue(mockRow);

      // Act
      await maPromptService.getPromptByType('facilitator');

      // Assert
      expect(db.get).toHaveBeenCalledWith(
        expect.stringContaining('is_active = 1'),
        expect.anything()
      );
    });
  });

  // ========== updatePrompt 测试 ==========
  describe('updatePrompt', () => {
    it('应该成功更新提示词模板', async () => {
      // Arrange
      const existingRow = {
        id: '1',
        name: 'Facilitator 提示词',
        prompt_type: 'facilitator',
        template: '旧模板',
        variables: '[]',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      const updatedRow = {
        ...existingRow,
        template: '新模板',
        version: 2
      };
      
      (db.get as jest.Mock)
        .mockResolvedValueOnce(existingRow)
        .mockResolvedValueOnce(updatedRow);
      (db.run as jest.Mock).mockResolvedValue({ changes: 1 });

      // Act
      const result = await maPromptService.updatePrompt('1', {
        template: '新模板'
      });

      // Assert
      expect(db.run).toHaveBeenCalled();
      expect(result.template).toBe('新模板');
      expect(result.version).toBe(2);
    });

    it('应该可以同时更新模板和变量列表', async () => {
      // Arrange
      const existingRow = {
        id: '1',
        name: 'Facilitator 提示词',
        prompt_type: 'facilitator',
        template: '旧模板',
        variables: '[]',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      const updatedRow = {
        ...existingRow,
        template: '新模板 {{var1}} {{var2}}',
        variables: '["var1", "var2"]',
        version: 2
      };
      
      (db.get as jest.Mock)
        .mockResolvedValueOnce(existingRow)
        .mockResolvedValueOnce(updatedRow);
      (db.run as jest.Mock).mockResolvedValue({ changes: 1 });

      // Act
      const result = await maPromptService.updatePrompt('1', {
        template: '新模板 {{var1}} {{var2}}',
        variables: ['var1', 'var2']
      });

      // Assert
      expect(result.variables).toEqual(['var1', 'var2']);
    });

    it('当提示词不存在时应该抛出 NotFoundError', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act & Assert
      await expect(maPromptService.updatePrompt('nonexistent', {
        template: '新模板'
      })).rejects.toThrow();
    });
  });

  // ========== renderPrompt 测试 ==========
  describe('renderPrompt', () => {
    it('应该正确替换模板中的变量', () => {
      // Arrange
      const template = '你是{{roleName}}，背景是{{background}}';
      const variables = {
        roleName: '李主任',
        background: '医院科室主任'
      };

      // Act
      const result = maPromptService.renderPrompt(template, variables);

      // Assert
      expect(result).toBe('你是李主任，背景是医院科室主任');
    });

    it('应该处理不存在的变量（保持原样）', () => {
      // Arrange
      const template = '你是{{roleName}}，{{unknownVar}}';
      const variables = {
        roleName: '李主任'
      };

      // Act
      const result = maPromptService.renderPrompt(template, variables);

      // Assert
      expect(result).toBe('你是李主任，{{unknownVar}}');
    });

    it('应该处理空变量对象', () => {
      // Arrange
      const template = '这是固定文本';
      const variables = {};

      // Act
      const result = maPromptService.renderPrompt(template, variables);

      // Assert
      expect(result).toBe('这是固定文本');
    });

    it('应该处理多次出现的相同变量', () => {
      // Arrange
      const template = '{{name}}说：{{name}}很高兴认识你';
      const variables = { name: '小明' };

      // Act
      const result = maPromptService.renderPrompt(template, variables);

      // Assert
      expect(result).toBe('小明说：小明很高兴认识你');
    });
  });
});

