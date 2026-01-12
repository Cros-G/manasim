/**
 * ManaSim Simulator Service 单元测试
 */

import { manasimSimulatorService } from '../../src/services/manasimSimulatorService';

// Mock database
jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn()
  }
}));

import { db } from '../../src/models/database';

const mockDb = db as jest.Mocked<typeof db>;

describe('ManasimSimulatorService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============================================================================
  // 获取所有 Simulator
  // ============================================================================
  describe('getAllSimulators', () => {
    it('应该返回所有 Simulator', async () => {
      const mockRows = [
        {
          id: 'sim1',
          name: '专业学员',
          description: '描述1',
          system_prompt: '提示词1',
          model: 'qwen-plus',
          sort_order: 0,
          is_active: 1,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z'
        },
        {
          id: 'sim2',
          name: '新手学员',
          description: '描述2',
          system_prompt: '提示词2',
          model: 'qwen-turbo',
          sort_order: 1,
          is_active: 1,
          created_at: '2026-01-02T00:00:00.000Z',
          updated_at: '2026-01-02T00:00:00.000Z'
        }
      ];
      mockDb.all.mockResolvedValue(mockRows);

      const result = await manasimSimulatorService.getAllSimulators();

      expect(mockDb.all).toHaveBeenCalledWith(
        'SELECT * FROM manasim_simulators ORDER BY sort_order ASC, created_at ASC'
      );
      expect(result).toHaveLength(2);
      expect(result[0]!.name).toBe('专业学员');
      expect(result[0]!.is_active).toBe(true);
      expect(result[1]!.name).toBe('新手学员');
    });

    it('应该返回空数组（无数据）', async () => {
      mockDb.all.mockResolvedValue([]);

      const result = await manasimSimulatorService.getAllSimulators();

      expect(result).toHaveLength(0);
    });
  });

  // ============================================================================
  // 获取单个 Simulator
  // ============================================================================
  describe('getSimulatorById', () => {
    it('应该返回指定 Simulator', async () => {
      const mockRow = {
        id: 'sim1',
        name: '专业学员',
        description: '描述',
        system_prompt: '提示词',
        model: 'qwen-plus',
        sort_order: 0,
        is_active: 1,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z'
      };
      mockDb.get.mockResolvedValue(mockRow);

      const result = await manasimSimulatorService.getSimulatorById('sim1');

      expect(mockDb.get).toHaveBeenCalledWith(
        'SELECT * FROM manasim_simulators WHERE id = ?',
        ['sim1']
      );
      expect(result).not.toBeNull();
      expect(result!.name).toBe('专业学员');
    });

    it('应该返回 null（不存在）', async () => {
      mockDb.get.mockResolvedValue(undefined);

      const result = await manasimSimulatorService.getSimulatorById('nonexistent');

      expect(result).toBeNull();
    });
  });

  // ============================================================================
  // 创建 Simulator
  // ============================================================================
  describe('createSimulator', () => {
    it('应该创建新 Simulator（使用默认模型）', async () => {
      mockDb.get.mockResolvedValue({ max_order: 2 });
      mockDb.run.mockResolvedValue({ changes: 1 } as any);

      const result = await manasimSimulatorService.createSimulator({
        name: '测试学员',
        description: '测试描述',
        system_prompt: '测试提示词'
      });

      expect(result.name).toBe('测试学员');
      expect(result.model).toBe('qwen-plus'); // 默认模型
      expect(result.sort_order).toBe(3); // max_order + 1
      expect(result.is_active).toBe(true);
    });

    it('应该创建新 Simulator（指定模型）', async () => {
      mockDb.get.mockResolvedValue({ max_order: null }); // 没有现有数据
      mockDb.run.mockResolvedValue({ changes: 1 } as any);

      const result = await manasimSimulatorService.createSimulator({
        name: '测试学员',
        system_prompt: '测试提示词',
        model: 'gpt-4o-mini'
      });

      expect(result.model).toBe('gpt-4o-mini');
      expect(result.sort_order).toBe(0); // 第一个
    });
  });

  // ============================================================================
  // 更新 Simulator
  // ============================================================================
  describe('updateSimulator', () => {
    it('应该更新 Simulator', async () => {
      // 第一次调用返回 existing
      mockDb.get
        .mockResolvedValueOnce({
          id: 'sim1',
          name: '旧名称',
          description: '旧描述',
          system_prompt: '旧提示词',
          model: 'qwen-plus',
          sort_order: 0,
          is_active: 1,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z'
        })
        // 第二次调用返回更新后的数据
        .mockResolvedValueOnce({
          id: 'sim1',
          name: '新名称',
          description: '新描述',
          system_prompt: '新提示词',
          model: 'gpt-4o-mini',
          sort_order: 0,
          is_active: 0,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-12T00:00:00.000Z'
        });
      mockDb.run.mockResolvedValue({ changes: 1 } as any);

      const result = await manasimSimulatorService.updateSimulator('sim1', {
        name: '新名称',
        description: '新描述',
        system_prompt: '新提示词',
        model: 'gpt-4o-mini',
        is_active: false
      });

      expect(result).not.toBeNull();
      expect(result!.name).toBe('新名称');
      expect(result!.is_active).toBe(false);
    });

    it('应该返回 null（不存在）', async () => {
      mockDb.get.mockResolvedValue(undefined);

      const result = await manasimSimulatorService.updateSimulator('nonexistent', {
        name: '新名称'
      });

      expect(result).toBeNull();
    });
  });

  // ============================================================================
  // 删除 Simulator
  // ============================================================================
  describe('deleteSimulator', () => {
    it('应该删除 Simulator', async () => {
      // 先检查存在性
      mockDb.get.mockResolvedValueOnce({
        id: 'sim1',
        name: '专业学员',
        description: '描述',
        system_prompt: '提示词',
        model: 'qwen-plus',
        sort_order: 0,
        is_active: 1,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z'
      });
      mockDb.run.mockResolvedValue(undefined);

      const result = await manasimSimulatorService.deleteSimulator('sim1');

      expect(mockDb.run).toHaveBeenCalledWith(
        'DELETE FROM manasim_simulators WHERE id = ?',
        ['sim1']
      );
      expect(result).toBe(true);
    });

    it('应该返回 false（不存在）', async () => {
      mockDb.get.mockResolvedValue(undefined);

      const result = await manasimSimulatorService.deleteSimulator('nonexistent');

      expect(result).toBe(false);
    });
  });
});

