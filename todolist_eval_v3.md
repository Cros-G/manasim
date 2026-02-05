# 评估能力分析 V3 - 独立子能力评估

## 背景与目标

### 当前问题
现有的能力分析评估（`evaluation_analysis` 提示词）是**一次性评估 5 个子能力**：
- 一个 prompt，输出所有 5 个子能力的分数和总结
- 子能力之间的评估可能相互干扰
- AI 没有针对每个子能力进行深入的"场景化标准分析"

### 业务洞察
1. **子能力评估相互独立**：评 A 能力时不需要参考 B 能力的结果
2. **需要场景化分析**：子能力有通用定义和评分标准，但不够场景化。AI 应该先分析"在这个场景下，这个能力怎样算好、怎样算不好"，再给分

### 目标
- 拆成 **5 次独立的 LLM 调用**（并行执行）
- 每次调用：先让 AI 分析场景化标准，再评分
- 只提取分数、亮点、待提升点；分析过程保存到审计日志

---

## 技术方案

### 1. 新建提示词类型

**类型名**：`sub_capability_evaluator`

**变量**：
```
{{scenario_background}}       - 场景背景
{{learner_goal}}              - 学员目标
{{dialog_history}}            - 对话历史
{{partner_info}}              - 下属信息（可选，简化版）
{{sub_capability_id}}         - 子能力 ID
{{sub_capability_name}}       - 子能力名称
{{sub_capability_definition}} - 子能力定义
{{level_1_criteria}}          - 等级1标准
{{level_2_criteria}}          - 等级2标准
{{level_3_criteria}}          - 等级3标准
{{level_4_criteria}}          - 等级4标准
{{level_5_criteria}}          - 等级5标准
```

**提示词结构**：
```
<任务>
你是一位资深管理沟通教练。请评估学员在以下子能力上的表现。

<场景信息>
{{scenario_background}}
学员目标：{{learner_goal}}
</场景信息>

<对话历史>
{{dialog_history}}
</对话历史>

<待评估的子能力>
名称：{{sub_capability_name}}
定义：{{sub_capability_definition}}

通用评分标准：
- 等级1：{{level_1_criteria}}
- 等级2：{{level_2_criteria}}
- 等级3：{{level_3_criteria}}
- 等级4：{{level_4_criteria}}
- 等级5：{{level_5_criteria}}
</待评估的子能力>

<评估步骤>
**第一步：场景化标准分析**
请先分析：在这个具体场景下，"{{sub_capability_name}}"这个能力：
- 怎样的表现算好？（结合场景给出具体行为示例）
- 怎样的表现算不好？（结合场景给出具体行为示例）

**第二步：对照评估**
对照你分析出的场景化标准，评估学员的实际表现：
- 符合哪个等级？
- 具体分数是多少？（0-100）
- 有哪些亮点？
- 有哪些待提升点？
</评估步骤>

<输出格式>
请输出 JSON：
{
  "scenario_analysis": {
    "good_behaviors": "在这个场景下，好的表现是...",
    "bad_behaviors": "在这个场景下，不好的表现是..."
  },
  "evaluation": {
    "level": 3,
    "score": 75,
    "highlights": ["亮点1", "亮点2"],
    "improvements": ["待提升点1"]
  }
}
</输出格式>
</任务>
```

### 2. 修改评估服务

**文件**：`backend/src/services/manasimEvaluationService.ts`

**改动**：
1. 新增方法 `evaluateSingleSubCapability()`：评估单个子能力
2. 修改 `callAnalysisPrompt()`：改为并行调用 5 次 `evaluateSingleSubCapability()`
3. 结果聚合：将 5 个独立结果合并成现有的 `EvaluationAnalysisOutput` 格式

```typescript
// 伪代码
async callAnalysisPrompt(...) {
  // 并行评估 5 个子能力
  const results = await Promise.all(
    subCapabilities.map(sub => this.evaluateSingleSubCapability(sub, variables))
  );
  
  // 聚合结果
  const scores: Record<string, number> = {};
  const summaries: Record<string, SubCapabilitySummary> = {};
  
  for (const result of results) {
    scores[result.subCapabilityId] = result.evaluation.score;
    summaries[result.subCapabilityId] = {
      highlights: result.evaluation.highlights,
      improvements: result.evaluation.improvements
    };
    // scenario_analysis 保存到审计日志，不返回给前端
  }
  
  // 鼓励语单独生成（或从其中一个结果提取）
  const encouragement = await this.generateEncouragement(results);
  
  return { scores, summaries, encouragement };
}
```

### 3. 审计日志

