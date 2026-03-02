/**
 * MA 提示词 API 路由
 * 
 * 提供对 Facilitator 和 Customer 提示词模板的管理接口
 * 支持版本管理：新建、编辑、激活、删除版本
 */

import { Router, Request, Response, NextFunction } from 'express';
import { maPromptService } from '../services/maPromptService';
import { ValidationError } from '../middleware/errorHandler';
import { MAPromptType } from '../types/ma';

const router = Router();

// 验证提示词类型的辅助函数
const validatePromptType = (promptType: string): MAPromptType => {
  const validTypes: MAPromptType[] = [
    'facilitator', 
    'customer',
    'facilitator_trust',
    'facilitator_stage',
    'facilitator_state',
    'facilitator_info_extractor',
    'facilitator_divergence'
  ];
  if (!validTypes.includes(promptType as MAPromptType)) {
    throw new ValidationError(`无效的提示词类型: ${promptType}，有效值: ${validTypes.join(', ')}`);
  }
  return promptType as MAPromptType;
};

/**
 * GET /api/ma/prompts
 * 获取所有 MA 提示词（所有版本）
 */
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const prompts = await maPromptService.getAllPrompts();
    res.json({ 
      data: prompts, 
      message: '获取 MA 提示词成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ma/prompts/type/:promptType
 * 根据类型获取激活的提示词
 */
router.get('/type/:promptType', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { promptType } = req.params as { promptType: string };
    const validatedType = validatePromptType(promptType);
    const prompt = await maPromptService.getPromptByType(validatedType);
    
    res.json({ 
      data: prompt, 
      message: '获取 MA 提示词成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ma/prompts/type/:promptType/versions
 * 获取指定类型的所有版本
 */
router.get('/type/:promptType/versions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { promptType } = req.params as { promptType: string };
    const validatedType = validatePromptType(promptType);
    const versions = await maPromptService.getVersionsByType(validatedType);
    
    res.json({ 
      data: versions, 
      message: '获取版本列表成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/ma/prompts/type/:promptType/versions
 * 创建新版本
 */
router.post('/type/:promptType/versions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { promptType } = req.params as { promptType: string };
    const validatedType = validatePromptType(promptType);
    const { name, template, variables, userMessage } = req.body;
    
    if (!name || !template) {
      throw new ValidationError('名称和模板内容不能为空');
    }
    
    const prompt = await maPromptService.createVersion(validatedType, {
      name,
      template,
      variables,
      userMessage
    });
    
    res.status(201).json({ 
      data: prompt, 
      message: '创建版本成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ma/prompts/:id
 * 根据 ID 获取提示词
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    
    if (!id) {
      throw new ValidationError('提示词 ID 不能为空');
    }
    
    const prompt = await maPromptService.getPromptById(id);
    
    res.json({ 
      data: prompt, 
      message: '获取 MA 提示词成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/ma/prompts/:id
 * 更新提示词
 */
router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { name, template, variables, userMessage } = req.body;
    
    if (!id) {
      throw new ValidationError('提示词 ID 不能为空');
    }
    
    const updateData: { name?: string; template?: string; variables?: string[]; userMessage?: string | null } = {};
    if (name !== undefined) updateData.name = name;
    if (template !== undefined) updateData.template = template;
    if (variables !== undefined) updateData.variables = variables;
    if (userMessage !== undefined) updateData.userMessage = userMessage;
    
    if (Object.keys(updateData).length === 0) {
      throw new ValidationError('至少需要提供一个要更新的字段');
    }
    
    const prompt = await maPromptService.updatePrompt(id, updateData);
    
    res.json({ 
      data: prompt, 
      message: '更新 MA 提示词成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/ma/prompts/:id/activate
 * 激活指定版本
 */
router.post('/:id/activate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    
    if (!id) {
      throw new ValidationError('提示词 ID 不能为空');
    }
    
    const prompt = await maPromptService.activateVersion(id);
    
    res.json({ 
      data: prompt, 
      message: '激活版本成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/ma/prompts/:id/duplicate
 * 复制版本
 */
router.post('/:id/duplicate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    
    if (!id) {
      throw new ValidationError('提示词 ID 不能为空');
    }
    
    const prompt = await maPromptService.duplicateVersion(id, name);
    
    res.status(201).json({ 
      data: prompt, 
      message: '复制版本成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/ma/prompts/:id
 * 删除版本（不能删除激活的版本）
 */
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    
    if (!id) {
      throw new ValidationError('提示词 ID 不能为空');
    }
    
    await maPromptService.deleteVersion(id);
    
    res.json({ 
      data: { id }, 
      message: '删除版本成功' 
    });
  } catch (error) {
    next(error);
  }
});

export { router as maPromptRoutes };

