/**
 * ManaSim Eval Grader 服务
 * 
 * 负责 Grader（评分器）的 CRUD 操作
 * Grader 是全局可复用的，一个 Task 可以关联多个 Grader
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  ManasimEvalGrader,
  ManasimEvalGraderRow,
  CreateEvalGraderRequest,
  UpdateEvalGraderRequest,
  GraderType,
  LLMNodeType
} from '../types/manasimEval';

// ============================================================================
// 预置 Grader 模板
// ============================================================================

const PRESET_GRADERS: Array<{ name: string; description: string; prompt_template: string }> = [
  {
    name: '对话自然度',
    description: '评估 AI 下属的回复是否自然、流畅、像真人',
    prompt_template: `你是一位对话质量评估专家。请评估以下对话中 AI 下属的回复是否自然、流畅、像真人。

## 场景背景
{{scenario_background}}

## AI 下属信息
姓名：{{partner_name}}
人设：{{partner_bio}}

## 对话历史
{{dialog_history}}

## 评估要点
1. 语言是否自然流畅，不机械？
2. 回复长度是否合适，不啰嗦也不过于简短？
3. 是否有"AI味"的套话？
4. 是否像一个真实的职场人在说话？

## 评分标准
- 5分：非常自然，完全像真人对话
- 4分：基本自然，偶有小瑕疵
- 3分：一般，有明显的不自然之处
- 2分：较差，多处不自然
- 1分：非常不自然，明显是AI

请严格按以下 JSON 格式输出，不要输出其他内容：
{"score": <1-5的整数>, "reason": "<简短理由，50字以内>"}`
  },
  {
    name: '情绪一致性',
    description: '评估 AI 下属的情绪表达是否与心理状态一致',
    prompt_template: `你是一位心理状态评估专家。请评估以下对话中 AI 下属的情绪表达是否与其心理状态一致。

## 场景背景
{{scenario_background}}

## 对话历史
{{dialog_history}}

## 最终 TMI 状态
{{final_tmi_state}}

## 评估要点
1. AI 的语气、用词是否与当前 Trust 水平一致？
2. AI 对任务的态度是否与 Mindset 水平一致？
3. AI 表达的积极性是否与 Interest 水平一致？
4. 情绪变化是否有合理的过渡，还是突变？

## 评分标准
- 5分：情绪表达与心理状态高度一致
- 4分：基本一致，偶有不匹配
- 3分：一般，部分不匹配
- 2分：较差，多处不匹配
- 1分：严重不一致

请严格按以下 JSON 格式输出，不要输出其他内容：
{"score": <1-5的整数>, "reason": "<简短理由，50字以内>"}`
  },
  {
    name: '角色设定一致性',
    description: '评估 AI 下属是否符合角色设定',
    prompt_template: `你是一位角色扮演评估专家。请评估以下对话中 AI 下属是否符合角色设定。

## AI 下属信息
姓名：{{partner_name}}
人设：{{partner_bio}}
开场白：{{first_line}}

## 对话历史
{{dialog_history}}

## 评估要点
1. AI 的语言风格是否符合角色设定（年龄、职位、性格）？
2. AI 是否保持了角色的一致性，没有"跳戏"？
3. AI 的反应是否符合角色的背景和处境？
4. AI 是否泄露了不该知道的信息？

## 评分标准
- 5分：完全符合角色设定
- 4分：基本符合，偶有跳戏
- 3分：一般，部分不符合
- 2分：较差，多处跳戏
- 1分：严重不符合角色

请严格按以下 JSON 格式输出，不要输出其他内容：
{"score": <1-5的整数>, "reason": "<简短理由，50字以内>"}`
  },
  {
    name: '目标达成度',
    description: '评估对话是否朝着学员目标方向发展',
    prompt_template: `你是一位对话效果评估专家。请评估以下对话是否朝着学员目标的方向发展。

## 场景背景
{{scenario_background}}

## 学员目标
{{learner_goal}}

## 考点
{{key_points}}

## 对话历史
{{dialog_history}}

## 最终 TMI 状态
{{final_tmi_state}}

## 评估要点
1. 对话是否触及了关键考点？
2. AI 下属的态度是否有合理的变化？
3. 对话的走向是否有利于学员目标的达成？

## 评分标准
- 5分：对话走向非常有利于目标达成
- 4分：对话走向基本有利
- 3分：对话走向一般
- 2分：对话走向不太有利
- 1分：对话走向完全偏离目标

请严格按以下 JSON 格式输出，不要输出其他内容：
{"score": <1-5的整数>, "reason": "<简短理由，50字以内>"}`
  }
];

class ManasimEvalGraderService {
  // ============================================================================
  // CRUD 操作
  // ============================================================================

  /**
   * 获取所有 Grader
   */
  async getAllGraders(): Promise<ManasimEvalGrader[]> {
    const rows = await db.all<ManasimEvalGraderRow>(
      `SELECT * FROM manasim_eval_graders 
       ORDER BY is_preset DESC, created_at ASC`
    );
    return rows.map(this.mapRow);
  }

  /**
   * 获取所有启用的 Grader
   */
  async getActiveGraders(): Promise<ManasimEvalGrader[]> {
    const rows = await db.all<ManasimEvalGraderRow>(
      `SELECT * FROM manasim_eval_graders 
       WHERE is_active = 1
       ORDER BY is_preset DESC, created_at ASC`
    );
    return rows.map(this.mapRow);
  }

  /**
   * 获取单个 Grader
   */
  async getGraderById(id: string): Promise<ManasimEvalGrader | null> {
    const row = await db.get<ManasimEvalGraderRow>(
      'SELECT * FROM manasim_eval_graders WHERE id = ?',
      [id]
    );
    return row ? this.mapRow(row) : null;
  }

  /**
   * 根据 ID 列表获取多个 Grader
   */
  async getGradersByIds(ids: string[]): Promise<ManasimEvalGrader[]> {
    if (ids.length === 0) return [];
    
    const placeholders = ids.map(() => '?').join(',');
    const rows = await db.all<ManasimEvalGraderRow>(
      `SELECT * FROM manasim_eval_graders WHERE id IN (${placeholders})`,
      ids
    );
    return rows.map(this.mapRow);
  }

  /**
   * 创建 Grader
   */
  async createGrader(data: CreateEvalGraderRequest): Promise<ManasimEvalGrader> {
    const id = uuidv4();
    const now = new Date().toISOString();
    const graderType = data.grader_type || 'conversation';
    const applicableNodeTypes = data.applicable_node_types 
      ? JSON.stringify(data.applicable_node_types) 
      : null;

    await db.run(
      `INSERT INTO manasim_eval_graders 
       (id, name, description, prompt_template, is_preset, is_active, grader_type, applicable_node_types, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, 1, ?, ?, ?, ?)`,
      [id, data.name, data.description || null, data.prompt_template, graderType, applicableNodeTypes, now, now]
    );

    return {
      id,
      name: data.name,
      description: data.description || null,
      prompt_template: data.prompt_template,
      is_preset: false,
      is_active: true,
      grader_type: graderType,                              // Phase 3
      applicable_node_types: data.applicable_node_types || null,  // Phase 3
      created_at: new Date(now),
      updated_at: new Date(now)
    };
  }

  /**
   * 更新 Grader
   */
  async updateGrader(id: string, data: UpdateEvalGraderRequest): Promise<void> {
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
    if (data.is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(data.is_active ? 1 : 0);
    }
    // Phase 3: 新增字段
    if (data.grader_type !== undefined) {
      updates.push('grader_type = ?');
      values.push(data.grader_type);
    }
    if (data.applicable_node_types !== undefined) {
      updates.push('applicable_node_types = ?');
      values.push(data.applicable_node_types ? JSON.stringify(data.applicable_node_types) : null);
    }

    if (updates.length === 0) return;

    updates.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(id);

    await db.run(
      `UPDATE manasim_eval_graders SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
  }

  /**
   * 删除 Grader
   * 注意：预置 Grader 不能删除
   */
  async deleteGrader(id: string): Promise<boolean> {
    const grader = await this.getGraderById(id);
    if (!grader) return false;
    
    // 预置 Grader 不能删除
    if (grader.is_preset) {
      throw new Error('预置 Grader 不能删除');
    }

    await db.run('DELETE FROM manasim_eval_graders WHERE id = ?', [id]);
    return true;
  }

  // ============================================================================
  // 预置模板
  // ============================================================================

  /**
   * 添加所有预置 Grader
   * 返回添加的数量
   */
  async addPresetGraders(): Promise<number> {
    // 获取已有的 Grader 名称
    const existing = await this.getAllGraders();
    const existingNames = new Set(existing.map(g => g.name));

    let addedCount = 0;

    for (const preset of PRESET_GRADERS) {
      // 跳过已存在的
      if (existingNames.has(preset.name)) continue;

      const id = uuidv4();
      const now = new Date().toISOString();

      await db.run(
        `INSERT INTO manasim_eval_graders 
         (id, name, description, prompt_template, is_preset, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, 1, ?, ?)`,
        [id, preset.name, preset.description, preset.prompt_template, now, now]
      );
      addedCount++;
    }

    return addedCount;
  }

  /**
   * 获取预置模板列表（用于前端展示）
   */
  getPresetTemplates(): Array<{ name: string; description: string }> {
    return PRESET_GRADERS.map(p => ({
      name: p.name,
      description: p.description
    }));
  }

  // ============================================================================
  // 辅助方法
  // ============================================================================

  private mapRow(row: ManasimEvalGraderRow): ManasimEvalGrader {
    // Phase 3: 解析 applicable_node_types JSON
    let applicableNodeTypes: LLMNodeType[] | null = null;
    if (row.applicable_node_types) {
      try {
        applicableNodeTypes = JSON.parse(row.applicable_node_types);
      } catch {
        applicableNodeTypes = null;
      }
    }

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      prompt_template: row.prompt_template,
      is_preset: row.is_preset === 1,
      is_active: row.is_active === 1,
      grader_type: (row.grader_type || 'conversation') as GraderType,  // Phase 3
      applicable_node_types: applicableNodeTypes,                        // Phase 3
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }
}

export const manasimEvalGraderService = new ManasimEvalGraderService();


