import { Request, Response } from 'express';
import { auditService } from '../services/auditService';

class AuditController {
  /**
   * 获取审计日志列表（轻量 + 分页）
   * Query params: page, pageSize, callType
   */
  async getAllAuditLogs(req: Request, res: Response) {
    try {
      const page = parseInt(req.query['page'] as string) || 1;
      const pageSize = parseInt(req.query['pageSize'] as string) || 20;
      const callType = req.query['callType'] as string | undefined;

      const result = await auditService.getAllAuditLogs({
        page,
        pageSize,
        ...(callType ? { callType } : {})
      });
      res.json({
        data: result.data,
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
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
   * 获取解析失败的审计日志（轻量 + 分页）
   */
  async getFailedParsingLogs(req: Request, res: Response) {
    try {
      const page = parseInt(req.query['page'] as string) || 1;
      const pageSize = parseInt(req.query['pageSize'] as string) || 20;

      const result = await auditService.getFailedParsingLogs({ page, pageSize });
      res.json({
        data: result.data,
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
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
   * 获取单条审计日志完整详情
   */
  async getAuditLogById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ error: 'ID不能为空' });
        return;
      }
      const log = await auditService.getAuditLogById(id);
      if (!log) {
        res.status(404).json({ error: '审计日志不存在' });
        return;
      }
      res.json({ data: log, message: '获取审计日志详情成功' });
    } catch (error) {
      console.error('获取审计日志详情失败:', error);
      res.status(500).json({
        error: '获取审计日志详情失败',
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
