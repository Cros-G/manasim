import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import Layout from './components/Layout';
import SettingsPage from './pages/SettingsPage';
import PracticePage from './pages/PracticePage';
import AdminPage from './pages/AdminPage';
import StreamTestPage from './pages/StreamTestPage';
import MultiAgentPracticePage from './pages/MultiAgentPracticePage';
import ManasimPage from './pages/ManasimPage';
import ManasimAdminPage from './pages/ManasimAdminPage';
import ManasimEvaluationPage from './pages/ManasimEvaluationPage';
import MAEvalPage from './pages/MAEvalPage';
import RealtimeTestPage from './pages/RealtimeTestPage';
import './App.css';

const App: React.FC = () => {
  return (
    <ConfigProvider locale={zhCN}>
      <Router>
        <Layout>
          <Routes>
            <Route path="/" element={<Navigate to="/practice" replace />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/practice" element={<PracticePage />} />
            <Route path="/ma-practice" element={<MultiAgentPracticePage />} />
            <Route path="/manasim" element={<ManasimPage />} />
            <Route path="/manasim-admin" element={<ManasimAdminPage />} />
            <Route path="/manasim-evaluation" element={<ManasimEvaluationPage />} />
            <Route path="/ma-eval" element={<MAEvalPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/stream-test" element={<StreamTestPage />} />
            <Route path="/realtime" element={<RealtimeTestPage />} />
          </Routes>
        </Layout>
      </Router>
    </ConfigProvider>
  );
};

export default App;