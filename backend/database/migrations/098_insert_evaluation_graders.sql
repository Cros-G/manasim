-- ============================================================================
-- 插入评估级 Grader
-- 
-- 这两个 Grader 用于评估 ManaSim 的评估环节输出质量
-- grader_type = 'evaluation'
-- ============================================================================

-- 1. 能力分析评估 Grader
INSERT OR REPLACE INTO manasim_eval_graders (
    id, name, description, prompt_template, is_preset, is_active, 
    grader_type, applicable_node_types, created_at, updated_at
) VALUES (
    'grader-eval-analysis', 
    '能力分析质量评估', 
    '评估「评估-能力分析」的输出质量：分数是否合理、总结是否具体、是否避免套话',
    '你是一位评估质量审核专家。请评估以下「能力分析」输出的质量。

## 背景信息

### 对话历史
{{dialog_history}}

### 子能力评估维度
{{sub_capabilities_with_criteria}}

### 学员的对话目标
{{learner_goal}}

## 能力分析输出（待评估）
{{evaluation_analysis_output}}

## 评估标准

请从以下维度评估能力分析输出的质量：

1. **分数合理性**（权重30%）
   - 分数是否与对话中的实际表现相符
   - 是否存在"打高分却有很多待提升点"或"打低分却找不出问题"的矛盾

2. **亮点具体性**（权重25%）
   - 亮点是否引用了对话中的具体时刻或话语
   - 是否避免了泛泛的赞美（如"表现出色"、"处理得当"）

3. **待提升点可操作性**（权重25%）
   - 待提升点是否指出了具体的改进时机
   - 是否给出了可替代的说法示例
   - 是否避免了套话（如"可以更早地..."、"可以进一步追问..."）

4. **整体一致性**（权重20%）
   - 各子能力的评分与总结是否自洽
   - 鼓励语是否与评估结果一致

## 输出格式

请以 JSON 格式输出评估结果：
```json
{
  "score": 1-5的整数,
  "reason": "详细的评估理由，指出具体的问题或优点"
}
```

评分标准：
- 5分：能力分析输出质量极高，分数合理、总结具体、可操作性强
- 4分：能力分析输出质量良好，有小瑕疵但不影响整体
- 3分：能力分析输出质量一般，存在明显的套话或不具体的问题
- 2分：能力分析输出质量较差，分数与总结矛盾或过于空泛
- 1分：能力分析输出质量极差，完全不可用

只输出 JSON，不要输出其他内容。',
    1, 1, 'evaluation', NULL, datetime('now'), datetime('now')
);

-- 2. 可能结果评估 Grader
INSERT OR REPLACE INTO manasim_eval_graders (
    id, name, description, prompt_template, is_preset, is_active, 
    grader_type, applicable_node_types, created_at, updated_at
) VALUES (
    'grader-eval-outcome', 
    '可能结果质量评估', 
    '评估「评估-可能结果」的输出质量：预测是否合理、是否紧扣评价、是否客观具体',
    '你是一位评估质量审核专家。请评估以下「可能结果」输出的质量。

## 背景信息

### 对话历史
{{dialog_history}}

### 学员的对话目标
{{learner_goal}}

### 下属信息
- 姓名：{{partner_name}}
- 角色说明：{{partner_bio}}
- 隐藏信息：{{hidden_info}}

### 能力分析结果（作为可能结果的依据）
{{evaluation_analysis_output}}

## 可能结果输出（待评估）
{{evaluation_outcome_output}}

## 评估标准

请从以下维度评估可能结果输出的质量：

1. **预测合理性**（权重35%）
   - 业务结果预测是否基于对话中的实际表现
   - 是否考虑了下属的性格特点和隐藏信息
   - 预测是否具有因果逻辑链

2. **与能力分析一致性**（权重30%）
   - 可能结果是否紧扣能力分析中的评价展开
   - 低分子能力是否有对应的负面业务影响
   - 高分子能力是否有对应的正面业务影响

3. **具体客观性**（权重20%）
   - 是否聚焦于业务结果而非重复评价学员表现
   - 是否具体描述了下属可能的行动、交付、能力发展
   - 是否避免了空泛的描述

4. **格式规范性**（权重15%）
   - 是否控制在150字左右
   - 是否使用"你"称呼学员、用下属名字称呼下属
   - 是否直接输出结果而无前缀语

## 输出格式

请以 JSON 格式输出评估结果：
```json
{
  "score": 1-5的整数,
  "reason": "详细的评估理由，指出具体的问题或优点"
}
```

评分标准：
- 5分：可能结果输出质量极高，预测合理、逻辑清晰、具体客观
- 4分：可能结果输出质量良好，有小瑕疵但预测基本合理
- 3分：可能结果输出质量一般，预测与评价关联不紧密或过于笼统
- 2分：可能结果输出质量较差，预测缺乏依据或与能力分析矛盾
- 1分：可能结果输出质量极差，完全偏离或不可用

只输出 JSON，不要输出其他内容。',
    1, 1, 'evaluation', NULL, datetime('now'), datetime('now')
);

-- 验证
SELECT '098: Evaluation graders inserted' AS status;
SELECT id, name, grader_type FROM manasim_eval_graders WHERE grader_type = 'evaluation';


