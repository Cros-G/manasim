-- Migration: 043_add_scenario_generator_prompt
-- Description: 添加智能场景生成提示词
-- Date: 2025-12-29

-- 先扩展 prompt_type 的 CHECK 约束
CREATE TABLE manasim_prompts_backup AS SELECT * FROM manasim_prompts;

DROP TABLE manasim_prompts;

CREATE TABLE manasim_prompts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3', 'scenario_generator'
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

CREATE INDEX IF NOT EXISTS idx_manasim_prompts_type ON manasim_prompts(prompt_type);
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active);

-- 插入场景生成提示词
INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, is_active, version)
VALUES (
  'manasim-prompt-scenario-generator',
  '智能场景生成器',
  'scenario_generator',
  '你是一个 ManaSim 场景设计专家。根据用户提供的场景描述文本，生成结构化的场景配置。

## 用户输入的场景描述
{{user_input}}

## 输出要求
请严格按照以下 JSON 格式输出，不要添加任何其他内容：

```json
{
  "scenario": {
    "task_title": "场景标题（简短有力，如：如何说服资深员工接受新任务？）",
    "background": "场景背景描述（第二人称，如：你是XX部门的新任经理...）",
    "background_thirdperson": "第三人称背景描述（如：学员扮演XX部门的新任经理...）",
    "learner_goal": "学员的练习目标",
    "key_strategies": "关键策略提示",
    "ai_partner_intro": "AI陪练角色简介（一句话）"
  },
  "partner": {
    "name": "角色姓名",
    "age": 年龄数字,
    "position": "职位",
    "career_length": "工作年限（如：8年）",
    "tenure": "在本公司/部门的时间（如：5年）",
    "bio": "角色详细说明（性格、背景、当前状态等，2-3句话）",
    "leader_role": "该角色对领导的看法/态度",
    "verbal_language_styles": "语言风格描述（如：语速较快，喜欢用反问句，偶尔讽刺）",
    "non_verbal_language_styles": "非语言表达描述（如：眼神躲闪，双手抱胸，坐姿后仰）",
    "initial_status": {
      "trust_level": 1到5的数字（1=很低，5=很高）,
      "emotional_state": "初始情绪状态（如：警惕/抵触、犹豫/观望、平静/中立）",
      "concerns": ["担忧1", "担忧2", "担忧3"]
    },
    "first_line": "陪练角色的开场白（第一句话）"
  }
}
```

## 注意事项
1. 如果用户输入信息不足，请合理推测补充
2. 角色性格要鲜明，有挑战性但不极端
3. 初始 trust_level 一般设为 1-3（低信任更有挑战）
4. first_line 要符合角色性格和当前状态
5. 只输出 JSON，不要有其他解释文字',
  '["user_input"]',
  1,
  1
);

