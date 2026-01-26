-- 创建智能诊断报告表
-- 用于持久化存储每次诊断的结果

CREATE TABLE IF NOT EXISTS manasim_eval_diagnosis_reports (
    id TEXT PRIMARY KEY,
    trial_id TEXT NOT NULL,                      -- 关联的 Trial
    grade_id TEXT,                               -- 关联的 Grade（可选）
    
    -- 诊断结果
    problem_summary TEXT NOT NULL,               -- 问题概要
    root_cause TEXT NOT NULL,                    -- 根本原因分析
    problematic_turns TEXT,                      -- 问题轮次（JSON数组）
    problematic_nodes TEXT,                      -- 问题节点（JSON数组）
    suggestions TEXT,                            -- 改进建议（JSON数组）
    evidence TEXT,                               -- 证据依据
    
    -- LLM 调用信息
    llm_system_prompt TEXT,                      -- 系统提示词
    llm_user_message TEXT,                       -- 用户消息（诊断输入）
    llm_output TEXT,                             -- LLM 原始输出
    model_used TEXT DEFAULT 'gpt-4o',            -- 使用的模型
    
    -- 元信息
    created_at TEXT DEFAULT (datetime('now')),
    
    FOREIGN KEY (trial_id) REFERENCES manasim_eval_trials(id) ON DELETE CASCADE,
    FOREIGN KEY (grade_id) REFERENCES manasim_eval_trial_grades(id) ON DELETE SET NULL
);

-- 索引
CREATE INDEX idx_diagnosis_reports_trial ON manasim_eval_diagnosis_reports(trial_id);
CREATE INDEX idx_diagnosis_reports_created ON manasim_eval_diagnosis_reports(created_at);

