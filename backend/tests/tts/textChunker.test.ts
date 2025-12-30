/**
 * TextChunker 单元测试
 */

import { TextChunker } from '../../src/services/tts/textChunker';

describe('TextChunker', () => {
  let chunker: TextChunker;

  beforeEach(() => {
    chunker = new TextChunker();
  });

  describe('基本分块功能', () => {
    it('应该在强标点处分割', () => {
      const chunks: string[] = [];
      
      // 模拟逐字输入
      for (const char of '你好世界。再见。') {
        chunks.push(...chunker.addToken(char));
      }
      
      // 最后 flush
      const final = chunker.flush();
      if (final) chunks.push(final);

      // 验证
      expect(chunks.length).toBeGreaterThanOrEqual(1);
      expect(chunks.join('')).toBe('你好世界。再见。');
    });

    it('应该在弱标点处分割（满足最小长度后）', () => {
      const chunker = new TextChunker({ minCharsCn: 5, firstChunkMinCn: 4 });
      const chunks: string[] = [];
      
      for (const char of '这是一段测试文本，接下来还有更多内容。') {
        chunks.push(...chunker.addToken(char));
      }
      
      const final = chunker.flush();
      if (final) chunks.push(final);

      expect(chunks.length).toBeGreaterThanOrEqual(1);
    });

    it('首包策略：应该更早触发', () => {
      const chunker = new TextChunker({ firstChunkMinCn: 4, minCharsCn: 12 });
      const chunks: string[] = [];
      
      // 首包只需要 4 个字 + 句号即可触发
      for (const char of '你好。这是较长的第二句。') {
        chunks.push(...chunker.addToken(char));
      }
      
      const final = chunker.flush();
      if (final) chunks.push(final);

      // 首包应该在 "你好。" 处触发
      expect(chunks[0]).toBe('你好。');
    });
  });

  describe('边界情况', () => {
    it('空输入应返回空', () => {
      const chunks = chunker.addToken('');
      expect(chunks).toEqual([]);
    });

    it('flush 空缓冲区应返回 null', () => {
      const result = chunker.flush();
      expect(result).toBeNull();
    });

    it('reset 后应清空状态', () => {
      chunker.addToken('测试');
      chunker.reset();
      
      const stats = chunker.getStats();
      expect(stats.buffer).toBe('');
      expect(stats.isFirstChunk).toBe(true);
      expect(stats.totalCharsSent).toBe(0);
    });
  });

  describe('混合语言', () => {
    it('应该正确处理中英文混合', () => {
      const chunks: string[] = [];
      
      for (const char of 'Hello你好World世界。') {
        chunks.push(...chunker.addToken(char));
      }
      
      const final = chunker.flush();
      if (final) chunks.push(final);

      expect(chunks.join('')).toBe('Hello你好World世界。');
    });
  });
});

