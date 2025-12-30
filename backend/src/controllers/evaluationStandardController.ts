import { Request, Response } from 'express';
import { evaluationStandardService } from '../services/evaluationStandardService';
import { evaluationExecutionService } from '../services/evaluationExecutionService';

/**
 * 获取所有评估标准
 */
export async function getAllStandards(_req: Request, res: Response) {
  try {
    const standards = await evaluationStandardService.getAllStandards();
    
    return res.json({
      data: standards,
      message: '获取评估标准列表成功'
    });
  } catch (error) {
    console.error('获取评估标准列表失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: '获取评估标准列表失败'
      }
    });
  }
}

/**
 * 获取激活的评估标准
 */
export async function getActiveStandard(_req: Request, res: Response) {
  try {
    const standard = await evaluationStandardService.getActiveStandard();
    
    if (!standard) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: '没有激活的评估标准'
        }
      });
    }
    
    return res.json({
      data: standard,
      message: '获取激活评估标准成功'
    });
  } catch (error) {
    console.error('获取激活评估标准失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: '获取激活评估标准失败'
      }
    });
  }
}

/**
 * 获取评估标准详情（包含所有维度）
 */
export async function getStandardById(req: Request, res: Response) {
  try {
    const { id } = req.params;
    
    if (!id) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少评估标准ID'
        }
      });
    }
    
    const standard = await evaluationStandardService.getStandardById(id);
    
    if (!standard) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: '评估标准不存在'
        }
      });
    }
    
    // 获取该标准的所有维度
    const criteria = await evaluationStandardService.getCriteriaByStandardId(id);
    
    return res.json({
      data: {
        ...standard,
        criteria
      },
      message: '获取评估标准详情成功'
    });
  } catch (error) {
    console.error('获取评估标准详情失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: '获取评估标准详情失败'
      }
    });
  }
}

// ==================== 新版评估标准 API ====================

/**
 * 获取完整评估标准（含环节和要点）
 */
export async function getStandardWithSections(req: Request, res: Response) {
  try {
    const { id } = req.params;
    
    if (!id) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少评估标准ID'
        }
      });
    }
    
    const standard = await evaluationStandardService.getStandardWithSections(id);
    
    if (!standard) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: '评估标准不存在'
        }
      });
    }
    
    return res.json({
      data: standard,
      message: '获取完整评估标准成功'
    });
  } catch (error) {
    console.error('获取完整评估标准失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: '获取完整评估标准失败'
      }
    });
  }
}

/**
 * 创建评估环节
 */
export async function createSection(req: Request, res: Response) {
  try {
    const { standardId } = req.params;
    const data = req.body;
    
    if (!standardId) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少评估标准ID'
        }
      });
    }
    
    const section = await evaluationStandardService.createSection(standardId, data);
    
    return res.status(201).json({
      data: section,
      message: '创建评估环节成功'
    });
  } catch (error) {
    console.error('创建评估环节失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '创建评估环节失败'
      }
    });
  }
}

/**
 * 更新评估环节
 */
export async function updateSection(req: Request, res: Response) {
  try {
    const { sectionId } = req.params;
    const data = req.body;
    
    if (!sectionId) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少环节ID'
        }
      });
    }
    
    const section = await evaluationStandardService.updateSection(sectionId, data);
    
    return res.json({
      data: section,
      message: '更新评估环节成功'
    });
  } catch (error) {
    console.error('更新评估环节失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '更新评估环节失败'
      }
    });
  }
}

/**
 * 删除评估环节
 */
export async function deleteSection(req: Request, res: Response) {
  try {
    const { sectionId } = req.params;
    
    if (!sectionId) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少环节ID'
        }
      });
    }
    
    await evaluationStandardService.deleteSection(sectionId);
    
    return res.json({
      message: '删除评估环节成功'
    });
  } catch (error) {
    console.error('删除评估环节失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '删除评估环节失败'
      }
    });
  }
}

/**
 * 创建评分要点
 */
export async function createScoringPoint(req: Request, res: Response) {
  try {
    const { sectionId } = req.params;
    const data = req.body;
    
    if (!sectionId) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少环节ID'
        }
      });
    }
    
    const point = await evaluationStandardService.createScoringPoint(sectionId, data);
    
    return res.status(201).json({
      data: point,
      message: '创建评分要点成功'
    });
  } catch (error) {
    console.error('创建评分要点失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '创建评分要点失败'
      }
    });
  }
}

