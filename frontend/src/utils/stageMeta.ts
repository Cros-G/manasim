/**
 * Stage 元信息单一来源（Bug #20 修复）
 *
 * 问题：之前 Summary、Viewer、聊天 tag 三处各自维护 stage 显示文案，
 * 同一个 'probing' 在三处分别显示「探询诊断」/「探寻」/「探寻顾虑」。
 *
 * 解决：所有需要 stage 中文名 + 颜色 + 进度的地方都通过本 helper 拿，
 * 名字源自 `types/ma.ts` 的 MA_STAGE_TYPE_LABELS（专业用词），
 * 同时兼容历史遗留的旧别名（如 'demonstrating', 'objection handling'）。
 */

import { MA_STAGE_TYPE_LABELS } from '../types/ma';
import type { MAStageType, MAStageTypeH } from '../types/ma';

export interface StageMeta {
  name: string;
  color: string;
  progress: number;
  isH: boolean;
}

const H_STAGES: MAStageTypeH[] = [
  'emotional_containment',
  'issue_framing',
  'option_offering',
  'boundary_escalation',
  'closure_documentation',
];

/**
 * Classic 版的颜色和进度配置（按销售环节推进 5 段：开场→探询→信息传递→异议→收尾→结束）
 */
const CLASSIC_VISUAL: Record<string, { color: string; progress: number }> = {
  opening:             { color: '#1890ff', progress: 20 },
  probing:             { color: '#52c41a', progress: 40 },
  value_demonstration: { color: '#faad14', progress: 60 },
  objection_handling:  { color: '#ff7875', progress: 80 },
  closing:             { color: '#722ed1', progress: 95 },
  ending:              { color: '#8c8c8c', progress: 100 },
  other:               { color: '#bfbfbf', progress: 0 },
};

/**
 * H 版的颜色和进度配置
 */
const H_VISUAL: Record<MAStageTypeH, { color: string; progress: number }> = {
  emotional_containment:  { color: '#ff4d4f', progress: 20 },
  issue_framing:          { color: '#fa8c16', progress: 40 },
  option_offering:        { color: '#52c41a', progress: 60 },
  boundary_escalation:    { color: '#722ed1', progress: 80 },
  closure_documentation:  { color: '#8c8c8c', progress: 100 },
};

/**
 * 历史别名映射 → 新 schema 的 stage key
 */
const STAGE_ALIASES: Record<string, MAStageType> = {
  demonstrating: 'value_demonstration',
  'objection handling': 'objection_handling',
};

const DEFAULT_META: StageMeta = {
  name: '未知',
  color: '#d9d9d9',
  progress: 0,
  isH: false,
};

/**
 * 根据 stage 字符串返回统一的展示元信息。
 * 未知或无效输入返回默认值（「未知」灰色 0%）。
 */
export function getStageMeta(stage: string | null | undefined): StageMeta {
  if (!stage || typeof stage !== 'string') {
    return { ...DEFAULT_META };
  }

  // 旧别名映射
  const normalized = (STAGE_ALIASES[stage] || stage) as MAStageType;

  // H 版
  if ((H_STAGES as string[]).includes(normalized)) {
    const visual = H_VISUAL[normalized as MAStageTypeH];
    return {
      name: MA_STAGE_TYPE_LABELS[normalized] || normalized,
      color: visual.color,
      progress: visual.progress,
      isH: true,
    };
  }

  // Classic 版
  const visual = CLASSIC_VISUAL[normalized];
  if (visual) {
    return {
      name: MA_STAGE_TYPE_LABELS[normalized] || normalized,
      color: visual.color,
      progress: visual.progress,
      isH: false,
    };
  }

  return { ...DEFAULT_META };
}
