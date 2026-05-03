/**
 * Multi-Agent 系统前端类型定义
 */

// ============================================================================
// 环节类型
// ============================================================================

// Classic 版环节类型
export type MAStageTypeClassic =
  | 'opening'
  | 'probing'
  | 'value_demonstration'
  | 'objection_handling'
  | 'closing'
  | 'ending'
  | 'other';

// H 版环节类型（骚扰应对5阶段）
export type MAStageTypeH =
  | 'emotional_containment'    // 阶段1: 情绪承接
  | 'issue_framing'            // 阶段2: 事实对齐
  | 'option_offering'          // 阶段3: 选项呈现
  | 'boundary_escalation'      // 阶段4: 边界管理/升级判断
  | 'closure_documentation';   // 阶段5: 结束与记录

// 统一类型（兼容两个版本）
export type MAStageType = MAStageTypeClassic | MAStageTypeH;

// Classic 版标签
export const MA_STAGE_TYPE_LABELS_CLASSIC: Record<MAStageTypeClassic, string> = {
  opening: '开场',
  probing: '探询诊断',
  value_demonstration: '信息传递',
  objection_handling: '异议处理',
  closing: '收尾',
  ending: '结束',
  other: '其他'
};

// H 版标签
export const MA_STAGE_TYPE_LABELS_H: Record<MAStageTypeH, string> = {
  emotional_containment: '情绪承接',
  issue_framing: '事实对齐',
  option_offering: '选项呈现',
  boundary_escalation: '边界管理',
  closure_documentation: '结束记录'
};

// 统一标签（兼容两个版本）
export const MA_STAGE_TYPE_LABELS: Record<MAStageType, string> = {
  ...MA_STAGE_TYPE_LABELS_CLASSIC,
  ...MA_STAGE_TYPE_LABELS_H
};

// ============================================================================
// 行为准则
// ============================================================================

export interface MABehaviorPrinciple {
  id: string;
  stageType: MAStageType;
  principlesContent: string;
  isActive: boolean;
  version: number;
  variant: 'classic' | 'h';
  language: 'zh' | 'en';
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// MA 提示词
// ============================================================================

export type MAPromptType = 'facilitator' | 'customer' | 'facilitator_trust' | 'facilitator_stage' | 'facilitator_state' | 'facilitator_info_extractor' | 'facilitator_divergence';

export interface MAPrompt {
  id: string;
  name: string;
  promptType: MAPromptType;
  template: string;
  variables: string[];
  userMessage: string | null;
  isActive: boolean;
  version: number;
  variant: 'classic' | 'h';
  language: 'zh' | 'en';
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// MA 对话
// ============================================================================

export interface MAConversation {
  id: string;
  name: string;
  task_id: string;
  mode: 'multi_agent';
  psychological_state: string;
  created_at: string;
  updated_at: string;
}

export interface MAMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  parsed_info?: string;
}

// ============================================================================
// API 请求/响应
// ============================================================================

export interface CreateMAConversationRequest {
  name?: string;
  sceneId: string;
}

export interface SendMAMessageRequest {
  content: string;
  model?: string;
}

export interface MAStageInfo {
  current_stage_id: string;
  current_stage_type: MAStageType;
  why_current_stage: string;
}

export interface MAMentalStateUpdate {
  trust?: {
    score: number;
    progressSummary: string;
  };
  concernPoints?: Array<{
    id: string;
    concern: string;
    status: string;
    progressSummary: string;
  }>;
  keyObjections?: Array<{
    id: string;
    objection: string;
    status: string;
    progressSummary: string;
  }>;
}

export interface MAReplyResponse {
  userMessage: {
    id: string;
    role: 'user';
    content: string;
    timestamp: string;
  };
  reply: {
    id: string;
    role: 'assistant';
    content: string;
    timestamp: string;
    strategy: string;
  };
  stageInfo: MAStageInfo;
  mentalStateUpdate: MAMentalStateUpdate;
  updatedPsychologicalState: MAPsychologicalState;  // 完整更新后的心理状态
  timing: {
    facilitatorMs: number;  // Facilitator 耗时（毫秒）
    customerMs: number;     // Customer 耗时（毫秒）
    totalMs: number;        // 总耗时（毫秒）
  };
}

// MA 完整心理状态（与现有 PsychologicalState 兼容）
export interface MAPsychologicalState {
  stage?: {
    currentStage: MAStageType | string;
    why_current_stage?: string;
    principles?: string;
  };
  customerState: {
    trust: {
      score: number;
      progressSummary: string;
    };
    concernPoints: Array<{
      id: string;
      concern: string;
      interestPoint: string[];  // 兴趣点（用于判断 concluded 状态）
      status: string;
      progressSummary: string;
    }>;
    keyObjections: Array<{
      id: string;
      objection: string;
      solutionPath: string[];   // 解决方案路径
      linkedTo: string[];       // 关联的关注点 ID
      status: string;
      progressSummary: string;
    }>;
    commitment: {
      willingnessStatus: string;
      briefing: string;
    };
  };
}

export interface MAConversationDetail {
  conversation: MAConversation;
  messages: MAMessage[];
}

// ============================================================================
// MA Simulator
// ============================================================================

export interface MASimulator {
  id: string;
  name: string;
  description: string | null;
  system_prompt: string;
  model: string;
  tags: string[];
  variant: 'classic' | 'h' | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

