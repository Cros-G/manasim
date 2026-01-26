-- ============================================================================
-- 迁移 074: 为 ManaSim 提示词添加多语言支持
--
-- 1. 在 manasim_prompts 表添加 language 列
-- 2. 在 system_settings 表添加 active_manasim_language 列
-- ============================================================================

-- 1. 重建 manasim_prompts 表以添加 language 列
CREATE TABLE IF NOT EXISTS manasim_prompts_new (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3', 'scenario_generator', 'scenario_to_tmip',
        'scenario_to_numeric_tmi', 'message_comment', 'evaluation_outcome', 'evaluation_analysis',
        'tmi_behavior_driver_numeric', 'manager_numeric'
    )),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'zh' CHECK (language IN ('zh', 'en')),
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 2. 迁移现有数据（默认设置为中文）
INSERT OR IGNORE INTO manasim_prompts_new 
SELECT id, name, prompt_type, template, variables, 'zh', is_active, version, 
       COALESCE(sort_order, 0), created_at, updated_at 
FROM manasim_prompts;

-- 3. 删除旧表
DROP TABLE IF EXISTS manasim_prompts;

-- 4. 重命名新表
ALTER TABLE manasim_prompts_new RENAME TO manasim_prompts;

-- 5. 重建索引（添加语言索引）
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_type ON manasim_prompts(prompt_type);
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active);
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_language ON manasim_prompts(prompt_type, language, is_active);

-- 6. 添加唯一约束：同一类型 + 语言只能有一个激活的提示词
CREATE UNIQUE INDEX IF NOT EXISTS idx_manasim_prompts_unique_active 
ON manasim_prompts(prompt_type, language) WHERE is_active = 1;

-- 7. 在 system_settings 表添加 active_manasim_language 列
-- 由于 SQLite 不支持直接 ALTER TABLE ADD COLUMN WITH DEFAULT，我们需要检查是否已存在
-- 使用 INSERT 或 UPDATE 方式来添加默认值

-- 先尝试添加列（如果不存在）
-- SQLite 3.35.0+ 支持 ALTER TABLE ADD COLUMN IF NOT EXISTS，但为了兼容性使用另一种方式

-- 检查并添加列（通过临时表方式会比较复杂，这里使用简单的 ALTER）
-- 注意：如果列已存在，这个语句会失败，但不会影响后续操作
ALTER TABLE system_settings ADD COLUMN active_manasim_language TEXT DEFAULT 'zh';


