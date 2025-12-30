/**
 * ManaSim Facilitator Service V3 测试
 * 
 * 测试 TMI 行为驱动合并解析方法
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

describe('ManasimFacilitatorService V3', () => {
  // 默认的当前状态
  const defaultCurrentState: ManasimTMIState = {
    trust: { level: 'guarded', reason: '初始状态' },
    mindset: { level: 'burden', reason: '初始状态' },
    interest: { level: 'loss', reason: '初始状态' },
    current_posture: { pattern: 'polite_wall', behavior_guide: '默认' },
    history_info: []
  };

  describe('parseTMIBehaviorDriverResponse', () => {
    it('应正确解析只有一个维度变化的响应', () => {
      const rawResponse = `\`\`\`json
{
  "tmi_update": {
    "mindset": { "level": "rationalizing", "reason": "领导解释了项目背景" }
  },
  "posture": "the_haggle",
  "reasoning": "下属开始理解任务意义"
}
\`\`\``;

      const result = manasimFacilitatorService.parseTMIBehaviorDriverResponse(
        rawResponse,
        defaultCurrentState
      );

      // 只有 mindset 变化
      expect(result.tmi_update.trust).toBeUndefined();
      expect(result.tmi_update.mindset).toEqual({
        level: 'rationalizing',
        reason: '领导解释了项目背景'
      });
      expect(result.tmi_update.interest).toBeUndefined();
      expect(result.posture).toBe('the_haggle');
      expect(result.reasoning).toBe('下属开始理解任务意义');
    });

    it('应正确解析多个维度变化的响应', () => {
      const rawResponse = `{
  "tmi_update": {
    "trust": { "level": "professional", "reason": "领导表现出尊重" },
    "interest": { "level": "negotiable", "reason": "领导提到了资源支持" }
  },
  "posture": "the_trap",
  "reasoning": "下属态度有所松动但仍在观望"
}`;

      const result = manasimFacilitatorService.parseTMIBehaviorDriverResponse(
        rawResponse,
        defaultCurrentState
      );

      expect(result.tmi_update.trust).toEqual({
        level: 'professional',
        reason: '领导表现出尊重'
      });
      expect(result.tmi_update.mindset).toBeUndefined();
      expect(result.tmi_update.interest).toEqual({
        level: 'negotiable',
        reason: '领导提到了资源支持'
      });
      expect(result.posture).toBe('the_trap');
    });

    it('应正确解析没有维度变化的响应', () => {
      const rawResponse = `{
  "tmi_update": {},
  "posture": "polite_wall",
  "reasoning": "领导的发言没有触发任何变化"
}`;

      const result = manasimFacilitatorService.parseTMIBehaviorDriverResponse(
        rawResponse,
        defaultCurrentState
      );

      expect(result.tmi_update.trust).toBeUndefined();
      expect(result.tmi_update.mindset).toBeUndefined();
      expect(result.tmi_update.interest).toBeUndefined();
      expect(result.posture).toBe('polite_wall');
    });

    it('应正确解析三个维度都变化的响应', () => {
      const rawResponse = `{
  "tmi_update": {
    "trust": { "level": "safe", "reason": "领导真诚交流" },
    "mindset": { "level": "identity_match", "reason": "意识到这是自己的机会" },
    "interest": { "level": "mastery", "reason": "看到了成长空间" }
  },
  "posture": "active_ownership",
  "reasoning": "下属完全接受，开始主动思考方案"
}`;

      const result = manasimFacilitatorService.parseTMIBehaviorDriverResponse(
        rawResponse,
        defaultCurrentState
      );

      expect(result.tmi_update.trust).toEqual({
        level: 'safe',
        reason: '领导真诚交流'
      });
      expect(result.tmi_update.mindset).toEqual({
        level: 'identity_match',
        reason: '意识到这是自己的机会'
      });
      expect(result.tmi_update.interest).toEqual({
        level: 'mastery',
        reason: '看到了成长空间'
      });
      expect(result.posture).toBe('active_ownership');
    });

    it('应处理无效的级别值，忽略该维度', () => {
      const rawResponse = `{
  "tmi_update": {
    "trust": { "level": "invalid_level", "reason": "无效" },
    "mindset": { "level": "rationalizing", "reason": "有效" }
  },
  "posture": "the_haggle",
  "reasoning": "测试"
}`;

      const result = manasimFacilitatorService.parseTMIBehaviorDriverResponse(
        rawResponse,
        defaultCurrentState
      );

      // invalid_level 应该被忽略
      expect(result.tmi_update.trust).toBeUndefined();
      expect(result.tmi_update.mindset).toEqual({
        level: 'rationalizing',
        reason: '有效'
      });
    });

    it('应处理无效的 posture 值，默认为 polite_wall', () => {
      const rawResponse = `{
  "tmi_update": {},
  "posture": "invalid_posture",
  "reasoning": "测试"
}`;

      const result = manasimFacilitatorService.parseTMIBehaviorDriverResponse(
        rawResponse,
        defaultCurrentState
      );

      expect(result.posture).toBe('polite_wall');
    });

    it('应处理 JSON 解析失败', () => {
      const rawResponse = 'not a valid json';

      const result = manasimFacilitatorService.parseTMIBehaviorDriverResponse(
        rawResponse,
        defaultCurrentState
      );

      expect(result.tmi_update).toEqual({});
      expect(result.posture).toBe('polite_wall');
      expect(result.reasoning).toBe('解析失败');
    });
  });

  describe('updateTMIStateV3', () => {
    it('应只更新有变化的维度', () => {
      const tmiBehaviorOutput = {
        tmi_update: {
          mindset: { level: 'rationalizing' as const, reason: '新原因' }
        },
        posture: 'the_haggle' as const,
        reasoning: '测试'
      };

      const result = manasimFacilitatorService.updateTMIStateV3(
        defaultCurrentState,
        tmiBehaviorOutput
      );

      // trust 和 interest 保持不变
      expect(result.trust).toEqual(defaultCurrentState.trust);
      expect(result.interest).toEqual(defaultCurrentState.interest);
      // mindset 更新
      expect(result.mindset).toEqual({
        level: 'rationalizing',
        reason: '新原因'
      });
      // posture 更新
      expect(result.current_posture.pattern).toBe('the_haggle');
    });

    it('应在没有变化时保持所有维度不变', () => {
      const tmiBehaviorOutput = {
        tmi_update: {},
        posture: 'polite_wall' as const,
        reasoning: '没有变化'
      };

      const result = manasimFacilitatorService.updateTMIStateV3(
        defaultCurrentState,
        tmiBehaviorOutput
      );

      expect(result.trust).toEqual(defaultCurrentState.trust);
      expect(result.mindset).toEqual(defaultCurrentState.mindset);
      expect(result.interest).toEqual(defaultCurrentState.interest);
    });
  });
});
