import React, { useState, useEffect } from 'react';
import {
  Modal,
  Form,
  Input,
  Button,
  Space,
  Select,
  Checkbox,
  Radio,
  Collapse,
  InputNumber,
  Divider,
  message,
  Card,
  Alert,
  Tag
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  InfoCircleOutlined
} from '@ant-design/icons';
import type { 
  EvaluationStandardConfig, 
  EvaluationSectionConfig,
  KeyMessage,
  ObjectionQA
} from '../types/scene';
import type { SectionType } from '../types/evaluation';
import { nanoid } from 'nanoid';
import { evaluationStandardApi } from '../services/api';

const { Panel } = Collapse;
const { TextArea } = Input;

interface EvaluationStandardSetupModalProps {
  visible: boolean;
  onCancel: () => void;
  onSave: (standard: EvaluationStandardConfig) => void;
  currentStandard?: EvaluationStandardConfig;
  keyMessages: KeyMessage[];      // 场景的关键信息
  objectionQA: ObjectionQA[];     // 场景的异议
}

const SECTION_TYPE_LABELS: Record<SectionType, string> = {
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

/**
 * 评估标准设置Modal
 * 用于在场景中配置独立的评估标准
 */
const EvaluationStandardSetupModal: React.FC<EvaluationStandardSetupModalProps> = ({
  visible,
  onCancel,
  onSave,
  currentStandard,
  keyMessages,
  objectionQA
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [templates, setTemplates] = useState<any[]>([]);
  const [sections, setSections] = useState<EvaluationSectionConfig[]>([]);

  // 加载可用模板
  useEffect(() => {
    if (visible) {
      console.log('📂 Modal打开，开始加载模板...');
      console.log('当前标准:', currentStandard);
      
      loadTemplates();
      
      // 如果有当前标准，初始化表单
      if (currentStandard) {
        console.log('✏️ 初始化表单，使用当前标准');
        form.setFieldsValue({
          standard_name: currentStandard.standard_name
        });
        setSections(currentStandard.sections || []);
      } else {
        console.log('🆕 新建标准，重置表单');
        form.resetFields();
        setSections([]);
      }
    }
  }, [visible, currentStandard, form]);

  const loadTemplates = async () => {
    try {
      setLoadingTemplates(true);
      const response = await evaluationStandardApi.getAllStandards();
      setTemplates(response.data.data || []);
    } catch (error) {
      console.error('加载模板失败:', error);
    } finally {
      setLoadingTemplates(false);
    }
  };

  const handleImportTemplate = async (templateId: string) => {
    console.log('📥 开始导入模板:', templateId);
    
    try {
      const response = await evaluationStandardApi.getStandardWithSections(templateId);
      const template = response.data.data;
      
      console.log('✅ 模板加载成功:', template);
      
      if (!template) {
        message.error('模板加载失败');
        return;
      }

      // 导入模板内容
      form.setFieldsValue({
        standard_name: `${template.name}（副本）`
      });
      
      // 复制环节（生成新ID）
      const importedSections: EvaluationSectionConfig[] = template.sections.map((section: any) => ({
        section_id: `sec_${nanoid(8)}`,
        section_name: section.section_name,
        section_type: section.section_type,
        section_weight: section.section_weight,
        order_index: section.order_index,
        scoring_points: section.scoring_points.map((point: any) => ({
          point_id: `pt_${nanoid(8)}`,
          point_name: point.point_name,
          point_description: point.point_description || '',
          point_weight: point.point_weight,
          order_index: point.order_index
        })),
        // 新字段初始化为空
        referenced_messages: [],
        evaluation_mode: 'individual',
        referenced_objections: []
      }));
      
      console.log(`✅ 导入了${importedSections.length}个环节:`, importedSections);
      
      setSections(importedSections);
      message.success('模板导入成功');
    } catch (error) {
      console.error('❌ 导入模板失败:', error);
      message.error('导入模板失败');
    }
  };

  const handleAddSection = () => {
    const newSection: EvaluationSectionConfig = {
      section_id: `sec_${nanoid(8)}`,
      section_name: '新环节',
      section_type: 'other',
      section_weight: 0.1,
      order_index: sections.length,
      scoring_points: [],
      referenced_messages: [],
      evaluation_mode: 'individual',
      referenced_objections: []
    };
    
    setSections([...sections, newSection]);
  };

  const handleDeleteSection = (sectionId: string) => {
    setSections(sections.filter(s => s.section_id !== sectionId));
  };

  const handleUpdateSection = (sectionId: string, updates: Partial<EvaluationSectionConfig>) => {
    setSections(sections.map(s => 
      s.section_id === sectionId ? { ...s, ...updates } : s
    ));
  };

  const handleAddScoringPoint = (sectionId: string) => {
    setSections(sections.map(s => {
      if (s.section_id === sectionId) {
        const newPoint = {
          point_id: `pt_${nanoid(8)}`,
          point_name: '新评分要点',
          point_description: '',
          point_weight: 0.1,
          order_index: s.scoring_points.length
        };
        return {
          ...s,
          scoring_points: [...s.scoring_points, newPoint]
        };
      }
      return s;
    }));
  };

  const handleDeleteScoringPoint = (sectionId: string, pointId: string) => {
    setSections(sections.map(s => {
      if (s.section_id === sectionId) {
        return {
          ...s,
          scoring_points: s.scoring_points.filter(p => p.point_id !== pointId)
        };
      }
      return s;
    }));
  };

  const handleSave = async () => {
    console.log('🔘 点击了保存按钮');
    console.log('📊 当前sections:', sections);
    console.log('📝 当前form values:', form.getFieldsValue());
    
    try {
      // 1. 验证表单字段
      console.log('1️⃣ 开始验证表单字段...');
      const values = await form.validateFields();
      console.log('✅ 表单验证通过:', values);
      
      // 2. 检查是否有环节
      console.log('2️⃣ 检查环节数量:', sections.length);
      if (sections.length === 0) {
        message.error('请至少添加一个评估环节');
        return;
      }
      
      // 3. 验证环节权重总和
      const totalSectionWeight = sections.reduce((sum, s) => sum + s.section_weight, 0);
      console.log('3️⃣ 环节权重总和:', totalSectionWeight);
      if (Math.abs(totalSectionWeight - 1) > 0.01) {
        message.error(`环节权重总和必须为100%，当前为${(totalSectionWeight * 100).toFixed(1)}%`);
        return;
      }
      
      // 4. 验证每个环节的评分要点
      console.log('4️⃣ 开始验证评分要点...');
      for (const section of sections) {
        console.log(`   检查环节: ${section.section_name}, 评分要点数量: ${section.scoring_points?.length || 0}`);
        
        // 检查是否有评分要点
        if (!section.scoring_points || section.scoring_points.length === 0) {
          const errorMsg = `环节"${section.section_name}"至少需要一个评分要点`;
          console.error('❌ 验证失败:', errorMsg);
          message.error(errorMsg);
          alert(errorMsg); // 强制显示
          return;
        }
        
        // 验证评分要点权重总和
        const totalPointWeight = section.scoring_points.reduce((sum, p) => sum + p.point_weight, 0);
        console.log(`   环节"${section.section_name}"评分要点权重总和: ${totalPointWeight}`);
        
        if (Math.abs(totalPointWeight - 1) > 0.01) {
          const errorMsg = `环节"${section.section_name}"的评分要点权重总和必须为100%，当前为${(totalPointWeight * 100).toFixed(1)}%`;
          console.error('❌ 验证失败:', errorMsg);
          message.error(errorMsg);
          alert(errorMsg); // 强制显示
          return;
        }
      }
      
      // 5. 构建评估标准配置
      console.log('5️⃣ 构建评估标准配置...');
      const standardConfig: EvaluationStandardConfig = {
        standard_id: currentStandard?.standard_id || `std_${nanoid(8)}`,
        standard_name: values.standard_name,
        sections: sections
      };
      
      console.log('💾 即将保存评估标准:', JSON.stringify(standardConfig, null, 2));
      
      // 6. 调用父组件的保存回调
      console.log('6️⃣ 调用onSave回调...');
      onSave(standardConfig);
      console.log('✅ onSave调用成功');
      
      message.success('评估标准设置成功');
      console.log('✅ 保存流程完成');
    } catch (error: any) {
      console.error('❌ 保存失败:', error);
      console.error('错误详情:', error.message, error.stack);
      
      if (error.errorFields) {
        console.error('表单验证错误:', error.errorFields);
        message.error('请填写所有必填字段');
      } else {
        message.error(error.message || '保存失败，请检查所有字段');
      }
    }
  };

  return (
    <Modal
      title="设置评估标准"
      open={visible}
      onCancel={onCancel}
      onOk={handleSave}
      width={900}
      okText="保存"
      cancelText="取消"
      confirmLoading={loading}
      zIndex={1100}
    >
      <Space direction="vertical" style={{ width: '100%' }} size="large">
        {/* 从模板导入 */}
        <Card size="small" title="从模板导入">
          <Space>
            <Select
              placeholder="选择评估标准模板"
              style={{ width: 300 }}
              loading={loadingTemplates}
              onChange={handleImportTemplate}
              options={templates.map(t => ({
                label: t.name,
                value: t.id
              }))}
            />
            <Alert 
              message="导入模板后可以自由修改，不影响原模板" 
              type="info" 
              showIcon 
              icon={<InfoCircleOutlined />}
            />
          </Space>
        </Card>

        {/* 评估标准名称 */}
        <Form form={form} layout="vertical">
          <Form.Item
            label="评估标准名称"
            name="standard_name"
            rules={[{ required: true, message: '请输入评估标准名称' }]}
          >
            <Input placeholder="例如：医药销售评估标准V3" />
          </Form.Item>
        </Form>

        {/* 环节列表 */}
        <Card 
          size="small" 
          title="评估环节" 
          extra={
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={handleAddSection}>
              添加环节
            </Button>
          }
        >
          {sections.length === 0 ? (
            <Alert message="还没有评估环节，请添加或从模板导入" type="warning" />
          ) : (
            <Collapse>
              {sections.map((section, index) => (
                <Panel
                  key={section.section_id}
                  header={
                    <Space>
                      <span>{section.section_name}</span>
                      <Tag color="blue">{SECTION_TYPE_LABELS[section.section_type]}</Tag>
                      <Tag>权重: {(section.section_weight * 100).toFixed(0)}%</Tag>
                    </Space>
                  }
                  extra={
                    <DeleteOutlined
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSection(section.section_id);
                      }}
                      style={{ color: '#ff4d4f' }}
                    />
                  }
                >
                  <Space direction="vertical" style={{ width: '100%' }}>
                    {/* 环节基本信息 */}
                    <Input
                      placeholder="环节名称"
                      value={section.section_name}
                      onChange={(e) => handleUpdateSection(section.section_id, { section_name: e.target.value })}
                    />
                    
                    <Space>
                      <Select
                        value={section.section_type}
                        onChange={(value) => handleUpdateSection(section.section_id, { section_type: value })}
                        style={{ width: 150 }}
                      >
                        {Object.entries(SECTION_TYPE_LABELS).map(([key, label]) => (
                          <Select.Option key={key} value={key}>{label}</Select.Option>
                        ))}
                      </Select>
                      
                      <InputNumber
                        min={0}
                        max={1}
                        step={0.05}
                        value={section.section_weight}
                        onChange={(value) => handleUpdateSection(section.section_id, { section_weight: value || 0 })}
                        formatter={value => `${(Number(value) * 100).toFixed(0)}%`}
                        parser={value => Number(value?.replace('%', '')) / 100}
                        style={{ width: 100 }}
                      />
                    </Space>

                    {/* 信息传递环节 - 特殊配置 (经典版: info_delivery, H版: issue_framing, option_offering) */}
                    {['info_delivery', 'issue_framing', 'option_offering'].includes(section.section_type) && (
                      <Card 
                        size="small" 
                        title={['issue_framing', 'option_offering'].includes(section.section_type) 
                          ? `${SECTION_TYPE_LABELS[section.section_type]}配置（关联核心诉求）` 
                          : '信息传递配置'
                        } 
                        style={{ background: ['issue_framing', 'option_offering'].includes(section.section_type) ? '#fff7e6' : '#f6ffed' }}
                      >
                        <Space direction="vertical" style={{ width: '100%' }}>
                          <div>
                            <div style={{ marginBottom: 8, fontWeight: 500 }}>
                              引用的{['issue_framing', 'option_offering'].includes(section.section_type) ? '核心诉求' : '关键信息'}：
                            </div>
                            <Checkbox.Group
                              value={section.referenced_messages || []}
                              onChange={(values) => handleUpdateSection(section.section_id, { referenced_messages: values as string[] })}
                            >
                              <Space direction="vertical">
                                {keyMessages.map(msg => (
                                  <Checkbox key={msg.id} value={msg.id}>
                                    {msg.content.substring(0, 50)}...
                                  </Checkbox>
                                ))}
                              </Space>
                            </Checkbox.Group>
                          </div>
                          
                          <div>
                            <div style={{ marginBottom: 8, fontWeight: 500 }}>评估方式：</div>
                            <Radio.Group
                              value={section.evaluation_mode || 'individual'}
                              onChange={(e) => handleUpdateSection(section.section_id, { evaluation_mode: e.target.value })}
                            >
                              <Space direction="vertical">
                                <Radio value="individual">
                                  对练习者提及的**每条**{['issue_framing', 'option_offering'].includes(section.section_type) ? '核心诉求' : '关键信息'}，**逐条**使用下列评估标准评估
                                </Radio>
                                <Radio value="overall">
                                  对练习中提及**所有**{['issue_framing', 'option_offering'].includes(section.section_type) ? '核心诉求' : '关键信息'}，**整体**使用下列评估标准评估
                                </Radio>
                              </Space>
                            </Radio.Group>
                          </div>
                        </Space>
                      </Card>
                    )}

                    {/* 异议处理环节 - 特殊配置 (经典版: objection_handling, H版: boundary_escalation) */}
                    {['objection_handling', 'boundary_escalation'].includes(section.section_type) && (
                      <Card 
                        size="small" 
                        title={section.section_type === 'boundary_escalation' 
                          ? '边界管理配置（关联升级话术）' 
                          : '异议处理配置'
                        } 
                        style={{ background: '#fff7e6' }}
                      >
                        <div>
                          <div style={{ marginBottom: 8, fontWeight: 500 }}>
                            引用的{section.section_type === 'boundary_escalation' ? '升级话术' : '异议'}：
                          </div>
                          <Checkbox.Group
                            value={section.referenced_objections || []}
                            onChange={(values) => handleUpdateSection(section.section_id, { referenced_objections: values as string[] })}
                          >
                            <Space direction="vertical">
                              {objectionQA.map(obj => (
                                <Checkbox key={obj.id} value={obj.id}>
                                  {obj.question.substring(0, 50)}...
                                </Checkbox>
                              ))}
                            </Space>
                          </Checkbox.Group>
                        </div>
                      </Card>
                    )}

                    {/* 评分要点 */}
                    <Divider style={{ margin: '12px 0' }}>评分要点</Divider>
                    
                    {section.scoring_points.map((point, pointIndex) => (
                      <Card key={point.point_id} size="small" style={{ marginBottom: 8 }}>
                        <Space direction="vertical" style={{ width: '100%' }}>
                          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                            <Input
                              placeholder="要点名称"
                              value={point.point_name}
                              onChange={(e) => {
                                const newPoints = [...section.scoring_points];
                                newPoints[pointIndex] = { ...point, point_name: e.target.value };
                                handleUpdateSection(section.section_id, { scoring_points: newPoints });
                              }}
                              style={{ width: 200 }}
                            />
                            
                            <InputNumber
                              min={0}
                              max={1}
                              step={0.05}
                              value={point.point_weight}
                              onChange={(value) => {
                                const newPoints = [...section.scoring_points];
                                newPoints[pointIndex] = { ...point, point_weight: value || 0 };
                                handleUpdateSection(section.section_id, { scoring_points: newPoints });
                              }}
                              formatter={value => `${(Number(value) * 100).toFixed(0)}%`}
                              parser={value => Number(value?.replace('%', '')) / 100}
                              style={{ width: 100 }}
                            />
                            
                            <Button
                              type="text"
                              danger
                              size="small"
                              icon={<DeleteOutlined />}
                              onClick={() => handleDeleteScoringPoint(section.section_id, point.point_id)}
                            />
                          </Space>
                          
                          <TextArea
                            placeholder="评分细则"
                            value={point.point_description}
                            onChange={(e) => {
                              const newPoints = [...section.scoring_points];
                              newPoints[pointIndex] = { ...point, point_description: e.target.value };
                              handleUpdateSection(section.section_id, { scoring_points: newPoints });
                            }}
                            autoSize={{ minRows: 2, maxRows: 6 }}
                          />
                        </Space>
                      </Card>
                    ))}
                    
                    <Button
                      type="dashed"
                      onClick={() => handleAddScoringPoint(section.section_id)}
                      block
                      size="small"
                      icon={<PlusOutlined />}
                    >
                      添加评分要点
                    </Button>
                  </Space>
                </Panel>
              ))}
            </Collapse>
          )}
        </Card>
      </Space>
    </Modal>
  );
};

export default EvaluationStandardSetupModal;

