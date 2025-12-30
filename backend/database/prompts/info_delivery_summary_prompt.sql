-- 信息传递小节简报Prompt
INSERT INTO prompts (id, name, category, template, version, is_active, variables, created_at, updated_at)
VALUES (
  'prompt_info_delivery_summary',
  '信息传递小节简报',
  'evaluation',
  '你是一位专业的销售培训评估专家。请根据信息传递环节的详细评估结果，生成一份简洁的小节简报。

## 评估详情
{{delivery_details}}

## 任务要求
1. 统计信息传递情况（如：X个信息中Y个完整传递，Z个部分传递）
2. 用1-2句话总结整体表现
3. 语言简洁专业，突出关键数据

## 输出格式
请严格按照以下JSON格式输出（不要包含任何其他文字）：
```json
{
  "section_summary": "信息传递整体表现良好。共X个关键信息，Y个完整传递（占比Z%），A个部分传递。整体传递质量较高，但仍需注意B信息的准确性。"
}
```

## 注意事项
- 必须包含具体数据（数量、占比）
- 总结不超过2句话
- 突出关键问题（如果有）
- 输出必须是有效的JSON格式',
  1,
  1,
  '["delivery_details"]',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);







