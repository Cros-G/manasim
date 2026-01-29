/**
 * Eval 系统变量定义
 * 
 * 🔴 重要：这个文件定义了所有 Grader 和 Diagnoser 模板中可用的变量
 * 前端和后端都使用这些定义，确保一致性
 */

// ============================================================================
// 变量定义类型
// ============================================================================

export interface VariableDefinition {
  name: string;       // 变量名（不含 {{}}）
  display: string;    // 显示名（含 {{}}）
  desc: string;       // 描述
  example?: string;   // 示例值
}

// ============================================================================
// 对话级 Grader 变量
// ============================================================================

export const CONVERSATION_GRADER_VARIABLES: VariableDefinition[] = [
  { name: 'scenario_title', display: '{{scenario_title}}', desc: '场景标题', example: '项目进度沟通' },
  { name: 'scenario_background', display: '{{scenario_background}}', desc: '场景背景描述', example: '你是一名项目经理...' },
  { name: 'learner_goal', display: '{{learner_goal}}', desc: '学员目标', example: '帮助下属理清思路' },
  { name: 'key_points', display: '{{key_points}}', desc: '考点/关键点', example: '倾听、引导、反馈' },
  { name: 'partner_name', display: '{{partner_name}}', desc: 'AI 下属姓名', example: '小王' },
  { name: 'partner_bio', display: '{{partner_bio}}', desc: 'AI 下属人设介绍', example: '性格内向...' },
  { name: 'first_line', display: '{{first_line}}', desc: 'AI 下属开场白', example: '领导，您找我？' },
  { name: 'hidden_info', display: '{{hidden_info}}', desc: 'AI 下属隐藏信息', example: '实际上他最近家里有事...' },
  { name: 'dialog_history', display: '{{dialog_history}}', desc: '完整对话历史', example: '领导: ...\n下属: ...' },
  { name: 'turn_count', display: '{{turn_count}}', desc: '实际对话轮数', example: '8' },
  { name: 'final_tmi_state', display: '{{final_tmi_state}}', desc: '最终 TMI 状态 (JSON)', example: '{"trust": 4, "mindset": 3, "interest": 5}' },
  { name: 'numeric_tmi_definition', display: '{{numeric_tmi_definition}}', desc: '数值式 TMI 定义 (JSON)', example: '...' },
  { name: 'simulator_name', display: '{{simulator_name}}', desc: 'Simulator 名称', example: '沉默寡言型' },
];

// ============================================================================
// 节点级 Grader 变量
// ============================================================================

export const NODE_GRADER_VARIABLES: VariableDefinition[] = [
  { name: 'node_type', display: '{{node_type}}', desc: '节点类型', example: 'subordinate_response' },
  { name: 'turn_number', display: '{{turn_number}}', desc: '当前轮次', example: '3' },
  { name: 'llm_system_prompt', display: '{{llm_system_prompt}}', desc: 'LLM 系统提示词', example: '你是一个AI下属...' },
  { name: 'llm_user_message', display: '{{llm_user_message}}', desc: 'LLM 用户输入', example: '领导说的话...' },
  { name: 'llm_output', display: '{{llm_output}}', desc: 'LLM 输出内容', example: 'AI 下属的回复...' },
  { name: 'dialog_history', display: '{{dialog_history}}', desc: '截至当前的对话历史', example: '领导: ...\n下属: ...' },
  { name: 'current_user_message', display: '{{current_user_message}}', desc: '当前轮次用户消息', example: '领导最新说的话' },
  { name: 'scenario_title', display: '{{scenario_title}}', desc: '场景标题', example: '项目进度沟通' },
  { name: 'scenario_background', display: '{{scenario_background}}', desc: '场景背景描述', example: '你是一名项目经理...' },
];

// ============================================================================
// 评估级 Grader 变量
// ============================================================================

