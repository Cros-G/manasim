/**
 * MA 对话 API 路由
 * 
 * 提供 Multi-Agent 对话的核心 API：
 * - 创建 MA 对话
 * - 发送消息获取 MA 回复
 * - 获取对话详情
 */

import { Router, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { maConversationService } from '../services/maConversationService';
import { maCustomerService } from '../services/maCustomerService';
import { sceneService } from '../services/sceneService';
import { auditService } from '../services/auditService';
import { psychologicalStateInitializer } from '../services/psychologicalStateInitializer';
import { conversationLock } from '../services/conversationLockService';
import { ValidationError, NotFoundError } from '../middleware/errorHandler';
import { ConversationRow, MessageRow } from '../types';

const router = Router();

/**
 * POST /api/ma/conversations
 * 创建 MA 模式对话
 */
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, sceneId } = req.body;
    
    // 验证必要参数
    if (!sceneId) {
      throw new ValidationError('场景 ID 不能为空');
    }
    
    // 验证场景存在
    const scene = await sceneService.getSceneById(sceneId);
    
    // 使用 psychologicalStateInitializer 根据 variant 初始化正确的状态
    // 这会自动根据当前激活的 variant（classic 或 h）来构建对应的状态结构
    const scriptInfo = scene.scriptInfo 
      ? (typeof scene.scriptInfo === 'string' ? JSON.parse(scene.scriptInfo) : scene.scriptInfo)
      : { concernPoints: [], keyObjections: [] };
    
    const initialState = await psychologicalStateInitializer.initializeFromScript(scriptInfo, scene.objectionQA as any[]);
    
    console.log('🔧 [MA] 初始化认知状态：', {
      variant: ((initialState as any).currentStage === 'emotional_containment') ? 'h' : 'classic',
      currentStage: (initialState as any).currentStage,
      hasCustomerState: !!initialState.customerState
    });
    
    // 创建对话记录
    const conversationId = uuidv4();
    const conversationName = name || `MA 对话 - ${scene.name}`;
    const now = new Date().toISOString();
    
    await db.run(
      `INSERT INTO conversations (id, name, task_id, mode, psychological_state, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        conversationId,
        conversationName,
        sceneId,
        'multi_agent',
        JSON.stringify(initialState),
        now,
        now
      ]
    );
    
    // 获取创建的对话
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?',
      [conversationId]
    );
    
    res.status(201).json({
      data: conversation,
      message: '创建 MA 对话成功'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/ma/conversations/:id/messages
 * 发送消息并获取 MA 回复
 */
router.post('/:id/messages', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params as { id: string };
    const { content, model } = req.body as { content: string; model?: string };

    // 验证消息内容（在锁外做轻量校验，避免无效请求占锁）
    if (!content) {
      throw new ValidationError('消息内容不能为空');
    }

    // Bug #2 修复：同一对话的写操作必须串行，否则并发请求会互相覆盖心理状态
    await conversationLock.runExclusive(id, async () => {
    // 验证对话存在
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?',
      [id]
    );
    
    if (!conversation) {
      throw new NotFoundError(`对话 ${id} 不存在`);
    }
    
    // 保存用户消息
    const userMessageId = uuidv4();
    const nowStr = new Date().toISOString();
    
    await db.run(
      `INSERT INTO messages (id, conversation_id, role, content, timestamp)
       VALUES (?, ?, ?, ?, ?)`,
      [userMessageId, id, 'user', content, nowStr]
    );
    
    // 处理 MA 回复
    const maReply = await maConversationService.processMAReply(id, content, model);
    
    // 保存 AI 回复消息（包含心理状态快照，用于重说时回滚）
    const aiMessageId = uuidv4();
    const aiNow = new Date().toISOString();
    
    await db.run(
      `INSERT INTO messages (id, conversation_id, role, content, timestamp, parsed_info, psychological_state)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        aiMessageId,
        id,
        'assistant',
        maReply.finalContent,
        aiNow,
        JSON.stringify({
          strategy: maReply.customerOutput.strategy,
          stageInfo: maReply.facilitatorOutput.stageInfo
        }),
        JSON.stringify(maReply.updatedMentalState)  // 保存心理状态快照
      ]
    );
    
    // 更新对话的心理状态
    await db.run(
      `UPDATE conversations SET psychological_state = ?, updated_at = ? WHERE id = ?`,
      [JSON.stringify(maReply.updatedMentalState), aiNow, id]
    );
    
    // 记录 Facilitator 审计日志
    await auditService.logAIInteraction({
      conversationId: id,
      userMessageId: userMessageId,
      aiMessageId: aiMessageId,
      systemPrompt: maReply.facilitatorAuditInfo.systemPrompt,
      userInput: content,
      aiRawOutput: maReply.facilitatorRawResponse,
      aiParsedOutput: JSON.stringify(maReply.facilitatorOutput, null, 2),
      modelUsed: maReply.modelUsed,
      isParsingSuccessful: true,
      apiRequestFull: maReply.facilitatorAuditInfo.apiRequestFull,
      apiResponseFull: maReply.facilitatorAuditInfo.apiResponseFull,
      promptTokens: maReply.facilitatorAuditInfo.promptTokens,
      completionTokens: maReply.facilitatorAuditInfo.completionTokens,
      totalTokens: maReply.facilitatorAuditInfo.totalTokens,
      responseTimeMs: maReply.facilitatorAuditInfo.responseTimeMs,
      callType: 'ma_facilitator'
    });
    
    // Multi-F：记录 Info Extractor 和 Divergence Detector 审计日志
    if (maReply.multiFAuditInfos?.infoExtractor) {
      const ie = maReply.multiFAuditInfos.infoExtractor;
      await auditService.logAIInteraction({
        conversationId: id, userMessageId, aiMessageId,
        systemPrompt: ie.systemPrompt, userInput: content,
        aiRawOutput: ie.rawResponse,
        aiParsedOutput: JSON.stringify(ie.parsedOutput, null, 2),
        modelUsed: ie.model, isParsingSuccessful: !!ie.parsedOutput,
        apiRequestFull: ie.apiRequestFull, apiResponseFull: ie.apiResponseFull,
        promptTokens: ie.promptTokens, completionTokens: ie.completionTokens,
        totalTokens: ie.totalTokens, responseTimeMs: ie.durationMs,
        callType: 'ma_facilitator_info_extractor'
      });
    }
    if (maReply.multiFAuditInfos?.divergence) {
      const dv = maReply.multiFAuditInfos.divergence;
      await auditService.logAIInteraction({
        conversationId: id, userMessageId, aiMessageId,
        systemPrompt: dv.systemPrompt, userInput: content,
        aiRawOutput: dv.rawResponse,
        aiParsedOutput: JSON.stringify(dv.parsedOutput, null, 2),
        modelUsed: dv.model, isParsingSuccessful: !!dv.parsedOutput,
        apiRequestFull: dv.apiRequestFull, apiResponseFull: dv.apiResponseFull,
        promptTokens: dv.promptTokens, completionTokens: dv.completionTokens,
        totalTokens: dv.totalTokens, responseTimeMs: dv.durationMs,
        callType: 'ma_facilitator_divergence'
      });
    }
    
    // 记录 Customer 审计日志
    await auditService.logAIInteraction({
      conversationId: id,
      userMessageId: userMessageId,
      aiMessageId: aiMessageId,
      systemPrompt: maReply.customerAuditInfo.systemPrompt,
      userInput: content,
      aiRawOutput: maReply.customerRawResponse,
      aiParsedOutput: JSON.stringify(maReply.customerOutput, null, 2),
      modelUsed: maReply.modelUsed,
      isParsingSuccessful: true,
      apiRequestFull: maReply.customerAuditInfo.apiRequestFull,
      apiResponseFull: maReply.customerAuditInfo.apiResponseFull,
      promptTokens: maReply.customerAuditInfo.promptTokens,
      completionTokens: maReply.customerAuditInfo.completionTokens,
      totalTokens: maReply.customerAuditInfo.totalTokens,
      responseTimeMs: maReply.customerAuditInfo.responseTimeMs,
      callType: 'ma_customer'
    });
    
    // 计算耗时
    const facilitatorTimeMs = maReply.facilitatorAuditInfo.responseTimeMs;
    const customerTimeMs = maReply.customerAuditInfo.responseTimeMs;
    const totalTimeMs = facilitatorTimeMs + customerTimeMs;
    
    res.json({
      data: {
        userMessage: {
          id: userMessageId,
          role: 'user',
          content: content,
          timestamp: nowStr
        },
        reply: {
          id: aiMessageId,
          role: 'assistant',
          content: maReply.finalContent,
          timestamp: aiNow,
          strategy: maReply.customerOutput.strategy
        },
        stageInfo: maReply.facilitatorOutput.stageInfo,
        mentalStateUpdate: maReply.facilitatorOutput.mentalStateUpdate,
        updatedPsychologicalState: maReply.updatedMentalState,  // 返回完整更新后的心理状态
        // 耗时信息
        timing: {
          facilitatorMs: facilitatorTimeMs,
          customerMs: customerTimeMs,
          totalMs: totalTimeMs
        }
      },
      message: 'MA 回复成功'
    });
    });  // end conversationLock.runExclusive
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/ma/conversations/:id/messages/stream
 * 发送消息并获取流式 MA 回复
 * 
 * 事件流：
 * - facilitator_done: Facilitator 完成，返回耗时和环节信息
 * - customer_chunk: Customer 的流式内容块
 * - done: 全部完成，返回完整信息
 */
