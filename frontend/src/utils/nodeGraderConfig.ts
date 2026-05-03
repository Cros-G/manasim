/**
 * 节点级 Grader 配置变换工具（Bug #15 修复）
 *
 * 节点级评分配置的本质是 (grader_id, node_type) 多选矩阵。
 * 这里提供「勾选/取消勾选某个 cell」的纯函数变换，
 * 让 UI 组件保持简单且可单元测试。
 */

export interface NodeGraderConfig {
  grader_id: string;
  node_type: string;
}

/**
 * 在已有配置上勾选/取消勾选某个 (grader_id, node_type) 对。
 * 返回一个新数组（不可变性）。
 */
export function mergeNodeGraderConfigs(
  current: NodeGraderConfig[],
  graderId: string,
  nodeType: string,
  checked: boolean,
): NodeGraderConfig[] {
  const exists = current.some(
    (c) => c.grader_id === graderId && c.node_type === nodeType,
  );

  if (checked) {
    if (exists) return current.slice(); // 去重 + 不可变
    return [...current, { grader_id: graderId, node_type: nodeType }];
  } else {
    if (!exists) return current.slice();
    return current.filter(
      (c) => !(c.grader_id === graderId && c.node_type === nodeType),
    );
  }
}

/**
 * 批量设置某 grader 的节点类型列表（替换式）。
 * 用于「全选」「清空」等批量操作。
 *
 * 行为：
 *   - 移除 current 中该 graderId 的所有现有 entry
 *   - 追加该 graderId × 每个 nodeType 的新 entry（去重）
 *   - 其他 grader 的 entry 保留
 */
export function setGraderNodeTypes(
  current: NodeGraderConfig[],
  graderId: string,
  nodeTypes: string[],
): NodeGraderConfig[] {
  const others = current.filter((c) => c.grader_id !== graderId);
  const uniqueTypes = Array.from(new Set(nodeTypes));
  const newEntries = uniqueTypes.map((nt) => ({ grader_id: graderId, node_type: nt }));
  return [...others, ...newEntries];
}
