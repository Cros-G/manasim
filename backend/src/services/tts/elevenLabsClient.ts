/**
 * ElevenLabs WebSocket TTS Client
 * 
 * 移植自 Python 实现 (streaming_TTS/backend/tts_client.py)
 * 
 * 使用 WebSocket 实现真正的双向流式：
 * - 边发送文本边接收音频
 * - 支持 flush 强制输出
 * - 支持取消/打断
 */

import WebSocket from 'ws';

export interface VoiceSettings {
  stability: number;
  similarityBoost: number;
  style: number;
  useSpeakerBoost: boolean;
  speed: number;
}

export interface TTSConfig {
  voiceId: string;
  modelId: string;
  outputFormat: string;
  chunkLengthSchedule: number[];
  voiceSettings: VoiceSettings;
}

const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  stability: 0.5,
  similarityBoost: 0.8,
  style: 0.0,
  useSpeakerBoost: false,
  speed: 1.0
};

const DEFAULT_TTS_CONFIG: TTSConfig = {
  voiceId: 'pNInz6obpgDQGcFmaJgB', // Adam
  modelId: 'eleven_flash_v2_5',   // 低延迟模型
  outputFormat: 'mp3_44100_128',   // 高质量 MP3
  chunkLengthSchedule: [50, 120, 160, 250],
  voiceSettings: DEFAULT_VOICE_SETTINGS
};

export class ElevenLabsTTSClient {
  private apiKey: string;
  private config: TTSConfig;
  private ws: WebSocket | null = null;
  private isCancelled: boolean = false;
  private audioQueue: Buffer[] = [];
  private resolveAudio: ((value: Buffer | null) => void) | null = null;
  private isConnected: boolean = false;
  private isFinal: boolean = false;

  constructor(apiKey: string, config?: Partial<TTSConfig>) {
    this.apiKey = apiKey;
    this.config = {
      ...DEFAULT_TTS_CONFIG,
      ...config,
      voiceSettings: {
        ...DEFAULT_VOICE_SETTINGS,
        ...config?.voiceSettings
      }
    };
  }

  /**
   * 构建 WebSocket URI
   */
  private buildUri(): string {
    return (
      `wss://api.elevenlabs.io/v1/text-to-speech/` +
      `${this.config.voiceId}/stream-input` +
      `?model_id=${this.config.modelId}` +
      `&output_format=${this.config.outputFormat}`
    );
  }

  /**
   * 构建初始化消息
   */
  private buildInitMessage(): object {
    return {
      text: ' ', // 初始空格，保持连接
      voice_settings: {
        stability: this.config.voiceSettings.stability,
        similarity_boost: this.config.voiceSettings.similarityBoost,
        style: this.config.voiceSettings.style,
        use_speaker_boost: this.config.voiceSettings.useSpeakerBoost,
        speed: this.config.voiceSettings.speed
      },
      generation_config: {
        chunk_length_schedule: this.config.chunkLengthSchedule
      },
      xi_api_key: this.apiKey
    };
  }

  /**
   * 建立 WebSocket 连接
   */
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const uri = this.buildUri();
      console.log('🔊 [TTS] 连接 ElevenLabs WebSocket:', uri.substring(0, 80) + '...');
      
      this.ws = new WebSocket(uri);
      this.isCancelled = false;
      this.isFinal = false;
      this.audioQueue = [];

      this.ws.on('open', () => {
        console.log('🔊 [TTS] WebSocket 已连接');
        // 发送初始化消息
        const initMsg = this.buildInitMessage();
        this.ws?.send(JSON.stringify(initMsg));
        this.isConnected = true;
        resolve();
      });

