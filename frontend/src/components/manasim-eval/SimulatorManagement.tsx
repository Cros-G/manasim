/**
 * Simulator 管理组件
 * 
 * 功能：
 * - Simulator 列表展示（支持搜索和标签筛选）
 * - 新建/编辑/删除 Simulator
 * - 编辑系统提示词和模型配置
 * - 标签管理（可自定义标签）
 * - 导入/导出功能
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Card, Button, Input, Select, Space, Typography, Row, Col,
  Popconfirm, message, Empty, Spin, Form, Divider, Tag, Tooltip
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, SaveOutlined, SearchOutlined,
  RobotOutlined, DownloadOutlined, UploadOutlined, CopyOutlined,
  FilterOutlined
} from '@ant-design/icons';
import { simulatorApi, ManasimSimulator } from '../../services/manasimApi';

const { TextArea } = Input;
const { Text } = Typography;

// 可选模型列表
const MODEL_OPTIONS = [
  { value: 'qwen-plus', label: 'Qwen Plus（推荐）' },
  { value: 'qwen-turbo', label: 'Qwen Turbo（快速）' },
  { value: 'qwen-max', label: 'Qwen Max（高质量）' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
  { value: 'gpt-4o', label: 'GPT-4o' }
];

// 预设标签及颜色
const PRESET_TAGS: { label: string; color: string }[] = [
  { label: '专业型', color: 'green' },
  { label: '新手型', color: 'blue' },
  { label: '挑战型', color: 'volcano' },
  { label: '压力测试', color: 'orange' },
  { label: '人设型', color: 'purple' },
  { label: '英文', color: 'cyan' },
  { label: '通用', color: 'default' }
];

// 获取标签颜色
const getTagColor = (tag: string): string => {
  const preset = PRESET_TAGS.find(p => p.label === tag);
  return preset?.color || 'default';
};

const SimulatorManagement: React.FC = () => {
  const [simulators, setSimulators] = useState<ManasimSimulator[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);  // 标签筛选
  const [form] = Form.useForm();

  // 加载 Simulator 列表
  const loadSimulators = async () => {
    try {
      setLoading(true);
      const res = await simulatorApi.getAll();
      if (res.data.success) {
        setSimulators(res.data.data);
      }
    } catch (error) {
      message.error('加载 Simulator 列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSimulators();
  }, []);

  // 获取所有标签（去重）
  const allTags = useMemo(() => {
    const tagsSet = new Set<string>();
    simulators.forEach(s => {
      (s.tags || []).forEach(tag => tagsSet.add(tag));
    });
    return Array.from(tagsSet).sort();
  }, [simulators]);

  // 过滤后的列表
  const filteredSimulators = simulators.filter(s => {
    // 文本搜索
    const matchesText = s.name.toLowerCase().includes(searchText.toLowerCase()) ||
      (s.description || '').toLowerCase().includes(searchText.toLowerCase());
    
    // 标签筛选（选中的标签必须都包含）
    const matchesTags = selectedTags.length === 0 || 
      selectedTags.every(tag => (s.tags || []).includes(tag));
    
    return matchesText && matchesTags;
  });

  // 选择 Simulator
  const handleSelect = (simulator: ManasimSimulator) => {
    setSelectedId(simulator.id);
    setIsCreating(false);
    form.setFieldsValue({
      name: simulator.name,
      description: simulator.description,
      system_prompt: simulator.system_prompt,
      model: simulator.model,
      tags: simulator.tags || []
    });
  };

  // 开始创建
  const handleCreate = () => {
    setSelectedId(null);
    setIsCreating(true);
    form.resetFields();
    form.setFieldsValue({
      model: 'qwen-plus',
      tags: []
    });
  };

  // 复制 Simulator
  const handleDuplicate = (simulator: ManasimSimulator) => {
    setSelectedId(null);
    setIsCreating(true);
    form.setFieldsValue({
      name: `${simulator.name} (副本)`,
      description: simulator.description,
      system_prompt: simulator.system_prompt,
      model: simulator.model,
      tags: simulator.tags || []
    });
    message.info('已复制，请修改后保存');
  };

  // 保存（创建或更新）
  const handleSave = async () => {
    try {
      setSaving(true);
      const values = await form.validateFields();
      
      // 确保 tags 是数组
      const payload = {
        ...values,
        tags: values.tags || []
      };
      
      if (isCreating) {
        const res = await simulatorApi.create(payload);
        if (res.data.success) {
          message.success('创建成功');
          loadSimulators();
          setIsCreating(false);
          setSelectedId(res.data.data.id);
        }
      } else if (selectedId) {
        const res = await simulatorApi.update(selectedId, payload);
        if (res.data.success) {
          message.success('保存成功');
          loadSimulators();
        }
      }
    } catch (error: any) {
      message.error(error.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  // 删除
  const handleDelete = async (id: string) => {
    try {
      const res = await simulatorApi.delete(id);
      if (res.data.success) {
        message.success('删除成功');
        loadSimulators();
        if (selectedId === id) {
          setSelectedId(null);
          form.resetFields();
        }
      }
    } catch (error) {
      message.error('删除失败');
    }
  };

  // 导出全部
  const handleExportAll = () => {
    const exportData = simulators.map(s => ({
      name: s.name,
      description: s.description,
      system_prompt: s.system_prompt,
      model: s.model
    }));
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'simulators.json';
    a.click();
    URL.revokeObjectURL(url);
    message.success(`已导出 ${exportData.length} 个 Simulator`);
  };

  // 导出单个
  const handleExportSingle = (simulator: ManasimSimulator) => {
    const exportData = {
      name: simulator.name,
      description: simulator.description,
      system_prompt: simulator.system_prompt,
      model: simulator.model
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `simulator_${simulator.name}.json`;
    a.click();
    URL.revokeObjectURL(url);
    message.success('导出成功');
  };

  // 导入
  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      
      const items = Array.isArray(data) ? data : [data];
      
      let successCount = 0;
      let failCount = 0;
      
      for (const item of items) {
        if (!item.name || !item.system_prompt) {
          failCount++;
          continue;
        }
        try {
          await simulatorApi.create({
            name: item.name,
            description: item.description || '',
            system_prompt: item.system_prompt,
            model: item.model || 'qwen-plus'
          });
          successCount++;
        } catch {
          failCount++;
        }
      }
      
      message.success(`导入完成：成功 ${successCount} 个，失败 ${failCount} 个`);
      loadSimulators();
    } catch (error) {
      message.error('导入失败：JSON 格式错误');
    }
    
    event.target.value = '';
  };

  // 取消编辑
  const handleCancel = () => {
    setSelectedId(null);
    setIsCreating(false);
    form.resetFields();
  };

  const currentSimulator = selectedId ? simulators.find(s => s.id === selectedId) : null;

  return (
    <div style={{ padding: '24px' }}>
      <Row gutter={24}>
        {/* 左侧：列表 */}
        <Col span={8}>
          <Card
            title={
              <Space>
                <RobotOutlined />
                <span>Simulator 列表</span>
                <Tag>{simulators.length}</Tag>
              </Space>
            }
            extra={
              <Space>
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={handleCreate}
                >
                  新建
                </Button>
              </Space>
            }
            bodyStyle={{ padding: '12px' }}
          >
            {/* 搜索和工具栏 */}
            <div style={{ marginBottom: 12 }}>
              <Input
                placeholder="搜索 Simulator..."
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={e => setSearchText(e.target.value)}
                allowClear
                style={{ marginBottom: 8 }}
              />
              
              {/* 标签筛选 */}
              <Select
                mode="multiple"
                placeholder={<span><FilterOutlined /> 按标签筛选</span>}
                value={selectedTags}
                onChange={setSelectedTags}
                style={{ width: '100%', marginBottom: 8 }}
                allowClear
                options={allTags.map(tag => ({
                  label: <Tag color={getTagColor(tag)}>{tag}</Tag>,
                  value: tag
                }))}
              />
              
              <Space size={4}>
                <Button
                  size="small"
                  icon={<DownloadOutlined />}
                  onClick={handleExportAll}
                  disabled={simulators.length === 0}
                >
                  导出全部
                </Button>
                <Button size="small" icon={<UploadOutlined />}>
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
              </Space>
            </div>

            {/* 列表 */}
            <div style={{ height: 'calc(100vh - 340px)', overflow: 'auto' }}>
              {loading ? (
                <div style={{ textAlign: 'center', padding: 40 }}>
                  <Spin />
                </div>
              ) : filteredSimulators.length === 0 ? (
                <Empty description={searchText ? '无匹配结果' : '暂无 Simulator'} />
              ) : (
                filteredSimulators.map(item => {
                  const tags = item.tags || [];
                  return (
                    <Card
                      key={item.id}
                      size="small"
                      hoverable
                      style={{ 
                        marginBottom: 8,
                        border: selectedId === item.id ? '2px solid #1890ff' : '1px solid #f0f0f0',
                        backgroundColor: selectedId === item.id ? '#e6f7ff' : undefined
                      }}
                      onClick={() => handleSelect(item)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4, flexWrap: 'wrap' }}>
                            <Text strong style={{ 
                              overflow: 'hidden', 
                              textOverflow: 'ellipsis', 
                              whiteSpace: 'nowrap',
                              marginRight: 4
                            }}>
                              {item.name}
                            </Text>
                            {tags.map(tag => (
                              <Tag key={tag} color={getTagColor(tag)} style={{ fontSize: 10, margin: 0 }}>
                                {tag}
                              </Tag>
                            ))}
                          </div>
                          <Text type="secondary" style={{ 
                            fontSize: 12,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden'
                          }}>
                            {item.description || '无描述'}
                          </Text>
                          <div style={{ marginTop: 4 }}>
                            <Tag color="blue" style={{ fontSize: 10 }}>{item.model}</Tag>
                          </div>
                        </div>
                        <Space size={0} style={{ flexShrink: 0, marginLeft: 8 }}>
                          <Tooltip title="复制">
                            <Button
                              type="text"
                              size="small"
                              icon={<CopyOutlined />}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicate(item);
                              }}
                            />
                          </Tooltip>
                          <Tooltip title="导出">
                            <Button
                              type="text"
                              size="small"
                              icon={<DownloadOutlined />}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleExportSingle(item);
                              }}
                            />
                          </Tooltip>
                          <Popconfirm
                            title="确定删除此 Simulator？"
                            onConfirm={(e) => {
                              e?.stopPropagation();
                              handleDelete(item.id);
                            }}
                            onCancel={(e) => e?.stopPropagation()}
                          >
                            <Button
                              type="text"
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              onClick={(e) => e.stopPropagation()}
                            />
                          </Popconfirm>
                        </Space>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </Card>
        </Col>

        {/* 右侧：编辑面板 */}
        <Col span={16}>
          <Card
            title={
              isCreating 
                ? '新建 Simulator' 
                : currentSimulator 
                  ? `编辑: ${currentSimulator.name}`
                  : '选择 Simulator'
            }
            extra={
              (selectedId || isCreating) && (
                <Space>
                  <Button onClick={handleCancel}>取消</Button>
                  <Button 
                    type="primary" 
                    icon={<SaveOutlined />}
                    onClick={handleSave}
                    loading={saving}
                  >
                    {isCreating ? '创建' : '保存'}
                  </Button>
                </Space>
              )
            }
          >
            {!selectedId && !isCreating ? (
              <div style={{ 
                height: 'calc(100vh - 280px)', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center' 
              }}>
                <Empty 
                  description="点击左侧 Simulator 进行编辑，或点击新建"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                />
              </div>
            ) : (
              <Form
                form={form}
                layout="vertical"
                style={{ maxHeight: 'calc(100vh - 280px)', overflow: 'auto' }}
              >
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item
                      name="name"
                      label="名称"
                      rules={[{ required: true, message: '请输入名称' }]}
                    >
                      <Input placeholder="如：专业学员、新手学员、套话高手" />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="model"
                      label="使用模型"
                      rules={[{ required: true, message: '请选择模型' }]}
                    >
                      <Select options={MODEL_OPTIONS} />
                    </Form.Item>
                  </Col>
                </Row>

                <Form.Item
                  name="description"
                  label="描述"
                >
                  <Input placeholder="简要描述这个 Simulator 的特点和用途" />
                </Form.Item>

                <Form.Item
                  name="tags"
                  label="标签"
                >
                  <Select
                    mode="tags"
                    placeholder="选择或输入标签"
                    style={{ width: '100%' }}
                    tokenSeparators={[',']}
                    options={PRESET_TAGS.map(t => ({
                      label: <Tag color={t.color}>{t.label}</Tag>,
                      value: t.label
                    }))}
                  />
                </Form.Item>

                <Divider />

                <Form.Item
                  name="system_prompt"
                  label={
                    <Space>
                      <span>系统提示词</span>
                      <Text type="secondary" style={{ fontSize: 12, fontWeight: 'normal' }}>
                        可用变量: {'{{background}}'} {'{{learner_goal}}'} {'{{dialog_history}}'}
                      </Text>
                    </Space>
                  }
                  rules={[{ required: true, message: '请输入系统提示词' }]}
                >
                  <TextArea
                    rows={20}
                    placeholder="输入 Simulator 的系统提示词..."
                    style={{ fontFamily: 'Monaco, Consolas, monospace', fontSize: 13 }}
                  />
                </Form.Item>
              </Form>
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default SimulatorManagement;

