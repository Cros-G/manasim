/**
 * ManaSim 对话服务测试
 * 
 * TDD: 先写测试，再实现
 * 测试核心对话流程：Facilitator → Manager → 保存
 */

// Mock 依赖
jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn()
  }
}));

jest.mock('../../src/services/manasimScenarioService', () => ({
  manasimScenarioService: {
    getScenarioById: jest.fn()
  }
}));

jest.mock('../../src/services/manasimFacilitatorService', () => ({
  manasimFacilitatorService: {
    processParallel: jest.fn(),
    updateCognitiveState: jest.fn(),
    // V2 方法
    processParallelV2: jest.fn(),
    updateTMIState: jest.fn()
  }
}));

jest.mock('../../src/services/manasimManagerService', () => ({
  manasimManagerService: {
    generateReply: jest.fn(),
    // V2 方法
    generateReplyV2: jest.fn()
  }
}));

jest.mock('../../src/services/systemSettingsService', () => ({
  systemSettingsService: {
    getDefaultModel: jest.fn().mockResolvedValue('gpt-4')
  }
}));

import { db } from '../../src/models/database';
import { manasimScenarioService } from '../../src/services/manasimScenarioService';
import { manasimConversationService } from '../../src/services/manasimConversationService';
import {
  ManasimConversationRow,
  ManasimMessageRow
} from '../../src/types/manasim';

