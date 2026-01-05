# ManaSim 评估报告 - 开发计划

## 需求确认

| 问题 | 答案 |
|------|------|
| 场景无能力时 | 提示用户"请先为场景设置能力标签" |
| 评估结果存储 | 保存到数据库，只保存最后一次（覆盖） |
| "再练一遍"行为 | 创建新对话（相同场景） |
| 雷达图分数 | 百分制（0-100），提示词中转换 |
| 最少对话轮数 | 3轮（6条消息，3个来回） |
| 展示方式 | 弹窗 Modal |

---

## 评估报告结构

```
┌─────────────────────────────────────────┐
│  📊 评估报告                      [关闭] │
├─────────────────────────────────────────┤
│                                         │
│  【谈话可能结果】                        │
│  一段描述对话延续走向的文字...           │
│                                         │
├─────────────────────────────────────────┤
│                                         │
│  【能力雷达图】        【子能力1】        │
│       ╱╲              ✅ 亮点1          │
│      ╱  ╲             ✅ 亮点2          │
│     ╱    ╲            ⚠️ 待提升1        │
│    ╱      ╲                             │
│   ╱        ╲          【子能力2】        │
│                       ✅ 亮点1          │
│                       ⚠️ 待提升1        │
│                       ⚠️ 待提升2        │
│                                         │
├─────────────────────────────────────────┤
│                                         │
│  💪 鼓励语：你的表现很棒！继续加油！      │
│                                         │
│        [ 🔄 再练一遍 ]                   │
│                                         │
└─────────────────────────────────────────┘
```

---

## 提示词设计

### 提示词1: `evaluation_outcome`（谈话可能结果）

**输入变量：**
- `dialog_history`: 对话历史
- `scenario_background`: 场景背景
- `learner_goal`: 学员目标
- `sub_capabilities`: 子能力列表（名称+定义）

**输出：**
- 一段话（200-300字），描述谈话的可能走向

---

### 提示词2: `evaluation_analysis`（能力分析）

**输入变量：**
- `dialog_history`: 对话历史
- `scenario_background`: 场景背景
- `learner_goal`: 学员目标
- `sub_capabilities_with_criteria`: 子能力 + 5级标准（完整）

**输出（JSON）：**
```json
{
  "scores": {
    "子能力ID1": 75,
    "子能力ID2": 60,
    ...
  },
  "summaries": {
    "子能力ID1": {
      "highlights": ["亮点1", "亮点2"],
      "improvements": ["待提升1"]
    },
    ...
  },
  "encouragement": "你的表现很棒！..."
}
```

**分数转换指导：**
- 等级1（最低）→ 0-20分
- 等级2 → 21-40分
- 等级3（中等）→ 41-60分
- 等级4 → 61-80分
- 等级5（最高）→ 81-100分

---

## 开发阶段

### Phase 1: 数据库设计 ⏱️ 0.5h
- [ ] 创建 `manasim_evaluations` 表
- [ ] 迁移脚本

**表结构：**
```sql
CREATE TABLE manasim_evaluations (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL UNIQUE,  -- 一对一，覆盖更新
  capability_id TEXT NOT NULL,           -- 快照：评估时的能力ID
  capability_name TEXT NOT NULL,         -- 快照：能力名称
  sub_capabilities_snapshot TEXT,        -- 快照：子能力JSON（防止后续修改影响）
  possible_outcome TEXT,                 -- 谈话可能结果
  radar_scores TEXT,                     -- JSON: {子能力ID: 分数}
  sub_capability_summaries TEXT,         -- JSON: {子能力ID: {highlights, improvements}}
  encouragement TEXT,                    -- 鼓励语
  created_at DATETIME,
  updated_at DATETIME,
  FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id)
);
```

---

### Phase 2: 后端类型定义 ⏱️ 0.5h
- [ ] ManasimEvaluation 接口
- [ ] ManasimEvaluationRow 接口
- [ ] GenerateEvaluationRequest/Response

---