/**
 * 更新评分要点
 */
export async function updateScoringPoint(req: Request, res: Response) {
  try {
    const { pointId } = req.params;
    const data = req.body;
    
    if (!pointId) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少要点ID'
        }
      });
    }
    
    const point = await evaluationStandardService.updateScoringPoint(pointId, data);
    
    return res.json({
      data: point,
      message: '更新评分要点成功'
    });
  } catch (error) {
    console.error('更新评分要点失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '更新评分要点失败'
      }
    });
  }
}

/**
 * 删除评分要点
 */
export async function deleteScoringPoint(req: Request, res: Response) {
  try {
    const { pointId } = req.params;
    
    if (!pointId) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少要点ID'
        }
      });
    }
    
    await evaluationStandardService.deleteScoringPoint(pointId);
    
    return res.json({
      message: '删除评分要点成功'
    });
  } catch (error) {
    console.error('删除评分要点失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '删除评分要点失败'
      }
    });
  }
}

/**
 * 校验环节权重
 */
export async function validateSectionWeights(req: Request, res: Response) {
  try {
    const { standardId } = req.params;
    
    if (!standardId) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少评估标准ID'
        }
      });
    }
    
    const result = await evaluationStandardService.validateSectionWeights(standardId);
    
    return res.json({
      data: result,
      message: '权重校验完成'
    });
  } catch (error) {
    console.error('权重校验失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '权重校验失败'
      }
    });
  }
}

/**
 * 校验要点权重
 */
export async function validatePointWeights(req: Request, res: Response) {
  try {
    const { sectionId } = req.params;
    
    if (!sectionId) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少环节ID'
        }
      });
    }
    
    const result = await evaluationStandardService.validatePointWeights(sectionId);
    
    return res.json({
      data: result,
      message: '权重校验完成'
    });
  } catch (error) {
    console.error('权重校验失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '权重校验失败'
      }
    });
  }
}

/**
 * 执行评估
 */
export async function executeEvaluation(req: Request, res: Response) {
  try {
    const { conversationId, standardId } = req.body;
    const { model } = req.body;
    
    if (!conversationId || !standardId) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少对话ID或评估标准ID'
        }
      });
    }
    
    const report = await evaluationExecutionService.executeEvaluation(
      conversationId,
      standardId,
      model
    );
    
    return res.status(201).json({
      data: report,
      message: '评估执行成功'
    });
  } catch (error) {
    console.error('评估执行失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '评估执行失败'
      }
    });
  }
}

// ==================== 评估标准CRUD API ====================

/**
 * 创建新的评估标准
 */
export async function createStandard(req: Request, res: Response) {
  try {
    const { name, description, is_active } = req.body;
    
    if (!name) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少必填字段: name'
        }
      });
    }
    
    const standard = await evaluationStandardService.createStandard({
      name,
      description,
      is_active
    });
    
    return res.status(201).json({
      data: standard,
      message: '创建评估标准成功'
    });
  } catch (error) {
    console.error('创建评估标准失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '创建评估标准失败'
      }
    });
  }
}

/**
 * 更新评估标准
 */
export async function updateStandard(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const { name, description } = req.body;
    
    if (!id) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少评估标准ID'
        }
      });
    }
    
    const standard = await evaluationStandardService.updateStandard(id, {
      name,
      description
    });
    
    return res.json({
      data: standard,
      message: '更新评估标准成功'
    });
  } catch (error) {
    console.error('更新评估标准失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '更新评估标准失败'
      }
    });
  }
}

/**
 * 删除评估标准
 */
export async function deleteStandard(req: Request, res: Response) {
  try {
    const { id } = req.params;
    
    if (!id) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少评估标准ID'
        }
      });
    }
    
    await evaluationStandardService.deleteStandard(id);
    
    return res.json({
      message: '删除评估标准成功'
    });
  } catch (error) {
    console.error('删除评估标准失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '删除评估标准失败'
      }
    });
  }
}

/**
 * 激活评估标准
 */
export async function activateStandard(req: Request, res: Response) {
  try {
    const { id } = req.params;
    
    if (!id) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: '缺少评估标准ID'
        }
      });
    }
    
    const standard = await evaluationStandardService.activateStandard(id);
    
    return res.json({
      data: standard,
      message: '激活评估标准成功'
    });
  } catch (error) {
    console.error('激活评估标准失败:', error);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '激活评估标准失败'
      }
    });
  }
}

