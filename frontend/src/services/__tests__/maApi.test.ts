/**
 * MA API 服务测试
 * 
 * 测试 API 端点调用是否正确
 */

// 使用 jest 工厂函数方式 mock axios
jest.mock('axios', () => {
  const mockAxiosInstance = {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() }
    }
  };
  
  return {
    create: jest.fn(() => mockAxiosInstance),
    __mockInstance: mockAxiosInstance
  };
});

// 获取 mock 实例
const axios = require('axios');
const mockAxiosInstance = axios.__mockInstance;

// 现在导入要测试的模块
import { maApi } from '../maApi';

describe('MA API Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== 行为准则 API 测试 ==========
  describe('behaviorPrinciples', () => {
    it('getAll 应该调用正确的端点', async () => {
      const mockResponse = { data: { data: [] } };
      mockAxiosInstance.get.mockResolvedValue(mockResponse);

      await maApi.behaviorPrinciples.getAll();

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/ma/behavior-principles');
    });

    it('getByStageType 应该调用正确的端点', async () => {
      const mockResponse = { data: { data: {} } };
      mockAxiosInstance.get.mockResolvedValue(mockResponse);

      await maApi.behaviorPrinciples.getByStageType('opening');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/ma/behavior-principles/stage/opening');
    });

    it('update 应该调用正确的端点和数据', async () => {
      const mockResponse = { data: { data: {} } };
      mockAxiosInstance.put.mockResolvedValue(mockResponse);

      await maApi.behaviorPrinciples.update('1', { principlesContent: '新内容' });

      expect(mockAxiosInstance.put).toHaveBeenCalledWith(
        '/ma/behavior-principles/1',
        { principlesContent: '新内容' }
      );
    });
  });

  // ========== MA 提示词 API 测试 ==========
  describe('prompts', () => {
    it('getAll 应该调用正确的端点', async () => {
      const mockResponse = { data: { data: [] } };
      mockAxiosInstance.get.mockResolvedValue(mockResponse);

      await maApi.prompts.getAll();

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/ma/prompts');
    });

    it('getByType 应该调用正确的端点', async () => {
      const mockResponse = { data: { data: {} } };
      mockAxiosInstance.get.mockResolvedValue(mockResponse);

      await maApi.prompts.getByType('facilitator');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/ma/prompts/type/facilitator');
    });

    it('update 应该调用正确的端点和数据', async () => {
      const mockResponse = { data: { data: {} } };
      mockAxiosInstance.put.mockResolvedValue(mockResponse);

      await maApi.prompts.update('1', { template: '新模板' });

      expect(mockAxiosInstance.put).toHaveBeenCalledWith(
        '/ma/prompts/1',
        { template: '新模板' }
      );
    });
  });

  // ========== MA 对话 API 测试 ==========
  describe('conversations', () => {
    it('getAll 应该调用正确的端点', async () => {
      const mockResponse = { data: { data: [] } };
      mockAxiosInstance.get.mockResolvedValue(mockResponse);

      await maApi.conversations.getAll();

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/ma/conversations');
    });

    it('getById 应该调用正确的端点', async () => {
      const mockResponse = { data: { data: {} } };
      mockAxiosInstance.get.mockResolvedValue(mockResponse);

      await maApi.conversations.getById('conv-1');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/ma/conversations/conv-1');
    });

    it('create 应该调用正确的端点和数据', async () => {
      const mockResponse = { data: { data: {} } };
      mockAxiosInstance.post.mockResolvedValue(mockResponse);

      await maApi.conversations.create({ sceneId: 'scene-1', name: '测试对话' });

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        '/ma/conversations',
        { sceneId: 'scene-1', name: '测试对话' }
      );
    });

    it('sendMessage 应该调用正确的端点和数据', async () => {
      const mockResponse = { data: { data: {} } };
      mockAxiosInstance.post.mockResolvedValue(mockResponse);

      await maApi.conversations.sendMessage('conv-1', { content: '你好' });

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        '/ma/conversations/conv-1/messages',
        { content: '你好' }
      );
    });

    it('sendMessage 应该支持指定模型', async () => {
      const mockResponse = { data: { data: {} } };
      mockAxiosInstance.post.mockResolvedValue(mockResponse);

      await maApi.conversations.sendMessage('conv-1', { content: '你好', model: 'gpt-4' });

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        '/ma/conversations/conv-1/messages',
        { content: '你好', model: 'gpt-4' }
      );
    });
  });
});

