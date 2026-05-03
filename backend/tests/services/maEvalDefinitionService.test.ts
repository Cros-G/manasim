/**
 * MA Eval Definition Service 单元测试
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
  v4: jest.fn(() => 'test-uuid'),
}));

const mockDb = db as jest.Mocked<typeof db>;

import { maEvalDefinitionService } from '../../src/services/maEvalDefinitionService';

describe('MAEvalDefinitionService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // Eval Definition CRUD
  // =========================================================================
  describe('getAllDefinitions', () => {
    it('should return all definitions', async () => {
      mockDb.all.mockResolvedValue([
        { id: 'e1', name: 'Eval1', description: 'test', is_active: 1,
          created_at: '2025-01-01', updated_at: '2025-01-01' },
      ] as any);

      const result = await maEvalDefinitionService.getAllDefinitions();
      expect(result).toHaveLength(1);
      expect(result[0]!.is_active).toBe(true);
      expect(mockDb.all).toHaveBeenCalledWith(
        expect.stringContaining('ma_eval_definitions')
      );
    });
  });

  describe('getDefinitionById', () => {
    it('should return definition with tasks when found', async () => {
      mockDb.get.mockResolvedValue({
        id: 'e1', name: 'Eval1', description: null, is_active: 1,
        created_at: '2025-01-01', updated_at: '2025-01-01',
      } as any);

      // Tasks query
      mockDb.all
        .mockResolvedValueOnce([
          {
            id: 't1', eval_id: 'e1', scene_id: 's1', simulator_id: 'sim1',
            max_turns: 20, trial_count: 3, model: 'qwen-plus',
            facilitator_mode: 'multi', ending_mode: 'natural', sort_order: 0,
            created_at: '2025-01-01', scene_name: 'Scene1', simulator_name: 'Sim1',
          },
        ] as any)
        // Grader IDs for eval
        .mockResolvedValueOnce([{ grader_id: 'g1' }] as any)
        // Grader IDs for task
        .mockResolvedValueOnce([{ grader_id: 'g2' }] as any)
        // Node grader configs for task
        .mockResolvedValueOnce([{ grader_id: 'g3', node_type: 'ma_customer' }] as any);

      const result = await maEvalDefinitionService.getDefinitionById('e1');
      expect(result).not.toBeNull();
      expect(result!.name).toBe('Eval1');
      expect(result!.tasks).toHaveLength(1);
      expect(result!.grader_ids).toEqual(['g1']);
      expect(result!.tasks[0]!.grader_ids).toEqual(['g2']);
      expect(result!.tasks[0]!.node_grader_configs).toEqual([
        { grader_id: 'g3', node_type: 'ma_customer' },
      ]);
    });

    it('should return null when not found', async () => {
      mockDb.get.mockResolvedValue(undefined as any);
      const result = await maEvalDefinitionService.getDefinitionById('nope');
      expect(result).toBeNull();
    });
  });

  describe('createDefinition', () => {
    it('should create and return definition', async () => {
      const result = await maEvalDefinitionService.createDefinition({
        name: 'New Eval',
        description: 'desc',
      });

      expect(result.id).toBe('test-uuid');
      expect(result.name).toBe('New Eval');
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO ma_eval_definitions'),
        expect.any(Array)
      );
    });
  });

  describe('deleteDefinition', () => {
    it('should delete by id', async () => {
      await maEvalDefinitionService.deleteDefinition('e1');
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM ma_eval_definitions'),
        ['e1']
      );
    });
  });

  // =========================================================================
  // Task CRUD
  // =========================================================================
  describe('createTask', () => {
    it('should create task with defaults', async () => {
      const result = await maEvalDefinitionService.createTask('e1', {
        scene_id: 's1',
        simulator_id: 'sim1',
      });

      expect(result.eval_id).toBe('e1');
      expect(result.scene_id).toBe('s1');
      expect(result.max_turns).toBe(20);
      expect(result.facilitator_mode).toBe('multi');
      expect(result.ending_mode).toBe('natural');
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO ma_eval_tasks'),
        expect.any(Array)
      );
    });

    it('should create task with custom values', async () => {
      const result = await maEvalDefinitionService.createTask('e1', {
        scene_id: 's1',
        simulator_id: 'sim1',
        max_turns: 10,
        trial_count: 5,
        facilitator_mode: 'single',
        ending_mode: 'turns',
      });

      expect(result.max_turns).toBe(10);
      expect(result.trial_count).toBe(5);
      expect(result.facilitator_mode).toBe('single');
      expect(result.ending_mode).toBe('turns');
    });
  });

  describe('deleteTask', () => {
    it('should delete task by id', async () => {
      await maEvalDefinitionService.deleteTask('t1');
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM ma_eval_tasks'),
        ['t1']
      );
    });
  });

  // =========================================================================
  // Grader associations
  // =========================================================================
  describe('setDefinitionGraders', () => {
    it('should replace graders for definition', async () => {
      await maEvalDefinitionService.setDefinitionGraders('e1', ['g1', 'g2']);

      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM ma_eval_definition_graders'),
        ['e1']
      );
      // Two inserts
      expect(mockDb.run).toHaveBeenCalledTimes(3);
    });

    it('should clear graders when empty array', async () => {
      await maEvalDefinitionService.setDefinitionGraders('e1', []);
      expect(mockDb.run).toHaveBeenCalledTimes(1); // only delete
    });
  });

  describe('setTaskGraders', () => {
    it('should replace graders for task', async () => {
      await maEvalDefinitionService.setTaskGraders('t1', ['g1']);
      expect(mockDb.run).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM ma_eval_task_graders'),
        ['t1']
      );
    });
  });

  describe('getEffectiveGraders', () => {
    it('should merge eval-level and task-level graders, dedup by id', async () => {
      // Eval grader IDs
      mockDb.all
        .mockResolvedValueOnce([{ grader_id: 'g1' }, { grader_id: 'g2' }] as any)
        // Task grader IDs
        .mockResolvedValueOnce([{ grader_id: 'g2' }, { grader_id: 'g3' }] as any);

      const ids = await maEvalDefinitionService.getEffectiveGraderIds('t1', 'e1');
      expect(ids).toEqual(['g1', 'g2', 'g3']);
    });
  });
});
