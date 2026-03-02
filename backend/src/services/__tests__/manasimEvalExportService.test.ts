/**
 * ManaSim Eval 导出服务测试
 * 
 * 测试导出功能：
 * 1. 导出单次执行报告（JSON）
 * 2. 导出单次执行报告（CSV）
 * 3. 导出 Eval 定义
 * 4. 导入 Eval 定义
 */

import { ManasimEvalExportService } from '../manasimEvalExportService';

// Mock 数据
const mockRunData = {
  id: 'run-001',
  eval_id: 'eval-001',
  eval_name_snapshot: '测试 Eval',
  status: 'completed',
  total_tasks: 2,
  completed_tasks: 2,
  total_trials: 4,
  completed_trials: 4,
  started_at: '2026-01-22T10:00:00.000Z',
  completed_at: '2026-01-22T10:15:00.000Z',
  created_at: '2026-01-22T10:00:00.000Z',
  trials: [
    {
      id: 'trial-001',
      run_id: 'run-001',
      task_id: 'task-001',
      trial_number: 1,
      conversation_id: 'conv-001',
      status: 'completed',
      started_at: '2026-01-22T10:01:00.000Z',
      completed_at: '2026-01-22T10:05:00.000Z',
      scenario_title: '场景A',
      simulator_name: 'Simulator 1',
      grades: [
        {
          id: 'grade-001',
          trial_id: 'trial-001',
          grader_id: 'grader-001',
          grader_name_snapshot: '对话自然度',
          score: 4,
          reason: '对话流畅自然',
          status: 'completed',
          model_used: 'qwen-plus',
          duration_ms: 1500
        },
        {
          id: 'grade-002',
          trial_id: 'trial-001',
          grader_id: 'grader-002',
          grader_name_snapshot: '情绪一致性',
          score: 5,
          reason: '情绪表达一致',
          status: 'completed',
          model_used: 'qwen-plus',
          duration_ms: 1200
        }
      ],
      messages: [
        { role: 'assistant', content: '您好，请问有什么可以帮您？' },
        { role: 'user', content: '我想了解一下降糖方案' },
        { role: 'assistant', content: '好的，我来为您介绍一下...' }
      ]
    },
    {
      id: 'trial-002',
      run_id: 'run-001',
      task_id: 'task-001',
      trial_number: 2,
      conversation_id: 'conv-002',
      status: 'completed',
      started_at: '2026-01-22T10:06:00.000Z',
      completed_at: '2026-01-22T10:10:00.000Z',
      scenario_title: '场景A',
      simulator_name: 'Simulator 1',
      grades: [
        {
          id: 'grade-003',
          trial_id: 'trial-002',
          grader_id: 'grader-001',
          grader_name_snapshot: '对话自然度',
          score: 5,
          reason: '非常自然',
          status: 'completed',
          model_used: 'qwen-plus',
          duration_ms: 1300
        },
        {
          id: 'grade-004',
          trial_id: 'trial-002',
          grader_id: 'grader-002',
          grader_name_snapshot: '情绪一致性',
          score: 4,
          reason: '基本一致',
          status: 'completed',
          model_used: 'qwen-plus',
          duration_ms: 1100
        }
      ],
      messages: [
        { role: 'assistant', content: '欢迎咨询' },
        { role: 'user', content: '谢谢' }
      ]
    }
  ]
};

const mockEvalDefinition = {
  id: 'eval-001',
  name: '核心场景测试',
  description: '测试核心场景的稳定性',
  is_active: true,
  created_at: '2026-01-20T10:00:00.000Z',
  updated_at: '2026-01-20T10:00:00.000Z',
  tasks: [
    {
      id: 'task-001',
      eval_id: 'eval-001',
      scenario_id: 'scenario-001',
      simulator_id: 'sim-001',
      max_turns: 10,
      trial_count: 3,
      sort_order: 0,
      scenario_title: '场景A',
      simulator_name: 'Simulator 1',
      graders: [
        { id: 'grader-001', name: '对话自然度' },
        { id: 'grader-002', name: '情绪一致性' }
      ]
    }
  ]
};

