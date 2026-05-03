// 心理状态相关类型定义 - 与后端保持一致
// Linus风格：简单、直接、类型安全

// 阶段状态接口
export interface StageState {
  currentStage: 'opening' | 'probing' | 'demonstrating' | 'objection handling' | 'closing' | 'ending';
  why_current_stage: string;
  principles: string;
}

// 新的心理状态结构
export interface PsychologicalState {
  stage?: StageState;  // 新增：stage 对象
  customerState?: CustomerState;
  
  // 向后兼容 - 允许旧格式的 currentStage
  currentStage?: 'opening' | 'probing' | 'demonstrating' | 'objection handling' | 'closing' | 'ending';
  
  // 临时保持向后兼容 - 允许任意字段
  [key: string]: any;
}

export interface CustomerState {
  trust: TrustState;
  concernPoints: ConcernPoint[];
  keyObjections: KeyObjection[];
  commitment: CommitmentState;
}

export interface TrustState {
  score: number;
  progressSummary: string;
}

export interface ConcernPoint {
  id: string;
  concern: string;
  interestPoint: string[];
  status: 'dormant' | 'activated' | 'in-depth' | 'stalled' | 'concluded';
  progressSummary: string;
}

export interface KeyObjection {
  id: string;
  objection: string;
  solutionPath: string[];
  status: 'unvoiced' | 'voiced' | 'mitigated' | 'resolved' | 'reinforced' | 'tabled';
  linkedTo: string[];
  progressSummary: string;
}

export interface CommitmentState {
  willingnessStatus: 'resistant' | 'passive' | 'considering' | 'intending' | '';
  briefing: string;
}

// 保留旧的接口用于向后兼容（标记为废弃）
/** @deprecated 使用新的 PsychologicalState 结构 */
export interface LegacyProgressStatus {
  当前状态编号: 'S1' | 'S2' | 'S3' | 'S4';
  当前状态名称: string;
}

/** @deprecated 使用新的 PsychologicalState 结构 */
export interface LegacyKeyPointsUpdate {
  关注点编号: string;
  关注点描述: string;
  回应程度: '非常好' | '好' | '一般' | '差' | '非常差' | '';
  回应情况总结: string;
}

// 向后兼容的类型别名
export type ProgressStatus = LegacyProgressStatus;
export type KeyPointsUpdate = LegacyKeyPointsUpdate;

// 扩展的Message接口
export interface MessageWithState {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  psychological_state?: PsychologicalState;
  progress_status?: ProgressStatus;
}

// 心理状态查看器的Props
export interface PsychologicalStateViewerProps {
  currentState?: PsychologicalState;
  progressStatus?: ProgressStatus; // 保留用于向后兼容
  isLoading?: boolean;
  className?: string;
}
