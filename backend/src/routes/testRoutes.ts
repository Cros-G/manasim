import express from 'express';
import { sceneService } from '../services/sceneService';
import { sceneFormatterService } from '../services/sceneFormatterService';
import { variableService } from '../services/variableService';
import { openaiService } from '../services/openaiService';
import { promptService } from '../services/promptService';

const router = express.Router();

// AI模型列表
const AI_MODELS = [
  { value: 'chatbot-roleplay-gpt-5-1', label: 'GPT-5.1 (Roleplay)' },
  { value: 'gpt-4o', label: 'GPT-4o' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
  { value: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
  { value: 'gpt-4', label: 'GPT-4' },
  { value: 'qwen-plus', label: 'Qwen-Plus' },
];

/**
 * 流式聊天性能测试端点 (SSE)
 * 返回：首token延迟、每个token的时间戳、总token数、实时TPM
 */
router.post('/stream-latency', async (req, res): Promise<void> => {
  try {
    const { message, model = 'chatbot-roleplay-gpt-5-1', sceneId } = req.body;
    
    if (!message) {
      res.status(400).json({ error: '消息内容不能为空' });
      return;
    }
    
    console.log(`\n🧪 [流式延迟测试] 开始测试: model=${model}, sceneId=${sceneId || 'none'}`);
    
    // 设置 SSE 响应头
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    
    // 发送初始连接成功消息
    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: Date.now() })}\n\n`);
    
    // 获取系统提示词
    let systemPrompt = '你是一个智能助手，请回答用户的问题。';
    if (sceneId) {
      try {
        const scene = await sceneService.getSceneById(sceneId);
        systemPrompt = await promptService.buildSystemPrompt(scene, undefined);
      } catch (e) {
        console.log('使用默认系统提示词');
      }
    }
    
    // 获取客户端
    const client = openaiService.getClient(model);
    
    // 记录请求开始时间
    const requestStartTime = Date.now();
    res.write(`data: ${JSON.stringify({ type: 'request_start', timestamp: requestStartTime })}\n\n`);
    
    // GPT-5/GPT-5.1模型只支持temperature=1
    const temperature = model.includes('gpt-5') ? 1 : 0.3;
    
    // 创建流式请求
    const stream = await client.chat.completions.create({
      model: model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: message }
      ],
      stream: true,
      temperature: temperature,
    });
    
    let firstTokenTime: number | null = null;
    let tokenCount = 0;
    let fullContent = '';
    let tokenTimestamps: number[] = [];
    
    // 处理流式响应
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || '';
      if (content) {
        const currentTime = Date.now();
        
        // 记录首 token 时间
        if (firstTokenTime === null) {
          firstTokenTime = currentTime;
          const ttft = firstTokenTime - requestStartTime;
          console.log(`⏱️  首token延迟: ${ttft}ms`);
          
          res.write(`data: ${JSON.stringify({ 
            type: 'first_token', 
            ttft,
            timestamp: currentTime 
          })}\n\n`);
        }
        
        tokenCount++;
        tokenTimestamps.push(currentTime);
        fullContent += content;
        
        // 计算实时 TPM (基于最近的输出速度)
        let realtimeTpm = 0;
        if (tokenTimestamps.length >= 2) {
          const elapsed = currentTime - (firstTokenTime || requestStartTime);
          realtimeTpm = Math.round((tokenCount / elapsed) * 60000); // 转换为每分钟
        }
        
        // 发送 token 数据
        res.write(`data: ${JSON.stringify({
          type: 'token',
          content,
          tokenIndex: tokenCount,
          timestamp: currentTime,
          realtimeTpm
        })}\n\n`);
      }
    }
    
    // 计算最终统计数据
    const endTime = Date.now();
    const totalTime = endTime - requestStartTime;
    const outputTime = firstTokenTime ? endTime - firstTokenTime : 0;
    const averageTpm = outputTime > 0 ? Math.round((tokenCount / outputTime) * 60000) : 0;
    
    // 发送完成事件
    res.write(`data: ${JSON.stringify({
      type: 'complete',
      stats: {
        ttft: firstTokenTime ? firstTokenTime - requestStartTime : null,
        totalTokens: tokenCount,
        totalTime,
        outputTime,
        averageTpm,
        fullContent
      },
      timestamp: endTime
    })}\n\n`);
    
    console.log(`✅ [流式延迟测试] 完成: tokens=${tokenCount}, TTFT=${firstTokenTime ? firstTokenTime - requestStartTime : 'N/A'}ms, TPM=${averageTpm}`);
    
    res.end();
    
  } catch (error: any) {
    console.error('❌ [流式延迟测试] 失败:', error);
    
    res.write(`data: ${JSON.stringify({
      type: 'error',
      message: error.message || '测试失败',
      timestamp: Date.now()
    })}\n\n`);
    
    res.end();
  }
});

// 获取可用的AI模型列表
router.get('/models', async (_req, res): Promise<void> => {
  res.json({ models: AI_MODELS });
});

// 测试YAML生成功能
router.get('/scene-yaml/:sceneId', async (req, res): Promise<void> => {
  try {
    const { sceneId } = req.params;
    const scene = await sceneService.getSceneById(sceneId);
    const yaml = sceneFormatterService.formatSceneToYAML(scene);
    
    res.json({
      scene_id: sceneId,
      scene_name: scene.name,
      yaml_content: yaml
    });
  } catch (error: any) {
    console.error('生成场景YAML失败:', error);
    res.status(500).json({ error: error.message });
    return;
  }
});

// 测试变量生成功能
router.get('/variable-content/:sceneId', async (req, res): Promise<void> => {
  try {
    const { sceneId } = req.params;
    const content = await variableService.generateSceneContentVariable(sceneId);
    
    res.json({
      variable_name: 'scene.content',
      scene_id: sceneId,
      content: content
    });
  } catch (error: any) {
    console.error('生成变量内容失败:', error);
    res.status(500).json({ error: error.message });
    return;
  }
});

// 测试示例YAML
router.get('/sample-yaml', async (_req, res): Promise<void> => {
  try {
    const sampleYaml = sceneFormatterService.generateSampleYAML();
    
    res.json({
      description: '示例场景YAML格式',
      yaml_content: sampleYaml
    });
  } catch (error: any) {
    console.error('生成示例YAML失败:', error);
    res.status(500).json({ error: error.message });
    return;
  }
});

export { router as testRoutes };
