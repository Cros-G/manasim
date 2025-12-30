import { db } from '../models/database';
import {
  EvaluationStandard,
  EvaluationStandardRow,
  EvaluationCriteria,
  EvaluationCriteriaRow,
  // 新版类型
  EvaluationSection,
  EvaluationSectionRow,
  EvaluationScoringPoint,
  EvaluationScoringPointRow,
  EvaluationSectionWithPoints,
  EvaluationStandardWithSections,
  EvaluationSectionCreateRequest,
  EvaluationSectionUpdateRequest,
  ScoringPointCreateRequest,
  ScoringPointUpdateRequest,
  SectionType
} from '../types';

/**
 * 评估标准服务
 * 负责管理评估标准和评估维度
 */
class EvaluationStandardService {
  /**
   * 获取所有评估标准
   */
  async getAllStandards(): Promise<EvaluationStandard[]> {
    const rows = await db.all<EvaluationStandardRow>(
      'SELECT * FROM evaluation_standards ORDER BY created_at DESC'
    );
    
    return rows.map(this.mapRowToStandard);
  }

  /**
   * 获取当前激活的评估标准
   */
  async getActiveStandard(): Promise<EvaluationStandard | null> {
    const row = await db.get<EvaluationStandardRow>(
      'SELECT * FROM evaluation_standards WHERE is_active = 1 LIMIT 1'
    );
    
    if (!row) {
      return null;
    }
    
    return this.mapRowToStandard(row);
  }

  /**
   * 根据ID获取评估标准
   */
  async getStandardById(id: string): Promise<EvaluationStandard | null> {
    const row = await db.get<EvaluationStandardRow>(
      'SELECT * FROM evaluation_standards WHERE id = ?',
      [id]
    );
    
    if (!row) {
      return null;
    }
    
    return this.mapRowToStandard(row);
  }

  /**
   * 获取评估标准的所有维度
   */
  async getCriteriaByStandardId(standardId: string): Promise<EvaluationCriteria[]> {
    const rows = await db.all<EvaluationCriteriaRow>(
      'SELECT * FROM evaluation_criteria WHERE standard_id = ? ORDER BY order_index',
      [standardId]
    );
    
    return rows.map(this.mapRowToCriteria);
  }

  /**
   * 获取评估标准及其所有环节（完整信息）
   */
  async getStandardWithCriteria(standardId: string): Promise<{ standard: EvaluationStandard; criteria: EvaluationCriteria[] } | null> {
    const standard = await this.getStandardById(standardId);
    if (!standard) {
      return null;
    }
    
    const criteria = await this.getCriteriaByStandardId(standardId);
    
    return { standard, criteria };
  }

