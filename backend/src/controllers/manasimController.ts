/**
 * ManaSim 控制器
 * 
 * 处理 ManaSim 相关的 HTTP 请求
 */

import { Request, Response, NextFunction } from 'express';
import { manasimScenarioService } from '../services/manasimScenarioService';
import { manasimConversationService } from '../services/manasimConversationService';
import { manasimPromptService } from '../services/manasimPromptService';
import { manasimFacilitatorService } from '../services/manasimFacilitatorService';
import { manasimEvaluationService } from '../services/manasimEvaluationService';
import { manasimCommentService } from '../services/manasimCommentService';
import { systemSettingsService } from '../services/systemSettingsService';

/**
 * 获取所有场景
 */
export async function getAllScenarios(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scenarios = await manasimScenarioService.getAllScenarios();
    res.json({ success: true, data: scenarios });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取场景详情（含陪练角色）
 */
export async function getScenarioById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const result = await manasimScenarioService.getScenarioById(id);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 创建场景
 * 🆕 支持同时创建子能力关联
 */
export async function createScenario(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { scenario, partner, sub_capabilities } = req.body;
    const scenarioId = await manasimScenarioService.createScenario(scenario, partner, sub_capabilities);
    res.status(201).json({ success: true, data: { id: scenarioId } });
  } catch (error) {
    next(error);
  }
}

/**
 * 更新场景
 */
export async function updateScenario(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    await manasimScenarioService.updateScenario(id, req.body);
    res.json({ success: true, message: '场景更新成功' });
  } catch (error) {
    next(error);
  }
}

/**
 * 删除场景
 */
export async function deleteScenario(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    await manasimScenarioService.deleteScenario(id);
    res.json({ success: true, message: '场景删除成功' });
  } catch (error) {
    next(error);
  }
}

/**
 * 更新陪练角色
 */
export async function updatePartner(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    await manasimScenarioService.updatePartner(id, req.body);
    res.json({ success: true, message: '陪练角色更新成功' });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取所有对话
 */
export async function getAllConversations(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversations = await manasimConversationService.getAllConversations();
    res.json({ success: true, data: conversations });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取对话详情（含消息）
 */
export async function getConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const result = await manasimConversationService.getConversation(id);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 创建对话
 */
export async function createConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { scenario_id, name } = req.body;
    
    if (!scenario_id) {
      res.status(400).json({ success: false, message: '缺少 scenario_id' });
      return;
    }

    const result = await manasimConversationService.createConversation(scenario_id, name);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 发送消息并获取回复
 */
export async function sendMessage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const { content, model } = req.body;

    if (!content) {
      res.status(400).json({ success: false, message: '缺少消息内容' });
      return;
    }

    const result = await manasimConversationService.processReply(id, content, model);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 重新生成最后一条回复（V1 旧版本）
 */
export async function regenerateReply(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const { model } = req.body;

    const result = await manasimConversationService.regenerateLastReply(id, model);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 重新生成最后一条回复（V3 版本，使用 manager_v3 提示词）
 */
export async function regenerateReplyV3(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const { model } = req.body;

    const result = await manasimConversationService.regenerateLastReplyV3(id, model);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 准备编辑：删除最后一轮对话，恢复状态
 * 前端调用此方法后，用正常的流式发送 API 发送新内容
 */
export async function prepareEdit(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const result = await manasimConversationService.prepareEdit(id);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 删除对话
 */
export async function deleteConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    await manasimConversationService.deleteConversation(id);
    res.json({ success: true, message: '对话删除成功' });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取所有提示词
 */
export async function getAllPrompts(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prompts = await manasimPromptService.getAllPrompts();
    res.json({ success: true, data: prompts });
  } catch (error) {
    next(error);
  }
}

/**
 * 更新提示词
 */
export async function updatePrompt(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    await manasimPromptService.updatePrompt(id, req.body);
    res.json({ success: true, message: '提示词更新成功' });
  } catch (error) {
    next(error);
  }
}

/**
 * 删除提示词
 */
export async function deletePrompt(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    await manasimPromptService.deletePrompt(id);
    res.json({ success: true, message: '提示词删除成功' });
  } catch (error) {
    next(error);
  }
}

/**
 * 更新提示词排序
 */
export async function updatePromptSortOrder(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ success: false, error: '无效的排序数据' });
      return;
    }
    await manasimPromptService.updateSortOrder(items);
    res.json({ success: true, message: '排序更新成功' });
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// V2 TMI 状态模型接口
// ============================================================================

