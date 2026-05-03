/**
 * MAEvalPage 测试
 *
 * 主要验证 Simulator 管理 tab 已挂载到 MA Eval 页面（Bug #14 回归）。
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

// 各子组件 mock 成最简渲染，避免触发 API 调用
jest.mock('../../components/ma-eval/MAEvalGraderManagement', () => ({
  __esModule: true,
  default: () => <div>GraderManagement-mock</div>,
}));
jest.mock('../../components/ma-eval/MAEvalManagement', () => ({
  __esModule: true,
  default: () => <div>EvalManagement-mock</div>,
}));
jest.mock('../../components/ma-eval/MAEvalRunHistory', () => ({
  __esModule: true,
  default: () => <div>RunHistory-mock</div>,
}));
jest.mock('../../components/MASimulatorManagement', () => ({
  __esModule: true,
  default: () => <div>SimulatorManagement-mock</div>,
}));

import MAEvalPage from '../MAEvalPage';

describe('MAEvalPage（Bug #14 回归：Simulator 管理必须可访问）', () => {
  it('页面应包含「Simulator 管理」tab', () => {
    render(<MAEvalPage />);

    // Ant Design Tabs 把所有 tab label 渲染到 DOM 中（即使非激活也渲染按钮）
    expect(screen.getByText('Simulator 管理')).toBeInTheDocument();
  });
});