  /**
   * 创建新环节
   */
  async createCriteria(standardId: string, data: {
    phase_name: string;
    evaluation_content: string;
    score_3_criteria: string;
    score_4_criteria: string;
    score_5_criteria: string;
    weight: number;
  }): Promise<EvaluationCriteria> {
    const { v4: uuidv4 } = await import('uuid');
    const id = uuidv4();
    
    // 获取当前最大的order_index
    const maxOrderResult = await db.get<{ max_order: number | null }>(
      'SELECT MAX(order_index) as max_order FROM evaluation_criteria WHERE standard_id = ?',
      [standardId]
    );
    const newOrderIndex = (maxOrderResult?.max_order || 0) + 1;
    
    await db.run(
      `INSERT INTO evaluation_criteria 
       (id, standard_id, phase_name, evaluation_content, score_3_criteria, score_4_criteria, score_5_criteria, weight, order_index) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        standardId,
        data.phase_name,
        data.evaluation_content,
        data.score_3_criteria,
        data.score_4_criteria,
        data.score_5_criteria,
        data.weight,
        newOrderIndex
      ]
    );
    
    const row = await db.get<EvaluationCriteriaRow>(
      'SELECT * FROM evaluation_criteria WHERE id = ?',
      [id]
    );
    
    if (!row) {
      throw new Error('创建环节失败');
    }
    
    return this.mapRowToCriteria(row);
  }

  /**
   * 更新环节
   */
  async updateCriteria(criteriaId: string, data: {
    phase_name?: string;
    evaluation_content?: string;
    score_3_criteria?: string;
    score_4_criteria?: string;
    score_5_criteria?: string;
    weight?: number;
  }): Promise<EvaluationCriteria> {
    const updates: string[] = [];
    const values: any[] = [];
    
    if (data.phase_name !== undefined) {
      updates.push('phase_name = ?');
      values.push(data.phase_name);
    }
    
    if (data.evaluation_content !== undefined) {
      updates.push('evaluation_content = ?');
      values.push(data.evaluation_content);
    }
    
    if (data.score_3_criteria !== undefined) {
      updates.push('score_3_criteria = ?');
      values.push(data.score_3_criteria);
    }
    
    if (data.score_4_criteria !== undefined) {
      updates.push('score_4_criteria = ?');
      values.push(data.score_4_criteria);
    }
    
    if (data.score_5_criteria !== undefined) {
      updates.push('score_5_criteria = ?');
      values.push(data.score_5_criteria);
    }
    
    if (data.weight !== undefined) {
      updates.push('weight = ?');
      values.push(data.weight);
    }
    
    if (updates.length === 0) {
      throw new Error('没有需要更新的字段');
    }
    
    values.push(criteriaId);
    
    await db.run(
      `UPDATE evaluation_criteria SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
    
    const row = await db.get<EvaluationCriteriaRow>(
      'SELECT * FROM evaluation_criteria WHERE id = ?',
      [criteriaId]
    );
    
    if (!row) {
      throw new Error('环节不存在');
    }
    
    return this.mapRowToCriteria(row);
  }

  /**
   * 删除环节
   */
  async deleteCriteria(criteriaId: string): Promise<void> {
    // 获取要删除的环节信息
    const row = await db.get<EvaluationCriteriaRow>(
      'SELECT * FROM evaluation_criteria WHERE id = ?',
      [criteriaId]
    );
    
    if (!row) {
      throw new Error('环节不存在');
    }
    
    // 删除环节
    await db.run('DELETE FROM evaluation_criteria WHERE id = ?', [criteriaId]);
    
    // 重新调整后续环节的order_index
    await db.run(
      'UPDATE evaluation_criteria SET order_index = order_index - 1 WHERE standard_id = ? AND order_index > ?',
      [row.standard_id, row.order_index]
    );
  }

  /**
   * 批量更新环节排序
   */
  async reorderCriteria(updates: Array<{ id: string; order_index: number }>): Promise<void> {
    // 使用事务确保原子性
    for (const update of updates) {
      await db.run(
        'UPDATE evaluation_criteria SET order_index = ? WHERE id = ?',
        [update.order_index, update.id]
      );
    }
  }

  /**
   * 验证权重总和是否等于100%
   */
  async validateWeights(standardId: string): Promise<{ valid: boolean; totalWeight: number; message?: string }> {
    const criteria = await this.getCriteriaByStandardId(standardId);
    
    if (criteria.length === 0) {
      return {
        valid: false,
        totalWeight: 0,
        message: '没有评估环节'
      };
    }
    
    const totalWeight = criteria.reduce((sum, c) => sum + c.weight, 0);
    
    // 允许0.001的浮点数误差
    const isValid = Math.abs(totalWeight - 1.0) < 0.001;
    
    if (!isValid) {
      const diff = Math.round((1.0 - totalWeight) * 100);
      const message = diff > 0 
        ? `权重总和为${Math.round(totalWeight * 100)}%，还需${diff}%` 
        : `权重总和为${Math.round(totalWeight * 100)}%，超出${-diff}%`;
      
      return {
        valid: false,
        totalWeight,
        message
      };
    }
    
    return {
      valid: true,
      totalWeight
    };
  }

  /**
   * 将评估标准格式化为Markdown文本供AI使用
   */
  async formatStandardForPrompt(standardId: string): Promise<string> {
    const criteria = await this.getCriteriaByStandardId(standardId);
    
    if (criteria.length === 0) {
      return '暂无评估标准';
    }
    
    // 构建Markdown表格
    let markdown = '| 环节 | 评估内容 | 3分标准（达标） | 4分标准（良好） | 5分标准（优秀） | 权重 |\n';
    markdown += '|------|----------|----------------|----------------|----------------|------|\n';
    
    for (const criterion of criteria) {
      const weightPercent = `${Math.round(criterion.weight * 100)}%`;
      markdown += `| ${criterion.phase_name} | ${criterion.evaluation_content} | ${criterion.score_3_criteria} | ${criterion.score_4_criteria} | ${criterion.score_5_criteria} | ${weightPercent} |\n`;
    }
    
    return markdown;
  }

  /**
   * 将数据库行转换为评估标准对象
   */
  private mapRowToStandard(row: EvaluationStandardRow): EvaluationStandard {
    const standard: EvaluationStandard = {
      id: row.id,
      name: row.name,
      is_active: row.is_active === 1,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
    
    if (row.description) {
      standard.description = row.description;
    }
    
    return standard;
  }

  /**
   * 将数据库行转换为评估维度对象
   */
  private mapRowToCriteria(row: EvaluationCriteriaRow): EvaluationCriteria {
    return {
      id: row.id,
      standard_id: row.standard_id,
      phase_name: row.phase_name,
      evaluation_content: row.evaluation_content,
      score_3_criteria: row.score_3_criteria,
      score_4_criteria: row.score_4_criteria,
      score_5_criteria: row.score_5_criteria,
      weight: row.weight,
      order_index: row.order_index,
      created_at: new Date(row.created_at)
    };
  }

  // ==================== 新版评估标准方法 ====================

  /**
   * 创建评估环节
   */
  async createSection(standardId: string, data: EvaluationSectionCreateRequest): Promise<EvaluationSection> {
    const { v4: uuidv4 } = await import('uuid');
    const id = uuidv4();
    
    await db.run(
      `INSERT INTO evaluation_sections 
       (id, standard_id, section_name, section_type, section_weight, order_index, referenced_messages, evaluation_mode, referenced_objections) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        standardId,
        data.section_name,
        data.section_type,
        data.section_weight,
        data.order_index,
        data.referenced_messages ? JSON.stringify(data.referenced_messages) : null,  // 评估系统终极改造
        data.evaluation_mode || null,  // 评估系统终极改造
        data.referenced_objections ? JSON.stringify(data.referenced_objections) : null  // 评估系统终极改造
      ]
    );
    
    const row = await db.get<EvaluationSectionRow>(
      'SELECT * FROM evaluation_sections WHERE id = ?',
      [id]
    );
    
    if (!row) {
      throw new Error('创建评估环节失败');
    }
    
    return this.mapRowToSection(row);
  }

  /**
   * 更新评估环节
   */
  async updateSection(sectionId: string, data: EvaluationSectionUpdateRequest): Promise<EvaluationSection> {
    const updates: string[] = [];
    const values: any[] = [];
    
    if (data.section_name !== undefined) {
      updates.push('section_name = ?');
      values.push(data.section_name);
    }
    
    if (data.section_type !== undefined) {
      updates.push('section_type = ?');
      values.push(data.section_type);
    }
    
    if (data.section_weight !== undefined) {
      updates.push('section_weight = ?');
      values.push(data.section_weight);
    }
    
    if (data.order_index !== undefined) {
      updates.push('order_index = ?');
      values.push(data.order_index);
    }
    
    // 评估系统终极改造 - 新增字段
    if (data.referenced_messages !== undefined) {
      updates.push('referenced_messages = ?');
      values.push(data.referenced_messages ? JSON.stringify(data.referenced_messages) : null);
    }
    
    if (data.evaluation_mode !== undefined) {
      updates.push('evaluation_mode = ?');
      values.push(data.evaluation_mode);
    }
    
    if (data.referenced_objections !== undefined) {
      updates.push('referenced_objections = ?');
      values.push(data.referenced_objections ? JSON.stringify(data.referenced_objections) : null);
    }
    
    if (updates.length === 0) {
      throw new Error('没有需要更新的字段');
    }
    
    values.push(sectionId);
    
    await db.run(
      `UPDATE evaluation_sections SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
    
    const row = await db.get<EvaluationSectionRow>(
      'SELECT * FROM evaluation_sections WHERE id = ?',
      [sectionId]
    );
    
    if (!row) {
      throw new Error('评估环节不存在');
    }
    
    return this.mapRowToSection(row);
  }

  /**
   * 删除评估环节（级联删除评分要点）
   */
  async deleteSection(sectionId: string): Promise<void> {
    await db.run('DELETE FROM evaluation_sections WHERE id = ?', [sectionId]);
  }

  /**
   * 获取标准的所有环节
   */
  async getSectionsByStandardId(standardId: string): Promise<EvaluationSection[]> {
    const rows = await db.all<EvaluationSectionRow>(
      'SELECT * FROM evaluation_sections WHERE standard_id = ? ORDER BY order_index',
      [standardId]
    );
    
    return rows.map(this.mapRowToSection);
  }

  /**
   * 创建评分要点
   */
  async createScoringPoint(sectionId: string, data: ScoringPointCreateRequest): Promise<EvaluationScoringPoint> {
    const { v4: uuidv4 } = await import('uuid');
    const id = uuidv4();
    
    await db.run(
      `INSERT INTO evaluation_scoring_points 
       (id, section_id, point_name, point_description, point_weight, order_index) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        sectionId,
        data.point_name,
        data.point_description || null,
        data.point_weight,
        data.order_index
      ]
    );
    
    const row = await db.get<EvaluationScoringPointRow>(
      'SELECT * FROM evaluation_scoring_points WHERE id = ?',
      [id]
    );
    
    if (!row) {
      throw new Error('创建评分要点失败');
    }
    
    return this.mapRowToScoringPoint(row);
  }

  /**
   * 更新评分要点
   */
  async updateScoringPoint(pointId: string, data: ScoringPointUpdateRequest): Promise<EvaluationScoringPoint> {
    const updates: string[] = [];
    const values: any[] = [];
    
    if (data.point_name !== undefined) {
      updates.push('point_name = ?');
      values.push(data.point_name);
    }
    
    if (data.point_description !== undefined) {
      updates.push('point_description = ?');
      values.push(data.point_description || null);
    }
    
    if (data.point_weight !== undefined) {
      updates.push('point_weight = ?');
      values.push(data.point_weight);
    }
    
    if (data.order_index !== undefined) {
      updates.push('order_index = ?');
      values.push(data.order_index);
    }
    
    if (updates.length === 0) {
      throw new Error('没有需要更新的字段');
    }
    
    values.push(pointId);
    
    await db.run(
      `UPDATE evaluation_scoring_points SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
    
    const row = await db.get<EvaluationScoringPointRow>(
      'SELECT * FROM evaluation_scoring_points WHERE id = ?',
      [pointId]
    );
    
    if (!row) {
      throw new Error('评分要点不存在');
    }
    
    return this.mapRowToScoringPoint(row);
  }

  /**
   * 删除评分要点
   */
  async deleteScoringPoint(pointId: string): Promise<void> {
    await db.run('DELETE FROM evaluation_scoring_points WHERE id = ?', [pointId]);
  }

  /**
   * 获取环节的所有评分要点
   */
  async getScoringPointsBySectionId(sectionId: string): Promise<EvaluationScoringPoint[]> {
    const rows = await db.all<EvaluationScoringPointRow>(
      'SELECT * FROM evaluation_scoring_points WHERE section_id = ? ORDER BY order_index',
      [sectionId]
    );
    
    return rows.map(this.mapRowToScoringPoint);
  }

  /**
   * 获取完整的评估标准（含所有环节和评分要点）
   */
  async getStandardWithSections(standardId: string): Promise<EvaluationStandardWithSections | null> {
    const standard = await this.getStandardById(standardId);
    if (!standard) {
      return null;
    }
    
    const sections = await this.getSectionsByStandardId(standardId);
    
    // 为每个环节加载评分要点
    const sectionsWithPoints: EvaluationSectionWithPoints[] = [];
    for (const section of sections) {
      const scoring_points = await this.getScoringPointsBySectionId(section.id);
      sectionsWithPoints.push({
        ...section,
        scoring_points
      });
    }
    
    return {
      ...standard,
      sections: sectionsWithPoints
    };
  }

  /**
   * 校验环节权重总和是否为1
   */
  async validateSectionWeights(standardId: string): Promise<{ valid: boolean; totalWeight: number; message?: string }> {
    const sections = await this.getSectionsByStandardId(standardId);
    
    if (sections.length === 0) {
      return {
        valid: false,
        totalWeight: 0,
        message: '没有评估环节'
      };
    }
    
    const totalWeight = sections.reduce((sum, s) => sum + s.section_weight, 0);
    
    // 允许0.001的浮点数误差
    const isValid = Math.abs(totalWeight - 1.0) < 0.001;
    
    if (!isValid) {
      const diff = Math.round((1.0 - totalWeight) * 100);
      const message = diff > 0 
        ? `环节权重总和为${Math.round(totalWeight * 100)}%，还需${diff}%` 
        : `环节权重总和为${Math.round(totalWeight * 100)}%，超出${-diff}%`;
      
      return {
        valid: false,
        totalWeight,
        message
      };
    }
    
    return {
      valid: true,
      totalWeight
    };
  }

  /**
   * 校验要点权重总和是否为1
   */
  async validatePointWeights(sectionId: string): Promise<{ valid: boolean; totalWeight: number; message?: string }> {
    const points = await this.getScoringPointsBySectionId(sectionId);
    
    if (points.length === 0) {
      return {
        valid: false,
        totalWeight: 0,
        message: '没有评分要点'
      };
    }
    
    const totalWeight = points.reduce((sum, p) => sum + p.point_weight, 0);
    
    // 允许0.001的浮点数误差
    const isValid = Math.abs(totalWeight - 1.0) < 0.001;
    
    if (!isValid) {
      const diff = Math.round((1.0 - totalWeight) * 100);
      const message = diff > 0 
        ? `要点权重总和为${Math.round(totalWeight * 100)}%，还需${diff}%` 
        : `要点权重总和为${Math.round(totalWeight * 100)}%，超出${-diff}%`;
      
      return {
        valid: false,
        totalWeight,
        message
      };
    }
    
    return {
      valid: true,
      totalWeight
    };
  }

  /**
   * 将数据库行转换为评估环节对象
   */
  private mapRowToSection(row: EvaluationSectionRow): EvaluationSection {
    return {
      id: row.id,
      standard_id: row.standard_id,
      section_name: row.section_name,
      section_type: row.section_type as SectionType,
      section_weight: row.section_weight,
      order_index: row.order_index,
      created_at: new Date(row.created_at),
      // 评估系统终极改造 - 解析新字段
      ...(row.referenced_messages && {
        referenced_messages: JSON.parse(row.referenced_messages) as string[]
      }),
      ...(row.evaluation_mode && {
        evaluation_mode: row.evaluation_mode as 'overall' | 'individual'
      }),
      ...(row.referenced_objections && {
        referenced_objections: JSON.parse(row.referenced_objections) as string[]
      })
    };
  }

  /**
   * 将数据库行转换为评分要点对象
   */
  private mapRowToScoringPoint(row: EvaluationScoringPointRow): EvaluationScoringPoint {
    const point: EvaluationScoringPoint = {
      id: row.id,
      section_id: row.section_id,
      point_name: row.point_name,
      point_weight: row.point_weight,
      order_index: row.order_index,
      created_at: new Date(row.created_at)
    };
    
    if (row.point_description) {
      point.point_description = row.point_description;
    }
    
    return point;
  }

  // ==================== 评估标准本身的CRUD操作 ====================

  /**
   * 创建新的评估标准
   */
  async createStandard(data: {
    name: string;
    description?: string;
    is_active?: boolean;
  }): Promise<EvaluationStandard> {
    const { v4: uuidv4 } = require('uuid');
    const id = `eval_std_${uuidv4()}`;
    const now = new Date().toISOString();
    
    // 如果新标准要设为激活，先停用其他标准
    if (data.is_active) {
      await db.run(
        'UPDATE evaluation_standards SET is_active = 0'
      );
    }
    
    await db.run(
      `INSERT INTO evaluation_standards (id, name, description, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.name,
        data.description || null,
        data.is_active ? 1 : 0,
        now,
        now
      ]
    );
    
    const standard = await this.getStandardById(id);
    if (!standard) {
      throw new Error('创建评估标准后无法获取');
    }
    
    return standard;
  }

  /**
   * 更新评估标准
   */
  async updateStandard(id: string, data: {
    name?: string;
    description?: string;
  }): Promise<EvaluationStandard> {
    // 验证标准存在
    const existing = await this.getStandardById(id);
    if (!existing) {
      throw new Error('评估标准不存在');
    }
    
    const now = new Date().toISOString();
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
    
    if (updates.length === 0) {
      return existing; // 没有更新
    }
    
    updates.push('updated_at = ?');
    values.push(now);
    values.push(id);
    
    await db.run(
      `UPDATE evaluation_standards SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
    
    const updated = await this.getStandardById(id);
    if (!updated) {
      throw new Error('更新后无法获取评估标准');
    }
    
    return updated;
  }

  /**
   * 删除评估标准（级联删除所有相关数据）
   */
  async deleteStandard(id: string): Promise<void> {
    // 验证标准存在
    const existing = await this.getStandardById(id);
    if (!existing) {
      throw new Error('评估标准不存在');
    }
    
    // 获取所有环节
    const sections = await this.getSectionsByStandardId(id);
    
    // 删除所有评分要点
    for (const section of sections) {
      await db.run(
        'DELETE FROM evaluation_scoring_points WHERE section_id = ?',
        [section.id]
      );
    }
    
    // 删除所有环节
    await db.run(
      'DELETE FROM evaluation_sections WHERE standard_id = ?',
      [id]
    );
    
    // 删除旧版criteria（如果存在）
    await db.run(
      'DELETE FROM evaluation_criteria WHERE standard_id = ?',
      [id]
    );
    
    // 删除标准本身
    await db.run(
      'DELETE FROM evaluation_standards WHERE id = ?',
      [id]
    );
  }

  /**
   * 激活评估标准（同时停用其他标准）
   */
  async activateStandard(id: string): Promise<EvaluationStandard> {
    // 验证标准存在
    const existing = await this.getStandardById(id);
    if (!existing) {
      throw new Error('评估标准不存在');
    }
    
    const now = new Date().toISOString();
    
    // 先停用所有标准
    await db.run('UPDATE evaluation_standards SET is_active = 0');
    
    // 激活指定标准
    await db.run(
      'UPDATE evaluation_standards SET is_active = 1, updated_at = ? WHERE id = ?',
      [now, id]
    );
    
    const activated = await this.getStandardById(id);
    if (!activated) {
      throw new Error('激活后无法获取评估标准');
    }
    
    return activated;
  }
}

export const evaluationStandardService = new EvaluationStandardService();

