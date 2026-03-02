/**
 * ManaSim Eval 导出服务
 * 
 * 负责：
 * 1. 导出执行报告（JSON/CSV）
 * 2. 导出 Eval 定义
 * 3. 导入 Eval 定义验证
 */

interface GradeData {
  id: string;
  trial_id: string;
  grader_id: string;
  grader_name_snapshot: string;
  score: number | null;
  reason: string | null;
  status: string;
  model_used?: string | null;
  duration_ms?: number;
}

interface MessageData {
  role: string;
  content: string;
}

interface TrialData {
  id: string;
  run_id: string;
  task_id: string;
  trial_number: number;
  conversation_id: string | null;
  status: string;
  started_at?: string | Date | null;
  completed_at?: string | Date | null;
  scenario_title?: string;
  simulator_name?: string;
  grades: GradeData[];
  messages?: MessageData[];
}

interface RunData {
  id: string;
  eval_id: string;
  eval_name_snapshot: string;
  status: string;
  total_tasks: number;
  completed_tasks: number;
  total_trials: number;
  completed_trials: number;
  started_at?: string | Date | null;
  completed_at?: string | Date | null;
  created_at: string | Date;
  trials: TrialData[];
}

interface NodeGraderConfig {
  grader_id: string;
  node_type: string;
}

interface TaskData {
  id?: string;
  eval_id?: string;
  scenario_id: string;
  simulator_id: string;
  max_turns: number;
  trial_count: number;
  sort_order?: number;
  scenario_title?: string;
  simulator_name?: string;
  // 🔥 新增字段
  model?: string;
  prompt_language?: string;
  ending_mode?: string;
  // Grader 配置
  graders?: Array<{ id: string; name: string }>;
  grader_ids?: string[];
  // 🔥 节点级 Grader 配置
  node_grader_configs?: NodeGraderConfig[];
}

interface EvalDefinitionData {
  id?: string;
  name: string;
  description?: string | null;
  is_active?: boolean;
  created_at?: string | Date;
  updated_at?: string | Date;
  tasks: TaskData[];
  // 🔥 评估级 Grader IDs
  evaluation_grader_ids?: string[];
}

interface GraderStats {
  average: number;
  min: number;
  max: number;
  count: number;
}

interface Statistics {
  graderStats: Record<string, GraderStats>;
  overallAverage: number;
  passRate: number;
}

interface ValidationResult {
  valid: boolean;
  errors: string[];
}

interface ImportData {
  version?: string;
  name?: string;
  description?: string;
  // 🔥 评估级 Grader IDs
  evaluation_grader_ids?: string[];
  tasks?: Array<{
    scenario_id?: string;
    simulator_id?: string;
    max_turns?: number;
    trial_count?: number;
    // 🔥 新增字段
    model?: string;
    prompt_language?: string;
    ending_mode?: string;
    // 对话级 Grader
    grader_ids?: string[];
    // 🔥 节点级 Grader 配置
    node_grader_configs?: Array<{
      grader_id: string;
      node_type: string;
    }>;
  }>;
}

export class ManasimEvalExportService {
  
  /**
   * 导出执行报告为 JSON 格式
   */
  exportRunToJSON(runData: RunData): string {
    const stats = this.calculateStatistics(runData.trials);
    
    const exportData = {
      eval_name: runData.eval_name_snapshot,
      status: runData.status,
      total_tasks: runData.total_tasks,
      completed_tasks: runData.completed_tasks,
      total_trials: runData.total_trials,
      completed_trials: runData.completed_trials,
      started_at: runData.started_at,
      completed_at: runData.completed_at,
      duration_minutes: this.calculateDuration(runData.started_at, runData.completed_at),
      summary: {
        overall_average: stats.overallAverage,
        pass_rate: stats.passRate,
        average_scores: Object.fromEntries(
          Object.entries(stats.graderStats).map(([name, s]) => [name, s.average])
        ),
        score_ranges: Object.fromEntries(
          Object.entries(stats.graderStats).map(([name, s]) => [name, { min: s.min, max: s.max }])
        )
      },
      trials: runData.trials.map(trial => ({
        trial_number: trial.trial_number,
        scenario: trial.scenario_title,
        simulator: trial.simulator_name,
        status: trial.status,
        conversation_id: trial.conversation_id,
        started_at: trial.started_at,
        completed_at: trial.completed_at,
        grades: trial.grades.map(grade => ({
          grader: grade.grader_name_snapshot,
          score: grade.score,
          reason: grade.reason,
          model: grade.model_used,
          duration_ms: grade.duration_ms
        })),
        conversation: (trial.messages || []).map((msg, idx) => ({
          turn: idx + 1,
          role: msg.role,
          content: msg.content
        }))
      })),
      exported_at: new Date().toISOString()
    };
    
    return JSON.stringify(exportData, null, 2);
  }

