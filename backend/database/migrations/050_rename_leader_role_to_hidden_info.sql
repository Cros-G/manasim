-- 迁移: 将 leader_role 字段重命名为 hidden_info
-- 目的: 将"对领导的看法"改为更通用的"隐藏信息"

-- SQLite 不支持直接重命名列，需要通过重建表来实现
-- 创建新表
CREATE TABLE IF NOT EXISTS manasim_partners_new (
    id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    name TEXT NOT NULL,
    age INTEGER,
    position TEXT,
    career_length TEXT,
    tenure TEXT,
    bio TEXT NOT NULL,
    hidden_info TEXT,                   -- 原 leader_role，现改为隐藏信息
    verbal_language_styles TEXT,
    non_verbal_language_styles TEXT,
    key_behaviours TEXT NOT NULL,
    negative_behaviours TEXT NOT NULL,
    initial_status TEXT NOT NULL,
    first_line TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id) ON DELETE CASCADE
);

-- 复制数据
INSERT INTO manasim_partners_new 
SELECT 
    id, scenario_id, name, age, position, career_length, tenure, bio,
    leader_role as hidden_info,
    verbal_language_styles, non_verbal_language_styles,
    key_behaviours, negative_behaviours, initial_status, first_line,
    created_at, updated_at
FROM manasim_partners;

-- 删除旧表
DROP TABLE manasim_partners;

-- 重命名新表
ALTER TABLE manasim_partners_new RENAME TO manasim_partners;