describe('ManasimEvalExportService', () => {
  let exportService: ManasimEvalExportService;

  beforeEach(() => {
    exportService = new ManasimEvalExportService();
  });

  // ============================================================================
  // 1. JSON 导出测试
  // ============================================================================
  describe('exportRunToJSON', () => {
    it('应该正确导出执行报告为 JSON 格式', () => {
      const result = exportService.exportRunToJSON(mockRunData);
      
      // 验证返回的是有效 JSON 字符串
      expect(() => JSON.parse(result)).not.toThrow();
      
      const parsed = JSON.parse(result);
      
      // 验证基本字段
      expect(parsed.eval_name).toBe('测试 Eval');
      expect(parsed.status).toBe('completed');
      expect(parsed.total_trials).toBe(4);
      expect(parsed.completed_trials).toBe(4);
      
      // 验证统计数据
      expect(parsed.summary).toBeDefined();
      expect(parsed.summary.average_scores).toBeDefined();
      
      // 验证 trials 数据
      expect(parsed.trials).toHaveLength(2);
      expect(parsed.trials[0].grades).toHaveLength(2);

      // 验证 conversation 数据
      expect(parsed.trials[0].conversation).toHaveLength(3);
      expect(parsed.trials[0].conversation[0]).toEqual({
        turn: 1,
        role: 'assistant',
        content: '您好，请问有什么可以帮您？'
      });
      expect(parsed.trials[1].conversation).toHaveLength(2);
    });

    it('应该正确计算平均分', () => {
      const result = exportService.exportRunToJSON(mockRunData);
      const parsed = JSON.parse(result);
      
      // 对话自然度: (4 + 5) / 2 = 4.5
      // 情绪一致性: (5 + 4) / 2 = 4.5
      expect(parsed.summary.average_scores['对话自然度']).toBe(4.5);
      expect(parsed.summary.average_scores['情绪一致性']).toBe(4.5);
    });

    it('应该在 trial 无 messages 时导出空 conversation', () => {
      const dataNoMessages = {
        ...mockRunData,
        trials: mockRunData.trials.map(t => {
          const { messages, ...rest } = t;
          return { ...rest, grades: t.grades };
        })
      };
      const result = exportService.exportRunToJSON(dataNoMessages);
      const parsed = JSON.parse(result);

      expect(parsed.trials[0].conversation).toEqual([]);
      expect(parsed.trials[1].conversation).toEqual([]);
    });

    it('应该包含导出时间戳', () => {
      const result = exportService.exportRunToJSON(mockRunData);
      const parsed = JSON.parse(result);
      
      expect(parsed.exported_at).toBeDefined();
      expect(new Date(parsed.exported_at)).toBeInstanceOf(Date);
    });
  });

  // ============================================================================
  // 2. CSV 导出测试
  // ============================================================================
  describe('exportRunToCSV', () => {
    it('应该正确导出执行报告为 CSV 格式', () => {
      const result = exportService.exportRunToCSV(mockRunData);
      
      // 验证 Grades section
      expect(result).toContain('--- Grades ---');
      expect(result).toContain('Trial ID');
      expect(result).toContain('Grader');
      expect(result).toContain('Score');
      
      // 验证 Conversations section
      expect(result).toContain('--- Conversations ---');
      expect(result).toContain('Turn');
      expect(result).toContain('Role');
      expect(result).toContain('Content');
      
      // 验证对话内容被包含
      expect(result).toContain('您好，请问有什么可以帮您？');
      expect(result).toContain('我想了解一下降糖方案');
    });

    it('应该正确处理包含英文逗号的内容', () => {
      const dataWithComma = {
        ...mockRunData,
        trials: [{
          id: 'trial-001',
          run_id: 'run-001',
          task_id: 'task-001',
          trial_number: 1,
          conversation_id: 'conv-001',
          status: 'completed',
          scenario_title: '场景A',
          simulator_name: 'Simulator 1',
          grades: [{
            id: 'grade-001',
            trial_id: 'trial-001',
            grader_id: 'grader-001',
            grader_name_snapshot: '对话自然度',
            score: 4,
            reason: 'good, natural, fluent',  // 英文逗号需要转义
            status: 'completed',
            model_used: 'qwen-plus',
            duration_ms: 1500
          }]
        }]
      };
      
      const result = exportService.exportRunToCSV(dataWithComma);
      
      // 包含英文逗号的内容应该被引号包裹
      expect(result).toContain('"good, natural, fluent"');
    });

    it('应该正确处理包含引号的内容', () => {
      const dataWithQuote = {
        ...mockRunData,
        trials: [{
          id: 'trial-001',
          run_id: 'run-001',
          task_id: 'task-001',
          trial_number: 1,
          conversation_id: 'conv-001',
          status: 'completed',
          scenario_title: '场景A',
          simulator_name: 'Simulator 1',
          grades: [{
            id: 'grade-001',
            trial_id: 'trial-001',
            grader_id: 'grader-001',
            grader_name_snapshot: '对话自然度',
            score: 4,
            reason: '对话"非常"自然',
            status: 'completed',
            model_used: 'qwen-plus',
            duration_ms: 1500
          }]
        }]
      };
      
      const result = exportService.exportRunToCSV(dataWithQuote);
      
      // 包含引号的内容应该被转义
      expect(result).toContain('""非常""');
    });
  });

  // ============================================================================
  // 3. Eval 定义导出测试
  // ============================================================================
  describe('exportEvalDefinition', () => {
    it('应该正确导出 Eval 定义', () => {
      const result = exportService.exportEvalDefinition(mockEvalDefinition);
      
      expect(() => JSON.parse(result)).not.toThrow();
      
      const parsed = JSON.parse(result);
      
      // 验证基本字段
      expect(parsed.name).toBe('核心场景测试');
      expect(parsed.description).toBe('测试核心场景的稳定性');
      
      // 验证 tasks
      expect(parsed.tasks).toHaveLength(1);
      expect(parsed.tasks[0].scenario_id).toBe('scenario-001');
      expect(parsed.tasks[0].simulator_id).toBe('sim-001');
      expect(parsed.tasks[0].max_turns).toBe(10);
      expect(parsed.tasks[0].trial_count).toBe(3);
      
      // 验证 graders
      expect(parsed.tasks[0].grader_ids).toHaveLength(2);
    });

    it('应该移除内部 ID 字段', () => {
      const result = exportService.exportEvalDefinition(mockEvalDefinition);
      const parsed = JSON.parse(result);
      
      // 不应该包含内部 ID
      expect(parsed.id).toBeUndefined();
      expect(parsed.tasks[0].id).toBeUndefined();
      expect(parsed.tasks[0].eval_id).toBeUndefined();
    });

    it('应该包含版本信息', () => {
      const result = exportService.exportEvalDefinition(mockEvalDefinition);
      const parsed = JSON.parse(result);
      
      expect(parsed.version).toBe('2.0');
      expect(parsed.exported_at).toBeDefined();
    });
  });

  // ============================================================================
  // 4. Eval 定义导入验证测试
  // ============================================================================
  describe('validateImportData', () => {
    it('应该验证有效的导入数据', () => {
      const validData = {
        version: '1.0',
        name: '测试 Eval',
        tasks: [
          {
            scenario_id: 'scenario-001',
            simulator_id: 'sim-001',
            max_turns: 10,
            trial_count: 3,
            grader_ids: ['grader-001']
          }
        ]
      };
      
      const result = exportService.validateImportData(validData);
      
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('应该检测缺少必填字段', () => {
      const invalidData = {
        version: '1.0',
        // 缺少 name
        tasks: []
      };
      
      const result = exportService.validateImportData(invalidData);
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('缺少必填字段: name');
    });

    it('应该检测无效的 tasks 格式', () => {
      const invalidData = {
        version: '1.0',
        name: '测试',
        tasks: 'not an array' as any // 应该是数组
      };
      
      const result = exportService.validateImportData(invalidData);
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('tasks 必须是数组');
    });

    it('应该检测 task 缺少必填字段', () => {
      const invalidData = {
        version: '1.0',
        name: '测试',
        tasks: [
          {
            scenario_id: 'scenario-001'
            // 缺少 simulator_id
          }
        ]
      };
      
      const result = exportService.validateImportData(invalidData);
      
      expect(result.valid).toBe(false);
      expect(result.errors.some((e: string) => e.includes('simulator_id'))).toBe(true);
    });
  });

  // ============================================================================
  // 5. 统计计算测试
  // ============================================================================
  describe('calculateStatistics', () => {
    it('应该正确计算各 Grader 的平均分', () => {
      const stats = exportService.calculateStatistics(mockRunData.trials);
      
      expect(stats.graderStats['对话自然度']?.average).toBe(4.5);
      expect(stats.graderStats['情绪一致性']?.average).toBe(4.5);
    });

    it('应该正确计算最高分和最低分', () => {
      const stats = exportService.calculateStatistics(mockRunData.trials);
      
      expect(stats.graderStats['对话自然度']?.min).toBe(4);
      expect(stats.graderStats['对话自然度']?.max).toBe(5);
    });

    it('应该正确计算总体平均分', () => {
      const stats = exportService.calculateStatistics(mockRunData.trials);
      
      // (4 + 5 + 5 + 4) / 4 = 4.5
      expect(stats.overallAverage).toBe(4.5);
    });

    it('应该正确计算通过率（>=4分为通过）', () => {
      const stats = exportService.calculateStatistics(mockRunData.trials);
      
      // 4 个评分都 >= 4，通过率 100%
      expect(stats.passRate).toBe(100);
    });
  });
});

