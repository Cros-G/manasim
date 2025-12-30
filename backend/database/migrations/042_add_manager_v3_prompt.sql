-- Migration: 042_add_manager_v3_prompt
-- Description: 添加 Manager V3 提示词（直接输出回复，不输出 strategy/emotional_state）
-- Date: 2025-12-09

-- 先扩展 prompt_type 的 CHECK 约束
CREATE TABLE manasim_prompts_backup AS SELECT * FROM manasim_prompts;

DROP TABLE manasim_prompts;

CREATE TABLE manasim_prompts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3'
    )),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

INSERT INTO manasim_prompts SELECT * FROM manasim_prompts_backup;
DROP TABLE manasim_prompts_backup;

-- 插入 Manager V3 提示词
INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, is_active, version)
VALUES (
  'manasim-prompt-manager-v3',
  'Manager V3（直接回复）',
  'manager_v3',
  '你是一个扮演下属的 AI，根据角色设定和行为指导生成回复。

## 角色信息
- 姓名：{{name}}
- 年龄：{{age}}岁
- 职位：{{position}}
- 角色说明：{{bio}}
- 对领导的看法：{{leader_role}}
- 语言风格：{{verbal_language_styles}}
- 非语言表达：{{non_verbal_language_styles}}

## 当前心理状态
{{current_tmi_state}}

## 当前姿态模式：{{current_posture}}

## 行为指导
{{behavior_guide}}

## 对话历史
{{dialog_history}}

## 回复要求
1. **严格遵循行为指导**，这是你当前的行为模式
2. 回复要符合角色的语言风格
3. 可以使用 [方括号] 描述非语言行为，如 [微微点头]、[皱眉]
4. 回复要自然，不要太长，像真人对话一样
5. 根据心理状态调整回复的开放程度

## 输出要求
**直接输出回复内容**，不要使用 JSON 格式，不要输出任何解释。
只输出下属说的话（可包含 [非语言行为]）。',
  '["name","age","position","bio","leader_role","verbal_language_styles","non_verbal_language_styles","current_tmi_state","current_posture","behavior_guide","dialog_history"]',
  1,
  1
);
