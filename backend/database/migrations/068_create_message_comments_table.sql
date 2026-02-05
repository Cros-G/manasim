-- ============================================================================
-- 迁移 068: 消息点评表（逐句点评学员发言）
--
-- 目的：存储 AI 对每条学员消息的实时点评
-- 特点：
--   - 与消息一对一关联
--   - 独立于 AI 下属回复，并行生成
--   - 支持重新生成（覆盖更新）
-- ============================================================================

CREATE TABLE IF NOT EXISTS manasim_message_comments (
    id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL UNIQUE,      -- 关联的消息ID（学员消息）
    conversation_id TEXT NOT NULL,        -- 关联对话ID（冗余，方便查询）
    comment TEXT NOT NULL,                -- 点评内容
    model_used TEXT,                      -- 使用的模型
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (message_id) REFERENCES manasim_messages(id) ON DELETE CASCADE,
    FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id) ON DELETE CASCADE
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_message_comments_message ON manasim_message_comments(message_id);
CREATE INDEX IF NOT EXISTS idx_message_comments_conversation ON manasim_message_comments(conversation_id);








