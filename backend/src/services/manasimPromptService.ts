/**
 * ManaSim 提示词服务
 * 
 * 负责：
 * 1. 提示词 CRUD
 * 2. 提示词渲染（变量替换）
 * 3. 多语言支持
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  ManasimPrompt,
  ManasimPromptRow,
  ManasimPromptType
} from '../types/manasim';
import { systemSettingsService } from './systemSettingsService';

class ManasimPromptService {
  /**
   * 按类型获取激活的提示词
   * @param promptType - 提示词类型
   * @param language - 可选，指定语言。如果不传则使用系统全局设置的语言
   */
  async getPromptByType(promptType: ManasimPromptType, language?: 'zh' | 'en'): Promise<ManasimPrompt> {
    // 🔥 优先使用传入的语言，否则使用系统全局设置
    const targetLanguage = language || await systemSettingsService.getActiveManasimLanguage();
    
    console.log(`[ManasimPromptService] 获取提示词: type=${promptType}, language=${targetLanguage}`);
    
    // 优先查找精确匹配的提示词（type + language）
    let row = await db.get<ManasimPromptRow>(
      'SELECT * FROM manasim_prompts WHERE prompt_type = ? AND is_active = 1 AND language = ?',
      [promptType, targetLanguage]
    );

    // 如果没找到，尝试回退到中文版本
    if (!row && targetLanguage !== 'zh') {
      console.warn(`[ManasimPromptService] 未找到 ${promptType} 的 ${targetLanguage} 版本，回退到 zh 版本`);
      row = await db.get<ManasimPromptRow>(
        'SELECT * FROM manasim_prompts WHERE prompt_type = ? AND is_active = 1 AND language = ?',
        [promptType, 'zh']
    );
    }

    // 如果还是没找到，尝试不带语言条件（兼容旧数据）
    if (!row) {
      row = await db.get<ManasimPromptRow>(
        'SELECT * FROM manasim_prompts WHERE prompt_type = ? AND is_active = 1',
        [promptType]
      );
    }

    if (!row) {
      throw new Error(`提示词类型 ${promptType} 不存在或未激活 (language: ${targetLanguage})`);
    }

    return this.mapRowToPrompt(row);
  }

  /**
   * 获取所有提示词
   */
  async getAllPrompts(): Promise<ManasimPrompt[]> {
    const rows = await db.all<ManasimPromptRow>(
      'SELECT * FROM manasim_prompts ORDER BY sort_order ASC, name ASC'
    );
    return rows.map(this.mapRowToPrompt);
  }

  /**
   * 按语言获取提示词
   */
  async getPromptsByLanguage(language: 'zh' | 'en'): Promise<ManasimPrompt[]> {
    const rows = await db.all<ManasimPromptRow>(
      'SELECT * FROM manasim_prompts WHERE language = ? ORDER BY sort_order ASC, name ASC',
      [language]
    );
    return rows.map(this.mapRowToPrompt);
  }

  /**
   * 渲染提示词（变量替换）
   * 将 {{变量名}} 替换为实际值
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
   * 更新提示词
   */
  async updatePrompt(id: string, data: Partial<ManasimPrompt>): Promise<void> {
    const existing = await db.get<ManasimPromptRow>(
      'SELECT * FROM manasim_prompts WHERE id = ?',
      [id]
    );

    if (!existing) {
      throw new Error(`提示词 ${id} 不存在`);
    }

    const now = new Date().toISOString();
    const updates: string[] = [];
    const values: any[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      values.push(data.name);
    }
    if (data.template !== undefined) {
      updates.push('template = ?');
      values.push(data.template);
    }
    // 🆕 支持更新 User Message 模板
    if (data.user_message_template !== undefined) {
      updates.push('user_message_template = ?');
      values.push(data.user_message_template);
    }
    if (data.variables !== undefined) {
      updates.push('variables = ?');
      values.push(JSON.stringify(data.variables));
    }
    if (data.is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(data.is_active ? 1 : 0);
    }

    if (updates.length > 0) {
      updates.push('updated_at = ?');
      values.push(now);
      values.push(id);

      await db.run(
        `UPDATE manasim_prompts SET ${updates.join(', ')} WHERE id = ?`,
        values
      );
    }
  }

  /**
   * 创建提示词
   */
  async createPrompt(data: {
    name: string;
    prompt_type: ManasimPromptType;
    template: string;
    variables?: string[];
  }): Promise<string> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_prompts 
       (id, name, prompt_type, template, variables, is_active, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.name,
        data.prompt_type,
        data.template,
        JSON.stringify(data.variables || []),
        1,
        1,
        now,
        now
      ]
    );

    return id;
  }

  /**
   * 删除提示词
   */
  async deletePrompt(id: string): Promise<void> {
    const existing = await db.get<ManasimPromptRow>(
      'SELECT * FROM manasim_prompts WHERE id = ?',
      [id]
    );

    if (!existing) {
      throw new Error(`提示词 ${id} 不存在`);
    }

    await db.run('DELETE FROM manasim_prompts WHERE id = ?', [id]);
  }

  /**
   * 更新提示词排序
   */
  async updateSortOrder(items: { id: string; sort_order: number }[]): Promise<void> {
    for (const item of items) {
      await db.run(
        'UPDATE manasim_prompts SET sort_order = ? WHERE id = ?',
        [item.sort_order, item.id]
      );
    }
  }

  /**
   * 映射数据库行到提示词对象
   */
  private mapRowToPrompt(row: ManasimPromptRow): ManasimPrompt {
    let variables: string[] = [];
    try {
      // 支持 JSON 数组格式和逗号分隔格式
      if (row.variables.startsWith('[')) {
      variables = JSON.parse(row.variables);
      } else {
        variables = row.variables.split(',').map(v => v.trim()).filter(v => v);
      }
    } catch {
      // 解析失败使用空数组
    }

    return {
      id: row.id,
      name: row.name,
      prompt_type: row.prompt_type as ManasimPromptType,
      template: row.template,
      user_message_template: row.user_message_template || null,  // 🆕 User Message 模板
      variables,
      language: (row.language || 'zh') as 'zh' | 'en',
      is_active: Boolean(row.is_active),
      version: row.version,
      sort_order: row.sort_order || 0,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }

  // ============================================================================
  // 导出/导入
  // ============================================================================

  /**
   * 导出所有提示词
   */
  async exportAllPrompts(): Promise<any[]> {
    const prompts = await this.getAllPrompts();
    return prompts.map(p => ({
      name: p.name,
      prompt_type: p.prompt_type,
      template: p.template,
      variables: p.variables,
      is_active: p.is_active,
      version: p.version
    }));
  }

  /**
   * 导入提示词（同名覆盖）
   */
  async importPrompts(data: any[]): Promise<{ imported: number; updated: number }> {
    let imported = 0;
    let updated = 0;

    for (const item of data) {
      if (!item.name || !item.prompt_type || !item.template) continue;

      // 查找同名提示词
      const existing = await db.get<ManasimPromptRow>(
        'SELECT * FROM manasim_prompts WHERE name = ?',
        [item.name]
      );

      const now = new Date().toISOString();
      const variablesJson = JSON.stringify(item.variables || []);

      if (existing) {
        // 更新现有提示词
        await db.run(
          `UPDATE manasim_prompts 
           SET template = ?, variables = ?, is_active = ?, version = ?, updated_at = ?
           WHERE id = ?`,
          [item.template, variablesJson, item.is_active ? 1 : 0, item.version || 1, now, existing.id]
        );
        updated++;
      } else {
        // 创建新提示词
        const id = `prompt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        await db.run(
          `INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, is_active, version, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, item.name, item.prompt_type, item.template, variablesJson, item.is_active ? 1 : 0, item.version || 1, now, now]
        );
        imported++;
      }
    }

    return { imported, updated };
  }
}

export const manasimPromptService = new ManasimPromptService();


















