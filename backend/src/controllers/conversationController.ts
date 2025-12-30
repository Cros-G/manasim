import { Request, Response, NextFunction } from 'express';
import { conversationService } from '../services/conversationService';
import { ConversationCreateRequest, MessageCreateRequest } from '../types';
import { ValidationError } from '../middleware/errorHandler';

class ConversationController {
  async getAllConversations(_req: Request, res: Response, next: NextFunction) {
    try {
      const conversations = await conversationService.getAllConversations();
      res.json({ data: conversations });
    } catch (error) {
      next(error);
    }
  }

  async getConversationById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      if (!id) {
        throw new ValidationError('对话ID不能为空');
      }
      const conversation = await conversationService.getConversationById(id);
      res.json({ data: conversation });
    } catch (error) {
      next(error);
    }
  }

  async createConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const conversationData: ConversationCreateRequest = req.body;
      
      // Basic validation
      if (!conversationData.name) {
        throw new ValidationError('对话名称不能为空');
      }

      // 新模式验证：必须提供 task_id（场景ID）或 template_id
      // 场景现在包含所有必要信息，不再需要单独的角色ID
      const hasScene = conversationData.task_id;
      const hasTemplate = conversationData.template_id;
      
      if (!hasScene && !hasTemplate) {
        throw new ValidationError('请选择场景或模板');
      }

      const conversation = await conversationService.createConversation(conversationData);
      res.status(201).json({ 
        data: conversation, 
        message: '对话创建成功' 
      });
    } catch (error) {
      next(error);
    }
  }

  async updateConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      if (!id) {
        throw new ValidationError('对话ID不能为空');
      }
      
      const updateData = req.body;
      const conversation = await conversationService.updateConversation(id, updateData);
      res.json({ 
        data: conversation, 
        message: '对话更新成功' 
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      if (!id) {
        throw new ValidationError('对话ID不能为空');
      }
      await conversationService.deleteConversation(id);
      res.json({ message: '对话删除成功' });
    } catch (error) {
      next(error);
    }
  }

  async sendMessage(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      if (!id) {
        throw new ValidationError('对话ID不能为空');
      }
      
      const messageData: MessageCreateRequest = req.body;
      if (!messageData.content || !messageData.role) {
        throw new ValidationError('消息内容和角色不能为空');
      }

      const message = await conversationService.sendMessage(id, messageData);
      res.status(201).json({ 
        data: message, 
        message: '消息发送成功' 
      });
    } catch (error) {
      next(error);
    }
  }

  async sendMessageWithAI(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      if (!id) {
        throw new ValidationError('对话ID不能为空');
      }
      
      const { content, model, isTimeUp } = req.body;
      if (!content) {
        throw new ValidationError('消息内容不能为空');
      }

      const result = await conversationService.sendMessageWithAIReply(id, content, model, isTimeUp);
      res.status(201).json({ 
        data: result, 
        message: isTimeUp ? '对话已结束' : 'AI对话成功' 
      });
    } catch (error) {
      next(error);
    }
  }

  async regenerateLastMessage(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      if (!id) {
        throw new ValidationError('对话ID不能为空');
      }
      
      const { model } = req.body;

      console.log('🔄 [Controller] 收到重说请求, conversationId:', id, 'model:', model);
      
      const result = await conversationService.regenerateLastMessage(id, model);
      
      console.log('✅ [Controller] 重说成功');
      
      res.status(201).json({ 
        data: result, 
        message: 'AI重新生成成功' 
      });
    } catch (error) {
      console.error('❌ [Controller] 重说失败:', error);
      next(error);
    }
  }
}

export const conversationController = new ConversationController();
