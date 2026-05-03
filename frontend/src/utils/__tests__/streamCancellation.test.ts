/**
 * classifyAbort 测试（取消生成按钮回归）
 *
 * 区分 SSE 流被 abort 时的来源：
 *   - user-cancelled: 用户点了「取消生成」按钮 → UI 应清理 streaming 占位 + 显示 toast
 *   - auto-cancelled: useEffect cleanup（切对话/卸载组件）触发 → UI 静默
 *   - no-cancel:      不是 abort，是真错误 → 走错误处理路径
 */

import { classifyAbort } from '../streamCancellation';

describe('classifyAbort', () => {
  it('error.name === "AbortError" + 用户主动取消 → user-cancelled', () => {
    expect(classifyAbort({
      errorName: 'AbortError',
      signalAborted: true,
      userInitiated: true,
    })).toBe('user-cancelled');
  });

  it('AbortError + 非用户触发 → auto-cancelled', () => {
    expect(classifyAbort({
      errorName: 'AbortError',
      signalAborted: true,
      userInitiated: false,
    })).toBe('auto-cancelled');
  });

  it('signalAborted 为 true（即使 errorName 缺失）也算 abort', () => {
    expect(classifyAbort({
      signalAborted: true,
      userInitiated: false,
    })).toBe('auto-cancelled');
  });

  it('错误信息包含 "aborted" 也算 abort', () => {
    expect(classifyAbort({
      errorMessage: 'The operation was aborted',
      signalAborted: false,
      userInitiated: true,
    })).toBe('user-cancelled');
  });

  it('不是 abort 错误（如 TypeError、Network error）→ no-cancel', () => {
    expect(classifyAbort({
      errorName: 'TypeError',
      errorMessage: 'fetch failed',
      signalAborted: false,
      userInitiated: false,
    })).toBe('no-cancel');
  });

  it('errorName 缺失 + signalAborted 为 false → no-cancel', () => {
    expect(classifyAbort({
      errorMessage: 'random error',
      signalAborted: false,
      userInitiated: false,
    })).toBe('no-cancel');
  });
});
