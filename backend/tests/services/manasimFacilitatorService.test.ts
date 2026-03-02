/**
 * ManaSim Facilitator 服务测试
 * 
 * TDD: 先写测试，再实现
 * 测试三个子任务：
 * 1. 信息提取器 (info_extractor)
 * 2. 行为驱动器 (behavior_driver)
 * 3. 信任度追踪器 (trust_tracker)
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

import { manasimFacilitatorService } from '../../src/services/manasimFacilitatorService';
import { ManasimCognitiveState } from '../../src/types/manasim';

describe('manasimFacilitatorService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== parseInfoExtractorResponse 测试 ==========
  describe('parseInfoExtractorResponse', () => {
    it('应该正确解析信息提取器的 JSON 输出', () => {
      // Arrange
      const rawResponse = `\`\`\`json
{
  "new_info": ["小李在这个岗位已经3年了", "他负责的项目A即将结束"],
  "reasoning": "从对话中提取了员工的工作经历和当前项目状态"
}
\`\`\``;

      // Act
      const result = manasimFacilitatorService.parseInfoExtractorResponse(rawResponse);

      // Assert
      expect(result.new_info).toHaveLength(2);
      expect(result.new_info).toContain('小李在这个岗位已经3年了');
      expect(result.reasoning).toContain('工作经历');
    });

    it('应该处理没有新信息的情况', () => {
      // Arrange
      const rawResponse = `{
  "new_info": [],
  "reasoning": "本轮对话没有新的事实信息"
}`;

      // Act
      const result = manasimFacilitatorService.parseInfoExtractorResponse(rawResponse);

      // Assert
      expect(result.new_info).toHaveLength(0);
    });

    it('应该处理无效 JSON 并返回默认值', () => {
      // Arrange
      const invalidResponse = '这不是有效的JSON';

      // Act
      const result = manasimFacilitatorService.parseInfoExtractorResponse(invalidResponse);

      // Assert
      expect(result.new_info).toEqual([]);
      expect(result.reasoning).toBeDefined();
    });
  });

  // ========== parseBehaviorDriverResponse 测试 ==========
  describe('parseBehaviorDriverResponse', () => {
    it('应该正确解析触发了 PKB 的情况', () => {
      // Arrange
      const rawResponse = `{
  "triggered": true,
  "kb_id": "PKB1",
  "kb_name": "释义确认",
  "level": "优秀",
  "reaction": "感到被理解，开始说出真实想法。示例：[表情稍缓] '……对，我就是担心这个。'",
  "reasoning": "领导用自己的话复述了下属的顾虑"
}`;

      // Act
      const result = manasimFacilitatorService.parseBehaviorDriverResponse(rawResponse);

      // Assert
      expect(result.triggered).toBe(true);
      expect(result.kb_id).toBe('PKB1');
      expect(result.level).toBe('优秀');
      expect(result.reaction).toContain('感到被理解');
    });

    it('应该正确解析触发了 NKB 的情况', () => {
      // Arrange
      const rawResponse = `{
  "triggered": true,
  "kb_id": "NKB_强压命令",
  "kb_name": "强压命令",
  "reaction": "态度完全封闭，表面服从。示例：'好的。'（语气冷淡）",
  "reasoning": "领导使用了命令式语言"
}`;

      // Act
      const result = manasimFacilitatorService.parseBehaviorDriverResponse(rawResponse);

      // Assert
      expect(result.triggered).toBe(true);
      expect(result.kb_id).toBe('NKB_强压命令');
      expect(result.level).toBeUndefined();  // NKB 没有 level
      expect(result.reaction).toContain('态度完全封闭');
    });

    it('应该正确解析未触发任何行为的情况', () => {
      // Arrange
      const rawResponse = `{
  "triggered": false,
  "reasoning": "领导的发言是普通的信息询问，没有触发特定的关键行为"
}`;

      // Act
      const result = manasimFacilitatorService.parseBehaviorDriverResponse(rawResponse);

      // Assert
      expect(result.triggered).toBe(false);
      expect(result.kb_id).toBeUndefined();
      expect(result.reaction).toBeUndefined();
    });

    it('应该处理无效 JSON 并返回默认值', () => {
      // Arrange
      const invalidResponse = '无效的JSON';

      // Act
      const result = manasimFacilitatorService.parseBehaviorDriverResponse(invalidResponse);

      // Assert
      expect(result.triggered).toBe(false);
    });
  });

  // ========== parseTrustTrackerResponse 测试 ==========
  describe('parseTrustTrackerResponse', () => {
    it('应该正确解析信任度更新', () => {
      // Arrange
      const rawResponse = `{
  "trust_level": 4,
  "trust_summary": "领导表现出倾听和理解，使用了释义确认技巧，信任度提升",
  "reasoning": "通过释义确认让下属感到被理解"
}`;

      // Act
      const result = manasimFacilitatorService.parseTrustTrackerResponse(rawResponse);

      // Assert
      expect(result.trust_level).toBe(4);
      expect(result.trust_summary).toContain('信任度提升');
    });

    it('应该处理信任度下降的情况', () => {
      // Arrange
      const rawResponse = `{
  "trust_level": 2,
  "trust_summary": "领导使用命令式语言，下属感到不被尊重，信任度下降",
  "reasoning": "强压命令导致信任受损"
}`;

      // Act
      const result = manasimFacilitatorService.parseTrustTrackerResponse(rawResponse);

      // Assert
      expect(result.trust_level).toBe(2);
      expect(result.trust_summary).toContain('信任度下降');
    });

    it('应该处理无效 JSON 并返回默认值', () => {
      // Arrange
      const invalidResponse = '无效JSON';

      // Act
      const result = manasimFacilitatorService.parseTrustTrackerResponse(invalidResponse);

      // Assert
      expect(result.trust_level).toBe(3);  // 默认中等
      expect(result.trust_summary).toBeDefined();
    });
  });

  // ========== extractJsonFromResponse 测试 ==========
  describe('extractJsonFromResponse', () => {
    it('应该从 markdown 代码块中提取 JSON', () => {
      // Arrange
      const response = '一些文本\n```json\n{"key": "value"}\n```\n更多文本';

      // Act
      const result = manasimFacilitatorService.extractJsonFromResponse(response);

      // Assert
      expect(result).toBe('{"key": "value"}');
    });

    it('应该处理纯 JSON 响应', () => {
      // Arrange
      const response = '{"triggered": true}';

      // Act
      const result = manasimFacilitatorService.extractJsonFromResponse(response);

      // Assert
      expect(result).toBe('{"triggered": true}');
    });
  });

  // ========== updateCognitiveState 测试 ==========
  describe('updateCognitiveState', () => {
    it('应该正确合并新的认知状态', () => {
      // Arrange
      const currentState: ManasimCognitiveState = {
        trust: { level: 3, summary: '初始状态' },
        history_info: ['之前的信息'],
        triggered_behavior: null,
        emotional_state: '中立'
      };

      const infoExtractorOutput = {
        new_info: ['新信息1', '新信息2'],
        reasoning: '...'
      };

      const behaviorDriverOutput = {
        triggered: true,
        kb_id: 'PKB1',
        kb_name: '释义确认',
        level: '优秀' as const,
        reaction: '感到被理解',
        reasoning: '...'
      };

      const trustTrackerOutput = {
        trust_level: 4,
        trust_summary: '信任度提升',
        reasoning: '...'
      };

      // Act
      const result = manasimFacilitatorService.updateCognitiveState(
        currentState,
        infoExtractorOutput,
        behaviorDriverOutput,
        trustTrackerOutput
      );

      // Assert
      expect(result.trust.level).toBe(4);
      expect(result.trust.summary).toBe('信任度提升');
      expect(result.history_info).toHaveLength(3);  // 1 旧 + 2 新
      expect(result.triggered_behavior?.kb_id).toBe('PKB1');
    });

    it('应该在没有触发行为时清空 triggered_behavior', () => {
      // Arrange
      const currentState: ManasimCognitiveState = {
        trust: { level: 3, summary: '...' },
        history_info: [],
        triggered_behavior: { kb_id: 'PKB1', kb_name: '旧行为', reaction: '...' },
        emotional_state: '中立'
      };

      const behaviorDriverOutput = {
        triggered: false,
        reasoning: '没有触发'
      };

      // Act
      const result = manasimFacilitatorService.updateCognitiveState(
        currentState,
        { new_info: [], reasoning: '' },
        behaviorDriverOutput,
        { trust_level: 3, trust_summary: '不变', reasoning: '' }
      );

      // Assert
      expect(result.triggered_behavior).toBeNull();
    });
  });

  // ========== parseNudgerResponse 测试 ==========
  describe('parseNudgerResponse', () => {
    it('应该正确解析检测到问题的 JSON 输出', () => {
      // Arrange
      const rawResponse = `\`\`\`json
{
  "has_issue": true,
  "reminder": "当前信任度仅2分，不应突然完全配合领导的要求",
  "reasoning": "下属信任度很低，领导刚提出调岗建议，下属不太可能立刻同意"
}
\`\`\``;

      // Act
      const result = manasimFacilitatorService.parseNudgerResponse(rawResponse);

      // Assert
      expect(result.has_issue).toBe(true);
      expect(result.reminder).toContain('信任度');
      expect(result.reasoning).toContain('调岗');
    });

    it('应该正确解析未检测到问题的输出', () => {
      // Arrange
      const rawResponse = `{
  "has_issue": false,
  "reminder": "",
  "reasoning": "对话方向合理，下属心理状态与回复方向一致"
}`;

      // Act
      const result = manasimFacilitatorService.parseNudgerResponse(rawResponse);

      // Assert
      expect(result.has_issue).toBe(false);
      expect(result.reminder).toBe('');
      expect(result.reasoning).toBeTruthy();
    });

    it('应该处理无效 JSON 并返回安全默认值（不阻塞主流程）', () => {
      // Arrange
      const invalidResponse = '这不是一个有效的 JSON 输出';

      // Act
      const result = manasimFacilitatorService.parseNudgerResponse(invalidResponse);

      // Assert
      expect(result.has_issue).toBe(false);  // 解析失败 = 不阻塞
      expect(result.reminder).toBe('');
      expect(result.reasoning).toBe('解析失败');
    });

    it('应该将 has_issue 非布尔值转换为布尔值', () => {
      // Arrange - LLM 可能返回 1 而不是 true
      const rawResponse = `{
  "has_issue": 1,
  "reminder": "注意回复方向",
  "reasoning": "检测到潜在问题"
}`;

      // Act
      const result = manasimFacilitatorService.parseNudgerResponse(rawResponse);

      // Assert
      expect(result.has_issue).toBe(true);
      expect(result.reminder).toBe('注意回复方向');
    });

    it('应该处理缺少字段的情况', () => {
      // Arrange - 只有 has_issue，缺少 reminder 和 reasoning
      const rawResponse = `{ "has_issue": false }`;

      // Act
      const result = manasimFacilitatorService.parseNudgerResponse(rawResponse);

      // Assert
      expect(result.has_issue).toBe(false);
      expect(result.reminder).toBe('');
      expect(result.reasoning).toBe('');
    });
  });
});






























