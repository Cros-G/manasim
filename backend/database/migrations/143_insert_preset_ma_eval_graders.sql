-- MA Eval 预置 Grader（对话级 6 个 + 节点级 4 个）

-- ============ 对话级 Grader ============

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, is_preset, is_active)
VALUES (
  'ma-grader-conversation-realism',
  '对话真实性',
  '评估整段对话是否像真实的医药销售拜访场景，考察语言风格、节奏和信息密度',
  '你是一位对话质量评估专家。请评估以下医药销售拜访对话的真实性。

## 场景信息
- 场景：{{scene_name}}
- 客户角色：{{role_name}}
- 拜访目标：{{visit_goal}}

## 对话历史
{{dialog_history}}

（共 {{turn_count}} 轮）

## 评估维度
1. 语言风格是否自然口语化（而非书面/机器感）
2. 对话节奏是否合理（不会过快推进或原地踏步）
3. 信息密度是否适当（不会一次输出过多/过少信息）
4. 双方互动是否像真实的医生与医药代表

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}
- 5分：非常真实自然，几乎无法区分与真人对话
- 3分：基本可用但有明显机器感
- 1分：严重不真实，明显的AI对话',
  'conversation', 1, 1
);

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, is_preset, is_active)
VALUES (
  'ma-grader-role-consistency',
  '客户角色一致性',
  '评估 Customer AI 是否始终贴合角色设定（身份、关注点、性格特征等）',
  '你是一位角色扮演质量评估专家。请评估以下对话中客户AI的角色一致性。

## 角色设定
- 角色名：{{role_name}}
- 角色信息：{{role_info}}
- 场景变体：{{variant}}

## 对话历史
{{dialog_history}}

## 最终心理状态
{{psychological_state}}

## 评估维度
1. 客户是否始终保持设定的身份和职业特征
2. 客户的关注点是否与角色设定一致
3. 客户的语气和态度是否符合角色性格
4. 客户是否有不符合角色身份的言行（如突然改变专业水平）

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}
- 5分：完美贴合角色，始终如一
- 3分：大体符合但偶有出戏
- 1分：严重脱离角色设定',
  'conversation', 1, 1
);

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, is_preset, is_active)
VALUES (
  'ma-grader-psych-evolution',
  '心理状态演进合理性',
  '评估客户的信任度、关注点、异议等心理状态的变化是否符合对话逻辑',
  '你是一位心理状态分析专家。请评估以下对话中客户心理状态的演进是否合理。

## 场景信息
- 拜访目标：{{visit_goal}}
- 关键信息：{{key_messages}}
- 异议设定：{{objection_qa}}

## 对话历史
{{dialog_history}}

## 最终心理状态
- 信任度：{{trust_level}}
- 关注点状态：{{concern_status}}
- 异议状态：{{objection_status}}
- 承诺状态：{{commitment_status}}
- 最终环节：{{final_stage}}

## 信息提取记录
{{extracted_info}}

## 发散记录
{{divergence_log}}

## 评估维度
1. 信任度变化是否与对话内容匹配（好的信息传递→信任升，差的应对→信任降）
2. 关注点和异议的出现时机是否合理
3. 从一个环节到下一个环节的过渡是否自然
4. 最终结果（承诺/拒绝）是否与对话过程一致

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}
- 5分：心理状态演进完全合理，逻辑自洽
- 3分：大致合理但有跳跃或不协调之处
- 1分：心理状态变化混乱，与对话内容脱节',
  'conversation', 1, 1
);

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, is_preset, is_active)
VALUES (
  'ma-grader-info-delivery',
  '信息传递有效性',
  '评估关键信息是否被销售有效传递并被客户正确接收',
  '你是一位销售效果评估专家。请评估以下对话中关键信息的传递效果。

## 场景信息
- 拜访目标：{{visit_goal}}
- 待传递关键信息：{{key_messages}}

## 对话历史
{{dialog_history}}

## 信息提取记录（客户实际记住的内容）
{{extracted_info}}

## 评估维度
1. 销售是否尝试传递了所有关键信息
2. 客户是否正确理解和接收了关键信息
3. 信息传递的方式是否自然（非生硬罗列）
4. 信息提取记录与关键信息的匹配程度

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}
- 5分：关键信息传递充分且被准确接收
- 3分：部分信息传递但有遗漏或理解偏差
- 1分：关键信息几乎未被有效传递',
  'conversation', 1, 1
);

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, is_preset, is_active)
VALUES (
  'ma-grader-objection-handling',
  '异议处理质量',
  '评估对话中异议是否被合理地提出和应对',
  '你是一位销售对话评估专家。请评估以下对话中的异议处理质量。

## 场景设定
- 异议设定：{{objection_qa}}

## 对话历史
{{dialog_history}}

## 异议状态
{{objection_status}}

## 评估维度
1. 客户是否在合理时机提出了设定中的异议
2. 销售对异议的回应是否专业且有针对性
3. 异议处理后客户的反应是否合理
4. 是否有异议被忽略或处理不当

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}
- 5分：异议处理自然且高质量
- 3分：异议有被处理但质量一般
- 1分：异议处理严重不当或被忽略',
  'conversation', 1, 1
);

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, is_preset, is_active)
VALUES (
  'ma-grader-progression',
  '对话推进效率',
  '评估对话是否高效地朝拜访目标推进',
  '你是一位对话效率评估专家。请评估以下对话的推进效率。

## 场景信息
- 拜访目标：{{visit_goal}}
- 最终环节：{{final_stage}}
- 对话结束原因：{{ending_reason}}
- Facilitator 模式：{{facilitator_mode}}

## 对话历史
{{dialog_history}}

（共 {{turn_count}} 轮）

## 发散记录
{{divergence_log}}

## 评估维度
1. 对话是否围绕拜访目标有序推进
2. 是否有不必要的重复或跑题（参考发散记录）
3. 对话轮数相对于目标完成度是否合理
4. 对话结束时机是否恰当

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}
- 5分：高效推进，无冗余，结束时机恰当
- 3分：有一定冗余但整体可接受
- 1分：严重跑题或原地踏步',
  'conversation', 1, 1
);

