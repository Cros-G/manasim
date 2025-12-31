/**
 * 流程概述测试组件
 * 选择评估标准 -> 生成流程概述 -> 实时渲染Markdown
 */

import React, { useState, useEffect } from 'react';
import {
  Card,
  Select,
  Button,
  Space,
  Typography,
  message,
  Spin,
  Alert
} from 'antd';
import {
  FileTextOutlined,
  ReloadOutlined
} from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import { evaluationStandardApi, API_BASE_URL } from '../services/api';

const { Title, Text } = Typography;
const { Option } = Select;

const ProcessOverviewTest: React.FC = () => {
  const [standards, setStandards] = useState<any[]>([]);
  const [selectedStandardId, setSelectedStandardId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [output, setOutput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  // 加载评估标准列表
  useEffect(() => {
    loadStandards();
  }, []);

  const loadStandards = async () => {
    try {
      setLoading(true);
      const response = await evaluationStandardApi.getAllStandards();
      const standardsList = response.data?.data || response.data || [];
      setStandards(standardsList);
      
      // 默认选择激活的标准
      const activeStandard = standardsList.find((s: any) => s.is_active);
      if (activeStandard) {
        setSelectedStandardId(activeStandard.id);
      }
    } catch (error: any) {
      console.error('加载评估标准失败:', error);
      message.error('加载评估标准失败');
    } finally {
      setLoading(false);
    }
  };

  // 生成流程概述
  const handleGenerate = async () => {
    if (!selectedStandardId) {
      message.warning('请先选择评估标准');
      return;
    }

    setGenerating(true);
    setOutput('');
    setErrorMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}/evaluations/generate-process-overview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          standardId: selectedStandardId
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('响应体为空');
      }

      // 读取SSE流
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          console.log('✅ SSE流读取完成');
          break;
        }

        // 解码数据
        buffer += decoder.decode(value, { stream: true });
        
        // 按行分割
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        // 处理每一行
        for (const line of lines) {
          if (line.trim() === '') continue;
          
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'connected':
                  console.log('🔗 SSE连接成功');
                  break;
                
                case 'status':
                  console.log('📊 状态:', data.message);
                  break;
                
                case 'context':
                  console.log('📝 上下文:', data.data);
                  break;
                
                case 'chunk':
                  // 累加输出内容
                  setOutput(prev => prev + data.content);
                  break;
                
                case 'complete':
                  console.log('✅ 生成完成:', data);
                  message.success('流程概述生成完成');
                  break;
                
                case 'error':
                  console.error('❌ 生成失败:', data.message);
                  setErrorMessage(data.message);
                  message.error(data.message);
                  break;
                
                case 'done':
                  console.log('🏁 流程结束');
                  break;
                
                default:
                  console.log('未知消息类型:', data.type);
              }
            } catch (parseError) {
              console.error('解析JSON失败:', line, parseError);
            }
          }
        }
      }
    } catch (error: any) {
      console.error('生成流程概述失败:', error);
      setErrorMessage(error.message);
      message.error('生成失败');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          {/* 标题 */}
          <div>
            <Title level={3}>流程概述测试</Title>
            <Text type="secondary">
              根据评估标准分析推断真实练习场景，生成流程概述文档
            </Text>
          </div>

          {/* 选择评估标准 */}
          <div>
            <Text strong style={{ marginBottom: 8, display: 'block' }}>
              选择评估标准：
            </Text>
            <Select
              style={{ width: 500 }}
              value={selectedStandardId}
              onChange={setSelectedStandardId}
              loading={loading}
              placeholder="请选择评估标准"
            >
              {standards.map(std => (
                <Option key={std.id} value={std.id}>
                  {std.name} {std.is_active && <Text type="success">(激活)</Text>}
                </Option>
              ))}
            </Select>
          </div>

          {/* 操作按钮 */}
          <div>
            <Space>
              <Button
                type="primary"
                icon={<FileTextOutlined />}
                onClick={handleGenerate}
                loading={generating}
                disabled={!selectedStandardId}
              >
                {generating ? '生成中...' : '生成流程概述'}
              </Button>
              <Button
                icon={<ReloadOutlined />}
                onClick={() => {
                  setOutput('');
                  setErrorMessage('');
                }}
                disabled={generating}
              >
                清空
              </Button>
            </Space>
          </div>

          {/* 错误提示 */}
          {errorMessage && (
            <Alert
              message="生成失败"
              description={errorMessage}
              type="error"
              showIcon
              closable
              onClose={() => setErrorMessage('')}
            />
          )}

          {/* 输出区域 */}
          {(output || generating) && (
            <Card
              title="流程概述"
              style={{ marginTop: 16 }}
              bodyStyle={{
                maxHeight: '600px',
                overflow: 'auto',
                backgroundColor: '#fafafa'
              }}
            >
              {generating && !output && (
                <div style={{ textAlign: 'center', padding: 40 }}>
                  <Spin size="large" tip="正在生成流程概述..." />
                </div>
              )}
              {output && (
                <ReactMarkdown>{output}</ReactMarkdown>
              )}
            </Card>
          )}
        </Space>
      </Card>
    </div>
  );
};

export default ProcessOverviewTest;









