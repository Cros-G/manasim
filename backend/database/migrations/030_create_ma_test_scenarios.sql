-- MA 测试场景表（残局）
-- 用于保存 Multi-Agent 对话的快照，支持后续加载继续对话

CREATE TABLE IF NOT EXISTS ma_test_scenarios (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',  -- JSON array
  
  -- 快照数据
  conversation_snapshot TEXT NOT NULL,  -- JSON: 完整的对话快照
  
  -- 快速检索字段
  source_conversation_id TEXT,
  scene_id TEXT,
  scene_name TEXT,
  message_count INTEGER DEFAULT 0,
  last_message_role TEXT,  -- 'user' | 'assistant'
  last_message_preview TEXT,
  
  -- 模型配置
  conversation_model TEXT,
  
  -- 元数据
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT,
  last_used_at TEXT,
  use_count INTEGER DEFAULT 0
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_ma_test_scenarios_scene_id ON ma_test_scenarios(scene_id);
CREATE INDEX IF NOT EXISTS idx_ma_test_scenarios_created_at ON ma_test_scenarios(created_at);
CREATE INDEX IF NOT EXISTS idx_ma_test_scenarios_use_count ON ma_test_scenarios(use_count);

