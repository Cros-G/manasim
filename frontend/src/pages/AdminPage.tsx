import React, { useState } from 'react';
import { Tabs, Card } from 'antd';
import { 
  FileTextOutlined, 
  SettingOutlined,
  CodeOutlined,
  AuditOutlined,
  CheckSquareOutlined,
  ExperimentOutlined,
  FundProjectionScreenOutlined
} from '@ant-design/icons';
import PromptManagement from '../components/PromptManagement';
import VariableManagement from '../components/VariableManagement';
import AuditManagement from '../components/AuditManagement';
import SystemSettings from '../components/SystemSettings';
import EvaluationStandardManagement from '../components/EvaluationStandardManagement';
import TestScenarioManagement from '../components/TestScenarioManagement';
import ProcessOverviewTest from '../components/ProcessOverviewTest';

const AdminPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('prompts');

  const tabItems = [
    {
      key: 'prompts',
      label: (
        <span>
          <FileTextOutlined />
          提示词管理
        </span>
      ),
      children: <PromptManagement />
    },
    {
      key: 'variables',
      label: (
        <span>
          <CodeOutlined />
          变量配置
        </span>
      ),
      children: <VariableManagement />
    },
    {
      key: 'evaluation-standards',
      label: (
        <span>
          <CheckSquareOutlined />
          评估标准
        </span>
      ),
      children: <EvaluationStandardManagement />
    },
    {
      key: 'test-scenarios',
      label: (
        <span>
          <ExperimentOutlined />
          残局管理
        </span>
      ),
      children: <TestScenarioManagement />
    },
    {
      key: 'process-overview',
      label: (
        <span>
          <FundProjectionScreenOutlined />
          流程概述测试
        </span>
      ),
      children: <ProcessOverviewTest />
    },
    {
      key: 'audit',
      label: (
        <span>
          <AuditOutlined />
          审计
        </span>
      ),
      children: <AuditManagement />
    },
    {
      key: 'settings',
      label: (
        <span>
          <SettingOutlined />
          系统设置
        </span>
      ),
      children: <SystemSettings />
    }
  ];

  return (
    <div>
      <Card>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={tabItems}
          size="large"
        />
      </Card>
    </div>
  );
};

export default AdminPage;