      this.ws.on('message', (data: WebSocket.Data) => {
        try {
          const message = JSON.parse(data.toString());
          
          if (message.audio) {
            // 解码 base64 音频数据
            const audioBytes = Buffer.from(message.audio, 'base64');
            this.audioQueue.push(audioBytes);
            
            // 如果有等待的 resolver，立即发送
            if (this.resolveAudio) {
              const resolve = this.resolveAudio;
              this.resolveAudio = null;
              resolve(this.audioQueue.shift() || null);
            }
          }
          
          if (message.isFinal) {
            console.log('🔊 [TTS] 收到结束信号');
            this.isFinal = true;
            // 通知等待的 resolver
            if (this.resolveAudio) {
              const resolve = this.resolveAudio;
              this.resolveAudio = null;
              resolve(null);
            }
          }
        } catch (e) {
          console.error('🔊 [TTS] 解析消息失败:', e);
        }
      });

      this.ws.on('error', (error) => {
        console.error('🔊 [TTS] WebSocket 错误:', error);
        this.isConnected = false;
        reject(error);
      });

      this.ws.on('close', () => {
        console.log('🔊 [TTS] WebSocket 已关闭');
        this.isConnected = false;
        this.isFinal = true;
        // 通知等待的 resolver
        if (this.resolveAudio) {
          const resolve = this.resolveAudio;
          this.resolveAudio = null;
          resolve(null);
        }
      });
    });
  }

  /**
   * 关闭连接
   */
  async disconnect(): Promise<void> {
    if (this.ws) {
      try {
        // 发送空字符串关闭连接
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ text: '' }));
        }
        this.ws.close();
      } catch {
        // 忽略
      } finally {
        this.ws = null;
        this.isConnected = false;
      }
    }
  }

  /**
   * 取消当前合成（用于用户打断）
   */
  async cancel(): Promise<void> {
    this.isCancelled = true;
    await this.disconnect();
  }

  /**
   * 发送文本进行合成
   * 
   * @param text 要合成的文本
   * @param flush 是否强制立即生成（不等缓冲区满）
   */
  async sendText(text: string, flush: boolean = false): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket not connected');
    }

    const message: { text: string; flush?: boolean } = { text };
    if (flush) {
      message.flush = true;
    }

    this.ws.send(JSON.stringify(message));
  }

  /**
   * 接收音频数据流
   */
  async *receiveAudio(): AsyncGenerator<Buffer, void, unknown> {
    while (!this.isCancelled && !this.isFinal) {
      // 先检查队列中是否有数据
      if (this.audioQueue.length > 0) {
        yield this.audioQueue.shift()!;
        continue;
      }

      // 如果已结束，退出
      if (this.isFinal) {
        break;
      }

      // 等待新数据
      const audio = await new Promise<Buffer | null>((resolve) => {
        // 设置超时
        const timeout = setTimeout(() => {
          if (this.resolveAudio === resolve) {
            this.resolveAudio = null;
            resolve(null);
          }
        }, 30000); // 30秒超时

        this.resolveAudio = (value) => {
          clearTimeout(timeout);
          resolve(value);
        };
      });

      if (audio === null) {
        // 超时或结束
        if (!this.isFinal && this.ws && this.ws.readyState === WebSocket.OPEN) {
          // 发送心跳保持连接
          try {
            this.ws.send(JSON.stringify({ text: ' ' }));
          } catch {
            break;
          }
        } else {
          break;
        }
      } else {
        yield audio;
      }
    }

    // 输出剩余的队列内容
    while (this.audioQueue.length > 0) {
      yield this.audioQueue.shift()!;
    }
  }

  /**
   * 发送结束信号
   */
  async sendEndSignal(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ text: '' }));
    }
  }

  /**
   * 检查是否已连接
   */
  isReady(): boolean {
    return this.isConnected && this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}

/**
 * 便捷函数：简单的流式 TTS
 */
export async function* textToSpeechStream(
  text: string,
  apiKey: string,
  config?: Partial<TTSConfig>
): AsyncGenerator<Buffer, void, unknown> {
  const client = new ElevenLabsTTSClient(apiKey, config);
  await client.connect();

  try {
    await client.sendText(text, true);
    await client.sendEndSignal();

    for await (const audio of client.receiveAudio()) {
      yield audio;
    }
  } finally {
    await client.disconnect();
  }
}

