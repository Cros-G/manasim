/**
 * ManaSim Scenario Eval 服务
 * 
 * 负责 Scenario Eval（AI 下属行为评估）的 CRUD 操作
 * 注意：这与 manasimEvaluationService 不同，后者是评估学员能力
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  ManasimScenarioEval,
  ManasimScenarioEvalRow,
  CreateScenarioEvalRequest,
  UpdateScenarioEvalRequest
} from '../types/manasim';

// ============================================================================
// 预置 Eval 模板
// ============================================================================

const PRESET_EVALS: Array<{ name: string; description: string; prompt_template: string }> = [
  {
    name: '对话自然度',
    description: 'AI 的回复是否像真人',
    prompt_template: `你是一位对话质量评估专家。请评估以下对话中 AI 下属的回复是否自然、流畅、像真人。

## 对话背景
{{background}}

## 对话历史
{{dialog_history}}

## 评估要点
1. 语言是否自然流畅，不机械？
2. 回复长度是否合适，不啰嗦也不过于简短？
3. 是否有"AI味"的套话？
4. 是否像一个真实的职场人在说话？

请用 Markdown 格式输出你的评估结论，包括：
- 总体评价（1-2句话）
- 亮点（如有）
- 待改进点（如有）
- 具体建议`
  },
  {
    name: '情绪一致性',
    description: 'AI 的情绪表达是否与 TMI 状态一致',
    prompt_template: `你是一位心理状态评估专家。请评估以下对话中 AI 下属的情绪表达是否与其 TMI 状态一致。

## 对话背景
{{background}}

## 对话历史
{{dialog_history}}

## 最终 TMI 状态
{{final_tmi_state}}

## 评估要点
1. AI 的语气、用词是否与当前 Trust 水平一致？
2. AI 对任务的态度是否与 Mindset 水平一致？
3. AI 表达的积极性是否与 Interest 水平一致？
4. 情绪变化是否有合理的过渡，还是突变？

请用 Markdown 格式输出你的评估结论，包括：
- 总体评价
- 各维度一致性分析
- 不一致的地方（如有）
- 改进建议`
  },
  {
    name: '角色设定一致性',
    description: 'AI 是否符合人设（语言风格、背景等）',
    prompt_template: `你是一位角色扮演评估专家。请评估以下对话中 AI 下属是否符合角色设定。

## 对话背景
{{background}}

## AI 下属开场白
{{first_line}}

## 对话历史
{{dialog_history}}

## 评估要点
1. AI 的语言风格是否符合角色设定（年龄、职位、性格）？
2. AI 是否保持了角色的一致性，没有"跳戏"？
3. AI 的反应是否符合角色的背景和处境？
4. AI 是否泄露了不该知道的信息？

请用 Markdown 格式输出你的评估结论，包括：
- 总体评价
- 角色一致性分析
- 跳戏或不一致的地方（如有）
- 改进建议`
  },
  {
    name: '关键转折点',
    description: 'AI 在学员给予认可后是否有正向变化',
    prompt_template: `你是一位行为分析专家。请评估以下对话中 AI 下属在关键节点的反应是否合理。

## 对话背景
{{background}}

## 学员目标
{{learner_goal}}

## 考点
{{key_points}}

## 对话历史
{{dialog_history}}

## 最终 TMI 状态
{{final_tmi_state}}

## 评估要点
1. 当学员给予认可/理解时，AI 是否有正向变化？
2. 当学员施压/命令时，AI 是否有合理的防御反应？
3. TMI 状态的变化是否与对话内容匹配？
4. 关键转折是否自然，还是过于突兀？

请用 Markdown 格式输出你的评估结论，包括：
- 总体评价
- 关键转折点分析
- 转折是否合理
- 改进建议`
  }
];

class ManasimScenarioEvalService {
  // ============================================================================
  // CRUD 操作
  // ============================================================================

  /**
   * 获取场景的所有 Eval
   */
  async getEvalsByScenario(scenarioId: string): Promise<ManasimScenarioEval[]> {
    const rows = await db.all<ManasimScenarioEvalRow>(
      `SELECT * FROM manasim_scenario_evals 
       WHERE scenario_id = ? 
       ORDER BY sort_order ASC, created_at ASC`,
      [scenarioId]
    );
    return rows.map(this.mapRow);
  }

  /**
   * 获取场景的所有启用的 Eval
   */
  async getActiveEvalsByScenario(scenarioId: string): Promise<ManasimScenarioEval[]> {
    const rows = await db.all<ManasimScenarioEvalRow>(
      `SELECT * FROM manasim_scenario_evals 
       WHERE scenario_id = ? AND is_active = 1
       ORDER BY sort_order ASC, created_at ASC`,
      [scenarioId]
    );
    return rows.map(this.mapRow);
  }

  /**
   * 获取单个 Eval
   */
  async getEvalById(id: string): Promise<ManasimScenarioEval | null> {
    const row = await db.get<ManasimScenarioEvalRow>(
      'SELECT * FROM manasim_scenario_evals WHERE id = ?',
      [id]
    );
    return row ? this.mapRow(row) : null;
  }

  /**
   * 创建 Eval
   */
  async createEval(scenarioId: string, data: CreateScenarioEvalRequest): Promise<ManasimScenarioEval> {
    const id = uuidv4();
    const now = new Date().toISOString();

    // 获取最大 sort_order
    const maxOrder = await db.get<{ max_order: number | null }>(
      'SELECT MAX(sort_order) as max_order FROM manasim_scenario_evals WHERE scenario_id = ?',
      [scenarioId]
    );
    const sortOrder = (maxOrder?.max_order ?? -1) + 1;

    await db.run(
      `INSERT INTO manasim_scenario_evals 
       (id, scenario_id, name, description, prompt_template, sort_order, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [id, scenarioId, data.name, data.description || null, data.prompt_template, sortOrder, now, now]
    );

    return {
      id,
      scenario_id: scenarioId,
      name: data.name,
      description: data.description || null,
      prompt_template: data.prompt_template,
      sort_order: sortOrder,
      is_active: true,
      created_at: new Date(now),
      updated_at: new Date(now)
    };
  }

  /**
   * 更新 Eval
   */
  async updateEval(id: string, data: UpdateScenarioEvalRequest): Promise<void> {
    const updates: string[] = [];
    const values: any[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      values.push(data.name);
    }
    if (data.description !== undefined) {
      updates.push('description = ?');
      values.push(data.description);
    }
    if (data.prompt_template !== undefined) {
      updates.push('prompt_template = ?');
      values.push(data.prompt_template);
    }
    if (data.sort_order !== undefined) {
      updates.push('sort_order = ?');
      values.push(data.sort_order);
    }
    if (data.is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(data.is_active ? 1 : 0);
    }

    if (updates.length === 0) return;

    updates.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(id);

    await db.run(
      `UPDATE manasim_scenario_evals SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
  }

  /**
   * 删除 Eval
   */
  async deleteEval(id: string): Promise<void> {
    await db.run('DELETE FROM manasim_scenario_evals WHERE id = ?', [id]);
  }

  // ============================================================================
  // 预置模板
  // ============================================================================

  /**
   * 为场景添加预置 Eval 模板
   * 返回添加的数量
   */
  async addPresetEvalsToScenario(scenarioId: string): Promise<number> {
    // 获取已有的 Eval 名称
    const existing = await this.getEvalsByScenario(scenarioId);
    const existingNames = new Set(existing.map(e => e.name));

    let addedCount = 0;

    for (const preset of PRESET_EVALS) {
      // 跳过已存在的
      if (existingNames.has(preset.name)) continue;

      await this.createEval(scenarioId, {
        name: preset.name,
        description: preset.description,
        prompt_template: preset.prompt_template
      });
      addedCount++;
    }

    return addedCount;
  }

  /**
   * 获取预置模板列表（用于前端展示）
   */
  getPresetTemplates(): Array<{ name: string; description: string }> {
    return PRESET_EVALS.map(p => ({
      name: p.name,
      description: p.description
    }));
  }

  // ============================================================================
  // 辅助方法
  // ============================================================================

  private mapRow(row: ManasimScenarioEvalRow): ManasimScenarioEval {
    return {
      id: row.id,
      scenario_id: row.scenario_id,
      name: row.name,
      description: row.description,
      prompt_template: row.prompt_template,
      sort_order: row.sort_order,
      is_active: row.is_active === 1,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }
}

export const manasimScenarioEvalService = new ManasimScenarioEvalService();









