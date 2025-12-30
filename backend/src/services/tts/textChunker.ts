/**
 * Text Chunker - 按自然边界分割文本流
 * 
 * 移植自 Python 实现 (streaming_TTS/backend/chunker.py)
 * 
 * 策略：
 * - 首包策略：尽可能短，8-10 字即可触发，减少首音频延迟
 * - 强标点（。！？.!?）：立即触发
 * - 弱标点（，；：、,;:）：满足最小长度后触发
 * - 最大长度：防止 chunk 过大
 */

export interface ChunkConfig {
  // 中文配置
  minCharsCn: number;   // 最小字符数（中文）
  maxCharsCn: number;   // 最大字符数（中文）
  
  // 首包更激进的配置
  firstChunkMinCn: number;
}

const DEFAULT_CONFIG: ChunkConfig = {
  minCharsCn: 12,
  maxCharsCn: 60,
  firstChunkMinCn: 8
};

export class TextChunker {
  // 强标点（立即触发）
  private static readonly STRONG_PUNCTUATION = new Set(['。', '！', '？', '.', '!', '?']);
  
  // 弱标点（满足最小长度后触发）
  private static readonly WEAK_PUNCTUATION = new Set(['，', '；', '：', '、', ',', ';', ':']);
  
  private config: ChunkConfig;
  private buffer: string = '';
  private isFirstChunk: boolean = true;
  private totalCharsSent: number = 0;

  constructor(config?: Partial<ChunkConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 重置状态
   */
  reset(): void {
    this.buffer = '';
    this.isFirstChunk = true;
    this.totalCharsSent = 0;
  }

  /**
   * 统计有效字符数（中文字符 + 英文单词）
   */
  private countChars(text: string): number {
    const cnChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const enWords = (text.match(/[a-zA-Z]+/g) || []).length;
    return cnChars + enWords;
  }

  /**
   * 获取当前最小字符阈值
   */
  private getMinChars(): number {
    if (this.isFirstChunk) {
      return this.config.firstChunkMinCn;
    }
    return this.config.minCharsCn;
  }

  /**
   * 获取当前最大字符阈值
   */
  private getMaxChars(): number {
    return this.config.maxCharsCn;
  }

  /**
   * 找到最佳分割点
   * 
   * 优先级：
   * 1. 强标点
   * 2. 弱标点（需满足最小长度）
   * 3. 超过最大长度时强制分割
   */
  private findBestSplitPoint(text: string): number | null {
    const minChars = this.getMinChars();
    const maxChars = this.getMaxChars();
    const currentLen = this.countChars(text);

    // 1. 查找强标点
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char && TextChunker.STRONG_PUNCTUATION.has(char)) {
        const prefixLen = this.countChars(text.slice(0, i + 1));
        // 强标点：只要出现就可以分割（首包策略）
        if (prefixLen >= minChars || this.isFirstChunk) {
          return i + 1;
        }
      }
    }

    // 2. 查找弱标点（需满足最小长度）
    if (currentLen >= minChars) {
      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char && TextChunker.WEAK_PUNCTUATION.has(char)) {
          const prefixLen = this.countChars(text.slice(0, i + 1));
          if (prefixLen >= minChars) {
            return i + 1;
          }
        }
      }
    }

    // 3. 超过最大长度，查找任意合理分割点
    if (currentLen >= maxChars) {
      // 从后往前找最近的标点
      for (let i = text.length - 1; i >= 0; i--) {
        const char = text[i];
        if (char && (TextChunker.STRONG_PUNCTUATION.has(char) || TextChunker.WEAK_PUNCTUATION.has(char))) {
          return i + 1;
        }
      }

      // 没有标点，找空格
      for (let i = text.length - 1; i >= 0; i--) {
        if (text[i] === ' ') {
          return i + 1;
        }
      }

      // 强制分割
      return maxChars;
    }

    return null;
  }

  /**
   * 添加一个 token，返回可能产生的 chunk 列表
   * 
   * @param token LLM 输出的单个 token
   * @returns 完整的文本块列表（可供 TTS 合成）
   */
  addToken(token: string): string[] {
    this.buffer += token;
    const chunks: string[] = [];

    // 持续检查是否可以输出 chunk
    while (true) {
      const splitPoint = this.findBestSplitPoint(this.buffer);

      if (splitPoint === null) {
        break;
      }

      // 提取 chunk
      const chunk = this.buffer.slice(0, splitPoint).trim();
      this.buffer = this.buffer.slice(splitPoint).trimStart();

      if (chunk) {
        this.isFirstChunk = false;
        this.totalCharsSent += chunk.length;
        chunks.push(chunk);
      }
    }

    return chunks;
  }

  /**
   * 强制输出剩余缓冲区内容
   * 用于 LLM 输出结束时
   */
  flush(): string | null {
    const trimmed = this.buffer.trim();
    if (trimmed) {
      const chunk = trimmed;
      this.buffer = '';
      return chunk;
    }
    return null;
  }

  /**
   * 获取当前状态信息（用于调试）
   */
  getStats(): { buffer: string; isFirstChunk: boolean; totalCharsSent: number } {
    return {
      buffer: this.buffer,
      isFirstChunk: this.isFirstChunk,
      totalCharsSent: this.totalCharsSent
    };
  }
}

/**
 * 便捷函数：将 token 流转换为 chunk 流
 */
export async function* chunkTokenStream(
  tokens: AsyncIterable<string>,
  config?: Partial<ChunkConfig>
): AsyncGenerator<string, void, unknown> {
  const chunker = new TextChunker(config);

  for await (const token of tokens) {
    const chunks = chunker.addToken(token);
    for (const chunk of chunks) {
      yield chunk;
    }
  }

  // 输出剩余内容
  const finalChunk = chunker.flush();
  if (finalChunk) {
    yield finalChunk;
  }
}

