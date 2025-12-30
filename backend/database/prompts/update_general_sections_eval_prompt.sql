-- 更新其他环节评估prompt
-- 从硬编码迁移到数据库

UPDATE prompts 
SET 
  template = '你是一个资深的培训师，擅长评估销售拜访的各个环节。

<任务>
评估学员在「{{section_name}}」环节的表现。
</任务>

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
  "scoring_points_met": [
    {
      "point_name": "要点名称",
      "is_met": true/false,
      "reason": "简要说明"
    }
  ],
  "comprehensive_review": "对该环节的整体评价（2-3句话）",
  "strengths": ["优势1", "优势2"],
  "improvements": ["改进建议1", "改进建议2"]
}
```
</输出格式>

<注意事项>
1. 严格根据对话历史判断，不要臆测
2. 每个评分要点都要明确判断是否符合
3. 综合评价要简洁有力，优势和改进建议要具体可行
</注意事项>',
  variables = '["conversation_history", "section_name", "scoring_points"]',
  updated_at = CURRENT_TIMESTAMP
WHERE id = 'prompt_eval_general_sections_v2';

-- 验证更新
SELECT id, name, length(template) as template_length, variables 
FROM prompts 
WHERE id = 'prompt_eval_general_sections_v2';



