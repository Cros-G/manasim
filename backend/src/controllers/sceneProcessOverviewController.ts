/**
 * 场景流程概述生成控制器
 * 为场景生成并保存流程概述
 */

import { Request, Response } from 'express';
import { processOverviewService } from '../services/processOverviewService';
import { sceneProcessOverviewService } from '../services/sceneProcessOverviewService';
import { sceneService } from '../services/sceneService';

export class SceneProcessOverviewController {
  /**
   * 为场景生成流程概述（SSE流式响应）
   * POST /api/scenes/:sceneId/generate-process-overview
   * Body: { model?: string } (可选：指定AI模型)
   */
  async generateForScene(req: Request, res: Response): Promise<void> {
    try {
      const { sceneId } = req.params;
      const { model } = req.body; // 可选参数：指定AI模型
      
      // 参数验证
      if (!sceneId) {
        res.status(400).json({
          message: '缺少必需参数: sceneId'
        });
        return;
      }
      
      // 1. 获取场景信息
      let scene;
      try {
        scene = await sceneService.getSceneById(sceneId);
      } catch (error: any) {
        res.status(404).json({
          message: `场景不存在: ${sceneId}`,
          error: error.message
        });
        return;
      }
      
      // 2. 获取场景的评估标准ID
      const standardId = scene.evaluationStandard?.standard_id;
      
      if (!standardId) {
        res.status(400).json({
          message: '该场景尚未配置评估标准，请先为场景设置评估标准'
        });
        return;
      }
      
      console.log(`\n📋 [场景流程概述] 开始生成:`);
      console.log(`   - 场景ID: ${sceneId}`);
      console.log(`   - 场景名称: ${scene.name}`);
      console.log(`   - 评估标准ID: ${standardId}`);
      
      // 设置SSE响应头
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      
      // 发送连接成功消息
      res.write(`data: ${JSON.stringify({ type: 'connected', message: '连接成功' })}\n\n`);
      
      // 累积完整的Markdown输出（用于最后解析JSON）
      let fullMarkdown = '';
      
      try {
        // 流式生成流程概述
        const generateOptions: any = { standardId };
        if (model) {
          generateOptions.model = model;
        }
        
        for await (const chunk of processOverviewService.generateProcessOverview(generateOptions)) {
          // 解析chunk获取内容
          try {
            const data = JSON.parse(chunk);
            
            // 累积Markdown内容
            if (data.type === 'chunk' && data.content) {
              fullMarkdown += data.content;
            }
            
            // 转发给前端
            res.write(`data: ${chunk}\n`);
            
            // 立即发送
            if (typeof (res as any).flush === 'function') {
              (res as any).flush();
            }
          } catch (parseError) {
            // chunk可能不是JSON格式，直接转发
            res.write(`data: ${chunk}\n`);
          }
        }
        
        // 生成完成，开始解析JSON
        res.write(`data: ${JSON.stringify({ 
          type: 'status', 
          message: '正在解析和保存数据...' 
        })}\n\n`);
        
        console.log(`📝 [场景流程概述] Markdown生成完成，长度: ${fullMarkdown.length}`);
        
        // 从Markdown中提取JSON
        const jsonString = sceneProcessOverviewService.extractJsonFromMarkdown(fullMarkdown);
        
        if (!jsonString) {
          throw new Error('未能从生成结果中提取JSON数据，请检查AI输出格式');
        }
        
        console.log(`🔍 [场景流程概述] JSON提取成功`);
        
        // 解析并验证JSON
        const processData = sceneProcessOverviewService.parseAndValidate(jsonString);
        
        console.log(`✅ [场景流程概述] JSON验证通过`);
        
        // 保存到数据库
        await sceneProcessOverviewService.saveToScene(sceneId, processData);
        
        console.log(`💾 [场景流程概述] 已保存到数据库`);
        
        // 发送成功消息和解析结果
        res.write(`data: ${JSON.stringify({ 
          type: 'complete', 
          message: '流程概述生成并保存成功',
          data: processData
        })}\n\n`);
        
        res.end();
        
        console.log(`✅ [场景流程概述] 完整流程结束: sceneId=${sceneId}`);
        
      } catch (serviceError: any) {
        console.error(`❌ [场景流程概述] 处理失败:`, serviceError);
        
        res.write(`data: ${JSON.stringify({ 
          type: 'error', 
          message: serviceError.message || '处理失败',
          details: serviceError.stack
        })}\n\n`);
        
        res.end();
      }
      
    } catch (error: any) {
      console.error('❌ [场景流程概述] 请求处理失败:', error);
      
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

export const sceneProcessOverviewController = new SceneProcessOverviewController();

