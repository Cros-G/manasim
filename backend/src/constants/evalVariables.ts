/**
 * Eval 系统变量定义 - 后端唯一可信来源（Single Source of Truth）
 * 
 * ⚠️ 重要：此文件是变量定义的唯一来源
 * 
 * 当添加/修改变量时，必须同时更新：
 * 1. 变量定义（本文件）
 * 2. 后端实际传递的变量（相关 Service 文件）
 * 
 * 前端应该从 API 获取变量定义，而不是维护自己的副本
 */

// ============================================================================
// 变量定义类型
// ============================================================================

export interface VariableDefinition {
  name: string;       // 变量名（不含 {{}}）
  label: string;      // 中文标签
  desc?: string;      // 详细描述（可选）
  source?: string;    // 数据来源说明（可选，用于调试）
}

export interface VariableGroup {
  category: string;   // 分类名称
  variables: VariableDefinition[];
}

// ============================================================================
// 对话级 Grader 变量
// 数据来源：manasimEvalRunnerService.prepareGraderVariables
// ============================================================================

export const CONVERSATION_GRADER_VARIABLES: VariableGroup[] = [
  {
    category: '场景信息',
    variables: [
      { name: 'scenario_title', label: '场景标题', source: 'scenario.task_title' },
      { name: 'scenario_background', label: '场景背景', source: 'scenario.background' },
      { name: 'background_thirdperson', label: '场景背景（第三人称）', source: 'scenario.background_thirdperson' },
      { name: 'learner_goal', label: '学员目标', source: 'scenario.learner_goal' },
      { name: 'key_points', label: '考点/关键点', source: 'scenario.key_points' },
    ]
  },
  {
    category: '角色信息',
    variables: [
      { name: 'partner_name', label: 'AI 下属姓名', source: 'partner.name' },
      { name: 'partner_bio', label: 'AI 下属人设', source: 'partner.bio' },
      { name: 'bio', label: 'AI 下属人设（别名）', source: '与 partner_bio 相同' },
      { name: 'first_line', label: '开场白', source: 'partner.first_line' },
      { name: 'hidden_info', label: '隐藏信息', source: 'partner.hidden_info' },
      { name: 'name', label: '角色姓名', source: 'partner.name' },
      { name: 'age', label: '角色年龄', source: 'partner.age' },
      { name: 'position', label: '角色职位', source: 'partner.position' },
      { name: 'career_length', label: '从业年限', source: 'partner.career_length' },
      { name: 'tenure', label: '任期', source: 'partner.tenure' },
    ]
  },
  {
    category: '对话数据',
    variables: [
      { name: 'dialog_history', label: '完整对话历史', source: '格式化的消息记录' },
      { name: 'turn_count', label: '对话轮数', source: 'messages.length / 2' },
      { name: 'final_tmi_state', label: '最终 TMI 状态', source: 'lastAssistantMsg.cognitive_state' },
      { name: 'numeric_tmi_definition', label: '数值式 TMI 定义', source: 'scenario.numeric_tmi_definition' },
    ]
  },
  {
    category: '其他',
    variables: [
      { name: 'simulator_name', label: 'Simulator 名称', source: 'simulator.name' },
    ]
  }
];

// ============================================================================
// 节点级 Grader 变量
// 数据来源：manasimEvalRunnerService.runSingleNodeGrader
// ============================================================================

export const NODE_GRADER_VARIABLES: VariableGroup[] = [
  {
    category: 'LLM 调用信息',
    variables: [
      { name: 'node_type', label: '节点类型', source: 'llmCall.node_type' },
      { name: 'turn_number', label: '当前轮次', source: 'llmCall.turn_number' },
      { name: 'llm_system_prompt', label: 'LLM 系统提示词（推荐）', source: 'llmCall.system_prompt' },
      { name: 'system_prompt', label: 'LLM 系统提示词（别名）', source: '与 llm_system_prompt 相同' },
      { name: 'llm_user_message', label: 'LLM 用户输入（推荐）', source: 'llmCall.user_message' },
      { name: 'user_message', label: 'LLM 用户输入（别名）', source: '与 llm_user_message 相同' },
      { name: 'llm_output', label: 'LLM 输出内容', source: 'llmCall.llm_output' },
    ]
  },
  {
    category: '对话上下文',
    variables: [
      { name: 'dialog_history', label: '截至当前 AI 下属回复之前的对话历史', source: 'messages[0:2*turn]（包含开场白和领导当前发言）' },
      { name: 'current_leader_message', label: '当前轮领导说的话', source: 'messages[2*turn-1]（在 AI 下属回复之前）' },
      { name: 'current_assistant_message', label: '当前轮 AI 下属说的话', source: 'messages[2*turn]（被评估的核心内容）' },
    ]
  },
  {
    category: '场景信息',
    variables: [
      { name: 'scenario_title', label: '场景标题', source: 'scenario.task_title' },
      { name: 'scenario_background', label: '场景背景（给学员）', source: 'scenario.background' },
      { name: 'background_thirdperson', label: '场景背景（给AI）', source: 'scenario.background_thirdperson' },
      { name: 'learner_goal', label: '学员目标', source: 'scenario.learner_goal' },
      { name: 'key_points', label: '考点', source: 'scenario.key_points' },
    ]
  },
  {
    category: '角色信息',
    variables: [
      { name: 'partner_name', label: 'AI 下属姓名', source: 'partner.name' },
      { name: 'partner_bio', label: 'AI 下属人设', source: 'partner.bio' },
      { name: 'bio', label: 'AI 下属人设（别名）', source: '与 partner_bio 相同' },
      { name: 'first_line', label: '开场白', source: 'partner.first_line' },
      { name: 'hidden_info', label: '隐藏信息', source: 'partner.hidden_info' },
      { name: 'name', label: '角色姓名', source: 'partner.name' },
      { name: 'age', label: '角色年龄', source: 'partner.age' },
      { name: 'position', label: '角色职位', source: 'partner.position' },
      { name: 'career_length', label: '从业年限', source: 'partner.career_length' },
      { name: 'tenure', label: '任期', source: 'partner.tenure' },
    ]
  }
];

