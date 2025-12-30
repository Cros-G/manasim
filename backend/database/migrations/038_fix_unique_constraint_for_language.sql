-- 038_fix_unique_constraint_for_language.sql
-- 修改唯一约束以支持多语言
-- 原约束：UNIQUE(prompt_set_id, prompt_type, is_active)
-- 新约束：UNIQUE(prompt_set_id, prompt_type, variant, language, is_active)

-- SQLite 不支持直接修改约束，需要重建表

-- ============================================================================
-- 1. 修复 ma_prompts 表
-- ============================================================================

-- 创建新表（带新约束）
CREATE TABLE ma_prompts_new (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL,
    template TEXT NOT NULL,
    variables TEXT,
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    prompt_set_id TEXT DEFAULT 'default-set',
    variant TEXT DEFAULT 'classic',
    language TEXT DEFAULT 'zh',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(prompt_set_id, prompt_type, variant, language, is_active)
);

-- 复制数据
INSERT INTO ma_prompts_new 
SELECT id, name, prompt_type, template, variables, is_active, version, prompt_set_id, variant, language, created_at, updated_at 
FROM ma_prompts;

-- 删除旧表
DROP TABLE ma_prompts;

-- 重命名新表
ALTER TABLE ma_prompts_new RENAME TO ma_prompts;

-- 重建索引
CREATE INDEX idx_ma_prompts_type ON ma_prompts(prompt_type);
CREATE INDEX idx_ma_prompts_active ON ma_prompts(is_active);
CREATE INDEX idx_ma_prompts_set_id ON ma_prompts(prompt_set_id);
CREATE INDEX idx_ma_prompts_type_version ON ma_prompts(prompt_type, version);

-- ============================================================================
-- 2. 修复 ma_behavior_principles 表
-- ============================================================================

-- 创建新表（带新约束）
CREATE TABLE ma_behavior_principles_new (
    id TEXT PRIMARY KEY,
    stage_type TEXT NOT NULL,
    principles_content TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    prompt_set_id TEXT DEFAULT 'default-set',
    variant TEXT DEFAULT 'classic',
    language TEXT DEFAULT 'zh',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(prompt_set_id, stage_type, variant, language, is_active)
);

-- 复制数据
INSERT INTO ma_behavior_principles_new 
SELECT id, stage_type, principles_content, is_active, version, prompt_set_id, variant, language, created_at, updated_at 
FROM ma_behavior_principles;

-- 删除旧表
DROP TABLE ma_behavior_principles;

-- 重命名新表
ALTER TABLE ma_behavior_principles_new RENAME TO ma_behavior_principles;

-- 重建索引
CREATE INDEX idx_ma_behavior_principles_stage_type ON ma_behavior_principles(stage_type);
CREATE INDEX idx_ma_behavior_principles_active ON ma_behavior_principles(is_active);
CREATE INDEX idx_ma_behavior_principles_set_id ON ma_behavior_principles(prompt_set_id);



