/**
 * PsychologicalStateManager 测试
 *
 * 重点覆盖 progressSummary 的 append 模式：
 * 1. concernPoints - 带轮次号追加
 * 2. keyObjections - 带轮次号追加
 * 3. 无轮次号时的追加
 * 4. 边界情况
 */

import { psychologicalStateManager } from '../../src/services/psychologicalStateManager';
import { PsychologicalState } from '../../src/types';

describe('PsychologicalStateManager', () => {

  // 构建一个典型的 Classic 版初始状态
  const makeState = (): PsychologicalState => ({
    stage: { currentStage: 'opening', why_current_stage: '', principles: '' },
    customerState: {
      trust: { score: 3, progressSummary: '' },
      concernPoints: [
        { id: 'C01', concern: '产品疗效', interestPoint: ['临床数据'], status: 'dormant', progressSummary: '' },
        { id: 'C02', concern: '价格', interestPoint: ['性价比'], status: 'dormant', progressSummary: '' }
      ],
      keyObjections: [
        { id: 'OBJ01', objection: '副作用', solutionPath: [], linkedTo: [], status: 'unvoiced', progressSummary: '' },
        { id: 'OBJ02', objection: '已有竞品', solutionPath: [], linkedTo: [], status: 'unvoiced', progressSummary: '' }
      ],
      commitment: { willingnessStatus: '', briefing: '' }
    }
  });

  // ========== concernPoints append 测试 ==========
  describe('concernPoints progressSummary append', () => {
    it('首次更新：空 → 带轮次号的内容', () => {
      const state = makeState();
      const update = {
        concernPoints: [
          { id: 'C01', status: 'activated', progressSummary: '销售提到了产品' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 1);

      expect(result.customerState!.concernPoints[0]!.progressSummary)
        .toBe('[Turn 1] 销售提到了产品');
      expect(result.customerState!.concernPoints[0]!.status).toBe('activated');
    });

    it('第二次更新：追加到已有内容后面', () => {
      const state = makeState();
      state.customerState!.concernPoints[0]!.progressSummary = '[Turn 1] 销售提到了产品';
      state.customerState!.concernPoints[0]!.status = 'activated';

      const update = {
        concernPoints: [
          { id: 'C01', status: 'in-depth', progressSummary: '开始详细介绍临床数据' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 3);

      expect(result.customerState!.concernPoints[0]!.progressSummary)
        .toBe('[Turn 1] 销售提到了产品\n[Turn 3] 开始详细介绍临床数据');
    });

    it('三次累积追加', () => {
      const state = makeState();
      state.customerState!.concernPoints[0]!.progressSummary =
        '[Turn 1] 销售提到了产品\n[Turn 3] 开始详细介绍临床数据';
      state.customerState!.concernPoints[0]!.status = 'in-depth';

      const update = {
        concernPoints: [
          { id: 'C01', status: 'concluded', progressSummary: 'ORR 65%，安全性好' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 5);

      expect(result.customerState!.concernPoints[0]!.progressSummary)
        .toBe('[Turn 1] 销售提到了产品\n[Turn 3] 开始详细介绍临床数据\n[Turn 5] ORR 65%，安全性好');
    });

    it('无轮次号时：仍然追加，但不带 [Turn N] 前缀', () => {
      const state = makeState();
      state.customerState!.concernPoints[0]!.progressSummary = '之前的进展';

      const update = {
        concernPoints: [
          { id: 'C01', status: 'in-depth', progressSummary: '新的进展' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any);

      expect(result.customerState!.concernPoints[0]!.progressSummary)
        .toBe('之前的进展\n新的进展');
    });

    it('AI 返回空 progressSummary 时保留原值', () => {
      const state = makeState();
      state.customerState!.concernPoints[0]!.progressSummary = '[Turn 1] 原有内容';

      const update = {
        concernPoints: [
          { id: 'C01', status: 'in-depth', progressSummary: '' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 2);

      expect(result.customerState!.concernPoints[0]!.progressSummary)
        .toBe('[Turn 1] 原有内容');
    });

    it('AI 不返回 progressSummary 时保留原值', () => {
      const state = makeState();
      state.customerState!.concernPoints[0]!.progressSummary = '[Turn 1] 原有内容';

      const update = {
        concernPoints: [
          { id: 'C01', status: 'in-depth' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 2);

      expect(result.customerState!.concernPoints[0]!.progressSummary)
        .toBe('[Turn 1] 原有内容');
    });

    it('只更新被指定的 concern，不影响其他 concern', () => {
      const state = makeState();
      state.customerState!.concernPoints[0]!.progressSummary = '[Turn 1] C01进展';
      state.customerState!.concernPoints[1]!.progressSummary = '[Turn 1] C02进展';

      const update = {
        concernPoints: [
          { id: 'C01', status: 'in-depth', progressSummary: '新进展' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 2);

      expect(result.customerState!.concernPoints[0]!.progressSummary)
        .toBe('[Turn 1] C01进展\n[Turn 2] 新进展');
      // C02 不应被修改
      expect(result.customerState!.concernPoints[1]!.progressSummary)
        .toBe('[Turn 1] C02进展');
    });

    it('新增关注点也带轮次号', () => {
      const state = makeState();

      const update = {
        concernPoints: [
          { id: 'C03', concern: '竞品', interestPoint: ['竞品对比'], status: 'activated', progressSummary: '客户主动提到竞品' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 4);

      const c03 = result.customerState!.concernPoints.find(cp => cp.id === 'C03');
      expect(c03).toBeDefined();
      expect(c03!.progressSummary).toBe('[Turn 4] 客户主动提到竞品');
    });
  });

  // ========== keyObjections append 测试 ==========
  describe('keyObjections progressSummary append', () => {
    it('首次更新：空 → 带轮次号的内容', () => {
      const state = makeState();
      const update = {
        keyObjections: [
          { id: 'OBJ01', status: 'voiced', progressSummary: '客户提出副作用担忧' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 2);

      expect(result.customerState!.keyObjections[0]!.progressSummary)
        .toBe('[Turn 2] 客户提出副作用担忧');
    });

    it('第二次更新：追加到已有内容后面', () => {
      const state = makeState();
      state.customerState!.keyObjections[0]!.progressSummary = '[Turn 2] 客户提出副作用担忧';
      state.customerState!.keyObjections[0]!.status = 'voiced';

      const update = {
        keyObjections: [
          { id: 'OBJ01', status: 'mitigated', progressSummary: '销售解释不良反应率仅12%' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 4);

      expect(result.customerState!.keyObjections[0]!.progressSummary)
        .toBe('[Turn 2] 客户提出副作用担忧\n[Turn 4] 销售解释不良反应率仅12%');
    });

    it('无轮次号时：仍然追加，但不带前缀', () => {
      const state = makeState();
      state.customerState!.keyObjections[0]!.progressSummary = '之前的处理记录';

      const update = {
        keyObjections: [
          { id: 'OBJ01', status: 'resolved', progressSummary: '异议完全解决' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any);

      expect(result.customerState!.keyObjections[0]!.progressSummary)
        .toBe('之前的处理记录\n异议完全解决');
    });

    it('新增异议也带轮次号', () => {
      const state = makeState();

      const update = {
        keyObjections: [
          { id: 'OBJ03', objection: '用量限制', solutionPath: [], linkedTo: [], status: 'voiced', progressSummary: '客户质疑处方限制' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 3);

      const obj03 = result.customerState!.keyObjections.find(ko => ko.id === 'OBJ03');
      expect(obj03).toBeDefined();
      expect(obj03!.progressSummary).toBe('[Turn 3] 客户质疑处方限制');
    });
  });

  // ========== 同时更新 concernPoints 和 keyObjections ==========
  describe('同时更新 concernPoints 和 keyObjections', () => {
    it('一次 update 同时追加两类 progressSummary', () => {
      const state = makeState();
      state.customerState!.concernPoints[0]!.progressSummary = '[Turn 1] 之前的关注点进展';
      state.customerState!.keyObjections[0]!.progressSummary = '[Turn 1] 之前的异议进展';

      const update = {
        concernPoints: [
          { id: 'C01', status: 'in-depth', progressSummary: '关注点新进展' }
        ],
        keyObjections: [
          { id: 'OBJ01', status: 'voiced', progressSummary: '异议新进展' }
        ]
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 3);

      expect(result.customerState!.concernPoints[0]!.progressSummary)
        .toBe('[Turn 1] 之前的关注点进展\n[Turn 3] 关注点新进展');
      expect(result.customerState!.keyObjections[0]!.progressSummary)
        .toBe('[Turn 1] 之前的异议进展\n[Turn 3] 异议新进展');
    });
  });

  // ========== trust/commitment 不受影响（仍然覆盖） ==========
  describe('trust 和 commitment 仍然是覆盖模式', () => {
    it('trust.progressSummary 应直接覆盖', () => {
      const state = makeState();
      state.customerState!.trust.progressSummary = '之前的信任描述';

      const update = {
        trust: { score: 5, progressSummary: '新的信任描述' }
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 3);

      // trust 用的是 spread 覆盖，不是 append
      expect(result.customerState!.trust.progressSummary).toBe('新的信任描述');
    });
  });

  // ========== 嵌套 customerState 结构 ==========
  describe('嵌套 customerState 结构下的 append', () => {
    it('通过 update.customerState.concernPoints 路径也能正确 append', () => {
      const state = makeState();
      state.customerState!.concernPoints[0]!.progressSummary = '[Turn 1] 初始';

      const update = {
        customerState: {
          concernPoints: [
            { id: 'C01', status: 'in-depth', progressSummary: '嵌套路径更新' }
          ]
        }
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 2);

      expect(result.customerState!.concernPoints[0]!.progressSummary)
        .toBe('[Turn 1] 初始\n[Turn 2] 嵌套路径更新');
    });

    it('通过 update.customerState.keyObjections 路径也能正确 append', () => {
      const state = makeState();
      state.customerState!.keyObjections[0]!.progressSummary = '[Turn 1] 初始异议';

      const update = {
        customerState: {
          keyObjections: [
            { id: 'OBJ01', status: 'mitigated', progressSummary: '嵌套路径异议更新' }
          ]
        }
      };

      const result = psychologicalStateManager.updatePsychologicalState(state, update as any, 2);

      expect(result.customerState!.keyObjections[0]!.progressSummary)
        .toBe('[Turn 1] 初始异议\n[Turn 2] 嵌套路径异议更新');
    });
  });

  // ========== appendExtractedInfo 测试 ==========
  describe('appendExtractedInfo', () => {
    it('应该追加新的提取信息到 state', () => {
      const state = makeState();

      psychologicalStateManager.appendExtractedInfo(state, 1, [
        { category: '对方关注点', content: '客户关心价格', source: 'assistant' }
      ]);

      const stateAny = state as any;
      expect(stateAny.extractedInfoHistory).toHaveLength(1);
      expect(stateAny.extractedInfoHistory[0].turn).toBe(1);
      expect(stateAny.extractedInfoHistory[0].items[0].content).toBe('客户关心价格');
    });

    it('空 items 不应追加任何记录', () => {
      const state = makeState();

      psychologicalStateManager.appendExtractedInfo(state, 1, []);

      expect((state as any).extractedInfoHistory).toBeUndefined();
    });

    it('多次调用应累积', () => {
      const state = makeState();

      psychologicalStateManager.appendExtractedInfo(state, 1, [
        { category: '关键数据', content: '第一轮', source: 'user' }
      ]);
      psychologicalStateManager.appendExtractedInfo(state, 2, [
        { category: '异议相关', content: '第二轮', source: 'assistant' }
      ]);

      const stateAny = state as any;
      expect(stateAny.extractedInfoHistory).toHaveLength(2);
      expect(stateAny.extractedInfoHistory[0].turn).toBe(1);
      expect(stateAny.extractedInfoHistory[1].turn).toBe(2);
    });
  });

  // ========== appendDivergenceLog 测试 ==========
  describe('appendDivergenceLog', () => {
    it('应该追加发散记录', () => {
      const state = makeState();

      psychologicalStateManager.appendDivergenceLog(state, {
        turn: 3,
        userText: '我们聊聊天气吧',
        assistantText: '好的，今天天气不错',
        direction: '偏离主题',
        degree: 'moderate'
      });

      const stateAny = state as any;
      expect(stateAny.divergenceLog).toHaveLength(1);
      expect(stateAny.divergenceLog[0].turn).toBe(3);
      expect(stateAny.divergenceLog[0].degree).toBe('moderate');
      expect(stateAny.divergenceLog[0].userText).toBe('我们聊聊天气吧');
    });

    it('多次调用应累积', () => {
      const state = makeState();

      psychologicalStateManager.appendDivergenceLog(state, {
        turn: 2, userText: 'a', assistantText: 'b', direction: '方向1', degree: 'slight'
      });
      psychologicalStateManager.appendDivergenceLog(state, {
        turn: 4, userText: 'c', assistantText: 'd', direction: '方向2', degree: 'severe'
      });

      const stateAny = state as any;
      expect(stateAny.divergenceLog).toHaveLength(2);
      expect(stateAny.divergenceLog[0].turn).toBe(2);
      expect(stateAny.divergenceLog[1].turn).toBe(4);
    });
  });
});
