/**
 * Eval 设置页面
 * 
 * 可配置项：
 * - 并发数：同时执行的 Trial 数量
 * - 最大轮数：每个 Trial 的最大对话轮数
 * - 结束检测：是否启用意图分类器检测自然结束
 */

import React, { useState, useEffect } from 'react';
import { 
  Card, 
  Form, 
  InputNumber, 
  Switch, 
  Button, 
  Typography, 
  message, 
  Spin,
  Divider,
  Space,
  Alert,
  Descriptions,
  Tooltip,
  Select
} from 'antd';
import { 
  SettingOutlined, 
  ThunderboltOutlined,
  ReloadOutlined,
  SaveOutlined,
  QuestionCircleOutlined,
  BulbOutlined
} from '@ant-design/icons';
import axios from 'axios';

const { Title, Text, Paragraph } = Typography;

interface EvalSettingsData {
  eval_max_concurrent: number;
  eval_max_turns: number;
  eval_intent_detection_enabled: boolean;
  eval_diagnoser_model: string;
}

// 可选的诊断器模型列表
const DIAGNOSER_MODEL_OPTIONS = [
  { value: 'gpt-4o', label: 'GPT-4o（推荐，平衡速度与质量）' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini（快速，适合大批量）' },
  { value: 'gpt-4-turbo', label: 'GPT-4 Turbo（高质量）' },
  { value: 'chatbot-faq-azure-gpt-4o', label: 'Azure GPT-4o' },
  { value: 'qwen-plus', label: 'Qwen Plus（通义千问）' },
  { value: 'qwen-max', label: 'Qwen Max（通义千问高级）' },
];

// 动态获取 API 基础 URL
const getApiBase = () => {
  const hostname = window.location.hostname;
  return `http://${hostname}:3001/api`;
};

const EvalSettings: React.FC = () => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<EvalSettingsData | null>(null);

  // 加载设置
  const loadSettings = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${getApiBase()}/settings`);
      const data = response.data.data;
      setSettings({
        eval_max_concurrent: data.eval_max_concurrent ?? 10,
        eval_max_turns: data.eval_max_turns ?? 20,
        eval_intent_detection_enabled: data.eval_intent_detection_enabled ?? true,
        eval_diagnoser_model: data.eval_diagnoser_model ?? 'gpt-4o'
      });
      form.setFieldsValue({
        eval_max_concurrent: data.eval_max_concurrent ?? 10,
        eval_max_turns: data.eval_max_turns ?? 20,
        eval_intent_detection_enabled: data.eval_intent_detection_enabled ?? true,
        eval_diagnoser_model: data.eval_diagnoser_model ?? 'gpt-4o'
      });
    } catch (error) {
      console.error('加载设置失败:', error);
      message.error('加载设置失败');
    } finally {
      setLoading(false);
    }
  };

  // 保存设置
  const handleSave = async () => {
    try {
      setSaving(true);
      const values = await form.validateFields();
      
      await axios.put(`${getApiBase()}/settings`, {
        eval_max_concurrent: values.eval_max_concurrent,
        eval_max_turns: values.eval_max_turns,
        eval_intent_detection_enabled: values.eval_intent_detection_enabled,
        eval_diagnoser_model: values.eval_diagnoser_model
      });
      
      message.success('设置已保存！新的配置将在下次执行时生效');
      loadSettings();
    } catch (error) {
      console.error('保存设置失败:', error);
      message.error('保存设置失败');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 0' }}>
        <Spin size="large" />
        <div style={{ marginTop: 16 }}>加载设置中...</div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      <Card>
        <Title level={4} style={{ marginBottom: 24 }}>
          <SettingOutlined style={{ marginRight: 8 }} />
          Eval 执行设置
        </Title>

        <Alert
          type="info"
          message="这些设置将影响所有 Eval 的执行行为"
          description="修改后，新的配置将在下次启动 Eval 执行时生效，不会影响正在执行的任务。"
          showIcon
          style={{ marginBottom: 24 }}
        />

        <Form
          form={form}
          layout="vertical"
          initialValues={{
            eval_max_concurrent: 10,
            eval_max_turns: 20,
            eval_intent_detection_enabled: true,
            eval_diagnoser_model: 'gpt-4o'
          }}
        >
          {/* 并发设置 */}
          <Card 
            type="inner" 
            title={
              <Space>
                <ThunderboltOutlined style={{ color: '#faad14' }} />
                <span>并发控制</span>
              </Space>
            }
            style={{ marginBottom: 16 }}
          >
            <Form.Item
              name="eval_max_concurrent"
              label={
                <Space>
                  <span>最大并发数</span>
                  <Tooltip title="同时执行的 Trial 数量。数值越大执行越快，但会消耗更多资源和 API 调用配额。">
                    <QuestionCircleOutlined style={{ color: '#999' }} />
                  </Tooltip>
                </Space>
              }
              rules={[
                { required: true, message: '请输入并发数' },
                { type: 'number', min: 1, max: 50, message: '并发数需在 1-50 之间' }
              ]}
              extra="建议值：10-20。设置过高可能触发 API 限流。"
            >
              <InputNumber 
                min={1} 
                max={50} 
                style={{ width: 200 }}
                addonAfter="个"
              />
            </Form.Item>

            <Descriptions column={1} size="small" style={{ marginTop: 8 }}>
              <Descriptions.Item label="当前值">
                <Text strong>{settings?.eval_max_concurrent || 10} 个并发</Text>
              </Descriptions.Item>
              <Descriptions.Item label="推荐配置">
                <Text type="secondary">
                  小规模测试: 5-10 | 正常执行: 10-20 | 大批量: 20-30
                </Text>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          {/* 轮数设置 */}
          <Card 
            type="inner" 
            title={
              <Space>
                <ReloadOutlined style={{ color: '#1890ff' }} />
                <span>对话轮数</span>
              </Space>
            }
            style={{ marginBottom: 16 }}
          >
            <Form.Item
              name="eval_max_turns"
              label={
                <Space>
                  <span>最大对话轮数</span>
                  <Tooltip title="每个 Trial 最多执行多少轮对话。达到上限后强制结束。">
                    <QuestionCircleOutlined style={{ color: '#999' }} />
                  </Tooltip>
                </Space>
              }
              rules={[
                { required: true, message: '请输入最大轮数' },
                { type: 'number', min: 5, max: 100, message: '轮数需在 5-100 之间' }
              ]}
              extra="每轮 = 1次 Simulator 发言 + 1次 AI 回复"
            >
              <InputNumber 
                min={5} 
                max={100} 
                style={{ width: 200 }}
                addonAfter="轮"
              />
            </Form.Item>

            <Descriptions column={1} size="small" style={{ marginTop: 8 }}>
              <Descriptions.Item label="当前值">
                <Text strong>{settings?.eval_max_turns || 20} 轮</Text>
              </Descriptions.Item>
              <Descriptions.Item label="推荐配置">
                <Text type="secondary">
                  快速测试: 10轮 | 正常场景: 20轮 | 深度测试: 30-50轮
                </Text>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          {/* 结束检测设置 */}
          <Card 
            type="inner" 
            title={
              <Space>
                <span>🎯</span>
                <span>自然结束检测</span>
              </Space>
            }
            style={{ marginBottom: 24 }}
          >
            <Form.Item
              name="eval_intent_detection_enabled"
              label={
                <Space>
                  <span>启用意图分类器</span>
                  <Tooltip title="开启后，每轮对话会调用意图分类器检测 Simulator 是否发出结束信号。检测到结束信号时提前终止对话，节省资源。">
                    <QuestionCircleOutlined style={{ color: '#999' }} />
                  </Tooltip>
                </Space>
              }
              valuePropName="checked"
              extra="开启后可实现自然结束，但会增加 API 调用次数"
            >
              <Switch 
                checkedChildren="开启" 
                unCheckedChildren="关闭"
              />
            </Form.Item>

            <Paragraph type="secondary" style={{ marginBottom: 0 }}>
              <strong>工作原理：</strong>每轮 Simulator 发言后，使用意图分类器分析发言内容。
              如果检测到"结束信号"（如告别、感谢、结束语等），则提前终止对话，
              不再继续执行直到最大轮数。
            </Paragraph>
          </Card>

          {/* 智能诊断模型设置 */}
          <Card 
            type="inner" 
            title={
              <Space>
                <BulbOutlined style={{ color: '#722ed1' }} />
                <span>智能诊断</span>
              </Space>
            }
            style={{ marginBottom: 24 }}
          >
            <Form.Item
              name="eval_diagnoser_model"
              label={
                <Space>
                  <span>诊断器模型</span>
                  <Tooltip title="智能诊断功能使用的 LLM 模型。更强的模型能提供更精准的诊断分析，但速度较慢且成本更高。">
                    <QuestionCircleOutlined style={{ color: '#999' }} />
                  </Tooltip>
                </Space>
              }
              rules={[{ required: true, message: '请选择诊断器模型' }]}
              extra="诊断器用于分析低分 Trial 的问题原因并给出改进建议"
            >
              <Select
                style={{ width: 350 }}
                options={DIAGNOSER_MODEL_OPTIONS}
                placeholder="选择诊断器使用的模型"
              />
            </Form.Item>

            <Descriptions column={1} size="small" style={{ marginTop: 8 }}>
              <Descriptions.Item label="当前模型">
                <Text strong style={{ color: '#722ed1' }}>
                  {DIAGNOSER_MODEL_OPTIONS.find(o => o.value === settings?.eval_diagnoser_model)?.label || settings?.eval_diagnoser_model || 'gpt-4o'}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="推荐配置">
                <Text type="secondary">
                  快速诊断: GPT-4o Mini | 精准诊断: GPT-4o | 深度分析: GPT-4 Turbo
                </Text>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          <Divider />

          {/* 操作按钮 */}
          <Form.Item>
            <Space>
              <Button 
                type="primary" 
                icon={<SaveOutlined />} 
                onClick={handleSave}
                loading={saving}
                size="large"
              >
                保存设置
              </Button>
              <Button 
                icon={<ReloadOutlined />} 
                onClick={loadSettings}
                disabled={loading}
              >
                重新加载
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      {/* 说明卡片 */}
      <Card style={{ marginTop: 16 }}>
        <Title level={5}>💡 配置建议</Title>
        <Descriptions column={1} size="small">
          <Descriptions.Item label="小规模验证">
            并发 5，轮数 10，关闭结束检测 —— 快速验证基础功能
          </Descriptions.Item>
          <Descriptions.Item label="常规 Eval">
            并发 10-15，轮数 20，开启结束检测 —— 平衡速度与质量
          </Descriptions.Item>
          <Descriptions.Item label="大批量执行">
            并发 20-30，轮数 20，开启结束检测 —— 充分利用并发加速
          </Descriptions.Item>
          <Descriptions.Item label="深度测试">
            并发 10，轮数 50，开启结束检测 —— 完整覆盖长对话场景
          </Descriptions.Item>
        </Descriptions>
      </Card>
    </div>
  );
};

export default EvalSettings;

