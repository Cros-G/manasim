-- 迁移: 更新提示词中的 leader_role 变量为 hidden_info
-- 目的: 配合字段重命名，将提示词中的变量引用同步更新

-- 更新 manasim_prompts 表
UPDATE manasim_prompts 
SET template = REPLACE(template, '{{leader_role}}', '{{hidden_info}}'),
    variables = REPLACE(variables, '"leader_role"', '"hidden_info"'),
    template = REPLACE(template, '对领导的看法', '隐藏信息'),
    updated_at = datetime('now')
WHERE template LIKE '%leader_role%' OR variables LIKE '%leader_role%';
