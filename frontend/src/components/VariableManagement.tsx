import React, { useState, useEffect } from 'react';
import { 
  Card, 
  Table, 
  Button, 
  Space, 
  Modal, 
  Form, 
  Input, 
  message,
  Tag,
  Typography,
  Tabs
} from 'antd';
import { 
  EditOutlined, 
  EyeOutlined,
  SettingOutlined,
  InfoCircleOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { variableApi } from '../services/api';

const { TextArea } = Input;
const { Title, Text } = Typography;

interface Variable {
  id: string;
  name: string;
  default_value: string;
  description: string;
  category: 'role' | 'scene' | 'system' | 'evaluation';
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

const VARIABLE_CATEGORIES = [
  { value: 'role', label: '角色变量', color: 'blue', description: '定义AI角色的基本属性' },
  { value: 'scene', label: '场景变量', color: 'green', description: '定义场景相关的信息' },
  { value: 'system', label: '系统变量', color: 'orange', description: '系统级配置变量' },
  { value: 'evaluation', label: '评估变量', color: 'purple', description: '定义评估相关的变量' }
];

const VariableManagement: React.FC = () => {
  const [variables, setVariables] = useState<Variable[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [editingVariable, setEditingVariable] = useState<Variable | null>(null);
  const [sampleVariables, setSampleVariables] = useState<Record<string, string>>({});
  const [form] = Form.useForm();

  // 加载变量列表
  const loadVariables = async () => {
    try {
      setLoading(true);
      const response = await variableApi.getAllVariables();
      setVariables(response.data.data);
    } catch (error) {
      console.error('加载变量失败:', error);
      message.error('加载变量失败');
    } finally {
      setLoading(false);
    }
  };

  // 加载示例变量值
  const loadSampleVariables = async () => {
    try {
      const response = await variableApi.getSampleVariables();
      setSampleVariables(response.data.data);
    } catch (error) {
      console.error('加载示例变量失败:', error);
    }
  };

  useEffect(() => {
    loadVariables();
    loadSampleVariables();
  }, []);

  const columns: ColumnsType<Variable> = [
    {
      title: '变量名',
      dataIndex: 'name',
      key: 'name',
      render: (name: string) => (
        <code style={{ 
          backgroundColor: '#f5f5f5', 
          padding: '2px 6px', 
          borderRadius: '3px',
          fontSize: '13px'
        }}>
          ${'{' + name + '}'}
        </code>
      )
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      render: (category: string) => {
        const categoryInfo = VARIABLE_CATEGORIES.find(c => c.value === category);
        return <Tag color={categoryInfo?.color}>{categoryInfo?.label}</Tag>;
      }
    },
    {
      title: '示例值',
      dataIndex: 'default_value',
      key: 'default_value',
      render: (value: string) => (
        <div style={{ maxWidth: '200px' }}>
          <Text ellipsis={{ tooltip: value }}>{value}</Text>
        </div>
      )
    },
    {
      title: '说明',
      dataIndex: 'description',
      key: 'description',
      render: (desc: string) => (
        <Text type="secondary" style={{ fontSize: '12px' }}>{desc}</Text>
      )
    },
    {
      title: '更新时间',
      dataIndex: 'updated_at',
      key: 'updated_at',
      render: (date: string) => new Date(date).toLocaleString()
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, record) => (
        <Space size="small">
          <Button 
            type="text" 
            icon={<EditOutlined />} 
            size="small"
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
        </Space>
      )
    }
  ];

  const handleEdit = (variable: Variable) => {
    setEditingVariable(variable);
    form.setFieldsValue({
      default_value: variable.default_value,
      description: variable.description
    });
    setModalVisible(true);
  };

  const handleSave = async (values: any) => {
    if (!editingVariable) return;

    try {
      setLoading(true);
      await variableApi.updateVariable(editingVariable.id, values);
      message.success('变量更新成功');
      setModalVisible(false);
      loadVariables();
      loadSampleVariables();
    } catch (error) {
      console.error('更新变量失败:', error);
      message.error('更新失败');
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = () => {
    setPreviewVisible(true);
  };

  // 按分类分组显示
  const groupedVariables = VARIABLE_CATEGORIES.map(category => ({
    ...category,
    variables: variables.filter(v => v.category === category.value)
  }));

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={3}>变量配置管理</Title>
        <Button 
          type="primary" 
          icon={<EyeOutlined />} 
          onClick={handlePreview}
        >
          预览所有变量值
        </Button>
      </div>

      {/* 使用说明卡片 */}
      <Card 
        title="💡 变量配置说明" 
        size="small" 
        style={{ marginBottom: 24, backgroundColor: '#f0f9ff', borderColor: '#91d5ff' }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '12px' }}>
          {VARIABLE_CATEGORIES.map(category => (
            <div key={category.value} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Tag color={category.color}>{category.label}</Tag>
              <Text style={{ fontSize: '12px', color: '#666' }}>{category.description}</Text>
            </div>
          ))}
        </div>
        <div style={{ marginTop: '12px', padding: '8px', backgroundColor: '#fff', borderRadius: '4px', fontSize: '12px', color: '#666' }}>
          <InfoCircleOutlined style={{ marginRight: '4px', color: '#1890ff' }} />
          <strong>用途说明：</strong>这些变量值用于提示词预览和测试。实际AI对话时会使用真实的任务和角色数据。
        </div>
      </Card>

      <Tabs
        defaultActiveKey="all"
        items={[
          {
            key: 'all',
            label: '全部变量',
            children: (
              <Table
                columns={columns}
                dataSource={variables}
                rowKey="id"
                loading={loading}
                pagination={{ pageSize: 20 }}
              />
            )
          },
          ...groupedVariables.map(group => ({
            key: group.value,
            label: (
              <span>
                <Tag color={group.color}>{group.label}</Tag>
                ({group.variables.length})
              </span>
            ),
            children: (
              <div>
                <Card 
                  size="small" 
                  style={{ marginBottom: 16, backgroundColor: '#fafafa' }}
                >
                  <div style={{ fontSize: '13px', color: '#666' }}>
                    <SettingOutlined style={{ marginRight: '4px' }} />
                    {group.description}
                  </div>
                </Card>
                
                <Table
                  columns={columns}
                  dataSource={group.variables}
                  rowKey="id"
                  loading={loading}
                  pagination={{ pageSize: 20 }}
                />
              </div>
            )
          }))
        ]}
      />

      {/* 编辑模态框 */}
      <Modal
        title={`编辑变量: ${editingVariable?.name}`}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
        >
          <Form.Item
            name="default_value"
            label="示例值"
            rules={[{ required: true, message: '请输入示例值' }]}
          >
            <TextArea 
              rows={4} 
              placeholder="请输入变量的示例值"
            />
          </Form.Item>

          <Form.Item
            name="description"
            label="说明"
          >
            <Input placeholder="请输入变量说明" />
          </Form.Item>

          <div style={{ textAlign: 'right' }}>
            <Button onClick={() => setModalVisible(false)} style={{ marginRight: 8 }}>
              取消
            </Button>
            <Button type="primary" htmlType="submit" loading={loading}>
              保存
            </Button>
          </div>
        </Form>
      </Modal>

      {/* 预览模态框 */}
      <Modal
        title="当前变量值预览"
        open={previewVisible}
        onCancel={() => setPreviewVisible(false)}
        footer={[
          <Button key="close" onClick={() => setPreviewVisible(false)}>
            关闭
          </Button>
        ]}
        width={700}
      >
        <Card>
          <div style={{ fontSize: '13px', color: '#666', marginBottom: '12px' }}>
            这些是当前配置的变量值，在提示词预览时会使用这些值进行替换：
          </div>
          {Object.entries(sampleVariables).map(([key, value]) => (
            <div key={key} style={{ marginBottom: 12, padding: '8px', backgroundColor: '#f9f9f9', borderRadius: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <code style={{ 
                  backgroundColor: '#e6f7ff', 
                  padding: '2px 6px', 
                  borderRadius: '3px',
                  fontSize: '12px',
                  minWidth: '120px',
                  color: '#1890ff'
                }}>
                  ${'{' + key + '}'}
                </code>
                <div style={{ flex: 1, fontSize: '13px', lineHeight: '1.4' }}>
                  {value}
                </div>
              </div>
            </div>
          ))}
        </Card>
      </Modal>
    </div>
  );
};

export default VariableManagement;
