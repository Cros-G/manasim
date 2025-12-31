import React, { useState } from 'react';
import { Modal, Form, Input, Select, message, Tag } from 'antd';
import { testScenarioApi } from '../services/api';
import { PREDEFINED_TAGS } from '../types/testScenario';

const { TextArea } = Input;

interface SaveScenarioModalProps {
  visible: boolean;
  conversationId: string;
  conversationName: string;
  uiState: {
    can_evaluate: boolean;
    conversation_ending_triggered: boolean;
    show_conversation_ending: boolean;
    input_disabled: boolean;
  };
  onClose: () => void;
  onSuccess: () => void;
}

const SaveScenarioModal: React.FC<SaveScenarioModalProps> = ({
  visible,
  conversationId,
  conversationName,
  uiState,
  onClose,
  onSuccess
}) => {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);

      await testScenarioApi.createScenario({
        conversation_id: conversationId,
        name: values.name,
        description: values.description,
        tags: values.tags || [],
        ui_state: uiState
      });

      message.success('残局保存成功');
      form.resetFields();
      onSuccess();
      onClose();
    } catch (error: any) {
      console.error('保存残局失败:', error);
      if (error.errorFields) {
        // 表单验证错误，不显示message
        return;
      }
      message.error(error.response?.data?.message || '保存残局失败');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    form.resetFields();
    onClose();
  };

  return (
    <Modal
      title="保存为残局"
      open={visible}
      onOk={handleSubmit}
      onCancel={handleCancel}
      confirmLoading={saving}
      width={600}
      okText="保存"
      cancelText="取消"
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          name: conversationName
        }}
      >
        <Form.Item
          label="残局名称"
          name="name"
          rules={[
            { required: true, message: '请输入残局名称' },
            { max: 100, message: '名称不能超过100个字符' }
          ]}
        >
          <Input
            placeholder="为这个对话场景起个名字"
            showCount
            maxLength={100}
          />
        </Form.Item>

        <Form.Item
          label="残局描述"
          name="description"
          rules={[
            { required: true, message: '请输入残局描述' },
            { max: 500, message: '描述不能超过500个字符' }
          ]}
        >
          <TextArea
            placeholder="描述这个残局的特点、用途、关键场景等"
            rows={4}
            showCount
            maxLength={500}
          />
        </Form.Item>

        <Form.Item
          label="标签"
          name="tags"
          rules={[
            { required: true, message: '请至少选择一个标签' }
          ]}
        >
          <Select
            mode="tags"
            placeholder="选择或输入标签"
            style={{ width: '100%' }}
            maxTagCount="responsive"
            tagRender={(props) => {
              const { label, value, closable, onClose } = props;
              const isPredefined = PREDEFINED_TAGS.includes(value as any);
              return (
                <Tag
                  color={isPredefined ? 'blue' : 'default'}
                  closable={closable}
                  onClose={onClose}
                  style={{ marginRight: 3 }}
                >
                  {label}
                </Tag>
              );
            }}
          >
            {PREDEFINED_TAGS.map(tag => (
              <Select.Option key={tag} value={tag}>
                {tag}
              </Select.Option>
            ))}
          </Select>
        </Form.Item>

        <Form.Item>
          <div style={{ fontSize: 12, color: '#999' }}>
            <p>💡 提示：</p>
            <ul style={{ paddingLeft: 20, margin: 0 }}>
              <li>选择预定义标签或输入自定义标签</li>
              <li>残局将保存当前对话的所有状态（消息历史、心理状态、提示词等）</li>
              <li>加载残局时会创建新对话，不影响原对话</li>
            </ul>
          </div>
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default SaveScenarioModal;







