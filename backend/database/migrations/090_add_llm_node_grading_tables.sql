-- ============================================================================
-- Phase 3.1: LLM 节点级 Grader 支持
-- 
-- 新增表：
-- 1. manasim_eval_trial_llm_calls - 记录每次 LLM 调用的输入输出
-- 2. manasim_eval_task_node_graders - Task 与节点级 Grader 的关联
-- 3. manasim_eval_trial_node_grades - 节点级评分结果
-- ============================================================================

-- 1. LLM 调用记录表
-- 记录 Trial 执行过程中的每次 LLM 调用
CREATE TABLE IF NOT EXISTS manasim_eval_trial_llm_calls (
    id TEXT PRIMARY KEY,
    trial_id TEXT NOT NULL,
    turn_number INTEGER NOT NULL,           -- 第几轮对话
    node_type TEXT NOT NULL,                -- 节点类型: simulator, intent_classifier, info_extractor, behavior_driver, subordinate_response
    
    -- LLM 输入输出
    system_prompt TEXT NOT NULL,            -- 系统提示词
    user_message TEXT NOT NULL,             -- 用户消息
    llm_output TEXT NOT NULL,               -- LLM 原始输出
    
    -- 元数据
    model_used TEXT,                        -- 使用的模型
    prompt_tokens INTEGER,                  -- Prompt token 数
    completion_tokens INTEGER,              -- Completion token 数
    duration_ms INTEGER,                    -- 耗时毫秒
    
    created_at TEXT DEFAULT (datetime('now')),
    
    FOREIGN KEY (trial_id) REFERENCES manasim_eval_trials(id) ON DELETE CASCADE
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_trial_llm_calls_trial_id ON manasim_eval_trial_llm_calls(trial_id);
CREATE INDEX IF NOT EXISTS idx_trial_llm_calls_node_type ON manasim_eval_trial_llm_calls(node_type);


-- 2. Task-节点级 Grader 关联表
-- 配置 Task 中哪些 LLM 节点需要被哪些 Grader 评分
CREATE TABLE IF NOT EXISTS manasim_eval_task_node_graders (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    grader_id TEXT NOT NULL,
    node_type TEXT NOT NULL,                -- 要评分的节点类型
    
    created_at TEXT DEFAULT (datetime('now')),
    
    FOREIGN KEY (task_id) REFERENCES manasim_eval_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES manasim_eval_graders(id) ON DELETE CASCADE,
    
    -- 同一个 Task 的同一个节点类型不能重复添加同一个 Grader
    UNIQUE(task_id, grader_id, node_type)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_task_node_graders_task_id ON manasim_eval_task_node_graders(task_id);
CREATE INDEX IF NOT EXISTS idx_task_node_graders_node_type ON manasim_eval_task_node_graders(node_type);


-- 3. 节点级评分结果表
CREATE TABLE IF NOT EXISTS manasim_eval_trial_node_grades (
    id TEXT PRIMARY KEY,
    trial_id TEXT NOT NULL,
    llm_call_id TEXT NOT NULL,              -- 关联到具体的 LLM 调用
    grader_id TEXT NOT NULL,
    grader_name_snapshot TEXT,              -- Grader 名称快照
    
    node_type TEXT NOT NULL,                -- 节点类型
    turn_number INTEGER NOT NULL,           -- 第几轮
    
    -- 评分结果
    score INTEGER,                          -- 分数
    reason TEXT,                            -- 理由
    status TEXT DEFAULT 'pending',          -- pending, running, completed, failed
    error_message TEXT,                     -- 错误信息
    
    -- 执行信息
    model_used TEXT,
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    duration_ms INTEGER,
    
    created_at TEXT DEFAULT (datetime('now')),
    
    FOREIGN KEY (trial_id) REFERENCES manasim_eval_trials(id) ON DELETE CASCADE,
    FOREIGN KEY (llm_call_id) REFERENCES manasim_eval_trial_llm_calls(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES manasim_eval_graders(id) ON DELETE CASCADE
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_trial_node_grades_trial_id ON manasim_eval_trial_node_grades(trial_id);
CREATE INDEX IF NOT EXISTS idx_trial_node_grades_llm_call_id ON manasim_eval_trial_node_grades(llm_call_id);
CREATE INDEX IF NOT EXISTS idx_trial_node_grades_node_type ON manasim_eval_trial_node_grades(node_type);


-- 验证
SELECT 'Tables for LLM node grading created successfully' AS status;

