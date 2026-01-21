/**
 * ManaSim 能力框架控制器
 */

import { Request, Response, NextFunction } from 'express';
import { manasimCapabilityService } from '../services/manasimCapabilityService';

// ============================================================================
// 能力 API
// ============================================================================

/**
 * 获取所有能力
 */
export async function getAllCapabilities(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const capabilities = await manasimCapabilityService.getAllCapabilities();
    res.json({ success: true, data: capabilities });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取单个能力
 */
export async function getCapabilityById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const capability = await manasimCapabilityService.getCapabilityById(id);
    
    if (!capability) {
      res.status(404).json({ success: false, error: '能力不存在' });
      return;
    }
    
    res.json({ success: true, data: capability });
  } catch (error) {
    next(error);
  }
}

/**
 * 创建能力
 */
export async function createCapability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { name, description } = req.body;
    
    if (!name || typeof name !== 'string' || name.trim() === '') {
      res.status(400).json({ success: false, error: '能力名称不能为空' });
      return;
    }
    
    const capability = await manasimCapabilityService.createCapability({
      name: name.trim(),
      description: description?.trim()
    });
    
    res.status(201).json({ success: true, data: capability });
  } catch (error) {
    next(error);
  }
}

/**
 * 更新能力
 */
export async function updateCapability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const { name, description, sort_order } = req.body;
    
    const capability = await manasimCapabilityService.updateCapability(id, {
      name: name?.trim(),
      description: description?.trim(),
      sort_order
    });
    
    if (!capability) {
      res.status(404).json({ success: false, error: '能力不存在' });
      return;
    }
    
    res.json({ success: true, data: capability });
  } catch (error) {
    next(error);
  }
}

/**
 * 删除能力
 */
export async function deleteCapability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const result = await manasimCapabilityService.deleteCapability(id);
    
    res.json({
      success: true,
      data: result,
      message: result.referencedScenarios > 0
        ? `已删除，原有 ${result.referencedScenarios} 个场景的能力标签已清空`
        : '已删除'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * 能力排序
 */
export async function reorderCapabilities(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { ids } = req.body;
    
    if (!Array.isArray(ids)) {
      res.status(400).json({ success: false, error: 'ids 必须是数组' });
      return;
    }
    
    await manasimCapabilityService.reorderCapabilities(ids);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// 子能力 API
// ============================================================================

/**
 * 创建子能力
 */
export async function createSubCapability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const capabilityId = req.params['id'] as string;
    const { name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria } = req.body;
    
    // 验证必填字段
    const errors: string[] = [];
    if (!name?.trim()) errors.push('子能力名称不能为空');
    if (!definition?.trim()) errors.push('子能力定义不能为空');
    if (!level_1_criteria?.trim()) errors.push('等级1标准不能为空');
    if (!level_2_criteria?.trim()) errors.push('等级2标准不能为空');
    if (!level_3_criteria?.trim()) errors.push('等级3标准不能为空');
    if (!level_4_criteria?.trim()) errors.push('等级4标准不能为空');
    if (!level_5_criteria?.trim()) errors.push('等级5标准不能为空');
    
    if (errors.length > 0) {
      res.status(400).json({ success: false, error: errors.join('；') });
      return;
    }
    
    const subCapability = await manasimCapabilityService.createSubCapability(capabilityId, {
      name: name.trim(),
      definition: definition.trim(),
      level_1_criteria: level_1_criteria.trim(),
      level_2_criteria: level_2_criteria.trim(),
      level_3_criteria: level_3_criteria.trim(),
      level_4_criteria: level_4_criteria.trim(),
      level_5_criteria: level_5_criteria.trim()
    });
    
    res.status(201).json({ success: true, data: subCapability });
  } catch (error: any) {
    if (error.message?.includes('不存在')) {
      res.status(404).json({ success: false, error: error.message });
      return;
    }
    next(error);
  }
}

/**
 * 更新子能力
 */
export async function updateSubCapability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const { name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, weight, sort_order } = req.body;
    
    const subCapability = await manasimCapabilityService.updateSubCapability(id, {
      name: name?.trim(),
      definition: definition?.trim(),
      level_1_criteria: level_1_criteria?.trim(),
      level_2_criteria: level_2_criteria?.trim(),
      level_3_criteria: level_3_criteria?.trim(),
      level_4_criteria: level_4_criteria?.trim(),
      level_5_criteria: level_5_criteria?.trim(),
      weight,
      sort_order
    });
    
    if (!subCapability) {
      res.status(404).json({ success: false, error: '子能力不存在' });
      return;
    }
    
    res.json({ success: true, data: subCapability });
  } catch (error) {
    next(error);
  }
}

/**
 * 删除子能力
 */
export async function deleteSubCapability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const deleted = await manasimCapabilityService.deleteSubCapability(id);
    
    if (!deleted) {
      res.status(404).json({ success: false, error: '子能力不存在' });
      return;
    }
    
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}

/**
 * 子能力排序
 */
