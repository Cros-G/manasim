/**
 * 诊断器管理组件
 * 
 * 功能：
 * - 展示所有诊断器（按类型分组）
 * - 编辑诊断器的 System Prompt 和 User Message Template
 * - 创建自定义诊断器
 * - 按诊断器类型显示可用变量（点击插入）
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Card, Table, Button, Space, Tag, Modal, Form, Input, Select, message,
  Tabs, Typography, Tooltip, Popconfirm, Alert, Collapse
} from 'antd';
import {
  EditOutlined, PlusOutlined, DeleteOutlined, EyeOutlined,
  BulbOutlined, FileSearchOutlined, LineChartOutlined, SettingOutlined,
  WarningOutlined
} from '@ant-design/icons';
import { manasimEvalApi } from '../../services/manasimApi';
import type { Diagnoser, DiagnoserType } from '../../types/manasimEval';
import {
  getDiagnoserVariables,
  validateTemplate,
  DiagnoserType as DiagnoserTypeEnum
} from '../../constants/evalVariables';

const { TextArea } = Input;
const { Text, Title, Paragraph } = Typography;

// 诊断器类型配置
const DIAGNOSER_TYPES: {
  value: DiagnoserType;
  label: string;
  icon: React.ReactNode;
  color: string;
  description: string;
  targetDescription: string;
}[] = [
  {
    value: 'conversation',
    label: '对话诊断器',
    icon: <BulbOutlined />,
    color: 'blue',
    description: '诊断对话过程中的问题，分析 TMI 状态更新和下属回复生成的质量',
    targetDescription: '优化目标：TMI更新提示词、下属回复提示词'
  },
  {
    value: 'analysis',
    label: '能力分析诊断器',
    icon: <FileSearchOutlined />,
    color: 'green',
    description: '诊断「评估-能力分析」的输出质量，判断分数、亮点、待提升点的合理性',
    targetDescription: '优化目标：evaluation_analysis 提示词'
  },
  {
    value: 'outcome',
    label: '可能结果诊断器',
    icon: <LineChartOutlined />,
    color: 'orange',
    description: '诊断「评估-可能结果」的预测质量，判断预测是否合理、是否与能力分析一致',
    targetDescription: '优化目标：evaluation_outcome 提示词'
  },
  {
    value: 'scenario',
    label: '场景设定诊断器',
    icon: <SettingOutlined />,
    color: 'purple',
    description: '诊断场景和角色设定的合理性，判断背景、目标、考点、角色设定是否清晰完整',
    targetDescription: '优化目标：场景各字段配置'
  }
];

const DiagnoserManagement: React.FC = () => {
  const [diagnosers, setDiagnosers] = useState<Diagnoser[]>([]);
  const [loading, setLoading] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [viewModalVisible, setViewModalVisible] = useState(false);
  const [editingDiagnoser, setEditingDiagnoser] = useState<Diagnoser | null>(null);
  const [viewingDiagnoser, setViewingDiagnoser] = useState<Diagnoser | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [form] = Form.useForm();
  
  // 🔥 当前选择的诊断器类型（用于创建时）
  const [currentDiagnoserType, setCurrentDiagnoserType] = useState<DiagnoserType>('conversation');
  
  // 🔥 模板验证状态
  const [templateValidation, setTemplateValidation] = useState<{
    valid: boolean;
    unknownVariables: string[];
  } | null>(null);
  
  // 🔥 引用 TextArea 的 DOM 元素
  const userMessageRef = useRef<HTMLTextAreaElement | null>(null);
  
  // 🔥 获取当前诊断器类型对应的可用变量
  const currentVariables = useMemo(() => {
    const type = editingDiagnoser?.diagnoser_type || currentDiagnoserType;
    return getDiagnoserVariables(type as DiagnoserTypeEnum);
  }, [editingDiagnoser, currentDiagnoserType]);
  
  // 🔥 插入变量到光标位置
  const insertVariable = (variable: string) => {
    const textArea = userMessageRef.current;
    const currentValue = form.getFieldValue('user_message_template') || '';
    
    if (textArea) {
      // 获取光标位置
      const start = textArea.selectionStart || 0;
      const end = textArea.selectionEnd || 0;
      
      // 在光标位置插入变量
      const newValue = currentValue.substring(0, start) + variable + currentValue.substring(end);
      
      // 更新表单值
      form.setFieldsValue({ user_message_template: newValue });
      
      // 触发验证
      handleTemplateChange(newValue);
      
      // 恢复焦点并设置光标到插入文本之后
      setTimeout(() => {
        textArea.focus();
        const newCursorPos = start + variable.length;
        textArea.setSelectionRange(newCursorPos, newCursorPos);
      }, 0);
    } else {
      // 降级：追加到末尾
      const newValue = currentValue + variable;
      form.setFieldsValue({ user_message_template: newValue });
      handleTemplateChange(newValue);
    }
  };
  
  // 🔥 实时验证模板
  const handleTemplateChange = (template: string) => {
    const type = editingDiagnoser?.diagnoser_type || currentDiagnoserType;
    const variables = getDiagnoserVariables(type as DiagnoserTypeEnum);
    const result = validateTemplate(template, variables);
    setTemplateValidation(result);
  };

  // 加载诊断器列表
  const loadDiagnosers = async () => {
    try {
      setLoading(true);
      const response = await manasimEvalApi.diagnosers.getAll();
      setDiagnosers(response.data?.data || []);
    } catch (error) {
      console.error('加载诊断器失败:', error);
      message.error('加载诊断器失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDiagnosers();
  }, []);

  // 按类型分组
  const groupedDiagnosers = DIAGNOSER_TYPES.map(type => ({
    ...type,
    diagnosers: diagnosers.filter(d => d.diagnoser_type === type.value)
  }));

  // 打开编辑弹窗
  const handleEdit = (diagnoser: Diagnoser) => {
    setEditingDiagnoser(diagnoser);
    setIsCreating(false);
    form.setFieldsValue({
      name: diagnoser.name,
      diagnoser_type: diagnoser.diagnoser_type,
      description: diagnoser.description,
      target_prompts: diagnoser.target_prompts?.join(', '),
      system_prompt: diagnoser.system_prompt,
      user_message_template: diagnoser.user_message_template,
      variables: diagnoser.variables?.join(', ')
    });
    setEditModalVisible(true);
  };

  // 打开查看弹窗
  const handleView = (diagnoser: Diagnoser) => {
    setViewingDiagnoser(diagnoser);
    setViewModalVisible(true);
  };

  // 打开创建弹窗
  const handleCreate = () => {
    setEditingDiagnoser(null);
    setIsCreating(true);
    form.resetFields();
    setEditModalVisible(true);
  };

  // 保存诊断器
  const handleSave = async (values: any) => {
    // 🔥 保存前验证模板变量
    const type = editingDiagnoser?.diagnoser_type || values.diagnoser_type || currentDiagnoserType;
    const variables = getDiagnoserVariables(type as DiagnoserTypeEnum);
    const validation = validateTemplate(values.user_message_template || '', variables);
    
    if (!validation.valid) {
      Modal.confirm({
        title: '⚠️ 模板包含未知变量',
        content: (
          <div>
            <p>以下变量无法被渲染，可能导致诊断失败：</p>
            <p style={{ color: '#ff4d4f', fontFamily: 'monospace' }}>
              {validation.unknownVariables.map(v => `{{${v}}}`).join(', ')}
            </p>
            <p>是否仍要保存？</p>
          </div>
        ),
        okText: '仍然保存',
        cancelText: '返回修改',
        onOk: () => doSave(values),
      });
      return;
    }
    
    await doSave(values);
  };

  // 🔥 实际保存逻辑
  const doSave = async (values: any) => {
    try {
      const data = {
        name: values.name,
        diagnoser_type: values.diagnoser_type,
        description: values.description,
        target_prompts: values.target_prompts?.split(',').map((s: string) => s.trim()).filter(Boolean) || [],
        system_prompt: values.system_prompt,
        user_message_template: values.user_message_template,
        variables: values.variables?.split(',').map((s: string) => s.trim()).filter(Boolean) || []
      };

      if (isCreating) {
        await manasimEvalApi.diagnosers.create(data);
        message.success('诊断器创建成功');
      } else if (editingDiagnoser) {
        await manasimEvalApi.diagnosers.update(editingDiagnoser.id, data);
        message.success('诊断器更新成功');
      }

      setEditModalVisible(false);
      setTemplateValidation(null);
      loadDiagnosers();
    } catch (error: any) {
      message.error(error.response?.data?.error?.message || '保存失败');
    }
  };

  // 删除诊断器
  const handleDelete = async (id: string) => {
    try {
      await manasimEvalApi.diagnosers.delete(id);
      message.success('诊断器删除成功');
      loadDiagnosers();
    } catch (error: any) {
      message.error(error.response?.data?.error?.message || '删除失败');
    }
  };

  // 获取类型配置
  const getTypeConfig = (type: DiagnoserType) => {
    return DIAGNOSER_TYPES.find(t => t.value === type);
  };

  // 表格列定义
  const columns = [
    {
      title: '诊断器名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: Diagnoser) => (
        <Space>
          <span style={{ fontWeight: 500 }}>{name}</span>
          {record.is_preset && <Tag color="gold">预置</Tag>}
        </Space>
      )
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
      render: (desc: string) => (
        <Tooltip title={desc}>
          <Text type="secondary" style={{ fontSize: 13 }}>{desc || '-'}</Text>
        </Tooltip>
      )
    },
    {
      title: '优化目标',
      dataIndex: 'target_prompts',
      key: 'target_prompts',
      render: (prompts: string[]) => (
        <Space wrap size={4}>
          {prompts?.slice(0, 2).map(p => (
            <Tag key={p} color="cyan" style={{ fontSize: 11 }}>{p}</Tag>
          ))}
          {prompts?.length > 2 && <Tag>+{prompts.length - 2}</Tag>}
        </Space>
      )
    },
    {
      title: '状态',
      dataIndex: 'is_active',
      key: 'is_active',
      width: 80,
      render: (active: boolean) => (
        <Tag color={active ? 'green' : 'default'}>{active ? '激活' : '停用'}</Tag>
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 180,
      render: (_: any, record: Diagnoser) => (
        <Space size="small">
          <Button
            type="text"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => handleView(record)}
          >
            查看
          </Button>
          <Button
            type="text"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          {!record.is_preset && (
            <Popconfirm
              title="确定要删除这个诊断器吗？"
              onConfirm={() => handleDelete(record.id)}
              okText="确定"
              cancelText="取消"
            >
              <Button type="text" size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          )}
        </Space>
      )
    }
  ];

  return (
    <div>
      {/* 说明卡片 */}
      <Alert
        message="诊断器用于分析 Eval 执行结果，找出提示词撰写或场景配置中的问题"
        description={
          <div style={{ marginTop: 8 }}>
            <Text type="secondary">
              每种诊断器针对不同的优化目标：对话诊断器优化 TMI/回复提示词；能力分析/可能结果诊断器优化评估提示词；场景诊断器优化场景配置。
            </Text>
          </div>
        }
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      {/* 创建按钮 */}
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
          创建诊断器
        </Button>
      </div>

      {/* 按类型分组展示 */}
      <Tabs
        defaultActiveKey="all"
        items={[
          {
            key: 'all',
            label: `全部 (${diagnosers.length})`,
            children: (
              <Table
                dataSource={diagnosers}
                columns={columns}
                rowKey="id"
                loading={loading}
                pagination={false}
                size="middle"
              />
            )
          },
          ...groupedDiagnosers.map(group => ({
            key: group.value,
            label: (
              <Space>
                {group.icon}
                <span>{group.label}</span>
                <Tag>{group.diagnosers.length}</Tag>
              </Space>
            ),
            children: (
              <div>
                {/* 类型说明 */}
                <Card size="small" style={{ marginBottom: 16, background: '#fafafa' }}>
                  <Space direction="vertical" size={4}>
                    <Text strong>{group.description}</Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>{group.targetDescription}</Text>
                  </Space>
                </Card>

                <Table
                  dataSource={group.diagnosers}
                  columns={columns}
                  rowKey="id"
                  loading={loading}
                  pagination={false}
                  size="middle"
                />
              </div>
            )
          }))
        ]}
      />

      {/* 编辑/创建弹窗 */}
      <Modal
        title={isCreating ? '创建诊断器' : `编辑诊断器 - ${editingDiagnoser?.name}`}
        open={editModalVisible}
        onCancel={() => setEditModalVisible(false)}
        footer={null}
        width={1000}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <div style={{ display: 'flex', gap: 16 }}>
            <div style={{ flex: 1 }}>
              <Form.Item
                name="name"
                label="诊断器名称"
                rules={[{ required: true, message: '请输入名称' }]}
              >
                <Input placeholder="如：自定义对话诊断器" />
              </Form.Item>

              {isCreating && (
                <Form.Item
                  name="diagnoser_type"
                  label="诊断器类型"
                  rules={[{ required: true, message: '请选择类型' }]}
                >
                  <Select
                    placeholder="选择诊断器类型"
                    onChange={(value) => setCurrentDiagnoserType(value as DiagnoserType)}
                    options={DIAGNOSER_TYPES.map(t => ({
                      value: t.value,
                      label: (
                        <Space>
                          {t.icon}
                          <span>{t.label}</span>
                        </Space>
                      )
                    }))}
                  />
                </Form.Item>
              )}

              <Form.Item name="description" label="描述">
                <TextArea rows={2} placeholder="诊断器功能描述" />
              </Form.Item>

              <Form.Item name="target_prompts" label="优化目标提示词（逗号分隔）">
                <Input placeholder="如：tmi_behavior_driver_numeric, manager_numeric" />
              </Form.Item>

              <Form.Item name="variables" label="可用变量（逗号分隔）">
                <Input placeholder="如：scenario_title, dialog_history, tmi_trajectory" />
              </Form.Item>
            </div>
          </div>

          <Form.Item
            name="system_prompt"
            label="System Prompt"
            rules={[{ required: true, message: '请输入 System Prompt' }]}
          >
            <TextArea
              rows={12}
              style={{ fontFamily: 'monospace', fontSize: 13 }}
              placeholder="定义诊断专家的角色和输出格式..."
            />
          </Form.Item>

          <Form.Item
            name="user_message_template"
            label="User Message 模板"
            rules={[{ required: true, message: '请输入 User Message 模板' }]}
            extra={
              <div style={{ marginTop: 8 }}>
                {/* 🔥 变量验证警告 */}
                {templateValidation && !templateValidation.valid && (
                  <Alert
                    type="warning"
                    showIcon
                    icon={<WarningOutlined />}
                    message={
                      <span>
                        未知变量：
                        <Text code style={{ color: '#ff4d4f' }}>
                          {templateValidation.unknownVariables.map(v => `{{${v}}}`).join(', ')}
                        </Text>
                      </span>
                    }
                    style={{ marginBottom: 8 }}
                  />
                )}
                
                {/* 🔥 根据诊断器类型显示可用变量 */}
                <Text type="secondary" strong>
                  可用变量（{editingDiagnoser?.diagnoser_type || currentDiagnoserType}）- 点击插入：
                </Text>
                <div style={{ marginTop: 4, maxHeight: 150, overflowY: 'auto' }}>
                  {currentVariables.map(v => (
                    <Tooltip key={v.name} title={`${v.desc}${v.example ? ` (示例: ${v.example})` : ''}`}>
                      <Tag 
                        color="blue"
                        style={{ cursor: 'pointer', marginBottom: 4 }}
                        onClick={() => insertVariable(v.display)}
                      >
                        {v.display}
                      </Tag>
                    </Tooltip>
                  ))}
                </div>
                <Text type="secondary" style={{ fontSize: 11, marginTop: 4, display: 'block' }}>
                  💡 只有上述变量会在运行时被替换，其他 {'{{xxx}}'} 会原样保留
                </Text>
              </div>
            }
          >
            <TextArea
              rows={12}
              style={{ fontFamily: 'monospace', fontSize: 13 }}
              placeholder="包含诊断所需数据的模板..."
              onChange={(e) => handleTemplateChange(e.target.value)}
              onFocus={(e) => { userMessageRef.current = e.target as HTMLTextAreaElement; }}
              onClick={(e) => { userMessageRef.current = e.target as HTMLTextAreaElement; }}
            />
          </Form.Item>

          <div style={{ textAlign: 'right', marginTop: 16 }}>
            <Space>
              <Button onClick={() => setEditModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">保存</Button>
            </Space>
          </div>
        </Form>
      </Modal>

      {/* 查看弹窗 */}
      <Modal
        title={
          <Space>
            {viewingDiagnoser && getTypeConfig(viewingDiagnoser.diagnoser_type)?.icon}
            <span>{viewingDiagnoser?.name}</span>
            {viewingDiagnoser?.is_preset && <Tag color="gold">预置</Tag>}
          </Space>
        }
        open={viewModalVisible}
        onCancel={() => setViewModalVisible(false)}
        footer={[
          <Button key="edit" type="primary" onClick={() => {
            setViewModalVisible(false);
            if (viewingDiagnoser) handleEdit(viewingDiagnoser);
          }}>
            编辑
          </Button>,
          <Button key="close" onClick={() => setViewModalVisible(false)}>
            关闭
          </Button>
        ]}
        width={900}
      >
        {viewingDiagnoser && (
          <div>
            <Paragraph type="secondary">{viewingDiagnoser.description}</Paragraph>

            <div style={{ marginBottom: 16 }}>
              <Text strong>优化目标：</Text>
              <Space wrap style={{ marginLeft: 8 }}>
                {viewingDiagnoser.target_prompts?.map(p => (
                  <Tag key={p} color="cyan">{p}</Tag>
                ))}
              </Space>
            </div>

            <Collapse
              defaultActiveKey={['system', 'user']}
              items={[
                {
                  key: 'system',
                  label: 'System Prompt',
                  children: (
                    <pre style={{
                      background: '#f5f5f5',
                      padding: 12,
                      borderRadius: 4,
                      fontSize: 12,
                      maxHeight: 300,
                      overflow: 'auto',
                      whiteSpace: 'pre-wrap'
                    }}>
                      {viewingDiagnoser.system_prompt}
                    </pre>
                  )
                },
                {
                  key: 'user',
                  label: 'User Message 模板',
                  children: (
                    <pre style={{
                      background: '#f5f5f5',
                      padding: 12,
                      borderRadius: 4,
                      fontSize: 12,
                      maxHeight: 300,
                      overflow: 'auto',
                      whiteSpace: 'pre-wrap'
                    }}>
                      {viewingDiagnoser.user_message_template}
                    </pre>
                  )
                },
                {
                  key: 'variables',
                  label: '可用变量',
                  children: (
                    <Space wrap>
                      {viewingDiagnoser.variables?.map(v => (
                        <Tag key={v} color="blue">{`{{${v}}}`}</Tag>
                      ))}
                    </Space>
                  )
                }
              ]}
            />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default DiagnoserManagement;