router.post('/:id/messages/stream', async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  const { content, model, facilitatorMode } = req.body as { 
    content: string; 
    model?: string;
    facilitatorMode?: 'single' | 'multi';
  };
  
  // 设置 SSE 响应头
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  
  try {
    // 验证消息内容
    if (!content) {
      res.write(`data: ${JSON.stringify({ type: 'error', message: '消息内容不能为空' })}\n\n`);
      res.end();
      return;
    }

    // Bug #2 修复：流式回复也必须串行（否则可能与普通发送/重说交错）
    await conversationLock.runExclusive(id, async () => {
    // 验证对话存在
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?',
      [id]
    );
    
    if (!conversation) {
      res.write(`data: ${JSON.stringify({ type: 'error', message: '对话不存在' })}\n\n`);
      res.end();
      return;
    }
    
    // 保存用户消息
    const userMessageId = uuidv4();
    const nowStr = new Date().toISOString();
    
    await db.run(
      `INSERT INTO messages (id, conversation_id, role, content, timestamp)
       VALUES (?, ?, ?, ?, ?)`,
      [userMessageId, id, 'user', content, nowStr]
    );
    
    // 发送用户消息确认
    res.write(`data: ${JSON.stringify({
      type: 'user_message',
      data: {
        id: userMessageId,
        role: 'user',
        content: content,
        timestamp: nowStr
      }
    })}\n\n`);
    
    // ========== Facilitator 阶段（同步） ==========
    const facilitatorStart = Date.now();
    const actualFacilitatorMode = facilitatorMode || 'single';
    const facilitatorResult = await maConversationService.processFacilitatorStage(
      id, 
      model, 
      actualFacilitatorMode
    );
    const facilitatorTimeMs = Date.now() - facilitatorStart;
    
    // 发送 Facilitator 完成事件
    res.write(`data: ${JSON.stringify({
      type: 'facilitator_done',
      data: {
        stageInfo: facilitatorResult.facilitatorOutput.stageInfo,
        mentalStateUpdate: facilitatorResult.facilitatorOutput.mentalStateUpdate,
        facilitatorMs: facilitatorTimeMs,
        facilitatorMode: actualFacilitatorMode,
        // Multi-F 模式下的详细耗时
        multiFTiming: facilitatorResult.multiFTiming
      }
    })}\n\n`);
    
    // ========== Customer 阶段（流式） ==========
    const customerStart = Date.now();
    let customerFullContent = '';
    let customerAuditInfo: any = null;
    
    const customerStream = maConversationService.streamCustomerAI(
      facilitatorResult.customerContext.model,
      facilitatorResult.customerContext.customerMessages,
      facilitatorResult.customerContext.customerPrompt
    );
    
    for await (const chunk of customerStream) {
      if (chunk.type === 'chunk' && chunk.content) {
        // 发送内容块
        res.write(`data: ${JSON.stringify({
          type: 'customer_chunk',
          data: { content: chunk.content }
        })}\n\n`);
      } else if (chunk.type === 'done') {
        customerFullContent = chunk.fullContent || '';
        customerAuditInfo = chunk.auditInfo;
      }
    }
    
    const customerTimeMs = Date.now() - customerStart;
    
    // 解析 Customer 输出获取 strategy
    const customerOutput = maCustomerService.parseCustomerResponse(customerFullContent);
    
    // 保存 AI 回复消息
    const aiMessageId = uuidv4();
    const aiNow = new Date().toISOString();
    
    await db.run(
      `INSERT INTO messages (id, conversation_id, role, content, timestamp, parsed_info, psychological_state)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        aiMessageId,
        id,
        'assistant',
        customerOutput.content,
        aiNow,
        JSON.stringify({
          strategy: customerOutput.strategy,
          emotion: customerOutput.emotion,
          stageInfo: facilitatorResult.facilitatorOutput.stageInfo
        }),
        JSON.stringify(facilitatorResult.updatedMentalState)
      ]
    );
    
    // 更新对话的心理状态
    await db.run(
      `UPDATE conversations SET psychological_state = ?, updated_at = ? WHERE id = ?`,
      [JSON.stringify(facilitatorResult.updatedMentalState), aiNow, id]
    );
    
    // 记录审计日志（Facilitator）
    if (facilitatorResult.multiFAuditInfos) {
      // Multi-F 模式：分别记录三条审计日志
      const auditInfos = facilitatorResult.multiFAuditInfos;
      
      // Trust Evaluator
      await auditService.logAIInteraction({
        conversationId: id,
        userMessageId: userMessageId,
        aiMessageId: aiMessageId,
        systemPrompt: auditInfos.trust.systemPrompt,
        userInput: content,
        aiRawOutput: auditInfos.trust.rawResponse,
        aiParsedOutput: JSON.stringify(auditInfos.trust.parsedOutput, null, 2),
        modelUsed: auditInfos.trust.model,
        isParsingSuccessful: !!auditInfos.trust.parsedOutput,
        apiRequestFull: auditInfos.trust.apiRequestFull,
        apiResponseFull: auditInfos.trust.apiResponseFull,
        promptTokens: auditInfos.trust.promptTokens,
        completionTokens: auditInfos.trust.completionTokens,
        totalTokens: auditInfos.trust.totalTokens,
        responseTimeMs: auditInfos.trust.durationMs,
        callType: 'ma_facilitator_trust'
      });
      
      // Stage Evaluator
      await auditService.logAIInteraction({
        conversationId: id,
        userMessageId: userMessageId,
        aiMessageId: aiMessageId,
        systemPrompt: auditInfos.stage.systemPrompt,
        userInput: content,
        aiRawOutput: auditInfos.stage.rawResponse,
        aiParsedOutput: JSON.stringify(auditInfos.stage.parsedOutput, null, 2),
        modelUsed: auditInfos.stage.model,
        isParsingSuccessful: !!auditInfos.stage.parsedOutput,
        apiRequestFull: auditInfos.stage.apiRequestFull,
        apiResponseFull: auditInfos.stage.apiResponseFull,
        promptTokens: auditInfos.stage.promptTokens,
        completionTokens: auditInfos.stage.completionTokens,
        totalTokens: auditInfos.stage.totalTokens,
        responseTimeMs: auditInfos.stage.durationMs,
        callType: 'ma_facilitator_stage'
      });
      
      // State Updater
      await auditService.logAIInteraction({
        conversationId: id,
        userMessageId: userMessageId,
        aiMessageId: aiMessageId,
        systemPrompt: auditInfos.state.systemPrompt,
        userInput: content,
        aiRawOutput: auditInfos.state.rawResponse,
        aiParsedOutput: JSON.stringify(auditInfos.state.parsedOutput, null, 2),
        modelUsed: auditInfos.state.model,
        isParsingSuccessful: !!auditInfos.state.parsedOutput,
        apiRequestFull: auditInfos.state.apiRequestFull,
        apiResponseFull: auditInfos.state.apiResponseFull,
        promptTokens: auditInfos.state.promptTokens,
        completionTokens: auditInfos.state.completionTokens,
        totalTokens: auditInfos.state.totalTokens,
        responseTimeMs: auditInfos.state.durationMs,
        callType: 'ma_facilitator_state'
      });
      
      // Info Extractor
      if (auditInfos.infoExtractor) {
        await auditService.logAIInteraction({
          conversationId: id, userMessageId, aiMessageId,
          systemPrompt: auditInfos.infoExtractor.systemPrompt, userInput: content,
          aiRawOutput: auditInfos.infoExtractor.rawResponse,
          aiParsedOutput: JSON.stringify(auditInfos.infoExtractor.parsedOutput, null, 2),
          modelUsed: auditInfos.infoExtractor.model,
          isParsingSuccessful: !!auditInfos.infoExtractor.parsedOutput,
          apiRequestFull: auditInfos.infoExtractor.apiRequestFull,
          apiResponseFull: auditInfos.infoExtractor.apiResponseFull,
          promptTokens: auditInfos.infoExtractor.promptTokens,
          completionTokens: auditInfos.infoExtractor.completionTokens,
          totalTokens: auditInfos.infoExtractor.totalTokens,
          responseTimeMs: auditInfos.infoExtractor.durationMs,
          callType: 'ma_facilitator_info_extractor'
        });
      }
      
      // Divergence Detector
      if (auditInfos.divergence) {
        await auditService.logAIInteraction({
          conversationId: id, userMessageId, aiMessageId,
          systemPrompt: auditInfos.divergence.systemPrompt, userInput: content,
          aiRawOutput: auditInfos.divergence.rawResponse,
          aiParsedOutput: JSON.stringify(auditInfos.divergence.parsedOutput, null, 2),
          modelUsed: auditInfos.divergence.model,
          isParsingSuccessful: !!auditInfos.divergence.parsedOutput,
          apiRequestFull: auditInfos.divergence.apiRequestFull,
          apiResponseFull: auditInfos.divergence.apiResponseFull,
          promptTokens: auditInfos.divergence.promptTokens,
          completionTokens: auditInfos.divergence.completionTokens,
          totalTokens: auditInfos.divergence.totalTokens,
          responseTimeMs: auditInfos.divergence.durationMs,
          callType: 'ma_facilitator_divergence'
        });
      }
    } else {
      // Single-F 模式：记录一条审计日志
      await auditService.logAIInteraction({
        conversationId: id,
        userMessageId: userMessageId,
        aiMessageId: aiMessageId,
        systemPrompt: facilitatorResult.facilitatorAuditInfo.systemPrompt,
        userInput: content,
        aiRawOutput: facilitatorResult.facilitatorRawResponse,
        aiParsedOutput: JSON.stringify(facilitatorResult.facilitatorOutput, null, 2),
        modelUsed: facilitatorResult.customerContext.model,
        isParsingSuccessful: true,
        apiRequestFull: facilitatorResult.facilitatorAuditInfo.apiRequestFull,
        apiResponseFull: facilitatorResult.facilitatorAuditInfo.apiResponseFull,
        promptTokens: facilitatorResult.facilitatorAuditInfo.promptTokens,
        completionTokens: facilitatorResult.facilitatorAuditInfo.completionTokens,
        totalTokens: facilitatorResult.facilitatorAuditInfo.totalTokens,
        responseTimeMs: facilitatorTimeMs,
        callType: 'ma_facilitator'
      });
    }
    
    // 记录审计日志（Customer）
    if (customerAuditInfo) {
      await auditService.logAIInteraction({
        conversationId: id,
        userMessageId: userMessageId,
        aiMessageId: aiMessageId,
        systemPrompt: customerAuditInfo.systemPrompt,
        userInput: content,
        aiRawOutput: customerFullContent,
        aiParsedOutput: JSON.stringify(customerOutput, null, 2),
        modelUsed: facilitatorResult.customerContext.model,
        isParsingSuccessful: true,
        apiRequestFull: customerAuditInfo.apiRequestFull,
        apiResponseFull: customerAuditInfo.apiResponseFull,
        promptTokens: customerAuditInfo.promptTokens,
        completionTokens: customerAuditInfo.completionTokens,
        totalTokens: customerAuditInfo.totalTokens,
        responseTimeMs: customerTimeMs,
        callType: 'ma_customer'
      });
    }
    
    // 发送完成事件
    res.write(`data: ${JSON.stringify({
      type: 'done',
      data: {
        reply: {
          id: aiMessageId,
          role: 'assistant',
          content: customerOutput.content,
          timestamp: aiNow,
          strategy: customerOutput.strategy,
          emotion: customerOutput.emotion
        },
        updatedPsychologicalState: facilitatorResult.updatedMentalState,
        timing: {
          facilitatorMs: facilitatorTimeMs,
          customerMs: customerTimeMs,
          totalMs: facilitatorTimeMs + customerTimeMs
        }
      }
    })}\n\n`);
    
    res.end();
    });  // end conversationLock.runExclusive
  } catch (error: any) {
    console.error('[MA-Stream] 错误:', error);
    res.write(`data: ${JSON.stringify({
      type: 'error',
      message: error.message || '处理失败'
    })}\n\n`);
    res.end();
  }
});

/**
 * GET /api/ma/conversations/:id
 * 获取对话详情及消息列表
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    
    // 获取对话
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?',
      [id]
    );
    
    if (!conversation) {
      throw new NotFoundError(`对话 ${id} 不存在`);
    }
    
    // 获取消息列表
    const messages = await db.all<MessageRow>(
      'SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
      [id]
    );
    
    res.json({
      data: {
        conversation,
        messages
      },
      message: '获取对话详情成功'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ma/conversations
 * 获取所有 MA 对话列表
 */
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const conversations = await db.all<ConversationRow>(
      `SELECT * FROM conversations WHERE mode = 'multi_agent' AND (is_eval = 0 OR is_eval IS NULL) ORDER BY updated_at DESC`
    );
    
    res.json({
      data: conversations,
      message: '获取 MA 对话列表成功'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/ma/conversations/:id
 * 重命名 MA 对话
 */
router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      throw new ValidationError('对话名称不能为空');
    }
    
    // 验证对话存在
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ? AND mode = ?',
      [id, 'multi_agent']
    );
    
    if (!conversation) {
      throw new NotFoundError(`MA 对话 ${id} 不存在`);
    }
    
    // 更新名称
    const now = new Date().toISOString();
    await db.run(
      'UPDATE conversations SET name = ?, updated_at = ? WHERE id = ?',
      [name.trim(), now, id]
    );
    
    // 返回更新后的对话
    const updatedConversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ?',
      [id]
    );
    
    res.json({
      data: updatedConversation,
      message: '重命名成功'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/ma/conversations/:id/regenerate
 * 重新生成最后一条 AI 回复（重说）
 */
router.post('/:id/regenerate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params as { id: string };
    const { model, facilitatorMode } = req.body as { model?: string; facilitatorMode?: 'single' | 'multi' };

    console.log('🔄 [MA] 收到重说请求, conversationId:', id, 'model:', model, 'facilitatorMode:', facilitatorMode || 'single');

    // Bug #2 修复：重说必须与普通发送/流式回复互斥，
    // 否则用户在重说期间发新消息会让 LLM 回复错乱的上下文
    await conversationLock.runExclusive(id, async () => {
    // 验证对话存在
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ? AND mode = ?',
      [id, 'multi_agent']
    );
    
    if (!conversation) {
      throw new NotFoundError(`MA 对话 ${id} 不存在`);
    }
    
    // 调用重说服务
    const maReply = await maConversationService.regenerateLastReply(id, model, facilitatorMode);
    
    // 保存新的 AI 回复消息（包含心理状态快照）
    const aiMessageId = uuidv4();
    const aiNow = new Date().toISOString();
    
    await db.run(
      `INSERT INTO messages (id, conversation_id, role, content, timestamp, parsed_info, psychological_state)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        aiMessageId,
        id,
        'assistant',
        maReply.finalContent,
        aiNow,
        JSON.stringify({
          strategy: maReply.customerOutput.strategy,
          emotion: maReply.customerOutput.emotion,
          stageInfo: maReply.facilitatorOutput.stageInfo
        }),
        JSON.stringify(maReply.updatedMentalState)
      ]
    );
    
    // 更新对话的心理状态
    await db.run(
      `UPDATE conversations SET psychological_state = ?, updated_at = ? WHERE id = ?`,
      [JSON.stringify(maReply.updatedMentalState), aiNow, id]
    );
    
    // 记录 Facilitator 审计日志
    if (maReply.multiFAuditInfos) {
      // Multi-F 模式：分别记录三条审计日志
      const auditInfos = maReply.multiFAuditInfos;
      
      // Trust Evaluator
      await auditService.logAIInteraction({
        conversationId: id,
        userMessageId: '',
        aiMessageId: aiMessageId,
        systemPrompt: auditInfos.trust.systemPrompt,
        userInput: '[重说]',
        aiRawOutput: auditInfos.trust.rawResponse,
        aiParsedOutput: JSON.stringify(auditInfos.trust.parsedOutput, null, 2),
        modelUsed: auditInfos.trust.model,
        isParsingSuccessful: !!auditInfos.trust.parsedOutput,
        apiRequestFull: auditInfos.trust.apiRequestFull,
        apiResponseFull: auditInfos.trust.apiResponseFull,
        promptTokens: auditInfos.trust.promptTokens,
        completionTokens: auditInfos.trust.completionTokens,
        totalTokens: auditInfos.trust.totalTokens,
        responseTimeMs: auditInfos.trust.durationMs,
        callType: 'ma_facilitator_trust_regenerate'
      });
      
      // Stage Evaluator
      await auditService.logAIInteraction({
        conversationId: id,
        userMessageId: '',
        aiMessageId: aiMessageId,
        systemPrompt: auditInfos.stage.systemPrompt,
        userInput: '[重说]',
        aiRawOutput: auditInfos.stage.rawResponse,
        aiParsedOutput: JSON.stringify(auditInfos.stage.parsedOutput, null, 2),
        modelUsed: auditInfos.stage.model,
        isParsingSuccessful: !!auditInfos.stage.parsedOutput,
        apiRequestFull: auditInfos.stage.apiRequestFull,
        apiResponseFull: auditInfos.stage.apiResponseFull,
        promptTokens: auditInfos.stage.promptTokens,
        completionTokens: auditInfos.stage.completionTokens,
        totalTokens: auditInfos.stage.totalTokens,
        responseTimeMs: auditInfos.stage.durationMs,
        callType: 'ma_facilitator_stage_regenerate'
      });
      
      // State Updater
      await auditService.logAIInteraction({
        conversationId: id,
        userMessageId: '',
        aiMessageId: aiMessageId,
        systemPrompt: auditInfos.state.systemPrompt,
        userInput: '[重说]',
        aiRawOutput: auditInfos.state.rawResponse,
        aiParsedOutput: JSON.stringify(auditInfos.state.parsedOutput, null, 2),
        modelUsed: auditInfos.state.model,
        isParsingSuccessful: !!auditInfos.state.parsedOutput,
        apiRequestFull: auditInfos.state.apiRequestFull,
        apiResponseFull: auditInfos.state.apiResponseFull,
        promptTokens: auditInfos.state.promptTokens,
        completionTokens: auditInfos.state.completionTokens,
        totalTokens: auditInfos.state.totalTokens,
        responseTimeMs: auditInfos.state.durationMs,
        callType: 'ma_facilitator_state_regenerate'
      });
      
      // Info Extractor
      if (auditInfos.infoExtractor) {
        await auditService.logAIInteraction({
          conversationId: id, userMessageId: '', aiMessageId,
          systemPrompt: auditInfos.infoExtractor.systemPrompt, userInput: '[重说]',
          aiRawOutput: auditInfos.infoExtractor.rawResponse,
          aiParsedOutput: JSON.stringify(auditInfos.infoExtractor.parsedOutput, null, 2),
          modelUsed: auditInfos.infoExtractor.model,
          isParsingSuccessful: !!auditInfos.infoExtractor.parsedOutput,
          apiRequestFull: auditInfos.infoExtractor.apiRequestFull,
          apiResponseFull: auditInfos.infoExtractor.apiResponseFull,
          promptTokens: auditInfos.infoExtractor.promptTokens,
          completionTokens: auditInfos.infoExtractor.completionTokens,
          totalTokens: auditInfos.infoExtractor.totalTokens,
          responseTimeMs: auditInfos.infoExtractor.durationMs,
          callType: 'ma_facilitator_info_extractor_regenerate'
        });
      }
      
      // Divergence Detector
      if (auditInfos.divergence) {
        await auditService.logAIInteraction({
          conversationId: id, userMessageId: '', aiMessageId,
          systemPrompt: auditInfos.divergence.systemPrompt, userInput: '[重说]',
          aiRawOutput: auditInfos.divergence.rawResponse,
          aiParsedOutput: JSON.stringify(auditInfos.divergence.parsedOutput, null, 2),
          modelUsed: auditInfos.divergence.model,
          isParsingSuccessful: !!auditInfos.divergence.parsedOutput,
          apiRequestFull: auditInfos.divergence.apiRequestFull,
          apiResponseFull: auditInfos.divergence.apiResponseFull,
          promptTokens: auditInfos.divergence.promptTokens,
          completionTokens: auditInfos.divergence.completionTokens,
          totalTokens: auditInfos.divergence.totalTokens,
          responseTimeMs: auditInfos.divergence.durationMs,
          callType: 'ma_facilitator_divergence_regenerate'
        });
      }
    } else {
      // Single-F 模式：记录一条审计日志
      await auditService.logAIInteraction({
        conversationId: id,
        userMessageId: '',  // 重说没有新的用户消息
        aiMessageId: aiMessageId,
        systemPrompt: maReply.facilitatorAuditInfo.systemPrompt,
        userInput: '[重说]',
        aiRawOutput: maReply.facilitatorRawResponse,
        aiParsedOutput: JSON.stringify(maReply.facilitatorOutput, null, 2),
        modelUsed: maReply.modelUsed,
        isParsingSuccessful: true,
        apiRequestFull: maReply.facilitatorAuditInfo.apiRequestFull,
        apiResponseFull: maReply.facilitatorAuditInfo.apiResponseFull,
        promptTokens: maReply.facilitatorAuditInfo.promptTokens,
        completionTokens: maReply.facilitatorAuditInfo.completionTokens,
        totalTokens: maReply.facilitatorAuditInfo.totalTokens,
        responseTimeMs: maReply.facilitatorAuditInfo.responseTimeMs,
        callType: 'ma_facilitator_regenerate'
      });
    }
    
    // 记录 Customer 审计日志
    await auditService.logAIInteraction({
      conversationId: id,
      userMessageId: '',
      aiMessageId: aiMessageId,
      systemPrompt: maReply.customerAuditInfo.systemPrompt,
      userInput: '[重说]',
      aiRawOutput: maReply.customerRawResponse,
      aiParsedOutput: JSON.stringify(maReply.customerOutput, null, 2),
      modelUsed: maReply.modelUsed,
      isParsingSuccessful: true,
      apiRequestFull: maReply.customerAuditInfo.apiRequestFull,
      apiResponseFull: maReply.customerAuditInfo.apiResponseFull,
      promptTokens: maReply.customerAuditInfo.promptTokens,
      completionTokens: maReply.customerAuditInfo.completionTokens,
      totalTokens: maReply.customerAuditInfo.totalTokens,
      responseTimeMs: maReply.customerAuditInfo.responseTimeMs,
      callType: 'ma_customer_regenerate'
    });
    
    // 计算耗时
    const facilitatorTimeMs = maReply.multiFTiming?.totalMs || maReply.facilitatorAuditInfo.responseTimeMs;
    const customerTimeMs = maReply.customerAuditInfo.responseTimeMs;
    const totalTimeMs = facilitatorTimeMs + customerTimeMs;
    
    console.log('✅ [MA] 重说成功');
    
    res.json({
      data: {
        reply: {
          id: aiMessageId,
          role: 'assistant',
          content: maReply.finalContent,
          timestamp: aiNow,
          strategy: maReply.customerOutput.strategy,
          emotion: maReply.customerOutput.emotion
        },
        stageInfo: maReply.facilitatorOutput.stageInfo,
        mentalStateUpdate: maReply.facilitatorOutput.mentalStateUpdate,
        updatedPsychologicalState: maReply.updatedMentalState,
        timing: {
          facilitatorMs: facilitatorTimeMs,
          customerMs: customerTimeMs,
          totalMs: totalTimeMs
        },
        facilitatorMode: facilitatorMode || 'single',
        multiFTiming: maReply.multiFTiming
      },
      message: 'MA 重说成功'
    });
    });  // end conversationLock.runExclusive
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/ma/conversations/batch-delete
 * 批量删除 MA 对话
 */
