-- 修复 065 迁移造成的问题
-- 如果你执行了错误的 065 迁移导致 manasim_messages 表字段丢失，请运行此脚本

-- 检查当前表结构
-- sqlite3 chatbot.db ".schema manasim_messages"
-- 如果看到 metadata 和 created_at 而不是 cognitive_state 和 timestamp，说明需要修复

-- 方案 1：如果数据已丢失，直接重建正确的表结构
-- ⚠️ 这会删除所有消息数据！

DROP TABLE IF EXISTS manasim_messages;

CREATE TABLE manasim_messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES manasim_conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'simulator')),
    content TEXT NOT NULL,
    cognitive_state TEXT,
    facilitator_output TEXT,
    timestamp TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_manasim_messages_conversation_id ON manasim_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_manasim_messages_timestamp ON manasim_messages(timestamp);

-- 完成后确认
-- sqlite3 chatbot.db ".schema manasim_messages"
-- 应该看到: cognitive_state, facilitator_output, timestamp








