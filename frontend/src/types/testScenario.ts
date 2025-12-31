// 测试场景（残局）相关类型定义

export interface TestScenario {
  id: string;
  name: string;
  description: string;
  tags: string[];
  
  // 快照信息
  conversation_snapshot: ConversationSnapshot;
  
  // 快速检索字段
  source_conversation_id?: string;
  scene_id?: string;
  scene_name: string;
  message_count: number;
  last_message_role: 'user' | 'assistant';
  last_message_preview: string;
  
  // 模型配置
  conversation_model: string;
  psychological_model: string;
  
  // 元数据
  created_at: string;
  created_by?: string;
  last_used_at?: string;
  use_count: number;
}

export interface ConversationSnapshot {
  conversation_id: string;
  conversation_name: string;
  conversation_status: 'active' | 'completed';
  
  scene: any;  // Scene类型
  role?: any;  // Role类型
  
  messages: any[];  // Message类型
  
  current_psychological_state: any;
  current_progress_status?: any;
  
  system_prompt_snapshot: PromptSnapshot;
  persona_prompt_snapshot: PromptSnapshot;
  
  conversation_model: string;
  psychological_model: string;
  
  ui_state: UIStateSnapshot;
  
  snapshot_at: string;
  message_count: number;
  last_message_role: 'user' | 'assistant';
  last_message_preview: string;
}

export interface PromptSnapshot {
  prompt_id: string;
  prompt_name: string;
  template: string;
  rendered_content: string;
}

export interface UIStateSnapshot {
  can_evaluate: boolean;
  conversation_ending_triggered: boolean;
  show_conversation_ending: boolean;
  input_disabled: boolean;
}

export interface TestScenarioCreateRequest {
  conversation_id: string;
  name: string;
  description: string;
  tags: string[];
  ui_state?: UIStateSnapshot;
}

export interface TestScenarioUpdateRequest {
  name?: string;
  description?: string;
  tags?: string[];
}

export interface LoadScenarioResponse {
  new_conversation_id: string;
  scenario_name: string;
  snapshot: ConversationSnapshot;
}

// 预定义标签
export const PREDEFINED_TAGS = [
  '开场场景',
  '探询场景',
  '方案呈现',
  '异议处理',
  '缔结场景',
  '复杂场景',
  '典型案例'
] as const;

export type PredefinedTag = typeof PREDEFINED_TAGS[number];







