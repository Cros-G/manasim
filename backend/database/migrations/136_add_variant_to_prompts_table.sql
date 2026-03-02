-- ============================================================================
-- prompts 表添加 variant 列
-- 用于区分 classic/h 变体的提示词（如 persona 类）
-- NULL 表示不区分变体（system, evaluation 等类别保持原样）
-- ============================================================================

ALTER TABLE prompts ADD COLUMN variant TEXT DEFAULT NULL;

-- 回填：给 4 个 persona 提示词设置正确的 variant
UPDATE prompts SET variant = 'classic' WHERE id = 'c813ac3b-b457-4517-8e8b-d790a03b43d3';
UPDATE prompts SET variant = 'classic' WHERE id = 'e5242a63-9a99-4ec2-a046-b5d862a88d8e';
UPDATE prompts SET variant = 'h'       WHERE id = 'h-variant-persona-zh-v1';
UPDATE prompts SET variant = 'h'       WHERE id = 'h-variant-persona-en-v1';

-- 激活两个中文 persona（每个 variant 各一个激活的）
UPDATE prompts SET is_active = 1 WHERE id = 'c813ac3b-b457-4517-8e8b-d790a03b43d3';
UPDATE prompts SET is_active = 1 WHERE id = 'h-variant-persona-zh-v1';