### Phase 3: 提示词种子数据 ⏱️ 0.5h
- [ ] evaluation_outcome 提示词
- [ ] evaluation_analysis 提示词
- [ ] 添加到 seeds 或迁移

---

### Phase 4: 后端服务层 ⏱️ 1.5h
- [ ] ManasimEvaluationService
  - [ ] `generateEvaluation(conversationId)` - 并行调用两个提示词
  - [ ] `getEvaluation(conversationId)` - 获取已保存的评估
  - [ ] `saveEvaluation(...)` - 保存/覆盖评估
- [ ] 校验逻辑
  - [ ] 检查对话轮数 ≥ 3
  - [ ] 检查场景有能力标签

---

### Phase 5: API 路由 ⏱️ 0.5h
- [ ] `POST /conversations/:id/evaluate` - 生成评估
- [ ] `GET /conversations/:id/evaluation` - 获取评估

---

### Phase 6: 前端 API 层 ⏱️ 0.5h
- [ ] evaluationApi.generate(conversationId)
- [ ] evaluationApi.get(conversationId)

---

### Phase 7: 前端 UI ⏱️ 2h
- [ ] 评估按钮（标题栏）
  - 无能力标签时禁用 + Tooltip
  - 对话轮数不足时禁用 + Tooltip
- [ ] 评估 Modal
  - [ ] 雷达图组件（使用 recharts）
  - [ ] 子能力表现列表
  - [ ] 谈话可能结果区域
  - [ ] 鼓励语 + "再练一遍"按钮
- [ ] 加载状态（生成中...）
- [ ] "再练一遍"跳转逻辑

---

### Phase 8: 测试优化 ⏱️ 0.5h
- [ ] 端到端测试
- [ ] 边界情况处理
- [ ] 错误提示优化

---

## ⚠️ 隐藏的坑

### 1. 雷达图库选择
- **问题**：echarts 体积大，recharts 更轻量但雷达图支持一般
- **决策**：使用 `recharts` 的 RadarChart，轻量且足够用

### 2. 百分制分数稳定性
- **问题**：AI 输出分数可能不在 0-100 范围
- **解决**：后端做 `Math.min(100, Math.max(0, score))` 截断

### 3. 并行调用失败处理
- **问题**：两个提示词，一个成功一个失败
- **决策**：全部成功才保存，任一失败则整体失败重试

### 4. 对话轮数定义
- **问题**："3轮"是3条消息还是3个来回？
- **决策**：3个来回 = 6条消息（user 3条 + assistant 3条）

### 5. 能力/子能力变化后的历史评估
- **问题**：评估后修改了子能力定义，历史评估怎么办
- **解决**：评估时快照子能力信息到 `sub_capabilities_snapshot`

### 6. 雷达图维度数量
- **问题**：子能力数量可能从1到N不等
- **解决**：
  - 1个子能力：显示条形图代替雷达图
  - 2个子能力：显示对比条形图
  - 3+个子能力：正常雷达图

### 7. JSON 解析失败
- **问题**：AI 输出的 JSON 可能格式错误
- **解决**：
  - 使用 json-repair 库尝试修复
  - 或正则提取关键信息
  - 失败时返回友好错误提示

### 8. 重复点击评估
- **问题**：用户连续快速点击
- **解决**：
  - 前端：点击后禁用按钮直到完成
  - 后端：加锁或幂等处理

### 9. "再练一遍"后的状态
- **问题**：创建新对话后，评估 Modal 应该关闭并跳转
- **解决**：创建成功后，`router.push` 到新对话页面

---

## 预估工时

| 阶段 | 时间 |
|------|------|
| Phase 1-3 | 1.5h |
| Phase 4-5 | 2h |
| Phase 6-7 | 2.5h |
| Phase 8 | 0.5h |
| **总计** | **6.5h** |

---

## 开发顺序

1. 数据库 → 类型 → 提示词
2. 后端服务 → API
3. 前端 API → UI
4. 测试优化

**遵循原则：TDD，小步快跑，每步提交**

