-- ManaSim 评估报告表
-- 每个对话只保存最新一次评估（conversation_id 唯一）

CREATE TABLE IF NOT EXISTS manasim_evaluations (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL UNIQUE,      -- 关联对话（一对一）
    
    -- 快照信息（评估时的能力/子能力，防止后续修改影响历史评估）
    capability_id TEXT NOT NULL,               -- 评估时的能力ID
    capability_name TEXT NOT NULL,             -- 评估时的能力名称
    sub_capabilities_snapshot TEXT NOT NULL,   -- JSON: 子能力快照
    
    -- 评估结果
    possible_outcome TEXT,                     -- 谈话可能结果（提示词1）
    radar_scores TEXT,                         -- JSON: {子能力ID: 分数(0-100)}
    sub_capability_summaries TEXT,             -- JSON: {子能力ID: {highlights:[], improvements:[]}}
    encouragement TEXT,                        -- 鼓励语
    
    -- 时间戳
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id) ON DELETE CASCADE
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_evaluations_conversation ON manasim_evaluations(conversation_id);
CREATE INDEX IF NOT EXISTS idx_evaluations_capability ON manasim_evaluations(capability_id);

