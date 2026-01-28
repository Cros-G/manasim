/**
 * ManaSim Evaluation 页面
 * 
 * 功能：
 * - Eval 管理（创建、编辑、执行）
 * - Grader 管理（预置模板 + 自定义）
 * - Simulator 管理（学员模拟器）
 * - 执行历史（看板、对比、导出）
 */

import React, { useState } from 'react';
import { Tabs, Typography } from 'antd';
import { 
  ExperimentOutlined, 
  FormOutlined, 
  HistoryOutlined,
  MedicineBoxOutlined,
  RobotOutlined,
  SettingOutlined
} from '@ant-design/icons';
import EvalManagement from '../components/manasim-eval/EvalManagement';
import GraderManagement from '../components/manasim-eval/GraderManagement';
import SimulatorManagement from '../components/manasim-eval/SimulatorManagement';
import RunHistory from '../components/manasim-eval/RunHistory';
import DiagnoserManagement from '../components/manasim-eval/DiagnoserManagement';
import EvalSettings from '../components/manasim-eval/EvalSettings';

const { Title } = Typography;

const ManasimEvaluationPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('evals');

  const tabItems = [
    {
      key: 'evals',
      label: (
        <span>
          <ExperimentOutlined />
          Eval 管理
        </span>
      ),
      children: <EvalManagement />
    },
    {
      key: 'graders',
      label: (
        <span>
          <FormOutlined />
          Grader 管理
        </span>
      ),
      children: <GraderManagement />
    },
    {
      key: 'simulators',
      label: (
        <span>
          <RobotOutlined />
          Simulator 管理
        </span>
      ),
      children: <SimulatorManagement />
    },
    {
      key: 'history',
      label: (
        <span>
          <HistoryOutlined />
          执行历史
        </span>
      ),
      children: <RunHistory />
    },
    {
      key: 'diagnosers',
      label: (
        <span>
          <MedicineBoxOutlined />
          Diagnosers
        </span>
      ),
      children: <DiagnoserManagement />
    },
    {
      key: 'settings',
      label: (
        <span>
          <SettingOutlined />
          设置
        </span>
      ),
      children: <EvalSettings />
    }
  ];

  return (
    <div style={{ padding: '24px', maxWidth: '1400px', margin: '0 auto' }}>
      <Title level={2} style={{ marginBottom: '24px' }}>
        <ExperimentOutlined style={{ marginRight: '12px' }} />
        ManaSim Evaluation
      </Title>
      
      <Tabs 
        activeKey={activeTab}
        onChange={setActiveTab}
        items={tabItems}
        size="large"
      />
    </div>
  );
};

export default ManasimEvaluationPage;



