import { Request, Response, NextFunction } from 'express';
import { sceneService } from '../services/sceneService';

class SceneController {
  /**
   * 获取所有场景
   */
  async getAllScenes(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const scenes = await sceneService.getAllScenes();
      res.json({ data: scenes });
    } catch (error) {
      next(error);
    }
  }

  /**
   * 根据ID获取场景
   */
  async getSceneById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ error: '场景ID不能为空' });
        return;
      }

      const scene = await sceneService.getSceneById(id);
      res.json(scene);
    } catch (error) {
      next(error);
    }
  }

  /**
   * 创建场景
   */
  async createScene(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const scene = await sceneService.createScene(req.body);
      res.status(201).json(scene);
    } catch (error) {
      next(error);
    }
  }

  /**
   * 更新场景
   */
  async updateScene(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ error: '场景ID不能为空' });
        return;
      }

      const scene = await sceneService.updateScene(id, req.body);
      res.json(scene);
    } catch (error) {
      next(error);
    }
  }

  /**
   * 删除场景
   */
  async deleteScene(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ error: '场景ID不能为空' });
        return;
      }

      await sceneService.deleteScene(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * 重新生成场景剧本
   */
  async regenerateScript(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ error: '场景ID不能为空' });
        return;
      }

      const result = await sceneService.regenerateScript(id);
      
      if (result.success) {
        res.json({ 
          success: true, 
          message: '剧本重新生成成功' 
        });
      } else {
        res.status(400).json({ 
          success: false, 
          error: result.error 
        });
      }
    } catch (error) {
      next(error);
    }
  }
}

export const sceneController = new SceneController();