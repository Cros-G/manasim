/**
 * ManaSim 场景服务测试
 * 
 * TDD: 先写测试，再实现
 * 测试 manasimScenarioService 的核心功能：
 * 1. 获取所有场景
 * 2. 获取单个场景（含陪练角色）
 * 3. 创建场景
 * 4. 更新场景
 * 5. 删除场景
 */

// Mock 数据库
jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn()
  }
}));

import { db } from '../../src/models/database';
import { manasimScenarioService } from '../../src/services/manasimScenarioService';
import { ManasimScenarioRow, ManasimPartnerRow } from '../../src/types/manasim';

describe('manasimScenarioService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== getAllScenarios 测试 ==========
  describe('getAllScenarios', () => {
    it('应该返回所有激活的场景', async () => {
      // Arrange
      const mockScenarios: ManasimScenarioRow[] = [
        {
          id: 'scenario-1',
          task_title: '分配额外任务',
          background: '你是一名初级经理...',
          background_thirdperson: '这是一个关于任务分配的场景...',
          learner_goal: '成功分配任务并获得下属支持',
          key_strategies: '1. 先听后说\n2. 表达理解',
          ai_partner_intro: '你的下属小李',
          tmip_definition: null,
          is_active: 1,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        }
      ];
      (db.all as jest.Mock).mockResolvedValue(mockScenarios);

      // Act
      const result = await manasimScenarioService.getAllScenarios();

      // Assert
      expect(db.all).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM manasim_scenarios'),
        expect.any(Array)
      );
      expect(result).toHaveLength(1);
      expect(result[0]!.task_title).toBe('分配额外任务');
      expect(result[0]!.is_active).toBe(true);
    });

    it('应该返回空数组当没有场景时', async () => {
      // Arrange
      (db.all as jest.Mock).mockResolvedValue([]);

      // Act
      const result = await manasimScenarioService.getAllScenarios();

      // Assert
      expect(result).toEqual([]);
    });
  });

  // ========== getScenarioById 测试 ==========
  describe('getScenarioById', () => {
    it('应该返回场景及其陪练角色', async () => {
      // Arrange
      const mockScenario: ManasimScenarioRow = {
        id: 'scenario-1',
        task_title: '分配额外任务',
        background: '你是一名初级经理...',
        background_thirdperson: '这是一个关于任务分配的场景...',
        learner_goal: '成功分配任务',
        key_strategies: '',
        ai_partner_intro: '',
        tmip_definition: null,
        is_active: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };
      
      const mockPartner: ManasimPartnerRow = {
        id: 'partner-1',
        scenario_id: 'scenario-1',
        name: '小李',
        age: 28,
        position: '高级工程师',
        career_length: '5年',
        tenure: '3年',
        bio: '小李是一名资深员工...',
        hidden_info: '你是小李的直属领导',
        verbal_language_styles: '简洁直接',
        non_verbal_language_styles: '表情稳重',
        key_behaviours: JSON.stringify([
          {
            id: 'PKB1',
            name: '释义确认',
            levels: [
              { level: '优秀', leader_performance: '用自己的话复述', reaction: '感到被理解' }
            ]
          }
        ]),
        negative_behaviours: JSON.stringify([
          { id: 'NKB_强压命令', name: '强压命令', trigger: '使用命令式语言', reaction: '态度封闭' }
        ]),
        initial_status: JSON.stringify({ trust_level: 3, emotional_state: '中立', concerns: ['工作量'] }),
        first_line: '领导，您找我？',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };

      (db.get as jest.Mock)
        .mockResolvedValueOnce(mockScenario)  // 第一次调用获取场景
        .mockResolvedValueOnce(mockPartner);  // 第二次调用获取陪练角色

      // Act
      const result = await manasimScenarioService.getScenarioById('scenario-1');

      // Assert
      expect(result.scenario.task_title).toBe('分配额外任务');
      expect(result.partner).toBeDefined();
      expect(result.partner?.name).toBe('小李');
      expect(result.partner?.key_behaviours).toHaveLength(1);
      expect(result.partner?.key_behaviours[0]!.id).toBe('PKB1');
    });

    it('当场景不存在时应该抛出错误', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act & Assert
      await expect(manasimScenarioService.getScenarioById('non-existent'))
        .rejects.toThrow();
    });

    it('场景存在但没有陪练角色时应该返回 partner 为 null', async () => {
      // Arrange
      const mockScenario: ManasimScenarioRow = {
        id: 'scenario-1',
        task_title: '分配额外任务',
        background: '...',
        background_thirdperson: '...',
        learner_goal: '...',
        key_strategies: '',
        ai_partner_intro: '',
        tmip_definition: null,
        is_active: 1,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };

      (db.get as jest.Mock)
        .mockResolvedValueOnce(mockScenario)
        .mockResolvedValueOnce(undefined);  // 没有陪练角色

      // Act
      const result = await manasimScenarioService.getScenarioById('scenario-1');

      // Assert
      expect(result.scenario).toBeDefined();
      expect(result.partner).toBeNull();
    });
  });

  // ========== createScenario 测试 ==========
  describe('createScenario', () => {
    it('应该成功创建场景和陪练角色', async () => {
      // Arrange
      const scenarioData = {
        task_title: '新场景',
        background: '背景描述',
        background_thirdperson: '第三人称背景',
        learner_goal: '学习目标'
      };
      
      const partnerData = {
        name: '新角色',
        bio: '角色说明',
        key_behaviours: [{ id: 'PKB1', name: '测试行为', levels: [] }],
        negative_behaviours: [],
        initial_status: { trust_level: 3, emotional_state: '中立', concerns: [] }
      };

      (db.run as jest.Mock).mockResolvedValue(undefined);
      (db.get as jest.Mock).mockResolvedValue({
        id: expect.any(String),
        ...scenarioData,
        is_active: 1,
        created_at: expect.any(String),
        updated_at: expect.any(String)
      });

      // Act
      const result = await manasimScenarioService.createScenario(scenarioData, partnerData);

      // Assert
      expect(db.run).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it('应该能只创建场景不创建陪练角色', async () => {
      // Arrange
      const scenarioData = {
        task_title: '新场景',
        background: '背景描述',
        background_thirdperson: '第三人称背景',
        learner_goal: '学习目标'
      };

      (db.run as jest.Mock).mockResolvedValue(undefined);

      // Act
      await manasimScenarioService.createScenario(scenarioData);

      // Assert
      // 应该只调用一次 db.run（创建场景），不创建陪练角色
      expect(db.run).toHaveBeenCalledTimes(1);
    });
  });

  // ========== deleteScenario 测试 ==========
  describe('deleteScenario', () => {
    it('应该成功删除场景', async () => {
      // Arrange
      const mockScenario: ManasimScenarioRow = {
        id: 'scenario-1',
        task_title: '要删除的场景',
        background: '',
        background_thirdperson: '',
        learner_goal: '',
        key_strategies: '',
        ai_partner_intro: '',
        tmip_definition: null,
        is_active: 1,
        created_at: '',
        updated_at: ''
      };
      
      (db.get as jest.Mock).mockResolvedValue(mockScenario);
      (db.run as jest.Mock).mockResolvedValue(undefined);

      // Act
      await manasimScenarioService.deleteScenario('scenario-1');

      // Assert
      expect(db.run).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM manasim_scenarios'),
        ['scenario-1']
      );
    });

    it('当场景不存在时应该抛出错误', async () => {
      // Arrange
      (db.get as jest.Mock).mockResolvedValue(undefined);

      // Act & Assert
      await expect(manasimScenarioService.deleteScenario('non-existent'))
        .rejects.toThrow();
    });
  });
});










