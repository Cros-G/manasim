-- 更新场景生成器提示词：
-- 1. 添加 hidden_info 字段（替换 leader_role）
-- 2. 强调：用户说清楚的原封不动对应，没说的就空值

UPDATE manasim_prompts
SET template = 'You are a ManaSim scenario design expert. Based on the scenario description provided by the user, generate a structured scenario configuration.

## User''s Scenario Description
{{user_input}}

## Optional Sub-capabilities List (must select 5 from these)
{{sub_capabilities_list}}

## Output Requirements
Please strictly follow the JSON format below, do not add any other content:

```json
{
  "scenario": {
    "task_title": "Scenario title (short and impactful)",
    "background": "Scenario background description (second person)",
    "background_thirdperson": "Third-person background description",
    "learner_goal": "The learner''s practice objective",
    "key_strategies": "Key strategy tips",
    "ai_partner_intro": "AI roleplay partner introduction (one sentence)"
  },
  "partner": {
    "name": "Character name",
    "age": null,
    "position": "Position title",
    "career_length": "Years of work experience",
    "tenure": "Time at this company/department",
    "bio": "Detailed character description",
    "hidden_info": "Hidden information/attitude that the learner does not know initially",
    "verbal_language_styles": "Speaking style description",
    "non_verbal_language_styles": "Non-verbal expression description",
    "initial_status": {
      "trust_level": null,
      "emotional_state": "Initial emotional state",
      "concerns": []
    },
    "first_line": "The roleplay partner''s opening line"
  },
  "numeric_tmi_definition": {
    "trust": {
      "definition": "",
      "initial_score": null,
      "increase_direction": "",
      "decrease_direction": "",
      "score_5_criteria": "",
      "score_1_criteria": ""
    },
    "mindset": {
      "definition": "",
      "initial_score": null,
      "increase_direction": "",
      "decrease_direction": "",
      "score_5_criteria": "",
      "score_1_criteria": ""
    },
    "interest": {
      "definition": "",
      "initial_score": null,
      "increase_direction": "",
      "decrease_direction": "",
      "score_5_criteria": "",
      "score_1_criteria": ""
    }
  },
  "sub_capabilities": []
}
```

## Critical Rules
1. **For fields that the user clearly described**: Copy the content EXACTLY as-is to the corresponding field. Do NOT paraphrase or modify.
2. **For fields that the user did NOT mention**: Leave them as empty string "", null, or empty array []. Do NOT invent or guess content.
3. If sub_capabilities_list is provided and user wants capability evaluation, select 5 from the list with weights totaling 100.
4. Output only JSON, no other explanatory text.
5. **Language consistency**: All text content must match the language of user''s input.

---

你是一个 ManaSim 场景设计专家。根据用户提供的场景描述文本，生成结构化的场景配置。

## 用户输入的场景描述
{{user_input}}

## 可选的子能力列表（如需评估，必须从中选择 5 个）
{{sub_capabilities_list}}

## 输出要求
请严格按照以下 JSON 格式输出，不要添加任何其他内容：

```json
{
  "scenario": {
    "task_title": "场景标题（简短有力）",
    "background": "场景背景描述（第二人称）",
    "background_thirdperson": "第三人称背景描述",
    "learner_goal": "学员的练习目标",
    "key_strategies": "关键策略提示",
    "ai_partner_intro": "AI陪练角色简介（一句话）"
  },
  "partner": {
    "name": "角色姓名",
    "age": null,
    "position": "职位",
    "career_length": "工作年限",
    "tenure": "在本公司/部门的时间",
    "bio": "角色详细说明",
    "hidden_info": "学员初始不知道的隐藏信息/态度",
    "verbal_language_styles": "语言风格描述",
    "non_verbal_language_styles": "非语言表达描述",
    "initial_status": {
      "trust_level": null,
      "emotional_state": "初始情绪状态",
      "concerns": []
    },
    "first_line": "陪练角色的开场白"
  },
  "numeric_tmi_definition": {
    "trust": {
      "definition": "",
      "initial_score": null,
      "increase_direction": "",
      "decrease_direction": "",
      "score_5_criteria": "",
      "score_1_criteria": ""
    },
    "mindset": {
      "definition": "",
      "initial_score": null,
      "increase_direction": "",
      "decrease_direction": "",
      "score_5_criteria": "",
      "score_1_criteria": ""
    },
    "interest": {
      "definition": "",
      "initial_score": null,
      "increase_direction": "",
      "decrease_direction": "",
      "score_5_criteria": "",
      "score_1_criteria": ""
    }
  },
  "sub_capabilities": []
}
```

## 关键规则
1. **用户明确描述的字段**：原封不动复制到对应字段，不要改写或修饰。
2. **用户没有提及的字段**：留空（空字符串""、null、或空数组[]），绝对不要自行推测或补充内容。
3. 如果提供了子能力列表且用户需要能力评估，从列表中选择 5 个，权重总和必须为 100。
4. 只输出 JSON，不要有其他解释文字。
5. **语言一致性**：输出内容的语言必须与用户输入的语言一致。',
    updated_at = datetime('now')
WHERE prompt_type = 'scenario_generator';

