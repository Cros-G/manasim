/**
 * Eval Run 列表的本地过滤工具
 *
 * 跑多了 run 后列表很长，按 eval 名 / 状态 找特定 run 全靠肉眼。
 * 用本地过滤而不是后端过滤，避免后端 API 改动。
 */

export interface RunFilterInput {
  /** 搜索关键字（在 eval_name_snapshot 中匹配，不区分大小写） */
  search?: string;
  /** 状态白名单（OR 关系）；空数组或不传时不过滤 */
  statuses?: string[];
}

export interface RunLike {
  id: string;
  eval_name_snapshot: string | null;
  status: string;
  [key: string]: any;
}

export function filterRuns<T extends RunLike>(
  runs: T[],
  input: RunFilterInput,
): T[] {
  const search = input.search?.trim().toLowerCase() ?? '';
  const statuses = input.statuses ?? [];

  if (!search && statuses.length === 0) return runs;

  return runs.filter((r) => {
    if (search) {
      const name = (r.eval_name_snapshot ?? '').toLowerCase();
      if (!name.includes(search)) return false;
    }
    if (statuses.length > 0) {
      if (!statuses.includes(r.status)) return false;
    }
    return true;
  });
}
