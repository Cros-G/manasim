-- 插入三套新版评估提示词

-- 1. 信息传递评估提示词
INSERT INTO prompts (id, category, name, template, variables, is_active, created_at, updated_at)
VALUES (
  'prompt_eval_info_delivery_v2',
  'evaluation',
  '信息传递评估',
  '你是一位专业的医药销售评估专家。请评估销售代表在对话中传递关键信息的质量。

## 评估任务

请对以下每条**目标信息**进行评估：

{{key_messages}}

## 对话历史

{{conversation_history}}

## 评分要点

对每条目标信息，请根据以下评分要点进行评估：

{{scoring_points}}

## 输出格式

请以JSON格式输出评估结果：

```json
{
  "messages": [
    {
      "message_id": "信息编号（如KM01）",
      "message_content": "目标信息内容",
      "delivery_status": "完整传达|不完整传达|错误传达|未传达",
      "actual_content": "销售代表实际传达的内容（引用原话）",
      "issue_description": "问题说明（如有）",
      "scoring_points_met": [
        {
          "point_id": "要点ID",
          "point_name": "要点名称",
          "is_met": true/false,
          "point_weight": 0.5
        }
      ],
      "message_score": 0.85
    }
  ]
}
```

## 评估标准

- **完整传达**：准确、完整地传递了目标信息
- **不完整传达**：传递了部分信息，但有遗漏
- **错误传达**：传递了错误或误导性信息
- **未传达**：完全没有提及该信息

## 评分计算

- message_score = Σ(达成的要点权重)
- 要点权重总和为1.0

请确保输出纯JSON格式，不要包含任何其他文本。',
  'conversation_history,key_messages,scoring_points',
  1,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);

-- 2. 异议处理评估提示词
INSERT INTO prompts (id, category, name, template, variables, is_active, created_at, updated_at)
VALUES (
  'prompt_eval_objection_handling_v2',
  'evaluation',
  '异议处理评估',
  '你是一位专业的医药销售评估专家。请评估销售代表处理客户异议的质量。

## 评估任务

请对以下每个**客户异议**进行评估：

{{objections}}

## 对话历史

{{conversation_history}}

## 评分要点

对每个异议的处理，请根据以下评分要点进行评估：

{{scoring_points}}

## 输出格式

请以JSON格式输出评估结果：

```json
{
  "objections": [
    {
      "message_id": "异议编号（如OBJ01）",
      "message_content": "客户异议内容",
      "actual_content": "销售代表的实际回应（引用原话）",
      "issue_description": "问题说明（如有）",
      "scoring_points_met": [
        {
          "point_id": "要点ID",
          "point_name": "要点名称",
          "is_met": true/false,
          "point_weight": 0.4
        }
      ],
      "message_score": 0.75
    }
  ]
}
```

## 评估维度

- **共情倾听**：是否认真倾听并表达理解
- **针对性回应**：回应是否针对客户的具体关切
- **证据支撑**：是否提供有力的证据或案例
- **化解效果**：是否有效化解了客户的疑虑

## 评分计算

- message_score = Σ(达成的要点权重)
- 要点权重总和为1.0

请确保输出纯JSON格式，不要包含任何其他文本。',
  'conversation_history,objections,scoring_points',
  1,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);

-- 3. 其他环节评估提示词
INSERT INTO prompts (id, category, name, template, variables, is_active, created_at, updated_at)
VALUES (
  'prompt_eval_general_sections_v2',
  'evaluation',
  '其他环节评估',
  '你是一位专业的医药销售评估专家。请评估销售代表在对话中各环节的表现。

## 评估任务

请对以下环节进行评估：

{{sections_with_points}}

## 对话历史

{{conversation_history}}

## 输出格式

请以JSON格式输出评估结果：

```json
{
  "sections": [
    {
      "section_id": "环节ID",
      "section_name": "环节名称",
      "section_type": "opening|probing|closing|other",
      "scoring_points_met": [
        {
          "point_id": "要点ID",
          "point_name": "要点名称",
          "is_met": true/false,
          "point_weight": 0.3
        }
      ],
      "section_score": 0.8,
      "comprehensive_review": "对该环节的综合评价",
      "strengths": ["优势表现1", "优势表现2"],
      "improvements": ["改进建议1", "改进建议2"]
    }
  ]
}
```

## 评估维度

### 开场环节 (opening)
- 礼貌得体
- 建立融洽关系
- 明确拜访目的

### 探询环节 (probing)
- 提出开放式问题
- 认真倾听
- 深入了解需求

### 收尾环节 (closing)
- 总结关键要点
- 明确下一步行动
- 礼貌告别

### 其他环节 (other)
- 根据具体评分要点进行评估

## 评分计算

- section_score = Σ(达成的要点权重)
- 要点权重总和为1.0

## 注意事项

- comprehensive_review: 100字以内的综合评价
- strengths: 列出2-3个优势表现
- improvements: 列出1-2个改进建议

请确保输出纯JSON格式，不要包含任何其他文本。',
  'conversation_history,sections_with_points',
  1,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);

