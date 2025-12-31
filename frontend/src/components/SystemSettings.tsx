import React, { useState, useEffect } from 'react';
import { Card, Form, Select, InputNumber, Switch, Button, message, Divider } from 'antd';
import { SaveOutlined, ReloadOutlined } from '@ant-design/icons';
import { settingsApi } from '../services/api';

const { Option } = Select;

interface SystemSettingsData {
  id: string;
  memory_window_size: number;
  evaluation_enabled: boolean;
  default_model: string;
  evaluation_default_model: string;
  psychological_state_model: string;
  process_overview_model: string;
  active_ma_variant: 'classic' | 'h';
  updated_at: string;
}

// AI模型选项
const AI_MODELS = [
  {
    value: 'chatbot-roleplay-gpt-5-1',
    label: 'GPT-5.1 (Roleplay)',
    description: '最新一代GPT-5.1模型，专为角色扮演优化，响应更快',
    provider: 'OpenAI'
  },
  {
    value: 'gpt-4o',
    label: 'GPT-4o',
    description: '最先进的GPT模型，支持多模态，速度快成本低',
    provider: 'OpenAI'
  },
  {
    value: 'gpt-4o-mini',
    label: 'GPT-4o Mini', 
    description: '高性价比小型模型，适用于低成本低延迟场景',
    provider: 'OpenAI'
  },
  {
    value: 'gpt-4-turbo',
    label: 'GPT-4 Turbo',
    description: '高性能GPT-4模型，支持更长上下文',
    provider: 'OpenAI'
  },
  {
    value: 'gpt-4',
    label: 'GPT-4',
    description: '经典GPT-4模型，稳定可靠',
    provider: 'OpenAI'
  },
  {
    value: 'qwen-plus',
    label: 'Qwen-Plus',
    description: '阿里云通义千问Plus模型，中文理解能力强',
    provider: '阿里云'
  }
];

