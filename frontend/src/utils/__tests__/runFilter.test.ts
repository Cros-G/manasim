/**
 * filterRuns 测试（Eval Run 列表搜索/过滤）
 */

import { filterRuns, RunFilterInput } from '../runFilter';

const sampleRuns = [
  { id: 'r-1', eval_name_snapshot: '医药销售开场白评估', status: 'completed', created_at: '2025-01-01T00:00:00Z' },
  { id: 'r-2', eval_name_snapshot: '异议处理 v3', status: 'running', created_at: '2025-01-02T00:00:00Z' },
  { id: 'r-3', eval_name_snapshot: '医药销售收尾评估', status: 'failed', created_at: '2025-01-03T00:00:00Z' },
  { id: 'r-4', eval_name_snapshot: '异议处理 v2', status: 'completed', created_at: '2025-01-04T00:00:00Z' },
  { id: 'r-5', eval_name_snapshot: 'H 版投诉应对', status: 'stopped', created_at: '2025-01-05T00:00:00Z' },
];

describe('filterRuns', () => {
  it('搜索关键字应在 eval_name_snapshot 中匹配（不区分大小写）', () => {
    const result = filterRuns(sampleRuns, { search: '医药' });
    expect(result.map(r => r.id)).toEqual(['r-1', 'r-3']);
  });

  it('搜索空字符串/未传时返回全部', () => {
    expect(filterRuns(sampleRuns, { search: '' })).toEqual(sampleRuns);
    expect(filterRuns(sampleRuns, {})).toEqual(sampleRuns);
  });

  it('搜索关键字 trim 后为空也视为不过滤', () => {
    expect(filterRuns(sampleRuns, { search: '   ' })).toEqual(sampleRuns);
  });

  it('状态过滤：单个 status 应只返回该状态的 run', () => {
    const result = filterRuns(sampleRuns, { statuses: ['completed'] });
    expect(result.map(r => r.id)).toEqual(['r-1', 'r-4']);
  });

  it('状态过滤：多个 status 应返回 OR 关系', () => {
    const result = filterRuns(sampleRuns, { statuses: ['running', 'failed'] });
    expect(result.map(r => r.id)).toEqual(['r-2', 'r-3']);
  });

  it('状态过滤：空数组应视为不过滤', () => {
    expect(filterRuns(sampleRuns, { statuses: [] })).toEqual(sampleRuns);
  });

  it('搜索 + 状态联合过滤应取 AND', () => {
    const result = filterRuns(sampleRuns, { search: '异议', statuses: ['completed'] });
    expect(result.map(r => r.id)).toEqual(['r-4']);
  });

  it('eval_name_snapshot 缺失或为 null 不应崩溃', () => {
    const result = filterRuns(
      [
        { id: 'r-x', eval_name_snapshot: null as any, status: 'completed' },
        { id: 'r-y', eval_name_snapshot: '测试', status: 'completed' },
      ],
      { search: '测试' },
    );
    expect(result.map(r => r.id)).toEqual(['r-y']);
  });

  it('应按 created_at 倒序保持原顺序（不改变排序）', () => {
    const input: any[] = [
      { id: 'a', eval_name_snapshot: 'X', status: 'completed' },
      { id: 'b', eval_name_snapshot: 'X', status: 'completed' },
    ];
    const result = filterRuns(input, { search: 'X' });
    expect(result.map(r => r.id)).toEqual(['a', 'b']);
  });
});
