import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Tag,
  message,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Collapse,
  Alert,
  Progress,
  Typography,
  Tooltip,
  Popconfirm,
  Row,
  Col,
  Divider
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  MinusCircleOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { evaluationStandardApi } from '../services/api';
import type {
  EvaluationStandardWithSections,
  EvaluationSection,
  EvaluationScoringPoint,
  SectionType,
  SECTION_TYPE_LABELS,
  SECTION_TYPE_COLORS
} from '../types/evaluation';

const { Title, Text } = Typography;
const { TextArea } = Input;
const { Panel } = Collapse;
const { Option } = Select;

// 导入类型映射
const SECTION_TYPE_LABELS_MAP: Record<SectionType, string> = {
  // 经典版
  opening: '开场',
  probing: '探询',
  info_delivery: '信息传递',
  objection_handling: '异议处理',
  closing: '收尾',
  other: '其他',
  // H版
  emotional_containment: '情绪承接',
  issue_framing: '事实对齐',
  option_offering: '选项呈现',
  boundary_escalation: '边界管理',
  closure_documentation: '结束记录'
};

const SECTION_TYPE_COLORS_MAP: Record<SectionType, string> = {
  // 经典版
  opening: '#1890ff',
  probing: '#52c41a',
  info_delivery: '#faad14',
  objection_handling: '#ff7875',
  closing: '#722ed1',
  other: '#8c8c8c',
  // H版
  emotional_containment: '#ff4d4f',
  issue_framing: '#fa8c16',
  option_offering: '#52c41a',
  boundary_escalation: '#722ed1',
  closure_documentation: '#8c8c8c'
};

