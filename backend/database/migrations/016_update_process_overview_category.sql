-- 更新prompts表的category约束，添加'process_overview'
-- SQLite不支持直接修改CHECK约束，需要重建表

PRAGMA foreign_keys=off;

BEGIN TRANSACTION;

-- 1. 创建新表（包含新的category值）
CREATE TABLE prompts_new (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('system', 'persona', 'evaluation', 'fact_check', 'skill_evaluation', 'process_overview')),
  template TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT true,
  variables TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. 复制数据
INSERT INTO prompts_new SELECT * FROM prompts;

-- 3. 删除旧表
DROP TABLE prompts;

-- 4. 重命名新表
ALTER TABLE prompts_new RENAME TO prompts;

-- 5. 更新流程概述提示词的分类
UPDATE prompts 
SET 
  category = 'process_overview',
  updated_at = datetime('now')
WHERE id = 'prompt_process_overview';

COMMIT;

PRAGMA foreign_keys=on;
