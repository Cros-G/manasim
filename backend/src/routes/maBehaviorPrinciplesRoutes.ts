/**
 * MA 行为准则 API 路由
 * 
 * 提供对 MA 系统各环节类型行为准则的管理接口
 */

import { Router, Request, Response, NextFunction } from 'express';
import { maBehaviorPrinciplesService } from '../services/maBehaviorPrinciplesService';
import { ValidationError } from '../middleware/errorHandler';
import { MAStageType } from '../types/ma';

const router = Router();

/**
 * GET /api/ma/behavior-principles
 * 获取所有行为准则
 */
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const principles = await maBehaviorPrinciplesService.getAllPrinciples();
    res.json({ 
      data: principles, 
      message: '获取行为准则成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ma/behavior-principles/stage/:stageType
 * 根据环节类型获取行为准则
 */
router.get('/stage/:stageType', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { stageType } = req.params;
    
    // 验证环节类型（支持 classic 版和 h 版）
    const validStageTypes: MAStageType[] = [
      // Classic 版
      'opening',
      'probing',
      'value_demonstration',
      'objection_handling',
      'closing',
      'ending',
      // H 版（harassment 骚扰应对）
      'emotional_containment',
      'issue_framing',
      'option_offering',
      'boundary_escalation',
      'closure_documentation'
    ];
    
    if (!validStageTypes.includes(stageType as MAStageType)) {
      throw new ValidationError(`无效的环节类型: ${stageType}`);
    }
    
    const principle = await maBehaviorPrinciplesService.getPrincipleByStageType(
      stageType as MAStageType
    );
    
    res.json({ 
      data: principle, 
      message: '获取行为准则成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ma/behavior-principles/:id
 * 根据 ID 获取行为准则
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    
    if (!id) {
      throw new ValidationError('行为准则 ID 不能为空');
    }
    
    const principle = await maBehaviorPrinciplesService.getPrincipleById(id);
    
    res.json({ 
      data: principle, 
      message: '获取行为准则成功' 
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/ma/behavior-principles/:id
 * 更新行为准则
 */
router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { principlesContent } = req.body;
    
    if (!id) {
      throw new ValidationError('行为准则 ID 不能为空');
    }
    
    if (!principlesContent) {
      throw new ValidationError('行为准则内容不能为空');
    }
    
    const principle = await maBehaviorPrinciplesService.updatePrinciple(id, {
      principlesContent
    });
    
    res.json({ 
      data: principle, 
      message: '更新行为准则成功' 
    });
  } catch (error) {
    next(error);
  }
});

export { router as maBehaviorPrinciplesRoutes };

