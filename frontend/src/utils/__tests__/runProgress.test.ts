/**
 * shouldPollRuns 测试（Bug #18 回归）
 *
 * Run 列表轮询的开关：仅当有未完成的 run 时才轮询，避免无意义请求。
 */

import { shouldPollRuns, POLLING_INTERVAL_MS } from '../runProgress';

describe('shouldPollRuns（Bug #18 回归：仅在有活跃 Run 时轮询）', () => {
  it('有 running 状态的 run 时应返回 true', () => {
    expect(shouldPollRuns([
      { status: 'completed' },
      { status: 'running' },
    ])).toBe(true);
  });

  it('有 pending 状态的 run 时应返回 true', () => {
    expect(shouldPollRuns([
      { status: 'pending' },
    ])).toBe(true);
  });

  it('全部 run 都已完成（completed/failed/stopped）时应返回 false', () => {
    expect(shouldPollRuns([
      { status: 'completed' },
      { status: 'failed' },
      { status: 'stopped' },
    ])).toBe(false);
  });

  it('空列表应返回 false（避免无意义轮询）', () => {
    expect(shouldPollRuns([])).toBe(false);
  });

  it('POLLING_INTERVAL_MS 应导出且大于等于 1 秒（不能太频繁）', () => {
    expect(POLLING_INTERVAL_MS).toBeGreaterThanOrEqual(1000);
    // 不应过长，否则失去自动刷新意义
    expect(POLLING_INTERVAL_MS).toBeLessThanOrEqual(10000);
  });
});
