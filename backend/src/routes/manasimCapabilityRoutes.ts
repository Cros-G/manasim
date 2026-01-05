/**
 * ManaSim 能力框架路由
 */

import { Router } from 'express';
import * as controller from '../controllers/manasimCapabilityController';

const router = Router();

// ============================================================================
// 能力路由
// ============================================================================

// 获取所有能力
router.get('/', controller.getAllCapabilities);

// 获取单个能力
router.get('/:id', controller.getCapabilityById);

// 创建能力
router.post('/', controller.createCapability);

// 更新能力
router.put('/:id', controller.updateCapability);

// 删除能力
router.delete('/:id', controller.deleteCapability);

// 能力排序
router.put('/reorder', controller.reorderCapabilities);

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