export async function reorderSubCapabilities(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const capabilityId = req.params['id'] as string;
    const { ids } = req.body;
    
    if (!Array.isArray(ids)) {
      res.status(400).json({ success: false, error: 'ids 必须是数组' });
      return;
    }
    
    await manasimCapabilityService.reorderSubCapabilities(capabilityId, ids);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取能力列表（用于选择器）
 * @deprecated 使用 getAllSubCapabilitiesFlat 替代
 */
export async function getForSelector(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const capabilities = await manasimCapabilityService.getForSelector();
    res.json({ success: true, data: capabilities });
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// 🆕 子能力扁平管理 API（新架构）
// ============================================================================

/**
 * 获取所有子能力（扁平列表）
 */
export async function getAllSubCapabilitiesFlat(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subCapabilities = await manasimCapabilityService.getAllSubCapabilities();
    res.json({ success: true, data: subCapabilities });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取子能力列表（用于选择器）
 */
export async function getSubCapabilitiesForSelector(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subCapabilities = await manasimCapabilityService.getSubCapabilitiesForSelector();
    res.json({ success: true, data: subCapabilities });
  } catch (error) {
    next(error);
  }
}

/**
 * 创建独立子能力（不依赖能力标签）
 */
export async function createSubCapabilityIndependent(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, weight } = req.body;
    
    // 验证必填字段
    const errors: string[] = [];
    if (!name?.trim()) errors.push('子能力名称不能为空');
    if (!definition?.trim()) errors.push('子能力定义不能为空');
    if (!level_1_criteria?.trim()) errors.push('等级1标准不能为空');
    if (!level_2_criteria?.trim()) errors.push('等级2标准不能为空');
    if (!level_3_criteria?.trim()) errors.push('等级3标准不能为空');
    if (!level_4_criteria?.trim()) errors.push('等级4标准不能为空');
    if (!level_5_criteria?.trim()) errors.push('等级5标准不能为空');
    
    if (errors.length > 0) {
      res.status(400).json({ success: false, error: errors.join('；') });
      return;
    }
    
    const subCapability = await manasimCapabilityService.createSubCapabilityIndependent({
      name: name.trim(),
      definition: definition.trim(),
      level_1_criteria: level_1_criteria.trim(),
      level_2_criteria: level_2_criteria.trim(),
      level_3_criteria: level_3_criteria.trim(),
      level_4_criteria: level_4_criteria.trim(),
      level_5_criteria: level_5_criteria.trim(),
      weight
    });
    
    res.status(201).json({ success: true, data: subCapability });
  } catch (error) {
    next(error);
  }
}

/**
 * 获取场景关联的子能力
 */
export async function getScenarioSubCapabilities(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scenarioId = req.params['scenarioId'] as string;
    const subCapabilities = await manasimCapabilityService.getScenarioSubCapabilities(scenarioId);
    res.json({ success: true, data: subCapabilities });
  } catch (error) {
    next(error);
  }
}

/**
 * 更新场景的子能力关联
 */
export async function updateScenarioSubCapabilities(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scenarioId = req.params['scenarioId'] as string;
    const { links } = req.body;
    
    if (!Array.isArray(links)) {
      res.status(400).json({ success: false, error: 'links 必须是数组' });
      return;
    }
    
    // 验证每个 link 的格式
    for (const link of links) {
      if (!link.sub_capability_id) {
        res.status(400).json({ success: false, error: '每个 link 必须包含 sub_capability_id' });
        return;
      }
      if (typeof link.weight !== 'number' || link.weight < 1 || link.weight > 100) {
        res.status(400).json({ success: false, error: '权重必须是 1-100 的整数' });
        return;
      }
    }
    
    const result = await manasimCapabilityService.updateScenarioSubCapabilities(scenarioId, links);
    
    if (!result.success) {
      res.status(400).json({ success: false, error: result.error });
      return;
    }
    
    res.json({ success: true, warnings: result.warnings });
  } catch (error) {
    next(error);
  }
}

/**
 * 检查场景是否可以发起评估
 */
export async function canEvaluateScenario(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scenarioId = req.params['scenarioId'] as string;
    const result = await manasimCapabilityService.canEvaluate(scenarioId);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// 导出/导入 API
// ============================================================================

/**
 * 导出所有能力框架
 */
export async function exportCapabilities(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await manasimCapabilityService.exportAllCapabilities();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

/**
 * 导入能力框架（同名覆盖）
 */
export async function importCapabilities(
  req: Request,
  res: Response,
  _next: NextFunction
): Promise<void> {
  try {
    const { capabilities } = req.body;
    if (!Array.isArray(capabilities)) {
      res.status(400).json({ success: false, error: '无效的导入数据格式' });
      return;
    }
    const result = await manasimCapabilityService.importCapabilities(capabilities);
    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error('[ManaSim] 能力框架导入错误:', error.message);
    res.status(500).json({ success: false, error: error.message || '导入失败' });
  }
}