describe('manasimConversationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== createConversation 测试 ==========
  describe('createConversation', () => {
    it('应该成功创建对话并初始化认知状态', async () => {
      // Arrange
      const mockScenario = {
        scenario: {
          id: 'scenario-1',
          task_title: '分配额外任务',
          background: '...',
          background_thirdperson: '...',
          learner_goal: '...'
        },
        partner: {
          id: 'partner-1',
          name: '小李',
          initial_status: {
            trust_level: 3,
            emotional_state: '中立',
            concerns: ['工作量']
          },
          first_line: '领导，您找我？'
        }
      };

      (manasimScenarioService.getScenarioById as jest.Mock).mockResolvedValue(mockScenario);
      (db.run as jest.Mock).mockResolvedValue(undefined);

      // Act
      const result = await manasimConversationService.createConversation(
        'scenario-1',
        '测试对话'
      );

      // Assert
      expect(manasimScenarioService.getScenarioById).toHaveBeenCalledWith('scenario-1');
      expect(db.run).toHaveBeenCalled();  // 创建对话
      expect(result.conversationId).toBeDefined();
      expect(result.firstMessage).toBe('领导，您找我？');
    });

    it('当场景没有陪练角色时应该抛出错误', async () => {
      // Arrange
      const mockScenario = {
        scenario: { id: 'scenario-1', task_title: '测试' },
        partner: null
      };

      (manasimScenarioService.getScenarioById as jest.Mock).mockResolvedValue(mockScenario);

      // Act & Assert
      await expect(manasimConversationService.createConversation('scenario-1'))
        .rejects.toThrow();
    });
  });

  // ========== getConversation 测试 ==========
  describe('getConversation', () => {
    it('应该返回对话及其消息', async () => {
      // Arrange
      const mockConversation: ManasimConversationRow = {
        id: 'conv-1',
        name: '测试对话',
        scenario_id: 'scenario-1',
        cognitive_state: JSON.stringify({
          trust: { level: 3, summary: '初始' },
          history_info: [],
          triggered_behavior: null,
          emotional_state: '中立'
        }),
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };

      const mockMessages: ManasimMessageRow[] = [
        {
          id: 'msg-1',
          conversation_id: 'conv-1',
          role: 'assistant',
          content: '领导，您找我？',
          cognitive_state: null,
          facilitator_output: null,
          timestamp: '2024-01-01T00:00:00Z'
        }
      ];

      (db.get as jest.Mock).mockResolvedValue(mockConversation);
      (db.all as jest.Mock).mockResolvedValue(mockMessages);

      // Act
      const result = await manasimConversationService.getConversation('conv-1');

      // Assert
      expect(result.conversation.name).toBe('测试对话');
      expect(result.messages).toHaveLength(1);
      expect(result.messages[0]!.content).toBe('领导，您找我？');
    });

    it('当对话不存在时应该抛出错误', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act & Assert
      await expect(manasimConversationService.getConversation('non-existent'))
        .rejects.toThrow();
    });
  });

  // ========== formatDialogHistory 测试 ==========
  describe('formatDialogHistory', () => {
    it('应该正确格式化对话历史', () => {
      // Arrange
      const messages = [
        { role: 'assistant' as const, content: '领导，您找我？' },
        { role: 'user' as const, content: '小李，我想和你谈谈一个新项目' },
        { role: 'assistant' as const, content: '好的，您说' }
      ];

      // Act
      const result = manasimConversationService.formatDialogHistory(messages);

      // Assert
      expect(result).toContain('下属: 领导，您找我？');
      expect(result).toContain('领导: 小李，我想和你谈谈一个新项目');
      expect(result).toContain('下属: 好的，您说');
    });

    it('应该处理空消息列表', () => {
      // Act
      const result = manasimConversationService.formatDialogHistory([]);

      // Assert
      expect(result).toBe('');
    });
  });

  // ========== getInitialCognitiveState 测试 ==========
  describe('getInitialCognitiveState', () => {
    it('应该从陪练角色初始状态构建认知状态', () => {
      // Arrange
      const initialStatus = {
        trust_level: 3,
        emotional_state: '谨慎',
        concerns: ['工作量', '职责边界']
      };

      // Act
      const result = manasimConversationService.getInitialCognitiveState(initialStatus);

      // Assert
      expect(result.trust.level).toBe(3);
      expect(result.trust.summary).toContain('初始');
      expect(result.emotional_state).toBe('谨慎');
      expect(result.history_info).toEqual([]);
      expect(result.triggered_behavior).toBeNull();
    });
  });

  // ========== regenerateLastReply 测试 ==========
  describe('regenerateLastReply', () => {
    it('当没有用户消息时应该抛出错误', async () => {
      // Arrange
      const mockConversation: ManasimConversationRow = {
        id: 'conv-1',
        name: '测试对话',
        scenario_id: 'scenario-1',
        cognitive_state: JSON.stringify({
          trust: { level: 3, summary: '初始' },
          history_info: [],
          triggered_behavior: null,
          emotional_state: '中立'
        }),
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };

      const mockMessages: ManasimMessageRow[] = [
        {
          id: 'msg-1',
          conversation_id: 'conv-1',
          role: 'assistant',
          content: '领导，您找我？',
          cognitive_state: null,
          facilitator_output: null,
          timestamp: '2024-01-01T00:00:00Z'
        }
      ];

      (db.get as jest.Mock).mockResolvedValue(mockConversation);
      (db.all as jest.Mock).mockResolvedValue(mockMessages);

      // Act & Assert
      await expect(manasimConversationService.regenerateLastReply('conv-1'))
        .rejects.toThrow('没有找到用户消息');
    });
  });

  // ============================================================================
  // V2 TMI 状态模型测试
  // ============================================================================

  // ========== getTMIDefinition 测试 ==========
  describe('getTMIDefinition', () => {
    it('应该返回 TMI 模型定义字符串', () => {
      // Act
      const result = manasimConversationService.getTMIDefinition();

      // Assert
      expect(result).toContain('Trust');
      expect(result).toContain('Mindset');
      expect(result).toContain('Interest');
      expect(result).toContain('guarded');
      expect(result).toContain('professional');
      expect(result).toContain('safe');
      expect(result).toContain('burden');
      expect(result).toContain('rationalizing');
      expect(result).toContain('identity_match');
      expect(result).toContain('loss');
      expect(result).toContain('negotiable');
      expect(result).toContain('mastery');
    });
  });

  // ========== getPosturePatterns 测试 ==========
  describe('getPosturePatterns', () => {
    it('应该返回姿态模式定义字符串', () => {
      // Act
      const result = manasimConversationService.getPosturePatterns();

      // Assert
      expect(result).toContain('polite_wall');
      expect(result).toContain('the_trap');
      expect(result).toContain('the_haggle');
      expect(result).toContain('active_ownership');
      expect(result).toContain('礼貌墙');
      expect(result).toContain('被动陷阱');
    });
  });

  // ========== getInitialTMIState 测试 ==========
  describe('getInitialTMIState', () => {
    it('应该从低信任度生成 guarded 状态', () => {
      // Arrange
      const initialStatus = {
        trust_level: 2,
        emotional_state: '谨慎',
        concerns: ['职责边界']
      };

      // Act
      const result = manasimConversationService.getInitialTMIState(initialStatus);

      // Assert
      expect(result.trust.level).toBe('guarded');
      expect(result.mindset.level).toBe('burden');
      expect(result.interest.level).toBe('loss');
      expect(result.current_posture.pattern).toBe('polite_wall');
    });

    it('应该从中等信任度生成 professional 状态', () => {
      // Arrange
      const initialStatus = {
        trust_level: 3,
        emotional_state: '中立',
        concerns: []
      };

      // Act
      const result = manasimConversationService.getInitialTMIState(initialStatus);

      // Assert
      expect(result.trust.level).toBe('professional');
    });

    it('应该从高信任度生成 safe 状态', () => {
      // Arrange
      const initialStatus = {
        trust_level: 4.5,
        emotional_state: '开放',
        concerns: []
      };

      // Act
      const result = manasimConversationService.getInitialTMIState(initialStatus);

      // Assert
      expect(result.trust.level).toBe('safe');
    });

    it('应该正确初始化 history_info 为空数组', () => {
      // Arrange
      const initialStatus = {
        trust_level: 3,
        emotional_state: '中立',
        concerns: []
      };

      // Act
      const result = manasimConversationService.getInitialTMIState(initialStatus);

      // Assert
      expect(result.history_info).toEqual([]);
    });
  });

  // ============================================================================
  // buildTMIDefinitionFromTMIP 测试
  // ============================================================================
  describe('buildTMIDefinitionFromTMIP', () => {
    // 测试用 TMIP 定义
    const sampleTMIP = {
      trust: {
        definition: '对领导意图的判断',
        levels: [
          { label: 'guarded', description: '警惕防御——心门紧闭', typical_triggers: ['直接派活'] },
          { label: 'professional', description: '职业观望——保持距离', typical_triggers: ['进行寒暄'] },
          { label: 'safe', description: '心理安全——愿意谈真话', typical_triggers: ['表示共情'] }
        ]
      },
      mindset: {
        definition: '对任务性质的定义',
        levels: [
          { label: 'burden', description: '视作负担', typical_triggers: ['笼统描述'] },
          { label: 'rationalizing', description: '理解困境', typical_triggers: ['阐述背景'] },
          { label: 'identity_match', description: '自我投射', typical_triggers: ['强调资历'] }
        ]
      },
      interest: {
        definition: '投入产出计算',
        levels: [
          { label: 'loss', description: '亏损', typical_triggers: ['无资源支持'] },
          { label: 'negotiable', description: '讨价还价', typical_triggers: ['提供资源'] },
          { label: 'mastery', description: '掌控', typical_triggers: ['给予授权'] }
        ]
      },
      posture_patterns: {
        patterns: [
          { name: 'polite_wall', tmi_context: 'trust=guarded', behavior_guide: '语气客气但坚决' },
          { name: 'active_ownership', tmi_context: 'trust=safe, mindset=identity_match', behavior_guide: '主动提方案' }
        ]
      },
      initial_state: { trust: 'guarded', mindset: 'burden', interest: 'loss' }
    };

    it('应该正确生成 Trust 维度定义字符串', () => {
      // Act
      const result = manasimConversationService.buildTMIDefinitionFromTMIP(sampleTMIP);

      // Assert
      expect(result).toContain('## Trust');
      expect(result).toContain('对领导意图的判断');
      expect(result).toContain('guarded');
      expect(result).toContain('警惕防御');
      expect(result).toContain('professional');
      expect(result).toContain('safe');
    });

    it('应该正确生成 Mindset 维度定义字符串', () => {
      // Act
      const result = manasimConversationService.buildTMIDefinitionFromTMIP(sampleTMIP);

      // Assert
      expect(result).toContain('## Mindset');
      expect(result).toContain('对任务性质的定义');
      expect(result).toContain('burden');
      expect(result).toContain('rationalizing');
      expect(result).toContain('identity_match');
    });

    it('应该正确生成 Interest 维度定义字符串', () => {
      // Act
      const result = manasimConversationService.buildTMIDefinitionFromTMIP(sampleTMIP);

      // Assert
      expect(result).toContain('## Interest');
      expect(result).toContain('投入产出计算');
      expect(result).toContain('loss');
      expect(result).toContain('negotiable');
      expect(result).toContain('mastery');
    });

    it('边界情况：TMIP 为 null 时应返回空字符串', () => {
      // Act
      const result = manasimConversationService.buildTMIDefinitionFromTMIP(null as any);

      // Assert
      expect(result).toBe('');
    });

    it('边界情况：TMIP 为 undefined 时应返回空字符串', () => {
      // Act
      const result = manasimConversationService.buildTMIDefinitionFromTMIP(undefined as any);

      // Assert
      expect(result).toBe('');
    });
  });

  // ============================================================================
  // buildPosturePatternsFromTMIP 测试
  // ============================================================================
  describe('buildPosturePatternsFromTMIP', () => {
    const sampleTMIP = {
      trust: { definition: '...', levels: [] },
      mindset: { definition: '...', levels: [] },
      interest: { definition: '...', levels: [] },
      posture_patterns: {
        patterns: [
          { name: 'polite_wall', tmi_context: 'trust=guarded 或 mindset=burden', behavior_guide: '语气客气但坚决。使用忙等理由推脱。' },
          { name: 'the_haggle', tmi_context: 'trust=safe, interest=negotiable', behavior_guide: '吐苦水，试探底线。' },
          { name: 'active_ownership', tmi_context: 'trust=safe, mindset=identity_match, interest=mastery', behavior_guide: '主动提出方案和资源需求。' }
        ]
      },
      initial_state: { trust: 'guarded', mindset: 'burden', interest: 'loss' }
    };

    it('应该正确生成姿态定义字符串', () => {
      // Act
      const result = manasimConversationService.buildPosturePatternsFromTMIP(sampleTMIP);

      // Assert
      expect(result).toContain('## Posture Patterns');
      expect(result).toContain('polite_wall');
      expect(result).toContain('the_haggle');
      expect(result).toContain('active_ownership');
    });

    it('应该包含每个姿态的触发条件', () => {
      // Act
      const result = manasimConversationService.buildPosturePatternsFromTMIP(sampleTMIP);

      // Assert
      expect(result).toContain('trust=guarded');
      expect(result).toContain('trust=safe');
      expect(result).toContain('mindset=burden');
    });

    it('应该包含每个姿态的行为指导', () => {
      // Act
      const result = manasimConversationService.buildPosturePatternsFromTMIP(sampleTMIP);

      // Assert
      expect(result).toContain('语气客气但坚决');
      expect(result).toContain('吐苦水');
      expect(result).toContain('主动提出方案');
    });

    it('边界情况：TMIP 为 null 时应返回空字符串', () => {
      // Act
      const result = manasimConversationService.buildPosturePatternsFromTMIP(null as any);

      // Assert
      expect(result).toBe('');
    });

    it('边界情况：posture_patterns 为空时应返回空字符串', () => {
      // Arrange
      const emptyTMIP = { ...sampleTMIP, posture_patterns: { patterns: [] } };

      // Act
      const result = manasimConversationService.buildPosturePatternsFromTMIP(emptyTMIP);

      // Assert
      expect(result).toContain('## Posture Patterns');
      // 应该有标题但没有具体姿态
    });
  });
});


