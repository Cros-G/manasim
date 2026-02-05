-- 添加 role_name 字段到 scenes 表
-- 用于在 Multi-Agent 场景中设置 {{roleName}} 变量
-- 该变量会在 Customer 提示词中被渲染（如：你是{{roleName}}，是一个客户...）

ALTER TABLE scenes ADD COLUMN role_name TEXT;

-- 为现有场景设置默认值（尝试从 role_info 中提取，或使用"客户"）
-- 注意：这只是一个初始化操作，用户之后可以在场景编辑中修改
UPDATE scenes 
SET role_name = '客户'
WHERE role_name IS NULL;











