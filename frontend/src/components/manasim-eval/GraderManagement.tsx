/**
 * Grader 管理组件
 * 
 * 功能：
 * - 预置 Grader 展示
 * - 自定义 Grader 创建/编辑/删除
 * - 按 Grader 类型显示不同的可用变量
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Card, Button, Table, Modal, Form, Input, message, 
  Popconfirm, Space, Tag, Typography, Spin, Empty, Tooltip, Tabs, Alert
} from 'antd';
import { 
  PlusOutlined, EditOutlined, DeleteOutlined, 
  CopyOutlined, EyeOutlined, ThunderboltOutlined,
  DownloadOutlined, UploadOutlined, WarningOutlined
} from '@ant-design/icons';
import { manasimEvalApi } from '../../services/manasimApi';
import type { ManasimEvalGrader, CreateGraderRequest } from '../../types/manasimEval';
import { 
  getGraderVariables, 
  validateTemplate,
  GraderType 
} from '../../constants/evalVariables';

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

const GraderManagement: React.FC = () => {
  const [graders, setGraders] = useState<ManasimEvalGrader[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingGrader, setEditingGrader] = useState<ManasimEvalGrader | null>(null);
  const [viewModalVisible, setViewModalVisible] = useState(false);
  const [viewingGrader, setViewingGrader] = useState<ManasimEvalGrader | null>(null);
  const [form] = Form.useForm();
  // 🔥 记录当前创建的 Grader 类型
  const [currentGraderType, setCurrentGraderType] = useState<'conversation' | 'llm_node' | 'evaluation'>('conversation');

  // 加载 Grader 列表
  const loadGraders = async () => {
    setLoading(true);
    try {
      const response = await manasimEvalApi.graders.getAll();
      if (response.data.success) {
        setGraders(response.data.data);
      }
    } catch (error) {
      message.error('加载 Grader 列表失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraders();
  }, []);

  // 添加预置 Grader
  const handleAddPresets = async () => {
    try {
      const response = await manasimEvalApi.graders.addPresets();
      if (response.data.success) {
        message.success(response.data.message);
        loadGraders();
      }
    } catch (error) {
      message.error('添加预置 Grader 失败');
      console.error(error);
    }
  };

  // 🔥 获取当前 Grader 类型对应的可用变量
  const currentVariables = useMemo(() => {
    const graderType = editingGrader?.grader_type || currentGraderType;
    return getGraderVariables(graderType as GraderType);
  }, [editingGrader, currentGraderType]);

  // 🔥 模板验证状态
  const [templateValidation, setTemplateValidation] = useState<{
    valid: boolean;
    unknownVariables: string[];
  } | null>(null);

  // 🔥 实时验证模板
  const handleTemplateChange = (template: string) => {
    const graderType = editingGrader?.grader_type || currentGraderType;
    const variables = getGraderVariables(graderType as GraderType);
    const result = validateTemplate(template, variables);
    setTemplateValidation(result);
  };

  // 创建/更新 Grader
  const handleSubmit = async (values: CreateGraderRequest) => {
    // 🔥 保存前验证模板变量
    const graderType = editingGrader?.grader_type || currentGraderType;
    const variables = getGraderVariables(graderType as GraderType);
    const validation = validateTemplate(values.prompt_template, variables);
    
    if (!validation.valid) {
      Modal.confirm({
        title: '⚠️ 模板包含未知变量',
        content: (
          <div>
            <p>以下变量无法被渲染，可能导致评分失败：</p>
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

  // 实际保存逻辑
  const doSave = async (values: CreateGraderRequest) => {
    try {
      if (editingGrader) {
        // 更新时保持原有的 grader_type
        await manasimEvalApi.graders.update(editingGrader.id, {
          ...values,
          grader_type: editingGrader.grader_type  // 保持原类型
        });
        message.success('更新成功');
      } else {
        // 🔥 创建时使用当前选择的类型
        await manasimEvalApi.graders.create({
          ...values,
          grader_type: currentGraderType
        });
        message.success('创建成功');
      }
      setModalVisible(false);
      setEditingGrader(null);
      setTemplateValidation(null);
      form.resetFields();
      loadGraders();
    } catch (error) {
      message.error(editingGrader ? '更新失败' : '创建失败');
      console.error(error);
    }
  };

  // 删除 Grader
  const handleDelete = async (id: string) => {
    try {
      await manasimEvalApi.graders.delete(id);
      message.success('删除成功');
      loadGraders();
    } catch (error: any) {
      message.error(error.response?.data?.error?.message || '删除失败');
      console.error(error);
    }
  };

  // 复制 Grader
  const handleCopy = (grader: ManasimEvalGrader) => {
    setEditingGrader(null);
    // 🔥 复制时保留原 Grader 的类型
    setCurrentGraderType(grader.grader_type || 'conversation');
    form.setFieldsValue({
      name: `${grader.name} (副本)`,
      description: grader.description,
      prompt_template: grader.prompt_template
    });
    setModalVisible(true);
  };

  // 查看 Grader
  const handleView = (grader: ManasimEvalGrader) => {
    setViewingGrader(grader);
    setViewModalVisible(true);
  };

  // 编辑 Grader
  const handleEdit = (grader: ManasimEvalGrader) => {
    setEditingGrader(grader);
    form.setFieldsValue({
      name: grader.name,
      description: grader.description,
      prompt_template: grader.prompt_template
    });
    setModalVisible(true);
  };

  // 🔥 引用 TextArea 的 DOM 元素
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  // 🔥 插入变量到光标位置
  const insertVariable = (variable: string) => {
    const textArea = textAreaRef.current;
    const currentValue = form.getFieldValue('prompt_template') || '';
    
    if (textArea) {
      // 获取光标位置
      const start = textArea.selectionStart || 0;
      const end = textArea.selectionEnd || 0;
      
      // 在光标位置插入变量
      const newValue = currentValue.substring(0, start) + variable + currentValue.substring(end);
      
      // 更新表单值
      form.setFieldsValue({ prompt_template: newValue });
      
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
      form.setFieldsValue({ prompt_template: newValue });
      handleTemplateChange(newValue);
    }
  };

  // ========== 导出功能 ==========
  const handleExportAll = (graderList: ManasimEvalGrader[], filename: string) => {
    const exportData = graderList.map(g => ({
      name: g.name,
      description: g.description,
      prompt_template: g.prompt_template,
      grader_type: g.grader_type || 'conversation'
    }));
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    message.success(`已导出 ${exportData.length} 个 Grader`);
  };

  const handleExportSingle = (grader: ManasimEvalGrader) => {
    const exportData = {
      name: grader.name,
      description: grader.description,
      prompt_template: grader.prompt_template,
      grader_type: grader.grader_type || 'conversation'
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grader_${grader.name}.json`;
    a.click();
    URL.revokeObjectURL(url);
    message.success('导出成功');
  };

  // ========== 导入功能 ==========
  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      
      // 支持单个或数组
      const items = Array.isArray(data) ? data : [data];
      
      let successCount = 0;
      let failCount = 0;
      
      for (const item of items) {
        if (!item.name || !item.prompt_template) {
          failCount++;
          continue;
        }
        try {
          await manasimEvalApi.graders.create({
            name: item.name,
            description: item.description || '',
            prompt_template: item.prompt_template,
            grader_type: item.grader_type || 'conversation'
          });
          successCount++;
        } catch {
          failCount++;
        }
      }
      
      message.success(`导入完成：成功 ${successCount} 个，失败 ${failCount} 个`);
      loadGraders();
    } catch (error) {
      message.error('导入失败：JSON 格式错误');
    }
    
    // 清空 input 以便再次选择同一文件
    event.target.value = '';
  };

  // 🔥 按类型分离 Grader：对话级 vs 节点级 vs 评估级
  const conversationGraders = graders.filter(g => g.grader_type === 'conversation' || !g.grader_type);
  const nodeGraders = graders.filter(g => g.grader_type === 'llm_node');
  const evaluationGraders = graders.filter(g => g.grader_type === 'evaluation');
  
  // 检查是否有预置对话级 Grader（用于显示"添加预置模板"按钮）
  const hasPresetConversationGraders = conversationGraders.some(g => g.is_preset);

  // 表格列定义 - 统一样式
  const tableColumns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
      render: (text: string, record: ManasimEvalGrader) => (
        <Space>
          <Text strong>{text}</Text>
          {record.is_preset && <Tag color="blue">预置</Tag>}
        </Space>
      )
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
      render: (text: string) => (
        <Text type="secondary">{text || '-'}</Text>
      )
    },
    {
      title: '状态',
      dataIndex: 'is_active',
      key: 'is_active',
      width: 80,
      render: (active: boolean) => (
        <Tag color={active ? 'green' : 'default'}>
          {active ? '启用' : '禁用'}
        </Tag>
      )
    },
    {
      title: '操作',
      key: 'actions',
      width: 280,
      render: (_: any, record: ManasimEvalGrader) => (
        <Space size="small">
          <Button 
            size="small"
            icon={<EyeOutlined />}
            onClick={() => handleView(record)}
          >
            查看
          </Button>
          <Button 
            size="small"
            icon={<CopyOutlined />}
            onClick={() => handleCopy(record)}
          >
            复制
          </Button>
          <Button
            size="small"
            icon={<DownloadOutlined />}
            onClick={() => handleExportSingle(record)}
          />
          <Button 
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          />
          <Popconfirm
            title={record.is_preset 
              ? "这是预置 Grader，确定要删除吗？删除后需要重新添加预置模板才能恢复。" 
              : "确定要删除这个 Grader 吗？"}
            onConfirm={() => handleDelete(record.id)}
            okText="确定删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div>
      <Tabs
        defaultActiveKey="conversation"
        items={[
          {
            key: 'conversation',
            label: (
              <Space>
                对话级 Grader
                <Tag color="blue">{conversationGraders.length}</Tag>
              </Space>
            ),
            children: (
              <Card
                title="对话级 Grader"
                extra={
                  <Space>
                    {!hasPresetConversationGraders && (
                      <Button 
                        icon={<ThunderboltOutlined />}
                        onClick={handleAddPresets}
                      >
                        添加预置模板
                      </Button>
                    )}
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() => handleExportAll(conversationGraders, 'graders_conversation.json')}
                      disabled={conversationGraders.length === 0}
                    >
                      导出全部
                    </Button>
                    <Button icon={<UploadOutlined />}>
                      <label style={{ cursor: 'pointer' }}>
                        导入
                        <input
                          type="file"
                          accept=".json"
                          style={{ display: 'none' }}
                          onChange={handleImport}
                        />
                      </label>
                    </Button>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />}
                      onClick={() => {
                        setEditingGrader(null);
                        setCurrentGraderType('conversation');  // 🔥 对话级
                        form.resetFields();
                        setModalVisible(true);
                      }}
                    >
                      新建 Grader
                    </Button>
                  </Space>
                }
              >
                <Spin spinning={loading}>
                  <Table 
                    dataSource={conversationGraders}
                    columns={tableColumns}
                    rowKey="id"
                    pagination={false}
                    size="middle"
                    locale={{ emptyText: <Empty description="暂无对话级 Grader" /> }}
                  />
                </Spin>
              </Card>
            )
          },
          {
            key: 'llm_node',
            label: (
              <Space>
                节点级 Grader
                <Tag color="orange">{nodeGraders.length}</Tag>
              </Space>
            ),
            children: (
              <Card
                title={
                  <Space>
                    <span>节点级 Grader</span>
                    <Tooltip title="节点级 Grader 用于评估单个 LLM 调用的输入输出质量">
                      <Tag color="orange">节点级</Tag>
                    </Tooltip>
                  </Space>
                }
                extra={
                  <Space>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() => handleExportAll(nodeGraders, 'graders_node.json')}
                      disabled={nodeGraders.length === 0}
                    >
                      导出全部
                    </Button>
                    <Button icon={<UploadOutlined />}>
                      <label style={{ cursor: 'pointer' }}>
                        导入
                        <input
                          type="file"
                          accept=".json"
                          style={{ display: 'none' }}
                          onChange={handleImport}
                        />
                      </label>
                    </Button>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />}
                      onClick={() => {
                        setEditingGrader(null);
                        setCurrentGraderType('llm_node');  // 🔥 节点级
                        form.resetFields();
                        setModalVisible(true);
                      }}
                    >
                      新建节点级 Grader
                    </Button>
                  </Space>
                }
              >
                <Spin spinning={loading}>
                  <Table 
                    dataSource={nodeGraders}
                    columns={tableColumns}
                    rowKey="id"
                    pagination={false}
                    size="middle"
                    locale={{ emptyText: <Empty description="暂无节点级 Grader" /> }}
                  />
                </Spin>
              </Card>
            )
          },
          {
            key: 'evaluation',
            label: (
              <Space>
                评估级 Grader
                <Tag color="purple">{evaluationGraders.length}</Tag>
              </Space>
            ),
            children: (
              <Card
                title={
                  <Space>
                    <span>评估级 Grader</span>
                    <Tooltip title="评估级 Grader 用于评估 ManaSim「评估-能力分析」和「评估-可能结果」的输出质量">
                      <Tag color="purple">评估级</Tag>
                    </Tooltip>
                  </Space>
                }
                extra={
                  <Space>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() => handleExportAll(evaluationGraders, 'graders_evaluation.json')}
                      disabled={evaluationGraders.length === 0}
                    >
                      导出全部
                    </Button>
                    <Button icon={<UploadOutlined />}>
                      <label style={{ cursor: 'pointer' }}>
                        导入
                        <input
                          type="file"
                          accept=".json"
                          style={{ display: 'none' }}
                          onChange={handleImport}
                        />
                      </label>
                    </Button>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />}
                      onClick={() => {
                        setEditingGrader(null);
                        setCurrentGraderType('evaluation');  // 🔥 评估级
                        form.resetFields();
                        setModalVisible(true);
                      }}
                    >
                      新建评估级 Grader
                    </Button>
                  </Space>
                }
              >
                <Spin spinning={loading}>
                  <Table 
                    dataSource={evaluationGraders}
                    columns={tableColumns}
                    rowKey="id"
                    pagination={false}
                    size="middle"
                    locale={{ emptyText: <Empty description="暂无评估级 Grader" /> }}
                  />
                </Spin>
              </Card>
            )
          }
        ]}
      />

      {/* 创建/编辑 Grader 弹窗 */}
      <Modal
        title={editingGrader ? '编辑 Grader' : '新建 Grader'}
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false);
          setEditingGrader(null);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        okText={editingGrader ? '保存' : '创建'}
        cancelText="取消"
        width={800}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
        >
          <Form.Item
            name="name"
            label="Grader 名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input placeholder="例如：对话自然度" />
          </Form.Item>
          <Form.Item
            name="description"
            label="描述"
          >
            <Input placeholder="简要描述这个 Grader 的评估目的" />
          </Form.Item>
          <Form.Item
            name="prompt_template"
            label="提示词模板"
            rules={[{ required: true, message: '请输入提示词模板' }]}
            extra={
              <div style={{ marginTop: '8px' }}>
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
                
                {/* 🔥 根据 Grader 类型显示可用变量 */}
                <Text type="secondary" strong>
                  可用变量（{currentGraderType === 'conversation' ? '对话级' : currentGraderType === 'llm_node' ? '节点级' : '评估级'}）- 点击插入：
                </Text>
                <div style={{ marginTop: '4px', maxHeight: '120px', overflowY: 'auto' }}>
                  {currentVariables.map(v => (
                    <Tooltip key={v.name} title={`${v.desc}${v.example ? ` (示例: ${v.example})` : ''}`}>
                      <Tag 
                        color="blue"
                        style={{ cursor: 'pointer', marginBottom: '4px' }}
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
              placeholder="输入评分提示词，使用 {{变量名}} 引用变量"
              onChange={(e) => handleTemplateChange(e.target.value)}
              onFocus={(e) => { textAreaRef.current = e.target as HTMLTextAreaElement; }}
              onClick={(e) => { textAreaRef.current = e.target as HTMLTextAreaElement; }}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 查看 Grader 弹窗 */}
      <Modal
        title={viewingGrader?.name}
        open={viewModalVisible}
        onCancel={() => {
          setViewModalVisible(false);
          setViewingGrader(null);
        }}
        footer={[
          <Button key="copy" onClick={() => viewingGrader && handleCopy(viewingGrader)}>
            复制为新 Grader
          </Button>,
          <Button key="close" type="primary" onClick={() => setViewModalVisible(false)}>
            关闭
          </Button>
        ]}
        width={800}
      >
        {viewingGrader && (
          <div>
            <Paragraph>
              <Text type="secondary">描述：</Text>
              <Text>{viewingGrader.description || '无'}</Text>
            </Paragraph>
            <Paragraph>
              <Text type="secondary">提示词模板：</Text>
            </Paragraph>
            <pre style={{ 
              background: '#f5f5f5', 
              padding: '16px', 
              borderRadius: '4px',
              whiteSpace: 'pre-wrap',
              maxHeight: '400px',
              overflow: 'auto'
            }}>
              {viewingGrader.prompt_template}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default GraderManagement;



