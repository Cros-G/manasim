/**
 * 行级 LCS-based 文本 diff
 *
 * 用于版本历史 diff 视图：对比两段长文本，按行输出 add/del/eq 序列。
 * 算法：经典最长公共子序列动态规划，O(n*m) 时间和空间。
 * 对于 prompt 场景（< 1000 行）完全够用；如需大文件改用 Myers 算法。
 */

export type DiffType = 'add' | 'del' | 'eq';

export interface DiffLine {
  type: DiffType;
  text: string;
}

function buildLcsTable(a: string[], b: string[]): number[][] {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i]![j] = dp[i - 1]![j - 1]! + 1;
      } else {
        dp[i]![j] = Math.max(dp[i - 1]![j]!, dp[i]![j - 1]!);
      }
    }
  }
  return dp;
}

export function diffLines(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split('\n');
  const b = newText.split('\n');
  const dp = buildLcsTable(a, b);

  const result: DiffLine[] = [];
  let i = a.length;
  let j = b.length;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      result.unshift({ type: 'eq', text: a[i - 1]! });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i]![j - 1]! >= dp[i - 1]![j]!)) {
      result.unshift({ type: 'add', text: b[j - 1]! });
      j--;
    } else {
      result.unshift({ type: 'del', text: a[i - 1]! });
      i--;
    }
  }

  return result;
}
