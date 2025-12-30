-- 更新评估变量的示例值（从实际运行代码中提取的真实格式）

-- 1. conversation_history - 对话历史
UPDATE variables SET default_value = '学员: 你好，我想了解一下这个产品
客户: 您好！很高兴为您介绍...
学员: 价格怎么样？
客户: 关于价格...' 
WHERE name = 'conversation_history';

-- 2. key_messages_with_semantic_points - 关键信息及语义点
UPDATE variables SET default_value = '### 关键信息 1: SUSTAIN China研究证实疗效
**ID:** msg_zdXoGUWs

**内容:** 这个正是我想跟您分享的SUSTAIN China研究。这个研究入组了70%的中国患者，它的设计就和您的临床路径完全一致：所有患者都是在二甲双胍基础上，一组加用亮糖平（1.0mg，每周一次），另一组加用您刚提到的西格列汀。...亮糖平1.0mg剂量组，HbA1c平均可以强效降低1.8个百分点！

**语义点（评估时需确认是否传递）:**
- 70%中国患者
- SUSTAIN China研究
- 1.0mg剂量可将HbA1c强效降低1.8%

---

### 关键信息 2: 达标率高达86.1%
**ID:** msg_sbXXHAsU

**内容:** 还是这个研究，中国患者的HbA1c达标率（<7.0%），西格列汀组大约是50%；而我们亮糖平1.0mg组，达标率高达86.1%！

**语义点（评估时需确认是否传递）:**
- 亮糖平1.0mg治疗30周后
- 中国患者的HbA1c达标率（<7.0%）高达86.1%
- 对照组（西格列汀）仅为约50%'
WHERE name = 'key_messages_with_semantic_points';

-- 3. objections_with_semantic_points - 异议及语义点
UPDATE variables SET default_value = '### 异议 1: 胃肠道不良反应的担忧
**ID:** obj_ls-6Oh6q

**客户异议:** 我看说明书上，恶心、腹泻这些副作用标注的是"十分常见"，这个会不会影响患者的依从性？

**建议回答:** 您对不良反应的关注非常重要，这直接关系到患者的长期依从性，也是我们最关心的问题。我必须承认，在说明书中，恶心和腹泻确实被列为"十分常见"的不良反应，这是GLP-1 RA的作用机制决定的。但是，李主任，这些反应是可预期、可管理的。为了最大化患者的耐受性，亮糖平有非常明确和规范的剂量递增方案。我们绝对不建议患者一上来就用治疗剂量。方案是这样的，我们必须从0.25mg的起始剂量开始，这个剂量主要是为了"适应"，而不是为了强效降糖。用这个起始剂量持续整整4周，然后再增加到0.5mg的治疗剂量。这个缓慢的启动过程，就是专门设计用来让患者的胃肠道有一个充分的适应期。

**回答的语义点（评估时需确认是否体现）:**
- 承认不良反应存在（恶心、腹泻为"十分常见"）
- 强调可管理性（剂量递增方案）
- 说明起始剂量0.25mg及持续4周的目的
- 解释递增到0.5mg治疗剂量的时机

---

### 异议 2: 与DPP-4抑制剂相比的必要性
**ID:** obj_4p5BT5Pc

**客户异议:** 我现在用西格列汀效果也不错，为什么要换？

**建议回答:** 李主任，您提到西格列汀效果不错，这说明您对患者的血糖管理非常重视。我完全理解您的顾虑——如果现有方案有效，为什么要改变？让我用数据来回答这个问题。刚才提到的SUSTAIN China研究，就是专门设计来回答这个问题的。在这个研究中，所有患者都是在二甲双胍基础上，一组加用亮糖平1.0mg（每周一次），另一组加用西格列汀100mg（每日一次）。结果显示：亮糖平组的HbA1c平均降低1.8%，而西格列汀组降低0.8%；达标率方面，亮糖平组高达86.1%，西格列汀组约50%。这是头对头的直接比较，证明了在相同基础上，亮糖平的降糖效果显著优于西格列汀。

**回答的语义点（评估时需确认是否体现）:**
- 认可西格列汀的价值
- 引用头对头研究（SUSTAIN China）
- 对比HbA1c降幅（1.8% vs 0.8%）
- 对比达标率（86.1% vs 50%）'
WHERE name = 'objections_with_semantic_points';

-- 4. scoring_points - 评分要点
UPDATE variables SET default_value = '1. 准确性 (权重: 40%)
2. 完整性 (权重: 35%)
3. 清晰度 (权重: 25%)'
WHERE name = 'scoring_points';

-- 5. message_id - 信息ID
UPDATE variables SET default_value = 'msg_zdXoGUWs'
WHERE name = 'message_id';

