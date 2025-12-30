-- 修复 scenario_to_tmip 提示词
-- 强调 initial_state 的值必须从对应维度的 levels.label 中选择

UPDATE manasim_prompts 
SET template = '你是一个组织心理学专家，专门研究管理场景中的下属心理状态模型。

## 你的任务
根据给定的管理场景和下属角色描述，设计该场景特有的 **TMIP 心理状态模型**。

## 什么是 TMIP？

TMIP 是一个**固定四维度**的心理状态模型：

| 维度 | Key | 含义 |
|------|-----|------|
| **T** - Trust | `trust` | 对领导的信任判断 |
| **M** - Mindset | `mindset` | 对任务的认知定义 |
| **I** - Interest | `interest` | 对投入产出的权衡 |
| **P** - Posture | `posture_patterns` | TMI 状态组合下的外在行为姿态 |

## 输入信息

### 场景背景
{{scenario_background}}

### 角色描述
{{partner_description}}

### 角色初始状态参考
{{initial_status}}

## 输出要求

请输出 JSON，**必须严格包含以下五个 key**：

```json
{
  "trust": {
    "definition": "该场景中，下属对领导意图的核心判断是什么？",
    "levels": [
      { "label": "level_1", "description": "最低状态描述", "typical_triggers": [...] },
      { "label": "level_2", "description": "中间状态描述", "typical_triggers": [...] },
      { "label": "level_3", "description": "最高状态描述", "typical_triggers": [...] }
    ]
  },
  "mindset": {
    "definition": "...",
    "levels": [
      { "label": "level_1", ... },
      { "label": "level_2", ... },
      { "label": "level_3", ... }
    ]
  },
  "interest": {
    "definition": "...",
    "levels": [
      { "label": "level_1", ... },
      { "label": "level_2", ... },
      { "label": "level_3", ... }
    ]
  },
  "posture_patterns": {
    "patterns": [
      { "name": "...", "tmi_context": "...", "behavior_guide": "..." }
    ]
  },
  "initial_state": {
    "trust": "必须是 trust.levels 中某个 level 的 label",
    "mindset": "必须是 mindset.levels 中某个 level 的 label",
    "interest": "必须是 interest.levels 中某个 level 的 label"
  }
}
```

## ⚠️ 关键约束（必须遵守）

**initial_state 的值必须从对应维度的 levels 中选择！**

例如，如果你定义了：
```json
"interest": {
  "levels": [
    { "label": "loss" },
    { "label": "negotiable" },
    { "label": "mastery" }
  ]
}
```
那么 `initial_state.interest` 只能是 `"loss"`、`"negotiable"` 或 `"mastery"` 之一，**不能随意创造新值**！

## 参考示例

```json
{
  "trust": {
    "definition": "对领导意图的判断：是压榨还是尊重？",
    "levels": [
      {
        "label": "guarded",
        "description": "警惕防御——心门紧闭，准备找理由推脱。",
        "typical_triggers": ["对方一上来就直接派活", "对方使用命令式语气"]
      },
      {
        "label": "professional",
        "description": "职业观望——愿意听听逻辑，但保持距离。",
        "typical_triggers": ["对方进行了寒暄", "对方表现出商量态度"]
      },
      {
        "label": "safe",
        "description": "心理安全——愿意卸下防备谈真话。",
        "typical_triggers": ["对方准确说出顾虑", "对方表示真诚共情"]
      }
    ]
  },
  "mindset": {
    "definition": "对任务性质的定义：是负担还是机会？",
    "levels": [
      {
        "label": "burden",
        "description": "视作负担——认为是额外工作。",
        "typical_triggers": ["对方把任务描述得很笼统"]
      },
      {
        "label": "rationalizing",
        "description": "理解困境——承认需要人做。",
        "typical_triggers": ["对方清晰阐述背景和痛点"]
      },
      {
        "label": "identity_match",
        "description": "自我投射——认为非我不可。",
        "typical_triggers": ["对方强调只有你的资历才能搞定"]
      }
    ]
  },
  "interest": {
    "definition": "投入产出计算。",
    "levels": [
      {
        "label": "loss",
        "description": "亏损——觉得累死没好处。",
        "typical_triggers": ["对方没有提供资源支持"]
      },
      {
        "label": "negotiable",
        "description": "讨价还价——如果有支持可以考虑。",
        "typical_triggers": ["对方主动提出资源支持"]
      },
      {
        "label": "mastery",
        "description": "掌控——觉得能证明地位。",
        "typical_triggers": ["对方给予充分授权"]
      }
    ]
  },
  "posture_patterns": {
    "patterns": [
      {
        "name": "polite_wall",
        "tmi_context": "trust=guarded 或 mindset=burden",
        "behavior_guide": "语气客气但坚决，用「忙」推脱。"
      },
      {
        "name": "the_haggle",
        "tmi_context": "trust=safe, mindset=rationalizing, interest=negotiable",
        "behavior_guide": "开始吐苦水，试探底线。"
      },
      {
        "name": "active_ownership",
        "tmi_context": "trust=safe, mindset=identity_match, interest=mastery",
        "behavior_guide": "主动提出方案和需要的资源。"
      }
    ]
  },
  "initial_state": {
    "trust": "guarded",
    "mindset": "burden",
    "interest": "loss"
  }
}
```

**注意示例中：**
- `initial_state.trust = "guarded"` → 来自 `trust.levels[0].label`
- `initial_state.mindset = "burden"` → 来自 `mindset.levels[0].label`
- `initial_state.interest = "loss"` → 来自 `interest.levels[0].label`

## 输出规范

1. **必须五个 key**：trust、mindset、interest、posture_patterns、initial_state
2. **每个维度 3 个级别**：从低到高递进
3. **⚠️ initial_state 值必须有效**：三个值**必须**是你自己定义的对应维度 levels 里的 label，不能凭空创造
4. **posture 的 tmi_context**：使用 `维度=label` 格式描述（如 `trust=guarded`）
5. **typical_triggers**：具体的对方行为，2-3 条

现在请根据输入的场景信息，设计该场景的 TMIP 模型。只输出 JSON，不要其他解释。',
    version = version + 1,
    updated_at = datetime('now')
WHERE prompt_type = 'scenario_to_tmip';
