/**
 * MA Eval 页面
 *
 * 包含 Grader 管理、Eval 管理、执行历史、设置等 Tab。
 * 逐步构建，当前只有 Grader 管理。
 */

import React from 'react';
import { Tabs, Typography, Layout } from 'antd';
import {
  ExperimentOutlined, SettingOutlined,
  HistoryOutlined, AppstoreOutlined, RobotOutlined
} from '@ant-design/icons';
import MAEvalGraderManagement from '../components/ma-eval/MAEvalGraderManagement';
import MAEvalManagement from '../components/ma-eval/MAEvalManagement';
import MAEvalRunHistory from '../components/ma-eval/MAEvalRunHistory';
import MASimulatorManagement from '../components/MASimulatorManagement';

const { Content } = Layout;
const { Title } = Typography;

const MAEvalPage: React.FC = () => {
  const items = [
    {
      key: 'graders',
      label: <span><AppstoreOutlined /> Grader 管理</span>,
      children: <MAEvalGraderManagement />,
    },
    {
      key: 'evals',
      label: <span><ExperimentOutlined /> Eval 管理</span>,
      children: <MAEvalManagement />,
    },
    {
      // Bug #14 修复：MASimulatorManagement 之前没接入任何路由，
      // 用户无法管理 Simulator。归在 MA Eval 页面下，
      // 因为配置 Eval 时一定会需要管理 Simulator
      key: 'simulators',
      label: <span><RobotOutlined /> Simulator 管理</span>,
      children: <MASimulatorManagement />,
    },
    {
      key: 'history',
      label: <span><HistoryOutlined /> 执行历史</span>,
      children: <MAEvalRunHistory />,
    },
    {
      key: 'settings',
      label: <span><SettingOutlined /> 设置</span>,
      children: <div style={{ padding: 40, textAlign: 'center', color: '#999' }}>设置（开发中）</div>,
    },
  ];

  return (
    <Layout style={{ padding: '16px 24px', minHeight: '100vh', background: '#f5f5f5' }}>
      <Content>
        <Title level={3} style={{ marginBottom: 16 }}>MA Eval 评估系统</Title>
        <Tabs items={items} defaultActiveKey="graders" />
      </Content>
    </Layout>
  );
};

export default MAEvalPage;
