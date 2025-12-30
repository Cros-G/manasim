import { Router, Request, Response, NextFunction } from 'express';
import { promptService } from '../services/promptService';
import { db } from '../models/database';
// import { errorHandler } from '../middleware/errorHandler';

const router = Router();

// GET /api/prompts - 获取所有提示词
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const prompts = await promptService.getAllPrompts();
    res.json({ data: prompts, message: '获取提示词成功' });
  } catch (error) {
    next(error);
  }
});

// GET /api/prompts/category/:category - 按分类获取提示词 (必须在/:id之前)
router.get('/category/:category', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { category } = req.params;
    const prompts = await promptService.getAllPrompts().then(all => 
      all.filter(p => p.category === category)
    );
    res.json({ data: prompts, message: '获取分类提示词成功' });
  } catch (error) {
    next(error);
  }
});

// GET /api/prompts/versions/:name - 获取提示词版本历史 (按名称，必须在/:id之前)
router.get('/versions/:name', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name } = req.params;
    console.log('版本历史请求 - 原始名称:', name);
    console.log('版本历史请求 - 解码后名称:', name ? decodeURIComponent(name) : 'undefined');
    
    if (!name) {
      res.status(400).json({ message: '缺少提示词名称' });
      return;
    }
    
    // 获取指定名称的所有版本
    const prompts = await promptService.getPromptVersions(decodeURIComponent(name));
    console.log('查询结果:', prompts.length, '个版本');
    res.json({ data: prompts, message: '获取版本历史成功' });
  } catch (error) {
    console.error('版本历史查询错误:', error);
    next(error);
  }
});

// GET /api/prompts/:id - 获取单个提示词
router.get('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ message: '缺少提示词ID' });
      return;
    }
    const prompt = await promptService.getPromptById(id);
    res.json({ data: prompt, message: '获取提示词成功' });
  } catch (error) {
    next(error);
  }
});

// POST /api/prompts - 创建新提示词
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const prompt = await promptService.createPrompt(req.body);
    res.status(201).json({ data: prompt, message: '创建提示词成功' });
  } catch (error) {
    next(error);
  }
});

// PUT /api/prompts/:id - 更新提示词
router.put('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ message: '缺少提示词ID' });
      return;
    }
    const prompt = await promptService.updatePrompt(id, req.body);
    res.json({ data: prompt, message: '更新提示词成功' });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/prompts/:id - 删除提示词
router.delete('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ message: '缺少提示词ID' });
      return;
    }
    await promptService.deletePrompt(id);
    res.json({ message: '删除提示词成功' });
  } catch (error) {
    next(error);
  }
});

// PUT /api/prompts/:id/activate - 激活提示词
router.put('/:id/activate', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ message: '缺少提示词ID' });
      return;
    }
    const prompt = await promptService.activatePrompt(id);
    res.json({ data: prompt, message: '激活提示词成功' });
  } catch (error) {
    next(error);
  }
});

// PUT /api/prompts/:id/deactivate - 停用提示词 (临时使用简单实现)
router.put('/:id/deactivate', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ message: '缺少提示词ID' });
      return;
    }
    // 临时实现：直接更新数据库
    const { db } = require('../models/database');
    await db.run('UPDATE prompts SET is_active = 0 WHERE id = ?', [id]);
    const prompt = await promptService.getPromptById(id);
    res.json({ data: prompt, message: '停用提示词成功' });
  } catch (error) {
    next(error);
  }
});

// POST /api/prompts/preview - 预览提示词（带变量替换）
router.post('/preview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { template, variables } = req.body;
    
    // 如果没有提供变量，尝试从数据库获取示例变量
    let actualVariables = variables;
    if (!actualVariables) {
      try {
        // 从模板中提取变量名
        const variableMatches = template.match(/\$\{([^}]+)\}/g);
        if (variableMatches) {
          const variableNames = variableMatches.map((match: string) => match.slice(2, -1));
          
          // 从数据库获取这些变量的示例值
          actualVariables = {};
          for (const varName of variableNames) {
            const row = await db.get<any>(
              'SELECT sample_value FROM variable_configs WHERE variable_name = ?',
              [varName]
            );
            if (row) {
              actualVariables[varName] = row.sample_value;
            } else {
              actualVariables[varName] = `[${varName}]`; // 占位符
            }
          }
        }
      } catch (error) {
        console.warn('获取示例变量失败:', error);
        actualVariables = {};
      }
    }
    
    // 变量替换实现
    let preview = template;
    if (actualVariables) {
      Object.keys(actualVariables).forEach(key => {
        const regex = new RegExp(`\\$\\{${key}\\}`, 'g');
        preview = preview.replace(regex, actualVariables[key] || '');
      });
    }
    
    res.json({ 
      data: { 
        preview, 
        variables: actualVariables || {} 
      }, 
      message: '预览生成成功' 
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/prompts/:id/versions - 获取提示词版本历史 (简化实现)
router.get('/:id/versions', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ message: '缺少提示词ID' });
      return;
    }
    // 简化实现：返回当前版本
    const prompt = await promptService.getPromptById(id);
    res.json({ data: [prompt], message: '获取版本历史成功' });
  } catch (error) {
    next(error);
  }
});

export { router as promptRoutes };
