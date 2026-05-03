/**
 * mergeNodeGraderConfigs 测试（Bug #15 回归）
 *
 * 节点级 Grader 配置的本质是 (grader_id, node_type) 的多选矩阵。
 * 这个 helper 处理「勾选/取消勾选」的纯函数变换。
 */

import { mergeNodeGraderConfigs, setGraderNodeTypes, NodeGraderConfig } from '../nodeGraderConfig';

describe('mergeNodeGraderConfigs（Bug #15 回归：节点级 Grader 配置变换）', () => {
  it('勾选一个新的 (grader_id, node_type) 应追加到列表', () => {
    const current: NodeGraderConfig[] = [];
    const next = mergeNodeGraderConfigs(current, 'grader-1', 'ma_facilitator_trust', true);
    expect(next).toEqual([{ grader_id: 'grader-1', node_type: 'ma_facilitator_trust' }]);
  });

  it('取消勾选已存在的 (grader_id, node_type) 应从列表移除', () => {
    const current: NodeGraderConfig[] = [
      { grader_id: 'grader-1', node_type: 'ma_facilitator_trust' },
      { grader_id: 'grader-1', node_type: 'ma_customer' },
    ];
    const next = mergeNodeGraderConfigs(current, 'grader-1', 'ma_facilitator_trust', false);
    expect(next).toEqual([
      { grader_id: 'grader-1', node_type: 'ma_customer' },
    ]);
  });

  it('勾选已存在的 (grader_id, node_type) 应保持不变（去重）', () => {
    const current: NodeGraderConfig[] = [
      { grader_id: 'grader-1', node_type: 'ma_facilitator_trust' },
    ];
    const next = mergeNodeGraderConfigs(current, 'grader-1', 'ma_facilitator_trust', true);
    expect(next).toEqual(current);
  });

  it('取消勾选不存在的 (grader_id, node_type) 应保持不变', () => {
    const current: NodeGraderConfig[] = [
      { grader_id: 'grader-1', node_type: 'ma_customer' },
    ];
    const next = mergeNodeGraderConfigs(current, 'grader-1', 'ma_facilitator_trust', false);
    expect(next).toEqual(current);
  });

  it('不同 grader 的相同 node_type 应独立处理', () => {
    const current: NodeGraderConfig[] = [
      { grader_id: 'grader-1', node_type: 'ma_customer' },
    ];
    const next = mergeNodeGraderConfigs(current, 'grader-2', 'ma_customer', true);
    expect(next).toEqual([
      { grader_id: 'grader-1', node_type: 'ma_customer' },
      { grader_id: 'grader-2', node_type: 'ma_customer' },
    ]);
  });

  it('返回新数组而非原地修改（不可变性）', () => {
    const current: NodeGraderConfig[] = [
      { grader_id: 'grader-1', node_type: 'ma_customer' },
    ];
    const next = mergeNodeGraderConfigs(current, 'grader-1', 'ma_facilitator_trust', true);
    expect(next).not.toBe(current);
    expect(current).toHaveLength(1);  // 原数组未被改
  });
});

describe('setGraderNodeTypes（批量操作回归）', () => {
  it('设置某 grader 的节点类型列表，应替换该 grader 的所有现有配置', () => {
    const current: NodeGraderConfig[] = [
      { grader_id: 'grader-1', node_type: 'ma_facilitator_trust' },
      { grader_id: 'grader-1', node_type: 'ma_customer' },
      { grader_id: 'grader-2', node_type: 'ma_simulator' },
    ];
    const next = setGraderNodeTypes(current, 'grader-1', ['ma_facilitator_stage']);
    expect(next).toEqual([
      { grader_id: 'grader-2', node_type: 'ma_simulator' },
      { grader_id: 'grader-1', node_type: 'ma_facilitator_stage' },
    ]);
  });

  it('清空某 grader 的所有节点类型应保留其他 grader 的配置', () => {
    const current: NodeGraderConfig[] = [
      { grader_id: 'grader-1', node_type: 'ma_customer' },
      { grader_id: 'grader-2', node_type: 'ma_simulator' },
    ];
    const next = setGraderNodeTypes(current, 'grader-1', []);
    expect(next).toEqual([
      { grader_id: 'grader-2', node_type: 'ma_simulator' },
    ]);
  });

  it('为不存在的 grader 设置节点类型列表应直接追加', () => {
    const current: NodeGraderConfig[] = [
      { grader_id: 'grader-1', node_type: 'ma_customer' },
    ];
    const next = setGraderNodeTypes(current, 'grader-2', ['ma_simulator', 'ma_facilitator_trust']);
    expect(next).toEqual([
      { grader_id: 'grader-1', node_type: 'ma_customer' },
      { grader_id: 'grader-2', node_type: 'ma_simulator' },
      { grader_id: 'grader-2', node_type: 'ma_facilitator_trust' },
    ]);
  });

  it('节点类型列表中的重复项应去重', () => {
    const current: NodeGraderConfig[] = [];
    const next = setGraderNodeTypes(current, 'grader-1', ['ma_customer', 'ma_customer', 'ma_simulator']);
    expect(next).toEqual([
      { grader_id: 'grader-1', node_type: 'ma_customer' },
      { grader_id: 'grader-1', node_type: 'ma_simulator' },
    ]);
  });

  it('返回新数组（不可变性）', () => {
    const current: NodeGraderConfig[] = [
      { grader_id: 'grader-1', node_type: 'ma_customer' },
    ];
    const next = setGraderNodeTypes(current, 'grader-1', ['ma_simulator']);
    expect(next).not.toBe(current);
    expect(current).toHaveLength(1);
  });
});
