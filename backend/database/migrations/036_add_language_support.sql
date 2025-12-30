-- 036_add_language_support.sql
-- 为 Multi-Agent 系统添加多语言支持
-- 支持 zh (中文) 和 en (英文) 两种语言

-- 1. 给 ma_prompts 表添加 language 字段
ALTER TABLE ma_prompts ADD COLUMN language TEXT DEFAULT 'zh';

-- 2. 给 ma_behavior_principles 表添加 language 字段
ALTER TABLE ma_behavior_principles ADD COLUMN language TEXT DEFAULT 'zh';

-- 3. 给 system_settings 表添加 active_ma_language 字段
ALTER TABLE system_settings ADD COLUMN active_ma_language TEXT DEFAULT 'zh';

-- 4. 更新现有记录的 language 为 'zh'（确保一致性）
UPDATE ma_prompts SET language = 'zh' WHERE language IS NULL;
UPDATE ma_behavior_principles SET language = 'zh' WHERE language IS NULL;
UPDATE system_settings SET active_ma_language = 'zh' WHERE active_ma_language IS NULL;

-- 说明：
-- language 字段值：
--   - 'zh': 中文
--   - 'en': 英文
-- 
-- 激活提示词的组合：variant + language
-- 例如：classic + zh = 中文经典版
--       classic + en = 英文经典版
--       h + zh = 中文 H 版
--       h + en = 英文 H 版



