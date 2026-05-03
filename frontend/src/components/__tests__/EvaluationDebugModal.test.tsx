import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import EvaluationDebugModal from '../EvaluationDebugModal';

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

jest.mock('react-syntax-highlighter', () => ({
  Prism: ({ children }: { children: React.ReactNode }) => <pre>{children}</pre>,
}));

jest.mock('react-syntax-highlighter/dist/esm/styles/prism', () => ({
  vscDarkPlus: {},
}));

jest.mock('../../services/api', () => ({
  API_BASE_URL: 'http://localhost:3001/api',
  evaluationStandardApi: {
    getAllStandards: jest.fn(),
  },
  evaluationApi: {
    getEvaluationPrompts: jest.fn(),
    debugThreeWay: jest.fn(),
    debugOverallSummary: jest.fn(),
  },
}));

import { evaluationStandardApi } from '../../services/api';

const mockEvaluationStandardApi = evaluationStandardApi as jest.Mocked<typeof evaluationStandardApi>;

describe('EvaluationDebugModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEvaluationStandardApi.getAllStandards.mockResolvedValue({
      data: {
        data: [],
      },
    } as any);
  });

  it('打开调试弹窗时应显示信息传递语义点得分选项', async () => {
    render(
      <EvaluationDebugModal
        visible={true}
        conversationId="conversation-1"
        onClose={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('信息传递语义点得分')).toBeInTheDocument();
    });
  });

});
