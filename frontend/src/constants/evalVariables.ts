/**
 * Eval 系统变量定义 - 前端版本
 * 
 * ⚠️ 重要：此文件必须与后端保持同步！
 * 后端定义在：backend/src/constants/evalVariables.ts
 * 
 * 参照 ManaSim 提示词管理的设计：
 * - 变量按类别分组
 * - 每个变量有中文标签
 * - 支持已使用变量高亮
 */

// ============================================================================
// 变量定义类型
// ============================================================================

export interface VariableDefinition {
  name: string;       // 变量名（不含 {{}}）
  label: string;      // 中文标签
  desc?: string;      // 详细描述（可选）
}

export interface VariableGroup {
  category: string;   // 分类名称
  variables: VariableDefinition[];
}

// ============================================================================
// 对话级 Grader 变量（按分类组织）
// ============================================================================

export const CONVERSATION_GRADER_VARIABLE_GROUPS: VariableGroup[] = [
  {
    category: '场景信息',
    variables: [
      { name: 'scenario_title', label: '场景标题' },
      { name: 'scenario_background', label: '场景背景' },
      { name: 'background_thirdperson', label: '场景背景（第三人称）' },
      { name: 'learner_goal', label: '学员目标' },
      { name: 'key_points', label: '考点/关键点' },
    ]
  },
  {
    category: '角色信息',
    variables: [
      { name: 'partner_name', label: 'AI 下属姓名' },
      { name: 'partner_bio', label: 'AI 下属人设' },
      { name: 'bio', label: 'AI 下属人设（别名）' },
      { name: 'first_line', label: '开场白' },
      { name: 'hidden_info', label: '隐藏信息' },
      { name: 'name', label: '角色姓名' },
      { name: 'age', label: '角色年龄' },
      { name: 'position', label: '角色职位' },
      { name: 'career_length', label: '从业年限' },
      { name: 'tenure', label: '任期' },
    ]
  },
  {
    category: '对话数据',
    variables: [
      { name: 'dialog_history', label: '完整对话历史' },
      { name: 'turn_count', label: '对话轮数' },
      { name: 'final_tmi_state', label: '最终 TMI 状态' },
      { name: 'numeric_tmi_definition', label: '数值式 TMI 定义' },
    ]
  },
  {
    category: '其他',
    variables: [
      { name: 'simulator_name', label: 'Simulator 名称' },
    ]
  }
];

// ============================================================================
// 节点级 Grader 变量（按分类组织）
// ============================================================================

export const NODE_GRADER_VARIABLE_GROUPS: VariableGroup[] = [
  {
    category: 'LLM 调用信息',
    variables: [
      { name: 'node_type', label: '节点类型' },
      { name: 'turn_number', label: '当前轮次' },
      { name: 'llm_system_prompt', label: 'LLM 系统提示词（推荐）' },
      { name: 'system_prompt', label: 'LLM 系统提示词（别名）' },
      { name: 'llm_user_message', label: 'LLM 用户输入（推荐）' },
      { name: 'user_message', label: 'LLM 用户输入（别名）' },
      { name: 'llm_output', label: 'LLM 输出内容' },
    ]
  },
  {
    category: '对话上下文',
    variables: [
      { name: 'dialog_history', label: '截至当前 AI 下属回复之前的对话历史', desc: '包含开场白和领导当前发言' },
      { name: 'current_leader_message', label: '当前轮领导说的话', desc: '在 AI 下属回复之前' },
      { name: 'current_assistant_message', label: '当前轮 AI 下属说的话', desc: '被评估的核心内容' },
    ]
  },
  {
    category: '场景信息',
    variables: [
      { name: 'scenario_title', label: '场景标题' },
      { name: 'scenario_background', label: '场景背景（给学员）' },
      { name: 'background_thirdperson', label: '场景背景（给AI）' },
      { name: 'learner_goal', label: '学员目标' },
      { name: 'key_points', label: '考点' },
    ]
  },
  {
    category: '角色信息',
    variables: [
      { name: 'partner_name', label: 'AI 下属姓名' },
      { name: 'partner_bio', label: 'AI 下属人设' },
      { name: 'bio', label: 'AI 下属人设（别名）' },
      { name: 'first_line', label: '开场白' },
      { name: 'hidden_info', label: '隐藏信息' },
      { name: 'name', label: '角色姓名' },
      { name: 'age', label: '角色年龄' },
      { name: 'position', label: '角色职位' },
      { name: 'career_length', label: '从业年限' },
      { name: 'tenure', label: '任期' },
    ]
  }
];