/**
 * V2: 发送消息并获取回复（使用 TMI 状态模型）
 */
export async function sendMessageV2(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const { content, model } = req.body;

    if (!content) {
      res.status(400).json({ success: false, message: '缺少消息内容' });
      return;
    }

    const result = await manasimConversationService.processMessageV2(id, content, model);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 发送消息并获取回复 (V3 优化版 - 2次AI调用)
 */
export async function sendMessageV3(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const { content, model } = req.body;

    if (!content) {
      res.status(400).json({ success: false, message: '缺少消息内容' });
      return;
    }

    const result = await manasimConversationService.processMessageV3(id, content, model);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * V3 流式发送消息（SSE）- AsyncGenerator 模式
 */
export async function sendMessageV3Stream(
  req: Request,
  res: Response,
  _next: NextFunction
): Promise<void> {
  const id = req.params['id'] as string;
  const { content, model, history_info } = req.body;

  if (!content) {
    res.status(400).json({ success: false, message: '缺少消息内容' });
    return;
  }

  // 设置 SSE 头
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  try {
    // 🔥 获取系统设置的提示词语言
    const promptLanguage = await systemSettingsService.getActiveManasimLanguage();
    console.log(`[ManaSim V3 Stream] 使用提示词语言: ${promptLanguage}`);
    
    // 使用 for await...of 遍历 AsyncGenerator（传入累积的 history_info 和语言设置）
    const stream = manasimConversationService.streamMessageV3(id, content, model, history_info || [], false, promptLanguage);
    
    for await (const event of stream) {
      // 每次 yield 都会暂停 generator，给 flush 机会
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
    
    res.end();
  } catch (error) {
    console.error('[ManaSim V3 Stream] 流式处理失败:', error);
    res.write(`data: ${JSON.stringify({ type: 'error', message: '流式处理失败' })}\n\n`);
    res.end();
  }
}

/**
 * 获取信息提取器结果（供 V3 模式前端轮询）
 */
// 用于跟踪哪些对话的信息提取器正在运行
const infoExtractorRunning = new Set<string>();

export function setInfoExtractorRunning(conversationId: string, running: boolean) {
  if (running) {
    infoExtractorRunning.add(conversationId);
  } else {
    infoExtractorRunning.delete(conversationId);
  }
}

export async function getInfoExtractorResult(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const result = manasimFacilitatorService.getInfoExtractorResult(id);
    
    if (result) {
      // 获取后清除缓存和运行状态
      manasimFacilitatorService.clearInfoExtractorCache(id);
      infoExtractorRunning.delete(id);
      res.json({ success: true, pending: false, data: result });
    } else if (infoExtractorRunning.has(id)) {
      // 正在运行中
      res.json({ success: true, pending: true, data: null });
    } else {
      // 已经结束（可能已被获取或从未启动）
      res.json({ success: true, pending: false, data: null });
    }
  } catch (error) {
    next(error);
  }
}

/**
 * 智能生成场景
 */
export async function generateScenario(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { user_input, model } = req.body;

    if (!user_input || typeof user_input !== 'string' || user_input.trim().length < 10) {
      res.status(400).json({ success: false, message: '请输入至少10个字符的场景描述' });
      return;
    }

    const result = await manasimScenarioService.generateScenarioFromText(user_input, model);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 根据场景生成 TMIP 模型定义
 */
export async function generateTMIP(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scenarioId = req.params['id'] as string;
    const { model } = req.body;

    const result = await manasimScenarioService.generateTMIPFromScenario(scenarioId, model);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 保存场景的 TMIP 定义
 */
export async function saveTMIP(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scenarioId = req.params['id'] as string;
    const { tmip } = req.body;

    if (!tmip) {
      res.status(400).json({ success: false, message: '缺少 TMIP 定义' });
      return;
    }

    await manasimScenarioService.saveTMIPDefinition(scenarioId, tmip);
    res.json({ success: true, message: 'TMIP 保存成功' });
  } catch (error) {
    next(error);
  }
}

/**
 * 根据场景生成数值式 TMI 定义
 */
export async function generateNumericTMI(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scenarioId = req.params['id'] as string;
    const { model } = req.body;

    const result = await manasimScenarioService.generateNumericTMIFromScenario(scenarioId, model);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 保存场景的数值式 TMI 定义
 */
export async function saveNumericTMI(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scenarioId = req.params['id'] as string;
    const { numericTMI } = req.body;

    if (!numericTMI) {
      res.status(400).json({ success: false, message: '缺少数值式 TMI 定义' });
      return;
    }

    await manasimScenarioService.saveNumericTMIDefinition(scenarioId, numericTMI);
    res.json({ success: true, message: '数值式 TMI 保存成功' });
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// V3 带 TTS 的流式端点
// ============================================================================

import { TextChunker, ElevenLabsTTSClient } from '../services/tts';

/**
 * V3 流式发送消息（带 TTS 音频流）
 * 
 * 真正的流式处理：边收 LLM token 边发送 TTS
 * 
 * 事件类型：
 * - facilitator_done: Facilitator 完成（TMI 状态更新）
 * - text: 实时文字（每个 token）
 * - chunk: 发送给 TTS 的文本块
 * - audio: base64 编码的音频数据
 * - done: 完成
 * - error: 错误
 */
export async function sendMessageV3StreamWithTTS(
  req: Request,
  res: Response,
  _next: NextFunction
): Promise<void> {
  const id = req.params['id'] as string;
  const { content, model, history_info, tts_config } = req.body;

  if (!content) {
    res.status(400).json({ success: false, message: '缺少消息内容' });
    return;
  }

  // 获取 ElevenLabs API Key
  const elevenLabsApiKey = process.env['ELEVENLABS_API_KEY'];
  if (!elevenLabsApiKey) {
    res.status(500).json({ success: false, message: '未配置 ElevenLabs API Key' });
    return;
  }

  // 设置 SSE 头
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // 初始化组件
  const chunker = new TextChunker({
    minCharsCn: 10,
    maxCharsCn: 50,
    firstChunkMinCn: 6
  });

  const ttsClient = new ElevenLabsTTSClient(elevenLabsApiKey, {
    voiceId: tts_config?.voice_id || process.env['ELEVENLABS_VOICE_ID'] || 'pNInz6obpgDQGcFmaJgB',
    modelId: tts_config?.model_id || 'eleven_flash_v2_5',
    chunkLengthSchedule: tts_config?.chunk_length_schedule || [50, 100, 150, 200],
    voiceSettings: {
      stability: tts_config?.voice_settings?.stability ?? 0.5,
      similarityBoost: tts_config?.voice_settings?.similarity_boost ?? 0.8,
      style: tts_config?.voice_settings?.style ?? 0.0,
      useSpeakerBoost: tts_config?.voice_settings?.use_speaker_boost ?? false,
      speed: tts_config?.voice_settings?.speed ?? 1.0
    }
  });

  let ttsConnected = false;

  try {
    // 连接 TTS
    await ttsClient.connect();
    ttsConnected = true;
    console.log('🔊 [TTS Stream] TTS 客户端已连接');

    // 启动音频接收任务（并行）
    const audioTask = (async () => {
      try {
        for await (const audioBuffer of ttsClient.receiveAudio()) {
          const base64Audio = audioBuffer.toString('base64');
          res.write(`data: ${JSON.stringify({ type: 'audio', data: base64Audio })}\n\n`);
        }
      } catch (e) {
        console.error('🔊 [TTS Stream] 音频接收错误:', e);
      }
    })();

    // 🔥 获取系统设置的提示词语言
    const promptLanguage = await systemSettingsService.getActiveManasimLanguage();
    console.log(`[TTS Stream] 使用提示词语言: ${promptLanguage}`);
    
    // 使用现有的 V3 流式服务获取 Manager 输出流
    const stream = manasimConversationService.streamMessageV3(id, content, model, history_info || [], false, promptLanguage);
    
    // ========================================================================
    // 流式处理状态
    // ========================================================================
    let fullContent = '';        // 完整原始内容（用于日志）
    let pendingBuffer = '';      // 待处理的缓冲区
    let displayBuffer = '';      // 已发送给前端的内容
    
    // 状态机：'waiting_posture' -> 'streaming'
    let state: 'waiting_posture' | 'streaming' = 'waiting_posture';
    
    // 非语言行为标记：[中文描述] 格式（TTS 不朗读）
    const NON_VERBAL_PATTERN = /\[[^\]]+\]/g;
    
    /**
     * 检查是否是 posture 标记（纯英文小写+下划线+数字）
     * 例如：wait_and_see, polite_wall, testing_thoughts
     */
    const isPostureTag = (tag: string): boolean => /^[a-z][a-z0-9_]*$/.test(tag);
    
    /**
     * 发送内容给前端和 TTS
     */
    const sendContent = async (content: string) => {
      if (!content) return;
      
      // 1. 发送给前端显示
      res.write(`data: ${JSON.stringify({ type: 'text', content })}\n\n`);
      
      // 2. 通过 Chunker 处理，发送给 TTS
      const chunks = chunker.addToken(content);
      for (const chunk of chunks) {
        console.log('📦 [TTS Stream] Chunk:', chunk);
        res.write(`data: ${JSON.stringify({ type: 'chunk', content: chunk })}\n\n`);
        
        // TTS 只朗读纯文本（过滤掉 [非语言行为] 标记）
        if (ttsClient.isReady()) {
          const ttsText = chunk.replace(NON_VERBAL_PATTERN, '').trim();
          if (ttsText) {
            await ttsClient.sendText(ttsText, true);
          }
        }
      }
    };
    
    // ========================================================================
    // 处理 ManaSim 流
    // ========================================================================
    for await (const event of stream) {
      if (event.type === 'facilitator_done') {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
        continue;
      }
      
      if (event.type === 'chunk') {
        const token = event.content || '';
        fullContent += token;
        pendingBuffer += token;
        
        // 状态机处理
        if (state === 'waiting_posture') {
          // 等待 posture 标记完成
          // Manager 输出格式：[posture_tag]\n[非语言] 对话内容
          
          const trimmed = pendingBuffer.trimStart();
          
          if (!trimmed.startsWith('[')) {
            // 不以 [ 开头，没有 posture 标记，直接进入流式输出
            state = 'streaming';
            await sendContent(pendingBuffer);
            displayBuffer = pendingBuffer;
          } else {
            // 以 [ 开头，检查是否有完整的 [xxx]
            const closeIdx = trimmed.indexOf(']');
            if (closeIdx > 0) {
              const tagContent = trimmed.slice(1, closeIdx);
              
              if (isPostureTag(tagContent)) {
                // 是 posture 标记，跳过它
                console.log('🏷️ [TTS Stream] 跳过 posture 标记:', tagContent);
                
                // 移除 posture 标记（包括后面的换行/空格）
                const afterTag = trimmed.slice(closeIdx + 1).replace(/^[\s\n]*/, '');
                pendingBuffer = afterTag;
                displayBuffer = '';
                state = 'streaming';
                
                // 如果移除后还有内容，发送它
                if (afterTag) {
                  await sendContent(afterTag);
                  displayBuffer = afterTag;
                }
              } else {
                // 不是 posture 标记（可能是非语言行为如 [低头]）
                // 直接进入流式输出
                state = 'streaming';
                await sendContent(pendingBuffer);
                displayBuffer = pendingBuffer;
              }
            }
            // 如果还没看到 ]，继续等待更多 token
          }
        } else {
          // streaming 状态：直接发送新增内容
          const newContent = pendingBuffer.slice(displayBuffer.length);
          if (newContent) {
            await sendContent(newContent);
            displayBuffer = pendingBuffer;
          }
        }
        
        continue;
      }
      
      if (event.type === 'done') {
        // ManaSim 流完成
        res.write(`data: ${JSON.stringify({ 
          type: 'manasim_done', 
          facilitator_output: event.facilitator_output,
          updated_tmi_state: event.updated_tmi_state,
          model_used: event.model_used
        })}\n\n`);
      } else if (event.type === 'error') {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    }

    // 处理剩余缓冲区
    const finalChunk = chunker.flush();
    if (finalChunk) {
      console.log('📦 [TTS Stream] Final Chunk:', finalChunk);
      res.write(`data: ${JSON.stringify({ type: 'chunk', content: finalChunk })}\n\n`);
      
      // 发送给 TTS（过滤掉非语言行为标记）
      if (ttsClient.isReady()) {
        const ttsText = finalChunk.replace(NON_VERBAL_PATTERN, '').trim();
        if (ttsText) {
          await ttsClient.sendText(ttsText, true);
        }
      }
    }

    // 发送 TTS 结束信号
    if (ttsClient.isReady()) {
      await ttsClient.sendEndSignal();
    }

    // 等待音频任务完成
    await audioTask;

    console.log(`✅ [TTS Stream] 处理完成，共 ${fullContent.length} 字`);

    // 发送最终完成信号
    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();
  } catch (error) {
    console.error('[ManaSim V3 TTS Stream] 流式处理失败:', error);
    res.write(`data: ${JSON.stringify({ type: 'error', message: '流式处理失败' })}\n\n`);
    res.end();
  } finally {
    if (ttsConnected) {
      await ttsClient.disconnect();
    }
  }
}

// ============================================================================
// 评估相关控制器
// ============================================================================

/**
 * 生成评估报告
 * 支持 evaluation_mode 查询参数：
 *   - 'unified'（整体评估）：一次调用评估所有子能力
 *   - 'independent'（独立评估）：每个子能力独立评估，有场景化分析（默认）
 * 示例：POST /api/manasim/conversations/:id/evaluate?evaluation_mode=unified
 */
export async function generateEvaluation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = req.params['id'] as string;
    // 获取 evaluation_mode 查询参数，默认 'independent'
    const modeParam = req.query['evaluation_mode'] as string | undefined;
    const evaluationMode: 'unified' | 'independent' = modeParam === 'unified' ? 'unified' : 'independent';
    
    const evaluation = await manasimEvaluationService.generateEvaluation(conversationId, undefined, evaluationMode);
    res.json({ success: true, data: evaluation });
  } catch (error: any) {
    // 业务错误返回 400
    if (error.message?.includes('不存在') || 
        error.message?.includes('不足') || 
        error.message?.includes('请先')) {
      res.status(400).json({ success: false, error: error.message });
      return;
    }
    next(error);
  }
}

/**
 * 获取评估报告
 */
export async function getEvaluation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = req.params['id'] as string;
    const evaluation = await manasimEvaluationService.getEvaluation(conversationId);
    
    if (!evaluation) {
      res.status(404).json({ success: false, error: '评估报告不存在' });
      return;
    }
    
    res.json({ success: true, data: evaluation });
  } catch (error) {
    next(error);
  }
}

/**
 * 更新场景的能力标签
 */
export async function updateScenarioCapability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scenarioId = req.params['id'] as string;
    const { capabilityId } = req.body;
    
    await manasimScenarioService.updateScenarioCapability(scenarioId, capabilityId);
    res.json({ success: true, message: '能力标签更新成功' });
  } catch (error: any) {
    if (error.message?.includes('不存在')) {
      res.status(404).json({ success: false, error: error.message });
      return;
    }
    next(error);
  }
}