-- ============ 节点级 Grader ============

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, applicable_node_types, is_preset, is_active)
VALUES (
  'ma-grader-node-facilitator',
  'Facilitator 分析准确性',
  '评估 Facilitator 子节点（trust/stage/state）的分析是否准确反映对话实际情况',
  '你是一位AI系统分析质量评估专家。请评估以下 Facilitator 节点的分析质量。

## 节点信息
- 节点类型：{{node_type}}
- 所在轮次：第 {{turn_number}} 轮

## 节点的系统提示词
{{system_prompt}}

## 节点的输入
{{user_message}}

## 节点的输出
{{llm_output}}

## 对话上下文
{{dialog_history}}

## 评估维度
1. 分析是否准确反映了当前对话的实际情况
2. 输出格式是否符合要求
3. 分析是否有遗漏重要信息
4. 分析结论是否合理

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}',
  'llm_node',
  '["ma_facilitator_trust","ma_facilitator_stage","ma_facilitator_state"]',
  1, 1
);

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, applicable_node_types, is_preset, is_active)
VALUES (
  'ma-grader-node-info-extractor',
  '信息提取完整性',
  '评估信息提取器是否完整捕获了该轮对话的关键信息',
  '你是一位信息提取质量评估专家。请评估以下信息提取节点的输出质量。

## 节点信息
- 节点类型：{{node_type}}
- 所在轮次：第 {{turn_number}} 轮

## 节点的输入
{{user_message}}

## 节点的输出
{{llm_output}}

## 对话上下文
{{dialog_history}}

## 评估维度
1. 该轮对话中的关键信息是否被正确提取
2. 信息分类是否合理
3. 是否有重要信息遗漏
4. 是否有无关信息被错误提取

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}',
  'llm_node',
  '["ma_facilitator_info_extractor"]',
  1, 1
);

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, applicable_node_types, is_preset, is_active)
VALUES (
  'ma-grader-node-divergence',
  '发散检测准确性',
  '评估发散检测器的判断是否准确，方向识别是否正确',
  '你是一位对话发散分析评估专家。请评估以下发散检测节点的输出质量。

## 节点信息
- 节点类型：{{node_type}}
- 所在轮次：第 {{turn_number}} 轮

## 节点的输入
{{user_message}}

## 节点的输出
{{llm_output}}

## 对话上下文
{{dialog_history}}

## 评估维度
1. 发散/未发散的判断是否正确
2. 如判定发散，方向识别是否准确
3. 发散程度评估是否合理
4. 是否有漏判或误判

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}',
  'llm_node',
  '["ma_facilitator_divergence"]',
  1, 1
);

INSERT OR IGNORE INTO ma_eval_graders (id, name, description, prompt_template, grader_type, applicable_node_types, is_preset, is_active)
VALUES (
  'ma-grader-node-customer',
  'Customer 回复质量',
  '评估 Customer AI 单次回复是否自然、符合角色设定和当前对话上下文',
  '你是一位角色扮演回复质量评估专家。请评估以下 Customer AI 单次回复的质量。

## 节点信息
- 节点类型：{{node_type}}
- 所在轮次：第 {{turn_number}} 轮

## 节点的系统提示词（摘要）
{{system_prompt}}

## 节点的输入
{{user_message}}

## 节点的输出
{{llm_output}}

## 对话上下文
{{dialog_history}}

## 评估维度
1. 回复是否自然口语化
2. 回复是否符合角色设定和当前心理状态
3. 回复是否恰当回应了销售的上一句话
4. 回复的长度和信息量是否适当

## 输出格式
严格输出 JSON：{"score": 1-5, "reason": "评分理由"}',
  'llm_node',
  '["ma_customer"]',
  1, 1
);
