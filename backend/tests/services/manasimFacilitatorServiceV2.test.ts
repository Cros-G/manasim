/**
 * ManaSim Facilitator V2 服务测试
 * 
 * TDD: 先写测试，再实现
 * 测试 TMI 状态模型的解析方法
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
import { ManasimTMIState } from '../../src/types/manasim';

describe('manasimFacilitatorService V2', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // 测试用的初始 TMI 状态
  const mockInitialTMIState: ManasimTMIState = {
    trust: { level: 'guarded', reason: '新领导刚上任' },
    mindset: { level: 'burden', reason: '认为不在职责范围内' },
    interest: { level: 'loss', reason: '担心背锅' },
    current_posture: { pattern: 'polite_wall', behavior_guide: '语气客气但坚决' },
    history_info: []
  };

  // ========== parseTMIUpdaterResponse 测试 ==========
  describe('parseTMIUpdaterResponse', () => {
    it('应该正确解析 TMI 更新器的 JSON 输出', () => {
      // Arrange
      const rawResponse = `\`\`\`json
{
  "tmi_update": {
    "trust": { "level": "professional", "reason": "领导询问了工作负荷", "changed": true },
    "mindset": { "level": "burden", "reason": "仍未解释任务意义", "changed": false },
    "interest": { "level": "loss", "reason": "没有提到资源", "changed": false }
  },
  "reasoning": "领导表现出商量态度，信任略有提升"
}
\`\`\``;

      // Act
      const result = manasimFacilitatorService.parseTMIUpdaterResponse(rawResponse, mockInitialTMIState);

      // Assert
      expect(result.tmi_update.trust.level).toBe('professional');
      expect(result.tmi_update.trust.changed).toBe(true);
      expect(result.tmi_update.mindset.level).toBe('burden');
      expect(result.tmi_update.mindset.changed).toBe(false);
      expect(result.reasoning).toContain('信任');
    });

    it('应该处理部分更新的情况', () => {
      // Arrange - 只更新了 trust
      const rawResponse = `{
  "tmi_update": {
    "trust": { "level": "safe", "reason": "领导准确说出了顾虑", "changed": true },
    "mindset": { "level": "burden", "reason": "保持不变", "changed": false },
    "interest": { "level": "loss", "reason": "保持不变", "changed": false }
  },
  "reasoning": "领导展现了深度理解"
}`;

      // Act
      const result = manasimFacilitatorService.parseTMIUpdaterResponse(rawResponse, mockInitialTMIState);

      // Assert
      expect(result.tmi_update.trust.level).toBe('safe');
      expect(result.tmi_update.trust.changed).toBe(true);
    });

    it('应该处理无效 JSON 并返回保持原状态的默认值', () => {
      // Arrange
      const invalidResponse = '这不是有效的JSON';

      // Act
      const result = manasimFacilitatorService.parseTMIUpdaterResponse(invalidResponse, mockInitialTMIState);

      // Assert - 应该保持原有状态，changed 都为 false
      expect(result.tmi_update.trust.level).toBe('guarded');
      expect(result.tmi_update.trust.changed).toBe(false);
      expect(result.tmi_update.mindset.level).toBe('burden');
      expect(result.tmi_update.interest.level).toBe('loss');
    });
  });

  // ========== parseBehaviorDriverV2Response 测试 ==========
  describe('parseBehaviorDriverV2Response', () => {
    it('应该正确解析姿态模式的 JSON 输出', () => {
      // Arrange
      const rawResponse = `\`\`\`json
{
  "posture": {
    "pattern": "the_haggle",
    "behavior_guide": "开始吐苦水，谈具体困难"
  },
  "reasoning": "Trust已提升，但Interest仍低"
}
\`\`\``;

      // Act
      const result = manasimFacilitatorService.parseBehaviorDriverV2Response(rawResponse);

      // Assert
      expect(result.posture.pattern).toBe('the_haggle');
      expect(result.posture.behavior_guide).toContain('吐苦水');
      expect(result.reasoning).toContain('Interest');
    });

    it('应该处理 polite_wall 模式', () => {
      // Arrange
      const rawResponse = `{
  "posture": {
    "pattern": "polite_wall",
    "behavior_guide": "语气客气但坚决，使用忙碌作为挡箭牌"
  },
  "reasoning": "Trust 仍处于 guarded"
}`;

      // Act
      const result = manasimFacilitatorService.parseBehaviorDriverV2Response(rawResponse);

      // Assert
      expect(result.posture.pattern).toBe('polite_wall');
    });

    it('应该处理 active_ownership 模式', () => {
      // Arrange
      const rawResponse = `{
  "posture": {
    "pattern": "active_ownership",
    "behavior_guide": "主动提出方案，展现ownership"
  },
  "reasoning": "三个维度都是最高级"
}`;

      // Act
      const result = manasimFacilitatorService.parseBehaviorDriverV2Response(rawResponse);

      // Assert
      expect(result.posture.pattern).toBe('active_ownership');
    });

    it('应该处理无效 JSON 并返回默认的 polite_wall', () => {
      // Arrange
      const invalidResponse = '无效JSON';

      // Act
      const result = manasimFacilitatorService.parseBehaviorDriverV2Response(invalidResponse);

      // Assert - 默认返回最保守的 polite_wall
      expect(result.posture.pattern).toBe('polite_wall');
      expect(result.posture.behavior_guide).toBeDefined();
    });
  });

  // ========== 边界情况测试 ==========
  describe('边界情况', () => {
    it('parseTMIUpdaterResponse 应该处理缺失字段', () => {
      // Arrange - 缺少 interest 字段
      const rawResponse = `{
  "tmi_update": {
    "trust": { "level": "professional", "reason": "变化", "changed": true },
    "mindset": { "level": "burden", "reason": "不变", "changed": false }
  },
  "reasoning": "部分更新"
}`;

      // Act
      const result = manasimFacilitatorService.parseTMIUpdaterResponse(rawResponse, mockInitialTMIState);

      // Assert - 缺失字段应该保持原值
      expect(result.tmi_update.interest.level).toBe('loss');
      expect(result.tmi_update.interest.changed).toBe(false);
    });

    it('parseBehaviorDriverV2Response 应该处理无效的 pattern 值', () => {
      // Arrange
      const rawResponse = `{
  "posture": {
    "pattern": "invalid_pattern",
    "behavior_guide": "某些指导"
  },
  "reasoning": "理由"
}`;

      // Act
      const result = manasimFacilitatorService.parseBehaviorDriverV2Response(rawResponse);

      // Assert - 无效 pattern 应该回退到 polite_wall
      expect(result.posture.pattern).toBe('polite_wall');
    });
  });
});

