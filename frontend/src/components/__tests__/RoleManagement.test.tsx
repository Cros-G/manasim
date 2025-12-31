import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import RoleManagement from '../RoleManagement';
import { message } from 'antd';

// Mock axios
jest.mock('axios');

// Mock the API
jest.mock('../../services/api', () => ({
  roleApi: {
    getAllRoles: jest.fn(),
    createRole: jest.fn(),
    updateRole: jest.fn(),
    deleteRole: jest.fn(),
  },
}));

import { roleApi } from '../../services/api';
const mockRoleApi = roleApi as jest.Mocked<typeof roleApi>;

// Mock antd message
jest.mock('antd', () => ({
  ...jest.requireActual('antd'),
  message: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

describe('RoleManagement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockRoles = [
    {
      id: '1',
      name: '销售专家',
      personality: '热情开朗',
      speaking_style: '亲切友好',
      background: '10年销售经验',
      created_at: '2024-01-01T00:00:00.000Z',
      updated_at: '2024-01-01T00:00:00.000Z'
    },
    {
      id: '2',
      name: '客服代表',
      personality: '耐心细致',
      speaking_style: '专业礼貌',
      background: '客服行业5年经验',
      created_at: '2024-01-02T00:00:00.000Z',
      updated_at: '2024-01-02T00:00:00.000Z'
    }
  ];

  it('should render role list correctly', async () => {
    mockRoleApi.getAllRoles.mockResolvedValue({
      data: { data: mockRoles }
    } as any);

    render(<RoleManagement />);

    expect(screen.getByText('创建角色')).toBeInTheDocument();
    
    await waitFor(() => {
      expect(screen.getByText('销售专家')).toBeInTheDocument();
      expect(screen.getByText('客服代表')).toBeInTheDocument();
    });

    expect(mockRoleApi.getAllRoles).toHaveBeenCalledTimes(1);
  });

  it('should open create modal when create button clicked', async () => {
    mockRoleApi.getAllRoles.mockResolvedValue({
      data: { data: [] }
    } as any);

    render(<RoleManagement />);

    fireEvent.click(screen.getByText('创建角色'));

    await waitFor(() => {
      expect(screen.getByText('创建角色')).toBeInTheDocument(); // Modal title
      expect(screen.getByPlaceholderText('请输入角色名称')).toBeInTheDocument();
    });
  });

  it('should create role successfully', async () => {
    mockRoleApi.getAllRoles
      .mockResolvedValueOnce({ data: { data: [] } } as any)
      .mockResolvedValueOnce({ data: { data: [mockRoles[0]] } } as any);
    
    mockRoleApi.createRole.mockResolvedValue({
      data: { data: mockRoles[0] }
    } as any);

    render(<RoleManagement />);

    // Open create modal
    fireEvent.click(screen.getByText('创建角色'));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('请输入角色名称')).toBeInTheDocument();
    });

    // Fill form
    fireEvent.change(screen.getByPlaceholderText('请输入角色名称'), {
      target: { value: '销售专家' }
    });
    fireEvent.change(screen.getByPlaceholderText('请描述角色的性格特点，如：热情开朗、专业严谨等'), {
      target: { value: '热情开朗' }
    });
    fireEvent.change(screen.getByPlaceholderText('请描述角色的说话风格，如：亲切友好、正式礼貌等'), {
      target: { value: '亲切友好' }
    });
    fireEvent.change(screen.getByPlaceholderText('请描述角色的背景信息，如：工作经验、专业领域等'), {
      target: { value: '10年销售经验' }
    });

    // Submit form
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(() => {
      expect(mockRoleApi.createRole).toHaveBeenCalledWith({
        name: '销售专家',
        personality: '热情开朗',
        speaking_style: '亲切友好',
        background: '10年销售经验'
      });
      expect(message.success).toHaveBeenCalledWith('角色创建成功');
    });
  });

  it('should edit role successfully', async () => {
    mockRoleApi.getAllRoles.mockResolvedValue({
      data: { data: mockRoles }
    } as any);
    
    mockRoleApi.updateRole.mockResolvedValue({
      data: { data: { ...mockRoles[0], name: '更新的销售专家' } }
    } as any);

    render(<RoleManagement />);

    await waitFor(() => {
      expect(screen.getByText('销售专家')).toBeInTheDocument();
    });

    // Click edit button
    const editButtons = screen.getAllByText('编辑');
    fireEvent.click(editButtons[0]);

    await waitFor(() => {
      expect(screen.getByDisplayValue('销售专家')).toBeInTheDocument();
    });

    // Update name
    const nameInput = screen.getByDisplayValue('销售专家');
    fireEvent.change(nameInput, { target: { value: '更新的销售专家' } });

    // Submit form
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(() => {
      expect(mockRoleApi.updateRole).toHaveBeenCalledWith('1', expect.objectContaining({
        name: '更新的销售专家'
      }));
      expect(message.success).toHaveBeenCalledWith('角色更新成功');
    });
  });

  it('should delete role successfully', async () => {
    mockRoleApi.getAllRoles
      .mockResolvedValueOnce({ data: { data: mockRoles } } as any)
      .mockResolvedValueOnce({ data: { data: [mockRoles[1]] } } as any);
    
    mockRoleApi.deleteRole.mockResolvedValue({} as any);

    render(<RoleManagement />);

    await waitFor(() => {
      expect(screen.getByText('销售专家')).toBeInTheDocument();
    });

    // Click delete button
    const deleteButtons = screen.getAllByText('删除');
    fireEvent.click(deleteButtons[0]);

    // Confirm deletion
    await waitFor(() => {
      expect(screen.getByText('确定要删除这个角色吗？')).toBeInTheDocument();
    });
    
    fireEvent.click(screen.getByText('确定'));

    await waitFor(() => {
      expect(mockRoleApi.deleteRole).toHaveBeenCalledWith('1');
      expect(message.success).toHaveBeenCalledWith('角色删除成功');
    });
  });

  it('should handle API errors gracefully', async () => {
    mockRoleApi.getAllRoles.mockRejectedValue(new Error('Network error'));

    render(<RoleManagement />);

    await waitFor(() => {
      expect(message.error).toHaveBeenCalledWith('加载角色列表失败');
    });
  });
});
