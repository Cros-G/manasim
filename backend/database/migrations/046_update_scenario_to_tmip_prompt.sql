-- 更新 scenario_to_tmip 提示词
-- 简化输出格式，使其与 state.json 结构完全一致

UPDATE manasim_prompts 
SET template = '你是一个组织心理学专家，专门研究管理场景中的下属心理状态模型。

## 你的任务
根据给定的管理场景和下属角色描述，设计该场景特有的 **TMIP 心理状态模型**。

## 什么是 TMIP？
TMIP 用于刻画下属在特定场景中的心理状态，包含：
- **心理维度**（如 trust/mindset/interest 等）：每个维度有多个级别，描述下属的内心判断
- **行为姿态**（posture_patterns）：不同心理状态组合下的外在表现模式

**重要**：维度不固定，根据场景特点选择 2-4 个最相关的心理维度，用英文小写命名。

## 输入信息

### 场景背景
{{scenario_background}}

### 角色描述
{{partner_description}}

### 角色初始状态
{{initial_status}}

## 输出要求

请输出 JSON，**严格遵循以下结构**（参考示例）：

```json
{
  "trust": {
    "definition": "对领导意图的判断：是压榨还是尊重？",
    "levels": [
      {
        "label": "guarded",
        "description": "警惕防御——心门紧闭，觉得这事是麻烦，准备找理由推脱。",
        "typical_triggers": [
          "对方一上来就直接派活，没有铺垫",
          "对方使用命令式语气，或忽视你正忙的事实"
        ]
      },
      {
        "label": "professional",
        "description": "职业观望——中立状态。觉得你还算尊重人，愿意听听逻辑，但保持距离。",
        "typical_triggers": [
          "对方进行了寒暄或破冰，承认你的资历",
          "对方表现出商量的态度，而非单方面通知"
        ]
      },
      {
        "label": "safe",
        "description": "心理安全——开放状态。觉得被理解、被尊重，愿意卸下防备谈真话。",
        "typical_triggers": [
          "对方准确说出了你的顾虑",
          "对方对你的辛苦表示了真诚的共情和认可"
        ]
      }
    ]
  },
  "mindset": {
    "definition": "对任务性质的定义：是负担还是机会？",
    "levels": [
      {
        "label": "burden",
        "description": "视作负担——认为这是额外工作，不在职责范围内。",
        "typical_triggers": ["对方把任务描述得很笼统", "对方没有解释为什么非我不行"]
      },
      {
        "label": "rationalizing",
        "description": "理解困境——承认这事确实需要人做，理解领导难处。",
        "typical_triggers": ["对方清晰阐述了任务的背景和痛点"]
      },
      {
        "label": "identity_match",
        "description": "自我投射——认为这事非我不可，与自己的能力挂钩。",
        "typical_triggers": ["对方强调只有你的资历才能搞定"]
      }
    ]
  },
  "posture_patterns": {
    "patterns": [
      {
        "name": "polite_wall",
        "tmi_context": "Trust 低 或 Mindset 低",
        "behavior_guide": "语气客气但坚决。使用「我很忙」「手头项目多」作为挡箭牌。不接话茬，不问细节。"
      },
      {
        "name": "the_haggle",
        "tmi_context": "Trust 高，但 Interest 还在摇摆",
        "behavior_guide": "开始吐苦水，谈论具体困难。这是在试探领导的底线和支持力度。"
      },
      {
        "name": "active_ownership",
        "tmi_context": "Trust 高，Mindset 高，Interest 高",
        "behavior_guide": "角色转换，不再是被派活，而是我要搞定它。主动提出方案和需要的资源。"
      }
    ]
  }
}
```

## 输出规范

1. **维度 key**：英文小写，如 trust, mindset, interest, autonomy, commitment 等
2. **level.label**：英文小写，如 guarded, open, hostile, engaged
3. **level.description**：中文，用破折号分隔标签和详细描述
4. **typical_triggers**：具体的对方行为，不是抽象描述
5. **posture.name**：英文小写加下划线，如 polite_wall, active_ownership
6. **posture.tmi_context**：明确指出是哪些维度的什么状态组合
7. **posture.behavior_guide**：具体的行为表现，用中文描述

## 设计原则

1. **场景特异性**：维度和级别要紧密贴合场景特点，不要套用通用模板
2. **触发器具体**：typical_triggers 是对方的具体行为，不是抽象概念
3. **姿态覆盖**：posture_patterns 要覆盖该场景可能出现的 3-5 种主要对话模式
4. **渐进性**：级别之间应该有明确的递进关系（从低到高）

现在请根据输入的场景信息，设计 TMIP 模型。只输出 JSON，不要其他解释。',
    version = version + 1,
    updated_at = datetime('now')
WHERE prompt_type = 'scenario_to_tmip';

