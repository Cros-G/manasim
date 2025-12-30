import express from 'express';
import { evaluationService } from '../services/evaluationService';
import { evaluationServiceV2 } from '../services/evaluationServiceV2';
import { evaluationStandardService } from '../services/evaluationStandardService';
import { evaluationProgressManager } from '../services/evaluationProgressManager';
import { evaluationDebugController } from '../controllers/evaluationDebugController';
import { processOverviewController } from '../controllers/processOverviewController';
import { promptService } from '../services/promptService';
// import { openaiService } from '../services/openaiService'; // 暂时不需要
import { EvaluationRequest } from '../types';

const router = express.Router();

// 获取评估进度
router.get('/progress/:conversationId', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const progress = evaluationProgressManager.getProgress(conversationId);
    
    if (!progress) {
      return res.status(404).json({
        message: '未找到评估进度'
      });
    }
    
    return res.json({
      data: progress,
      message: '获取评估进度成功'
    });
  } catch (error) {
    console.error('获取评估进度失败:', error);
    return res.status(500).json({
      message: '获取评估进度失败'
    });
  }
});

// 获取对话的评估记录
router.get('/conversation/:conversationId', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const evaluations = await evaluationService.getEvaluationsByConversation(conversationId);
    
    return res.json({ 
      data: evaluations, 
      message: '获取评估记录成功' 
    });
  } catch (error) {
    console.error('获取评估记录失败:', error);
    return res.status(500).json({ 
      message: '获取评估记录失败' 
    });
  }
});

// 检查对话是否可以评估
router.get('/conversation/:conversationId/can-evaluate', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const canEvaluate = await evaluationService.canEvaluateConversation(conversationId);
    
    return res.json({ 
      data: { canEvaluate }, 
      message: canEvaluate ? '可以进行评估' : '消息数量不足，需要至少3条消息' 
    });
  } catch (error) {
    console.error('检查评估条件失败:', error);
    return res.status(500).json({ 
      message: '检查评估条件失败' 
    });
  }
});

// 创建评估（非流式）- V1版本（旧版）
router.post('/create', async (req, res) => {
  try {
    const request: EvaluationRequest = req.body;
    const evaluation = await evaluationService.createEvaluation(request);
    
    return res.status(201).json({ 
      data: evaluation, 
      message: '评估创建成功' 
    });
  } catch (error) {
    console.error('创建评估失败:', error);
    return res.status(500).json({ 
      message: error instanceof Error ? error.message : '创建评估失败' 
    });
  }
});

// 创建评估 V2（批量评估版本）
router.post('/create-v2', async (req, res) => {
  try {
    const { conversationId, standardId } = req.body;
    
    if (!conversationId) {
      return res.status(400).json({ 
        message: '缺少conversationId参数' 
      });
    }
    
    console.log(`\n🚀 [API] 收到V2评估请求: conversationId=${conversationId}, standardId=${standardId || '使用场景自带'}`);
    
    const evaluation = await evaluationServiceV2.executeEvaluation(conversationId, standardId);
    
    return res.status(201).json({ 
      data: evaluation, 
      message: '评估创建成功（V2批量评估）' 
    });
  } catch (error) {
    console.error('创建V2评估失败:', error);
    return res.status(500).json({ 
      message: error instanceof Error ? error.message : '创建评估失败' 
    });
  }
});

