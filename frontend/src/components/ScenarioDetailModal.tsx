import React, { useState, useEffect } from 'react';
import { Modal, Descriptions, Tag, Button, Space, message, Spin, Divider } from 'antd';
import { EditOutlined, CheckOutlined } from '@ant-design/icons';
import { testScenarioApi } from '../services/api';
import { TestScenario } from '../types/testScenario';
import EditScenarioModal from './EditScenarioModal';
import dayjs from 'dayjs';

interface ScenarioDetailModalProps {
  visible: boolean;
  scenarioId: string | null;
  onClose: () => void;
  onUpdate: () => void;
}

const ScenarioDetailModal: React.FC<ScenarioDetailModalProps> = ({
  visible,
  scenarioId,
  onClose,
  onUpdate
}) => {
  const [loading, setLoading] = useState(false);
  const [scenario, setScenario] = useState<TestScenario | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);

  useEffect(() => {
    if (visible && scenarioId) {
      loadScenarioDetail();
    }
  }, [visible, scenarioId]);

  const loadScenarioDetail = async () => {
    if (!scenarioId) return;
    
    try {
      setLoading(true);
      const response = await testScenarioApi.getScenarioById(scenarioId);
      setScenario(response.data.data);
    } catch (error: any) {
      console.error('加载残局详情失败:', error);
      message.error('加载残局详情失败');
    } finally {
      setLoading(false);
    }
  };

  const handleEditSuccess = () => {
    loadScenarioDetail();
    onUpdate();
  };

  if (!scenario && !loading) {
    return null;
  }

  return (
    <>
      <Modal
        title="残局详情"
        open={visible}
        onCancel={onClose}
        width={900}
        footer={[
          <Button key="edit" icon={<EditOutlined />} onClick={() => setEditModalVisible(true)}>
            编辑
          </Button>,
          <Button key="close" type="primary" onClick={onClose}>
            关闭
          </Button>
        ]}
      >
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>
            <Spin size="large" />
          </div>
        ) : scenario ? (
          <div>
            <Descriptions column={2} bordered>
              <Descriptions.Item label="残局名称" span={2}>
                <strong style={{ fontSize: 16 }}>{scenario.name}</strong>
              </Descriptions.Item>
              
              <Descriptions.Item label="描述" span={2}>
                {scenario.description}
              </Descriptions.Item>
              
              <Descriptions.Item label="标签" span={2}>
                <Space wrap>
                  {scenario.tags.map(tag => (
                    <Tag key={tag} color="blue">{tag}</Tag>
                  ))}
                </Space>
              </Descriptions.Item>
              
              <Descriptions.Item label="场景">
                {scenario.scene_name}
              </Descriptions.Item>
              
              <Descriptions.Item label="消息数">
                {scenario.message_count}
              </Descriptions.Item>
              
              <Descriptions.Item label="最后消息角色">
                <Tag color={scenario.last_message_role === 'assistant' ? 'green' : 'blue'}>
                  {scenario.last_message_role === 'assistant' ? 'AI' : '用户'}
                </Tag>
              </Descriptions.Item>
              
              <Descriptions.Item label="使用次数">
                {scenario.use_count} 次
              </Descriptions.Item>
              
              <Descriptions.Item label="对话模型">
                {scenario.conversation_model}
              </Descriptions.Item>
              
              <Descriptions.Item label="心理状态模型">
                {scenario.psychological_model}
              </Descriptions.Item>
              
              <Descriptions.Item label="创建时间">
                {dayjs(scenario.created_at).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
              
              <Descriptions.Item label="最后使用时间">
                {scenario.last_used_at 
                  ? dayjs(scenario.last_used_at).format('YYYY-MM-DD HH:mm:ss')
                  : '未使用'}
              </Descriptions.Item>
            </Descriptions>

            <Divider />

            <div>
              <h4>最后消息预览：</h4>
              <div style={{
                padding: 12,
                backgroundColor: '#f5f5f5',
                borderRadius: 4,
                maxHeight: 100,
                overflow: 'auto'
              }}>
                {scenario.last_message_preview}
              </div>
            </div>

            {scenario.conversation_snapshot && (
              <>
                <Divider />
                <div>
                  <h4>快照信息：</h4>
                  <Descriptions column={2} size="small">
                    <Descriptions.Item label="对话名称">
                      {scenario.conversation_snapshot.conversation_name}
                    </Descriptions.Item>
                    <Descriptions.Item label="对话状态">
                      <Tag color={scenario.conversation_snapshot.conversation_status === 'active' ? 'green' : 'default'}>
                        {scenario.conversation_snapshot.conversation_status === 'active' ? '进行中' : '已完成'}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="快照时间">
                      {dayjs(scenario.conversation_snapshot.snapshot_at).format('YYYY-MM-DD HH:mm:ss')}
                    </Descriptions.Item>
                    <Descriptions.Item label="UI状态">
                      <Space>
                        {scenario.conversation_snapshot.ui_state.can_evaluate && (
                          <Tag icon={<CheckOutlined />} color="success">可评估</Tag>
                        )}
                        {scenario.conversation_snapshot.ui_state.input_disabled && (
                          <Tag color="default">输入禁用</Tag>
                        )}
                        {scenario.conversation_snapshot.ui_state.conversation_ending_triggered && (
                          <Tag color="orange">已结束</Tag>
                        )}
                      </Space>
                    </Descriptions.Item>
                  </Descriptions>
                </div>
              </>
            )}
          </div>
        ) : null}
      </Modal>

      {/* 编辑弹窗 */}
      {scenario && (
        <EditScenarioModal
          visible={editModalVisible}
          scenario={scenario}
          onClose={() => setEditModalVisible(false)}
          onSuccess={handleEditSuccess}
        />
      )}
    </>
  );
};

export default ScenarioDetailModal;







