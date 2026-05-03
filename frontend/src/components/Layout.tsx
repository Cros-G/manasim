import React from 'react';
import { Layout as AntLayout, Menu } from 'antd';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  SettingOutlined,
  MessageOutlined,
  ControlOutlined,
  ThunderboltOutlined,
  BranchesOutlined,
  TrophyOutlined,
  ExperimentOutlined,
  AuditOutlined,
  AudioOutlined
} from '@ant-design/icons';

const { Header, Content, Sider } = AntLayout;

interface LayoutProps {
  children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    {
      key: '/practice',
      icon: <MessageOutlined />,
      label: '练习页',
    },
    {
      key: '/ma-practice',
      icon: <BranchesOutlined />,
      label: 'Multi-Agent',
    },
    {
      key: '/manasim',
      icon: <TrophyOutlined />,
      label: 'ManaSim',
    },
    {
      key: '/manasim-admin',
      icon: <SettingOutlined />,
      label: 'ManaSim 管理',
    },
    {
      key: '/manasim-evaluation',
      icon: <ExperimentOutlined />,
      label: 'ManaSim Eval',
    },
    {
      key: '/ma-eval',
      icon: <AuditOutlined />,
      label: 'MA Eval',
    },
    {
      key: '/settings',
      icon: <SettingOutlined />,
      label: '设置页',
    },
    {
      key: '/admin',
      icon: <ControlOutlined />,
      label: '后台页',
    },
    {
      key: '/stream-test',
      icon: <ThunderboltOutlined />,
      label: '延迟测试',
    },
    {
      key: '/realtime',
      icon: <AudioOutlined />,
      label: 'Realtime API',
    },
  ];

  const handleMenuClick = ({ key }: { key: string }) => {
    navigate(key);
  };

  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <Sider width={200} theme="light">
        <div style={{ 
          height: '64px', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center',
          borderBottom: '1px solid #f0f0f0',
          fontSize: '18px',
          fontWeight: 'bold',
          color: '#1890ff'
        }}>
          AI陪练对话
        </div>
        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={handleMenuClick}
          style={{ height: 'calc(100% - 64px)', borderRight: 0 }}
        />
      </Sider>
      <AntLayout>
        <Header style={{ 
          background: '#fff', 
          padding: '0 24px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          alignItems: 'center'
        }}>
          <h1 style={{ margin: 0, fontSize: '20px', color: '#333' }}>
            {menuItems.find(item => item.key === location.pathname)?.label || 'AI陪练对话'}
          </h1>
        </Header>
        <Content style={{ 
          margin: '24px', 
          padding: '24px', 
          background: '#fff',
          borderRadius: '8px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          {children}
        </Content>
      </AntLayout>
    </AntLayout>
  );
};

export default Layout;