-- 6. message_content - 信息内容
UPDATE variables SET default_value = '这个正是我想跟您分享的SUSTAIN China研究。这个研究入组了70%的中国患者，它的设计就和您的临床路径完全一致：所有患者都是在二甲双胍基础上，一组加用亮糖平（1.0mg，每周一次），另一组加用您刚提到的西格列汀。

语义点：
- 70%中国患者
- SUSTAIN China研究
- 1.0mg剂量可将HbA1c强效降低1.8%'
WHERE name = 'message_content';

-- 7. objection_question - 异议问题
UPDATE variables SET default_value = '我看说明书上，恶心、腹泻这些副作用标注的是"十分常见"，这个会不会影响患者的依从性？'
WHERE name = 'objection_question';

-- 8. objection_answer - 异议答案
UPDATE variables SET default_value = '您对不良反应的关注非常重要，这直接关系到患者的长期依从性，也是我们最关心的问题。我必须承认，在说明书中，恶心和腹泻确实被列为"十分常见"的不良反应，这是GLP-1 RA的作用机制决定的。但是，李主任，这些反应是可预期、可管理的。

回应策略的语义点（评估时需要确认这些要点是否都体现）：
- 承认不良反应存在（恶心、腹泻为"十分常见"）
- 强调可管理性（剂量递增方案）
- 说明起始剂量0.25mg及持续4周的目的'
WHERE name = 'objection_answer';

-- 9. section_name - 环节名称
UPDATE variables SET default_value = '开场环节'
WHERE name = 'section_name';

-- 10. delivery_details - 信息传递详情
UPDATE variables SET default_value = '## 信息传递评估详情

加权得分: 20.07分

### 环节: 产品信息传递
得分: 66.92分

关键信息传递情况:
- msg_zdXoGUWs: 传递状态=部分传递, 得分=74分
  问题说明: 学员提到了SUSTAIN China研究、HbA1c降低1.8%，但未明确指出该研究中70%为中国患者
  实际表述: SUSTAIN China研究证实的、针对中国人的卓越疗效（强效降糖1.8%，高达86.1%的达标率）
- msg_sbXXHAsU: 传递状态=部分传递, 得分=58分
  问题说明: 学员提到了86.1%的达标率，但未说明是"治疗30周后"
  实际表述: 高达86.1%的达标率）；...让他们亲身体验一下86%的达标率能带来的改变'
WHERE name = 'delivery_details';

-- 11. objection_details - 异议处理详情
UPDATE variables SET default_value = '## 异议处理评估详情

加权得分: 4.94分

### 环节: 异议处理
得分: 19.75分

异议处理情况:
- obj_ls-6Oh6q: 得分=11分
  问题说明: 学员在陪练提出关于胃肠道反应的担忧后，未作出任何针对性回应
- obj_4p5BT5Pc: 得分=34分
  问题说明: 学员仅以模糊方式提及"证据很强"，但未具体回应DPP-4抑制剂的比较优势
  实际表述: 我觉得可以的，刚才证据已经很强了'
WHERE name = 'objection_details';

-- 12. general_details - 其他环节详情
UPDATE variables SET default_value = '## 其他环节评估详情

加权得分: 8.88分

### 环节: 开场环节
得分: 24.00分
综合评价: 学员在本次拜访的开场环节表现极不专业。从对话伊始就缺乏基本的礼貌与尊重，未进行任何问候或关系建立...
优势: 能够引用SUSTAIN China研究数据，体现一定的产品知识储备
改进建议: 必须在开场加入礼貌问候（如"李主任您好，感谢您抽出时间"），建立基本尊重与专业形象

### 环节: 探询环节
得分: 18.50分
综合评价: 学员在探询环节的表现极不理想。整个对话中，学员机械背诵产品信息，无视医生提出的明确临床顾虑...
改进建议: 必须停止重复话术，学会倾听并回应客户提出的问题'
WHERE name = 'general_details';

-- 13. info_delivery_details - 信息传递总结
UPDATE variables SET default_value = '信息传递环节总得分: 20.07分
传递成功率: 33.3% (1/3条信息完全传递)
主要问题: 关键语义点遗漏严重，表述不够精确'
WHERE name = 'info_delivery_details';

-- 14. objection_handling_details - 异议处理总结
UPDATE variables SET default_value = '异议处理环节总得分: 4.94分
处理成功率: 0% (0/3个异议完整处理)
主要问题: 未能针对性回应客户异议，缺乏结构化回应'
WHERE name = 'objection_handling_details';

-- 15. total_score - 总分
UPDATE variables SET default_value = '0.34'
WHERE name = 'total_score';

