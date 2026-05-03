/**
 * MA 提示词服务
 * 
 * 管理 Facilitator 和 Customer 的系统提示词模板
 * 支持版本管理：新建、编辑、激活、删除版本
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { NotFoundError, ValidationError } from '../middleware/errorHandler';
import { systemSettingsService } from './systemSettingsService';
import { promptVersionHistoryService } from './promptVersionHistoryService';
import {
  MAPrompt,
  MAPromptRow,
  MAPromptType,
  UpdateMAPromptRequest
} from '../types/ma';

class MAPromptService {
  /**
   * 获取所有 MA 提示词（按类型和版本排序）
   */
  async getAllPrompts(): Promise<MAPrompt[]> {
    const rows = await db.all<MAPromptRow>(
      'SELECT * FROM ma_prompts ORDER BY updated_at DESC'
    );
    
    return rows.map(this.mapRowToPrompt);
  }

  /**
   * 获取指定类型的所有版本
   */
  async getVersionsByType(promptType: MAPromptType): Promise<MAPrompt[]> {
    const rows = await db.all<MAPromptRow>(
      'SELECT * FROM ma_prompts WHERE prompt_type = ? ORDER BY version DESC',
      [promptType]
    );
    
    return rows.map(this.mapRowToPrompt);
  }

  /**
   * 根据类型获取激活的提示词（根据当前激活的 variant 和 language 筛选）
   * @throws NotFoundError 如果不存在激活的提示词
   */
  async getPromptByType(promptType: MAPromptType): Promise<MAPrompt> {
    // 获取当前激活的 variant 和 language
    const activeVariant = await systemSettingsService.getActiveMAVariant();
    const activeLanguage = await systemSettingsService.getActiveMALanguage();
    
    // 优先查找精确匹配的提示词（variant + language）
    let row = await db.get<MAPromptRow>(
      'SELECT * FROM ma_prompts WHERE prompt_type = ? AND is_active = 1 AND variant = ? AND language = ?',
      [promptType, activeVariant, activeLanguage]
    );

    // 如果没找到，尝试回退到中文版本
    if (!row && activeLanguage !== 'zh') {
      console.warn(`[MAPromptService] 未找到 ${promptType} 的 ${activeLanguage} 版本，回退到 zh 版本`);
      row = await db.get<MAPromptRow>(
        'SELECT * FROM ma_prompts WHERE prompt_type = ? AND is_active = 1 AND variant = ? AND language = ?',
        [promptType, activeVariant, 'zh']
      );
    }

    if (!row) {
      throw new NotFoundError(`类型 ${promptType} 的 MA 提示词不存在或未激活 (variant: ${activeVariant}, language: ${activeLanguage})`);
    }

    return this.mapRowToPrompt(row);
  }

  /**
   * 根据 ID 获取提示词
   */
  async getPromptById(id: string): Promise<MAPrompt> {
    const row = await db.get<MAPromptRow>(
      'SELECT * FROM ma_prompts WHERE id = ?',
      [id]
    );

    if (!row) {
      throw new NotFoundError(`MA 提示词 ${id} 不存在`);
    }

    return this.mapRowToPrompt(row);
  }

  /**
   * 更新提示词（保存前自动创建快照）
   */
  async updatePrompt(
    id: string,
    data: UpdateMAPromptRequest
  ): Promise<MAPrompt> {
    const current = await this.getPromptById(id);

    await promptVersionHistoryService.snapshot('ma_prompts', id, {
      name: current.name,
      template: current.template,
      variables: JSON.stringify(current.variables),
      user_message: current.userMessage ?? null
    });

    const now = new Date().toISOString();
    const updates: string[] = ['updated_at = ?'];
    const values: any[] = [now];

    if (data.template !== undefined) {
      updates.push('template = ?');
      values.push(data.template);
    }

    if (data.name !== undefined) {
      updates.push('name = ?');
      values.push(data.name);
    }

    if (data.variables !== undefined) {
      updates.push('variables = ?');
      values.push(JSON.stringify(data.variables));
    }

    if (data.userMessage !== undefined) {
      updates.push('user_message = ?');
      values.push(data.userMessage);
    }

    values.push(id);

    await db.run(
      `UPDATE ma_prompts SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    return this.getPromptById(id);
  }

  /**
   * 创建新版本（基于现有提示词或全新创建）
   */
  async createVersion(
    promptType: MAPromptType,
    data: { name: string; template: string; variables?: string[]; userMessage?: string | null }
  ): Promise<MAPrompt> {
    // 获取当前类型的最大版本号
    const maxVersionRow = await db.get<{ max_version: number }>(
      'SELECT MAX(version) as max_version FROM ma_prompts WHERE prompt_type = ?',
      [promptType]
    );
    const newVersion = (maxVersionRow?.max_version || 0) + 1;

    const id = uuidv4();
    const now = new Date().toISOString();
    const variables = JSON.stringify(data.variables || []);

    await db.run(
      `INSERT INTO ma_prompts (id, name, prompt_type, template, variables, user_message, is_active, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [id, data.name, promptType, data.template, variables, data.userMessage ?? null, newVersion, now, now]
    );

    return this.getPromptById(id);
  }

  /**
   * 激活指定版本
   * 同时将该类型的其他版本设为非激活
   */
  async activateVersion(id: string): Promise<MAPrompt> {
    const prompt = await this.getPromptById(id);

    // 先将同类型的所有提示词设为非激活
    await db.run(
      'UPDATE ma_prompts SET is_active = 0, updated_at = ? WHERE prompt_type = ?',
      [new Date().toISOString(), prompt.promptType]
    );

    // 激活指定版本
    await db.run(
      'UPDATE ma_prompts SET is_active = 1, updated_at = ? WHERE id = ?',
      [new Date().toISOString(), id]
    );

    return this.getPromptById(id);
  }

  /**
   * 删除版本
   * 不允许删除当前激活的版本
   */
  async deleteVersion(id: string): Promise<void> {
    const prompt = await this.getPromptById(id);

    if (prompt.isActive) {
      throw new ValidationError('不能删除当前激活的版本，请先激活其他版本');
    }

    await db.run('DELETE FROM ma_prompts WHERE id = ?', [id]);
  }

  /**
   * 复制版本（创建副本）
   */
  async duplicateVersion(id: string, newName?: string): Promise<MAPrompt> {
    const original = await this.getPromptById(id);
    
    return this.createVersion(original.promptType, {
      name: newName || `${original.name} (副本)`,
      template: original.template,
      variables: original.variables
    });
  }

  /**
   * 渲染提示词模板
   * 将 {{variable}} 替换为实际值
   */
  renderPrompt(template: string, variables: Record<string, string>): string {
    let result = template;
    
    for (const [key, value] of Object.entries(variables)) {
      // 使用全局替换
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
      result = result.replace(regex, value);
    }
    
    return result;
  }

  /**
   * 将数据库行映射为业务对象
   */
  private mapRowToPrompt(row: MAPromptRow): MAPrompt {
    let variables: string[] = [];
    try {
      variables = row.variables ? JSON.parse(row.variables) : [];
    } catch {
      console.warn(`解析 MA 提示词变量失败: ${row.id}`);
    }

    return {
      id: row.id,
      name: row.name,
      promptType: row.prompt_type as MAPromptType,
      template: row.template,
      variables,
      userMessage: row.user_message ?? null,
      isActive: row.is_active === 1,
      version: row.version,
      variant: (row.variant || 'classic') as 'classic' | 'h',
      language: (row.language || 'zh') as 'zh' | 'en',
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    };
  }
}

export const maPromptService = new MAPromptService();

