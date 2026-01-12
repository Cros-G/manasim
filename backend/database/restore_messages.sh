#!/bin/bash
cd /Users/gongqipeng/Desktop/chatbot-demo/backend/database

echo "1. 删除当前的 manasim_messages 表..."
sqlite3 chatbot.db "DROP TABLE IF EXISTS manasim_messages"

echo "2. 从备份恢复表结构和数据..."
sqlite3 chatbot.db.backup_20260112_210632 ".dump manasim_messages" | sqlite3 chatbot.db

echo "3. 修改 CHECK 约束以支持 simulator 角色..."
# 创建临时表
sqlite3 chatbot.db << 'EOF'
CREATE TABLE manasim_messages_temp (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'simulator')),
    content TEXT NOT NULL,
    cognitive_state TEXT,
    facilitator_output TEXT,
    timestamp TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id) ON DELETE CASCADE
);

INSERT INTO manasim_messages_temp SELECT * FROM manasim_messages;

DROP TABLE manasim_messages;

ALTER TABLE manasim_messages_temp RENAME TO manasim_messages;

CREATE INDEX IF NOT EXISTS idx_manasim_messages_conversation ON manasim_messages(conversation_id);
EOF

echo "4. 验证..."
COUNT=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_messages")
echo "✅ 恢复完成！消息数量: $COUNT"

