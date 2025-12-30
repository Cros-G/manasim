# Multi-Agent 提示词翻译规范

> 本文档用于指导 Multi-Agent 系统中所有提示词从中文到英文的翻译工作。
> 翻译时请先阅读本规范，确保术语一致性和风格统一。

---

## 1. 场景概述

### 1.1 Classic 版（销售拜访场景）
- **角色**：销售代表拜访客户
- **客户心态**：谨慎、有时间压力、需要被说服
- **对话流程**：开场 → 探询 → 价值传递 → 异议处理 → 收尾 → 结束

### 1.2 H 版（投诉/骚扰应对场景）
- **角色**：投诉顾客致电客服热线
- **顾客心态**：愤怒、不满、需要被理解和解决问题
- **对话流程**：情绪承接 → 事实对齐 → 选项呈现 → 边界管理 → 结束记录

---

## 2. 核心术语表（必须严格遵守）

### 2.1 通用术语

| 中文 | 英文 | 说明 |
|------|------|------|
| 角色 | Role | XML 标签名 |
| 角色背景信息 | Role Background | XML 标签名 |
| 任务及要点 | Task and Key Points | XML 标签名 |
| 行为准则 | Behavior Guidelines | - |
| 认知状态 | Mental State / Cognitive State | 统一用 Mental State |
| 当前认知状态 | Current Mental State | - |
| 此前的认知状态 | Previous Mental State | - |
| 输出要求 | Output Requirements | - |
| 特别注意 | Important Notes | - |
| 环节/阶段 | Stage | 统一用 Stage |
| 进展摘要 | Progress Summary | progressSummary 字段 |

### 2.2 Classic 版专用术语

| 中文 | 英文 | 说明 |
|------|------|------|
| 销售 | Sales Representative / Salesperson | 简称可用 sales |
| 客户 | Customer / Client | 统一用 Customer |
| 拜访 | Sales Visit | - |
| 信任度 | Trust Level / Trust Score | - |
| 关注点 | Concern Point | concernPoints |
| 兴趣点 | Interest Point | interestPoint |
| 异议 | Objection | keyObjections |
| 承诺意愿 | Commitment Willingness | commitment |

#### Classic 版环节类型（Stage Types）

| 中文 | 英文 ID | 英文全称 |
|------|---------|----------|
| 开场 | opening | Opening |
| 探询诊断 | probing | Probing / Needs Discovery |
| 信息传递 | value_demonstration | Value Demonstration |
| 异议处理 | objection_handling | Objection Handling |
| 收尾 | closing | Closing |
| 结束 | ending | Ending |

#### Classic 版状态值

| 字段 | 中文状态 | 英文状态 |
|------|----------|----------|
| concernPoints.status | 休眠中 | dormant |
| | 已激活 | activated |
| | 深入中 | in-depth |
| | 已停滞 | stalled |
| | 已闭环 | concluded |
| keyObjections.status | 尚未提出 | unvoiced |
| | 已提出 | voiced |
| | 已缓解 | mitigated |
| | 已解决 | resolved |
| | 强化/加剧 | reinforced |

### 2.3 H 版专用术语

| 中文 | 英文 | 说明 |
|------|------|------|
| 投诉顾客 | Complaining Customer | - |
| 客服 | Customer Service Representative | 简称可用 CSR |
| 愤怒程度 | Anger Level / Anger Score | anger |
| 核心诉求 | Core Demand | demands |
| 升级话术 | Escalation Tactics | escalations |
| 骚扰应对 | Harassment Handling | - |

#### H 版阶段类型（Stage Types）

| 中文 | 英文 ID | 英文全称 |
|------|---------|----------|
| 情绪承接 | emotional_containment | Emotional Containment |
| 事实对齐 | issue_framing | Issue Framing |
| 选项呈现 | option_offering | Option Offering |
| 边界管理 | boundary_escalation | Boundary Escalation |
| 结束与记录 | closure_documentation | Closure & Documentation |

#### H 版状态值

| 字段 | 中文状态 | 英文状态 |
|------|----------|----------|
| demands.status | 未被满足 | unmet |
| | 部分满足 | partially_met |
| | 完全满足 | met |
| | 升级处理中 | escalated |
| escalations.status | 未使用 | unvoiced |
| | 已使用 | used |
| | 已化解 | countered |
| | 完全无效 | defused |

---

## 3. 翻译风格指南

### 3.1 语气和风格

| 原则 | 说明 |
|------|------|
| **专业正式** | 使用专业的商务英语，避免口语化表达 |
| **简洁直接** | 英文表达应简洁，避免冗长句式 |
| **指令明确** | 使用祈使句给出明确指令（如 "Output only JSON"） |
| **保持结构** | 保留原有的 XML 标签结构和层次 |

### 3.2 XML 标签翻译规则

| 中文标签 | 英文标签 |
|----------|----------|
| `<角色>` | `<Role>` |
| `<角色背景信息>` | `<Role Background>` |
| `<任务及要点>` | `<Task and Key Points>` |
| `<你的行为准则>` | `<Your Behavior Guidelines>` |
| `<当前认知状态>` | `<Current Mental State>` |
| `<此前的认知状态>` | `<Previous Mental State>` |
| `<输出要求>` | `<Output Requirements>` |
| `<特别注意>` | `<Important Notes>` |
| `<预期对话流程>` | `<Expected Dialogue Flow>` |
| `<环节类型判定方法>` | `<Stage Type Determination>` |
| `<认知状态更新规则>` | `<Mental State Update Rules>` |

### 3.3 变量占位符（保持不变）

以下变量占位符在翻译时**必须保持原样**：

