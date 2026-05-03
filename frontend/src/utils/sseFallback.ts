/**
 * SSE 流结束时的兜底决策（Bug #3 / #16 修复）
 *
 * 问题：SSE 流被正常关闭但服务端没有发出最后的完结事件（如 'complete' / 'done'），
 *      前端如果只在收到完结事件时才更新状态，就会永远卡在 loading 气泡或 spinner。
 *
 * 解决：所有消费 SSE 的组件在 `for await` 循环结束后调用本函数，
 *      根据中间是否收到内容决定 UI 终态：
 *        - 收到完结事件 → null（无需 fallback）
 *        - 没有完结事件，但中间有 chunk → 'partial-success'（已显示的内容保留 + 警告）
 *        - 完全没收到任何内容 → 'error'（明确失败提示）
 */

export interface SseFallbackInput {
  /** 是否收到了表示「正常完结」的事件（如 complete / done） */
  receivedTerminator: boolean;
  /** 是否收到过任何内容性事件（如 chunk / customer_chunk） */
  receivedAnyContent: boolean;
}

export type SseFallbackOutcome = 'partial-success' | 'error';

export interface SseFallbackResult {
  outcome: SseFallbackOutcome;
  message: string;
}

export function decideSseFallback(input: SseFallbackInput): SseFallbackResult | null {
  if (input.receivedTerminator) {
    return null;
  }
  if (input.receivedAnyContent) {
    return {
      outcome: 'partial-success',
      message: '连接中断，已显示部分内容',
    };
  }
  return {
    outcome: 'error',
    message: '服务器未返回结果，请重试',
  };
}
