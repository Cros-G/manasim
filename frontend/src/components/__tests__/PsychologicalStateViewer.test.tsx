/**
 * PsychologicalStateViewer 测试
 *
 * Bug #13 回归：信任度必须显示为 x/5（与 Summary 和后端 prompt 标尺一致），
 * 而不是 x/10。
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import PsychologicalStateViewer from '../PsychologicalStateViewer';
import type { PsychologicalState } from '../../types/psychological';

const mkClassicState = (trustScore: number): PsychologicalState => ({
  stage: { currentStage: 'probing', why_current_stage: '', principles: '' },
  customerState: {
    trust: { score: trustScore, progressSummary: '示例摘要' },
    concernPoints: [],
    keyObjections: [],
    commitment: { willingnessStatus: '', briefing: '' }
  }
});

describe('PsychologicalStateViewer 信任度标尺（Bug #13 回归）', () => {
  it('Classic 版：信任度必须以 /5 显示，与后端 prompt（1-5 分）和 Summary 组件一致', () => {
    render(<PsychologicalStateViewer currentState={mkClassicState(3)} />);

    // 关键断言：必须出现 "3/5"
    expect(screen.getByText('3/5')).toBeInTheDocument();
    // 反向断言：不应再出现 "3/10"
    expect(screen.queryByText('3/10')).not.toBeInTheDocument();
  });

  it('Classic 版：高分（4/5）信任度的 Tag 应渲染为绿色（与 Summary 阈值一致）', () => {
    render(<PsychologicalStateViewer currentState={mkClassicState(4)} />);
    // 精确定位包含 "4/5" 文本的元素，再确认它带绿色 tag class
    const trustTag = screen.getByText('4/5');
    expect(trustTag.className).toContain('ant-tag-green');
  });

  it('Classic 版：低分（1/5）信任度的 Tag 应渲染为红色', () => {
    render(<PsychologicalStateViewer currentState={mkClassicState(1)} />);
    const trustTag = screen.getByText('1/5');
    expect(trustTag.className).toContain('ant-tag-red');
  });
});