export const EVALUATION_GRADER_VARIABLES: VariableDefinition[] = [
  { name: 'scenario_title', display: '{{scenario_title}}', desc: '场景标题', example: '项目进度沟通' },
  { name: 'scenario_background', display: '{{scenario_background}}', desc: '场景背景描述', example: '你是一名项目经理...' },
  { name: 'background_thirdperson', display: '{{background_thirdperson}}', desc: '场景背景（第三人称）', example: '学员是一名项目经理...' },
  { name: 'learner_goal', display: '{{learner_goal}}', desc: '学员目标', example: '帮助下属理清思路' },
  { name: 'key_strategies', display: '{{key_strategies}}', desc: '关键策略', example: '先倾听再引导' },
  { name: 'key_points', display: '{{key_points}}', desc: '考点/关键点', example: '倾听、引导、反馈' },
  { name: 'ai_partner_intro', display: '{{ai_partner_intro}}', desc: 'AI 陪练介绍', example: '小王，性格内向...' },
  { name: 'dialog_history', display: '{{dialog_history}}', desc: '完整对话历史', example: '学员: ...\nAI: ...' },
  { name: 'sub_capabilities_with_criteria', display: '{{sub_capabilities_with_criteria}}', desc: '子能力及评分标准', example: '### 子能力1: 倾听...' },
  { name: 'partner_name', display: '{{partner_name}}', desc: 'AI 下属姓名', example: '小王' },
  { name: 'partner_bio', display: '{{partner_bio}}', desc: 'AI 下属人设', example: '性格内向...' },
  { name: 'hidden_info', display: '{{hidden_info}}', desc: 'AI 下属隐藏信息', example: '实际上他最近...' },
  // 评估结果相关
  { name: 'evaluation_analysis_result', display: '{{evaluation_analysis_result}}', desc: '能力分析结果 (JSON)', example: '{"sub_capabilities": [...]}' },
  { name: 'evaluation_outcome_result', display: '{{evaluation_outcome_result}}', desc: '可能结果预测', example: '该员工可能会...' },
];

// ============================================================================
// Diagnoser 变量 - 对话诊断器
// ============================================================================

export const DIAGNOSER_CONVERSATION_VARIABLES: VariableDefinition[] = [
  { name: 'scenario_title', display: '{{scenario_title}}', desc: '场景标题', example: '项目进度沟通' },
  { name: 'scenario_background', display: '{{scenario_background}}', desc: '场景背景', example: '你是一名项目经理...' },
  { name: 'scenario_goal', display: '{{scenario_goal}}', desc: '场景目标', example: '帮助下属理清思路' },
  { name: 'scenario_key_points', display: '{{scenario_key_points}}', desc: '考点/关键点', example: '倾听、引导、反馈' },
  { name: 'partner_bio', display: '{{partner_bio}}', desc: 'AI 下属人设', example: '性格内向...' },
  { name: 'tmi_mode', display: '{{tmi_mode}}', desc: 'TMI 模式', example: '数值式 TMI' },
  { name: 'simulator_name', display: '{{simulator_name}}', desc: 'Simulator 名称', example: '沉默寡言型' },
  { name: 'dialog_history', display: '{{dialog_history}}', desc: '完整对话历史', example: '【领导】: ...\n【AI下属】: ...' },
  { name: 'tmi_trajectory', display: '{{tmi_trajectory}}', desc: 'TMI 变化轨迹', example: '轮次1: T=3 M=2 I=4...' },
  { name: 'key_node_outputs', display: '{{key_node_outputs}}', desc: '关键节点输出', example: '意图分类: ...\n信息提取: ...' },
  { name: 'grader_info', display: '{{grader_info}}', desc: 'Grader 评分信息', example: '- Grader: 话题控制\n- 评分: 3/5...' },
  { name: 'node_grade_info', display: '{{node_grade_info}}', desc: '节点级低分信息', example: '- 意图分类: 2分 - 判断错误' },
];

// ============================================================================
// Diagnoser 变量 - 能力分析诊断器
// ============================================================================

export const DIAGNOSER_ANALYSIS_VARIABLES: VariableDefinition[] = [
  ...DIAGNOSER_CONVERSATION_VARIABLES,
  { name: 'analysis_result', display: '{{analysis_result}}', desc: '能力分析结果', example: '{"sub_capabilities": [...]}' },
  { name: 'outcome_result', display: '{{outcome_result}}', desc: '可能结果预测', example: '该员工可能会...' },
  { name: 'sub_capabilities', display: '{{sub_capabilities}}', desc: '关联的子能力名称', example: '倾听、引导、反馈' },
];

