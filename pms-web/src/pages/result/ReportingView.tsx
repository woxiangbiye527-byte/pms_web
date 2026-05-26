import React, { useState } from 'react';
import { MonthlyReport, RoleType } from '@/types';
import { Download, ChevronRight, Printer } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

// Mock report data matching the engine output
const MOCK_REPORT: MonthlyReport = {
  period: '2023-10',
  userId: 'u1',
  userName: '张三',
  role: RoleType.DEPT_HEAD,
  totalCommission: 15300.50,
  salesAchievementRate: 115,
  items: [
    { category: '基础', label: '基本工资', value: 8000, isDeduction: false },
    { category: '绩效', label: '销售目标达成奖', value: 4500, isDeduction: false, details: '达成率 115%' },
    { category: '绩效', label: '超额毛利提成', value: 2500.50, isDeduction: false, details: '阶梯 2 公式' },
    { category: 'A品', label: '单品提成', value: 1200, isDeduction: false },
    { category: '扣款', label: '低价销售扣款', value: 900, isDeduction: true, details: 'SKU-001 < 底价' }
  ],
  status: 'FINAL'
};

export const ReportingView: React.FC = () => {
  const [selectedReport, setSelectedReport] = useState<MonthlyReport | null>(MOCK_REPORT);

  const earnings = selectedReport?.items.filter(i => !i.isDeduction) || [];
  const deductions = selectedReport?.items.filter(i => i.isDeduction) || [];

  const chartData = [
    { name: '基础', value: 8000 },
    { name: '绩效', value: 7000.5 },
    { name: 'A品', value: 1200 },
    { name: '扣款', value: -900 },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

      {/* Sidebar List */}
      <div className="lg:col-span-4 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col h-[calc(100vh-140px)]">
        <div className="p-4 border-b border-gray-100 bg-gray-50">
          <h3 className="font-bold text-gray-900">已生成工资条</h3>
          <p className="text-xs text-gray-500">2023年10月</p>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-2">
          {['张三', '李四', '王五'].map((name, i) => (
            <button
              key={i}
              onClick={() => {}} // In a real app, load that user's report
              className={`w-full text-left p-3 rounded-lg flex items-center justify-between transition ${i===0 ? 'bg-indigo-50 border border-indigo-100' : 'hover:bg-gray-50 border border-transparent'}`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${i===0 ? 'bg-indigo-200 text-indigo-700' : 'bg-gray-200 text-gray-600'}`}>
                  {name.charAt(0)}
                </div>
                <div>
                  <p className={`text-sm font-medium ${i===0 ? 'text-indigo-900' : 'text-gray-900'}`}>{name}</p>
                  <p className="text-xs text-gray-500">合计: ¥{(15000 + i*1000).toLocaleString()}</p>
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 ${i===0 ? 'text-indigo-400' : 'text-gray-300'}`} />
            </button>
          ))}
        </div>
      </div>

      {/* Payslip Detail */}
      <div className="lg:col-span-8 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col h-[calc(100vh-140px)]">
        {selectedReport ? (
          <div className="flex-1 flex flex-col">
            {/* Toolbar */}
            <div className="px-8 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
               <div>
                  <h2 className="text-xl font-bold text-gray-900">{selectedReport.userName}</h2>
                  <span className="text-xs font-medium px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full">{selectedReport.role}</span>
               </div>
               <div className="flex gap-2">
                  <button className="p-2 hover:bg-white rounded-lg border border-transparent hover:border-gray-200 text-gray-500 transition">
                    <Printer className="w-5 h-5" />
                  </button>
                  <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition">
                    <Download className="w-4 h-4" /> 导出 PDF
                  </button>
               </div>
            </div>

            <div className="flex-1 overflow-y-auto p-8">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 gap-6 mb-8">
                <div className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                  <span className="text-sm text-gray-500">销售达成率</span>
                  <div className="text-2xl font-bold text-gray-900 mt-1">{selectedReport.salesAchievementRate.toFixed(1)}%</div>
                  <div className="w-full bg-gray-200 rounded-full h-1.5 mt-2">
                    <div className="bg-green-500 h-1.5 rounded-full" style={{ width: '100%' }}></div>
                  </div>
                </div>
                <div className="p-4 bg-indigo-50 rounded-lg border border-indigo-100">
                  <span className="text-sm text-indigo-600 font-medium">应发提成总额</span>
                  <div className="text-2xl font-bold text-indigo-700 mt-1">¥{selectedReport.totalCommission.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
                </div>
              </div>

              {/* Composition Chart */}
              <div className="h-48 mb-8">
                 <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} layout="vertical">
                      <XAxis type="number" hide />
                      <YAxis dataKey="name" type="category" width={60} tick={{fontSize: 12}} />
                      <Tooltip formatter={(val: number) => `¥${val.toLocaleString()}`} />
                      <Bar dataKey="value" fill="#6366F1" radius={[0, 4, 4, 0]} barSize={20} />
                    </BarChart>
                 </ResponsiveContainer>
              </div>

              {/* Detailed Breakdown Table */}
              <div className="space-y-6">
                <div>
                  <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-3 border-b border-gray-100 pb-2">收入项</h4>
                  <div className="space-y-3">
                    {earnings.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-start group">
                        <div>
                          <p className="text-sm font-medium text-gray-700">{item.label}</p>
                          {item.details && <p className="text-xs text-gray-400">{item.details}</p>}
                        </div>
                        <span className="text-sm font-mono text-gray-900">¥{item.value.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-red-900 uppercase tracking-wide mb-3 border-b border-gray-100 pb-2">扣款项</h4>
                  <div className="space-y-3">
                    {deductions.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-start">
                        <div>
                          <p className="text-sm font-medium text-red-700">{item.label}</p>
                          {item.details && <p className="text-xs text-red-400">{item.details}</p>}
                        </div>
                        <span className="text-sm font-mono text-red-700">- ¥{item.value.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-gray-200 flex justify-between items-center">
                 <span className="text-xs text-gray-400">由 绩效计算引擎 v2.4 生成</span>
                 <div className="text-right">
                    <span className="text-xs text-gray-500 uppercase font-semibold">实发金额</span>
                    <p className="text-xl font-bold text-gray-900">¥{(selectedReport.totalCommission + 8000).toLocaleString()}</p>
                    {/* Assuming base salary included in transfer */}
                 </div>
              </div>

            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400">选择用户以查看工资条</div>
        )}
      </div>
    </div>
  );
};