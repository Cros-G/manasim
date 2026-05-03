/**
 * decideSseFallback 测试
 *
 * 这是 Bug #3 / #16 修复的核心：当 SSE 流结束但没收到完结事件（如 'complete' / 'done'）时，
 * 决定 UI 应该如何收尾——而不是永远卡在 loading。
 */

import { decideSseFallback, SseFallbackInput } from '../sseFallback';

describe('decideSseFallback（Bug #3 / #16 回归）', () => {
  it('收到了完结事件时，不需要 fallback（返回 null）', () => {
    const result = decideSseFallback({
      receivedTerminator: true,
      receivedAnyContent: true,
    });
    expect(result).toBeNull();
  });

  it('未收到完结事件，但收到过任何 chunk → 视为部分成功', () => {
    const result = decideSseFallback({
      receivedTerminator: false,
      receivedAnyContent: true,
    });
    expect(result).toEqual({
      outcome: 'partial-success',
      message: expect.stringMatching(/中断|部分|连接/),
    });
  });

  it('未收到完结事件，且完全没有 chunk → 视为失败', () => {
    const result = decideSseFallback({
      receivedTerminator: false,
      receivedAnyContent: false,
    });
    expect(result).toEqual({
      outcome: 'error',
      message: expect.stringMatching(/未返回|失败|无响应/),
    });
  });

  it('完结事件优先级最高：即使内容也存在，也不视为 fallback', () => {
    const cases: SseFallbackInput[] = [
      { receivedTerminator: true, receivedAnyContent: true },
      { receivedTerminator: true, receivedAnyContent: false },
    ];
    cases.forEach((c) => {
      expect(decideSseFallback(c)).toBeNull();
    });
  });
});
