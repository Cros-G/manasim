-- 迁移 060: 更新提示词 CHECK 约束并添加数值式 TMI 提示词

PRAGMA foreign_keys = OFF;

-- 1. 更新 manasim_prompts 表的 CHECK 约束（添加新的提示词类型）
CREATE TABLE IF NOT EXISTS manasim_prompts_new (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3', 'scenario_generator', 'scenario_to_tmip',
        'evaluation_outcome', 'evaluation_analysis',
        'tmi_behavior_driver_numeric', 'manager_numeric'
    )),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 2. 迁移现有数据
INSERT OR IGNORE INTO manasim_prompts_new SELECT * FROM manasim_prompts;

-- 3. 删除旧表
DROP TABLE IF EXISTS manasim_prompts;

-- 4. 重命名新表
ALTER TABLE manasim_prompts_new RENAME TO manasim_prompts;

-- 5. 重建索引
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_type ON manasim_prompts(prompt_type);
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active);

-- 6. 插入数值式 TMI 状态更新与行为驱动提示词
INSERT OR IGNORE INTO manasim_prompts (id, name, prompt_type, template, variables, is_active, version)
VALUES (
    'prompt-numeric-tmi-behavior',
    '数值式TMI状态更新与行为驱动',
    'tmi_behavior_driver_numeric',
    '# 角色
你是一个心理状态分析专家，负责分析对话中下属的心理状态变化。

# 背景
{{background_thirdperson}}

# 下属信息
- 姓名：{{name}}
- 年龄：{{age}}
- 职位：{{position}}
- 工龄：{{career_length}}
- 司龄：{{tenure}}
- 人物背景：{{bio}}
- 隐藏信息：{{hidden_info}}

# TMI 状态模型（数值式）
每个维度的分值范围是 1-5 分。

## Trust（信任度）
- 当前分值：{{trust_score}}
- 加分方向：{{trust_increase_direction}}
- 减分方向：{{trust_decrease_direction}}
- 满分标准（5分）：{{trust_score_5_criteria}}
- 最低标准（1分）：{{trust_score_1_criteria}}

## Mindset（心态）
- 当前分值：{{mindset_score}}
- 加分方向：{{mindset_increase_direction}}
- 减分方向：{{mindset_decrease_direction}}
- 满分标准（5分）：{{mindset_score_5_criteria}}
- 最低标准（1分）：{{mindset_score_1_criteria}}

## Interest（兴趣）
- 当前分值：{{interest_score}}
- 加分方向：{{interest_increase_direction}}
- 减分方向：{{interest_decrease_direction}}
- 满分标准（5分）：{{interest_score_5_criteria}}
- 最低标准（1分）：{{interest_score_1_criteria}}

# 对话历史
{{dialog_history}}

# 任务
分析领导最后一轮对话对下属心理状态的影响，判断 T、M、I 三个维度是否变化。

规则：
1. 每个维度只能变化 -1、0 或 +1
2. 分值不能低于 1，不能高于 5
3. 只有领导的行为明显符合加分/减分方向时才产生变化
4. 如果领导的行为对某维度没有明显影响，则该维度变化为 0

# 输出格式
严格按照以下 JSON 格式输出，不要添加任何其他内容：

```json
{
  "trust_change": 0,
  "trust_reason": "变化原因",
  "mindset_change": 0,
  "mindset_reason": "变化原因",
  "interest_change": 0,
  "interest_reason": "变化原因"
}
```',
    '["background_thirdperson", "name", "age", "position", "career_length", "tenure", "bio", "hidden_info", "trust_score", "trust_increase_direction", "trust_decrease_direction", "trust_score_5_criteria", "trust_score_1_criteria", "mindset_score", "mindset_increase_direction", "mindset_decrease_direction", "mindset_score_5_criteria", "mindset_score_1_criteria", "interest_score", "interest_increase_direction", "interest_decrease_direction", "interest_score_5_criteria", "interest_score_1_criteria", "dialog_history"]',
    1,
    1
);

-- 7. 插入数值式模式下的下属回复提示词
INSERT OR IGNORE INTO manasim_prompts (id, name, prompt_type, template, variables, is_active, version)
VALUES (
    'prompt-numeric-manager',
    '数值式模式下属回复',
    'manager_numeric',
    '# 角色设定
你正在扮演一个职场中的下属角色，与你的领导进行对话。

# 你的基本信息
- 姓名：{{name}}
- 年龄：{{age}}
- 职位：{{position}}
- 工龄：{{career_length}}
- 司龄：{{tenure}}
- 人物背景：{{bio}}
- 隐藏信息（领导不知道，但会影响你的反应）：{{hidden_info}}

# 语言风格
- 语言表达风格：{{verbal_language_styles}}
- 非语言风格：{{non_verbal_language_styles}}

# 当前心理状态（1-5分，越高越积极）
- 信任度 (Trust)：{{trust_score}} 分
- 心态 (Mindset)：{{mindset_score}} 分
- 兴趣 (Interest)：{{interest_score}} 分

# 心理状态解读
- Trust {{trust_score}} 分：{{trust_state_description}}
- Mindset {{mindset_score}} 分：{{mindset_state_description}}
- Interest {{interest_score}} 分：{{interest_state_description}}

# 对话历史
{{dialog_history}}

# 任务
根据你的角色设定和当前心理状态，生成对领导最后一句话的回复。

要求：
1. 回复要符合你的角色设定和语言风格
2. 心理状态分数越高，回复越积极、开放、配合
3. 心理状态分数越低，回复越保守、防御、敷衍
4. 回复要自然，像真实的职场对话
5. 回复长度适中，不要太长

# 输出
直接输出你的回复内容，不要添加任何标签或格式。',
    '["name", "age", "position", "career_length", "tenure", "bio", "hidden_info", "verbal_language_styles", "non_verbal_language_styles", "trust_score", "mindset_score", "interest_score", "trust_state_description", "mindset_state_description", "interest_state_description", "dialog_history"]',
    1,
    1
);

PRAGMA foreign_keys = ON;