const EvaluationStandardManagement: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [standard, setStandard] = useState<EvaluationStandardWithSections | null>(null);
  const [allStandards, setAllStandards] = useState<any[]>([]);
  const [selectedStandardId, setSelectedStandardId] = useState<string>('');
  const [sectionModalVisible, setSectionModalVisible] = useState(false);
  const [pointModalVisible, setPointModalVisible] = useState(false);
  const [standardModalVisible, setStandardModalVisible] = useState(false);
  const [currentSection, setCurrentSection] = useState<EvaluationSection | null>(null);
  const [currentPoint, setCurrentPoint] = useState<EvaluationScoringPoint | null>(null);
  const [currentSectionIdForPoint, setCurrentSectionIdForPoint] = useState<string>('');
  const [currentStandard, setCurrentStandard] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sectionForm] = Form.useForm();
  const [pointForm] = Form.useForm();
  const [standardForm] = Form.useForm();

  // 加载所有评估标准列表
  const loadAllStandards = async () => {
    try {
      const response = await evaluationStandardApi.getAllStandards();
      const standards = response.data?.data || response.data || [];
      setAllStandards(standards);
      
      // 默认选择激活的标准
      const activeStandard = standards.find((s: any) => s.is_active);
      if (activeStandard) {
        setSelectedStandardId(activeStandard.id);
      } else if (standards.length > 0) {
        setSelectedStandardId(standards[0].id);
      }
    } catch (error) {
      console.error('加载评估标准列表失败:', error);
      message.error('加载评估标准列表失败');
    }
  };

  // 加载指定评估标准的详情
  const loadStandard = async (standardId: string) => {
    if (!standardId) return;
    
    try {
      setLoading(true);
      // 获取完整标准（含环节和要点）
      const response = await evaluationStandardApi.getStandardWithSections(standardId);
      const data = response.data?.data || response.data;
      setStandard(data);
    } catch (error) {
      console.error('加载评估标准失败:', error);
      message.error('加载评估标准失败');
    } finally {
      setLoading(false);
    }
  };

  // 初始化：加载所有标准
  useEffect(() => {
    loadAllStandards();
  }, []);

  // 当选择的标准变化时，加载详情
  useEffect(() => {
    if (selectedStandardId) {
      loadStandard(selectedStandardId);
    }
  }, [selectedStandardId]);

  // ==================== 权重计算 ====================

  // 计算环节权重总和
  const calculateSectionWeightTotal = (): number => {
    if (!standard || !standard.sections) return 0;
    return standard.sections.reduce((sum, section) => sum + section.section_weight, 0);
  };

  // 计算要点权重总和（针对特定环节）
  const calculatePointWeightTotal = (sectionId: string): number => {
    const section = standard?.sections.find(s => s.id === sectionId);
    if (!section || !section.scoring_points) return 0;
    return section.scoring_points.reduce((sum, point) => sum + point.point_weight, 0);
  };

  // 权重转换：小数 -> 百分比
  const weightToPercentage = (weight: number): number => {
    return Math.round(weight * 100);
  };

  // 权重转换：百分比 -> 小数
  const percentageToWeight = (percentage: number): number => {
    return percentage / 100;
  };

  // 检查环节权重是否有效
  const isSectionWeightValid = (): boolean => {
    const total = calculateSectionWeightTotal();
    return Math.abs(total - 1.0) < 0.001;
  };

  // 检查要点权重是否有效（针对特定环节）
  const isPointWeightValid = (sectionId: string): boolean => {
    const total = calculatePointWeightTotal(sectionId);
    return Math.abs(total - 1.0) < 0.001;
  };

  // ==================== 环节管理 ====================

  // 打开添加环节弹窗
  const handleAddSection = () => {
    setCurrentSection(null);
    sectionForm.resetFields();
    setSectionModalVisible(true);
  };

  // 打开编辑环节弹窗
  const handleEditSection = (section: EvaluationSection) => {
    setCurrentSection(section);
    sectionForm.setFieldsValue({
      section_name: section.section_name,
      section_type: section.section_type,
      section_weight: weightToPercentage(section.section_weight)
    });
    setSectionModalVisible(true);
  };

  // 删除环节
  const handleDeleteSection = async (sectionId: string) => {
    try {
      await evaluationStandardApi.deleteSection(sectionId);
      message.success('删除环节成功');
      loadStandard(selectedStandardId);
    } catch (error) {
      console.error('删除环节失败:', error);
      message.error('删除环节失败');
    }
  };

  // 提交环节表单
  const handleSubmitSection = async () => {
    try {
      const values = await sectionForm.validateFields();
      
      if (!standard) {
        message.error('评估标准未加载');
        return;
      }

      setSubmitting(true);

      const data = {
        section_name: values.section_name,
        section_type: values.section_type,
        section_weight: percentageToWeight(values.section_weight),
        order_index: currentSection ? currentSection.order_index : (standard.sections?.length || 0)
      };

      if (currentSection) {
        // 编辑模式
        await evaluationStandardApi.updateSection(currentSection.id, data);
        message.success('更新环节成功');
      } else {
        // 添加模式
        await evaluationStandardApi.createSection(standard.id, data);
        message.success('添加环节成功');
      }

      setSectionModalVisible(false);
      sectionForm.resetFields();
      loadStandard(selectedStandardId);
    } catch (error: any) {
      console.error('提交环节失败:', error);
      if (error.response?.data?.message) {
        message.error(error.response.data.message);
      } else if (error.errorFields) {
        message.error('请检查表单填写');
      } else {
        message.error('操作失败');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ==================== 要点管理 ====================

  // 打开添加要点弹窗
  const handleAddPoint = (sectionId: string) => {
    setCurrentPoint(null);
    setCurrentSectionIdForPoint(sectionId);
    pointForm.resetFields();
    setPointModalVisible(true);
  };

  // 打开编辑要点弹窗
  const handleEditPoint = (point: EvaluationScoringPoint, sectionId: string) => {
    setCurrentPoint(point);
    setCurrentSectionIdForPoint(sectionId);
    pointForm.setFieldsValue({
      point_name: point.point_name,
      point_description: point.point_description,
      point_weight: weightToPercentage(point.point_weight)
    });
    setPointModalVisible(true);
  };

  // 删除要点
  const handleDeletePoint = async (pointId: string) => {
    try {
      await evaluationStandardApi.deleteScoringPoint(pointId);
      message.success('删除要点成功');
      loadStandard(selectedStandardId);
    } catch (error) {
      console.error('删除要点失败:', error);
      message.error('删除要点失败');
    }
  };

  // 提交要点表单
  const handleSubmitPoint = async () => {
    try {
      const values = await pointForm.validateFields();

      setSubmitting(true);

      const section = standard?.sections.find(s => s.id === currentSectionIdForPoint);
      const data = {
        point_name: values.point_name,
        point_description: values.point_description || '',
        point_weight: percentageToWeight(values.point_weight),
        order_index: currentPoint ? currentPoint.order_index : (section?.scoring_points?.length || 0)
      };

      if (currentPoint) {
        // 编辑模式
        await evaluationStandardApi.updateScoringPoint(currentPoint.id, data);
        message.success('更新要点成功');
      } else {
        // 添加模式
        await evaluationStandardApi.createScoringPoint(currentSectionIdForPoint, data);
        message.success('添加要点成功');
      }

      setPointModalVisible(false);
      pointForm.resetFields();
      loadStandard(selectedStandardId);
    } catch (error: any) {
      console.error('提交要点失败:', error);
      if (error.response?.data?.message) {
        message.error(error.response.data.message);
      } else if (error.errorFields) {
        message.error('请检查表单填写');
      } else {
        message.error('操作失败');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ==================== 评估标准本身的CRUD操作 ====================

  // 打开创建标准弹窗
  const handleCreateStandard = () => {
    setCurrentStandard(null);
    standardForm.resetFields();
    setStandardModalVisible(true);
  };

  // 打开编辑标准弹窗
  const handleEditStandard = () => {
    if (!standard) return;
    setCurrentStandard(standard);
    standardForm.setFieldsValue({
      name: standard.name,
      description: standard.description
    });
    setStandardModalVisible(true);
  };

  // 提交标准（创建或更新）
  const handleSubmitStandard = async () => {
    try {
      await standardForm.validateFields();
      setSubmitting(true);

      const values = standardForm.getFieldsValue();

      if (currentStandard) {
        // 编辑模式
        await evaluationStandardApi.updateStandard(currentStandard.id, values);
        message.success('更新评估标准成功');
      } else {
        // 创建模式
        await evaluationStandardApi.createStandard(values);
        message.success('创建评估标准成功');
      }

      setStandardModalVisible(false);
      standardForm.resetFields();
      await loadAllStandards();
    } catch (error: any) {
      console.error('提交评估标准失败:', error);
      if (error.response?.data?.error?.message) {
        message.error(error.response.data.error.message);
      } else if (error.errorFields) {
        message.error('请检查表单填写');
      } else {
        message.error('操作失败');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // 删除标准
  const handleDeleteStandard = async () => {
    if (!selectedStandardId) return;

    try {
      await evaluationStandardApi.deleteStandard(selectedStandardId);
      message.success('删除评估标准成功');
      setStandard(null);
      setSelectedStandardId('');
      await loadAllStandards();
    } catch (error: any) {
      console.error('删除评估标准失败:', error);
      if (error.response?.data?.error?.message) {
        message.error(error.response.data.error.message);
      } else {
        message.error('删除失败');
      }
    }
  };

  // 激活标准
  const handleActivateStandard = async (standardId: string) => {
    try {
      await evaluationStandardApi.activateStandard(standardId);
      message.success('激活评估标准成功');
      await loadAllStandards();
      if (selectedStandardId) {
        await loadStandard(selectedStandardId);
      }
    } catch (error: any) {
      console.error('激活评估标准失败:', error);
      if (error.response?.data?.error?.message) {
        message.error(error.response.data.error.message);
      } else {
        message.error('激活失败');
      }
    }
  };

  // ==================== 要点表格列定义 ====================

  const pointColumns: ColumnsType<EvaluationScoringPoint> = [
    {
      title: '序号',
      dataIndex: 'order_index',
      key: 'order_index',
      width: 80,
      render: (_text: any, _record: EvaluationScoringPoint, index: number) => index + 1
    },
    {
      title: '要点名称',
      dataIndex: 'point_name',
      key: 'point_name',
      width: 200,
      render: (text: string) => <Text strong>{text}</Text>
    },
    {
      title: '要点描述',
      dataIndex: 'point_description',
      key: 'point_description',
      ellipsis: true
    },
    {
      title: '权重',
      dataIndex: 'point_weight',
      key: 'point_weight',
      width: 100,
      render: (weight: number) => (
        <Tag color="blue">{weightToPercentage(weight)}%</Tag>
      )
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      render: (_text: any, record: EvaluationScoringPoint) => (
        <Space>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => handleEditPoint(record, currentSectionIdForPoint)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确认删除"
            description={`确定要删除要点"${record.point_name}"吗？`}
            onConfirm={() => handleDeletePoint(record.id)}
            okText="确定"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  // ==================== 渲染 ====================

  // 环节权重总和
  const sectionWeightTotal = calculateSectionWeightTotal();
  const sectionWeightPercentage = weightToPercentage(sectionWeightTotal);
  const sectionWeightValid = isSectionWeightValid();

  return (
    <div>
      <Card>
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          {/* 标题和基本信息 */}
          <div>
            <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
              <Col>
                <Title level={3} style={{ margin: 0 }}>评估标准管理（新版）</Title>
              </Col>
              <Col>
                <Space>
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={handleCreateStandard}
                  >
                    新建评估标准
                  </Button>
                </Space>
              </Col>
            </Row>
            
            {/* 选择评估标准 */}
            <div style={{ marginBottom: 16 }}>
              <Row align="middle" gutter={16}>
                <Col>
                  <Text strong>选择评估标准：</Text>
                </Col>
                <Col flex="auto">
                  <Select
                    style={{ width: '100%', maxWidth: 400 }}
                    value={selectedStandardId}
                    onChange={setSelectedStandardId}
                    loading={allStandards.length === 0}
                    placeholder="请选择评估标准"
                  >
                    {allStandards.map(std => (
                      <Option key={std.id} value={std.id}>
                        {std.name} {std.is_active && <Tag color="green">激活</Tag>}
                      </Option>
                    ))}
                  </Select>
                </Col>
                {selectedStandardId && (
                  <Col>
                    <Space>
                      <Button
                        icon={<EditOutlined />}
                        onClick={handleEditStandard}
                      >
                        编辑标准
                      </Button>
                      {!allStandards.find(s => s.id === selectedStandardId)?.is_active && (
                        <Button
                          icon={<CheckCircleOutlined />}
                          onClick={() => handleActivateStandard(selectedStandardId)}
                        >
                          激活此标准
                        </Button>
                      )}
                      <Popconfirm
                        title="确认删除"
                        description="删除标准将同时删除其下所有环节和评分要点，此操作不可恢复！"
                        onConfirm={handleDeleteStandard}
                        okText="确定删除"
                        cancelText="取消"
                        okButtonProps={{ danger: true }}
                      >
                        <Button danger icon={<DeleteOutlined />}>
                          删除标准
                        </Button>
                      </Popconfirm>
                    </Space>
                  </Col>
                )}
              </Row>
            </div>

            {standard && (
              <Space direction="vertical" size="small">
                <Text type="secondary">
                  <strong>标准名称：</strong>{standard.name}
                </Text>
                {standard.description && (
                  <Text type="secondary">
                    <strong>标准描述：</strong>{standard.description}
                  </Text>
                )}
              </Space>
            )}
          </div>

          {/* 环节权重总和提示 */}
          <Alert
            message={
              <Space direction="vertical" style={{ width: '100%' }}>
                <Space>
                  <Text>环节权重总和：</Text>
                  <Text strong style={{ fontSize: 16 }}>
                    {sectionWeightPercentage}%
                  </Text>
                  {sectionWeightValid ? (
                    <Tag icon={<CheckCircleOutlined />} color="success">
                      权重校验通过
                    </Tag>
                  ) : (
                    <Tag icon={<ExclamationCircleOutlined />} color="error">
                      权重必须等于100%
                    </Tag>
                  )}
                </Space>
                <Progress
                  percent={sectionWeightPercentage}
                  status={
                    sectionWeightValid
                      ? 'success'
                      : sectionWeightPercentage > 100
                      ? 'exception'
                      : 'active'
                  }
                  strokeColor={
                    sectionWeightValid
                      ? '#52c41a'
                      : sectionWeightPercentage > 100
                      ? '#ff4d4f'
                      : '#1890ff'
                  }
                  showInfo={false}
                />
              </Space>
            }
            type={sectionWeightValid ? 'success' : 'warning'}
            showIcon
          />

          {/* 添加环节按钮 */}
          <div>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAddSection}>
              添加环节
            </Button>
          </div>

          {/* 环节列表（折叠面板） */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40 }}>
              <Text>加载中...</Text>
            </div>
          ) : standard && standard.sections && standard.sections.length > 0 ? (
            <Collapse accordion>
              {standard.sections.map((section, index) => {
                const pointWeightTotal = calculatePointWeightTotal(section.id);
                const pointWeightPercentage = weightToPercentage(pointWeightTotal);
                const pointWeightValid = isPointWeightValid(section.id);

                return (
                  <Panel
                    key={section.id}
                    header={
                      <Space>
                        <Text strong>{index + 1}.</Text>
                        <Tag color={SECTION_TYPE_COLORS_MAP[section.section_type]}>
                          {SECTION_TYPE_LABELS_MAP[section.section_type]}
                        </Tag>
                        <Text strong>{section.section_name}</Text>
                        <Tag color="blue">
                          权重: {weightToPercentage(section.section_weight)}%
                        </Tag>
                        <Tag color="cyan">
                          {section.scoring_points?.length || 0} 个要点
                        </Tag>
                        {!pointWeightValid && (
                          <Tag color="error" icon={<ExclamationCircleOutlined />}>
                            要点权重不合规
                          </Tag>
                        )}
                      </Space>
                    }
                    extra={
                      <Space onClick={(e) => e.stopPropagation()}>
                        <Button
                          type="link"
                          icon={<EditOutlined />}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditSection(section);
                          }}
                        >
                          编辑
                        </Button>
                        <Popconfirm
                          title="确认删除"
                          description={`确定要删除环节"${section.section_name}"吗？将同时删除该环节下的所有要点。`}
                          onConfirm={() => handleDeleteSection(section.id)}
                          okText="确定"
                          cancelText="取消"
                          okButtonProps={{ danger: true }}
                        >
                          <Button
                            type="link"
                            danger
                            icon={<DeleteOutlined />}
                            onClick={(e) => e.stopPropagation()}
                          >
                            删除
                          </Button>
                        </Popconfirm>
                      </Space>
                    }
                  >
                    {/* 要点权重提示 */}
                    <Alert
                      message={
                        <Space>
                          <Text>要点权重总和：</Text>
                          <Text strong>{pointWeightPercentage}%</Text>
                          {pointWeightValid ? (
                            <Tag icon={<CheckCircleOutlined />} color="success">
                              权重校验通过
                            </Tag>
                          ) : (
                            <Tag icon={<ExclamationCircleOutlined />} color="error">
                              权重必须等于100%
                            </Tag>
                          )}
                        </Space>
                      }
                      type={pointWeightValid ? 'success' : 'warning'}
                      showIcon
                      style={{ marginBottom: 16 }}
                    />

                    {/* 添加要点按钮 */}
                    <div style={{ marginBottom: 16 }}>
                      <Button
                        type="dashed"
                        icon={<PlusOutlined />}
                        onClick={() => {
                          setCurrentSectionIdForPoint(section.id);
                          handleAddPoint(section.id);
                        }}
                      >
                        添加评分要点
                      </Button>
                    </div>

                    {/* 要点列表表格 */}
                    <Table
                      columns={pointColumns}
                      dataSource={section.scoring_points || []}
                      rowKey="id"
                      pagination={false}
                      size="small"
                      bordered
                      locale={{ emptyText: '暂无评分要点' }}
                    />
                  </Panel>
                );
              })}
            </Collapse>
          ) : (
            <div style={{ textAlign: 'center', padding: 40 }}>
              <Text type="secondary">暂无环节，请添加</Text>
            </div>
          )}
        </Space>
      </Card>

      {/* 添加/编辑环节弹窗 */}
      <Modal
        title={currentSection ? '编辑环节' : '添加环节'}
        open={sectionModalVisible}
        onCancel={() => {
          setSectionModalVisible(false);
          sectionForm.resetFields();
        }}
        width={600}
        footer={[
          <Button
            key="cancel"
            onClick={() => {
              setSectionModalVisible(false);
              sectionForm.resetFields();
            }}
          >
            取消
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={submitting}
            onClick={handleSubmitSection}
          >
            保存
          </Button>
        ]}
      >
        <Form form={sectionForm} layout="vertical" autoComplete="off">
          {/* 环节名称 */}
          <Form.Item
            name="section_name"
            label="环节名称"
            rules={[
              { required: true, message: '请输入环节名称' },
              { max: 50, message: '环节名称不能超过50个字符' }
            ]}
          >
            <Input placeholder="如：产品介绍" />
          </Form.Item>

          {/* 环节类型 */}
          <Form.Item
            name="section_type"
            label="环节类型"
            rules={[{ required: true, message: '请选择环节类型' }]}
          >
            <Select placeholder="请选择环节类型">
              {(Object.keys(SECTION_TYPE_LABELS_MAP) as SectionType[]).map((type) => (
                <Option key={type} value={type}>
                  <Tag color={SECTION_TYPE_COLORS_MAP[type]}>
                    {SECTION_TYPE_LABELS_MAP[type]}
                  </Tag>
                </Option>
              ))}
            </Select>
          </Form.Item>

          {/* 权重 */}
          <Form.Item
            name="section_weight"
            label="权重（%）"
            rules={[
              { required: true, message: '请输入权重' },
              { type: 'number', min: 0, max: 100, message: '权重必须在0-100之间' }
            ]}
            extra="输入百分比数值，如 20 表示 20%"
          >
            <InputNumber
              style={{ width: '100%' }}
              placeholder="如：20"
              min={0}
              max={100}
              precision={0}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 添加/编辑要点弹窗 */}
      <Modal
        title={currentPoint ? '编辑评分要点' : '添加评分要点'}
        open={pointModalVisible}
        onCancel={() => {
          setPointModalVisible(false);
          pointForm.resetFields();
        }}
        width={700}
        footer={[
          <Button
            key="cancel"
            onClick={() => {
              setPointModalVisible(false);
              pointForm.resetFields();
            }}
          >
            取消
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={submitting}
            onClick={handleSubmitPoint}
          >
            保存
          </Button>
        ]}
      >
        <Form form={pointForm} layout="vertical" autoComplete="off">
          {/* 要点名称 */}
          <Form.Item
            name="point_name"
            label="要点名称"
            rules={[
              { required: true, message: '请输入要点名称' },
              { max: 100, message: '要点名称不能超过100个字符' }
            ]}
          >
            <Input placeholder="如：准确传递产品核心价值" />
          </Form.Item>

          {/* 要点描述 */}
          <Form.Item
            name="point_description"
            label="要点描述（评分细则）"
            rules={[{ max: 500, message: '要点描述不能超过500个字符' }]}
          >
            <TextArea
              rows={4}
              placeholder="描述该评分要点的具体评分标准"
              showCount
              maxLength={500}
            />
          </Form.Item>

          {/* 权重 */}
          <Form.Item
            name="point_weight"
            label="权重（%）"
            rules={[
              { required: true, message: '请输入权重' },
              { type: 'number', min: 0, max: 100, message: '权重必须在0-100之间' }
            ]}
            extra="输入百分比数值，如 50 表示 50%"
          >
            <InputNumber
              style={{ width: '100%' }}
              placeholder="如：50"
              min={0}
              max={100}
              precision={0}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 添加/编辑评估标准弹窗 */}
      <Modal
        title={currentStandard ? '编辑评估标准' : '新建评估标准'}
        open={standardModalVisible}
        onCancel={() => {
          setStandardModalVisible(false);
          standardForm.resetFields();
        }}
        width={600}
        footer={[
          <Button
            key="cancel"
            onClick={() => {
              setStandardModalVisible(false);
              standardForm.resetFields();
            }}
          >
            取消
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={submitting}
            onClick={handleSubmitStandard}
          >
            保存
          </Button>
        ]}
      >
        <Form form={standardForm} layout="vertical" autoComplete="off">
          {/* 标准名称 */}
          <Form.Item
            name="name"
            label="标准名称"
            rules={[{ required: true, message: '请输入标准名称' }]}
          >
            <Input placeholder="如：销售对话评估标准 V3" />
          </Form.Item>

          {/* 标准描述 */}
          <Form.Item
            name="description"
            label="标准描述"
          >
            <TextArea
              rows={4}
              placeholder="描述该评估标准的用途和特点..."
            />
          </Form.Item>

          {!currentStandard && (
            <Form.Item
              name="is_active"
              label="是否激活"
              valuePropName="checked"
              extra="创建后立即激活此标准（将停用其他标准）"
            >
              <Input type="checkbox" />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default EvaluationStandardManagement;
