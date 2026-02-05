-- ============================================================================
-- 迁移 066: ManaSim Scenario Eval（AI 下属行为评估）
-- 
-- 目的：评估 AI 下属在对话中的表现是否符合场景预期
-- 注意：这与 manasim_evaluations 表不同，后者是评估学员能力
-- ============================================================================

-- 1. 场景 Eval 定义表
CREATE TABLE IF NOT EXISTS manasim_scenario_evals (
    id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,                    -- 关联场景
    name TEXT NOT NULL,                           -- Eval 名称
    description TEXT,                             -- Eval 描述
    prompt_template TEXT NOT NULL,                -- 提示词模板（支持变量）
    sort_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scenario_evals_scenario ON manasim_scenario_evals(scenario_id);
CREATE INDEX IF NOT EXISTS idx_scenario_evals_active ON manasim_scenario_evals(is_active);

-- 2. Eval 执行结果表
CREATE TABLE IF NOT EXISTS manasim_eval_results (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,                -- 关联对话
    eval_id TEXT,                                 -- 关联 Eval 定义（可能被删除所以允许 NULL）
    eval_name TEXT NOT NULL,                      -- Eval 名称快照
    result TEXT,                                  -- Markdown 结果
    status TEXT NOT NULL DEFAULT 'pending'        -- pending | running | completed | failed
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    error_message TEXT,                           -- 错误信息
    model_used TEXT,                              -- 使用的模型
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (eval_id) REFERENCES manasim_scenario_evals(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_eval_results_conversation ON manasim_eval_results(conversation_id);
CREATE INDEX IF NOT EXISTS idx_eval_results_eval ON manasim_eval_results(eval_id);
CREATE INDEX IF NOT EXISTS idx_eval_results_status ON manasim_eval_results(status);

-- 3. 扩展 system_settings 表：添加 Eval 默认模型
-- SQLite 不支持 IF NOT EXISTS 对 ALTER TABLE，用 PRAGMA 检查
-- 这里直接尝试添加，如果已存在会报错但不影响

-- 先检查列是否存在（通过创建临时视图的方式）
-- 如果列不存在，添加它
SELECT CASE 
    WHEN COUNT(*) = 0 THEN 'need_add'
    ELSE 'exists'
END as check_result
FROM pragma_table_info('system_settings') 
WHERE name = 'manasim_eval_default_model';

-- 注意：SQLite 的 ALTER TABLE ADD COLUMN 如果列已存在会报错
-- 我们用一个安全的方式：先尝试添加，失败就忽略
-- 在 run_migrations.sh 中处理这个逻辑

-- 4. 插入预置 Eval 模板（通用模板，不关联具体场景）
-- 这些将在服务层通过「添加预置模板」功能复制到具体场景