// 流式评估端点（暂时禁用）
/*
router.post('/stream', async (req, res) => {
  try {
    const request: EvaluationRequest = req.body;
    
    // 设置SSE响应头
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Cache-Control');

    // 准备评估数据
    const evaluationData = await evaluationService.streamEvaluation(request);
    
    // 发送开始事件
    res.write(`data: ${JSON.stringify({
      type: 'start',
      data: {
        evaluationId: evaluationData.evaluationId,
        model: evaluationData.model
      }
    })}\n\n`);

    // 获取评估模型的客户端
    const client = (openaiService as any).getClient(evaluationData.model);
    
    // 创建流式请求
    const stream = await client.chat.completions.create({
      model: evaluationData.model,
      messages: [
        { role: 'system', content: evaluationData.prompt }
      ],
      stream: true,
      temperature: 0.3
    });

    let fullContent = '';

    // 处理流式响应
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || '';
      if (content) {
        fullContent += content;
        
        // 发送内容块
        res.write(`data: ${JSON.stringify({
          type: 'content',
          data: { content }
        })}\n\n`);
      }
    }

    // 更新数据库中的评估内容
    await evaluationService.updateStreamEvaluation(evaluationData.evaluationId, fullContent);

    // 发送完成事件
    res.write(`data: ${JSON.stringify({
      type: 'complete',
      data: {
        evaluationId: evaluationData.evaluationId,
        fullContent
      }
    })}\n\n`);

    res.end();

  } catch (error) {
    console.error('流式评估失败:', error);
    
    // 发送错误事件
    res.write(`data: ${JSON.stringify({
      type: 'error',
      data: { 
        message: error instanceof Error ? error.message : '流式评估失败' 
      }
    })}\n\n`);
    
    res.end();
  }
});
*/

// 删除评估记录（暂时禁用）
/*
router.delete('/:evaluationId', async (req, res) => {
  try {
    const { evaluationId } = req.params;
    await evaluationService.deleteEvaluation(evaluationId);
    
    return res.json({ 
      message: '评估记录删除成功' 
    });
  } catch (error) {
    console.error('删除评估记录失败:', error);
    return res.status(500).json({ 
      message: '删除评估记录失败' 
    });
  }
});
*/

// ============ 评估提示词调试 API ============

// 调试评估提示词（SSE流式响应）
router.post('/debug', (req, res) => {
  evaluationDebugController.debugPrompt(req, res);
});

// 两步式调试 - Step 1: 三路并行评估
router.post('/debug/three-way', async (req, res) => {
  try {
    const { conversationId, model, variant } = req.body;
    
    if (!conversationId) {
      return res.status(400).json({ message: '缺少必需参数: conversationId' });
    }
    
    const { evaluationDebugTwoStepService } = await import('../services/evaluationDebugTwoStepService');
    const result = await evaluationDebugTwoStepService.executeThreeWayEvaluation({ conversationId, model, variant });
    
    return res.json({ data: result, message: '三路评估完成' });
  } catch (error: any) {
    console.error('❌ 三路评估失败:', error);
    return res.status(500).json({ message: error.message || '三路评估失败' });
  }
});

// 两步式调试 - Step 2: 流式生成总体报告
router.post('/debug/overall-summary', async (req, res): Promise<void> => {
  try {
    const { conversationId, threeWayResults, model, variant } = req.body;
    
    if (!conversationId) {
      res.status(400).json({ message: '缺少必需参数: conversationId' });
      return;
    }
    
    if (!threeWayResults) {
      res.status(400).json({ message: '缺少必需参数: threeWayResults' });
      return;
    }
    
    // 设置SSE响应头
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    
    const { evaluationDebugTwoStepService } = await import('../services/evaluationDebugTwoStepService');
    
    for await (const chunk of evaluationDebugTwoStepService.generateOverallSummary({ 
      conversationId, 
      threeWayResults, 
      model,
      variant 
    })) {
      res.write(`data: ${chunk}\n`);
      if (typeof (res as any).flush === 'function') {
        (res as any).flush();
      }
    }
    
    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();
    
  } catch (error: any) {
    console.error('❌ 生成总体报告失败:', error);
    
    if (!res.headersSent) {
      res.status(500).json({ message: error.message || '生成总体报告失败' });
    } else {
      res.write(`data: ${JSON.stringify({ type: 'error', message: error.message })}\n\n`);
      res.end();
    }
  }
});

// ============ 评估标准管理 API ============

