import { db } from '../models/database';
import { SystemSettings, SystemSettingsRow, SystemSettingsUpdateRequest } from '../types';

class SystemSettingsService {
  /**
   * 获取系统设置
   */
  async getSettings(): Promise<SystemSettings> {
    const row = await db.get<SystemSettingsRow>('SELECT * FROM system_settings LIMIT 1');
    
    if (!row) {
      // 如果没有设置记录，创建默认设置
      const defaultSettings: SystemSettings = {
        memory_window_size: 10,
        default_model: 'chatbot-faq-azure-gpt-4o',
        evaluation_enabled: true,
        evaluation_default_model: 'chatbot-faq-azure-gpt-4o',
        psychological_state_model: 'chatbot-faq-azure-gpt-4o',
        process_overview_model: 'chatbot-faq-azure-gpt-4o',
        active_ma_variant: 'classic',
        active_ma_language: 'zh',
        active_manasim_language: 'zh',
        // Eval 相关设置
        eval_max_concurrent: 10,
        eval_max_turns: 20,
        eval_intent_detection_enabled: true,
        eval_diagnoser_model: 'gpt-4o',
        updated_at: new Date()
      };
      
      await this.updateSettings(defaultSettings);
      return defaultSettings;
    }
    
    return {
      memory_window_size: row.memory_window_size,
      default_model: row.default_model,
      evaluation_enabled: row.evaluation_enabled === 1,
      evaluation_default_model: row.evaluation_default_model,
      psychological_state_model: row.psychological_state_model,
      process_overview_model: row.process_overview_model,
      active_ma_variant: (row.active_ma_variant || 'classic') as 'classic' | 'h',
      active_ma_language: (row.active_ma_language || 'zh') as 'zh' | 'en',
      active_manasim_language: (row.active_manasim_language || 'zh') as 'zh' | 'en',
      // Eval 相关设置
      eval_max_concurrent: row.eval_max_concurrent ?? 10,
      eval_max_turns: row.eval_max_turns ?? 20,
      eval_intent_detection_enabled: (row.eval_intent_detection_enabled ?? 1) === 1,
      eval_diagnoser_model: row.eval_diagnoser_model ?? 'gpt-4o',
      updated_at: new Date(row.updated_at)
    };
  }