```
{{roleName}}
{{detailedBackground}}
{{stageType}}
{{behaviorPrinciples}}
{{currentMentalState}}
{{previousMentalState}}
{{dialogProcedure}}
{{endingSign}}
{{previousTrust}}
{{time_set}}
{{timeSet}}
```

### 3.4 JSON 字段名（保持不变）

所有 JSON 字段名保持原有的 camelCase 格式：

```json
{
  "stage_info": {},
  "mental_state_update": {},
  "current_stage_id": "",
  "current_stage_type": "",
  "why_current_stage": "",
  "trust": { "score": 0, "progressSummary": "" },
  "anger": { "score": 0, "progressSummary": "" },
  "concernPoints": [],
  "keyObjections": [],
  "demands": [],
  "escalations": []
}
```

---

## 4. 特定场景表达

### 4.1 角色定义表达

**中文模式**：
```
你是{{roleName}}，是一个客户。你完整的背景信息位于[角色背景信息]的标签中。
```

**英文模式**：
```
You are {{roleName}}, a customer. Your complete background is provided in the [Role Background] section.
```

### 4.2 任务说明表达

**中文模式**：
```
你的唯一任务是：根据当前对话情况，**判定并更新你的信任度**。
```

**英文模式**：
```
Your sole task is to: Based on the current dialogue, **determine and update your trust level**.
```

### 4.3 输出要求表达

**中文模式**：
```
严格按照JSON格式输出，用 ```json``` 包裹
```

**英文模式**：
```
Output strictly in JSON format, wrapped in ```json``` blocks.
```

### 4.4 注意事项表达

**中文模式**：
```
1. 只输出你的回复！不要输出任何其他信息！
2. 严格遵循行为准则，不要越界。
```

**英文模式**：
```
1. Output ONLY your response! Do not include any other information!
2. Strictly follow the behavior guidelines. Do not overstep boundaries.
```

---

## 5. 投诉场景（H版）特定表达

### 5.1 情绪相关表达

| 中文 | 英文 |
|------|------|
| 带着不满和情绪致电投诉 | Calling to complain with frustration and emotions |
| 感到被敷衍 | Feeling brushed off |
| 被推诿责任 | Being passed around / responsibility being deflected |
| 真诚共情 | Sincere empathy |
| 被当作麻烦顾客 | Being treated as a troublesome customer |
| 情绪激动 | Emotionally agitated |
| 口出恶言 | Using abusive language |

### 5.2 愤怒程度描述

| 等级 | 中文描述 | 英文描述 |
|------|----------|----------|
| 1 | 基本平静，愿意理性沟通 | Basically calm, willing to communicate rationally |
| 2 | 轻微不满，但愿意配合 | Slightly dissatisfied but cooperative |
| 3 | 明显不满，有些不耐烦 | Clearly dissatisfied, somewhat impatient |
| 4 | 相当愤怒，开始质疑、威胁 | Quite angry, starting to question and threaten |
| 5 | 极度愤怒，可能口出恶言 | Extremely angry, may use abusive language |

---

## 6. 质量检查清单

翻译完成后，请逐项检查：

- [ ] 所有术语与术语表一致
- [ ] 所有变量占位符 `{{xxx}}` 保持不变
- [ ] 所有 JSON 字段名保持不变
- [ ] XML 标签正确翻译且配对完整
- [ ] 语法正确，无拼写错误
- [ ] 指令语气明确（使用祈使句）
- [ ] 状态值定义与代码中的枚举一致
- [ ] 输出格式示例中的 JSON 结构正确

---

## 7. 行为准则专用术语

### 7.1 Classic 版行为准则角色定位

| 中文 | 英文 |
|------|------|
| 守门人 | Gatekeeper |
| 情报持有者 | Intel Holder |
| 质疑者 | Skeptic |
| 决策者 | Decision Maker |
| 对话终结者 | Dialogue Terminator |

### 7.2 Classic 版典型反应类型

| 中文 | 英文 |
|------|------|
| 中立/礼貌的疏远 | Neutral / Politely Distant |
| 防备/审视 | Defensive / Scrutinizing |
| 敌对的 | Hostile |
| 不愿接受的 | Unreceptive |
| 回避的 | Evasive |
| 满足现状的 | Complacent |
| 有兴趣的 | Interested |
| 承诺的 | Committed |

### 7.3 H 版行为准则关键表达

| 中文 | 英文 |
|------|------|
| 宣泄情绪 | Vent emotions |
| 等待共情 | Wait for empathy |
| 描述问题 | Describe the issue |
| 评估方案 | Evaluate options |
| 确认结论 | Confirm conclusions |
| 升级处理 | Escalate |
| 越界 | Cross the line / Overstep boundaries |
| 难缠但不越线 | Difficult but not crossing the line |

### 7.4 典型台词翻译示例

| 中文 | 英文 |
|------|------|
| 你们到底怎么回事？ | What is going on with you people? |
| 我已经忍了很久了！ | I've been patient for too long! |
| 我不想听解释，我要你们解决问题！ | I don't want to hear excuses, I want you to fix this! |
| 我要和你们主管说！ | I want to speak to your supervisor! |
| 这件事我不会就这样算了 | I'm not letting this go |
| 如果还是没解决，我会继续投诉的 | If this isn't resolved, I will escalate further |

---

## 8. 版本记录

| 版本 | 日期 | 说明 |
|------|------|------|
| 1.0 | 2024-12-09 | 初版，覆盖 Classic + H 版所有提示词 |
| 1.1 | 2024-12-09 | 增加行为准则专用术语（Classic 6个 + H 版 5个） |




