/**
 * getStageMeta 测试（Bug #20 回归）
 *
 * 目的：建立 stage 标签与样式的单一来源，让 Summary、Viewer、chat tag
 * 三处显示同一个 stage 时使用同一名字。
 */

import { getStageMeta } from '../stageMeta';

describe('getStageMeta（Bug #20 回归：stage 标签必须有单一来源）', () => {
  it('Classic 版：opening 应返回与 MA_STAGE_TYPE_LABELS 一致的中文名', () => {
    expect(getStageMeta('opening').name).toBe('开场');
  });

  it('Classic 版：probing 应统一为「探询诊断」（不是 "探寻" 或 "探寻顾虑"）', () => {
    expect(getStageMeta('probing').name).toBe('探询诊断');
  });

  it('Classic 版：value_demonstration 应统一为「信息传递」（不是 "呈现" 或 "呈现价值"）', () => {
    expect(getStageMeta('value_demonstration').name).toBe('信息传递');
  });

  it('Classic 版：objection_handling 应统一为「异议处理」', () => {
    expect(getStageMeta('objection_handling').name).toBe('异议处理');
  });

  it('应支持历史遗留的旧别名 "demonstrating"', () => {
    // 早期 schema 用 'demonstrating'，新 schema 是 'value_demonstration'，
    // 必须返回同样的标签
    expect(getStageMeta('demonstrating').name).toBe('信息传递');
  });

  it('应支持历史遗留的旧别名 "objection handling"（带空格）', () => {
    expect(getStageMeta('objection handling').name).toBe('异议处理');
  });

  it('H 版：emotional_containment 应返回「情绪承接」', () => {
    expect(getStageMeta('emotional_containment').name).toBe('情绪承接');
  });

  it('H 版：closure_documentation 应返回「结束记录」', () => {
    expect(getStageMeta('closure_documentation').name).toBe('结束记录');
  });

  it('未知 stage 应返回默认值，不抛错', () => {
    const result = getStageMeta('unknown_stage_xyz');
    expect(result.name).toBe('未知');
    expect(typeof result.color).toBe('string');
    expect(typeof result.progress).toBe('number');
  });

  it('null/undefined/空字符串应返回默认值', () => {
    expect(getStageMeta('').name).toBe('未知');
    expect(getStageMeta(null as any).name).toBe('未知');
    expect(getStageMeta(undefined as any).name).toBe('未知');
  });

  it('每个 Classic stage 都应包含 color、progress、name、isH 四个字段', () => {
    const result = getStageMeta('opening');
    expect(result).toEqual(expect.objectContaining({
      name: expect.any(String),
      color: expect.any(String),
      progress: expect.any(Number),
      isH: false,
    }));
  });

  it('H 版 stage 的 isH 应为 true', () => {
    expect(getStageMeta('emotional_containment').isH).toBe(true);
  });
});
