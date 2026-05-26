import React from 'react';
import { ArrowUpRight, ArrowDownRight, Users, DollarSign, Target, Activity } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const StatCard = ({ title, value, change, trend, icon: Icon, color }: any) => (
  <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
    <div className="flex items-center justify-between mb-4">
      <div className={`p-3 rounded-lg ${color}`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      {trend && (
        <span className={`flex items-center text-sm font-medium ${trend === 'up' ? 'text-emerald-600' : 'text-red-600'}`}>
          {change}
          {trend === 'up' ? <ArrowUpRight className="w-4 h-4 ml-1" /> : <ArrowDownRight className="w-4 h-4 ml-1" />}
        </span>
      )}
    </div>
    <h3 className="text-gray-500 text-sm font-medium">{title}</h3>
    <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
  </div>
);

const data = [
  { name: '一部', achieved: 110, target: 100 },
  { name: '二部', achieved: 85, target: 100 },
  { name: '三部', achieved: 95, target: 100 },
  { name: '省外部', achieved: 120, target: 100 }
];

export const DashboardView: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="10月总销售额"
          value="¥2450万"
          change="+12.5%"
          trend="up"
          icon={DollarSign}
          color="bg-indigo-500"
        />
        <StatCard
          title="毛利率"
          value="18.2%"
          change="-0.4%"
          trend="down"
          icon={Activity}
          color="bg-emerald-500"
        />
        <StatCard
          title="活跃目标数"
          value="142"
          change="已设定"
          trend="up"
          icon={Target}
          color="bg-amber-500"
        />
        <StatCard
          title="员工总数"
          value="64"
          change="+2"
          trend="up"
          icon={Users}
          color="bg-blue-500"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Chart */}
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <h3 className="text-lg font-bold text-gray-900 mb-6">部门达成率概览</h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#6B7280'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#6B7280'}} />
                <Tooltip
                  cursor={{fill: '#F3F4F6'}}
                  contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                />
                <Bar dataKey="achieved" fill="#6366F1" radius={[4, 4, 0, 0]}>
                  {data.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.achieved >= 100 ? '#10B981' : '#6366F1'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Notifications / Alerts */}
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <h3 className="text-lg font-bold text-gray-900 mb-4">系统预警</h3>
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3 bg-red-50 rounded-lg">
              <div className="w-2 h-2 mt-2 bg-red-500 rounded-full flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-red-900">检测到低价销售</p>
                <p className="text-xs text-red-600 mt-1">今日发现 3 笔 SKU-001 的交易低于底价。</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 bg-amber-50 rounded-lg">
              <div className="w-2 h-2 mt-2 bg-amber-500 rounded-full flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-amber-900">目标缺失</p>
                <p className="text-xs text-amber-600 mt-1">2 位新任机构负责人尚未提交10月目标。</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
              <div className="w-2 h-2 mt-2 bg-blue-500 rounded-full flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-blue-900">计算就绪</p>
                <p className="text-xs text-blue-600 mt-1">9月最终数据已准备好，可进行工资条导出。</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};