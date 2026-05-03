/**
 * conversationLockService 测试
 *
 * 目的：保证同一 conversationId 下的关键写操作（用户消息、重说、流式回复）
 * 串行执行，避免心理状态被并发请求覆盖（Bug #2 回归）。
 */

import { conversationLock } from '../../src/services/conversationLockService';

describe('conversationLockService', () => {
  it('同一 conversationId 的两个 fn 必须串行执行', async () => {
    // Arrange
    const events: string[] = [];
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // Act：并发触发两个 fn
    const p1 = conversationLock.runExclusive('conv-A', async () => {
      events.push('A1-start');
      await sleep(30);
      events.push('A1-end');
      return 'r1';
    });
    const p2 = conversationLock.runExclusive('conv-A', async () => {
      events.push('A2-start');
      await sleep(10);
      events.push('A2-end');
      return 'r2';
    });

    const [r1, r2] = await Promise.all([p1, p2]);

    // Assert：第二个 fn 必须等到第一个完成才能开始
    expect(r1).toBe('r1');
    expect(r2).toBe('r2');
    expect(events).toEqual(['A1-start', 'A1-end', 'A2-start', 'A2-end']);
  });

  it('不同 conversationId 之间应可并发执行', async () => {
    // Arrange
    const events: string[] = [];
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // Act
    const pA = conversationLock.runExclusive('conv-X', async () => {
      events.push('X-start');
      await sleep(30);
      events.push('X-end');
    });
    const pB = conversationLock.runExclusive('conv-Y', async () => {
      events.push('Y-start');
      await sleep(10);
      events.push('Y-end');
    });

    await Promise.all([pA, pB]);

    // Assert：Y 应该比 X 先完成（Y 不被 X 阻塞）
    const xEnd = events.indexOf('X-end');
    const yEnd = events.indexOf('Y-end');
    expect(yEnd).toBeLessThan(xEnd);
  });

  it('fn 抛错时锁必须释放，下一个 fn 仍能执行', async () => {
    // Arrange
    const events: string[] = [];

    // Act：第一个抛错
    const p1 = conversationLock
      .runExclusive('conv-Z', async () => {
        events.push('Z1-start');
        throw new Error('boom');
      })
      .catch((e: unknown) => {
        events.push(`Z1-error:${(e as Error).message}`);
      });

    // 第二个紧随其后
    const p2 = conversationLock.runExclusive('conv-Z', async () => {
      events.push('Z2-executed');
      return 'ok';
    });

    const [, r2] = await Promise.all([p1, p2]);

    // Assert：第二个必须执行成功，不能被卡住
    expect(r2).toBe('ok');
    expect(events).toContain('Z1-error:boom');
    expect(events).toContain('Z2-executed');
  });

  it('应正确传播 fn 的返回值', async () => {
    const result = await conversationLock.runExclusive('conv-V', async () => {
      return { a: 1, b: 'two' };
    });
    expect(result).toEqual({ a: 1, b: 'two' });
  });

  it('完成后应释放 Map 中的条目，避免长期内存泄漏', async () => {
    // Arrange
    const before = conversationLock.activeLockCount();

    // Act
    await conversationLock.runExclusive('conv-once-1', async () => 'done');
    await conversationLock.runExclusive('conv-once-2', async () => 'done');

    // 给微任务一个释放周期
    await new Promise((r) => setImmediate(r));

    // Assert：lock count 不应持续增长
    const after = conversationLock.activeLockCount();
    expect(after).toBeLessThanOrEqual(before);
  });
});
