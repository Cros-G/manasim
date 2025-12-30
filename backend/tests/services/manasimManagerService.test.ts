/**
 * ManaSim Manager 服务测试
 * 
 * TDD: 先写测试，再实现
 * 测试 Manager（下属角色）生成回复的功能
 */

// Mock 依赖
jest.mock('../../src/services/manasimPromptService', () => ({
  manasimPromptService: {
    getPromptByType: jest.fn(),
    renderPrompt: jest.fn()
  }
}));

jest.mock('../../src/services/openaiService', () => ({
  openaiService: {
    getClient: jest.fn()
  }
}));

import { manasimManagerService } from '../../src/services/manasimManagerService';
import { ManasimCognitiveState, ManasimPartner } from '../../src/types/manasim';

describe('manasimManagerService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== parseManagerResponse 测试 ==========
  describe('parseManagerResponse', () => {
    it('应该正确解析 Manager 的 JSON 输出', () => {
      // Arrange
      const rawResponse = `\`\`\`json
{
  "strategy": "表达理解后谨慎回应",
  "content": "[微微点头] 领导，您说的我明白了。这个项目确实很重要，我会认真考虑的。",
  "emotional_state_update": "从抵触转为谨慎开放"
}
\`\`\``;

      // Act
      const result = manasimManagerService.parseManagerResponse(rawResponse);

      // Assert
      expect(result.strategy).toContain('表达理解');
      expect(result.content).toContain('微微点头');
      expect(result.emotional_state_update).toContain('谨慎开放');
    });

    it('应该处理没有情绪更新的情况', () => {
      // Arrange
      const rawResponse = `{
  "strategy": "保持观望",
  "content": "嗯，我知道了。"
}`;

      // Act
      const result = manasimManagerService.parseManagerResponse(rawResponse);

      // Assert
      expect(result.strategy).toBe('保持观望');
      expect(result.content).toBe('嗯，我知道了。');
      expect(result.emotional_state_update).toBe('');
    });

    it('应该处理无效 JSON 并返回原始文本', () => {
      // Arrange
      const invalidResponse = '领导，我明白了，这个任务我接了。';

      // Act
      const result = manasimManagerService.parseManagerResponse(invalidResponse);

      // Assert
      expect(result.content).toBe(invalidResponse);
      expect(result.strategy).toBe('');
    });

    it('应该处理带有非语言表达的内容', () => {
      // Arrange
      const rawResponse = `{
  "strategy": "感到被理解后放松",
  "content": "[表情稍缓] ……对，我就是担心这个。其实我不是不想做，只是怕影响手头的工作。",
  "emotional_state_update": "防御降低，愿意坦诚"
}`;

      // Act
      const result = manasimManagerService.parseManagerResponse(rawResponse);

      // Assert
      expect(result.content).toContain('[表情稍缓]');
      expect(result.content).toContain('担心');
    });
  });

  // ========== buildManagerInputVariables 测试 ==========
  describe('buildManagerInputVariables', () => {
    it('应该正确构建 Manager 输入变量', () => {
      // Arrange
      const partner: ManasimPartner = {
        id: 'partner-1',
        scenario_id: 'scenario-1',
        name: '小李',
        age: 28,
        position: '高级工程师',
        career_length: '5年',
        tenure: '3年',
        bio: '小李是一名认真负责的员工，工作能力强但比较在意边界问题。',
        leader_role: '你是小李的直属领导，平时工作关系还不错。',
        verbal_language_styles: '简洁直接，偶尔会有些较真',
        non_verbal_language_styles: '表情变化细微，通过肢体语言表达情绪',
        key_behaviours: [],
        negative_behaviours: [],
        initial_status: { trust_level: 3, emotional_state: '中立', concerns: [] },
        first_line: '领导，您找我？',
        created_at: new Date(),
        updated_at: new Date()
      };

      const cognitiveState: ManasimCognitiveState = {
        trust: { level: 4, summary: '信任度有所提升' },
        history_info: ['项目A即将结束', '小李对额外任务有顾虑'],
        triggered_behavior: {
          kb_id: 'PKB1',
          kb_name: '释义确认',
          level: '优秀',
          reaction: '感到被理解，开始说出真实想法'
        },
        emotional_state: '谨慎开放'
      };

      const dialogHistory = '领导: 小李，我想和你谈谈一个新任务...\n小李: 领导，您说。';

      // Act
      const result = manasimManagerService.buildManagerInputVariables(
        partner,
        cognitiveState,
        dialogHistory
      );

      // Assert
      expect(result.name).toBe('小李');
      expect(result.age).toBe(28);
      expect(result.position).toBe('高级工程师');
      expect(result.bio).toContain('认真负责');
      expect(result.cognitive_state).toContain('"level": 4');
      expect(result.triggered_reaction).toContain('感到被理解');
    });

    it('应该处理没有触发行为的情况', () => {
      // Arrange
      const partner: ManasimPartner = {
        id: 'partner-1',
        scenario_id: 'scenario-1',
        name: '小李',
        age: 28,
        position: '工程师',
        career_length: '3年',
        tenure: '2年',
        bio: '...',
        leader_role: '...',
        verbal_language_styles: '',
        non_verbal_language_styles: '',
        key_behaviours: [],
        negative_behaviours: [],
        initial_status: { trust_level: 3, emotional_state: '中立', concerns: [] },
        first_line: '',
        created_at: new Date(),
        updated_at: new Date()
      };

      const cognitiveState: ManasimCognitiveState = {
        trust: { level: 3, summary: '中等信任' },
        history_info: [],
        triggered_behavior: null,
        emotional_state: '中立'
      };

      // Act
      const result = manasimManagerService.buildManagerInputVariables(
        partner,
        cognitiveState,
        ''
      );

      // Assert
      expect(result.triggered_reaction).toBeNull();
    });
  });

  // ========== extractJsonFromResponse 测试 ==========
  describe('extractJsonFromResponse', () => {
    it('应该从 markdown 代码块中提取 JSON', () => {
      // Arrange
      const response = '思考过程...\n```json\n{"content": "回复"}\n```';

      // Act
      const result = manasimManagerService.extractJsonFromResponse(response);

      // Assert
      expect(result).toBe('{"content": "回复"}');
    });

    it('应该处理纯 JSON', () => {
      // Arrange
      const response = '{"strategy": "test", "content": "test"}';

      // Act
      const result = manasimManagerService.extractJsonFromResponse(response);

      // Assert
      expect(result).toBe('{"strategy": "test", "content": "test"}');
    });
  });

  // ============================================================================
  // V2 TMI 状态模型测试
  // ============================================================================

  // ========== parseManagerV2Response 测试 ==========
  describe('parseManagerV2Response', () => {
    it('应该正确解析 Manager V2 的 JSON 输出', () => {
      // Arrange
      const rawResponse = `\`\`\`json
{
  "strategy": "使用礼貌墙策略",
  "content": "[微微皱眉] 这个……我手头上几个项目都在赶进度，实在是分身乏术啊。",
  "emotional_state": "防御性警惕"
}
\`\`\``;

      // Act
      const result = manasimManagerService.parseManagerV2Response(rawResponse);

      // Assert
      expect(result.strategy).toContain('礼貌墙');
      expect(result.content).toContain('微微皱眉');
      expect(result.emotional_state).toBe('防御性警惕');
    });

    it('应该处理 active_ownership 模式的回复', () => {
      // Arrange
      const rawResponse = `{
  "strategy": "主动承担，提出方案",
  "content": "[坐直身体] 领导，我觉得这事我可以来做。我有个想法，您看看行不行...",
  "emotional_state": "积极主动"
}`;

      // Act
      const result = manasimManagerService.parseManagerV2Response(rawResponse);

      // Assert
      expect(result.strategy).toContain('主动承担');
      expect(result.content).toContain('坐直身体');
      expect(result.emotional_state).toBe('积极主动');
    });

    it('应该处理 the_trap 模式的回复', () => {
      // Arrange
      const rawResponse = `{
  "strategy": "表面答应但不主动",
  "content": "[点点头] 行，您说怎么办就怎么办吧。",
  "emotional_state": "消极应付"
}`;

      // Act
      const result = manasimManagerService.parseManagerV2Response(rawResponse);

      // Assert
      expect(result.strategy).toContain('表面答应');
      expect(result.content).toContain('怎么办就怎么办');
    });

    it('应该处理 the_haggle 模式的回复', () => {
      // Arrange
      const rawResponse = `{
  "strategy": "吐苦水，谈具体困难",
  "content": "[叹气] 领导，不是我不想做，实在是手头项目压力太大了。如果做这个，项目A的进度可能会延后...",
  "emotional_state": "为难但愿意谈"
}`;

      // Act
      const result = manasimManagerService.parseManagerV2Response(rawResponse);

      // Assert
      expect(result.strategy).toContain('吐苦水');
      expect(result.content).toContain('叹气');
    });

    it('应该处理无效 JSON 并返回原始文本', () => {
      // Arrange
      const invalidResponse = '领导，我这边确实比较忙，能不能缓一缓？';

      // Act
      const result = manasimManagerService.parseManagerV2Response(invalidResponse);

      // Assert
      expect(result.content).toBe(invalidResponse);
      expect(result.strategy).toBe('');
      expect(result.emotional_state).toBe('平静');
    });

    it('应该处理缺少 emotional_state 字段', () => {
      // Arrange
      const rawResponse = `{
  "strategy": "保持观望",
  "content": "嗯，我考虑一下。"
}`;

      // Act
      const result = manasimManagerService.parseManagerV2Response(rawResponse);

      // Assert
      expect(result.emotional_state).toBe('平静');
    });
  });
});


