/**
 * Streaming TTS Service
 * 
 * 整合 ManaSim 对话流 + TextChunker + ElevenLabs TTS
 * 实现：LLM 流式输出 → 自然边界分段 → 实时语音合成
 */

import { TextChunker, ChunkConfig } from './textChunker';
import { ElevenLabsTTSClient, TTSConfig } from './elevenLabsClient';

export interface StreamingTTSConfig {
  // TTS 配置
  tts: Partial<TTSConfig>;
  // Chunker 配置
  chunker: Partial<ChunkConfig>;
}

export interface StreamingTTSEvent {
  type: 'text' | 'chunk' | 'audio' | 'done' | 'error';
  content?: string;      // text/chunk 类型时的文本内容
  data?: string;         // audio 类型时的 base64 音频数据
  message?: string;      // error 类型时的错误信息
}

/**
 * 流式 TTS 处理器
 * 
 * 将 LLM token 流转换为音频流
 */
export class StreamingTTSProcessor {
  private apiKey: string;
  private config: StreamingTTSConfig;
  private chunker: TextChunker;
  private ttsClient: ElevenLabsTTSClient | null = null;
  private isProcessing: boolean = false;

  constructor(apiKey: string, config?: Partial<StreamingTTSConfig>) {
    this.apiKey = apiKey;
    this.config = {
      tts: config?.tts || {},
      chunker: config?.chunker || {}
    };
    this.chunker = new TextChunker(this.config.chunker);
  }

  /**
   * 处理 LLM token 流，生成事件流
   * 
   * @param tokenStream LLM 输出的 token 流
   * @yields StreamingTTSEvent 事件流
   */
  async *process(
    tokenStream: AsyncIterable<string>
  ): AsyncGenerator<StreamingTTSEvent, void, unknown> {
    if (this.isProcessing) {
      yield { type: 'error', message: '已有处理中的请求' };
      return;
    }

    this.isProcessing = true;
    this.chunker.reset();
    let fullText = '';

    try {
      // 初始化 TTS 客户端
      if (this.apiKey) {
        this.ttsClient = new ElevenLabsTTSClient(this.apiKey, this.config.tts);
        await this.ttsClient.connect();
        console.log('🔊 [StreamingTTS] TTS 客户端已连接');
      }

      // 启动音频接收任务（并行）
      const audioEvents: StreamingTTSEvent[] = [];
      let audioTaskDone = false;
      
      const audioTask = this.ttsClient 
        ? (async () => {
            try {
              for await (const audioBuffer of this.ttsClient!.receiveAudio()) {
                const base64Audio = audioBuffer.toString('base64');
                audioEvents.push({ type: 'audio', data: base64Audio });
              }
            } catch (e) {
              console.error('🔊 [StreamingTTS] 音频接收错误:', e);
            } finally {
              audioTaskDone = true;
            }
          })()
        : Promise.resolve();

      // 处理 token 流
      for await (const token of tokenStream) {
        fullText += token;

        // 发送实时文字事件
        yield { type: 'text', content: token };

        // 通过 Chunker 处理
        const chunks = this.chunker.addToken(token);
        for (const chunk of chunks) {
          console.log('📦 [StreamingTTS] Chunk:', chunk);
          yield { type: 'chunk', content: chunk };

          // 发送给 TTS
          if (this.ttsClient && this.ttsClient.isReady()) {
            await this.ttsClient.sendText(chunk, true);
          }
        }

        // 检查是否有待发送的音频事件
        while (audioEvents.length > 0) {
          yield audioEvents.shift()!;
        }
      }

      // 处理剩余缓冲区
      const finalChunk = this.chunker.flush();
      if (finalChunk) {
        console.log('📦 [StreamingTTS] Final Chunk:', finalChunk);
        yield { type: 'chunk', content: finalChunk };
        
        if (this.ttsClient && this.ttsClient.isReady()) {
          await this.ttsClient.sendText(finalChunk, true);
        }
      }

      // 发送 TTS 结束信号
      if (this.ttsClient && this.ttsClient.isReady()) {
        await this.ttsClient.sendEndSignal();
      }

      // 等待音频任务完成，同时 yield 剩余音频事件
      while (!audioTaskDone || audioEvents.length > 0) {
        if (audioEvents.length > 0) {
          yield audioEvents.shift()!;
        } else {
          // 短暂等待
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }

      // 等待音频任务完全结束
      await audioTask;

      console.log(`✅ [StreamingTTS] 处理完成，共 ${fullText.length} 字`);
      yield { type: 'done' };

    } catch (error) {
      console.error('❌ [StreamingTTS] 处理错误:', error);
      yield { 
        type: 'error', 
        message: error instanceof Error ? error.message : '处理失败' 
      };
    } finally {
      this.isProcessing = false;
      if (this.ttsClient) {
        await this.ttsClient.disconnect();
        this.ttsClient = null;
      }
    }
  }

  /**
   * 取消当前处理
   */
  async cancel(): Promise<void> {
    if (this.ttsClient) {
      await this.ttsClient.cancel();
    }
    this.isProcessing = false;
  }
}

/**
 * 创建流式 TTS 处理器
 */
export function createStreamingTTSProcessor(
  apiKey: string,
  config?: Partial<StreamingTTSConfig>
): StreamingTTSProcessor {
  return new StreamingTTSProcessor(apiKey, config);
}

