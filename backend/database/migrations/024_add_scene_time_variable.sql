-- Migration: 024_add_scene_time_variable
-- Description: 在变量管理中添加 scene.time 变量
-- Date: 2025-11-13
-- Purpose: 让用户在变量配置页面看到并管理 scene.time 变量

-- 添加 scene.time 变量
INSERT INTO variables (
  id, 
  name, 
  default_value, 
  description, 
  category, 
  created_at, 
  updated_at
) VALUES (
  'var_scene_time',
  'scene.time',
  '',
  '对话时长（文本格式，如 "30分钟"、"1小时" 等）。在场景管理中设置，可在系统提示词中引用。',
  'scene',
  datetime('now'),
  datetime('now')
);








