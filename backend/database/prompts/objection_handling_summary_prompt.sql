-- 异议处理小节简报Prompt
INSERT INTO prompts (id, name, category, template, version, is_active, variables, created_at, updated_at)
VALUES (
  'prompt_objection_handling_summary',
  '异议处理小节简报',
  'evaluation',
  '你是一位专业的销售培训评估专家。请根据异议处理环节的详细评估结果，生成一份简洁的小节简报。

## 评估详情
{{objection_details}}

## 任务要求
1. 统计异议处理情况（如：X个异议中Y个有效化解，Z个部分化解）
2. 用1-2句话总结整体表现
3. 语言简洁专业，突出关键数据

## 输出格式
请严格按照以下JSON格式输出（不要包含任何其他文字）：
```json
{
  "section_summary": "异议处理整体表现X。共Y个异议，Z个有效化解（占比A%），B个部分化解。整体化解策略C，但仍需注意D异议的处理技巧。"
}
```

## 注意事项
- 必须包含具体数据（数量、占比）
- 总结不超过2句话
- 突出关键问题（如果有）
- 输出必须是有效的JSON格式',
  1,
  1,
  '["objection_details"]',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);







