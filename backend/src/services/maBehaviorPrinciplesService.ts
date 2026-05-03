/**
 * MA 行为准则服务
 * 
 * 管理各环节类型的行为准则配置
 * - 开场 (opening)
 * - 探询 (probing)
 * - 信息传递 (value_demonstration)
 * - 异议处理 (objection_handling)
 * - 收尾 (closing)
 * - 结束 (ending)
 */

import { db } from '../models/database';
import { NotFoundError } from '../middleware/errorHandler';
import { systemSettingsService } from './systemSettingsService';
import { promptVersionHistoryService } from './promptVersionHistoryService';
import {
  MABehaviorPrinciple,
  MABehaviorPrincipleRow,
  MAStageType,
  UpdateBehaviorPrincipleRequest
} from '../types/ma';

class MABehaviorPrinciplesService {
  /**
   * 获取所有行为准则
   */
  async getAllPrinciples(): Promise<MABehaviorPrinciple[]> {
    const rows = await db.all<MABehaviorPrincipleRow>(
      'SELECT * FROM ma_behavior_principles ORDER BY stage_type'
    );
    
    return rows.map(this.mapRowToPrinciple);
  }

  /**
   * 根据环节类型获取行为准则（根据当前激活的 variant 和 language 筛选）
   * @throws NotFoundError 如果不存在激活的行为准则
   */
  async getPrincipleByStageType(stageType: MAStageType): Promise<MABehaviorPrinciple> {
    // 获取当前激活的 variant 和 language
    const activeVariant = await systemSettingsService.getActiveMAVariant();
    const activeLanguage = await systemSettingsService.getActiveMALanguage();
    
    // 优先查找精确匹配的行为准则（variant + language）
    let row = await db.get<MABehaviorPrincipleRow>(
      'SELECT * FROM ma_behavior_principles WHERE stage_type = ? AND is_active = 1 AND variant = ? AND language = ?',
      [stageType, activeVariant, activeLanguage]
    );

    // 如果没找到，尝试回退到中文版本
    if (!row && activeLanguage !== 'zh') {
      console.warn(`[MABehaviorPrinciplesService] 未找到 ${stageType} 的 ${activeLanguage} 版本，回退到 zh 版本`);
      row = await db.get<MABehaviorPrincipleRow>(
        'SELECT * FROM ma_behavior_principles WHERE stage_type = ? AND is_active = 1 AND variant = ? AND language = ?',
        [stageType, activeVariant, 'zh']
      );
    }

    if (!row) {
      throw new NotFoundError(`环节类型 ${stageType} 的行为准则不存在或未激活 (variant: ${activeVariant}, language: ${activeLanguage})`);
    }

    return this.mapRowToPrinciple(row);
  }

  /**
   * 根据环节类型获取激活的行为准则（根据当前激活的 variant 和 language 筛选，不抛错返回 null）
   */
  async getActivePrincipleByStageType(stageType: MAStageType): Promise<MABehaviorPrinciple | null> {
    // 获取当前激活的 variant 和 language
    const activeVariant = await systemSettingsService.getActiveMAVariant();
    const activeLanguage = await systemSettingsService.getActiveMALanguage();
    
    // 优先查找精确匹配
    let row = await db.get<MABehaviorPrincipleRow>(
      'SELECT * FROM ma_behavior_principles WHERE stage_type = ? AND is_active = 1 AND variant = ? AND language = ?',
      [stageType, activeVariant, activeLanguage]
    );

    // 如果没找到，尝试回退到中文版本
    if (!row && activeLanguage !== 'zh') {
      row = await db.get<MABehaviorPrincipleRow>(
        'SELECT * FROM ma_behavior_principles WHERE stage_type = ? AND is_active = 1 AND variant = ? AND language = ?',
        [stageType, activeVariant, 'zh']
      );
    }

    if (!row) {
      return null;
    }

    return this.mapRowToPrinciple(row);
  }

  /**
   * 根据 ID 获取行为准则
   */
  async getPrincipleById(id: string): Promise<MABehaviorPrinciple> {
    const row = await db.get<MABehaviorPrincipleRow>(
      'SELECT * FROM ma_behavior_principles WHERE id = ?',
      [id]
    );

    if (!row) {
      throw new NotFoundError(`行为准则 ${id} 不存在`);
    }

    return this.mapRowToPrinciple(row);
  }

  /**
   * 更新行为准则
   * 自动增加版本号
   */
  async updatePrinciple(
    id: string,
    data: UpdateBehaviorPrincipleRequest
  ): Promise<MABehaviorPrinciple> {
    const current = await this.getPrincipleById(id);

    await promptVersionHistoryService.snapshot('ma_behavior_principles', id, {
      principles_content: current.principlesContent
    });

    const now = new Date().toISOString();

    await db.run(
      `UPDATE ma_behavior_principles 
       SET principles_content = ?, 
           version = version + 1,
           updated_at = ?
       WHERE id = ?`,
      [data.principlesContent, now, id]
    );

    return this.getPrincipleById(id);
  }

  /**
   * 将数据库行映射为业务对象
   */
  private mapRowToPrinciple(row: MABehaviorPrincipleRow): MABehaviorPrinciple {
    return {
      id: row.id,
      stageType: row.stage_type as MAStageType,
      principlesContent: row.principles_content,
      isActive: row.is_active === 1,
      version: row.version,
      variant: (row.variant || 'classic') as 'classic' | 'h',
      language: (row.language || 'zh') as 'zh' | 'en',
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    };
  }
}

export const maBehaviorPrinciplesService = new MABehaviorPrinciplesService();

