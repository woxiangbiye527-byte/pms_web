import React, { useState, useMemo } from 'react';
import { Filter, Settings, Target, Save, Loader2, CheckCircle } from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { RoleType } from '@/types';

const DEPARTMENTS = ['商业一部', '商业二部', '省外事业部'];
const ROLES = Object.values(RoleType);

const AVAILABLE_METRICS = [
  { id: 'm1', name: '销售额 (Sales Amount)', type: '数值' },
  { id: 'm2', name: '毛利额 (Gross Profit)', type: '数值' },
  { id: 'm3', name: '新客户开发数', type: '计数' },
  { id: 'm4', name: 'A类单品销量', type: '计数' },
  { id: 'm5', name: '主管主观评分', type: '评分' },
  { id: 'm6', name: '退货率', type: '百分比' }
];

interface MetricConfig {
  target: string;
  cap: string;
  weight: string;
}

export const PositionConfigView: React.FC = () => {
  const { calculationScope, setCalculationScope } = useAppContext();
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>(['m1', 'm2', 'm5']);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'success'>('idle');

  // State to hold input values for each metric
  const [configValues, setConfigValues] = useState<Record<string, MetricConfig>>({
    'm1': { target: '1000000', cap: '120', weight: '40' },
    'm2': { target: '200000', cap: '150', weight: '30' },
    'm5': { target: '10', cap: '100', weight: '30' }
  });

  // Reset/Load mock data when role changes to simulate context switching
  useMemo(() => {
    setSaveStatus('idle');
    // In a real app, this would fetch data based on role
  }, [calculationScope.role, calculationScope.department]);

  const handleScopeChange = (field: 'department' | 'role', value: string) => {
    setCalculationScope(prev => ({ ...prev, [field]: value }));
  };

  const toggleMetric = (id: string) => {
    setSelectedMetrics(prev => {
      const isSelected = prev.includes(id);
      if (isSelected) {
        const newMetrics = prev.filter(m => m !== id);
        // Optional: clear config when deselected
        return newMetrics;
      } else {
        // Initialize config when selected if not exists
        if (!configValues[id]) {
          setConfigValues(prevConfig => ({
            ...prevConfig,
            [id]: { target: '', cap: '120', weight: '0' }
          }));
        }
        return [...prev, id];
      }
    });
  };

  const handleConfigChange = (id: string, field: keyof MetricConfig, value: string) => {
    setConfigValues(prev => ({
      ...prev,
      [id]: {
        ...prev[id],
        [field]: value
      }
    }));
    setSaveStatus('idle');
  };

  const handleSave = () => {
    setIsSaving(true);
    // Simulate API call
    setTimeout(() => {
      setIsSaving(false);
      setSaveStatus('success');
      // Auto hide success message after 3s
      setTimeout(() => setSaveStatus('idle'), 3000);
    }, 1000);
  };

  return (
    <div className="space-y-6">

      {/* 1. Selection Area */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm animate-fade-in">
        <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-4 flex items-center gap-2">
          <Filter className="w-4 h-4" /> 1. 岗位锁定 (计算范围)
        </h3>
        <p className="text-xs text-gray-500 mb-4 -mt-2">在此处选定的部门和岗位将作为"步骤4"绩效计算的执行范围。</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">选择部门</label>
            <select
              value={calculationScope.department}
              onChange={(e) => handleScopeChange('department', e.target.value)}
              className="w-full border-gray-300 border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
            >
              {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">选择考核岗位</label>
            <select
              value={calculationScope.role}
              onChange={(e) => handleScopeChange('role', e.target.value)}
              className="w-full border-gray-300 border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
            >
              {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* 2. Metric Selection (Source) */}
        <div className="lg:col-span-1 bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col">
          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-4 flex items-center gap-2">
            <Settings className="w-4 h-4" /> 2. 指标筛选 (从数据源)
          </h3>
          <div className="flex-1 overflow-y-auto space-y-2 max-h-[500px] custom-scrollbar">
            {AVAILABLE_METRICS.map(metric => (
              <label key={metric.id} className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition ${selectedMetrics.includes(metric.id) ? 'bg-indigo-50 border-indigo-200' : 'hover:bg-gray-50 border-gray-100'}`}>
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={selectedMetrics.includes(metric.id)}
                    onChange={() => toggleMetric(metric.id)}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                  />
                  <div>
                    <p className="text-sm font-medium text-gray-900">{metric.name}</p>
                    <p className="text-xs text-gray-500">{metric.type}</p>
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* 3. System Config & Targets */}
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide flex items-center gap-2">
              <Target className="w-4 h-4" /> 3. 系统配置项与目标设定
            </h3>
            <div className="text-xs text-gray-500">
               当前总权重: <span className={`font-bold ${
                 selectedMetrics.reduce((acc, id) => acc + Number(configValues[id]?.weight || 0), 0) === 100 ? 'text-green-600' : 'text-amber-500'
               }`}>
                 {selectedMetrics.reduce((acc, id) => acc + Number(configValues[id]?.weight || 0), 0)}%
               </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 font-medium text-gray-500">已选指标</th>
                  <th className="px-4 py-3 font-medium text-gray-500 w-32">目标值 (Target)</th>
                  <th className="px-4 py-3 font-medium text-gray-500 w-32">封顶比例 (%)</th>
                  <th className="px-4 py-3 font-medium text-gray-500 w-32">权重 (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {selectedMetrics.map(id => {
                  const m = AVAILABLE_METRICS.find(x => x.id === id);
                  const config = configValues[id] || { target: '', cap: '120', weight: '0' };
                  return (
                    <tr key={id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-900">{m?.name}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          value={config.target}
                          onChange={(e) => handleConfigChange(id, 'target', e.target.value)}
                          placeholder="0"
                          className="w-full px-2 py-1 border border-gray-300 rounded text-right focus:ring-2 focus:ring-indigo-500 outline-none transition"
                        />
                      </td>
                      <td className="px-4 py-3">
                         <input
                           type="number"
                           value={config.cap}
                           onChange={(e) => handleConfigChange(id, 'cap', e.target.value)}
                           className="w-full px-2 py-1 border border-gray-300 rounded text-right focus:ring-2 focus:ring-indigo-500 outline-none transition"
                        />
                      </td>
                      <td className="px-4 py-3">
                         <input
                           type="number"
                           value={config.weight}
                           onChange={(e) => handleConfigChange(id, 'weight', e.target.value)}
                           className="w-full px-2 py-1 border border-gray-300 rounded text-right focus:ring-2 focus:ring-indigo-500 outline-none transition"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {selectedMetrics.length === 0 && (
              <div className="text-center py-10 text-gray-400 text-sm">
                请先在左侧勾选需要考核的指标
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-gray-100 flex justify-end items-center gap-3">
             {saveStatus === 'success' && (
                <span className="text-sm text-green-600 flex items-center gap-1 animate-fade-in">
                  <CheckCircle className="w-4 h-4" /> 配置已保存
                </span>
             )}
             <p className="text-xs text-gray-500 mr-auto self-center">提示：配置完成后，请前往"规则引擎设计"进行公式绑定。</p>
             <button
               onClick={handleSave}
               disabled={isSaving}
               className={`px-6 py-2 text-white text-sm font-medium rounded-lg transition flex items-center gap-2 ${
                 isSaving ? 'bg-indigo-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700'
               }`}
             >
               {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
               保存配置
             </button>
          </div>
        </div>

      </div>
    </div>
  );
};