// ============================================================================
// Diagnoser 变量 - 场景诊断器
// ============================================================================

export const DIAGNOSER_SCENARIO_VARIABLES: VariableDefinition[] = [
  { name: 'scenario_title', display: '{{scenario_title}}', desc: '场景标题', example: '项目进度沟通' },
  { name: 'scenario_background', display: '{{scenario_background}}', desc: '场景背景', example: '你是一名项目经理...' },
  { name: 'scenario_goal', display: '{{scenario_goal}}', desc: '场景目标', example: '帮助下属理清思路' },
  { name: 'scenario_key_points', display: '{{scenario_key_points}}', desc: '考点/关键点', example: '倾听、引导、反馈' },
  { name: 'partner_bio', display: '{{partner_bio}}', desc: 'AI 下属人设', example: '性格内向...' },
  { name: 'tmi_mode', display: '{{tmi_mode}}', desc: 'TMI 模式', example: '数值式 TMI' },
  { name: 'first_line', display: '{{first_line}}', desc: '开场白', example: '领导，您找我？' },
  { name: 'trial_count', display: '{{trial_count}}', desc: 'Trial 总数', example: '10' },
  { name: 'avg_score', display: '{{avg_score}}', desc: '平均分', example: '3.75' },
  { name: 'success_rate', display: '{{success_rate}}', desc: '成功率', example: '70%（7/10 无低分）' },
  { name: 'trial_summaries', display: '{{trial_summaries}}', desc: 'Trial 摘要', example: 'Trial #1 (completed): 话题控制:4, ...' },
  { name: 'common_issues', display: '{{common_issues}}', desc: '常见问题', example: '[话题控制] 未能将话题引回...' },
];

// ============================================================================
// 按类型获取变量的工具函数
// ============================================================================

export type GraderType = 'conversation' | 'llm_node' | 'evaluation';
export type DiagnoserType = 'conversation' | 'analysis' | 'outcome' | 'scenario';

export function getGraderVariables(graderType: GraderType): VariableDefinition[] {
  switch (graderType) {
    case 'conversation':
      return CONVERSATION_GRADER_VARIABLES;
    case 'llm_node':
      return NODE_GRADER_VARIABLES;
    case 'evaluation':
      return EVALUATION_GRADER_VARIABLES;
    default:
      return CONVERSATION_GRADER_VARIABLES;
  }
}

export function getDiagnoserVariables(diagnoserType: DiagnoserType): VariableDefinition[] {
  switch (diagnoserType) {
    case 'conversation':
      return DIAGNOSER_CONVERSATION_VARIABLES;
    case 'analysis':
    case 'outcome':
      return DIAGNOSER_ANALYSIS_VARIABLES;
    case 'scenario':
      return DIAGNOSER_SCENARIO_VARIABLES;
    default:
      return DIAGNOSER_CONVERSATION_VARIABLES;
  }
}

// ============================================================================
// 验证模板中的变量是否都能被渲染
// ============================================================================

export function validateTemplate(
  template: string, 
  availableVariables: VariableDefinition[]
): { valid: boolean; unknownVariables: string[]; usedVariables: string[] } {
  // 提取模板中的所有 {{xxx}} 变量
  const regex = /\{\{(\w+)\}\}/g;
  const usedVariables: string[] = [];
  const unknownVariables: string[] = [];
  
  let match;
  while ((match = regex.exec(template)) !== null) {
    const varName = match[1];
    if (varName && !usedVariables.includes(varName)) {
      usedVariables.push(varName);
    }
    
    // 检查是否在可用变量列表中
    if (varName) {
      const isKnown = availableVariables.some(v => v.name === varName);
      if (!isKnown && !unknownVariables.includes(varName)) {
        unknownVariables.push(varName);
      }
    }
  }
  
  return {
    valid: unknownVariables.length === 0,
    unknownVariables,
    usedVariables
  };
}

