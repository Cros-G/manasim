-- ============================================================================
-- Phase 2.1: Eval 级别 Grader 关联表
-- 
-- 功能：支持在 Eval 层面配置 Grader，自动应用到所有 Task
-- ============================================================================

-- Eval-Grader 关联表
CREATE TABLE IF NOT EXISTS manasim_eval_definition_graders (
    id TEXT PRIMARY KEY,
    eval_id TEXT NOT NULL,
    grader_id TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    
    -- 外键约束
    FOREIGN KEY (eval_id) REFERENCES manasim_eval_definitions(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES manasim_eval_graders(id) ON DELETE CASCADE,
    
    -- 唯一约束：同一个 Eval 不能重复添加同一个 Grader
    UNIQUE(eval_id, grader_id)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_eval_def_graders_eval_id ON manasim_eval_definition_graders(eval_id);
CREATE INDEX IF NOT EXISTS idx_eval_def_graders_grader_id ON manasim_eval_definition_graders(grader_id);

-- 验证
SELECT 'Table manasim_eval_definition_graders created successfully' AS status;

