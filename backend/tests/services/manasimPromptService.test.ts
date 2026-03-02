/**
 * ManaSim 提示词服务测试
 * 
 * TDD: 先写测试，再实现
 * 测试 manasimPromptService 的核心功能：
 * 1. 获取所有提示词
 * 2. 按类型获取提示词
 * 3. 渲染提示词（变量替换）
 * 4. 更新提示词
 */

// Mock 数据库
jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn()
  }
}));

import { db } from '../../src/models/database';
import { manasimPromptService } from '../../src/services/manasimPromptService';
import { ManasimPromptRow } from '../../src/types/manasim';

describe('manasimPromptService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== getPromptByType 测试 ==========
  describe('getPromptByType', () => {
    it('应该返回指定类型的激活提示词', async () => {
      // Arrange
      const mockPrompt: ManasimPromptRow = {
        id: 'prompt-1',
        name: '信息提取器',
        prompt_type: 'info_extractor',
        template: '你是信息提取器，请从对话中提取关键信息。\n\n对话历史：{{dialog_history}}',
        variables: JSON.stringify(['dialog_history', 'history_info']),
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      (db.get as jest.Mock).mockResolvedValue(mockPrompt);

      // Act
      const result = await manasimPromptService.getPromptByType('info_extractor');

      // Assert
      expect(db.get).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM manasim_prompts'),
        ['info_extractor', 1]
      );
      expect(result.name).toBe('信息提取器');
      expect(result.prompt_type).toBe('info_extractor');
      expect(result.variables).toContain('dialog_history');
    });

    it('当提示词不存在时应该抛出错误', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act & Assert
      await expect(manasimPromptService.getPromptByType('info_extractor'))
        .rejects.toThrow();
    });

    it('应该正确解析 variables JSON', async () => {
      // Arrange
      const mockPrompt: ManasimPromptRow = {
        id: 'prompt-1',
        name: '行为驱动器',
        prompt_type: 'behavior_driver',
        template: '模板内容',
        variables: JSON.stringify(['dialog_history', 'key_behaviours', 'negative_behaviours']),
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      (db.get as jest.Mock).mockResolvedValue(mockPrompt);

      // Act
      const result = await manasimPromptService.getPromptByType('behavior_driver');

      // Assert
      expect(result.variables).toEqual(['dialog_history', 'key_behaviours', 'negative_behaviours']);
    });
  });

  // ========== getAllPrompts 测试 ==========
  describe('getAllPrompts', () => {
    it('应该返回所有提示词', async () => {
      // Arrange
      const mockPrompts: ManasimPromptRow[] = [
        {
          id: 'prompt-1',
          name: '信息提取器',
          prompt_type: 'info_extractor',
          template: '模板1',
          variables: '[]',
          is_active: 1,
          version: 1,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        },
        {
          id: 'prompt-2',
          name: '行为驱动器',
          prompt_type: 'behavior_driver',
          template: '模板2',
          variables: '[]',
          is_active: 1,
          version: 1,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        }
      ];
      (db.all as jest.Mock).mockResolvedValue(mockPrompts);

      // Act
      const result = await manasimPromptService.getAllPrompts();

      // Assert
      expect(result).toHaveLength(2);
      expect(result[0]!.prompt_type).toBe('info_extractor');
      expect(result[1]!.prompt_type).toBe('behavior_driver');
    });
  });

  // ========== renderPrompt 测试 ==========
  describe('renderPrompt', () => {
    it('应该正确替换变量', () => {
      // Arrange
      const template = '你好，{{name}}！今天是{{date}}。';
      const variables = { name: '小明', date: '星期一' };

      // Act
      const result = manasimPromptService.renderPrompt(template, variables);

      // Assert
      expect(result).toBe('你好，小明！今天是星期一。');
    });

    it('应该处理多个相同变量', () => {
      // Arrange
      const template = '{{name}}说：我是{{name}}。';
      const variables = { name: '小李' };

      // Act
      const result = manasimPromptService.renderPrompt(template, variables);

      // Assert
      expect(result).toBe('小李说：我是小李。');
    });

    it('应该保留未提供的变量占位符', () => {
      // Arrange
      const template = '你好，{{name}}！{{未知变量}}';
      const variables = { name: '小明' };

      // Act
      const result = manasimPromptService.renderPrompt(template, variables);

      // Assert
      expect(result).toBe('你好，小明！{{未知变量}}');
    });

    it('应该处理空变量对象', () => {
      // Arrange
      const template = '原始模板{{var}}';
      const variables = {};

      // Act
      const result = manasimPromptService.renderPrompt(template, variables);

      // Assert
      expect(result).toBe('原始模板{{var}}');
    });

    it('应该处理 JSON 类型的变量值', () => {
      // Arrange
      const template = '认知状态：{{cognitive_state}}';
      const cognitiveState = { trust: { level: 3, summary: '中等信任' } };
      const variables = { cognitive_state: JSON.stringify(cognitiveState) };

      // Act
      const result = manasimPromptService.renderPrompt(template, variables);

      // Assert
      expect(result).toContain('"trust"');
      expect(result).toContain('"level":3');
    });
  });

  // ========== updatePrompt 测试 ==========
  describe('updatePrompt', () => {
    it('应该成功更新提示词模板', async () => {
      // Arrange
      const mockPrompt: ManasimPromptRow = {
        id: 'prompt-1',
        name: '信息提取器',
        prompt_type: 'info_extractor',
        template: '旧模板',
        variables: '[]',
        is_active: 1,
        version: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      (db.get as jest.Mock).mockResolvedValue(mockPrompt);
      (db.run as jest.Mock).mockResolvedValue(undefined);

      // Act
      await manasimPromptService.updatePrompt('prompt-1', { template: '新模板' });

      // Assert
      expect(db.run).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE manasim_prompts'),
        expect.arrayContaining(['新模板'])
      );
    });

    it('当提示词不存在时应该抛出错误', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act & Assert
      await expect(manasimPromptService.updatePrompt('non-existent', { template: '新模板' }))
        .rejects.toThrow();
    });
  });
});






























