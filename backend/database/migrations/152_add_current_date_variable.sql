-- 添加 current_date 系统变量
-- 版本：152
-- 日期：2026-03-11
-- 目的：提供真实世界当前日期变量，供各种 prompt 以 YYYY-MM-DD 格式引用

INSERT OR IGNORE INTO variables (
  id,
  name,
  default_value,
  description,
  category,
  is_system,
  created_at,
  updated_at
) VALUES (
  'var_current_date',
  'current_date',
  '自动生成（YYYY-MM-DD）',
  '真实世界当前日期。系统会在运行时按本机本地时区自动注入，格式为 YYYY-MM-DD。系统提示词可用 ${current_date}，评估/调试等模板可用 {{current_date}}。',
  'system',
  1,
  datetime('now'),
  datetime('now')
);
