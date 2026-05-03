/**
 * Eval Run 进度自动刷新工具（Bug #18 修复）
 *
 * 问题：用户启动 Eval 后 UI 冻结，必须手动刷新才能看进度。
 * 解决：列表用轮询；仅在有未完成 run 时启用，无活跃 run 时停止。
 */

/** 列表轮询间隔（毫秒） */
export const POLLING_INTERVAL_MS = 3000;

/**
 * 是否需要继续轮询：列表中有 pending 或 running 的 run 才需要。
 */
export function shouldPollRuns(runs: Array<{ status: string }>): boolean {
  return runs.some((r) => r.status === 'running' || r.status === 'pending');
}