// ============================================================================
// 评估级 Grader 变量
// 数据来源：manasimEvaluationService.generateEvaluationForEval
// ============================================================================

export const EVALUATION_GRADER_VARIABLES: VariableGroup[] = [
  {
    category: '场景信息',
    variables: [
      { name: 'scenario_title', label: '场景标题', source: 'scenario.task_title' },
      { name: 'scenario_background', label: '场景背景（学员视角）', source: 'scenario.background' },
      { name: 'background_thirdperson', label: '场景背景（第三人称）', source: 'scenario.background_thirdperson' },
      { name: 'learner_goal', label: '学员目标', source: 'scenario.learner_goal' },
      { name: 'key_strategies', label: '关键策略', source: 'scenario.key_strategies' },
      { name: 'key_points', label: '考点', source: 'scenario.key_points' },
    ]
  },
  {
    category: '角色信息',
    variables: [
      { name: 'ai_partner_intro', label: 'AI 陪练介绍', source: 'scenario.ai_partner_intro' },
      { name: 'partner_name', label: 'AI 下属姓名', source: 'partner.name' },
      { name: 'partner_bio', label: 'AI 下属人设', source: 'partner.bio' },
      { name: 'hidden_info', label: '隐藏信息', source: 'partner.hidden_info' },
      { name: 'name', label: '角色姓名', source: 'partner.name' },
      { name: 'age', label: '角色年龄', source: 'partner.age' },
      { name: 'position', label: '角色职位', source: 'partner.position' },
      { name: 'career_length', label: '从业年限', source: 'partner.career_length' },
      { name: 'tenure', label: '任期', source: 'partner.tenure' },
    ]
  },
  {
    category: '对话数据',
    variables: [
      { name: 'dialog_history', label: '完整对话历史', source: '格式化的消息记录' },
      { name: 'sub_capabilities_with_criteria', label: '子能力及评分标准', source: '关联子能力的格式化信息' },
    ]
  },
  {
    category: '评估结果',
    variables: [
      { name: 'evaluation_analysis_output', label: '能力分析输出（推荐）', source: 'LLM生成的能力分析' },
      { name: 'evaluation_analysis_result', label: '能力分析输出（别名）', source: '与 evaluation_analysis_output 相同' },
      { name: 'evaluation_outcome_output', label: '可能结果输出（推荐）', source: 'LLM生成的可能结果' },
      { name: 'evaluation_outcome_result', label: '可能结果输出（别名）', source: '与 evaluation_outcome_output 相同' },
    ]
  }
];

// ============================================================================
// Diagnoser 变量 - 对话诊断器
// 数据来源：manasimEvalDiagnosisService.collectDiagnosisVariables
// ============================================================================

export const DIAGNOSER_CONVERSATION_VARIABLES: VariableGroup[] = [
  {
    category: '场景设定',
    variables: [
      { name: 'scenario_title', label: '场景标题', source: 'task.scenario.title' },
      { name: 'tmi_mode', label: 'TMI 模式', source: 'task.scenario.tmi_mode' },
      { name: 'scenario_background', label: '场景背景（给学员）', source: 'task.scenario.background' },
      { name: 'background_thirdperson', label: '场景背景（给AI）', source: 'scenario.background_thirdperson' },
      { name: 'scenario_goal', label: '学习目标', source: 'task.scenario.goal' },
      { name: 'scenario_key_points', label: '考点', source: 'task.scenario.key_points' },
      { name: 'partner_bio', label: 'AI 下属角色简介', source: 'task.scenario.partner_bio' },
    ]
  },
  {
    category: 'AI 下属详情',
    variables: [
      { name: 'partner_name', label: '下属姓名', source: 'partner.name' },
      { name: 'partner_position', label: '下属职位', source: 'partner.position' },
      { name: 'partner_bio_detail', label: '角色说明（bio）', source: 'partner.bio' },
      { name: 'first_line', label: '开场白', source: 'scenario.first_line' },
      { name: 'tmi_definition', label: 'TMI 定义', source: 'scenario.numeric_tmi_definition 解析' },
    ]
  },
  {
    category: '对话数据',
    variables: [
      { name: 'simulator_name', label: 'Simulator 名称', source: 'task.simulator.name' },
      { name: 'dialog_history', label: '完整对话历史', source: 'trialData.messages 格式化' },
      { name: 'tmi_trajectory', label: 'TMI 变化轨迹', source: '从LLM调用或消息中提取' },
    ]
  },
  {
    category: '评分信息',
    variables: [
      { name: 'grader_info', label: 'Grader 评分信息', source: 'trialData.grades' },
      { name: 'node_grade_info', label: '节点级低分信息', source: 'trialData.node_grades 筛选' },
    ]
  }
];

