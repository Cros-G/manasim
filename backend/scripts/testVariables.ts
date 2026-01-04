/**
 * 验证脚本：测试所有变量是否能正确渲染
 * 运行: npx ts-node scripts/testVariables.ts
 */

import { manasimManagerService } from '../src/services/manasimManagerService';
import { manasimPromptService } from '../src/services/manasimPromptService';

// 模拟数据
const mockPartner: any = {
  id: 'test-partner-1',
  scenario_id: 'test-scenario-1',
  name: 'Susan',
  age: 42,
  position: '资深专员',
  career_length: '20年',
  tenure: '9年',
  bio: '业务能力强，有明确的工作边界感',
  hidden_info: '对新领导有戒备心，担心被边缘化',
  verbal_language_styles: '语气平和但有保留，不会主动展开话题',
  non_verbal_language_styles: '表情平静，略有防备，偶尔低头看笔记本',
  key_behaviours: [
    { id: 'PKB1', name: '尊重询问', reaction: '愿意多说几句' }
  ],
  negative_behaviours: [
    { id: 'NKB1', name: '强压命令', reaction: '表面应付' }
  ],
  initial_status: {
    trust_level: 2,
    emotional_state: '警惕/抵触',
    concerns: ['担心被边缘化']
  },
  first_line: '[淡淡地] 领导找我有事？',
};

const mockScenario: any = {
  id: 'test-scenario-1',
  task_title: '如何辅导自认为不需要辅导的资深员工？',
  background: '你是团队的负责人，Susan是你团队里资历最深的成员，业务能力很强',
  background_thirdperson: 'Susan是学员团队里资历最深的成员，业务能力强，很多事情都驾轻就熟',
  learner_goal: '说服 Susan 接受新项目，态度从防御变成开放',
  key_strategies: '1. 识别情绪\n2. 挖掘真实想法\n3. 提供支持',
  ai_partner_intro: '团队资深成员，业务能力强，对新领导有戒备',
  is_active: true,
};

const mockTMIState: any = {
  trust: { level: 'doubtful', summary: '持怀疑态度' },
  mindset: { level: 'narrow', summary: '视野较窄' },
  interest: { level: 'passive', summary: '被动参与' },
  current_posture: {
    pattern: 'polite_wall',
    behavior_guide: '语气客气但坚决，使用各种理由推脱'
  },
  history_info: ['Susan 表达了对工作量的担忧', '领导表示理解']
};

console.log('🧪 开始变量渲染测试...\n');

// 构建所有变量
const vars = manasimManagerService.buildAllPromptVariables(
  mockPartner, 
  mockScenario, 
  mockTMIState, 
  '领导：Susan，今天想聊聊项目的事\nSusan：好的，什么事？'
);

// 定义所有应该存在的变量
const expectedVariables: Record<string, string[]> = {
  '角色基础信息': ['name', 'age', 'position', 'career_length', 'tenure', 'bio', 'hidden_info', 'first_line'],
  '角色表达风格': ['verbal_language_styles', 'non_verbal_language_styles'],
  '角色别名': ['partner_name', 'partner_position', 'partner_bio'],
  '行为定义': ['key_behaviours', 'negative_behaviours', 'initial_status', 'initial_emotional_state'],
  '场景信息': ['task_title', 'scenario_background', 'background', 'background_thirdperson', 'learner_goal', 'key_strategies', 'ai_partner_intro'],
  'TMI 状态': ['current_tmi_state', 'current_posture', 'behavior_guide', 'history_info'],
  '对话': ['dialog_history', 'available_postures']
};

let allPassed = true;
let totalVars = 0;
let passedVars = 0;

console.log('📋 变量检查结果：\n');

for (const [category, varNames] of Object.entries(expectedVariables)) {
  console.log(`【${category}】`);
  for (const varName of varNames) {
    totalVars++;
    const value = vars[varName];
    const hasValue = value !== undefined && value !== null && value.length > 0;
    const preview = hasValue ? (value.length > 50 ? value.substring(0, 50) + '...' : value) : '(空或未定义)';
    
    if (hasValue) {
      passedVars++;
      console.log(`  ✅ {{${varName}}} = "${preview}"`);
    } else if (value === '') {
      passedVars++; // 空字符串也算通过（某些场景可能没有值）
      console.log(`  ⚠️  {{${varName}}} = "" (空字符串，可能正常)`);
    } else {
      allPassed = false;
      console.log(`  ❌ {{${varName}}} = ${value} (未定义!)`);
    }
  }
  console.log('');
}

// 测试模板渲染
console.log('🔄 测试模板渲染...\n');

const testTemplate = `
角色：{{name}}，{{age}}岁，{{position}}
工龄：{{career_length}}，司龄：{{tenure}}
背景：{{bio}}
隐藏信息：{{hidden_info}}
语言风格：{{verbal_language_styles}}
非语言风格：{{non_verbal_language_styles}}
开场白：{{first_line}}

场景标题：{{task_title}}
背景（学员）：{{scenario_background}}
背景（第三人称）：{{background_thirdperson}}
学员目标：{{learner_goal}}
关键策略：{{key_strategies}}
角色简介：{{ai_partner_intro}}

TMI状态：{{current_tmi_state}}
当前姿态：{{current_posture}}
行为指导：{{behavior_guide}}
历史信息：{{history_info}}

对话历史：
{{dialog_history}}
`;

const rendered = manasimPromptService.renderPrompt(testTemplate, vars);

// 检查是否有未替换的变量
const unreplacedMatches = rendered.match(/\{\{[a-z_]+\}\}/g);
if (unreplacedMatches && unreplacedMatches.length > 0) {
  allPassed = false;
  console.log('❌ 发现未替换的变量：');
  unreplacedMatches.forEach(m => console.log(`   - ${m}`));
} else {
  console.log('✅ 所有变量都已成功替换！');
}

// 显示渲染后的模板（部分）
console.log('\n📄 渲染后的模板（前500字符）：');
console.log('---');
console.log(rendered.substring(0, 500));
console.log('...');
console.log('---\n');

// 汇总
console.log('📊 测试汇总：');
console.log(`   总变量数：${totalVars}`);
console.log(`   有值变量：${passedVars}`);
console.log(`   测试结果：${allPassed ? '✅ 全部通过' : '❌ 存在问题'}\n`);

process.exit(allPassed ? 0 : 1);