const SystemSettings: React.FC = () => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<SystemSettingsData | null>(null);

  // 加载系统设置
  const loadSettings = async () => {
    try {
      setLoading(true);
      const response = await settingsApi.getSettings();
      const settingsData = response.data.data;
      setSettings(settingsData);
      
      // 设置表单值
      form.setFieldsValue({
        memory_window_size: settingsData.memory_window_size,
        evaluation_enabled: settingsData.evaluation_enabled,
        default_model: settingsData.default_model,
        evaluation_default_model: settingsData.evaluation_default_model,
        psychological_state_model: settingsData.psychological_state_model,
        process_overview_model: settingsData.process_overview_model
      });
    } catch (error) {
      console.error('加载系统设置失败:', error);
      message.error('加载系统设置失败');
    } finally {
      setLoading(false);
    }
  };

  // 保存系统设置
  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      
      const response = await settingsApi.updateSettings(values);
      const updatedSettings = response.data.data;
      
      setSettings(updatedSettings);
      message.success('系统设置保存成功');
    } catch (error) {
      console.error('保存系统设置失败:', error);
      message.error('保存系统设置失败');
    } finally {
      setSaving(false);
    }
  };

  // 重置表单
  const handleReset = () => {
    if (settings) {
      form.setFieldsValue({
        memory_window_size: settings.memory_window_size,
        evaluation_enabled: settings.evaluation_enabled,
        default_model: settings.default_model,
        evaluation_default_model: settings.evaluation_default_model,
        psychological_state_model: settings.psychological_state_model,
        process_overview_model: settings.process_overview_model
      });
      message.info('已重置为当前保存的设置');
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  return (
    <div>
      <Card 
        title="系统设置" 
        loading={loading}
        extra={
          <div>
            <Button 
              icon={<ReloadOutlined />} 
              onClick={handleReset}
              style={{ marginRight: 8 }}
            >
              重置
            </Button>
            <Button 
              type="primary" 
              icon={<SaveOutlined />} 
              onClick={handleSave}
              loading={saving}
            >
              保存设置
            </Button>
          </div>
        }
      >
        <Form
          form={form}
          layout="vertical"
          style={{ maxWidth: 600 }}
        >
          <Form.Item
            label="默认AI模型"
            name="default_model"
            rules={[{ required: true, message: '请选择默认AI模型' }]}
            help="新建对话时默认选择的AI模型，用户仍可在对话中切换"
          >
            <Select 
              placeholder="选择默认AI模型"
              style={{ width: '100%' }}
              optionLabelProp="label"
            >
              {AI_MODELS.map(model => (
                <Option 
                  key={model.value} 
                  value={model.value}
                  label={`${model.label} (${model.provider})`}
                >
                  <div>
                    <div style={{ fontWeight: 'bold' }}>
                      {model.label} <span style={{ color: '#666', fontSize: '12px' }}>({model.provider})</span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#999' }}>
                      {model.description}
                    </div>
                  </div>
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Divider />

          <Form.Item
            label="对话记忆窗口大小"
            name="memory_window_size"
            rules={[
              { required: true, message: '请设置记忆窗口大小' },
              { type: 'number', min: 1, max: 50, message: '记忆窗口大小必须在1-50之间' }
            ]}
            help="AI在生成回复时会考虑的历史消息条数，数值越大AI记忆越长但响应越慢"
          >
            <InputNumber
              min={1}
              max={50}
              style={{ width: '100%' }}
              placeholder="设置记忆窗口大小"
            />
          </Form.Item>

          <Form.Item
            label="启用评估模式"
            name="evaluation_enabled"
            valuePropName="checked"
            help="启用后将记录更详细的对话评估数据"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            label="评估默认模型"
            name="evaluation_default_model"
            rules={[{ required: true, message: '请选择评估默认模型' }]}
            help="进行对话评估时默认使用的AI模型"
          >
            <Select 
              placeholder="选择评估默认模型"
              style={{ width: '100%' }}
              optionLabelProp="label"
            >
              {AI_MODELS.map(model => (
                <Option 
                  key={model.value} 
                  value={model.value}
                  label={`${model.label} (${model.provider})`}
                >
                  <div>
                    <div style={{ fontWeight: 'bold' }}>
                      {model.label} <span style={{ color: '#666', fontSize: '12px' }}>({model.provider})</span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#999' }}>
                      {model.description}
                    </div>
                  </div>
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            label="心理状态模型"
            name="psychological_state_model"
            rules={[{ required: true, message: '请选择心理状态模型' }]}
            help="生成模板心理状态时使用的AI模型"
          >
            <Select 
              placeholder="选择心理状态模型"
              style={{ width: '100%' }}
              optionLabelProp="label"
            >
              {AI_MODELS.map(model => (
                <Option 
                  key={model.value} 
                  value={model.value}
                  label={`${model.label} (${model.provider})`}
                >
                  <div>
                    <div style={{ fontWeight: 'bold' }}>
                      {model.label} <span style={{ color: '#666', fontSize: '12px' }}>({model.provider})</span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#999' }}>
                      {model.description}
                    </div>
                  </div>
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            label="对话流程概述生成模型"
            name="process_overview_model"
            rules={[{ required: true, message: '请选择对话流程概述生成模型' }]}
            help="生成场景对话流程概述时使用的AI模型"
          >
            <Select 
              placeholder="选择对话流程概述生成模型"
              style={{ width: '100%' }}
              optionLabelProp="label"
            >
              {AI_MODELS.map(model => (
                <Option 
                  key={model.value} 
                  value={model.value}
                  label={`${model.label} (${model.provider})`}
                >
                  <div>
                    <div style={{ fontWeight: 'bold' }}>
                      {model.label} <span style={{ color: '#666', fontSize: '12px' }}>({model.provider})</span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#999' }}>
                      {model.description}
                    </div>
                  </div>
                </Option>
              ))}
            </Select>
          </Form.Item>
        </Form>

        {settings && (
          <div style={{ marginTop: 24, padding: 16, background: '#f5f5f5', borderRadius: 4 }}>
            <div style={{ color: '#666', fontSize: '12px' }}>
              最后更新时间: {new Date(settings.updated_at).toLocaleString()}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default SystemSettings;
