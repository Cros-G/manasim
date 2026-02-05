-- 迁移 059: 给 manasim_scenarios 表添加数值式 TMI 模式支持
-- tmi_mode: 'semantic' | 'numeric'
-- numeric_tmi_definition: 数值式 TMI 定义的 JSON 字符串

PRAGMA foreign_keys = OFF;

-- 创建临时表（包含新字段）
CREATE TABLE IF NOT EXISTS temp_manasim_scenarios (
    id TEXT PRIMARY KEY,
    task_title TEXT NOT NULL,
    background TEXT NOT NULL,
    background_thirdperson TEXT NOT NULL,
    learner_goal TEXT NOT NULL,
    key_strategies TEXT NOT NULL,
    key_points TEXT DEFAULT '' NOT NULL,
    ai_partner_intro TEXT NOT NULL,
    tmip_definition TEXT,
    tmi_mode TEXT DEFAULT 'semantic' NOT NULL,  -- 新增：TMI 模式
    numeric_tmi_definition TEXT,                 -- 新增：数值式 TMI 定义
    capability_id TEXT REFERENCES manasim_capabilities(id) ON DELETE SET NULL,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 迁移数据
INSERT INTO temp_manasim_scenarios (
    id, task_title, background, background_thirdperson, learner_goal, 
    key_strategies, key_points, ai_partner_intro, tmip_definition, 
    tmi_mode, numeric_tmi_definition, capability_id, is_active, created_at, updated_at
)
SELECT 
    id, task_title, background, background_thirdperson, learner_goal, 
    key_strategies, key_points, ai_partner_intro, tmip_definition, 
    'semantic', NULL, capability_id, is_active, created_at, updated_at
FROM manasim_scenarios;

-- 删除旧表，重命名新表
DROP TABLE manasim_scenarios;
ALTER TABLE temp_manasim_scenarios RENAME TO manasim_scenarios;

-- 重建索引
CREATE INDEX IF NOT EXISTS idx_scenarios_capability ON manasim_scenarios(capability_id);
CREATE INDEX IF NOT EXISTS idx_scenarios_tmi_mode ON manasim_scenarios(tmi_mode);

PRAGMA foreign_keys = ON;