// ============================================================================
// Diagnoser 变量 - 能力分析诊断器
// ============================================================================

export const DIAGNOSER_ANALYSIS_VARIABLES: VariableGroup[] = [
  ...DIAGNOSER_CONVERSATION_VARIABLES,
  {
    category: '评估结果',
    variables: [
      { name: 'analysis_result', label: '能力分析结果', source: 'trialData.evaluation_analysis_result' },
      { name: 'outcome_result', label: '可能结果预测', source: 'trialData.evaluation_outcome_result' },
      { name: 'sub_capabilities', label: '关联的子能力', source: '数据库查询' },
    ]
  }
];

// ============================================================================
// Diagnoser 变量 - 场景诊断器
// ============================================================================

export const DIAGNOSER_SCENARIO_VARIABLES: VariableGroup[] = [
  {
    category: '场景设定',
    variables: [
      { name: 'scenario_title', label: '场景标题', source: 'scenario.task_title' },
      { name: 'tmi_mode', label: 'TMI 模式', source: 'scenario.tmi_mode' },
      { name: 'scenario_background', label: '场景背景（给学员看）', source: 'scenario.background' },
      { name: 'background_thirdperson', label: '场景背景（给 AI 看）', source: 'scenario.background_thirdperson' },
      { name: 'scenario_goal', label: '学习目标', source: 'scenario.learner_goal' },
      { name: 'scenario_key_points', label: '考点/考核要点', source: 'scenario.key_points' },
      { name: 'partner_bio', label: 'AI 下属角色简介', source: 'scenario.ai_partner_intro' },
      { name: 'first_line', label: '开场白', source: 'scenario.first_line' },
    ]
  },
  {
    category: 'Trial 统计数据',
    variables: [
      { name: 'trial_count', label: '执行次数', source: '统计计算' },
      { name: 'avg_score', label: '平均得分', source: '统计计算' },
      { name: 'success_rate', label: '成功率', source: '统计计算' },
      { name: 'trial_summaries', label: 'Trial 问题详情', source: '每个 Trial 的具体扣分理由（核心素材）' },
      { name: 'common_issues', label: '所有问题汇总', source: '跨 Trial 的问题列表（用于发现模式）' },
    ]
  }
];

// ============================================================================
// 按类型获取变量
// ============================================================================

export type GraderType = 'conversation' | 'llm_node' | 'evaluation';
export type DiagnoserType = 'conversation' | 'analysis' | 'outcome' | 'scenario';

export function getGraderVariables(type: GraderType): VariableGroup[] {
  switch (type) {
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

export function getDiagnoserVariables(type: DiagnoserType): VariableGroup[] {
  switch (type) {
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
// 变量验证函数
// ============================================================================

/**
 * 验证模板中使用的变量是否都在已知变量列表中
 */
export function validateTemplate(
  template: string,
  availableGroups: VariableGroup[]
): { valid: boolean; unknownVariables: string[]; usedVariables: string[] } {
  const regex = /\{\{(\w+)\}\}/g;
  const knownNames = new Set<string>();
  availableGroups.forEach(g => g.variables.forEach(v => knownNames.add(v.name)));

  const used: string[] = [];
  const unknown: string[] = [];
  
  let match;
  while ((match = regex.exec(template)) !== null) {
    const varName = match[1];
    if (varName && !used.includes(varName)) {
      used.push(varName);
      if (!knownNames.has(varName) && !unknown.includes(varName)) {
        unknown.push(varName);
      }
    }
  }
  
  return {
    valid: unknown.length === 0,
    unknownVariables: unknown,
    usedVariables: used
  };
}

// ============================================================================
// 获取所有变量（用于 API）
// ============================================================================

export function getAllVariables() {
  return {
    graders: {
      conversation: CONVERSATION_GRADER_VARIABLES,
      llm_node: NODE_GRADER_VARIABLES,
      evaluation: EVALUATION_GRADER_VARIABLES
    },
    diagnosers: {
      conversation: DIAGNOSER_CONVERSATION_VARIABLES,
      analysis: DIAGNOSER_ANALYSIS_VARIABLES,
      scenario: DIAGNOSER_SCENARIO_VARIABLES
    }
  };
}
