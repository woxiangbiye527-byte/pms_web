import React from 'react';
import { Card, Empty } from 'antd';

interface SystemConfigViewProps {
  subTab: 'target' | 'score' | 'constant';
}

const titleMap: Record<SystemConfigViewProps['subTab'], string> = {
  target: '数据配置',
  score: '配置管理',
  constant: 'AI 设置',
};

export const SystemConfigView: React.FC<SystemConfigViewProps> = ({ subTab }) => (
  <Card className="m-4 rounded-2xl shadow-sm" title={titleMap[subTab] || '配置管理'}>
    <Empty description="当前迁移版本暂未接入该配置页内容" />
  </Card>
);

export default SystemConfigView;
