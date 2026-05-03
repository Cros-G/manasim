/**
 * diffLines 测试（版本历史 diff 视图回归）
 */

import { diffLines } from '../textDiff';

describe('diffLines', () => {
  it('两段完全相同的文本应全部为 eq', () => {
    const result = diffLines('a\nb\nc', 'a\nb\nc');
    expect(result).toEqual([
      { type: 'eq', text: 'a' },
      { type: 'eq', text: 'b' },
      { type: 'eq', text: 'c' },
    ]);
  });

  it('在末尾追加一行应识别为 add', () => {
    const result = diffLines('a\nb', 'a\nb\nc');
    expect(result).toEqual([
      { type: 'eq', text: 'a' },
      { type: 'eq', text: 'b' },
      { type: 'add', text: 'c' },
    ]);
  });

  it('在末尾删除一行应识别为 del', () => {
    const result = diffLines('a\nb\nc', 'a\nb');
    expect(result).toEqual([
      { type: 'eq', text: 'a' },
      { type: 'eq', text: 'b' },
      { type: 'del', text: 'c' },
    ]);
  });

  it('中间插入一行应保留前后 eq + 中间 add', () => {
    const result = diffLines('a\nc', 'a\nb\nc');
    expect(result).toEqual([
      { type: 'eq', text: 'a' },
      { type: 'add', text: 'b' },
      { type: 'eq', text: 'c' },
    ]);
  });

  it('中间删除一行应保留前后 eq + 中间 del', () => {
    const result = diffLines('a\nb\nc', 'a\nc');
    expect(result).toEqual([
      { type: 'eq', text: 'a' },
      { type: 'del', text: 'b' },
      { type: 'eq', text: 'c' },
    ]);
  });

  it('修改一行应识别为 del + add（不是 eq）', () => {
    const result = diffLines('a\nb\nc', 'a\nB\nc');
    // LCS 会把改动行表达为「删除旧 + 添加新」
    expect(result).toContainEqual({ type: 'del', text: 'b' });
    expect(result).toContainEqual({ type: 'add', text: 'B' });
    expect(result).toContainEqual({ type: 'eq', text: 'a' });
    expect(result).toContainEqual({ type: 'eq', text: 'c' });
  });

  it('空字符串与空字符串应返回单行 eq（split("") 行为）', () => {
    const result = diffLines('', '');
    expect(result).toEqual([{ type: 'eq', text: '' }]);
  });

  it('从空到非空应全部为 add', () => {
    const result = diffLines('', 'a\nb');
    // 空 split('\n') 给 ['']，所以前一行 '' 算 eq
    expect(result.filter(d => d.type === 'add').map(d => d.text)).toEqual(['a', 'b']);
  });

  it('从非空到空应全部为 del', () => {
    const result = diffLines('a\nb', '');
    expect(result.filter(d => d.type === 'del').map(d => d.text)).toEqual(['a', 'b']);
  });
});