  /**
   * 导出执行报告为 CSV 格式
   */
  exportRunToCSV(runData: RunData): string {
    // Part 1: Grades
    const gradeHeaders = [
      'Trial ID',
      'Trial Number',
      'Scenario',
      'Simulator',
      'Status',
      'Grader',
      'Score',
      'Reason',
      'Model',
      'Duration (ms)'
    ];
    
    const gradeRows: string[][] = [];
    
    for (const trial of runData.trials) {
      for (const grade of trial.grades) {
        gradeRows.push([
          trial.id,
          String(trial.trial_number),
          trial.scenario_title || '',
          trial.simulator_name || '',
          trial.status,
          grade.grader_name_snapshot,
          grade.score !== null ? String(grade.score) : '',
          grade.reason || '',
          grade.model_used || '',
          grade.duration_ms !== undefined ? String(grade.duration_ms) : ''
        ]);
      }
    }

    // Part 2: Conversations
    const convHeaders = [
      'Trial ID',
      'Trial Number',
      'Scenario',
      'Turn',
      'Role',
      'Content'
    ];

    const convRows: string[][] = [];

    for (const trial of runData.trials) {
      const msgs = trial.messages || [];
      msgs.forEach((msg, idx) => {
        convRows.push([
          trial.id,
          String(trial.trial_number),
          trial.scenario_title || '',
          String(idx + 1),
          msg.role,
          msg.content
        ]);
      });
    }
    
    const csvLines = [
      '--- Grades ---',
      gradeHeaders.join(','),
      ...gradeRows.map(row => row.map(cell => this.escapeCSV(cell)).join(',')),
      '',
      '--- Conversations ---',
      convHeaders.join(','),
      ...convRows.map(row => row.map(cell => this.escapeCSV(cell)).join(','))
    ];
    
    return csvLines.join('\n');
  }

  /**
   * 导出 Eval 定义（完整版，包含所有配置）
   */
  exportEvalDefinition(evalData: EvalDefinitionData): string {
    const exportData = {
      version: '2.0',  // 🔥 升级版本号
      name: evalData.name,
      description: evalData.description,
      // 🔥 评估级 Grader IDs
      evaluation_grader_ids: evalData.evaluation_grader_ids || [],
      tasks: evalData.tasks.map(task => ({
        scenario_id: task.scenario_id,
        simulator_id: task.simulator_id,
        max_turns: task.max_turns,
        trial_count: task.trial_count,
        // 🔥 新增字段
        model: task.model || 'qwen-plus',
        prompt_language: task.prompt_language || 'zh',
        ending_mode: task.ending_mode || 'turns',
        // 对话级 Grader
        grader_ids: task.graders?.map(g => g.id) || task.grader_ids || [],
        // 🔥 节点级 Grader 配置
        node_grader_configs: task.node_grader_configs || []
      })),
      exported_at: new Date().toISOString()
    };
    
    return JSON.stringify(exportData, null, 2);
  }

  /**
   * 验证导入数据格式
   */
  validateImportData(data: ImportData): ValidationResult {
    const errors: string[] = [];
    
    // 检查必填字段
    if (!data.name) {
      errors.push('缺少必填字段: name');
    }
    
    // 检查 tasks
    if (data.tasks === undefined) {
      errors.push('缺少必填字段: tasks');
    } else if (!Array.isArray(data.tasks)) {
      errors.push('tasks 必须是数组');
    } else {
      // 检查每个 task
      data.tasks.forEach((task, index) => {
        if (!task.scenario_id) {
          errors.push(`Task ${index + 1}: 缺少 scenario_id`);
        }
        if (!task.simulator_id) {
          errors.push(`Task ${index + 1}: 缺少 simulator_id`);
        }
      });
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * 计算统计数据
   */
  calculateStatistics(trials: TrialData[]): Statistics {
    const graderScores: Record<string, number[]> = {};
    const allScores: number[] = [];
    
    for (const trial of trials) {
      for (const grade of trial.grades) {
        if (grade.score !== null && grade.score !== undefined) {
          const graderName = grade.grader_name_snapshot;
          if (!graderScores[graderName]) {
            graderScores[graderName] = [];
          }
          graderScores[graderName].push(grade.score);
          allScores.push(grade.score);
        }
      }
    }
    
    // 计算每个 Grader 的统计
    const graderStats: Record<string, GraderStats> = {};
    for (const [name, scores] of Object.entries(graderScores)) {
      graderStats[name] = {
        average: this.calculateAverage(scores),
        min: Math.min(...scores),
        max: Math.max(...scores),
        count: scores.length
      };
    }
    
    // 计算总体统计
    const overallAverage = this.calculateAverage(allScores);
    const passCount = allScores.filter(s => s >= 4).length;
    const passRate = allScores.length > 0 
      ? Math.round((passCount / allScores.length) * 100) 
      : 0;
    
    return {
      graderStats,
      overallAverage,
      passRate
    };
  }

  /**
   * 计算平均值
   */
  private calculateAverage(numbers: number[]): number {
    if (numbers.length === 0) return 0;
    const sum = numbers.reduce((a, b) => a + b, 0);
    return Math.round((sum / numbers.length) * 10) / 10; // 保留一位小数
  }

  /**
   * 计算执行时长（分钟）
   */
  private calculateDuration(startedAt?: string | Date | null, completedAt?: string | Date | null): number | null {
    if (!startedAt || !completedAt) return null;
    const start = new Date(startedAt).getTime();
    const end = new Date(completedAt).getTime();
    return Math.round((end - start) / 60000 * 10) / 10; // 保留一位小数
  }

  /**
   * CSV 转义
   */
  private escapeCSV(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      // 双引号需要转义为两个双引号
      const escaped = value.replace(/"/g, '""');
      return `"${escaped}"`;
    }
    return value;
  }
}

// 单例导出
export const manasimEvalExportService = new ManasimEvalExportService();

