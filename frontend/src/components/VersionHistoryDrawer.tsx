import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Drawer, List, Button, Typography, Tag, Popconfirm, message, Empty, Spin, Tooltip } from 'antd';
import { RollbackOutlined, DiffOutlined } from '@ant-design/icons';
import { promptHistoryApi, SourceTable, VersionHistoryEntry } from '../services/api';
import { diffLines } from '../utils/textDiff';

const { Text } = Typography;

interface Props {
  open: boolean;
  onClose: () => void;
  sourceTable: SourceTable;
  sourceId: string;
  title?: string;
  contentKey?: string;
  onRollback?: () => void;
}

const CONTENT_LABELS: Record<SourceTable, string> = {
  ma_prompts: 'template',
  ma_behavior_principles: 'principles_content',
  ma_eval_graders: 'prompt_template',
};

const VersionHistoryDrawer: React.FC<Props> = ({
  open,
  onClose,
  sourceTable,
  sourceId,
  title = '版本历史',
  contentKey,
  onRollback,
}) => {
  const [history, setHistory] = useState<VersionHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  // 与上一版对比模式（diff 高亮）
  const [diffEntryId, setDiffEntryId] = useState<string | null>(null);
  const [rollingBack, setRollingBack] = useState(false);

  const primaryKey = contentKey || CONTENT_LABELS[sourceTable];

  const loadHistory = useCallback(async () => {
    if (!sourceId) return;
    setLoading(true);
    try {
      const res = await promptHistoryApi.getHistory(sourceTable, sourceId);
      setHistory(res.data.data);
    } catch {
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, [sourceTable, sourceId]);

  useEffect(() => {
    if (open) {
      loadHistory();
      setExpandedId(null);
      setDiffEntryId(null);
    }
  }, [open, loadHistory]);

  const handleRollback = async (historyId: string) => {
    setRollingBack(true);
    try {
      await promptHistoryApi.rollback(historyId);
      message.success('已回滚至该版本');
      onRollback?.();
      onClose();
    } catch {
      message.error('回滚失败');
    } finally {
      setRollingBack(false);
    }
  };

  const getDisplayContent = (entry: VersionHistoryEntry): string => {
    try {
      const parsed = JSON.parse(entry.content);
      return parsed[primaryKey] || JSON.stringify(parsed, null, 2);
    } catch {
      return entry.content;
    }
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  // 历史按 version 倒序展示（最新在前）。要拿「上一版」就是数组里下一个 entry。
  const sortedHistory = useMemo(
    () => [...history].sort((a, b) => b.version - a.version),
    [history],
  );
  const previousEntryMap = useMemo(() => {
    const map = new Map<string, VersionHistoryEntry>();
    for (let i = 0; i < sortedHistory.length - 1; i++) {
      const cur = sortedHistory[i]!;
      const prev = sortedHistory[i + 1]!;
      map.set(cur.id, prev);
    }
    return map;
  }, [sortedHistory]);

  // 渲染单条 diff 行
  const renderDiffLine = (line: { type: string; text: string }, idx: number) => {
    const baseStyle: React.CSSProperties = {
      padding: '1px 8px',
      fontSize: 12,
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
      fontFamily: 'monospace',
      borderLeft: '3px solid transparent',
    };
    if (line.type === 'add') {
      return (
        <div key={idx} style={{ ...baseStyle, backgroundColor: '#e6ffed', borderLeftColor: '#52c41a' }}>
          <span style={{ color: '#52c41a', userSelect: 'none' }}>+ </span>{line.text}
        </div>
      );
    }
    if (line.type === 'del') {
      return (
        <div key={idx} style={{ ...baseStyle, backgroundColor: '#fff1f0', borderLeftColor: '#ff4d4f' }}>
          <span style={{ color: '#ff4d4f', userSelect: 'none' }}>- </span>{line.text}
        </div>
      );
    }
    return (
      <div key={idx} style={{ ...baseStyle, color: '#888' }}>
        <span style={{ userSelect: 'none' }}>{'  '}</span>{line.text}
      </div>
    );
  };

  return (
    <Drawer
      title={title}
      open={open}
      onClose={onClose}
      width={700}
      destroyOnClose
    >
      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
      ) : history.length === 0 ? (
        <Empty description="暂无编辑历史（首次保存后将生成历史记录）" />
      ) : (
        <List
          dataSource={sortedHistory}
          renderItem={(entry) => {
            const isExpanded = expandedId === entry.id;
            const isDiffMode = diffEntryId === entry.id;
            const previousEntry = previousEntryMap.get(entry.id);
            return (
              <List.Item
                style={{
                  display: 'block',
                  padding: '12px 0',
                  borderBottom: '1px solid #f0f0f0',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <Tag color="blue">v{entry.version}</Tag>
                    <Text type="secondary" style={{ fontSize: 12 }}>{formatTime(entry.editedAt)}</Text>
                  </div>
                  <div>
                    <Button
                      type="link"
                      size="small"
                      onClick={() => {
                        setExpandedId(isExpanded ? null : entry.id);
                        setDiffEntryId(null);
                      }}
                    >
                      {isExpanded ? '收起' : '查看'}
                    </Button>
                    {previousEntry && (
                      <Tooltip title={`与 v${previousEntry.version} 对比`}>
                        <Button
                          type="link"
                          size="small"
                          icon={<DiffOutlined />}
                          onClick={() => {
                            setDiffEntryId(isDiffMode ? null : entry.id);
                            setExpandedId(null);
                          }}
                        >
                          {isDiffMode ? '收起 diff' : '对比上一版'}
                        </Button>
                      </Tooltip>
                    )}
                    <Popconfirm
                      title="确认回滚到此版本？当前内容会被保存为新版本。"
                      onConfirm={() => handleRollback(entry.id)}
                      okText="确认回滚"
                      cancelText="取消"
                    >
                      <Button
                        type="link"
                        size="small"
                        icon={<RollbackOutlined />}
                        loading={rollingBack}
                      >
                        回滚
                      </Button>
                    </Popconfirm>
                  </div>
                </div>
                {isExpanded && (
                  <pre
                    style={{
                      marginTop: 8,
                      padding: 12,
                      backgroundColor: '#fafafa',
                      borderRadius: 4,
                      fontSize: 12,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      maxHeight: 400,
                      overflow: 'auto',
                    }}
                  >
                    {getDisplayContent(entry)}
                  </pre>
                )}
                {isDiffMode && previousEntry && (
                  <div
                    style={{
                      marginTop: 8,
                      border: '1px solid #f0f0f0',
                      borderRadius: 4,
                      maxHeight: 400,
                      overflow: 'auto',
                      backgroundColor: '#fff',
                    }}
                  >
                    <div style={{ padding: '4px 8px', backgroundColor: '#fafafa', fontSize: 12, color: '#888' }}>
                      v{previousEntry.version} → v{entry.version}（绿色 = 新增，红色 = 删除）
                    </div>
                    {diffLines(getDisplayContent(previousEntry), getDisplayContent(entry))
                      .map((line, idx) => renderDiffLine(line, idx))}
                  </div>
                )}
              </List.Item>
            );
          }}
        />
      )}
    </Drawer>
  );
};

export default VersionHistoryDrawer;
