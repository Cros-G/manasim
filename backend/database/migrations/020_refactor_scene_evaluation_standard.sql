-- ============================================================================
-- 020_refactor_scene_evaluation_standard.sql
-- 场景评估标准架构重构 - 从内联JSON改为数据库外键引用
-- ============================================================================
-- 目标：
-- 1. 场景的评估标准从内联JSON改为数据库记录
-- 2. 每个场景可以有独立的评估标准副本（场景专属）
-- 3. 流程概述生成可以直接使用数据库标准ID
-- ============================================================================

BEGIN TRANSACTION;

-- ----------------------------------------------------------------------------
-- 1. 扩展 evaluation_standards 表：添加场景专属标准支持
-- ----------------------------------------------------------------------------

-- 1.1 标记是否为场景专属标准
ALTER TABLE evaluation_standards 
ADD COLUMN is_scene_specific INTEGER DEFAULT 0 CHECK (is_scene_specific IN (0, 1));

-- 1.2 记录源模板ID（如果是从模板复制的）
ALTER TABLE evaluation_standards 
ADD COLUMN source_standard_id TEXT DEFAULT NULL;

-- 1.3 记录所属场景ID（如果是场景专属）
ALTER TABLE evaluation_standards 
ADD COLUMN scene_id TEXT DEFAULT NULL;

-- 1.4 记录模板版本（用于后续更新追踪）
ALTER TABLE evaluation_standards 
ADD COLUMN template_version TEXT DEFAULT NULL;

-- 1.5 添加外键约束（场景专属标准关联到场景）
-- 注意：SQLite 不支持直接 ADD CONSTRAINT，需要在后续数据验证时检查
-- 外键关系：source_standard_id -> evaluation_standards(id)
-- 外键关系：scene_id -> scenes(id)

-- ----------------------------------------------------------------------------
-- 2. 扩展 scenes 表：添加评估标准外键引用
-- ----------------------------------------------------------------------------

-- 2.1 添加评估标准ID字段（外键，指向 evaluation_standards 表）
ALTER TABLE scenes 
ADD COLUMN evaluation_standard_id TEXT DEFAULT NULL;

-- 2.2 标记评估标准是否为场景专属
ALTER TABLE scenes 
ADD COLUMN evaluation_standard_is_scene_specific INTEGER DEFAULT 0 CHECK (evaluation_standard_is_scene_specific IN (0, 1));

-- 注意：保留原有的 evaluation_standard TEXT 字段作为备份，不删除
-- 这样可以在数据迁移阶段保留原始数据

-- ----------------------------------------------------------------------------
-- 3. 创建索引以提高查询性能
-- ----------------------------------------------------------------------------

-- 3.1 为 evaluation_standards 的新字段创建索引
CREATE INDEX IF NOT EXISTS idx_evaluation_standards_scene_specific 
  ON evaluation_standards(is_scene_specific);

CREATE INDEX IF NOT EXISTS idx_evaluation_standards_source 
  ON evaluation_standards(source_standard_id);

CREATE INDEX IF NOT EXISTS idx_evaluation_standards_scene_id 
  ON evaluation_standards(scene_id);

-- 3.2 为 scenes 的评估标准ID创建索引
CREATE INDEX IF NOT EXISTS idx_scenes_evaluation_standard_id 
  ON scenes(evaluation_standard_id);

-- ----------------------------------------------------------------------------
-- 4. 添加注释说明（SQLite不支持注释，使用注释表记录）
-- ----------------------------------------------------------------------------

-- 创建迁移记录表（如果不存在）
CREATE TABLE IF NOT EXISTS migration_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  migration_file TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 记录本次迁移的说明
INSERT INTO migration_notes (migration_file, note) VALUES
  ('020_refactor_scene_evaluation_standard', '将场景评估标准从内联JSON改为数据库外键引用'),
  ('020_refactor_scene_evaluation_standard', '新增字段: evaluation_standards.is_scene_specific - 标记场景专属标准'),
  ('020_refactor_scene_evaluation_standard', '新增字段: evaluation_standards.source_standard_id - 记录源模板ID'),
  ('020_refactor_scene_evaluation_standard', '新增字段: evaluation_standards.scene_id - 记录所属场景ID'),
  ('020_refactor_scene_evaluation_standard', '新增字段: scenes.evaluation_standard_id - 评估标准外键'),
  ('020_refactor_scene_evaluation_standard', '保留字段: scenes.evaluation_standard - 原JSON字段作为备份');

COMMIT;

-- ============================================================================
-- 验证迁移
-- ============================================================================
-- 运行以下查询验证迁移是否成功：
-- 
-- 1. 检查 evaluation_standards 表结构：
--    PRAGMA table_info(evaluation_standards);
--    应该看到 is_scene_specific, source_standard_id, scene_id, template_version 列
--
-- 2. 检查 scenes 表结构：
--    PRAGMA table_info(scenes);
--    应该看到 evaluation_standard_id, evaluation_standard_is_scene_specific 列
--    同时还保留原有的 evaluation_standard 列
--
-- 3. 检查索引：
--    SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='evaluation_standards';
--    SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='scenes';
--
-- 4. 检查现有数据是否完整：
--    SELECT COUNT(*) FROM scenes;
--    SELECT COUNT(*) FROM evaluation_standards;
--    数量应该保持不变
-- ============================================================================









