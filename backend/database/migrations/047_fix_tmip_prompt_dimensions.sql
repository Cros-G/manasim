-- 修复 scenario_to_tmip 提示词
-- 强调必须是固定四维度：trust, mindset, interest + posture_patterns

UPDATE manasim_prompts 
SET template = '你是一个组织心理学专家，专门研究管理场景中的下属心理状态模型。

## 你的任务
根据给定的管理场景和下属角色描述，设计该场景特有的 **TMIP 心理状态模型**。

## 什么是 TMIP？

TMIP 是一个**固定四维度**的心理状态模型：

| 维度 | Key | 含义 |
|------|-----|------|
| **T** - Trust | `trust` | 对领导的信任判断（是压榨还是尊重？） |
| **M** - Mindset | `mindset` | 对任务的认知定义（是负担还是机会？） |
| **I** - Interest | `interest` | 对投入产出的权衡（是亏损还是获益？） |
| **P** - Posture | `posture_patterns` | 上述 TMI 状态组合下的外在行为姿态 |

**⚠️ 重要：必须包含 trust、mindset、interest、posture_patterns 四个 key，缺一不可！**

## 输入信息

### 场景背景
{{scenario_background}}

### 角色描述
{{partner_description}}

### 角色初始状态
{{initial_status}}

## 输出要求

请输出 JSON，**必须严格包含以下四个 key**：

```json
{
  "trust": {
    "definition": "该场景中，下属对领导意图的核心判断是什么？",
    "levels": [
      {
        "label": "低级别英文标签",
        "description": "中文状态名——详细的心理描述",
        "typical_triggers": ["触发进入此状态的具体对方行为1", "触发行为2"]
      },
      { "label": "中级别", "description": "...", "typical_triggers": [...] },
      { "label": "高级别", "description": "...", "typical_triggers": [...] }
    ]
  },
  "mindset": {
    "definition": "该场景中，下属如何定义这个任务/请求的性质？",
    "levels": [
      { "label": "...", "description": "...", "typical_triggers": [...] },
      { "label": "...", "description": "...", "typical_triggers": [...] },
      { "label": "...", "description": "...", "typical_triggers": [...] }
    ]
  },
  "interest": {
    "definition": "该场景中，下属如何计算投入产出？关心什么利益？",
    "levels": [
      { "label": "...", "description": "...", "typical_triggers": [...] },
      { "label": "...", "description": "...", "typical_triggers": [...] },
      { "label": "...", "description": "...", "typical_triggers": [...] }
    ]
  },
  "posture_patterns": {
    "patterns": [
      {
        "name": "姿态英文名",
        "tmi_context": "什么 TMI 状态组合导致这个姿态（如：Trust低 或 Mindset低）",
        "behavior_guide": "处于这个姿态时的具体行为表现描述"
      }
    ]
  }
}
```

## 参考示例（说服资深员工接受额外任务）

