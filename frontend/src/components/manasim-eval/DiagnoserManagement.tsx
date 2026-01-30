/**
 * 诊断器管理组件
 * 
 * 功能：
 * - 展示所有诊断器（按类型分组）
 * - 编辑诊断器的 System Prompt 和 User Message Template
 * - 创建自定义诊断器
 * - 左右分栏布局：左侧编辑器，右侧变量面板（参照 ManaSim 提示词管理）
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Card, Table, Button, Space, Tag, Modal, Form, Input, Select, message,
  Tabs, Typography, Tooltip, Popconfirm, Alert, Collapse
} from 'antd';
import {
  EditOutlined, PlusOutlined, DeleteOutlined, EyeOutlined,
  BulbOutlined, FileSearchOutlined, LineChartOutlined, SettingOutlined,
  CheckCircleOutlined
} from '@ant-design/icons';
import { manasimEvalApi } from '../../services/manasimApi';
import type { Diagnoser, DiagnoserType } from '../../types/manasimEval';
import {
  getDiagnoserVariableGroups,
  getDiagnoserVariables,
  validateTemplate,
  extractUsedVariables,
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
  
  // 当前选择的诊断器类型（用于创建时）
  const [currentDiagnoserType, setCurrentDiagnoserType] = useState<DiagnoserType>('conversation');
  // 🔥 模板内容（用于实时检测已使用变量）
  const [templateContent, setTemplateContent] = useState('');
  // 🔥 实时验证结果
  const [templateValidation, setTemplateValidation] = useState<{ valid: boolean; unknownVariables: string[] }>({ valid: true, unknownVariables: [] });
  // 🔥 光标位置记忆
  const cursorPosRef = useRef({ start: 0, end: 0 });
  // 🔥 滚动位置记忆
  const scrollPosRef = useRef(0);
  // 🔥 TextArea 引用
  const textAreaRef = useRef<any>(null);
  
  // 🔥 获取当前诊断器类型对应的变量分组
  const currentVariableGroups = useMemo(() => {
    const type = editingDiagnoser?.diagnoser_type || currentDiagnoserType;
    return getDiagnoserVariableGroups(type as DiagnoserTypeEnum);
  }, [editingDiagnoser, currentDiagnoserType]);

  // 🔥 已使用的变量集合
  const usedVariables = useMemo(() => {
    return extractUsedVariables(templateContent);
  }, [templateContent]);

  // 🔥 处理模板内容变化，同时进行实时验证
  const handleTemplateChange = (value: string) => {
    setTemplateContent(value);
    // 实时验证
    const diagnoserType = editingDiagnoser?.diagnoser_type || currentDiagnoserType;
    const variables = getDiagnoserVariables(diagnoserType as DiagnoserTypeEnum);
    const validation = validateTemplate(value, variables);
    setTemplateValidation(validation);
  };
  
  // 🔥 在光标位置插入变量
  const insertVariable = (varName: string, label: string) => {
    const textArea = textAreaRef.current?.resizableTextArea?.textArea;
    if (!textArea) {
      message.warning('请先点击编辑器');
      return;
    }

    const currentValue = form.getFieldValue('user_message_template') || '';
    const start = cursorPosRef.current.start;
    const end = cursorPosRef.current.end;
    const insertText = `{{${varName}}}`;
    
    const newValue = currentValue.substring(0, start) + insertText + currentValue.substring(end);
    form.setFieldsValue({ user_message_template: newValue });
    setTemplateContent(newValue);
    
    const newCursorPos = start + insertText.length;
    cursorPosRef.current = { start: newCursorPos, end: newCursorPos };
    
    const savedScrollTop = scrollPosRef.current;
    
    setTimeout(() => {
      textArea.focus({ preventScroll: true });
      textArea.setSelectionRange(newCursorPos, newCursorPos);
      textArea.scrollTop = savedScrollTop;
    }, 50);
    
    message.success(`已插入「${label}」`);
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
    setTemplateContent(diagnoser.user_message_template || '');
    // 🔥 初始验证
    const diagnoserType = diagnoser.diagnoser_type || 'conversation';
    const variables = getDiagnoserVariables(diagnoserType as DiagnoserTypeEnum);
    const validation = validateTemplate(diagnoser.user_message_template || '', variables);
    setTemplateValidation(validation);
    cursorPosRef.current = { start: 0, end: 0 };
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
    setTemplateContent('');
    setTemplateValidation({ valid: true, unknownVariables: [] }); // 🔥 重置验证
    cursorPosRef.current = { start: 0, end: 0 };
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
      setTemplateContent('');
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

      {/* 编辑/创建弹窗 - 左右分栏布局 */}
      <Modal
        title={isCreating ? '创建诊断器' : `编辑诊断器 - ${editingDiagnoser?.name}`}
        open={editModalVisible}
        onCancel={() => {
          setEditModalVisible(false);
          setTemplateContent('');
        }}
        footer={null}
        width={1300}
        styles={{ body: { padding: '16px 24px' } }}
        destroyOnClose
      >
        <div style={{ display: 'flex', gap: 20 }}>
          {/* 左侧：编辑区域 */}
          <div style={{ flex: 1, minWidth: 0 }}>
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
                </div>
                {isCreating && (
                  <div style={{ width: 200 }}>
                    <Form.Item
                      name="diagnoser_type"
                      label="诊断器类型"
                      rules={[{ required: true, message: '请选择类型' }]}
                    >
                      <Select
                        placeholder="选择类型"
                        onChange={(value) => setCurrentDiagnoserType(value as DiagnoserType)}
                        options={DIAGNOSER_TYPES.map(t => ({
                          value: t.value,
                          label: t.label
                        }))}
                      />
                    </Form.Item>
                  </div>
                )}
              </div>

              <Form.Item name="description" label="描述">
                <Input placeholder="诊断器功能描述" />
              </Form.Item>

              <Form.Item name="target_prompts" label="优化目标提示词（逗号分隔）">
                <Input placeholder="如：tmi_behavior_driver_numeric, manager_numeric" />
              </Form.Item>

              <Form.Item
                name="system_prompt"
                label="System Prompt"
                rules={[{ required: true, message: '请输入 System Prompt' }]}
              >
                <TextArea
                  rows={8}
                  style={{ fontFamily: '"SF Mono", "Monaco", "Inconsolata", monospace', fontSize: 13 }}
                  placeholder="定义诊断专家的角色和输出格式..."
                />
              </Form.Item>

              <Form.Item
                name="user_message_template"
                label="User Message 模板"
                rules={[{ required: true, message: '请输入 User Message 模板' }]}
              >
                <TextArea
                  ref={textAreaRef}
                  rows={12}
                  style={{ 
                    fontFamily: '"SF Mono", "Monaco", "Inconsolata", monospace',
                    fontSize: 13,
                    lineHeight: 1.6,
                  }}
                  placeholder="包含诊断所需数据的模板..."
                  onChange={(e) => handleTemplateChange(e.target.value)}
                  onSelect={(e) => {
                    const target = e.target as HTMLTextAreaElement;
                    cursorPosRef.current = { start: target.selectionStart, end: target.selectionEnd };
                  }}
                  onKeyUp={(e) => {
                    const target = e.target as HTMLTextAreaElement;
                    cursorPosRef.current = { start: target.selectionStart, end: target.selectionEnd };
                  }}
                  onClick={(e) => {
                    const target = e.target as HTMLTextAreaElement;
                    cursorPosRef.current = { start: target.selectionStart, end: target.selectionEnd };
                  }}
                  onScroll={(e) => {
                    scrollPosRef.current = (e.target as HTMLTextAreaElement).scrollTop;
                  }}
                />
              </Form.Item>

              {/* 🔥 实时显示无法渲染的变量警告 */}
              {!templateValidation.valid && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message="模板包含无法渲染的变量"
                  description={
                    <div>
                      <div style={{ marginBottom: 8 }}>以下变量不在可用列表中，将无法被替换：</div>
                      <div style={{ fontFamily: 'monospace', color: '#ff4d4f' }}>
                        {templateValidation.unknownVariables.map(v => `{{${v}}}`).join('、')}
                      </div>
                      <div style={{ marginTop: 8, fontSize: 12, color: '#666' }}>
                        请检查变量名是否拼写正确，或从右侧变量面板选择正确的变量。
                      </div>
                    </div>
                  }
                />
              )}

              <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
                <Space>
                  <Button onClick={() => {
                    setEditModalVisible(false);
                    setTemplateContent('');
                  }}>取消</Button>
                  <Button type="primary" htmlType="submit">保存</Button>
                </Space>
              </Form.Item>
            </Form>
          </div>

          {/* 右侧：变量面板 */}
          <div style={{ 
            width: 280, 
            flexShrink: 0,
            background: '#fafafa',
            borderRadius: 8,
            padding: 12,
            maxHeight: 650,
            overflowY: 'auto',
          }}>
            <div style={{ 
              fontSize: 13, 
              fontWeight: 600, 
              color: '#333',
              marginBottom: 8,
              paddingBottom: 8,
              borderBottom: '1px solid #e8e8e8',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <span>📋 点击插入变量</span>
              <span style={{ fontSize: 11, fontWeight: 400, color: '#52c41a' }}>
                已用 {usedVariables.size} 个
              </span>
            </div>
            
            {currentVariableGroups.map(group => {
              const usedInGroup = group.variables.filter(v => usedVariables.has(v.name)).length;
              return (
                <div key={group.category} style={{ marginBottom: 14 }}>
                  <div style={{ 
                    fontSize: 12, 
                    color: '#666', 
                    marginBottom: 6,
                    fontWeight: 500,
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}>
                    <span>{group.category}</span>
                    {usedInGroup > 0 && (
                      <span style={{ fontSize: 10, color: '#52c41a' }}>
                        {usedInGroup}/{group.variables.length}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {group.variables.map(v => {
                      const isUsed = usedVariables.has(v.name);
                      return (
                        <Tooltip key={v.name} title={`{{${v.name}}}`} placement="left">
                          <div
                            onClick={() => insertVariable(v.name, v.label)}
                            style={{ 
                              cursor: 'pointer',
                              fontSize: 12,
                              padding: '4px 8px',
                              borderRadius: 4,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              background: isUsed ? '#f6ffed' : '#fff',
                              border: isUsed ? '1px solid #b7eb8f' : '1px solid #e8e8e8',
                              transition: 'all 0.15s',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = isUsed ? '#d9f7be' : '#e6f4ff';
                              e.currentTarget.style.borderColor = isUsed ? '#95de64' : '#91caff';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = isUsed ? '#f6ffed' : '#fff';
                              e.currentTarget.style.borderColor = isUsed ? '#b7eb8f' : '#e8e8e8';
                            }}
                          >
                            <span style={{ color: '#333' }}>{v.label}</span>
                            {isUsed && (
                              <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 12 }} />
                            )}
                          </div>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            
            <div style={{ 
              marginTop: 12, 
              padding: 8, 
              background: '#fff',
              borderRadius: 4,
              border: '1px dashed #d9d9d9',
              fontSize: 11,
              color: '#999',
            }}>
              💡 只有上述变量会在运行时被替换
            </div>
          </div>
        </div>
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

