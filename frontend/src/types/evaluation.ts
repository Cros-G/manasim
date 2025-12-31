// 评估相关类型定义

// ==================== 环节类型 ====================

export type SectionType = 
  // 经典版（销售场景）
  | 'opening'              // 开场
  | 'probing'              // 探询
  | 'info_delivery'        // 信息传递
  | 'objection_handling'   // 异议处理
  | 'closing'              // 收尾
  | 'other'                // 其他
  // H版（投诉/骚扰应对场景）
  | 'emotional_containment'    // 情绪承接
  | 'issue_framing'            // 事实对齐
  | 'option_offering'          // 选项呈现
  | 'boundary_escalation'      // 边界管理
  | 'closure_documentation';   // 结束记录

// 环节类型中文映射
export const SECTION_TYPE_LABELS: Record<SectionType, string> = {
  // 经典版
  opening: '开场',
  probing: '探询',
  info_delivery: '信息传递',
  objection_handling: '异议处理',
  closing: '收尾',
  other: '其他',
  // H版
  emotional_containment: '情绪承接',
  issue_framing: '事实对齐',
  option_offering: '选项呈现',
  boundary_escalation: '边界管理',
  closure_documentation: '结束记录'
};

// 环节类型颜色映射
export const SECTION_TYPE_COLORS: Record<SectionType, string> = {
  // 经典版
  opening: '#1890ff',
  probing: '#52c41a',
  info_delivery: '#faad14',
  objection_handling: '#ff7875',
  closing: '#722ed1',
  other: '#8c8c8c',
  // H版
  emotional_containment: '#ff4d4f',   // 红色 - 情绪承接
  issue_framing: '#fa8c16',           // 橙色 - 事实对齐
  option_offering: '#52c41a',         // 绿色 - 选项呈现
  boundary_escalation: '#722ed1',     // 紫色 - 边界管理
  closure_documentation: '#8c8c8c'    // 灰色 - 结束记录
};

// ==================== 评估标准 ====================

export interface EvaluationStandard {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ==================== 评估环节 ====================

export interface EvaluationSection {
  id: string;
  standard_id: string;
  section_name: string;
  section_type: SectionType;
  section_weight: number;  // 0-1
  order_index: number;
  created_at: string;
  
  // 评估系统终极改造 - 新增字段
  referenced_messages?: string[];    // 引用的关键信息ID列表（仅info_delivery）
  evaluation_mode?: 'overall' | 'individual';  // 评估方式（仅info_delivery）
  referenced_objections?: string[];  // 引用的异议ID列表（仅objection_handling）
}

// ==================== 评分要点 ====================

export interface EvaluationScoringPoint {
  id: string;
  section_id: string;
  point_name: string;
  point_description?: string;
  point_weight: number;  // 0-1
  order_index: number;
  created_at: string;
}

// ==================== 包含评分要点的完整环节 ====================

export interface EvaluationSectionWithPoints extends EvaluationSection {
  scoring_points: EvaluationScoringPoint[];
}

// ==================== 包含所有环节的完整标准 ====================

export interface EvaluationStandardWithSections extends EvaluationStandard {
  sections: EvaluationSectionWithPoints[];
}

// ==================== 创建/更新请求 ====================

export interface EvaluationSectionCreateRequest {
  section_name: string;
  section_type: SectionType;
  section_weight: number;
  order_index: number;
  
  // 评估系统终极改造 - 新增字段
  referenced_messages?: string[];    // 引用的关键信息ID列表
  evaluation_mode?: 'overall' | 'individual';  // 评估方式
  referenced_objections?: string[];  // 引用的异议ID列表
}

export interface EvaluationSectionUpdateRequest {
  section_name?: string;
  section_type?: SectionType;
  section_weight?: number;
  order_index?: number;
  
  // 评估系统终极改造 - 新增字段
  referenced_messages?: string[];    // 引用的关键信息ID列表
  evaluation_mode?: 'overall' | 'individual';  // 评估方式
  referenced_objections?: string[];  // 引用的异议ID列表
}

export interface ScoringPointCreateRequest {
  point_name: string;
  point_description?: string;
  point_weight: number;
  order_index: number;
}

export interface ScoringPointUpdateRequest {
  point_name?: string;
  point_description?: string;
  point_weight?: number;
  order_index?: number;
}

// ==================== 权重校验结果 ====================

export interface WeightValidationResult {
  valid: boolean;
  totalWeight: number;
  message?: string;
}

// ==================== 评估执行相关 ====================

// 传递状态
export type DeliveryStatus = '完整传达' | '不完整传达' | '错误传达' | '未传达';

// 单条信息的评估详情
export interface MessageEvaluationDetail {
  message_id: string;
  message_content: string;
  delivery_status: DeliveryStatus;
  actual_content?: string;
  issue_description?: string;
  scoring_points_met: {
    point_id: string;
    point_name: string;
    score: number;                 // 具体分数（0-100）
    grade: '极差' | '较差' | '一般' | '较好' | '极好';  // 档位
    point_weight: number;
    comment?: string;              // 评分说明
    // 向后兼容：保留旧字段
    is_met?: boolean;              // @deprecated 使用score和grade替代
  }[];
  message_score: number;  // 0-1
}

// 单个环节的评估结果
export interface SectionEvaluationResult {
  section_id: string;
  section_name: string;
  section_type: SectionType;
  section_weight: number;
  
  // 对于信息传递和异议处理环节
  message_details?: MessageEvaluationDetail[];
  
  // 对于其他环节
  scoring_points_met?: {
    point_id: string;
    point_name: string;
    score: number;                 // 具体分数（0-100）
    grade: '极差' | '较差' | '一般' | '较好' | '极好';  // 档位
    point_weight: number;
    comment?: string;              // 评分说明
    // 向后兼容：保留旧字段
    is_met?: boolean;              // @deprecated 使用score和grade替代
  }[];
  
  section_score: number;  // 0-1
  comprehensive_review?: string;
  strengths?: string[];
  improvements?: string[];
}

// 信息传递评估结果
export interface InfoDeliveryEvaluation {
  sections: SectionEvaluationResult[];
  overall_summary: string;  // 【新增】小节简报
  total_weight: number;
  weighted_score: number;
}

// 异议处理评估结果
export interface ObjectionHandlingEvaluation {
  sections: SectionEvaluationResult[];
  overall_summary: string;  // 【新增】小节简报
  total_weight: number;
  weighted_score: number;
}

// 其他环节评估结果
export interface GeneralEvaluation {
  sections: SectionEvaluationResult[];
  total_weight: number;
  weighted_score: number;
}

// 总体简要报告
export interface OverallSummary {
  strengths: string[];      // 优势表现，最多3个
  improvements: string[];   // 改进建议，最多3个
}

// 最终评估报告
export interface FinalEvaluationReport {
  evaluation_id: string;
  conversation_id: string;
  standard_id: string;
  standard_name: string;
  
  info_delivery: InfoDeliveryEvaluation;
  objection_handling: ObjectionHandlingEvaluation;
  general: GeneralEvaluation;
  
  overall_summary: OverallSummary;  // 【新增】总体简要报告
  
  total_score: number;  // 0-100
  
  model_used: string;
  evaluated_at: string;
  conversation_history: string;
}

// ==================== API响应类型 ====================

export interface ApiResponse<T> {
  data: T;
  message: string;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

// ==================== 评估执行请求 ====================

export interface EvaluationExecuteRequest {
  conversationId: string;
  standardId: string;
  model?: string;
}