// ============================================================================
// 评估级 Grader 变量（按分类组织）
// ============================================================================

export const EVALUATION_GRADER_VARIABLE_GROUPS: VariableGroup[] = [
  {
    category: '场景信息',
    variables: [
      { name: 'scenario_title', label: '场景标题' },
      { name: 'scenario_background', label: '场景背景（学员视角）' },
      { name: 'background_thirdperson', label: '场景背景（第三人称）' },
      { name: 'learner_goal', label: '学员目标' },
      { name: 'key_strategies', label: '关键策略' },
      { name: 'key_points', label: '考点' },
    ]
  },
  {
    category: '角色信息',
    variables: [
      { name: 'ai_partner_intro', label: 'AI 陪练介绍' },
      { name: 'partner_name', label: 'AI 下属姓名' },
      { name: 'partner_bio', label: 'AI 下属人设' },
      { name: 'hidden_info', label: '隐藏信息' },
      { name: 'name', label: '角色姓名' },
      { name: 'age', label: '角色年龄' },
      { name: 'position', label: '角色职位' },
      { name: 'career_length', label: '从业年限' },
      { name: 'tenure', label: '任期' },
    ]
  },
  {
    category: '对话数据',
    variables: [
      { name: 'dialog_history', label: '完整对话历史' },
      { name: 'sub_capabilities_with_criteria', label: '子能力及评分标准' },
    ]
  },
  {
    category: '评估结果',
    variables: [
      { name: 'evaluation_analysis_output', label: '能力分析输出（推荐）' },
      { name: 'evaluation_analysis_result', label: '能力分析输出（别名）' },
      { name: 'evaluation_outcome_output', label: '可能结果输出（推荐）' },
      { name: 'evaluation_outcome_result', label: '可能结果输出（别名）' },
    ]
  }
];

// ============================================================================
// Diagnoser 变量 - 对话诊断器
// ============================================================================

export const DIAGNOSER_CONVERSATION_VARIABLE_GROUPS: VariableGroup[] = [
  {
    category: '场景设定',
    variables: [
      { name: 'scenario_title', label: '场景标题' },
      { name: 'tmi_mode', label: 'TMI 模式' },
      { name: 'scenario_background', label: '场景背景（给学员）' },
      { name: 'background_thirdperson', label: '场景背景（给AI）' },
      { name: 'scenario_goal', label: '学习目标' },
      { name: 'scenario_key_points', label: '考点' },
      { name: 'partner_bio', label: 'AI 下属角色简介' },
    ]
  },
  {
    category: 'AI 下属详情',
    variables: [
      { name: 'partner_name', label: '下属姓名' },
      { name: 'partner_position', label: '下属职位' },
      { name: 'partner_bio_detail', label: '角色说明（bio）' },
      { name: 'first_line', label: '开场白' },
      { name: 'tmi_definition', label: 'TMI 定义' },
    ]
  },
  {
    category: '对话数据',
    variables: [
      { name: 'simulator_name', label: 'Simulator 名称' },
      { name: 'dialog_history', label: '完整对话历史' },
      { name: 'tmi_trajectory', label: 'TMI 变化轨迹' },
    ]
  },
  {
    category: '评分信息',
    variables: [
      { name: 'grader_info', label: 'Grader 评分信息' },
      { name: 'node_grade_info', label: '节点级低分信息' },
    ]
  }
];

// ============================================================================
// Diagnoser 变量 - 能力分析诊断器
// ============================================================================

export const DIAGNOSER_ANALYSIS_VARIABLE_GROUPS: VariableGroup[] = [
  ...DIAGNOSER_CONVERSATION_VARIABLE_GROUPS,
  {
    category: '评估结果',
    variables: [
      { name: 'analysis_result', label: '能力分析结果' },
      { name: 'outcome_result', label: '可能结果预测' },
      { name: 'sub_capabilities', label: '关联的子能力' },
    ]
  }
];

