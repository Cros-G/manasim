-- 032: 添加 Multi-Agent 提示词变体（variant）支持
-- 支持 classic（经典版）和 h（h版）两套提示词

-- 1. 给 ma_prompts 表添加 variant 字段
ALTER TABLE ma_prompts ADD COLUMN variant TEXT DEFAULT 'classic';

-- 2. 给 ma_behavior_principles 表添加 variant 字段
ALTER TABLE ma_behavior_principles ADD COLUMN variant TEXT DEFAULT 'classic';

-- 3. 给 system_settings 表添加 active_ma_variant 列
ALTER TABLE system_settings ADD COLUMN active_ma_variant TEXT DEFAULT 'classic';




