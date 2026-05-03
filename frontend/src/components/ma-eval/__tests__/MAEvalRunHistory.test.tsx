/**
 * MAEvalRunHistory 测试
 *
 * Bug #10 回归：trial 详情面板的 commitment 字段名错（cs.commitmentState → cs.commitment.willingnessStatus）
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

// 避免引入 axios（CRA 5 的 jest 不直接处理 ESM axios）
jest.mock('../../../services/maEvalApi', () => ({
  __esModule: true,
  default: {
    runs: { getAll: jest.fn(), getById: jest.fn(), stop: jest.fn(), delete: jest.fn(), batchDelete: jest.fn() },
    trials: { getById: jest.fn() },
  },
  API_BASE_URL: 'http://localhost:3001/api',
}));
jest.mock('../../../services/api', () => ({
  API_BASE_URL: 'http://localhost:3001/api',
}));

import { renderPsychState } from '../MAEvalRunHistory';

describe('renderPsychState - commitment 字段（Bug #10 回归）', () => {
  it('应正确渲染 commitment.willingnessStatus 与 commitment.briefing', () => {
    const psych = {
      customerState: {
        trust: { score: 4, progressSummary: '信任提升' },
        concernPoints: [],
        keyObjections: [],
        commitment: {
          willingnessStatus: 'considering',
          briefing: '客户表示倾向考虑',
        },
      },
    };

    render(<>{renderPsychState(psych)}</>);

    // 关键断言：commitment 内容必须出现在 DOM 里
    expect(screen.getByText(/Commitment/)).toBeInTheDocument();
    expect(screen.getByText(/considering/)).toBeInTheDocument();
    expect(screen.getByText(/客户表示倾向考虑/)).toBeInTheDocument();
  });

  it('commitment 不存在时不应渲染 Commitment 段', () => {
    const psych = {
      customerState: {
        trust: { score: 3, progressSummary: '' },
        concernPoints: [],
        keyObjections: [],
        // commitment 完全缺失
      },
    };

    render(<>{renderPsychState(psych)}</>);

    expect(screen.queryByText(/Commitment/)).not.toBeInTheDocument();
  });

  it('commitment 是空对象（无 willingnessStatus 也无 briefing）时不应渲染', () => {
    const psych = {
      customerState: {
        trust: { score: 3, progressSummary: '' },
        concernPoints: [],
        keyObjections: [],
        commitment: { willingnessStatus: '', briefing: '' },
      },
    };

    render(<>{renderPsychState(psych)}</>);

    // commitment 全部为空字符串时，不应渲染 Commitment 段
    expect(screen.queryByText(/Commitment/)).not.toBeInTheDocument();
  });
});