// ============================================================================
// 导出/导入相关
// ============================================================================

/**
 * 导出所有场景（含陪练角色）
 */
export async function exportScenarios(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await manasimScenarioService.exportAllScenarios();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

/**
 * 导入场景（同名覆盖）
 */
export async function importScenarios(
  req: Request,
  res: Response,
  _next: NextFunction
): Promise<void> {
  try {
    const { scenarios } = req.body;
    console.log('[ManaSim Controller] 导入请求，scenarios 类型:', typeof scenarios, Array.isArray(scenarios) ? `长度: ${scenarios.length}` : '非数组');
    
    if (!Array.isArray(scenarios)) {
      console.log('[ManaSim Controller] 导入失败：scenarios 不是数组');
      res.status(400).json({ success: false, error: '无效的导入数据格式' });
      return;
    }
    
    const result = await manasimScenarioService.importScenarios(scenarios);
    console.log('[ManaSim Controller] 导入成功:', result);
    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error('[ManaSim Controller] 导入错误:', error.message, error.stack);
    res.status(500).json({ success: false, error: error.message || '导入失败' });
  }
}

/**
 * 导出所有提示词
 */
export async function exportPrompts(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await manasimPromptService.exportAllPrompts();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

/**
 * 导入提示词（同名覆盖）
 */
export async function importPrompts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { prompts } = req.body;
    if (!Array.isArray(prompts)) {
      res.status(400).json({ success: false, error: '无效的导入数据格式' });
      return;
    }
    const result = await manasimPromptService.importPrompts(prompts);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// 消息点评相关
// ============================================================================

/**
 * 生成消息点评
 */
export async function generateMessageComment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = req.params['conversationId'] as string;
    const messageId = req.params['messageId'] as string;
    const { model } = req.body;

    const comment = await manasimCommentService.generateComment(messageId, conversationId, model);
    res.json({ success: true, data: comment });
  } catch (error) {
    next(error);
  }
}

/**
 * 重新生成消息点评
 */
export async function regenerateMessageComment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = req.params['conversationId'] as string;
    const messageId = req.params['messageId'] as string;
    const { model } = req.body;

    const comment = await manasimCommentService.regenerateComment(messageId, conversationId, model);
    res.json({ success: true, data: comment });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取单条消息的点评
 */
export async function getMessageComment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messageId = req.params['messageId'] as string;

    const comment = await manasimCommentService.getCommentByMessageId(messageId);
    res.json({ success: true, data: comment });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取对话的所有点评
 */
export async function getConversationComments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = req.params['conversationId'] as string;

    const comments = await manasimCommentService.getCommentsByConversationId(conversationId);
    res.json({ success: true, data: comments });
  } catch (error) {
    next(error);
  }
}

