-- 迁移 124: 添加独立子能力评估器提示词
-- 
-- 背景：评估 V3 改造，将 5 个子能力拆分为独立评估
-- 新增提示词类型：sub_capability_evaluator, encouragement_generator

-- 1. 备份数据
CREATE TABLE manasim_prompts_backup AS SELECT * FROM manasim_prompts;

-- 2. 删除旧表
DROP TABLE manasim_prompts;

-- 3. 创建新表（添加新的 prompt_type）
CREATE TABLE manasim_prompts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3', 'scenario_generator', 'scenario_to_tmip',
        'scenario_to_numeric_tmi', 'message_comment', 'evaluation_outcome', 'evaluation_analysis',
        'tmi_behavior_driver_numeric', 'manager_numeric',
        'manager_intent_classifier',
        'diagnosis',
        'sub_capability_suggester',
        'prompt_hacking_detector',
        'sub_capability_evaluator',
        'encouragement_generator'
    )),
    template TEXT NOT NULL,
    user_message_template TEXT,
    variables TEXT NOT NULL,
    language TEXT DEFAULT 'zh' CHECK(language IN ('zh', 'en')),
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 4. 恢复数据
INSERT INTO manasim_prompts SELECT * FROM manasim_prompts_backup;

-- 5. 删除备份表
DROP TABLE manasim_prompts_backup;

-- 6. 插入中文版 - 单个子能力评估器
INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, language, is_active, version, sort_order, created_at, updated_at)
VALUES (
  'prompt-sub-cap-evaluator-zh',
  '单个子能力评估器',
  'sub_capability_evaluator',
  '<任务>
你是一位资深的管理沟通教练。请评估学员（领导）在以下**单个子能力**上的表现。

<场景信息>
{{scenario_background}}

学员目标：{{learner_goal}}
</场景信息>

<下属信息>
- 姓名：{{partner_name}}
- 职位：{{partner_position}}
- 角色说明：{{partner_bio}}
- 学员不知道但下属知道的：{{partner_hidden_info}}
</下属信息>

<对话历史>
{{dialog_history}}
</对话历史>

<待评估的子能力>
**名称**：{{sub_capability_name}}
**定义**：{{sub_capability_definition}}

**通用评分标准**：
- 等级1（最低）：{{level_1_criteria}}
- 等级2：{{level_2_criteria}}
- 等级3（中等）：{{level_3_criteria}}
- 等级4：{{level_4_criteria}}
- 等级5（最高）：{{level_5_criteria}}
</待评估的子能力>

<评估步骤>
**第一步：场景化标准分析**
请先分析：在这个**具体场景**下，"{{sub_capability_name}}"这个能力：
- 怎样的表现算**好**？（结合场景、下属特点、学员目标，给出具体行为示例）
- 怎样的表现算**不好**？（结合场景给出具体行为示例）

**第二步：对照评估**
对照你分析出的场景化标准，评估学员的实际表现：
- 学员符合哪个等级？
- 具体分数是多少？（0-100，参考：等级1=0-30，等级2=31-60，等级3=61-80，等级4=81-99，等级5=100）
- 有哪些亮点？（0-3个，具体、简洁）
- 有哪些待提升点？（0-3个，必须是对话中**实际出现的具体时机**可以做得更好，不要泛泛而谈）
</评估步骤>

<待提升点要求>
1. 必须指向对话中的**具体时刻或具体发言**
2. 禁止使用"可以更早地……"、"可以进一步……"等笼统表述
3. 好的待提升点应该是：指出对话中某个具体的转折点或回应，并给出一个具体的替代说法示例
4. 如果学员表现确实不错，找不到自然、不牵强的提升点，就应当打高分，宁可不提待提升点
5. 如果得分是100分，可以没有待提升点；如果得分不是100分，必须至少有一个待提升点
</待提升点要求>

<输出格式>
请输出 JSON，不要输出其他内容：

```json
{
  "scenario_analysis": {
    "good_behaviors": "在这个场景下，好的表现是：...",
    "bad_behaviors": "在这个场景下，不好的表现是：..."
  },
  "evaluation": {
    "level": 3,
    "score": 75,
    "highlights": ["亮点1", "亮点2"],
    "improvements": ["待提升点1"]
  }
}
```
</输出格式>
</任务>',
  '["scenario_background", "learner_goal", "partner_name", "partner_position", "partner_bio", "partner_hidden_info", "dialog_history", "sub_capability_name", "sub_capability_definition", "level_1_criteria", "level_2_criteria", "level_3_criteria", "level_4_criteria", "level_5_criteria"]',
  'zh',
  1,
  1,
  300,
  datetime('now'),
  datetime('now')
);

