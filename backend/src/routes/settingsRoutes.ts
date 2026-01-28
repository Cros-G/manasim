import express from 'express';
import { db } from '../models/database';
import { SystemSettings, SystemSettingsRow, SystemSettingsUpdateRequest } from '../types';

const router = express.Router();

// 获取系统设置
router.get('/', async (_req, res) => {
  try {
    const row = await db.get<SystemSettingsRow>('SELECT * FROM system_settings WHERE id = ?', ['default']);
    
    if (!row) {
      return res.status(404).json({ message: '系统设置不存在' });
    }

    const settings: SystemSettings = {
      memory_window_size: row.memory_window_size,
      evaluation_enabled: Boolean(row.evaluation_enabled),
      default_model: row.default_model,
      evaluation_default_model: row.evaluation_default_model,
      psychological_state_model: row.psychological_state_model,
      process_overview_model: row.process_overview_model,
      active_ma_variant: (row.active_ma_variant || 'classic') as 'classic' | 'h',
      active_ma_language: (row.active_ma_language || 'zh') as 'zh' | 'en',
      active_manasim_language: (row.active_manasim_language || 'zh') as 'zh' | 'en',
      // Eval 相关设置
      eval_max_concurrent: row.eval_max_concurrent ?? 10,
      eval_max_turns: row.eval_max_turns ?? 20,
      eval_intent_detection_enabled: Boolean(row.eval_intent_detection_enabled ?? 1),
      eval_diagnoser_model: row.eval_diagnoser_model ?? 'gpt-4o',
      updated_at: new Date(row.updated_at)
    };

    return res.json({ data: settings, message: '获取系统设置成功' });
  } catch (error) {
    console.error('获取系统设置失败:', error);
    return res.status(500).json({ message: '获取系统设置失败' });
  }
});

// 更新系统设置
router.put('/', async (req, res) => {
  try {
    const updates: SystemSettingsUpdateRequest = req.body;
    const updateFields: string[] = [];
    const values: any[] = [];

    if (updates.memory_window_size !== undefined) {
      updateFields.push('memory_window_size = ?');
      values.push(updates.memory_window_size);
    }

    if (updates.evaluation_enabled !== undefined) {
      updateFields.push('evaluation_enabled = ?');
      values.push(updates.evaluation_enabled ? 1 : 0);
    }

    if (updates.default_model !== undefined) {
      updateFields.push('default_model = ?');
      values.push(updates.default_model);
    }

    if (updates.evaluation_default_model !== undefined) {
      updateFields.push('evaluation_default_model = ?');
      values.push(updates.evaluation_default_model);
    }

    if (updates.psychological_state_model !== undefined) {
      updateFields.push('psychological_state_model = ?');
      values.push(updates.psychological_state_model);
    }

    if (updates.process_overview_model !== undefined) {
      updateFields.push('process_overview_model = ?');
      values.push(updates.process_overview_model);
    }

    if (updates.active_ma_variant !== undefined) {
      updateFields.push('active_ma_variant = ?');
      values.push(updates.active_ma_variant);
    }

    if (updates.active_ma_language !== undefined) {
      updateFields.push('active_ma_language = ?');
      values.push(updates.active_ma_language);
    }

    if (updates.active_manasim_language !== undefined) {
      updateFields.push('active_manasim_language = ?');
      values.push(updates.active_manasim_language);
    }

    // Eval 相关设置
    if (updates.eval_max_concurrent !== undefined) {
      updateFields.push('eval_max_concurrent = ?');
      values.push(updates.eval_max_concurrent);
    }

    if (updates.eval_max_turns !== undefined) {
      updateFields.push('eval_max_turns = ?');
      values.push(updates.eval_max_turns);
    }

    if (updates.eval_intent_detection_enabled !== undefined) {
      updateFields.push('eval_intent_detection_enabled = ?');
      values.push(updates.eval_intent_detection_enabled ? 1 : 0);
    }

    if (updates.eval_diagnoser_model !== undefined) {
      updateFields.push('eval_diagnoser_model = ?');
      values.push(updates.eval_diagnoser_model);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ message: '没有需要更新的字段' });
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP');
    values.push('default');

    const sql = `UPDATE system_settings SET ${updateFields.join(', ')} WHERE id = ?`;
    await db.run(sql, values);

    // 返回更新后的设置
    const row = await db.get<SystemSettingsRow>('SELECT * FROM system_settings WHERE id = ?', ['default']);
    
    const settings: SystemSettings = {
      // id: row!.id, // 移除id字段
      memory_window_size: row!.memory_window_size,
      evaluation_enabled: Boolean(row!.evaluation_enabled),
      default_model: row!.default_model,
      evaluation_default_model: row!.evaluation_default_model,
      psychological_state_model: row!.psychological_state_model,
      process_overview_model: row!.process_overview_model,
      active_ma_variant: (row!.active_ma_variant || 'classic') as 'classic' | 'h',
      active_ma_language: (row!.active_ma_language || 'zh') as 'zh' | 'en',
      active_manasim_language: (row!.active_manasim_language || 'zh') as 'zh' | 'en',
      // Eval 相关设置
      eval_max_concurrent: row!.eval_max_concurrent ?? 10,
      eval_max_turns: row!.eval_max_turns ?? 20,
      eval_intent_detection_enabled: Boolean(row!.eval_intent_detection_enabled ?? 1),
      eval_diagnoser_model: row!.eval_diagnoser_model ?? 'gpt-4o',
      updated_at: new Date(row!.updated_at)
    };

    return res.json({ data: settings, message: '更新系统设置成功' });
  } catch (error) {
    console.error('更新系统设置失败:', error);
    return res.status(500).json({ message: '更新系统设置失败' });
  }
});

export { router as settingsRoutes };