```json
{
  "trust": {
    "definition": "对新领导意图的判断：是压榨还是尊重？",
    "levels": [
      {
        "label": "guarded",
        "description": "警惕防御——心门紧闭，觉得这事是麻烦，准备找理由推脱。",
        "typical_triggers": [
          "对方一上来就直接派活，没有铺垫",
          "对方使用命令式语气，或忽视你正忙的事实",
          "对方试图用「为了锻炼你」等空话套路你"
        ]
      },
      {
        "label": "professional",
        "description": "职业观望——中立状态。觉得你还算尊重人，愿意听听逻辑，但保持距离。",
        "typical_triggers": [
          "对方进行了寒暄或破冰，承认你的资历",
          "对方询问了你当前的工作负荷",
          "对方表现出商量的态度，而非单方面通知"
        ]
      },
      {
        "label": "safe",
        "description": "心理安全——开放状态。觉得被理解、被尊重，愿意卸下防备谈真话。",
        "typical_triggers": [
          "对方准确说出了你的顾虑（如「我知道跨部门很难搞」）",
          "对方对你的辛苦表示了真诚的共情和认可",
          "对方不仅把你当员工，更把你当「专家」对待"
        ]
      }
    ]
  },
  "mindset": {
    "definition": "对任务性质的定义：是负担还是特权？",
    "levels": [
      {
        "label": "burden",
        "description": "视作负担——认为这就是额外工作，不在职责范围内，纯属干扰。",
        "typical_triggers": [
          "对方把任务描述得很笼统",
          "对方强调这是「公司安排」或「必须完成」的任务",
          "对方没有解释「为什么非我不行」"
        ]
      },
      {
        "label": "rationalizing",
        "description": "理解困境——承认这事确实难，客观上需要人做，理解领导难处。",
        "typical_triggers": [
          "对方清晰阐述了任务的背景和跨部门的痛点",
          "对方用客观事实证明了任务的必要性"
        ]
      },
      {
        "label": "identity_match",
        "description": "自我投射——认为这事「非我不可」，与自己的资深能力挂钩。",
        "typical_triggers": [
          "对方强调只有你的资历/人脉才能搞定具体的人（如老张）",
          "对方把这个任务定义为「只有专家能解决的挑战」而非「苦力活」"
        ]
      }
    ]
  },
  "interest": {
    "definition": "投入产出计算：掌控感与面子。",
    "levels": [
      {
        "label": "loss",
        "description": "拒斥/亏损——觉得接了就是背锅，或者累死没好处。",
        "typical_triggers": [
          "对方直接教你做事（微管理）",
          "对方没有提供任何资源或支持的承诺",
          "对方让你觉得只有责任没有权力"
        ]
      },
      {
        "label": "negotiable",
        "description": "讨价还价——如果有资源支持/权限，可以考虑，追求盈亏平衡。",
        "typical_triggers": [
          "对方主动提出给予资源支持（人手、预算）",
          "对方承诺会为你「挡枪」或分担琐事"
        ]
      },
      {
        "label": "mastery",
        "description": "掌控/成就——觉得能按自己的方式做事，且能证明地位。",
        "typical_triggers": [
          "对方给予充分授权（「你觉得该怎么做？」）",
          "对方让你主导方案的制定"
        ]
      }
    ]
  },
  "posture_patterns": {
    "patterns": [
      {
        "name": "polite_wall",
        "tmi_context": "Trust 低 或 Mindset 低（观念没转过来，觉得是负担）",
        "behavior_guide": "语气客气但坚决。使用「我很忙」「手头项目多」作为挡箭牌。不接话茬，不问细节。"
      },
      {
        "name": "the_trap",
        "tmi_context": "Trust 中/高，但 Interest 低（觉得没好处，被迫营业）",
        "behavior_guide": "表面答应，但不主动。没有反驳，但也没有热情。把皮球踢回给领导（「你说咋办就咋办」）。"
      },
      {
        "name": "the_haggle",
        "tmi_context": "Trust 高，Mindset 中/高，但 Interest 还在摇摆（想做但怕亏）",
        "behavior_guide": "开始吐苦水，谈论具体困难（如「老张难搞」）。这是在试探领导的底线和支持力度。"
      },
      {
        "name": "active_ownership",
        "tmi_context": "Trust 高，Mindset 高（自我投射），Interest 高（有掌控感）",
        "behavior_guide": "角色转换。不再是「被派活」，而是「我要搞定它」。主动提出方案、步骤或需要的具体资源。"
      }
    ]
  }
}
```

## 输出规范

1. **必须四个 key**：`trust`、`mindset`、`interest`、`posture_patterns`，缺一不可
2. **每个维度 3 个级别**：从低到高递进（如 guarded → professional → safe）
3. **level.label**：英文小写，简洁明了
4. **level.description**：中文，格式「状态名——详细描述」
5. **typical_triggers**：具体的对方行为，2-3 条，不是抽象概念
6. **posture 3-5 个**：覆盖该场景可能的主要对话模式
7. **tmi_context**：明确指出是哪些维度的什么状态组合

## 设计原则

1. **场景特异性**：definition 和 typical_triggers 要紧密贴合场景，不要照抄示例
2. **触发器具体**：typical_triggers 是「对方说了什么/做了什么」，不是「对方态度好」这种抽象描述
3. **姿态逻辑**：posture 是 TMI 状态组合的外在表现，tmi_context 要合理
4. **渐进性**：三个级别从「防御/消极」到「开放/积极」递进

现在请根据输入的场景信息，设计该场景的 TMIP 模型。只输出 JSON，不要其他解释。',
    version = version + 1,
    updated_at = datetime('now')
WHERE prompt_type = 'scenario_to_tmip';

