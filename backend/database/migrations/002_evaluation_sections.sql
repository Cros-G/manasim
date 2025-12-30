-- Migration: 002_evaluation_sections
-- Description: 创建新版评估标准表结构（环节-评分要点模式）
-- Date: 2025-01-22
-- Note: 此迁移已集成在 backend/src/models/database.ts 中，会自动执行

-- ==================== 新版评估环节表 ====================

CREATE TABLE IF NOT EXISTS evaluation_sections (
  id TEXT PRIMARY KEY,
  standard_id TEXT NOT NULL,
  section_name TEXT NOT NULL,
  section_type TEXT NOT NULL CHECK (section_type IN ('opening', 'probing', 'info_delivery', 'objection_handling', 'closing', 'other')),
  section_weight REAL NOT NULL CHECK (section_weight >= 0 AND section_weight <= 1),
  order_index INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (standard_id) REFERENCES evaluation_standards(id) ON DELETE CASCADE
);

-- ==================== 新版评分要点表 ====================

CREATE TABLE IF NOT EXISTS evaluation_scoring_points (
  id TEXT PRIMARY KEY,
  section_id TEXT NOT NULL,
  point_name TEXT NOT NULL,
  point_description TEXT,
  point_weight REAL NOT NULL CHECK (point_weight >= 0 AND point_weight <= 1),
  order_index INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (section_id) REFERENCES evaluation_sections(id) ON DELETE CASCADE
);

-- ==================== 索引 ====================

CREATE INDEX IF NOT EXISTS idx_evaluation_sections_standard_id ON evaluation_sections(standard_id);
CREATE INDEX IF NOT EXISTS idx_evaluation_sections_type ON evaluation_sections(section_type);
CREATE INDEX IF NOT EXISTS idx_evaluation_scoring_points_section_id ON evaluation_scoring_points(section_id);

-- ==================== 说明 ====================

-- 1. evaluation_criteria 表保留但标记为 DEPRECATED，用于向后兼容
-- 2. 新版评估使用 evaluation_sections 和 evaluation_scoring_points 表
-- 3. 环节类型 (section_type):
--    - opening: 开场
--    - probing: 探询
--    - info_delivery: 信息传递
--    - objection_handling: 异议处理
--    - closing: 收尾
--    - other: 其他
-- 4. 权重 (weight) 范围: 0-1
--    - 同一标准下所有环节的 section_weight 总和应为 1
--    - 同一环节下所有要点的 point_weight 总和应为 1
--    - 权重校验在应用层执行







