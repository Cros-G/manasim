# ManaSim 提示词翻译指南

本文档为 ManaSim 系统提示词的中英文翻译提供标准化指导，确保翻译的一致性、准确性和专业性。

---

## 1. 业务场景理解

### 系统概述

ManaSim 是一个**管理沟通模拟训练系统**，用于帮助学员（通常是领导/经理）提升与下属的沟通能力。

### 核心功能

- **学员**扮演领导/经理角色，与 AI 模拟的**下属**进行对话练习
- 系统基于 **TMI 模型** 追踪下属的心理状态变化
- 提供实时评估、消息点评、场景生成等功能

### TMI 模型说明

TMI 是一个三维度的心理状态评估模型：

| 维度 | 英文 | 含义 | 1分 | 5分 |
|------|------|------|-----|-----|
| T | Trust | 对领导的信任程度 | 完全不信任 | 完全信任 |
| M | Mindset | 对任务的认知态度 | 抵触/消极 | 积极/主动 |
| I | Interest | 对投入产出的权衡 | 认为不值得 | 认为很值得 |

---

## 2. 核心术语翻译对照表

### 角色相关

| 中文术语 | 英文翻译 | 使用场景 |
|---------|---------|---------|
| 下属 | subordinate | 正式场合 |
| 下属 | team member | 非正式场合 |
| 领导/经理 | leader / manager | 通用 |
| 学员 | learner / trainee | 指使用系统练习的用户 |
| 陪练角色 | AI partner / roleplay partner | AI 扮演的角色 |

### TMI 模型相关

| 中文术语 | 英文翻译 | 说明 |
|---------|---------|------|
| 信任度 | Trust | 保持英文，首字母大写 |
| 心态 | Mindset | 保持英文，首字母大写 |
| 兴趣 | Interest | 保持英文，首字母大写 |
| 心理状态 | psychological state | |
| 加分方向 | criteria for score increase | |
| 减分方向 | criteria for score decrease | |
| 满分标准 | full score criteria | |
| 最低标准 | minimum score criteria | |

### 评估相关

| 中文术语 | 英文翻译 | 说明 |
|---------|---------|------|
| 考点 | key points | |
| 关键策略 | key strategies | |
| 亮点 | highlights / strengths | |
| 待提升点 | areas for improvement | |
| 点评 | feedback / comment | |
| 鼓励语 | encouragement message | |
| 能力维度 | capability dimension | |
| 子能力 | sub-capability | |

### 场景相关

| 中文术语 | 英文翻译 | 说明 |
|---------|---------|------|
| 场景背景 | scenario background | |
| 对话历史 | conversation history / dialog history | |
| 场景标题 | scenario title | |
| 学员目标 | learner's goal / practice objective | |
| 开场白 | opening line | |

### 语言风格相关

| 中文术语 | 英文翻译 | 说明 |
|---------|---------|------|
| 语言表达风格 | verbal expression style | |
| 非语言风格 | non-verbal style | |
| 语速较快 | speaks quickly | |
| 反问句 | rhetorical questions | |

---

## 3. 人称与语气规范

### 人称使用

| 使用场景 | 中文 | 英文 |
|---------|------|------|
| 对学员说话 | 第二人称「你」 | Second person "you" |
| 描述角色设定 | 第二人称「你」 | Second person "you" |
| 第三人称背景描述 | 「学员扮演...」 | "The learner plays..." |

### 语气要求

| 场景 | 要求 |
|------|------|
| 系统说明 | 中立客观，清晰简洁 |
| 鼓励性文字 | 积极正面，建设性 |
| 点评反馈 | 专业但不失人性化 |
| 错误指出 | 建设性表达，不打击学员 |

---

## 4. 格式保持原则

### 变量处理

**规则：所有变量保持原样，不翻译**

```
✅ 正确：{{name}}, {{dialog_history}}, {{trust_score}}
❌ 错误：{{姓名}}, {{对话历史}}, {{信任分数}}
```

### JSON 结构

**规则：键名保持原样，只翻译值中的描述性文本**