// ============================================================================
// Diagnoser 变量 - 场景诊断器
// ============================================================================

export const DIAGNOSER_SCENARIO_VARIABLE_GROUPS: VariableGroup[] = [
  {
    category: '场景设定',
    variables: [
      { name: 'scenario_title', label: '场景标题' },
      { name: 'tmi_mode', label: 'TMI 模式' },
      { name: 'scenario_background', label: '场景背景（给学员看）' },
      { name: 'background_thirdperson', label: '场景背景（给 AI 看）' },
      { name: 'scenario_goal', label: '学习目标' },
      { name: 'scenario_key_points', label: '考点/考核要点' },
      { name: 'partner_bio', label: 'AI 下属角色简介' },
      { name: 'first_line', label: '开场白' },
    ]
  },
  {
    category: 'Trial 统计数据',
    variables: [
      { name: 'trial_count', label: '执行次数' },
      { name: 'avg_score', label: '平均得分' },
      { name: 'success_rate', label: '成功率' },
      { name: 'trial_summaries', label: 'Trial 问题详情', desc: '每个 Trial 的具体扣分理由（核心素材）' },
      { name: 'common_issues', label: '所有问题汇总', desc: '跨 Trial 的问题列表（用于发现模式）' },
    ]
  }
];

// ============================================================================
// 按类型获取变量分组
// ============================================================================

export type GraderType = 'conversation' | 'llm_node' | 'evaluation';
export type DiagnoserType = 'conversation' | 'analysis' | 'outcome' | 'scenario';

export function getGraderVariableGroups(graderType: GraderType): VariableGroup[] {
  switch (graderType) {
    case 'conversation':
      return CONVERSATION_GRADER_VARIABLE_GROUPS;
    case 'llm_node':
      return NODE_GRADER_VARIABLE_GROUPS;
    case 'evaluation':
      return EVALUATION_GRADER_VARIABLE_GROUPS;
    default:
      return CONVERSATION_GRADER_VARIABLE_GROUPS;
  }
}

export function getDiagnoserVariableGroups(diagnoserType: DiagnoserType): VariableGroup[] {
  switch (diagnoserType) {
    case 'conversation':
      return DIAGNOSER_CONVERSATION_VARIABLE_GROUPS;
    case 'analysis':
    case 'outcome':
      return DIAGNOSER_ANALYSIS_VARIABLE_GROUPS;
    case 'scenario':
      return DIAGNOSER_SCENARIO_VARIABLE_GROUPS;
    default:
      return DIAGNOSER_CONVERSATION_VARIABLE_GROUPS;
  }
}

// ============================================================================
// 获取扁平的变量列表（兼容旧代码）
// ============================================================================

export function getGraderVariables(graderType: GraderType): VariableDefinition[] {
  const groups = getGraderVariableGroups(graderType);
  return groups.flatMap(g => g.variables);
}

export function getDiagnoserVariables(diagnoserType: DiagnoserType): VariableDefinition[] {
  const groups = getDiagnoserVariableGroups(diagnoserType);
  return groups.flatMap(g => g.variables);
}

// ============================================================================
// 提取模板中使用的变量
// ============================================================================

export function extractUsedVariables(template: string): Set<string> {
  const regex = /\{\{(\w+)\}\}/g;
  const used = new Set<string>();
  let match;
  while ((match = regex.exec(template)) !== null) {
    if (match[1]) {
      used.add(match[1]);
    }
  }
  return used;
}

// ============================================================================
// 验证模板中的变量是否都能被渲染
// ============================================================================

export function validateTemplate(
  template: string, 
  availableVariables: VariableDefinition[]
): { valid: boolean; unknownVariables: string[]; usedVariables: string[] } {
  const used = extractUsedVariables(template);
  const usedArray = Array.from(used);
  const unknownVariables = usedArray.filter(
    varName => !availableVariables.some(v => v.name === varName)
  );
  
  return {
    valid: unknownVariables.length === 0,
    unknownVariables,
    usedVariables: usedArray
  };
}
