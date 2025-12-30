-- 更新异议处理评估prompt
-- 从硬编码迁移到数据库

UPDATE prompts 
SET 
  template = '你是一个资深的培训师，擅长评估销售拜访中的异议处理情况。

<任务>
评估学员在对话中对以下异议的处理情况。
</任务>

<异议信息>
ID: {{message_id}}
客户异议: {{objection_question}}
建议回应: {{objection_answer}}
</异议信息>

<对话历史>
{{conversation_history}}
</对话历史>

<评分要点>
{{scoring_points}}
</评分要点>

<输出格式>
请以JSON格式输出评估结果：
```json
{
  "delivery_status": "完整处理 | 不完整处理 | 错误处理 | 未处理",
  "actual_content": "学员的实际回应内容（如果有）",
  "issue_description": "问题说明（仅当非完整处理时填写）",
  "scoring_points_met": [
    {
      "point_name": "要点名称",
      "is_met": true/false,
      "reason": "简要说明"
    }
  ]
}
```
</输出格式>

<注意事项>
1. 严格根据对话历史判断，不要臆测
2. 每个评分要点都要明确判断是否符合
3. 如果异议未处理或处理不当，要说明具体问题
</注意事项>',
  variables = '["conversation_history", "message_id", "objection_question", "objection_answer", "scoring_points"]',
  updated_at = CURRENT_TIMESTAMP
WHERE id = 'prompt_eval_objection_handling_v2';

-- 验证更新
SELECT id, name, length(template) as template_length, variables 
FROM prompts 
WHERE id = 'prompt_eval_objection_handling_v2';



