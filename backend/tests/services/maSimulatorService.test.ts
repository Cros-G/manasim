/**
 * MA Simulator Service 单元测试
 */

import { MASimulatorService } from '../../src/services/maSimulatorService';
import { db } from '../../src/models/database';

jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn(),
  }
}));

const mockDb = db as jest.Mocked<typeof db>;

describe('MASimulatorService', () => {
  let service: MASimulatorService;

  beforeEach(() => {
    service = new MASimulatorService();
    jest.clearAllMocks();
  });

  // ============================================================================
  // getAllSimulators
  // ============================================================================
  describe('getAllSimulators', () => {
    it('should return all simulators mapped from rows', async () => {
      mockDb.all.mockResolvedValue([
        {
          id: 'sim-1', name: '专业销售', description: '擅长产品介绍',
          system_prompt: 'You are...', model: 'qwen-plus',
          tags: '["专业型"]', variant: 'classic', sort_order: 0,
          is_active: 1, created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z'
        }
      ]);

      const result = await service.getAllSimulators();

      expect(result).toHaveLength(1);
      const sim = result[0]!;
      expect(sim.id).toBe('sim-1');
      expect(sim.tags).toEqual(['专业型']);
      expect(sim.is_active).toBe(true);
      expect(sim.variant).toBe('classic');
      expect(mockDb.all).toHaveBeenCalledWith(
        expect.stringContaining('ma_simulators')
      );
    });

    it('should return empty array when no simulators exist', async () => {
      mockDb.all.mockResolvedValue([]);
      const result = await service.getAllSimulators();
      expect(result).toEqual([]);
    });
  });

  // ============================================================================
  // getSimulatorById
  // ============================================================================
  describe('getSimulatorById', () => {
    it('should return simulator when found', async () => {
      mockDb.get.mockResolvedValue({
        id: 'sim-1', name: 'Test', description: null,
        system_prompt: 'prompt', model: 'qwen-plus',
        tags: '[]', variant: null, sort_order: 0,
        is_active: 1, created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z'
      });

      const result = await service.getSimulatorById('sim-1');
      expect(result).not.toBeNull();
      expect(result!.id).toBe('sim-1');
    });

    it('should return null when not found', async () => {
      mockDb.get.mockResolvedValue(undefined);
      const result = await service.getSimulatorById('nonexistent');
      expect(result).toBeNull();
    });
  });

  // ============================================================================
  // createSimulator
  // ============================================================================
  describe('createSimulator', () => {
    it('should create a simulator with defaults', async () => {
      mockDb.get.mockResolvedValue({ max_order: 2 });
      mockDb.run.mockResolvedValue(undefined);

      const result = await service.createSimulator({
        name: '新销售',
        system_prompt: 'You are a sales rep.'
      });

      expect(result.name).toBe('新销售');
      expect(result.model).toBe('qwen-plus');
      expect(result.tags).toEqual([]);
      expect(result.variant).toBeNull();
      expect(result.sort_order).toBe(3);
      expect(result.is_active).toBe(true);
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO ma_simulators'),
        expect.any(Array)
      );
    });

    it('should create with custom tags, model and variant', async () => {
      mockDb.get.mockResolvedValue({ max_order: null });
      mockDb.run.mockResolvedValue(undefined);

      const result = await service.createSimulator({
        name: 'H版销售',
        system_prompt: 'prompt',
        model: 'qwen-max',
        tags: ['激进型', '高效'],
        variant: 'h'
      });

      expect(result.model).toBe('qwen-max');
      expect(result.tags).toEqual(['激进型', '高效']);
      expect(result.variant).toBe('h');
      expect(result.sort_order).toBe(0);
    });
  });

  // ============================================================================
  // updateSimulator
  // ============================================================================
  describe('updateSimulator', () => {
    const existingRow = {
      id: 'sim-1', name: 'Old', description: null,
      system_prompt: 'old prompt', model: 'qwen-plus',
      tags: '[]', variant: 'classic', sort_order: 0,
      is_active: 1, created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z'
    };

    it('should update specified fields only', async () => {
      mockDb.get
        .mockResolvedValueOnce(existingRow)   // first call: check exists
        .mockResolvedValueOnce({ ...existingRow, name: 'New Name' }); // second call: return updated
      mockDb.run.mockResolvedValue(undefined);

      const result = await service.updateSimulator('sim-1', { name: 'New Name' });

      expect(result).not.toBeNull();
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE ma_simulators SET'),
        expect.arrayContaining(['New Name'])
      );
    });

    it('should return null for nonexistent simulator', async () => {
      mockDb.get.mockResolvedValue(undefined);
      const result = await service.updateSimulator('nonexistent', { name: 'X' });
      expect(result).toBeNull();
    });

    it('should return existing if no fields to update', async () => {
      mockDb.get.mockResolvedValue(existingRow);
      const result = await service.updateSimulator('sim-1', {});
      expect(result).not.toBeNull();
      expect(mockDb.run).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // deleteSimulator
  // ============================================================================
  describe('deleteSimulator', () => {
    it('should delete and return true when exists', async () => {
      mockDb.get.mockResolvedValue({
        id: 'sim-1', name: 'X', description: null,
        system_prompt: 'p', model: 'qwen-plus',
        tags: '[]', variant: null, sort_order: 0,
        is_active: 1, created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z'
      });
      mockDb.run.mockResolvedValue(undefined);

      const result = await service.deleteSimulator('sim-1');
      expect(result).toBe(true);
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM ma_simulators'),
        ['sim-1']
      );
    });

    it('should return false when not found', async () => {
      mockDb.get.mockResolvedValue(undefined);
      const result = await service.deleteSimulator('nonexistent');
      expect(result).toBe(false);
      expect(mockDb.run).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // mapRow edge cases
  // ============================================================================
  describe('mapRow edge cases', () => {
    it('should handle malformed tags JSON gracefully', async () => {
      mockDb.all.mockResolvedValue([
        {
          id: 'sim-bad', name: 'Bad', description: null,
          system_prompt: 'p', model: 'qwen-plus',
          tags: 'not valid json', variant: null, sort_order: 0,
          is_active: 0, created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z'
        }
      ]);

      const result = await service.getAllSimulators();
      const sim = result[0]!;
      expect(sim.tags).toEqual([]);
      expect(sim.is_active).toBe(false);
    });
  });
});
