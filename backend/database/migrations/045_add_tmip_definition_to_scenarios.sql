-- 为场景表添加 TMIP 定义字段
-- 存储该场景特有的 TMIP 心理状态模型定义（JSON）

ALTER TABLE manasim_scenarios ADD COLUMN tmip_definition TEXT;

-- 注释：tmip_definition 存储 JSON 结构
-- {
--   "scenario_summary": "场景核心冲突概述",
--   "dimensions": [
--     {
--       "id": "维度ID",
--       "name": "维度名称",
--       "description": "维度说明",
--       "levels": [
--         { "id": "级别ID", "name": "级别名称", "description": "描述", "behavioral_signs": ["行为表现"] }
--       ]
--     }
--   ],
--   "postures": [
--     {
--       "id": "姿态ID",
--       "name": "姿态名称",
--       "description": "描述",
--       "trigger_conditions": "触发条件",
--       "verbal_behaviors": ["语言表现"],
--       "non_verbal_behaviors": ["非语言表现"]
--     }
--   ],
--   "initial_state": { "维度ID": "初始级别ID" },
--   "transition_principles": ["状态转变原则"]
-- }


