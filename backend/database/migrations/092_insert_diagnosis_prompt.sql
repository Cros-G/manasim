-- 添加智能诊断提示词到 manasim_prompts 表
-- 需要先修改 CHECK 约束以允许新的 prompt_type

-- SQLite 不支持直接修改 CHECK 约束，需要重建表
-- 创建临时表
CREATE TABLE manasim_prompts_new (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3', 'scenario_generator', 'scenario_to_tmip',
        'scenario_to_numeric_tmi', 'message_comment', 'evaluation_outcome', 'evaluation_analysis',
        'tmi_behavior_driver_numeric', 'manager_numeric',
        'manager_intent_classifier',
        'diagnosis'  -- 新增：智能诊断
    )),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'zh' CHECK (language IN ('zh', 'en')),
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(prompt_type, language)
);

-- 复制数据
INSERT INTO manasim_prompts_new SELECT * FROM manasim_prompts;

-- 删除旧表
DROP TABLE manasim_prompts;

-- 重命名新表
ALTER TABLE manasim_prompts_new RENAME TO manasim_prompts;

-- 重建索引
CREATE INDEX idx_manasim_prompts_type ON manasim_prompts(prompt_type);
CREATE INDEX idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active);

-- 插入中文版诊断提示词
INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, language, is_active, version, sort_order)
VALUES (
  'manasim-prompt-diagnosis',
  '智能诊断',
  'diagnosis',
  '你是一位资深的 AI 对话系统专家，专门诊断 AI 下属对话系统的问题。

你的任务是分析一个对话任务的执行结果，找出问题的根本原因，并给出改进建议。

## 你需要关注的核心节点：

1. **TMI 状态更新节点**（prompt-numeric-tmi-behavior）
   - 负责根据领导的话更新 T(信任)、M(心态)、I(兴趣) 的数值
   - 可能的问题：状态更新不合理、对领导意图理解错误、更新幅度不当

2. **下属回复生成节点**（prompt-numeric-manager）
   - 负责根据 TMI 状态生成合适的回复
   - 可能的问题：回复与 TMI 状态不符、语气不当、没有遵循角色设定

## 输出格式要求：

请用 JSON 格式输出诊断结果，包含以下字段：
{
  "problem_summary": "一句话概括问题",
  "root_cause": "详细的根本原因分析（100-200字）",
  "problematic_turns": [问题最严重的轮次编号数组],
  "problematic_nodes": ["问题节点类型数组"],
  "suggestions": ["具体的改进建议数组，每条建议都要可操作"],
  "evidence": "支持你诊断结论的关键证据"
}',
  '["scenario_info", "grader_info", "dialog_history", "tmi_trajectory", "key_node_outputs"]',
  'zh',
  1,
  1,
  100
);

-- 插入英文版诊断提示词
INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, language, is_active, version, sort_order)
VALUES (
  'manasim-prompt-diagnosis-en',
  'Intelligent Diagnosis',
  'diagnosis',
  'You are a senior AI dialogue system expert, specializing in diagnosing AI subordinate conversation system issues.

Your task is to analyze the execution results of a conversation task, find the root cause of problems, and provide improvement suggestions.

## Core Nodes to Focus On:

1. **TMI State Update Node** (prompt-numeric-tmi-behavior)
   - Responsible for updating T(Trust), M(Mindset), I(Interest) values based on leader''s input
   - Possible issues: Unreasonable state updates, misunderstanding leader''s intent, inappropriate update magnitude

2. **Subordinate Response Generation Node** (prompt-numeric-manager)
   - Responsible for generating appropriate responses based on TMI state
   - Possible issues: Response inconsistent with TMI state, inappropriate tone, not following role settings

## Output Format Requirements:

Please output diagnosis results in JSON format with the following fields:
{
  "problem_summary": "One sentence summary of the problem",
  "root_cause": "Detailed root cause analysis (100-200 words)",
  "problematic_turns": [Array of problematic turn numbers],
  "problematic_nodes": ["Array of problematic node types"],
  "suggestions": ["Array of specific, actionable improvement suggestions"],
  "evidence": "Key evidence supporting your diagnosis"
}',
  '["scenario_info", "grader_info", "dialog_history", "tmi_trajectory", "key_node_outputs"]',
  'en',
  1,
  1,
  101
);
