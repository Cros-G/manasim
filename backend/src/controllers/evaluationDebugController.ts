/**
 * 评估提示词调试控制器
 */

import { Request, Response } from 'express';
import { evaluationDebugService, PromptType } from '../services/evaluationDebugService';
import { evaluationService } from '../services/evaluationService';

export class EvaluationDebugController {
  /**
   * 调试评估提示词（SSE流式响应）
   */
  async debugPrompt(req: Request, res: Response): Promise<void> {
    try {
      const { conversationId, promptType, model, standardId, global } = req.body;
      
      // 1. 参数验证
      if (!conversationId) {
        res.status(400).json({
          message: '缺少必需参数: conversationId'
        });
        return;
      }
      
      if (!promptType) {
        res.status(400).json({
          message: '缺少必需参数: promptType'
        });
        return;
      }
      
      // 验证promptType是否有效
      const validPromptTypes: PromptType[] = [
        // Classic 版
        'info_delivery_batch', 'info_delivery_overall', 'objection_handling_batch', 'general_sections_batch',
        // H 版
        'h_general_sections_batch', 'h_demand_alignment_batch', 'h_boundary_management_batch', 'h_overall_summary'
      ];
      if (!validPromptTypes.includes(promptType as PromptType)) {
        res.status(400).json({
          message: `无效的promptType: ${promptType}，有效值为: ${validPromptTypes.join(', ')}`
        });
        return;
      }
      
      // 2. 权限检查：验证对话是否可评估
      const canEvaluate = await evaluationService.canEvaluateConversation(conversationId);
      if (!canEvaluate) {
        res.status(400).json({
          message: '该对话不满足评估条件（需要至少3轮对话）'
        });
        return;
      }
      
      console.log(`\n🐛 [调试] 开始调试评估提示词: conversationId=${conversationId}, promptType=${promptType}, standardId=${standardId || 'auto'}, global=${global ? 'EN' : 'CN'}`);
      
      // 3. 设置SSE响应头
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no'); // 禁用nginx缓冲
      
      // 4. 发送初始连接成功消息
      res.write(`data: ${JSON.stringify({ type: 'connected', message: '连接成功' })}\n\n`);
      
      // 5. 调用调试服务，流式发送数据
      try {
        for await (const chunk of evaluationDebugService.debugPrompt({
          conversationId,
          promptType: promptType as PromptType,
          model,
          standardId,
          global: global === true  // 确保为布尔值
        })) {
          // 发送数据块
          res.write(`data: ${chunk}\n`);
          
          // 确保数据立即发送（某些环境支持flush方法）
          if (typeof (res as any).flush === 'function') {
            (res as any).flush();
          }
        }
        
        // 6. 发送结束信号
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
        res.end();
        
        console.log(`✅ [调试] 评估提示词调试完成: conversationId=${conversationId}`);
        
      } catch (debugError: any) {
        console.error(`❌ [调试] 评估提示词调试失败:`, debugError);
        
        // 发送错误信息
        res.write(`data: ${JSON.stringify({ 
          type: 'error', 
          message: debugError.message || '调试失败',
          details: debugError.stack
        })}\n\n`);
        
        res.end();
      }
      
    } catch (error: any) {
      console.error('❌ [调试] 处理调试请求失败:', error);
      
      // 如果响应还未开始，返回JSON错误
      if (!res.headersSent) {
        res.status(500).json({
          message: '调试请求处理失败',
          error: error.message
        });
      } else {
        // 如果SSE已经开始，发送错误事件
        res.write(`data: ${JSON.stringify({ 
          type: 'error', 
          message: error.message || '服务器错误'
        })}\n\n`);
        res.end();
      }
    }
  }
}

export const evaluationDebugController = new EvaluationDebugController();

