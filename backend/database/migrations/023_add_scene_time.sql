-- Migration: 023_add_scene_time
-- Description: 为场景添加对话时长字段
-- Date: 2025-11-13
-- Purpose: 允许为每个场景设定预期的对话时长，可在系统提示词中通过 ${scene.time} 引用

-- 添加对话时长字段
ALTER TABLE scenes ADD COLUMN time TEXT;

-- 说明：
-- time: 对话时长（文本格式）
--   - 支持灵活的时长描述，如 "30分钟"、"1小时"、"45-60分钟" 等
--   - 允许为 NULL，向后兼容现有场景
--   - 可在系统提示词中通过 ${scene.time} 变量引用








