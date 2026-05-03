/**
 * MA Eval 路由测试
 *
 * 聚焦：删 Run 时必须级联删除 eval 产生的对话/消息/审计日志（Bug #9 回归）。
 */

import request from 'supertest';
import express, { Express } from 'express';

jest.mock('../../src/models/database', () => ({
  db: { all: jest.fn(), get: jest.fn(), run: jest.fn() }
}));
jest.mock('../../src/services/maEvalGraderService', () => ({
  maEvalGraderService: {}
}));
jest.mock('../../src/services/maEvalDefinitionService', () => ({
  maEvalDefinitionService: {}
}));
jest.mock('../../src/services/maEvalRunnerService', () => ({
  maEvalRunnerService: {
    isRunActive: jest.fn().mockReturnValue(false),
    stopRun: jest.fn(),
  }
}));
jest.mock('../../src/services/maEvalExportService', () => ({
  maEvalExportService: {}
}));
jest.mock('../../src/services/maEvalQueryService', () => ({}));

import maEvalRoutes from '../../src/routes/maEvalRoutes';
import { db } from '../../src/models/database';

describe('MA Eval Routes', () => {
  let app: Express;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/ma/eval', maEvalRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('DELETE /runs/:id（Bug #9 回归：级联删除 eval 对话/消息/审计）', () => {
    it('删 Run 时应同时删除该 Run 关联的所有 eval conversations、messages 和 ai_audit_logs', async () => {
      // Arrange
      const runId = 'run-1';
      (db.get as jest.Mock).mockResolvedValue({ status: 'completed' });

      // SELECT trial ids → 两个 trial
      // SELECT conversation ids → 两个 conversation（一个 trial 可能 conversation_id=null）
      (db.all as jest.Mock).mockImplementation((sql: string) => {
        if (/SELECT id FROM ma_eval_trials/.test(sql)) {
          return Promise.resolve([{ id: 'trial-1' }, { id: 'trial-2' }]);
        }
        if (/SELECT conversation_id FROM ma_eval_trials/.test(sql)) {
          return Promise.resolve([
            { conversation_id: 'conv-eval-1' },
            { conversation_id: 'conv-eval-2' },
            { conversation_id: null }
          ]);
        }
        return Promise.resolve([]);
      });
      (db.run as jest.Mock).mockResolvedValue(undefined);

      // Act
      const res = await request(app).delete(`/api/ma/eval/runs/${runId}`);

      // Assert
      expect(res.status).toBe(200);

      const runCalls = (db.run as jest.Mock).mock.calls.map((c) => c[0] as string);

      // 关键：messages、ai_audit_logs、conversations 必须按顺序被清理
      expect(runCalls.some((sql) => /DELETE FROM messages WHERE conversation_id IN/.test(sql)))
        .toBe(true);
      expect(runCalls.some((sql) => /DELETE FROM ai_audit_logs WHERE conversation_id IN/.test(sql)))
        .toBe(true);
      expect(runCalls.some((sql) => /DELETE FROM conversations WHERE id IN/.test(sql)))
        .toBe(true);

      // null conversation_id 不应被传递给 DELETE 调用
      const convDeleteCall = (db.run as jest.Mock).mock.calls.find((c) =>
        /DELETE FROM conversations WHERE id IN/.test(c[0] as string)
      );
      expect(convDeleteCall).toBeDefined();
      expect(convDeleteCall![1]).toEqual(['conv-eval-1', 'conv-eval-2']);
      expect(convDeleteCall![1]).not.toContain(null);
    });

    it('Run 没有 trial 时，不应触发任何 conversation/messages 删除', async () => {
      // Arrange
      const runId = 'empty-run';
      (db.get as jest.Mock).mockResolvedValue({ status: 'completed' });
      (db.all as jest.Mock).mockImplementation((sql: string) => {
        if (/SELECT id FROM ma_eval_trials/.test(sql)) return Promise.resolve([]);
        if (/SELECT conversation_id FROM ma_eval_trials/.test(sql)) return Promise.resolve([]);
        return Promise.resolve([]);
      });
      (db.run as jest.Mock).mockResolvedValue(undefined);

      // Act
      const res = await request(app).delete(`/api/ma/eval/runs/${runId}`);

      // Assert
      expect(res.status).toBe(200);
      const runCalls = (db.run as jest.Mock).mock.calls.map((c) => c[0] as string);

      // 不应出现关于 messages / conversations 的清理（因为没有 trial）
      expect(runCalls.some((sql) => /DELETE FROM conversations WHERE id IN/.test(sql)))
        .toBe(false);
    });
  });

  describe('POST /runs/batch-delete（Bug #9 回归）', () => {
    it('批量删 Run 时应级联删除所有 eval conversations、messages 和 ai_audit_logs', async () => {
      // Arrange
      (db.all as jest.Mock).mockImplementation((sql: string) => {
        if (/SELECT id FROM ma_eval_trials/.test(sql)) {
          return Promise.resolve([{ id: 't1' }, { id: 't2' }, { id: 't3' }]);
        }
        if (/SELECT conversation_id FROM ma_eval_trials/.test(sql)) {
          return Promise.resolve([
            { conversation_id: 'c1' },
            { conversation_id: 'c2' },
          ]);
        }
        return Promise.resolve([]);
      });
      (db.run as jest.Mock).mockResolvedValue(undefined);

      // Act
      const res = await request(app)
        .post('/api/ma/eval/runs/batch-delete')
        .send({ run_ids: ['r1', 'r2'] });

      // Assert
      expect(res.status).toBe(200);
      const runCalls = (db.run as jest.Mock).mock.calls.map((c) => c[0] as string);

      expect(runCalls.some((sql) => /DELETE FROM messages WHERE conversation_id IN/.test(sql)))
        .toBe(true);
      expect(runCalls.some((sql) => /DELETE FROM ai_audit_logs WHERE conversation_id IN/.test(sql)))
        .toBe(true);
      expect(runCalls.some((sql) => /DELETE FROM conversations WHERE id IN/.test(sql)))
        .toBe(true);
    });
  });
});
