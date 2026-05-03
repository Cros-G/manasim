jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn(),
  },
}));

jest.mock('../../src/services/systemSettingsService', () => ({
  systemSettingsService: {
    getActiveMAVariant: jest.fn(),
  },
}));

jest.mock('../../src/services/variableService', () => ({
  variableService: {
    getCurrentDate: jest.fn(() => {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }),
  },
}));

import { db } from '../../src/models/database';
import { promptService } from '../../src/services/promptService';
import { systemSettingsService } from '../../src/services/systemSettingsService';

const mockDb = db as jest.Mocked<typeof db>;
const mockSystemSettingsService = systemSettingsService as jest.Mocked<typeof systemSettingsService>;

describe('promptService current_date variable', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockSystemSettingsService.getActiveMAVariant.mockResolvedValue('classic');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('replaceTemplateVariables', () => {
    it('应该为 {{current_date}} 自动注入本地日期', () => {
      jest.setSystemTime(new Date(2026, 0, 2, 9, 30, 0));

      const result = promptService.replaceTemplateVariables(
        '今天是{{current_date}}，主题是{{topic}}。',
        { topic: '时间感知' }
      );

      expect(result).toBe('今天是2026-01-02，主题是时间感知。');
    });

    it('应该忽略调用方传入的旧 current_date 并使用真实日期', () => {
      jest.setSystemTime(new Date(2026, 2, 10, 8, 0, 0));

      const result = promptService.replaceTemplateVariables(
        '系统日期：{{current_date}}',
        { current_date: '1999-01-01' }
      );

      expect(result).toBe('系统日期：2026-03-10');
    });

    it('应该在替换 current_date 时保留未知变量占位符', () => {
      jest.setSystemTime(new Date(2026, 10, 9, 18, 0, 0));

      const result = promptService.replaceTemplateVariables(
        '{{current_date}} / {{unknown_var}} / {{current_date}}',
        {}
      );

      expect(result).toBe('2026-11-09 / {{unknown_var}} / 2026-11-09');
    });
  });

  describe('renderPrompt', () => {
    it('应该在 ${} 模板中自动注入 current_date', async () => {
      jest.setSystemTime(new Date(2026, 0, 2, 9, 30, 0));
      mockDb.get.mockResolvedValue({
        id: 'prompt-1',
        name: '系统提示词',
        category: 'system',
        template: '今天是${current_date}，用户：${name}',
        version: 1,
        is_active: 1,
        variables: '[]',
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      } as never);

      const result = await promptService.renderPrompt('system', { name: '测试用户' });

      expect(result).toBe('今天是2026-01-02，用户：测试用户');
    });

    it('应该在 variant 回退分支中继续注入 current_date', async () => {
      jest.setSystemTime(new Date(2026, 4, 6, 12, 0, 0));
      mockDb.get
        .mockResolvedValueOnce(undefined as never)
        .mockResolvedValueOnce({
          id: 'prompt-2',
          name: '系统提示词',
          category: 'system',
          template: '日期：${current_date}',
          version: 1,
          is_active: 1,
          variables: '[]',
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        } as never);

      const result = await promptService.renderPrompt('system', {});

      expect(result).toBe('日期：2026-05-06');
    });

    it('在没有激活提示词时应该抛出错误', async () => {
      mockDb.get
        .mockResolvedValueOnce(undefined as never)
        .mockResolvedValueOnce(undefined as never);

      await expect(promptService.renderPrompt('system', {}))
        .rejects
        .toThrow('没有找到激活的system类型提示词');
    });
  });
});
