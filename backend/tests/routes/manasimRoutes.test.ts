/**
 * ManaSim 路由测试
 * 
 * 集成测试：测试 API 端点
 */

import request from 'supertest';
import express from 'express';
import manasimRoutes from '../../src/routes/manasimRoutes';

// Mock 控制器
jest.mock('../../src/controllers/manasimController', () => ({
  getAllScenarios: jest.fn((_req, res) => res.json({ success: true, data: [] })),
  getScenarioById: jest.fn((_req, res) => res.json({ success: true, data: {} })),
  createScenario: jest.fn((_req, res) => res.status(201).json({ success: true })),
  updateScenario: jest.fn((_req, res) => res.json({ success: true })),
  deleteScenario: jest.fn((_req, res) => res.json({ success: true })),
  updatePartner: jest.fn((_req, res) => res.json({ success: true })),
  getAllConversations: jest.fn((_req, res) => res.json({ success: true, data: [] })),
  getConversation: jest.fn((_req, res) => res.json({ success: true, data: {} })),
  createConversation: jest.fn((_req, res) => res.status(201).json({ success: true })),
  sendMessage: jest.fn((_req, res) => res.json({ success: true, data: {} })),
  sendMessageV2: jest.fn((_req, res) => res.json({
    success: true,
    data: {
      facilitator_output: {
        info_extractor: { new_info: [], reasoning: '' },
        tmi_updater: {
          tmi_update: {
            trust: { level: 'professional', reason: '变化', changed: true },
            mindset: { level: 'burden', reason: '不变', changed: false },
            interest: { level: 'loss', reason: '不变', changed: false }
          },
          reasoning: '分析'
        },
        behavior_driver_v2: {
          posture: { pattern: 'polite_wall', behavior_guide: '客气推脱' },
          reasoning: ''
        },
        timing: { info_extractor_ms: 100, tmi_updater_ms: 100, behavior_driver_v2_ms: 100, total_ms: 300 }
      },
      manager_output: {
        strategy: '礼貌墙',
        content: '领导，我手头有点忙...',
        emotional_state: '防御'
      },
      final_content: '领导，我手头有点忙...',
      updated_tmi_state: {
        trust: { level: 'professional', reason: '变化' },
        mindset: { level: 'burden', reason: '不变' },
        interest: { level: 'loss', reason: '不变' },
        current_posture: { pattern: 'polite_wall', behavior_guide: '客气推脱' },
        history_info: []
      },
      model_used: 'gpt-4'
    }
  })),
  regenerateReply: jest.fn((_req, res) => res.json({ success: true })),
  deleteConversation: jest.fn((_req, res) => res.json({ success: true })),
  getAllPrompts: jest.fn((_req, res) => res.json({ success: true, data: [] })),
  updatePrompt: jest.fn((_req, res) => res.json({ success: true }))
}));

// 创建测试 app
const app = express();
app.use(express.json());
app.use('/api/manasim', manasimRoutes);

