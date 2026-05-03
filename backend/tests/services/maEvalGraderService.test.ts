/**
 * MA Eval Grader Service 单元测试
 */

import { db } from '../../src/models/database';

jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn(),
  }
}));

jest.mock('uuid', () => ({
  v4: jest.fn(() => 'test-uuid-1234'),
}));

const mockDb = db as jest.Mocked<typeof db>;

import { maEvalGraderService } from '../../src/services/maEvalGraderService';

describe('MAEvalGraderService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // getAllGraders
  // =========================================================================
  describe('getAllGraders', () => {
    it('should return mapped graders sorted by preset then date', async () => {
      mockDb.all.mockResolvedValue([
        {
          id: 'g1', name: '对话真实性', description: 'desc',
          prompt_template: 'template', grader_type: 'conversation',
          applicable_node_types: null, is_preset: 1, is_active: 1,
          created_at: '2025-01-01', updated_at: '2025-01-01',
        },
      ] as any);

      const result = await maEvalGraderService.getAllGraders();

      expect(result).toHaveLength(1);
      const g = result[0]!;
      expect(g.id).toBe('g1');
      expect(g.is_preset).toBe(true);
      expect(g.is_active).toBe(true);
      expect(g.applicable_node_types).toBeNull();
      expect(mockDb.all).toHaveBeenCalledWith(
        expect.stringContaining('ma_eval_graders')
      );
    });

    it('should return empty array when no graders exist', async () => {
      mockDb.all.mockResolvedValue([] as any);
      const result = await maEvalGraderService.getAllGraders();
      expect(result).toEqual([]);
    });
  });

  // =========================================================================
  // getGraderById
  // =========================================================================
  describe('getGraderById', () => {
    it('should return grader when found', async () => {
      mockDb.get.mockResolvedValue({
        id: 'g1', name: 'test', description: null,
        prompt_template: 'tpl', grader_type: 'llm_node',
        applicable_node_types: '["ma_customer"]',
        is_preset: 0, is_active: 1,
        created_at: '2025-01-01', updated_at: '2025-01-01',
      } as any);

      const result = await maEvalGraderService.getGraderById('g1');

      expect(result).not.toBeNull();
      expect(result!.grader_type).toBe('llm_node');
      expect(result!.applicable_node_types).toEqual(['ma_customer']);
    });

    it('should return null when not found', async () => {
      mockDb.get.mockResolvedValue(undefined as any);
      const result = await maEvalGraderService.getGraderById('nonexistent');
      expect(result).toBeNull();
    });
  });

  // =========================================================================
  // getGradersByIds
  // =========================================================================
  describe('getGradersByIds', () => {
    it('should return empty for empty input', async () => {
      const result = await maEvalGraderService.getGradersByIds([]);
      expect(result).toEqual([]);
      expect(mockDb.all).not.toHaveBeenCalled();
    });

    it('should return matching graders with correct placeholders', async () => {
      mockDb.all.mockResolvedValue([
        {
          id: 'g1', name: 'A', description: null,
          prompt_template: 't', grader_type: 'conversation',
          applicable_node_types: null, is_preset: 0, is_active: 1,
          created_at: '2025-01-01', updated_at: '2025-01-01',
        },
      ] as any);

      const result = await maEvalGraderService.getGradersByIds(['g1', 'g2']);
      expect(result).toHaveLength(1);
      expect(mockDb.all).toHaveBeenCalledWith(
        expect.stringContaining('IN (?,?)'),
        ['g1', 'g2']
      );
    });
  });

  // =========================================================================
  // createGrader
  // =========================================================================
  describe('createGrader', () => {
    it('should create conversation grader with defaults', async () => {
      const result = await maEvalGraderService.createGrader({
        name: 'New Grader',
        prompt_template: 'Evaluate {{dialog_history}}',
      });

      expect(result.id).toBe('test-uuid-1234');
      expect(result.name).toBe('New Grader');
      expect(result.grader_type).toBe('conversation');
      expect(result.applicable_node_types).toBeNull();
      expect(result.is_preset).toBe(false);
      expect(result.is_active).toBe(true);
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO ma_eval_graders'),
        expect.arrayContaining(['test-uuid-1234', 'New Grader'])
      );
    });

    it('should create llm_node grader with node types', async () => {
      const result = await maEvalGraderService.createGrader({
        name: 'Node Grader',
        prompt_template: 'Evaluate {{llm_output}}',
        grader_type: 'llm_node',
        applicable_node_types: ['ma_customer', 'ma_simulator'],
      });

      expect(result.grader_type).toBe('llm_node');
      expect(result.applicable_node_types).toEqual(['ma_customer', 'ma_simulator']);
    });
  });

  // =========================================================================
  // updateGrader
  // =========================================================================
  describe('updateGrader', () => {
    it('should update only specified fields', async () => {
      mockDb.get
        .mockResolvedValueOnce({
          id: 'g1', name: 'Old', description: 'old desc',
          prompt_template: 'old tpl', grader_type: 'conversation',
          applicable_node_types: null, is_preset: 0, is_active: 1,
          created_at: '2025-01-01', updated_at: '2025-01-01',
        } as any)
        .mockResolvedValueOnce({
          id: 'g1', name: 'Updated Name', description: 'old desc',
          prompt_template: 'old tpl', grader_type: 'conversation',
          applicable_node_types: null, is_preset: 0, is_active: 1,
          created_at: '2025-01-01', updated_at: '2025-01-02',
        } as any);

      const result = await maEvalGraderService.updateGrader('g1', {
        name: 'Updated Name',
      });

      expect(result).not.toBeNull();
      expect(result!.name).toBe('Updated Name');
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE ma_eval_graders'),
        expect.arrayContaining(['Updated Name'])
      );
    });

    it('should return null when grader not found', async () => {
      mockDb.get.mockResolvedValue(undefined as any);
      const result = await maEvalGraderService.updateGrader('nope', { name: 'x' });
      expect(result).toBeNull();
    });

    it('should throw on preset grader update', async () => {
      mockDb.get.mockResolvedValue({
        id: 'g1', name: 'Preset', description: null,
        prompt_template: 'tpl', grader_type: 'conversation',
        applicable_node_types: null, is_preset: 1, is_active: 1,
        created_at: '2025-01-01', updated_at: '2025-01-01',
      } as any);

      await expect(
        maEvalGraderService.updateGrader('g1', { name: 'Hack' })
      ).rejects.toThrow('预置');
    });
  });

  // =========================================================================
  // deleteGrader
  // =========================================================================
  describe('deleteGrader', () => {
    it('should delete non-preset grader', async () => {
      mockDb.get.mockResolvedValue({
        id: 'g1', name: 'Custom', is_preset: 0,
      } as any);

      await maEvalGraderService.deleteGrader('g1');
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM ma_eval_graders'),
        ['g1']
      );
    });

    it('should throw on preset grader delete', async () => {
      mockDb.get.mockResolvedValue({
        id: 'g1', name: 'Preset', is_preset: 1,
      } as any);

      await expect(
        maEvalGraderService.deleteGrader('g1')
      ).rejects.toThrow('预置');
    });

    it('should throw when grader not found', async () => {
      mockDb.get.mockResolvedValue(undefined as any);
      await expect(
        maEvalGraderService.deleteGrader('nope')
      ).rejects.toThrow('不存在');
    });
  });

  // =========================================================================
  // mapRow (tested via getAllGraders)
  // =========================================================================
  describe('mapRow edge cases', () => {
    it('should parse applicable_node_types JSON correctly', async () => {
      mockDb.all.mockResolvedValue([
        {
          id: 'g1', name: 'N', description: null,
          prompt_template: 't', grader_type: 'llm_node',
          applicable_node_types: '["ma_facilitator_trust","ma_customer"]',
          is_preset: 0, is_active: 0,
          created_at: '2025-01-01', updated_at: '2025-01-01',
        },
      ] as any);

      const result = await maEvalGraderService.getAllGraders();
      const g = result[0]!;
      expect(g.applicable_node_types).toEqual(['ma_facilitator_trust', 'ma_customer']);
      expect(g.is_active).toBe(false);
      expect(g.is_preset).toBe(false);
    });

    it('should handle malformed JSON gracefully', async () => {
      mockDb.all.mockResolvedValue([
        {
          id: 'g1', name: 'N', description: null,
          prompt_template: 't', grader_type: 'conversation',
          applicable_node_types: 'not-json',
          is_preset: 0, is_active: 1,
          created_at: '2025-01-01', updated_at: '2025-01-01',
        },
      ] as any);

      const result = await maEvalGraderService.getAllGraders();
      expect(result[0]!.applicable_node_types).toBeNull();
    });
  });
});
