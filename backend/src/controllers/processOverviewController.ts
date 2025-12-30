/**
 * 流程概述生成控制器
 */

import { Request, Response } from 'express';
import { processOverviewService } from '../services/processOverviewService';

export class ProcessOverviewController {
  /**
   * 生成流程概述（SSE流式响应）
   */
  async generateProcessOverview(req: Request, res: Response): Promise<void> {
    try {
      const { standardId, model } = req.body;
      
      // 参数验证
      if (!standardId) {
        res.status(400).json({
          message: '缺少必需参数: standardId'
        });
        return;
      }
      
      console.log(`\n📋 [流程概述] 开始生成: standardId=${standardId}, model=${model || 'default'}`);
      
      // 设置SSE响应头
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      
      // 发送初始连接成功消息
      res.write(`data: ${JSON.stringify({ type: 'connected', message: '连接成功' })}\n\n`);
      
      // 调用服务，流式发送数据
      try {
        for await (const chunk of processOverviewService.generateProcessOverview({
          standardId,
          model
        })) {
          res.write(`data: ${chunk}\n`);
          
          // 确保数据立即发送
          if (typeof (res as any).flush === 'function') {
            (res as any).flush();
          }
        }
        
        // 发送结束信号
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
        res.end();
        
        console.log(`✅ [流程概述] 生成完成: standardId=${standardId}`);
        
      } catch (serviceError: any) {
        console.error(`❌ [流程概述] 生成失败:`, serviceError);
        
        res.write(`data: ${JSON.stringify({ 
          type: 'error', 
          message: serviceError.message || '生成失败',
          details: serviceError.stack
        })}\n\n`);
        
        res.end();
      }
      
    } catch (error: any) {
      console.error('❌ [流程概述] 处理请求失败:', error);
      
      if (!res.headersSent) {
        res.status(500).json({
          message: '请求处理失败',
          error: error.message
        });
      } else {
        res.write(`data: ${JSON.stringify({ 
          type: 'error', 
          message: error.message || '服务器错误'
        })}\n\n`);
        res.end();
      }
    }
  }
}

export const processOverviewController = new ProcessOverviewController();









