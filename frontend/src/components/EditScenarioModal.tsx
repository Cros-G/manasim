import React, { useState } from 'react';
import { Modal, Form, Input, Select, message, Tag } from 'antd';
import { testScenarioApi } from '../services/api';
import { TestScenario, PREDEFINED_TAGS } from '../types/testScenario';

const { TextArea } = Input;

interface EditScenarioModalProps {
  visible: boolean;
  scenario: TestScenario;
  onClose: () => void;
  onSuccess: () => void;
}

const EditScenarioModal: React.FC<EditScenarioModalProps> = ({
  visible,
  scenario,
  onClose,
  onSuccess
}) => {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);

      await testScenarioApi.updateScenario(scenario.id, {
        name: values.name,
        description: values.description,
        tags: values.tags
      });

      message.success('残局信息更新成功');
      onSuccess();
      onClose();
    } catch (error: any) {
      console.error('更新残局失败:', error);
      if (error.errorFields) {
        return;
      }
      message.error(error.response?.data?.message || '更新残局失败');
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
      title="编辑残局信息"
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
          name: scenario.name,
          description: scenario.description,
          tags: scenario.tags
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
            <p>💡 提示：只能修改名称、描述和标签，快照数据不可修改</p>
          </div>
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default EditScenarioModal;







