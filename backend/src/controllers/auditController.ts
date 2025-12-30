import { Request, Response } from 'express';
import { auditService } from '../services/auditService';

class AuditController {
  /**
   * 获取所有审计日志
   */
  async getAllAuditLogs(_req: Request, res: Response) {
    try {
      const auditLogs = await auditService.getAllAuditLogs();
      res.json({
        data: auditLogs,
        message: '获取审计日志成功'
      });
    } catch (error) {
      console.error('获取审计日志失败:', error);
      res.status(500).json({
        error: '获取审计日志失败',
        details: error instanceof Error ? error.message : '未知错误'
      });
    }
  }

  /**
   * 获取解析失败的审计日志
   */
  async getFailedParsingLogs(_req: Request, res: Response) {
    try {
      const failedLogs = await auditService.getFailedParsingLogs();
      res.json({
        data: failedLogs,
        message: '获取解析失败日志成功'
      });
    } catch (error) {
      console.error('获取解析失败日志失败:', error);
      res.status(500).json({
        error: '获取解析失败日志失败',
        details: error instanceof Error ? error.message : '未知错误'
      });
    }
  }

  /**
   * 根据对话ID获取审计日志
   */
  async getAuditLogsByConversation(req: Request, res: Response): Promise<void> {
    try {
      const { conversationId } = req.params;
      if (!conversationId) {
        res.status(400).json({
          error: '对话ID不能为空'
        });
        return;
      }
      const auditLogs = await auditService.getAuditLogsByConversation(conversationId);
      res.json({
        data: auditLogs,
        message: '获取对话审计日志成功'
      });
    } catch (error) {
      console.error('获取对话审计日志失败:', error);
      res.status(500).json({
        error: '获取对话审计日志失败',
        details: error instanceof Error ? error.message : '未知错误'
      });
    }
  }

  /**
   * 清理旧的审计日志
   */
  async cleanupOldLogs(_req: Request, res: Response) {
    try {
      await auditService.cleanupOldLogs();
      res.json({
        message: '清理旧日志成功'
      });
    } catch (error) {
      console.error('清理旧日志失败:', error);
      res.status(500).json({
        error: '清理旧日志失败',
        details: error instanceof Error ? error.message : '未知错误'
      });
    }
  }
}

export const auditController = new AuditController();
