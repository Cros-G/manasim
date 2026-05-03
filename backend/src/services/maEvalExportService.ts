/**
 * MA Eval Export 服务
 *
 * 导出 Run 结果为 JSON/CSV 格式
 */

import { db } from '../models/database';

class MAEvalExportService {

  async exportRunAsJson(runId: string): Promise<any> {
    const run = await db.get<any>('SELECT * FROM ma_eval_runs WHERE id = ?', [runId]);
    if (!run) throw new Error('Run 不存在');

    const trials = await db.all<any>(
      `SELECT t.*, tk.scene_id, tk.max_turns, tk.facilitator_mode, tk.ending_mode,
        s.name AS scene_name, sim.name AS simulator_name
       FROM ma_eval_trials t
       JOIN ma_eval_tasks tk ON t.task_id = tk.id
       LEFT JOIN scenes s ON tk.scene_id = s.id
       LEFT JOIN ma_simulators sim ON tk.simulator_id = sim.id
       WHERE t.run_id = ?
       ORDER BY t.created_at ASC`,
      [runId]
    );

    const taskGroups: Record<string, any> = {};

    for (const trial of trials) {
      const key = trial.task_id;
      if (!taskGroups[key]) {
        taskGroups[key] = {
          scene_name: trial.scene_name,
          simulator_name: trial.simulator_name,
          max_turns: trial.max_turns,
          facilitator_mode: trial.facilitator_mode,
          ending_mode: trial.ending_mode,
          trials: [],
        };
      }

      const grades = await db.all<any>(
        'SELECT grader_name_snapshot, score, reason, status FROM ma_eval_trial_grades WHERE trial_id = ?',
        [trial.id]
      );

      let conversationHistory = '';
      if (trial.conversation_id) {
        const messages = await db.all<any>(
          'SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
          [trial.conversation_id]
        );
        conversationHistory = messages
          .map((m: any) => `${m.role === 'user' ? '销售' : '客户'}: ${m.content}`)
          .join('\n');
      }

      taskGroups[key].trials.push({
        trial_number: trial.trial_number,
        status: trial.status,
        current_turn: trial.current_turn,
        conversation_id: trial.conversation_id,
        grades: grades.map((g: any) => ({
          grader_name: g.grader_name_snapshot,
          score: g.score,
          reason: g.reason,
          status: g.status,
        })),
        conversation_history: conversationHistory,
      });
    }

    const completedGrades = await db.all<any>(
      `SELECT score, grader_name_snapshot FROM ma_eval_trial_grades
       WHERE trial_id IN (SELECT id FROM ma_eval_trials WHERE run_id = ?) AND status = 'completed'`,
      [runId]
    );

    const scoresByGrader: Record<string, number[]> = {};
    for (const g of completedGrades) {
      if (g.score != null) {
        const key = g.grader_name_snapshot;
        if (!scoresByGrader[key]) scoresByGrader[key] = [];
        scoresByGrader[key]!.push(g.score);
      }
    }

    const averageScores: Record<string, number> = {};
    for (const [name, scores] of Object.entries(scoresByGrader)) {
      averageScores[name] = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100;
    }

    const allScores = completedGrades.filter((g: any) => g.score != null).map((g: any) => g.score);
    const passRate = allScores.length > 0
      ? Math.round((allScores.filter((s: number) => s >= 4).length / allScores.length) * 100) / 100
      : 0;

    return {
      run: {
        id: run.id,
        eval_name: run.eval_name_snapshot,
        status: run.status,
        total_trials: run.total_trials,
        completed_trials: run.completed_trials,
        started_at: run.started_at,
        completed_at: run.completed_at,
      },
      tasks: Object.values(taskGroups),
      summary: {
        total_trials: trials.length,
        completed_trials: trials.filter((t: any) => t.status === 'completed').length,
        average_scores: averageScores,
        pass_rate: passRate,
      },
    };
  }

  async exportRunAsCsv(runId: string): Promise<string> {
    const data = await this.exportRunAsJson(runId);

    const graderNames = Object.keys(data.summary.average_scores);
    const header = ['场景', 'Simulator', 'Trial #', '状态', '轮数', '对话ID',
      ...graderNames.map(n => `${n} (分数)`),
      ...graderNames.map(n => `${n} (理由)`),
      '对话记录',
    ].join(',');

    const rows: string[] = [header];

    for (const task of data.tasks) {
      for (const trial of task.trials) {
        const scores = graderNames.map(name => {
          const g = trial.grades.find((gr: any) => gr.grader_name === name);
          return g?.score ?? '';
        });
        const reasons = graderNames.map(name => {
          const g = trial.grades.find((gr: any) => gr.grader_name === name);
          return this.csvEscape(g?.reason ?? '');
        });

        rows.push([
          this.csvEscape(task.scene_name),
          this.csvEscape(task.simulator_name),
          trial.trial_number,
          trial.status,
          trial.current_turn || 0,
          trial.conversation_id || '',
          ...scores,
          ...reasons,
          this.csvEscape(trial.conversation_history || ''),
        ].join(','));
      }
    }

    return rows.join('\n');
  }

  private csvEscape(value: string): string {
    if (!value) return '""';
    const escaped = value.replace(/"/g, '""');
    return `"${escaped}"`;
  }
}

export const maEvalExportService = new MAEvalExportService();
