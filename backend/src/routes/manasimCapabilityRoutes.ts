/**
 * ManaSim 能力框架路由
 */

import { Router } from 'express';
import * as controller from '../controllers/manasimCapabilityController';

const router = Router();

// ============================================================================
// 能力路由
// ============================================================================

// 导出所有能力（必须在 /:id 之前）
router.get('/export', controller.exportCapabilities);

// 导入能力（必须在 /:id 之前）
router.post('/import', controller.importCapabilities);

// 获取所有能力
router.get('/', controller.getAllCapabilities);

// 获取能力列表（用于选择器）- 必须在 /:id 之前
router.get('/selector', controller.getForSelector);

// 能力排序 - 必须在 /:id 之前
router.put('/reorder', controller.reorderCapabilities);

// 获取单个能力
router.get('/:id', controller.getCapabilityById);

// 创建能力
router.post('/', controller.createCapability);

// 更新能力
router.put('/:id', controller.updateCapability);

// 删除能力
router.delete('/:id', controller.deleteCapability);

// ============================================================================
// 子能力路由
// ============================================================================

// 创建子能力
router.post('/:id/subs', controller.createSubCapability);

// 子能力排序
router.put('/:id/subs/reorder', controller.reorderSubCapabilities);

// 更新子能力（注意：这里用的是子能力ID）
router.put('/subs/:id', controller.updateSubCapability);

// 删除子能力
router.delete('/subs/:id', controller.deleteSubCapability);

export default router;

