import React from 'react';
import { Card } from 'antd';
import SceneManagement from '../components/SceneManagement';

const SettingsPage: React.FC = () => {
  return (
    <div>
      <Card title="场景管理">
        <SceneManagement />
      </Card>
    </div>
  );
};

export default SettingsPage;
