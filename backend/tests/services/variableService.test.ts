jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn(),
  },
}));

jest.mock('../../src/services/sceneService', () => ({
  sceneService: {
    getSceneById: jest.fn(),
  },
}));

import { db } from '../../src/models/database';
import { variableService } from '../../src/services/variableService';
import { sceneService } from '../../src/services/sceneService';

const mockDb = db as jest.Mocked<typeof db>;
const mockSceneService = sceneService as jest.Mocked<typeof sceneService>;

describe('variableService.generateKeyMessagesWithSemanticPointIds', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('应该生成带语义点 ID 的结构化文本', async () => {
    mockSceneService.getSceneById.mockResolvedValue({
      id: 'scene-1',
      name: '场景1',
      description: 'desc',
      mode: 'freeform',
      created_at: new Date(),
      updated_at: new Date(),
      keyMessages: [
        {
          id: 'msg_alpha',
          content: '介绍产品的核心价值',
          semanticPoints: ['说明产品优势', '强调适用人群'],
        },
      ],
    } as any);

    const result = await variableService.generateKeyMessagesWithSemanticPointIds('scene-1');

    expect(result).toContain('msg_alpha');
    expect(result).toContain('介绍产品的核心价值');
    expect(result).toContain('msg_alpha_sp1');
    expect(result).toContain('说明产品优势');
    expect(result).toContain('msg_alpha_sp2');
    expect(result).toContain('强调适用人群');
  });

  it('应该按 messageIds 过滤待评估信息', async () => {
    mockSceneService.getSceneById.mockResolvedValue({
      id: 'scene-1',
      name: '场景1',
      description: 'desc',
      mode: 'freeform',
      created_at: new Date(),
      updated_at: new Date(),
      keyMessages: [
        {
          id: 'msg_keep',
          content: '保留的信息',
          semanticPoints: ['保留语义点'],
        },
        {
          id: 'msg_skip',
          content: '不保留的信息',
          semanticPoints: ['跳过语义点'],
        },
      ],
    } as any);

    const result = await variableService.generateKeyMessagesWithSemanticPointIds('scene-1', ['msg_keep']);

    expect(result).toContain('msg_keep');
    expect(result).toContain('保留语义点');
    expect(result).not.toContain('msg_skip');
    expect(result).not.toContain('跳过语义点');
  });

  it('当场景没有关键信息时应该返回兜底文案', async () => {
    mockSceneService.getSceneById.mockResolvedValue({
      id: 'scene-1',
      name: '场景1',
      description: 'desc',
      mode: 'freeform',
      created_at: new Date(),
      updated_at: new Date(),
      keyMessages: [],
    } as any);

    const result = await variableService.generateKeyMessagesWithSemanticPointIds('scene-1');

    expect(result).toBe('无关键信息');
  });
});

describe('variableService.getSampleVariables', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('应该始终返回真实的 current_date 示例值', async () => {
    jest.setSystemTime(new Date(2026, 0, 2, 9, 30, 0));
    mockDb.all.mockResolvedValue([
      {
        id: 'var_role_name',
        name: 'role_name',
        default_value: '李主任',
        description: '角色名',
        category: 'role',
        is_system: 0,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ] as never);

    const result = await variableService.getSampleVariables();

    expect(result).toEqual({
      role_name: '李主任',
      current_date: '2026-01-02',
    });
  });

  it('应该用真实日期覆盖数据库中陈旧的 current_date 默认值', async () => {
    jest.setSystemTime(new Date(2026, 2, 10, 8, 0, 0));
    mockDb.all.mockResolvedValue([
      {
        id: 'var_current_date',
        name: 'current_date',
        default_value: '1999-01-01',
        description: '真实世界当前日期',
        category: 'system',
        is_system: 1,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ] as never);

    const result = await variableService.getSampleVariables();

    expect(result).toEqual({
      current_date: '2026-03-10',
    });
  });

  it('应该保留其他变量的默认值并使用 YYYY-MM-DD 格式输出 current_date', async () => {
    jest.setSystemTime(new Date(2026, 10, 9, 18, 0, 0));
    mockDb.all.mockResolvedValue([
      {
        id: 'var_role_name',
        name: 'role_name',
        default_value: '王经理',
        description: '角色名',
        category: 'role',
        is_system: 0,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'var_scene_name',
        name: 'scene.name',
        default_value: '季度回访',
        description: '场景名',
        category: 'scene',
        is_system: 0,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ] as never);

    const result = await variableService.getSampleVariables();

    expect(result).toEqual({
      role_name: '王经理',
      'scene.name': '季度回访',
      current_date: '2026-11-09',
    });
  });
});
