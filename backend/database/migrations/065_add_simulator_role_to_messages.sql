-- 065: 为 manasim_messages 表的 role 字段添加 'simulator' 选项
-- SQLite 不支持直接修改 CHECK 约束，需要重建表
-- ⚠️ 重要：必须保留原表的所有字段！

-- 1. 创建新表（保留原有字段，仅修改 role 约束）
CREATE TABLE manasim_messages_new (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES manasim_conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'simulator')),
    content TEXT NOT NULL,
    cognitive_state TEXT,
    facilitator_output TEXT,
    timestamp TEXT DEFAULT (datetime('now'))
);

-- 2. 复制数据（使用原表的字段名）
INSERT INTO manasim_messages_new (id, conversation_id, role, content, cognitive_state, facilitator_output, timestamp)
SELECT id, conversation_id, role, content, cognitive_state, facilitator_output, timestamp
FROM manasim_messages;

-- 3. 删除旧表
DROP TABLE manasim_messages;

-- 4. 重命名新表
ALTER TABLE manasim_messages_new RENAME TO manasim_messages;

-- 5. 重建索引
CREATE INDEX IF NOT EXISTS idx_manasim_messages_conversation_id ON manasim_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_manasim_messages_timestamp ON manasim_messages(timestamp);
