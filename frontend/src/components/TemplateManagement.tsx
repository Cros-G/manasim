import React, { useState, useEffect } from 'react';
import { 
  Table, 
  Button, 
  Space, 
  Modal, 
  Form, 
  Input, 
  Select, 
  message,
  Popconfirm,
  Tag,
  Collapse,
  Typography,
  Card,
  Descriptions
} from 'antd';
import { 
  PlusOutlined, 
  EditOutlined, 
  DeleteOutlined,
  EyeOutlined,
  DownOutlined,
  RightOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { templateApi, sceneApi, roleApi } from '../services/api';

interface Template {
  id: string;
  name: string;
  task_id: string;
  role_id: string;
  description?: string;
  psychological_state?: string;
  task?: {
    id: string;
    name: string;
  };
  scene?: {
    id: string;
    name: string;
  };
  role?: {
    id: string;
    name: string;
  };
  created_at: string;
  updated_at: string;
}

interface Task {
  id: string;
  name: string;
}

interface Role {
  id: string;
  name: string;
}

const { Panel } = Collapse;
const { Text, Paragraph } = Typography;

const TemplateManagement: React.FC = () => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [scenes, setScenes] = useState<Task[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [generatingPsychological, setGeneratingPsychological] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [form] = Form.useForm();

  // 加载模板列表
  const loadTemplates = async () => {
    try {
      setLoading(true);
      const response = await templateApi.getAllTemplates();
      console.log('模板API响应:', response);
      console.log('模板数据:', response.data.data);
      
      // 确保数据是数组
      const templatesData = response.data.data || [];
      if (!Array.isArray(templatesData)) {
        console.error('模板数据不是数组:', templatesData);
        setTemplates([]);
        return;
      }
      
      setTemplates(templatesData);
    } catch (error) {
      console.error('加载模板列表失败:', error);
      message.error('加载模板列表失败');
      setTemplates([]); // 确保在错误时设置为空数组
    } finally {
      setLoading(false);
    }
  };

  // 加载任务和角色选项
  const loadOptions = async () => {
    try {
      const [sceneResponse, roleResponse] = await Promise.all([
        sceneApi.getAllScenes(),
        roleApi.getAllRoles()
      ]);
      
      // 现在场景和角色API都返回包装格式 { data: [...] }
      console.log('场景响应:', sceneResponse);
      console.log('角色响应:', roleResponse);
      
      setScenes(sceneResponse.data.data || []); // 场景API现在也返回包装格式
      setRoles(roleResponse.data.data || []); // 角色API返回包装格式
    } catch (error) {
      console.error('加载选项失败:', error);
      message.error('加载任务和角色选项失败');
    }
  };

  useEffect(() => {
    loadTemplates();
    loadOptions();
  }, []);

  // 格式化心理状态显示
  const formatPsychologicalState = (psychologicalState: string) => {
    try {
      const parsed = JSON.parse(psychologicalState);
      if (Array.isArray(parsed)) {
        return parsed;
      } else {
        return [parsed];
      }
    } catch (error) {
      console.error('解析心理状态JSON失败:', error);
      return [];
    }
  };

  // 切换行展开状态
  const toggleRowExpansion = (templateId: string) => {
    const newExpandedRows = new Set(expandedRows);
    if (newExpandedRows.has(templateId)) {
      newExpandedRows.delete(templateId);
    } else {
      newExpandedRows.add(templateId);
    }
    setExpandedRows(newExpandedRows);
  };

  const columns: ColumnsType<Template> = [
    {
      title: '模板名称',
      dataIndex: 'name',
      key: 'name',
      width: 200
    },
    {
      title: '关联场景',
      key: 'scene',
      width: 150,
      render: (_, record) => (
        <Tag color="blue">
          {record.task?.name || record.scene?.name || '未知场景'}
        </Tag>
      )
    },
    {
      title: '关联角色',
      key: 'role',
      width: 150,
      render: (_, record) => (
        <Tag color="green">
          {record.role?.name || '未知角色'}
        </Tag>
      )
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
      render: (text) => text || '-'
    },
    {
      title: '心理状态',
      key: 'psychological_state',
      width: 150,
      render: (_, record) => {
        if (record.psychological_state) {
          return (
            <Space>
              <Tag color="purple">已生成</Tag>
              <Button
                type="link"
                size="small"
                icon={expandedRows.has(record.id) ? <DownOutlined /> : <RightOutlined />}
                onClick={() => toggleRowExpansion(record.id)}
              >
                {expandedRows.has(record.id) ? '收起' : '查看'}
              </Button>
            </Space>
          );
        } else {
          return <Tag color="orange">未生成</Tag>;
        }
      }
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
            title="确定要删除这个模板吗？"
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
    setEditingTemplate(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (template: Template) => {
    setEditingTemplate(template);
    form.setFieldsValue({
      name: template.name,
      task_id: template.task_id,
      role_id: template.role_id,
      description: template.description
    });
    setModalVisible(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await templateApi.deleteTemplate(id);
      message.success('模板删除成功');
      loadTemplates();
    } catch (error) {
      console.error('删除模板失败:', error);
      message.error('删除失败');
    }
  };

  const handleSave = async (values: any) => {
    try {
      setLoading(true);
      
      if (editingTemplate) {
        // 检查是否需要重新生成心理状态（场景或角色发生变化）
        const sceneChanged = editingTemplate.task_id !== values.task_id;
        const roleChanged = editingTemplate.role_id !== values.role_id;
        
        if (sceneChanged || roleChanged) {
          setGeneratingPsychological(true);
          message.loading('🤖 创建角色剧本中，请稍候...', 0); // 持续显示直到手动关闭
        }
        
        await templateApi.updateTemplate(editingTemplate.id, values);
        message.destroy(); // 清除loading消息
        message.success('模板更新成功');
      } else {
        setGeneratingPsychological(true);
        message.loading('🤖 创建角色剧本中，请稍候...', 0); // 持续显示直到手动关闭
        
        await templateApi.createTemplate(values);
        message.destroy(); // 清除loading消息
        message.success('✅ 模板创建成功，角色剧本已生成');
      }
      
      setModalVisible(false);
      form.resetFields();
      loadTemplates();
    } catch (error: any) {
      console.error('保存模板失败:', error);
      message.destroy(); // 清除loading消息
      
      if (error?.response?.data?.message?.includes('角色剧本生成失败')) {
        message.error('角色剧本生成失败，重试中...');
      } else {
        message.error('保存失败');
      }
    } finally {
      setLoading(false);
      setGeneratingPsychological(false);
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
          创建模板
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={Array.isArray(templates) ? templates : []}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 10 }}
        scroll={{ x: 800 }}
        expandable={{
          expandedRowKeys: Array.from(expandedRows),
          onExpand: (expanded, record) => {
            toggleRowExpansion(record.id);
          },
          expandedRowRender: (record) => {
            if (!record.psychological_state) {
              return <div style={{ padding: '16px', color: '#999' }}>暂无心理状态数据</div>;
            }

            try {
              const parsed = JSON.parse(record.psychological_state);
              
              // 判断是否为 H 版格式（包含 demands 或 escalations 或 initialAnger）
              const isHVariant = parsed.demands || parsed.escalations || parsed.initialAnger !== undefined;
              
              if (isHVariant) {
                // H版格式渲染
                return (
                  <Card 
                    title="🔥 H版心理状态" 
                    size="small" 
                    style={{ margin: '8px 0', backgroundColor: '#fff7e6' }}
                  >
                    {/* 愤怒程度 */}
                    {parsed.initialAnger !== undefined && (
                      <Descriptions column={1} size="small" style={{ marginBottom: 16 }}>
                        <Descriptions.Item label="初始愤怒程度">
                          <Tag color={parsed.initialAnger >= 4 ? 'red' : parsed.initialAnger >= 3 ? 'orange' : 'gold'}>
                            {parsed.initialAnger}/5
                          </Tag>
                        </Descriptions.Item>
                      </Descriptions>
                    )}
                    
                    {/* 核心诉求 */}
                    {parsed.demands && parsed.demands.length > 0 && (
                      <Card type="inner" title="📋 核心诉求" size="small" style={{ marginBottom: 12 }}>
                        {parsed.demands.map((d: any, idx: number) => (
                          <div key={d.id || idx} style={{ marginBottom: 8, padding: '8px', backgroundColor: '#f5f5f5', borderRadius: 4 }}>
                            <div><strong>{d.id || `D0${idx + 1}`}:</strong> {d.demand}</div>
                            {d.reason && <div style={{ color: '#666', fontSize: 12 }}>原因: {d.reason}</div>}
                          </div>
                        ))}
                      </Card>
                    )}
                    
                    {/* 升级话术 */}
                    {parsed.escalations && parsed.escalations.length > 0 && (
                      <Card type="inner" title="⚡ 升级话术" size="small">
                        {parsed.escalations.map((e: any, idx: number) => (
                          <div key={e.id || idx} style={{ marginBottom: 8, padding: '8px', backgroundColor: '#fff1f0', borderRadius: 4 }}>
                            <div><strong>{e.id || `E0${idx + 1}`}:</strong> {e.tactic}</div>
                            {e.counter && <div style={{ color: '#52c41a', fontSize: 12 }}>应对策略: {e.counter}</div>}
                          </div>
                        ))}
                      </Card>
                    )}
                  </Card>
                );
              }
              
              // 经典版格式渲染
              const psychologicalData = Array.isArray(parsed) ? parsed : [parsed];
              return (
                <Card 
                  title="🧠 心理状态详情" 
                  size="small" 
                  style={{ margin: '8px 0', backgroundColor: '#fafafa' }}
                >
                  {psychologicalData.map((item: any, index: number) => (
                    <Card
                      key={index}
                      type="inner"
                      title={`关注点 ${item.关注点编号 || index + 1}`}
                      size="small"
                      style={{ marginBottom: '12px' }}
                    >
                      <Descriptions column={1} size="small">
                        <Descriptions.Item label="关注原因">
                          <Paragraph style={{ margin: 0 }}>
                            {item.关注原因 || '-'}
                          </Paragraph>
                        </Descriptions.Item>
                        <Descriptions.Item label="关注点描述">
                          <Paragraph style={{ margin: 0 }}>
                            {item.关注点描述 || '-'}
                          </Paragraph>
                        </Descriptions.Item>
                        <Descriptions.Item label="回应程度">
                          <Tag color={item.回应程度 ? 'green' : 'default'}>
                            {item.回应程度 || '待回应'}
                          </Tag>
                        </Descriptions.Item>
                        <Descriptions.Item label="回应情况总结">
                          <Paragraph style={{ margin: 0 }}>
                            {item.回应情况总结 || '暂无总结'}
                          </Paragraph>
                        </Descriptions.Item>
                      </Descriptions>
                    </Card>
                  ))}
                </Card>
              );
            } catch (error) {
              console.error('解析心理状态失败:', error);
              return <div style={{ padding: '16px', color: '#ff4d4f' }}>心理状态数据格式错误</div>;
            }
          },
          rowExpandable: (record) => !!record.psychological_state,
        }}
      />

      <Modal
        title={editingTemplate ? '编辑模板' : '创建模板'}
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
            label="模板名称"
            rules={[{ required: true, message: '请输入模板名称' }]}
          >
            <Input placeholder="请输入模板名称" />
          </Form.Item>

          <Form.Item
            name="task_id"
            label="关联场景"
            rules={[{ required: true, message: '请选择关联场景' }]}
          >
            <Select
              placeholder="请选择场景"
              showSearch
              filterOption={(input, option) =>
                (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
              options={scenes.map(scene => ({
                value: scene.id,
                label: scene.name
              }))}
            />
          </Form.Item>

          <Form.Item
            name="role_id"
            label="关联角色"
            rules={[{ required: true, message: '请选择关联角色' }]}
          >
            <Select
              placeholder="请选择角色"
              showSearch
              filterOption={(input, option) =>
                (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
              options={roles.map(role => ({
                value: role.id,
                label: role.name
              }))}
            />
          </Form.Item>

          <Form.Item
            name="description"
            label="模板描述"
          >
            <Input.TextArea 
              rows={4} 
              placeholder="请输入模板描述（可选）" 
            />
          </Form.Item>

          <div style={{ marginTop: 24, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setModalVisible(false)}>
                取消
              </Button>
              <Button type="primary" htmlType="submit" loading={loading || generatingPsychological}>
                {generatingPsychological ? '🤖 创建角色剧本中...' : '保存'}
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default TemplateManagement;
