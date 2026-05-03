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

// jsdom 缺 TextDecoder（sendMessageStream 使用），用 Node 内置补齐
import { TextDecoder } from 'util';
(globalThis as any).TextDecoder = TextDecoder;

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

    // ========== Bug: sendMessageStream 应支持 AbortSignal 透传给 fetch ==========
    describe('sendMessageStream（AbortSignal 回归）', () => {
      let originalFetch: typeof globalThis.fetch;

      beforeEach(() => {
        originalFetch = globalThis.fetch;
      });

      afterEach(() => {
        globalThis.fetch = originalFetch;
      });

      it('调用时应把传入的 AbortSignal 透传给 fetch', async () => {
        // Arrange：mock fetch 返回最小的 SSE 响应（立即结束）
        const fetchMock = jest.fn().mockResolvedValue({
          ok: true,
          status: 200,
          body: {
            getReader: () => ({
              read: jest.fn().mockResolvedValue({ done: true, value: undefined }),
              releaseLock: jest.fn(),
            }),
          },
        });
        globalThis.fetch = fetchMock as any;

        const controller = new AbortController();

        // Act：消费 generator
        const gen = maApi.conversations.sendMessageStream(
          'conv-1',
          '你好',
          'qwen-plus',
          'single',
          controller.signal,
        );
        // 必须迭代以触发 fetch 调用
        for await (const _ of gen) { /* drain */ }

        // Assert：fetch 收到 signal
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const fetchOptions = fetchMock.mock.calls[0][1];
        expect(fetchOptions.signal).toBe(controller.signal);
        // 同时仍包含其他必要字段
        expect(fetchOptions.method).toBe('POST');
        expect(JSON.parse(fetchOptions.body)).toEqual({
          content: '你好',
          model: 'qwen-plus',
          facilitatorMode: 'single',
        });
      });

      it('不传 signal 时应正常工作（向后兼容）', async () => {
        const fetchMock = jest.fn().mockResolvedValue({
          ok: true,
          status: 200,
          body: {
            getReader: () => ({
              read: jest.fn().mockResolvedValue({ done: true, value: undefined }),
              releaseLock: jest.fn(),
            }),
          },
        });
        globalThis.fetch = fetchMock as any;

        const gen = maApi.conversations.sendMessageStream('conv-1', '你好');
        for await (const _ of gen) { /* drain */ }

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const fetchOptions = fetchMock.mock.calls[0][1];
        // signal 字段不必存在，或为 undefined
        expect(fetchOptions.signal).toBeUndefined();
      });
    });
  });
});