// 获取激活的评估标准（含所有环节）
router.get('/standards/active', async (_req, res) => {
  try {
    const standard = await evaluationStandardService.getActiveStandard();
    
    if (!standard) {
      return res.status(404).json({ 
        message: '没有激活的评估标准' 
      });
    }
    
    const criteria = await evaluationStandardService.getCriteriaByStandardId(standard.id);
    
    return res.json({ 
      data: {
        standard,
        criteria
      },
      message: '获取评估标准成功' 
    });
  } catch (error) {
    console.error('获取评估标准失败:', error);
    return res.status(500).json({ 
      message: '获取评估标准失败' 
    });
  }
});

// 获取指定评估标准（含所有环节）
router.get('/standards/:standardId', async (req, res) => {
  try {
    const { standardId } = req.params;
    const result = await evaluationStandardService.getStandardWithCriteria(standardId);
    
    if (!result) {
      return res.status(404).json({ 
        message: '评估标准不存在' 
      });
    }
    
    return res.json({ 
      data: result,
      message: '获取评估标准成功' 
    });
  } catch (error) {
    console.error('获取评估标准失败:', error);
    return res.status(500).json({ 
      message: '获取评估标准失败' 
    });
  }
});

// 添加评估环节
router.post('/standards/:standardId/criteria', async (req, res) => {
  try {
    const { standardId } = req.params;
    const { phase_name, evaluation_content, score_3_criteria, score_4_criteria, score_5_criteria, weight } = req.body;
    
    // 验证必填字段
    if (!phase_name || !evaluation_content || !score_3_criteria || !score_4_criteria || !score_5_criteria || weight === undefined) {
      return res.status(400).json({ 
        message: '缺少必填字段' 
      });
    }
    
    // 验证权重
    if (weight < 0 || weight > 1) {
      return res.status(400).json({ 
        message: '权重必须在0-1之间' 
      });
    }
    
    const criteria = await evaluationStandardService.createCriteria(standardId, {
      phase_name,
      evaluation_content,
      score_3_criteria,
      score_4_criteria,
      score_5_criteria,
      weight
    });
    
    return res.status(201).json({ 
      data: criteria,
      message: '添加环节成功' 
    });
  } catch (error) {
    console.error('添加环节失败:', error);
    return res.status(500).json({ 
      message: error instanceof Error ? error.message : '添加环节失败' 
    });
  }
});

// 批量更新环节排序（必须在 :criteriaId 路由之前）
router.put('/standards/:standardId/criteria/reorder', async (req, res) => {
  try {
    const { updates } = req.body;
    
    if (!Array.isArray(updates)) {
      return res.status(400).json({ 
        message: '更新数据格式错误' 
      });
    }
    
    await evaluationStandardService.reorderCriteria(updates);
    
    return res.json({ 
      message: '更新排序成功' 
    });
  } catch (error) {
    console.error('更新排序失败:', error);
    return res.status(500).json({ 
      message: error instanceof Error ? error.message : '更新排序失败' 
    });
  }
});

// 更新评估环节
router.put('/standards/:standardId/criteria/:criteriaId', async (req, res) => {
  try {
    const { criteriaId } = req.params;
    const { phase_name, evaluation_content, score_3_criteria, score_4_criteria, score_5_criteria, weight } = req.body;
    
    // 验证权重
    if (weight !== undefined && (weight < 0 || weight > 1)) {
      return res.status(400).json({ 
        message: '权重必须在0-1之间' 
      });
    }
    
    const criteria = await evaluationStandardService.updateCriteria(criteriaId, {
      phase_name,
      evaluation_content,
      score_3_criteria,
      score_4_criteria,
      score_5_criteria,
      weight
    });
    
    return res.json({ 
      data: criteria,
      message: '更新环节成功' 
    });
  } catch (error) {
    console.error('更新环节失败:', error);
    return res.status(500).json({ 
      message: error instanceof Error ? error.message : '更新环节失败' 
    });
  }
});

