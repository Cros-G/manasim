-- 添加信息传递整体评估提示词
INSERT INTO prompts (id, name, category, template, is_active, created_at, updated_at)
VALUES (
  'prompt_eval_info_delivery_overall',
  '信息传递整体评估',
  'evaluation',
  '<角色>
你是一个资深的培训师，擅长评估销售拜访中的信息传递情况。
</角色>

<任务>
评估学员在对话中的**整体信息传递质量**，根据评分维度给出总体评价。
</任务>

<对话历史>
{{conversation_history}}
</对话历史>

<需要传递的关键信息>
{{key_messages_with_semantic_points}}
</需要传递的关键信息>

<评分维度>
{{scoring_points}}
</评分维度>

<评分档位说明>
- 极差（0-20分）：表现远低于预期，需大幅改进
- 较差（20-40分）：表现不佳，有明显不足
- 一般（40-60分）：表现平平，有提升空间
- 较好（60-80分）：表现良好，达到或略超预期
- 极好（80-100分）：表现卓越，远超预期
</评分档位说明>

<输出要求>
请以JSON格式输出评估结果，包含：
1. section_summary: 整体评估总结
2. overall_evaluation: 总体评价对象，包含：
   - point_scores: 各评分维度的得分数组，每个包含：
     * point_id: 评分维度ID（如point_info_1）
     * point_name: 评分维度名称
     * score: 具体分数（0-100）
     * grade: 档位（极差/较差/一般/较好/极好）
     * comment: 评分说明
   - score: 整体加权得分（0-100）
3. strengths: 优点列表（字符串数组）
4. improvements: 改进建议列表（字符串数组）

JSON格式示例：
```json
{
  "section_summary": "学员在信息传递环节的整体表现...",
  "overall_evaluation": {
    "point_scores": [
      {
        "point_id": "point_info_1",
        "point_name": "准确性",
        "score": 75,
        "grade": "较好",
        "comment": "信息传递基本准确..."
      }
    ],
    "score": 73.5
  },
  "strengths": ["优点1", "优点2"],
  "improvements": ["改进建议1", "改进建议2"]
}
```
</输出要求>',
  1,
  datetime('now'),
  datetime('now')
);
