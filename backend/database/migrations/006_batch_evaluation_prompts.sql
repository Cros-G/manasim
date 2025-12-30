-- 批量评估提示词
-- 版本：006
-- 日期：2025-11-02
-- 目的：添加批量信息传递和批量异议处理的评估提示词

-- 1. 批量信息传递评估提示词
INSERT INTO prompts (id, name, category, template, is_active, created_at, updated_at)
VALUES (
  'prompt_eval_info_delivery_batch',
  '批量信息传递评估',
  'evaluation',
  '你是一个资深的培训师，擅长评估销售拜访中的信息传递情况。

<任务>
评估学员在对话中对以下所有关键信息的传递情况。请对每条信息进行独立评估。
</任务>

<关键信息列表>
{{key_messages_with_semantic_points}}
</关键信息列表>

<对话历史>
{{conversation_history}}
</对话历史>

<评分要点>
{{scoring_points}}
</评分要点>

<输出格式>
请以JSON格式输出评估结果，返回一个数组，每个元素对应一条关键信息的评估：
```json
{
  "evaluations": [
    {
      "message_id": "信息ID",
      "delivery_status": "完全传递 | 部分传递 | 未传递",
      "actual_content": "学员的实际表述内容（如果有）",
      "issue_description": "问题说明（仅当非完全传递时填写）",
      "message_score": 0.0到1.0之间的分数,
      "point_scores": [
        {
          "point_id": "评分点ID",
          "point_name": "评分点名称",
          "score": 0.0到1.0之间的分数,
          "comment": "评分说明"
        }
      ]
    }
  ]
}
```

请确保：
1. 对每条关键信息都进行评估
2. 评估时参考语义点，确认学员是否传递了核心要点
3. 如果学员完全传递了信息，delivery_status为"完全传递"
4. 如果学员部分传递或表述不准确，delivery_status为"部分传递"
5. 如果学员完全没有提及该信息，delivery_status为"未传递"
</输出格式>',
  1,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);

-- 2. 批量异议处理评估提示词
INSERT INTO prompts (id, name, category, template, is_active, created_at, updated_at)
VALUES (
  'prompt_eval_objection_handling_batch',
  '批量异议处理评估',
  'evaluation',
  '你是一个资深的培训师，擅长评估销售拜访中的异议处理情况。

<任务>
评估学员在对话中对以下所有客户异议的处理情况。请对每个异议进行独立评估。
</任务>

<异议处理列表>
{{objections_with_semantic_points}}
</异议处理列表>

<对话历史>
{{conversation_history}}
</对话历史>

<评分要点>
{{scoring_points}}
</评分要点>

<输出格式>
请以JSON格式输出评估结果，返回一个数组，每个元素对应一个异议的评估：
```json
{
  "evaluations": [
    {
      "message_id": "异议ID",
      "delivery_status": "完整处理 | 不完整处理 | 错误处理 | 未处理",
      "actual_content": "学员的实际回应内容（如果有）",
      "issue_description": "问题说明（仅当非完整处理时填写）",
      "message_score": 0.0到1.0之间的分数,
      "point_scores": [
        {
          "point_id": "评分点ID",
          "point_name": "评分点名称",
          "score": 0.0到1.0之间的分数,
          "comment": "评分说明"
        }
      ]
    }
  ]
}
```

请确保：
1. 对每个客户异议都进行评估
2. 评估时参考回应策略的语义点，确认学员是否正确处理了异议
3. 如果学员完整且正确地处理了异议，delivery_status为"完整处理"
4. 如果学员处理了但不完整或不准确，delivery_status为"不完整处理"
5. 如果学员的处理方式错误，delivery_status为"错误处理"
6. 如果学员完全没有处理该异议，delivery_status为"未处理"
</输出格式>',
  1,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);

