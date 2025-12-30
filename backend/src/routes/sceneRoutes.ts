import express from 'express';
import { sceneController } from '../controllers/sceneController';
import { sceneProcessOverviewController } from '../controllers/sceneProcessOverviewController';

const router = express.Router();

// GET /api/scenes - 获取所有场景
router.get('/', sceneController.getAllScenes);

// GET /api/scenes/:id - 获取单个场景
router.get('/:id', sceneController.getSceneById);

// POST /api/scenes - 创建场景
router.post('/', sceneController.createScene);

// PUT /api/scenes/:id - 更新场景
router.put('/:id', sceneController.updateScene);

// DELETE /api/scenes/:id - 删除场景
router.delete('/:id', sceneController.deleteScene);

// POST /api/scenes/:id/regenerate-script - 重新生成场景剧本
router.post('/:id/regenerate-script', sceneController.regenerateScript);

// POST /api/scenes/:sceneId/generate-process-overview - 为场景生成流程概述
router.post('/:sceneId/generate-process-overview', (req, res) => {
  sceneProcessOverviewController.generateForScene(req, res);
});

export { router as sceneRoutes };