// 删除评估环节
router.delete('/standards/:standardId/criteria/:criteriaId', async (req, res) => {
  try {
    const { criteriaId } = req.params;
    
    await evaluationStandardService.deleteCriteria(criteriaId);
    
    return res.json({ 
      message: '删除环节成功' 
    });
  } catch (error) {
    console.error('删除环节失败:', error);
    return res.status(500).json({ 
      message: error instanceof Error ? error.message : '删除环节失败' 
    });
  }
});

// 验证权重总和
router.get('/standards/:standardId/validate-weights', async (req, res) => {
  try {
    const { standardId } = req.params;
    
    const result = await evaluationStandardService.validateWeights(standardId);
    
    return res.json({ 
      data: result,
      message: result.valid ? '权重校验通过' : result.message
    });
  } catch (error) {
    console.error('权重校验失败:', error);
    return res.status(500).json({ 
      message: '权重校验失败' 
    });
  }
});

// ============ 批量获取评估提示词 API ============

// 定义评估提示词 ID 映射
const EVALUATION_PROMPT_IDS: Record<'classic' | 'h', Record<'zh' | 'en', string[]>> = {
  classic: {
    zh: [
      'prompt_eval_info_delivery_batch',
      'prompt_eval_info_delivery_overall',
      'prompt_eval_objection_handling_batch',
      'prompt_eval_general_sections_batch',
      'prompt_overall_summary'
    ],
    en: [
      'prompt_eval_info_delivery_batch_en',
      'prompt_eval_info_delivery_overall_en',
      'prompt_eval_objection_handling_batch_en',
      'prompt_eval_general_sections_batch_en',
      'prompt_eval_overall_summary_en'
    ]
  },
  h: {
    zh: [
      'prompt_eval_h_demand_alignment_batch',
      'prompt_eval_h_demand_alignment_overall',
      'prompt_eval_h_boundary_management_batch',
      'prompt_eval_h_general_sections_batch',
      'prompt_eval_h_overall_summary'
    ],
    en: [
      'prompt_eval_h_demand_alignment_batch_en',
      'prompt_eval_h_demand_alignment_overall_en',
      'prompt_eval_h_boundary_management_batch_en',
      'prompt_eval_h_general_sections_batch_en',
      'prompt_eval_h_overall_summary_en'
    ]
  }
};

// 批量获取评估提示词
router.get('/prompts/batch', async (req, res) => {
  try {
    const variantParam = req.query['variant'] as string | undefined;
    const langParam = req.query['lang'] as string | undefined;
    
    const variant: 'classic' | 'h' = (variantParam === 'classic' || variantParam === 'h') ? variantParam : 'classic';
    const lang: 'zh' | 'en' = (langParam === 'zh' || langParam === 'en') ? langParam : 'zh';
    
    const promptIds = EVALUATION_PROMPT_IDS[variant][lang];
    const prompts: Array<{ id: string; name: string; template: string }> = [];
    
    for (const promptId of promptIds) {
      try {
        const prompt = await promptService.getPromptById(promptId);
        if (prompt) {
          prompts.push({
            id: promptId,
            name: prompt.name,
            template: prompt.template
          });
        }
      } catch (error) {
        console.warn(`获取提示词 ${promptId} 失败:`, error);
      }
    }
    
    return res.json({
      data: {
        variant,
        lang,
        prompts
      },
      message: `获取 ${variant} 版 (${lang === 'zh' ? '中文' : '英文'}) 评估提示词成功`
    });
  } catch (error) {
    console.error('批量获取评估提示词失败:', error);
    return res.status(500).json({
      message: '批量获取评估提示词失败'
    });
  }
});

// ============ 流程概述生成 API ============

// 生成流程概述（SSE流式响应）
router.post('/generate-process-overview', (req, res) => {
  processOverviewController.generateProcessOverview(req, res);
});

export { router as evaluationRoutes };


