/**
 * 对话级互斥锁服务（Bug #2 修复）
 *
 * 用途：保证同一 conversationId 的写操作串行执行，避免：
 *   - 用户快速连发消息时心理状态被并发更新覆盖
 *   - 「重说」过程中用户又发新消息，导致重说回复了错误的 user 消息
 *   - 流式回复 + 普通回复同时进入相同对话
 *
 * 实现：基于 Promise 链的 FIFO 串行化。单进程内存锁；当前部署模型为单实例后端，
 * 这是最简单且足够的方案。如果将来横向扩展为多实例，需要替换为分布式锁
 * （如 Redis SETNX 或 Postgres advisory lock）。
 *
 * 不要在已经持锁的代码路径里再次获取同一个 conversationId 的锁——会死锁。
 * 调用方必须只在路由层入口处包裹一次。
 */

class ConversationLockService {
  /**
   * 每个 conversationId 对应一个「锁尾」Promise。新请求 chain 在尾后，
   * 然后把自己作为新尾。完成时如果自己仍是尾，则从 Map 中移除该 key 以避免内存泄漏。
   */
  private locks = new Map<string, Promise<void>>();

  /**
   * 在 conversationId 互斥的前提下执行 fn。
   * 返回 fn 的结果；fn 抛错则透传，但锁照常释放。
   */
  async runExclusive<T>(conversationId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(conversationId) ?? Promise.resolve();

    // 创建本次的「释放信号」
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });

    // 把自己接到链尾：新尾 = 旧尾 then -> 本次完成
    // 注意：用 .catch 吃掉前一个的错误，避免 unhandled rejection 把整条链炸掉
    const newTail = previous.catch(() => undefined).then(() => current);
    this.locks.set(conversationId, newTail);

    try {
      // 等到前面所有 fn 都跑完
      await previous.catch(() => undefined);
      // 真正执行
      return await fn();
    } finally {
      // 释放本次锁
      release();
      // 清理：仅当当前 newTail 仍是 Map 中最新的链尾时才删除
      // 避免误删已经接在我们后面的请求
      if (this.locks.get(conversationId) === newTail) {
        this.locks.delete(conversationId);
      }
    }
  }

  /**
   * 用于测试与监控：当前活跃锁数量
   */
  activeLockCount(): number {
    return this.locks.size;
  }
}

export const conversationLock = new ConversationLockService();