-- 7. 插入英文版 - 单个子能力评估器
INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, language, is_active, version, sort_order, created_at, updated_at)
VALUES (
  'prompt-sub-cap-evaluator-en',
  'Single Sub-Capability Evaluator',
  'sub_capability_evaluator',
  '<task>
You are an experienced management communication coach. Please evaluate the learner''s (manager''s) performance on the following **single sub-capability**.

<scenario_info>
{{scenario_background}}

Learner''s Goal: {{learner_goal}}
</scenario_info>

<subordinate_info>
- Name: {{partner_name}}
- Position: {{partner_position}}
- Background: {{partner_bio}}
- What the subordinate knows but the learner doesn''t: {{partner_hidden_info}}
</subordinate_info>

<dialog_history>
{{dialog_history}}
</dialog_history>

<sub_capability_to_evaluate>
**Name**: {{sub_capability_name}}
**Definition**: {{sub_capability_definition}}

**General Scoring Criteria**:
- Level 1 (Lowest): {{level_1_criteria}}
- Level 2: {{level_2_criteria}}
- Level 3 (Medium): {{level_3_criteria}}
- Level 4: {{level_4_criteria}}
- Level 5 (Highest): {{level_5_criteria}}
</sub_capability_to_evaluate>

<evaluation_steps>
**Step 1: Scenario-Specific Standard Analysis**
First, analyze: In this **specific scenario**, for the capability "{{sub_capability_name}}":
- What constitutes **good** performance? (Provide specific behavioral examples considering the scenario, subordinate characteristics, and learner''s goal)
- What constitutes **poor** performance? (Provide specific behavioral examples for this scenario)

**Step 2: Comparative Evaluation**
Compare the learner''s actual performance against your scenario-specific standards:
- Which level does the learner meet?
- What is the specific score? (0-100, reference: Level 1=0-30, Level 2=31-60, Level 3=61-80, Level 4=81-99, Level 5=100)
- What are the highlights? (0-3, specific and concise)
- What are the areas for improvement? (0-3, must be **specific moments in the dialogue** where they could have done better, not generic advice)
</evaluation_steps>

<improvement_requirements>
1. Must point to a **specific moment or specific statement** in the dialogue
2. Avoid generic phrases like "could have done earlier..." or "could have explored further..."
3. Good improvement points should: identify a specific turning point or response in the dialogue, and provide a concrete alternative phrasing
4. If the learner performed well and there are no natural, non-forced improvement points, give a high score and provide no improvement points
5. If the score is 100, no improvement points are needed; if the score is not 100, there must be at least one improvement point
</improvement_requirements>

<output_format>
Output JSON only, no other content:

```json
{
  "scenario_analysis": {
    "good_behaviors": "In this scenario, good performance looks like: ...",
    "bad_behaviors": "In this scenario, poor performance looks like: ..."
  },
  "evaluation": {
    "level": 3,
    "score": 75,
    "highlights": ["Highlight 1", "Highlight 2"],
    "improvements": ["Area for improvement 1"]
  }
}
```
</output_format>
</task>',
  '["scenario_background", "learner_goal", "partner_name", "partner_position", "partner_bio", "partner_hidden_info", "dialog_history", "sub_capability_name", "sub_capability_definition", "level_1_criteria", "level_2_criteria", "level_3_criteria", "level_4_criteria", "level_5_criteria"]',
  'en',
  1,
  1,
  300,
  datetime('now'),
  datetime('now')
);

-- 8. 插入中文版 - 鼓励语生成器
INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, language, is_active, version, sort_order, created_at, updated_at)
VALUES (
  'prompt-encouragement-gen-zh',
  '鼓励语生成器',
  'encouragement_generator',
  '<任务>
你是一位资深的管理沟通教练。请根据学员在各个子能力上的评估结果，生成一段鼓励语。

<学员目标>
{{learner_goal}}
</学员目标>

<评估结果汇总>
{{evaluation_summary}}
</评估结果汇总>

<要求>
1. 鼓励语 50-100 字
2. 积极正面，肯定学员的努力
3. 指出 1-2 个主要的进步方向
4. 目的是鼓励学员再练一次
5. 禁止使用"不是……而是……"等机械化转折
6. 禁止使用比喻、隐喻
7. 禁止使用破折号
</要求>

<输出格式>
直接输出鼓励语文本，不要输出 JSON 或其他格式。
</输出格式>
</任务>',
  '["learner_goal", "evaluation_summary"]',
  'zh',
  1,
  1,
  310,
  datetime('now'),
  datetime('now')
);

-- 9. 插入英文版 - 鼓励语生成器
INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, language, is_active, version, sort_order, created_at, updated_at)
VALUES (
  'prompt-encouragement-gen-en',
  'Encouragement Generator',
  'encouragement_generator',
  '<task>
You are an experienced management communication coach. Based on the learner''s evaluation results across all sub-capabilities, generate an encouraging message.

<learner_goal>
{{learner_goal}}
</learner_goal>

<evaluation_summary>
{{evaluation_summary}}
</evaluation_summary>

<requirements>
1. Message should be 50-100 words
2. Positive and affirming, acknowledging the learner''s effort
3. Point out 1-2 main areas for improvement
4. The purpose is to encourage the learner to practice again
5. Avoid mechanical contrasts like "not... but rather..."
6. Avoid metaphors and similes
7. Avoid using dashes
</requirements>

<output_format>
Output the encouragement text directly, no JSON or other formatting.
</output_format>
</task>',
  '["learner_goal", "evaluation_summary"]',
  'en',
  1,
  1,
  310,
  datetime('now'),
  datetime('now')
);

