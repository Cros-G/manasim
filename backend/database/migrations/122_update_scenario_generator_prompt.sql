-- ============================================================================
-- 迁移 122: 更新场景生成器提示词（支持 TMI 数值式 + 子能力关联）
--
-- 目的：让智能创建同时生成 TMI 数值式定义和关联子能力
-- 注意：使用 INSERT OR REPLACE，不影响其他数据
-- ============================================================================

-- 更新中文版场景生成器提示词
INSERT OR REPLACE INTO manasim_prompts (id, name, prompt_type, template, variables, language, is_active, version, sort_order)
VALUES (
  'manasim-prompt-scenario-generator',
  '智能场景生成器',
  'scenario_generator',
  '你是一个 ManaSim 场景设计专家。根据用户提供的场景描述文本，生成结构化的场景配置。

## 用户输入的场景描述
{{user_input}}

## 可选的子能力列表（必须从中选择 5 个）
{{sub_capabilities_list}}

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
  },
  "numeric_tmi_definition": {
    "trust": {
      "definition": "该场景下''信任''的具体含义（一句话）",
      "initial_score": 1到5的数字（通常2-3，低信任更有挑战）,
      "increase_direction": "什么行为会增加信任（一句话）",
      "decrease_direction": "什么行为会降低信任（一句话）",
      "score_5_criteria": "达到5分（完全信任）的标准",
      "score_1_criteria": "1分（完全不信任）的表现"
    },
    "mindset": {
      "definition": "该场景下''心态''的具体含义（对任务/变化的接受程度）",
      "initial_score": 1到5的数字,
      "increase_direction": "什么行为会改善心态",
      "decrease_direction": "什么行为会恶化心态",
      "score_5_criteria": "达到5分（完全积极）的标准",
      "score_1_criteria": "1分（完全消极）的表现"
    },
    "interest": {
      "definition": "该场景下''参与度''的具体含义（对话的投入程度）",
      "initial_score": 1到5的数字,
      "increase_direction": "什么行为会提高参与度",
      "decrease_direction": "什么行为会降低参与度",
      "score_5_criteria": "达到5分（完全投入）的标准",
      "score_1_criteria": "1分（完全不投入）的表现"
    }
  },
  "sub_capabilities": [
    { "id": "从上方列表中选择的子能力ID", "name": "子能力名称", "weight": 权重百分比 },
    { "id": "...", "name": "...", "weight": ... },
    { "id": "...", "name": "...", "weight": ... },
    { "id": "...", "name": "...", "weight": ... },
    { "id": "...", "name": "...", "weight": ... }
  ]
}
```

## 注意事项
1. 如果用户输入信息不足，请合理推测补充
2. 角色性格要鲜明，有挑战性但不极端
3. 初始 trust_level 一般设为 1-3（低信任更有挑战）
4. first_line 要符合角色性格和当前状态
5. TMI 数值式的 initial_score 通常设为 2-3，表示有挑战但可改善
6. **子能力必须从提供的列表中选择，必须恰好 5 个**
7. **子能力权重必须为整数百分比，5 个权重加起来必须等于 100**
8. 选择与场景最相关的 5 个子能力，权重按重要性分配
9. 只输出 JSON，不要有其他解释文字',
  '["user_input", "sub_capabilities_list"]',
  'zh',
  1,
  1,
  0
);