```json
// ✅ 正确
{
  "trust_change": 0,
  "trust_reason": "Reason for change",
  "highlights": ["Strength 1", "Strength 2"],
  "improvements": ["Area for improvement 1"]
}

// ❌ 错误
{
  "信任变化": 0,
  "信任原因": "变化原因"
}
```

### Markdown 格式

**规则：保持原有的 Markdown 格式结构**

- 标题层级保持一致
- 列表格式保持一致
- 代码块格式保持一致
- 表格结构保持一致

### 数字范围

**规则：数字保持不变，单位翻译**

```
✅ 1-5 points（原：1-5 分）
✅ 50-100 words（原：50-100 字）
✅ 2-3 sentences（原：2-3 句话）
```

---

## 5. 翻译质量检查清单

### 完成翻译后，请检查：

- [ ] **准确性**：专业术语是否准确？有无歧义？
- [ ] **一致性**：同一术语在所有提示词中是否使用相同翻译？
- [ ] **完整性**：是否遗漏任何说明性文字？
- [ ] **自然性**：英文是否流畅自然，而非逐字翻译？
- [ ] **格式正确**：变量、JSON 键名、Markdown 格式是否保持原样？
- [ ] **人称一致**：是否按规范使用正确的人称？

---

## 6. 已翻译提示词清单

| 序号 | 中文名称 | 英文名称 | 类型 |
|-----|---------|---------|------|
| 1 | 数值式模式下属回复 | Numeric Mode Subordinate Response | manager_numeric |
| 2 | 数值式TMI状态更新与行为驱动 | Numeric TMI State Update and Behavior Driver | tmi_behavior_driver_numeric |
| 3 | 评估-能力分析 | Evaluation - Capability Analysis | evaluation_analysis |
| 4 | 评估-谈话可能结果 | Evaluation - Possible Conversation Outcomes | evaluation_outcome |
| 5 | 消息点评 | Message Feedback | message_comment |
| 6 | 场景到数值式 TMI 转化器 | Scenario to Numeric TMI Converter | scenario_to_numeric_tmi |
| 7 | 智能场景生成器 | Intelligent Scenario Generator | scenario_generator |

---

## 7. 翻译示例

### 示例 1：角色设定翻译

**中文原文：**
```
# 角色设定
你正在扮演一个职场中的下属角色，与你的领导进行对话。
```

**英文翻译：**
```
# Role Setting
You are playing the role of a subordinate in a workplace setting, having a conversation with your leader.
```

### 示例 2：TMI 状态描述

**中文原文：**
```
## Trust（信任度）
- 当前分值：{{trust_score}}
- 加分方向：{{trust_increase_direction}}
- 减分方向：{{trust_decrease_direction}}
```

**英文翻译：**
```
## Trust
- Current Score: {{trust_score}}
- Criteria for Score Increase: {{trust_increase_direction}}
- Criteria for Score Decrease: {{trust_decrease_direction}}
```

### 示例 3：输出要求翻译

**中文原文：**
```
要求：
1. 回复要符合你的角色设定和语言风格
2. 心理状态分数越高，回复越积极、开放、配合
3. 心理状态分数越低，回复越保守、防御、敷衍
```

**英文翻译：**
```
Requirements:
1. Your response should align with your role setting and communication style
2. The higher your psychological state scores, the more positive, open, and cooperative your response should be
3. The lower your psychological state scores, the more reserved, defensive, or dismissive your response should be
```

---

## 8. 常见翻译错误

### ❌ 错误 1：翻译变量

```
错误：Your name is {{姓名}}
正确：Your name is {{name}}
```

### ❌ 错误 2：翻译 JSON 键名

```
错误：{ "信任变化": 0 }
正确：{ "trust_change": 0 }
```

### ❌ 错误 3：逐字翻译导致不自然

```
错误：Please output the content of review directly
正确：Output the feedback directly
```

### ❌ 错误 4：术语不一致

```
错误：在同一文档中混用 "subordinate" 和 "employee"
正确：统一使用 "subordinate"
```

---

## 9. 更新日志

| 日期 | 版本 | 更新内容 |
|------|------|---------|
| 2026-01-22 | v1.0 | 初始版本，包含 7 个核心提示词的翻译指南 |

---

## 10. 联系方式

如有翻译相关问题或建议，请联系产品团队。