describe('ManaSim Routes', () => {
  // ========== 场景路由测试 ==========
  describe('Scenario Routes', () => {
    it('GET /api/manasim/scenarios 应该返回场景列表', async () => {
      const response = await request(app).get('/api/manasim/scenarios');
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('GET /api/manasim/scenarios/:id 应该返回场景详情', async () => {
      const response = await request(app).get('/api/manasim/scenarios/test-id');
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  // ========== 对话路由测试 ==========
  describe('Conversation Routes', () => {
    it('GET /api/manasim/conversations 应该返回对话列表', async () => {
      const response = await request(app).get('/api/manasim/conversations');
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('POST /api/manasim/conversations 应该创建对话', async () => {
      const response = await request(app)
        .post('/api/manasim/conversations')
        .send({ scenario_id: 'test-scenario' });
      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
    });

    it('POST /api/manasim/conversations/:id/messages 应该发送消息 (V1)', async () => {
      const response = await request(app)
        .post('/api/manasim/conversations/test-id/messages')
        .send({ content: '测试消息' });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  // ========== V2 API 测试 ==========
  describe('V2 TMI API Routes', () => {
    it('POST /api/manasim/conversations/:id/messages/v2 应该返回 TMI 格式的响应', async () => {
      // Act
      const response = await request(app)
        .post('/api/manasim/conversations/test-id/messages/v2')
        .send({ content: '小李，我想和你谈谈一个新任务' });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      
      // 验证 V2 响应结构
      const data = response.body.data;
      expect(data).toHaveProperty('facilitator_output');
      expect(data).toHaveProperty('manager_output');
      expect(data).toHaveProperty('final_content');
      expect(data).toHaveProperty('updated_tmi_state');
      expect(data).toHaveProperty('model_used');
    });

    it('POST /api/manasim/conversations/:id/messages/v2 响应应包含 TMI 更新信息', async () => {
      // Act
      const response = await request(app)
        .post('/api/manasim/conversations/test-id/messages/v2')
        .send({ content: '测试消息' });

      // Assert
      const facilitatorOutput = response.body.data.facilitator_output;
      expect(facilitatorOutput).toHaveProperty('info_extractor');
      expect(facilitatorOutput).toHaveProperty('tmi_updater');
      expect(facilitatorOutput).toHaveProperty('behavior_driver_v2');
      expect(facilitatorOutput).toHaveProperty('timing');
      
      // 验证 TMI 更新结构
      const tmiUpdate = facilitatorOutput.tmi_updater.tmi_update;
      expect(tmiUpdate).toHaveProperty('trust');
      expect(tmiUpdate).toHaveProperty('mindset');
      expect(tmiUpdate).toHaveProperty('interest');
      expect(tmiUpdate.trust).toHaveProperty('level');
      expect(tmiUpdate.trust).toHaveProperty('reason');
      expect(tmiUpdate.trust).toHaveProperty('changed');
    });

    it('POST /api/manasim/conversations/:id/messages/v2 响应应包含姿态模式', async () => {
      // Act
      const response = await request(app)
        .post('/api/manasim/conversations/test-id/messages/v2')
        .send({ content: '测试消息' });

      // Assert
      const behaviorOutput = response.body.data.facilitator_output.behavior_driver_v2;
      expect(behaviorOutput).toHaveProperty('posture');
      expect(behaviorOutput.posture).toHaveProperty('pattern');
      expect(behaviorOutput.posture).toHaveProperty('behavior_guide');
      
      // pattern 应该是有效值
      const validPatterns = ['polite_wall', 'the_trap', 'the_haggle', 'active_ownership'];
      expect(validPatterns).toContain(behaviorOutput.posture.pattern);
    });

    it('POST /api/manasim/conversations/:id/messages/v2 响应应包含更新后的 TMI 状态', async () => {
      // Act
      const response = await request(app)
        .post('/api/manasim/conversations/test-id/messages/v2')
        .send({ content: '测试消息' });

      // Assert
      const tmiState = response.body.data.updated_tmi_state;
      expect(tmiState).toHaveProperty('trust');
      expect(tmiState).toHaveProperty('mindset');
      expect(tmiState).toHaveProperty('interest');
      expect(tmiState).toHaveProperty('current_posture');
      expect(tmiState).toHaveProperty('history_info');
      
      // 验证级别值
      const validTrustLevels = ['guarded', 'professional', 'safe'];
      const validMindsetLevels = ['burden', 'rationalizing', 'identity_match'];
      const validInterestLevels = ['loss', 'negotiable', 'mastery'];
      
      expect(validTrustLevels).toContain(tmiState.trust.level);
      expect(validMindsetLevels).toContain(tmiState.mindset.level);
      expect(validInterestLevels).toContain(tmiState.interest.level);
    });

    it('POST /api/manasim/conversations/:id/messages/v2 响应应包含 Manager V2 输出', async () => {
      // Act
      const response = await request(app)
        .post('/api/manasim/conversations/test-id/messages/v2')
        .send({ content: '测试消息' });

      // Assert
      const managerOutput = response.body.data.manager_output;
      expect(managerOutput).toHaveProperty('strategy');
      expect(managerOutput).toHaveProperty('content');
      expect(managerOutput).toHaveProperty('emotional_state');
      
      // content 不应为空
      expect(managerOutput.content.length).toBeGreaterThan(0);
    });
  });

  // ========== 提示词路由测试 ==========
  describe('Prompt Routes', () => {
    it('GET /api/manasim/prompts 应该返回提示词列表', async () => {
      const response = await request(app).get('/api/manasim/prompts');
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });
});