  /**
   * 更新系统设置
   */
  async updateSettings(settings: SystemSettingsUpdateRequest): Promise<SystemSettings> {
    const now = new Date().toISOString();
    
    // 检查是否已有设置记录
    const existing = await db.get('SELECT id FROM system_settings LIMIT 1');
    
    if (existing) {
      // 更新现有记录
      await db.run(
        `UPDATE system_settings SET 
         memory_window_size = COALESCE(?, memory_window_size),
         default_model = COALESCE(?, default_model),
         evaluation_enabled = COALESCE(?, evaluation_enabled),
         evaluation_default_model = COALESCE(?, evaluation_default_model),
         psychological_state_model = COALESCE(?, psychological_state_model),
         process_overview_model = COALESCE(?, process_overview_model),
         active_ma_variant = COALESCE(?, active_ma_variant),
         active_ma_language = COALESCE(?, active_ma_language),
         active_manasim_language = COALESCE(?, active_manasim_language),
         eval_max_concurrent = COALESCE(?, eval_max_concurrent),
         eval_max_turns = COALESCE(?, eval_max_turns),
         eval_intent_detection_enabled = COALESCE(?, eval_intent_detection_enabled),
         eval_diagnoser_model = COALESCE(?, eval_diagnoser_model),
         updated_at = ?`,
        [
          settings.memory_window_size,
          settings.default_model,
          settings.evaluation_enabled !== undefined ? (settings.evaluation_enabled ? 1 : 0) : undefined,
          settings.evaluation_default_model,
          settings.psychological_state_model,
          settings.process_overview_model,
          settings.active_ma_variant,
          settings.active_ma_language,
          settings.active_manasim_language,
          settings.eval_max_concurrent,
          settings.eval_max_turns,
          settings.eval_intent_detection_enabled !== undefined ? (settings.eval_intent_detection_enabled ? 1 : 0) : undefined,
          settings.eval_diagnoser_model,
          now
        ]
      );
    } else {
      // 创建新记录
      await db.run(
        `INSERT INTO system_settings (memory_window_size, default_model, evaluation_enabled, evaluation_default_model, psychological_state_model, process_overview_model, active_ma_variant, active_ma_language, active_manasim_language, eval_max_concurrent, eval_max_turns, eval_intent_detection_enabled, eval_diagnoser_model, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          settings.memory_window_size || 10,
          settings.default_model || 'chatbot-faq-azure-gpt-4o',
          settings.evaluation_enabled ? 1 : 0,
          settings.evaluation_default_model || 'chatbot-faq-azure-gpt-4o',
          settings.psychological_state_model || 'chatbot-faq-azure-gpt-4o',
          settings.process_overview_model || 'chatbot-faq-azure-gpt-4o',
          settings.active_ma_variant || 'classic',
          settings.active_ma_language || 'zh',
          settings.active_manasim_language || 'zh',
          settings.eval_max_concurrent || 10,
          settings.eval_max_turns || 20,
          settings.eval_intent_detection_enabled !== undefined ? (settings.eval_intent_detection_enabled ? 1 : 0) : 1,
          settings.eval_diagnoser_model || 'gpt-4o',
          now
        ]
      );
    }
    
    return this.getSettings();
  }

  /**
   * 获取默认模型
   */
  async getDefaultModel(): Promise<string> {
    const settings = await this.getSettings();
    return settings.default_model;
  }

  /**
   * 获取内存窗口大小
   */
  async getMemoryWindowSize(): Promise<number> {
    const settings = await this.getSettings();
    return settings.memory_window_size;
  }

  /**
   * 获取心理状态模型
   */
  async getPsychologicalStateModel(): Promise<string> {
    const settings = await this.getSettings();
    return settings.psychological_state_model;
  }

  /**
   * 获取评估是否启用
   */
  async isEvaluationEnabled(): Promise<boolean> {
    const settings = await this.getSettings();
    return settings.evaluation_enabled;
  }

  /**
   * 获取评估默认模型
   */
  async getEvaluationDefaultModel(): Promise<string> {
    const settings = await this.getSettings();
    return settings.evaluation_default_model;
  }

  /**
   * 获取流程概述生成模型
   */
  async getProcessOverviewModel(): Promise<string> {
    const settings = await this.getSettings();
    return settings.process_overview_model;
  }

  /**
   * 获取当前激活的 MA 提示词变体
   */
  async getActiveMAVariant(): Promise<'classic' | 'h'> {
    const settings = await this.getSettings();
    return settings.active_ma_variant;
  }

  /**
   * 设置激活的 MA 提示词变体
   */
  async setActiveMAVariant(variant: 'classic' | 'h'): Promise<void> {
    await this.updateSettings({ active_ma_variant: variant });
  }

  /**
   * 获取当前激活的 MA 提示词语言
   */
  async getActiveMALanguage(): Promise<'zh' | 'en'> {
    const settings = await this.getSettings();
    return settings.active_ma_language;
  }

  /**
   * 设置激活的 MA 提示词语言
   */
  async setActiveMALanguage(language: 'zh' | 'en'): Promise<void> {
    await this.updateSettings({ active_ma_language: language });
  }

  /**
   * 获取当前激活的 ManaSim 提示词语言
   */
  async getActiveManasimLanguage(): Promise<'zh' | 'en'> {
    const settings = await this.getSettings();
    return settings.active_manasim_language;
  }

  /**
   * 设置激活的 ManaSim 提示词语言
   */
  async setActiveManasimLanguage(language: 'zh' | 'en'): Promise<void> {
    await this.updateSettings({ active_manasim_language: language });
  }

  /**
   * 获取智能诊断器使用的模型
   */
  async getEvalDiagnoserModel(): Promise<string> {
    const settings = await this.getSettings();
    return settings.eval_diagnoser_model || 'gpt-4o';
  }

}

export const systemSettingsService = new SystemSettingsService();
