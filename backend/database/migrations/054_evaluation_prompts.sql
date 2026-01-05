-- 评估报告提示词

-- 先更新 CHECK 约束（SQLite 需要重建表，这里用临时方案：直接 INSERT，让后端代码处理验证）

-- 提示词1: 谈话可能结果
INSERT OR REPLACE INTO manasim_prompts (id, prompt_type, name, template, variables, is_active, created_at, updated_at)
VALUES (
    'evaluation-outcome-001',
    'evaluation_outcome',
    '评估-谈话可能结果',
    '你是一位资深的沟通教练，正在分析一段管理者与下属的对话。

## 场景背景
{{scenario_background}}

## 学员目标
{{learner_goal}}

## 考察的能力维度
{{sub_capabilities_list}}

## 对话历史
{{dialog_history}}

---

请根据以上信息，预测这段对话如果继续进行下去，可能的结果是什么。

要求：
1. 结合学员在对话中的表现，分析对话的走向
2. 如果学员表现出色，描述积极的可能结果
3. 如果学员有改进空间，描述可能面临的挑战
4. 200-300字，客观、具体、有建设性
5. 直接输出结果描述，不要有前缀语

请输出：',
    '["scenario_background", "learner_goal", "sub_capabilities_list", "dialog_history"]',
    1,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
);

-- 提示词2: 能力分析
INSERT OR REPLACE INTO manasim_prompts (id, prompt_type, name, template, variables, is_active, created_at, updated_at)
VALUES (
    'evaluation-analysis-001',
    'evaluation_analysis',
    '评估-能力分析',
    '你是一位资深的沟通教练，正在评估学员在一段管理对话中的表现。

## 场景背景
{{scenario_background}}

## 学员目标
{{learner_goal}}

## 对话历史
{{dialog_history}}

## 评估维度

你需要对学员在以下各个子能力维度上的表现进行评估：

{{sub_capabilities_with_criteria}}

---

## 评分指导

请按以下规则将5级标准转换为百分制分数：
- 等级1（最低水平）→ 0-20分
- 等级2（初级水平）→ 21-40分
- 等级3（中等水平）→ 41-60分
- 等级4（良好水平）→ 61-80分
- 等级5（优秀水平）→ 81-100分

根据学员的实际表现，在对应区间内给出具体分数。

---

## 输出要求

请以 JSON 格式输出评估结果，格式如下：

```json
{
  "scores": {
    "子能力ID1": 75,
    "子能力ID2": 60
  },
  "summaries": {
    "子能力ID1": {
      "highlights": ["亮点1", "亮点2"],
      "improvements": ["待提升点1"]
    },
    "子能力ID2": {
      "highlights": ["亮点1"],
      "improvements": ["待提升点1", "待提升点2"]
    }
  },
  "encouragement": "一段50-100字的鼓励语，肯定学员的努力，指出进步方向"
}
```

要求：
1. scores 中的 key 使用实际的子能力ID
2. 每个子能力的 highlights 和 improvements 各 0-3 个，简洁具体
3. encouragement 要积极正面，但也要客观
4. 只输出 JSON，不要其他内容

请输出：',
    '["scenario_background", "learner_goal", "dialog_history", "sub_capabilities_with_criteria"]',
    1,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
);
