/**
 * 评分档位工具函数
 * 
 * 档位定义：
 * - 极差：0-20分
 * - 较差：20-40分
 * - 一般：40-60分
 * - 较好：60-80分
 * - 极好：80-100分
 */

export type Grade = '极差' | '较差' | '一般' | '较好' | '极好';

/**
 * 根据分数获取档位
 * @param score 分数（0-100）
 * @returns 档位
 */
export function getGrade(score: number): Grade {
  // 边界处理：确保分数在0-100之间
  const normalizedScore = Math.max(0, Math.min(100, score));
  
  if (normalizedScore < 20) return '极差';
  if (normalizedScore < 40) return '较差';
  if (normalizedScore < 60) return '一般';
  if (normalizedScore < 80) return '较好';
  return '极好';
}

/**
 * 获取档位对应的分数范围
 * @param grade 档位
 * @returns [最小分, 最大分]
 */
export function getGradeRange(grade: Grade): [number, number] {
  switch (grade) {
    case '极差': return [0, 20];
    case '较差': return [20, 40];
    case '一般': return [40, 60];
    case '较好': return [60, 80];
    case '极好': return [80, 100];
    default: return [0, 0];
  }
}

/**
 * 验证分数和档位是否匹配
 * @param score 分数
 * @param grade 档位
 * @returns 是否匹配
 */
export function validateGradeMatch(score: number, grade: Grade): boolean {
  const expectedGrade = getGrade(score);
  return expectedGrade === grade;
}

/**
 * 获取档位的颜色（用于前端展示）
 * @param grade 档位
 * @returns Ant Design 颜色名称
 */
export function getGradeColor(grade: Grade): string {
  switch (grade) {
    case '极好': return 'green';
    case '较好': return 'blue';
    case '一般': return 'orange';
    case '较差': return 'red';
    case '极差': return 'volcano';
    default: return 'default';
  }
}

/**
 * 获取档位说明文本
 * @param grade 档位
 * @returns 说明文本
 */
export function getGradeDescription(grade: Grade): string {
  switch (grade) {
    case '极好': return '表现优秀，完全符合标准';
    case '较好': return '表现良好，基本符合标准';
    case '一般': return '表现一般，部分符合标准';
    case '较差': return '表现较差，少量符合标准';
    case '极差': return '表现极差，不符合标准';
    default: return '';
  }
}