每个子能力的评估调用都会记录到 `ai_audit_logs`：
- `callType`: `'manasim_sub_capability_evaluation'`
- `aiRawOutput`: 包含 `scenario_analysis` 的完整 JSON
- `aiParsedOutput`: 只包含 `evaluation` 部分

---

## 潜在的坑与对策

### 坑 1：鼓励语怎么生成？
**问题**：原来的鼓励语是基于所有子能力的综合评估生成的，拆分后怎么办？

**对策**：
- 方案 A：在 5 个子能力评估完成后，单独调用一次 LLM 生成鼓励语（多一次调用）
- 方案 B：在每个子能力提示词里也要求生成一句鼓励，最后选一个或合并
- 方案 C：用规则生成（根据平均分选模板）

**建议**：采用方案 A，保证鼓励语质量

### 坑 2：并行调用的 Token 峰值
**问题**：5 个并行调用，每个都包含完整的对话历史，Token 消耗峰值高

**对策**：
- 对话历史是共享的，无法压缩
- 但子能力信息从 5 个变成 1 个，每次调用的 prompt 变短
- 总体 Token 消耗可能略增（因为重复了场景信息），但可接受
- 如果担心 rate limit，可以用 `Promise.allSettled` + 重试

### 坑 3：结果格式兼容性
**问题**：现有的 `EvaluationAnalysisOutput` 格式不能变，否则影响前端和存储

**对策**：
- 内部实现改变，但输出格式保持不变
- `scenario_analysis` 只存审计日志，不进入返回结果

### 坑 4：单个子能力评估失败
**问题**：5 个并行调用，如果其中 1 个失败怎么办？

**对策**：✅ 已确认
- 单个失败时：**自动重试 3 次**
- 3 次都失败：分数设为 `null`，前端显示「?」
- 其他成功的子能力正常返回

### 坑 5：提示词语言（中英文）
**问题**：需要同时支持中英文提示词

**对策**：
- 新建 `sub_capability_evaluator` 提示词时，同时创建 zh 和 en 两个版本
- 调用时根据 `promptLanguage` 参数选择

---

## 开发计划

### Phase 1：数据库迁移 + 提示词 ✅ 完成
- [x] 1.1 添加 `sub_capability_evaluator` 到 `ManasimPromptType`
- [x] 1.2 创建迁移文件：添加中文版提示词
- [x] 1.3 创建迁移文件：添加英文版提示词
- [x] 1.4 运行迁移，验证提示词

### Phase 2：后端服务改造 ✅ 完成
- [x] 2.1 新增 `evaluateSingleSubCapability()` 方法
- [x] 2.2 修改 `callAnalysisPrompt()` 为并行调用
- [x] 2.3 实现结果聚合逻辑 + 重试逻辑（3次重试）
- [x] 2.4 实现鼓励语单独生成
- [x] 2.5 处理部分失败情况（失败的子能力分数为 -1）

### Phase 3：审计日志 ✅ 完成
- [x] 3.1 确保每个子能力调用都有独立的审计日志
- [x] 3.2 `scenario_analysis` 完整保存到 `aiRawOutput`

### Phase 4：测试 🔄 待实际验证
- [ ] 4.1 端到端测试：在界面上发起评估，观察并行调用日志
- [ ] 4.2 验证审计日志是否包含 `scenario_analysis`
- [ ] 4.3 验证失败重试逻辑

### Phase 5：优化（可选）
- [ ] 5.1 监控 Token 消耗变化
- [ ] 5.2 如有必要，添加并发限制

---

## 预估工作量

| Phase | 预估时间 |
|-------|----------|
| Phase 1 | 30 分钟 |
| Phase 2 | 1.5 小时 |
| Phase 3 | 15 分钟 |
| Phase 4 | 1 小时 |
| Phase 5 | 按需 |

**总计**：约 3-4 小时

---

## 风险评估

| 风险 | 概率 | 影响 | 对策 |
|------|------|------|------|
| Token 消耗增加 | 中 | 低 | 监控，必要时优化 |
| 并行调用 rate limit | 低 | 中 | 添加重试逻辑 |
| 提示词质量不佳 | 中 | 高 | 迭代优化提示词 |
| 结果格式不兼容 | 低 | 高 | 严格保持输出格式 |

---

## 待确认问题 ✅ 已全部确认

1. **鼓励语生成方案**：✅ 5 个子能力评估完后单独调用一次 LLM 生成
2. **部分失败处理**：✅ 单个失败重试 3 次，3 次都失败则该维度显示「?」
3. **场景化分析展示**：✅ 只存审计日志，不展示给用户

