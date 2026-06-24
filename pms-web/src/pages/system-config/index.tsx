import React, { useEffect, useState } from 'react';
import { Card, Empty } from 'antd';
import { LayoutGrid } from 'lucide-react';
import { MonthDimensionPicker } from '@/components/month-dimension/MonthDimensionPicker';
import { useAppContext } from '@/store/appStore';
import { currentMonthInShanghai, normalizeMonthValue } from '@/services/periodDimension';
import { DynamicFormTemplateManager } from './DynamicFormTemplateManager';
import { SalesProductConfigView } from './SalesProductConfigView';
import { TargetConfigView } from './TargetConfigView';
import { TargetEntryView } from './TargetEntryView';

interface SystemConfigViewProps {
  subTab: 'target' | 'score' | 'constant';
}

type TargetSubTab = 'CONFIG' | 'ENTRY' | 'SALES_PRODUCT';

const titleMap: Record<SystemConfigViewProps['subTab'], string> = {
  target: '数据配置',
  score: '配置管理',
  constant: 'AI 设置',
};

export const SystemConfigView: React.FC<SystemConfigViewProps> = ({ subTab }) => {
  const { calculationScope } = useAppContext();
  const [targetSubTab, setTargetSubTab] = useState<TargetSubTab>('CONFIG');
  const [maintenanceMonth, setMaintenanceMonth] = useState(() => currentMonthInShanghai());
  const [initialTargetId, setInitialTargetId] = useState<string | null>(null);
  const [showTemplateManager, setShowTemplateManager] = useState(false);
  const embeddedDepartment = calculationScope?.department || '';

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
    if (!query || subTab !== 'target') return;

    const params = new URLSearchParams(query);
    const tab = params.get('tab');
    const period = normalizeMonthValue(params.get('period') || '') || params.get('period');
    const projectId = params.get('projectId');

    if (tab === 'entry') setTargetSubTab('ENTRY');
    if (tab === 'config') setTargetSubTab('CONFIG');
    if (tab === 'sales_product') setTargetSubTab('SALES_PRODUCT');
    if (period) setMaintenanceMonth(period);
    if (projectId) setInitialTargetId(projectId);
  }, [subTab]);

  if (subTab !== 'target') {
    return (
      <Card className="m-4 rounded-2xl shadow-sm" title={titleMap[subTab] || '配置管理'}>
        <Empty description="当前迁移版本暂未接入该配置页内容" />
      </Card>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
        <div className="flex rounded-xl border border-gray-200 bg-gray-50 p-1">
          {[
            ['CONFIG', '目标配置'],
            ['ENTRY', '目标录入'],
            ['SALES_PRODUCT', '销售商品配置'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTargetSubTab(key as TargetSubTab)}
              className={`rounded-lg px-5 py-2 text-sm font-bold transition ${
                targetSubTab === key
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-gray-500 hover:bg-white/70 hover:text-gray-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <MonthDimensionPicker
          value={maintenanceMonth}
          onChange={(value) => setMaintenanceMonth(normalizeMonthValue(value) || value)}
          tone="indigo"
        />

        <button
          type="button"
          onClick={() => setShowTemplateManager(true)}
          className="ml-auto inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-bold text-violet-700 transition hover:bg-violet-100"
        >
          <LayoutGrid className="h-4 w-4" />
          模板管理
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {targetSubTab === 'CONFIG' && <TargetConfigView maintenanceMonth={maintenanceMonth} />}
        {targetSubTab === 'ENTRY' && (
          <TargetEntryView
            maintenanceMonth={maintenanceMonth}
            workspaceDepartment={embeddedDepartment}
            initialTargetId={initialTargetId}
          />
        )}
        {targetSubTab === 'SALES_PRODUCT' && <SalesProductConfigView embeddedDepartment={embeddedDepartment} />}
      </div>

      <DynamicFormTemplateManager
        visible={showTemplateManager}
        department={embeddedDepartment}
        onClose={() => setShowTemplateManager(false)}
      />
    </div>
  );
};

export default SystemConfigView;