router.post('/batch-delete', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { ids } = req.body as { ids: string[] };
    if (!Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ error: '请提供要删除的对话ID数组' });
      return;
    }

    const placeholders = ids.map(() => '?').join(',');

    await db.run('BEGIN TRANSACTION');
    try {
      await db.run(`DELETE FROM messages WHERE conversation_id IN (${placeholders})`, ids);
      await db.run(`DELETE FROM ai_audit_logs WHERE conversation_id IN (${placeholders})`, ids);
      await db.run(
        `DELETE FROM conversations WHERE id IN (${placeholders}) AND mode = 'multi_agent'`,
        ids
      );
      await db.run('COMMIT');

      res.json({
        data: { deletedCount: ids.length },
        message: `成功删除 ${ids.length} 个对话`
      });
    } catch (innerError) {
      await db.run('ROLLBACK');
      throw innerError;
    }
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/ma/conversations/:id
 * 删除 MA 对话
 */
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    
    // 验证对话存在
    const conversation = await db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ? AND mode = ?',
      [id, 'multi_agent']
    );
    
    if (!conversation) {
      throw new NotFoundError(`MA 对话 ${id} 不存在`);
    }
    
    // 删除相关消息
    await db.run('DELETE FROM messages WHERE conversation_id = ?', [id]);
    
    // 删除相关审计日志
    await db.run('DELETE FROM ai_audit_logs WHERE conversation_id = ?', [id]);
    
    // 删除对话
    await db.run('DELETE FROM conversations WHERE id = ?', [id]);
    
    res.json({
      data: { id },
      message: '删除成功'
    });
  } catch (error) {
    next(error);
  }
});

export { router as maConversationRoutes };

