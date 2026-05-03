-- 添加心理状态 Markdown 格式化变量
-- 版本：153
-- 日期：2026-03-19
-- 目的：注册两种心理状态 Markdown 序列化格式（完整视图 / 简洁视图），
--       替代当前直接 JSON.stringify 注入 prompt 的做法，降低 token 消耗约 60-70%。
--
-- 完整视图（{{previousMentalState}} / {{currentMentalState}}）：
--   保留 interestPoint、solutionPath、linkedTo 等引用数据，
--   供 Facilitator / State Updater 等需要做状态判定和更新的 Agent 使用。
--
-- 简洁视图（{{previousMentalStateConcise}} / {{currentMentalStateConcise}}）：
--   去掉引用数据，只保留状态摘要，
--   供 Customer / Info Extractor / Divergence Detector 等只读 Agent 使用。

-- ============================================================================
-- 1. 完整视图（mental_state.full）
--    对应变量：{{previousMentalState}} / {{currentMentalState}}
-- ============================================================================
DELETE FROM variables WHERE id = 'var_mental_state_full';
INSERT INTO variables (
  id,
  name,
  default_value,
  description,
  category,
  is_system,
  created_at,
  updated_at
) VALUES (
  'var_mental_state_full',
  'mental_state.full',
  '=== Classic variant ===

## trust: 3.2/5
逐步建立信任，对产品安全性有一定了解

## concernPoints
- C01 药物安全性 [in-depth]: 正在讨论不良反应和安全数据
  interestPoint: 不良反应发生率、长期安全性数据
- C02 价格与医保 [dormant]: 尚未提及
  interestPoint: 医保覆盖范围、与竞品价格对比
- C03 疗效证据 [activated]: 已初步提及，但尚未展开
  interestPoint: III期临床试验结果、真实世界数据

## keyObjections
- OBJ01 现有治疗方案已足够 [voiced→C01]: 销售提到了差异化优势，但尚未完全说服
  solutionPath: 与现有方案进行头对头数据对比
- OBJ02 样本量不足 [unvoiced]
  solutionPath: 补充大样本真实世界研究数据

## commitment: considering
开始考虑但仍有安全性方面的顾虑

=== H variant ===

## anger: 4/5
带着强烈不满致电投诉，对此前处理结果非常失望

## demands
- C01 彻底解决问题，查明原因 [unmet]: 客服尚未给出实质性方案
- C02 被认真对待，不是敷衍了事 [partially_met]: 客服态度尚可，但没有行动

## escalations
- E01 威胁投诉到监管部门 [unvoiced]
- E02 要求转接主管 [used]: 客服表示会转接但还在等待',
  '心理状态完整视图（Markdown 格式）。通过 {{previousMentalState}} 或 {{currentMentalState}} 引用。保留 interestPoint、solutionPath、linkedTo 等引用数据，供 Facilitator / State Updater 使用。对比原始 JSON 节省约 60% token。',
  'system',
  1,
  datetime('now'),
  datetime('now')
);

-- ============================================================================
-- 2. 简洁视图（mental_state.concise）
--    对应变量：{{previousMentalStateConcise}} / {{currentMentalStateConcise}}
-- ============================================================================
DELETE FROM variables WHERE id = 'var_mental_state_concise';
INSERT INTO variables (
  id,
  name,
  default_value,
  description,
  category,
  is_system,
  created_at,
  updated_at
) VALUES (
  'var_mental_state_concise',
  'mental_state.concise',
  '=== Classic variant ===

## trust: 3.2/5
逐步建立信任，对产品安全性有一定了解

## concernPoints
- C01 药物安全性 [in-depth]: 正在讨论不良反应和安全数据
- C02 价格与医保 [dormant]: 尚未提及
- C03 疗效证据 [activated]: 已初步提及，但尚未展开

## keyObjections
- OBJ01 现有治疗方案已足够 [voiced]: 销售提到了差异化优势，但尚未完全说服
- OBJ02 样本量不足 [unvoiced]

## commitment: considering
开始考虑但仍有安全性方面的顾虑

=== H variant ===

## anger: 4/5
带着强烈不满致电投诉，对此前处理结果非常失望

## demands
- C01 彻底解决问题，查明原因 [unmet]: 客服尚未给出实质性方案
- C02 被认真对待，不是敷衍了事 [partially_met]: 客服态度尚可，但没有行动

## escalations
- E01 威胁投诉到监管部门 [unvoiced]
- E02 要求转接主管 [used]: 客服表示会转接但还在等待',
  '心理状态简洁视图（Markdown 格式）。通过 {{previousMentalStateConcise}} 或 {{currentMentalStateConcise}} 引用。去掉 interestPoint、solutionPath 等引用数据，供 Customer / Info Extractor / Divergence Detector 使用。对比原始 JSON 节省约 69% token。',
  'system',
  1,
  datetime('now'),
  datetime('now')
);
