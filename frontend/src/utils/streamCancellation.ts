/**
 * SSE 流取消分类工具
 *
 * 区分 SSE 流被 abort 时的来源，让组件可以做不同响应：
 *   - user-cancelled: 用户点了「取消生成」按钮 → 清理 streaming 占位 + 显示 toast
 *   - auto-cancelled: useEffect cleanup（切对话/卸载组件）触发 → 静默
 *   - no-cancel:      不是 abort，是真错误 → 走错误处理路径
 */

export type StreamCancelOutcome = 'user-cancelled' | 'auto-cancelled' | 'no-cancel';

export interface ClassifyAbortInput {
  errorName?: string;
  errorMessage?: string;
  signalAborted: boolean;
  userInitiated: boolean;
}

export function classifyAbort(args: ClassifyAbortInput): StreamCancelOutcome {
  const isAbort =
    args.errorName === 'AbortError' ||
    !!args.errorMessage?.includes('aborted') ||
    args.signalAborted;

  if (!isAbort) return 'no-cancel';
  return args.userInitiated ? 'user-cancelled' : 'auto-cancelled';
}
