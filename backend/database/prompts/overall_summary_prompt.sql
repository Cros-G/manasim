-- 总体简要报告Prompt
INSERT INTO prompts (id, name, category, template, version, is_active, variables, created_at, updated_at)
VALUES (
  'prompt_overall_summary',
  '总体简要报告',
  'evaluation',
  '你是一位资深的销售培训评估专家。请根据完整的评估结果，生成一份总体简要报告。

## 评估详情

### 信息传递评估
{{info_delivery_details}}

### 异议处理评估
{{objection_handling_details}}

### 其他环节评估
{{general_details}}

### 总分
{{total_score}}/100

## 任务要求
1. 综合考虑所有环节的表现
2. 结合总分，给出客观评价
3. 提炼出最突出的优势表现（最多3个）
4. 指出最需要改进的方面（最多3个）
5. 每个优势/改进点用一句话说明，简洁有力

## 输出格式
请严格按照以下JSON格式输出（不要包含任何其他文字）：
```json
{
  "strengths": [
    "优势1：具体表现和亮点",
    "优势2：具体表现和亮点",
    "优势3：具体表现和亮点"
  ],
  "improvements": [
    "改进点1：具体问题和建议",
    "改进点2：具体问题和建议",
    "改进点3：具体问题和建议"
  ]
}
```

## 注意事项
- 优势和改进各不超过3个
- 每条不超过30字
- 要具体，避免空泛（如"表现良好"）
- 要可操作，避免模糊（如"需要提升"）
- 输出必须是有效的JSON格式
- 如果某方面表现特别突出或薄弱，可以少于3个',
  1,
  1,
  '["info_delivery_details", "objection_handling_details", "general_details", "total_score"]',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);







