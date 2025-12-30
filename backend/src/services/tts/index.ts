/**
 * TTS 模块导出
 */

export { TextChunker, ChunkConfig, chunkTokenStream } from './textChunker';
export { 
  ElevenLabsTTSClient, 
  TTSConfig, 
  VoiceSettings, 
  textToSpeechStream 
} from './elevenLabsClient';
export { 
  StreamingTTSProcessor, 
  StreamingTTSConfig, 
  StreamingTTSEvent,
  createStreamingTTSProcessor 
} from './streamingTTSService';

