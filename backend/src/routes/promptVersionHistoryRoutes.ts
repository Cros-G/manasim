import { Router, Request, Response, NextFunction } from 'express';
import { promptVersionHistoryService, SourceTable } from '../services/promptVersionHistoryService';

const router = Router();

const VALID_TABLES: SourceTable[] = ['ma_prompts', 'ma_behavior_principles', 'ma_eval_graders'];

function validateTable(table: string): SourceTable {
  if (!VALID_TABLES.includes(table as SourceTable)) {
    throw new Error(`无效的 source_table: ${table}`);
  }
  return table as SourceTable;
}

router.get('/:sourceTable/:sourceId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sourceTable = validateTable(req.params['sourceTable']!);
    const sourceId = req.params['sourceId']!;
    const history = await promptVersionHistoryService.getHistory(sourceTable, sourceId);
    res.json({ data: history });
  } catch (error) {
    next(error);
  }
});

router.post('/:historyId/rollback', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const historyId = req.params['historyId']!;
    await promptVersionHistoryService.rollback(historyId);
    res.json({ message: '回滚成功' });
  } catch (error) {
    next(error);
  }
});

export const promptVersionHistoryRoutes = router;
