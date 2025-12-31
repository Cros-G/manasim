// 场景相关类型定义
// 评估系统终极改造

// ============================================================================
// 关键信息（新结构，支持语义点）
// ============================================================================

export interface KeyMessage {
  id: string;                    // 唯一ID
  content: string;               // 关键信息内容
  semanticPoints: string[];      // 语义点数组（仅用于评估）
}

// ============================================================================
// 异议Q&A（新结构，支持语义点）
// ============================================================================

export interface ObjectionQA {
  id: string;                    // 唯一ID
  question: string;              // 异议问题
  answer: string;                // 建议回答
  answerSemanticPoints: string[]; // 答案的语义点数组（仅用于评估）
}

// 异议Q&A（旧结构，保留向后兼容）
export interface ObjectionQAPair {
  question: string;
  answer: string;
}

// ============================================================================
// 评估标准配置（场景独立的评估标准）
// ============================================================================

export interface EvaluationStandardConfig {
  standard_id: string;                      // 评估标准ID
  standard_name: string;                    // 评估标准名称
  sections: EvaluationSectionConfig[];      // 评估环节配置
}

// 评估环节配置（包含引用和评估方式）
export interface EvaluationSectionConfig {
  section_id: string;
  section_name: string;
  section_type: 
    // 经典版
    | 'opening' | 'probing' | 'info_delivery' | 'objection_handling' | 'closing' | 'other'
    // H版
    | 'emotional_containment' | 'issue_framing' | 'option_offering' | 'boundary_escalation' | 'closure_documentation';
  section_weight: number;
  order_index: number;
  
  // 新增字段
  referenced_messages?: string[];           // 引用的关键信息ID列表（info_delivery / issue_framing / option_offering）
  evaluation_mode?: 'overall' | 'individual';  // 评估方式
  referenced_objections?: string[];         // 引用的异议ID列表（objection_handling / boundary_escalation）
  
  scoring_points: ScoringPointConfig[];     // 评分要点
}

// 评分要点配置
export interface ScoringPointConfig {
  point_id: string;
  point_name: string;
  point_description: string;
  point_weight: number;
  order_index: number;
}

// ============================================================================
// 评估方式类型
// ============================================================================

export type EvaluationMode = 'overall' | 'individual';



