import React, { useState, useEffect } from 'react';
import { 
  Table, 
  Button, 
  Space, 
  Modal, 
  Form, 
  Input, 
  message,
  Popconfirm,
  Tag
} from 'antd';
import { 
  PlusOutlined, 
  EditOutlined, 
  DeleteOutlined 
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { roleApi } from '../services/api';

interface Role {
  id: string;
  name: string;
  personality: string;
  speaking_style: string;
  background: string;
  created_at: string;
  updated_at: string;
}

const RoleManagement: React.FC = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [form] = Form.useForm();

  // 加载角色列表
  const loadRoles = async () => {
    try {
      setLoading(true);
      const response = await roleApi.getAllRoles();
      const rolesData = response.data.data || [];
      if (!Array.isArray(rolesData)) {
        console.error('角色数据不是数组:', rolesData);
        setRoles([]);
        return;
      }
      setRoles(rolesData);
    } catch (error) {
      console.error('加载角色列表失败:', error);
      message.error('加载角色列表失败');
      setRoles([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoles();
  }, []);

  const columns: ColumnsType<Role> = [
    {
      title: '角色名称',
      dataIndex: 'name',
      key: 'name',
      width: 150
    },
    {
      title: '性格特点',
      dataIndex: 'personality',
      key: 'personality',
      ellipsis: true,
      width: 200
    },
    {
      title: '说话风格',
      dataIndex: 'speaking_style',
      key: 'speaking_style',
      ellipsis: true,
      width: 150
    },
    {
      title: '背景信息',
      dataIndex: 'background',
      key: 'background',
      ellipsis: true,
      render: (text) => (
        <span title={text}>
          {text.length > 50 ? `${text.substring(0, 50)}...` : text}
        </span>
      )
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 120,
      render: (date) => new Date(date).toLocaleDateString()
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      render: (_, record) => (
        <Space>
          <Button 
            type="link" 
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这个角色吗？"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button 
              type="link" 
              danger 
              icon={<DeleteOutlined />}
            >
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  const handleCreate = () => {
    setEditingRole(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (role: Role) => {
    setEditingRole(role);
    form.setFieldsValue({
      name: role.name,
      personality: role.personality,
      speaking_style: role.speaking_style,
      background: role.background
    });
    setModalVisible(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await roleApi.deleteRole(id);
      message.success('角色删除成功');
      loadRoles();
    } catch (error) {
      console.error('删除角色失败:', error);
      message.error('删除失败');
    }
  };

  const handleSave = async (values: any) => {
    try {
      setLoading(true);
      
      if (editingRole) {
        await roleApi.updateRole(editingRole.id, values);
        message.success('角色更新成功');
      } else {
        await roleApi.createRole(values);
        message.success('角色创建成功');
      }
      
      setModalVisible(false);
      form.resetFields();
      loadRoles();
    } catch (error) {
      console.error('保存角色失败:', error);
      message.error('保存失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button 
          type="primary" 
          icon={<PlusOutlined />}
          onClick={handleCreate}
        >
          创建角色
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={roles}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 10 }}
        scroll={{ x: 800 }}
      />

      <Modal
        title={editingRole ? '编辑角色' : '创建角色'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        width={600}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
        >
          <Form.Item
            name="name"
            label="角色名称"
            rules={[{ required: true, message: '请输入角色名称' }]}
          >
            <Input placeholder="请输入角色名称" />
          </Form.Item>

          <Form.Item
            name="personality"
            label="性格特点"
            rules={[{ required: true, message: '请输入性格特点' }]}
          >
            <Input.TextArea 
              rows={3} 
              placeholder="请描述角色的性格特点，如：热情开朗、专业严谨等" 
            />
          </Form.Item>

          <Form.Item
            name="speaking_style"
            label="说话风格"
            rules={[{ required: true, message: '请输入说话风格' }]}
          >
            <Input.TextArea 
              rows={3} 
              placeholder="请描述角色的说话风格，如：亲切友好、正式礼貌等" 
            />
          </Form.Item>

          <Form.Item
            name="background"
            label="背景信息"
            rules={[{ required: true, message: '请输入背景信息' }]}
          >
            <Input.TextArea 
              rows={4} 
              placeholder="请描述角色的背景信息，如：工作经验、专业领域等" 
            />
          </Form.Item>

          <div style={{ marginTop: 24, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setModalVisible(false)}>
                取消
              </Button>
              <Button type="primary" htmlType="submit" loading={loading}>
                保存
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default RoleManagement;
