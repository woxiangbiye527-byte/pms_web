import React, { useEffect, useState } from 'react';
import {
  TrendingUp, TrendingDown, Users, DollarSign, Target, Activity,
  BarChart3, PieChart as PieChartIcon, Calendar, FileText, Building2,
  ClipboardCheck, ShoppingCart, ArrowUpRight, ArrowDownRight, Award,
  Clock, CheckCircle2, AlertTriangle, Zap
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, AreaChart, Area, Legend
} from 'recharts';
import { getCurrentUser } from '@/api/authApi';
import type { UserInfo } from '@/api/authApi';

// Mock数据
const MOCK_STATS = {
  totalSales: 24500000,
  salesGrowth: 12.5,
  grossMargin: 18.2,
  marginChange: -0.4,
  activeTargets: 142,
  employees: 64,
  newEmployees: 2,
  pendingApprovals: 8,
  completedTasks: 156,
  upcomingDeadlines: 5,
};

// 月度销售趋势数据
const MONTHLY_TREND_DATA = [
  { month: '7月', sales: 1850, target: 1800, margin: 16.5 },
  { month: '8月', sales: 2100, target: 2000, margin: 17.2 },
  { month: '9月', sales: 2280, target: 2200, margin: 17.8 },
  { month: '10月', sales: 2450, target: 2400, margin: 18.2 },
  { month: '11月', sales: 2680, target: 2600, margin: 18.5 },
  { month: '12月', sales: 2900, target: 2800, margin: 19.0 },
];

// 部门业绩数据
const DEPARTMENT_DATA = [
  { name: '商业一部', achieved: 112, target: 100, employees: 16, color: '#6366F1' },
  { name: '商业二部', achieved: 85, target: 100, employees: 14, color: '#8B5CF6' },
  { name: '商业三部', achieved: 98, target: 100, employees: 12, color: '#EC4899' },
  { name: '省外部', achieved: 125, target: 100, employees: 10, color: '#10B981' },
  { name: '战略部', achieved: 95, target: 100, employees: 8, color: '#F59E0B' },
  { name: '创新部', achieved: 78, target: 100, employees: 4, color: '#EF4444' },
];

// 产品类别占比
const PRODUCT_CATEGORY_DATA = [
  { name: 'A类商品', value: 45, amount: 1102 },
  { name: 'B类商品', value: 30, amount: 735 },
  { name: 'C类商品', value: 15, amount: 368 },
  { name: 'D类商品', value: 10, amount: 245 },
];

// 员工绩效排名
const TOP_PERFORMERS = [
  { rank: 1, name: '张伟', department: '商业一部', achievement: 156, avatar: '张' },
  { rank: 2, name: '李娜', department: '省外部', achievement: 148, avatar: '李' },
  { rank: 3, name: '王强', department: '商业三部', achievement: 132, avatar: '王' },
  { rank: 4, name: '陈敏', department: '商业二部', achievement: 128, avatar: '陈' },
  { rank: 5, name: '刘洋', department: '战略部', achievement: 125, avatar: '刘' },
];

// 待办事项
const TODO_ITEMS = [
  { id: 1, title: '10月绩效核算审批', type: 'approval', urgent: true, deadline: '今天' },
  { id: 2, title: '省外部目标配置审核', type: 'approval', urgent: false, deadline: '明天' },
  { id: 3, title: '新员工目标设定', type: 'task', urgent: false, deadline: '本周' },
  { id: 4, title: 'Q3绩效报告生成', type: 'report', urgent: false, deadline: '下周一' },
];

// 统计卡片组件
const StatCard = ({
  title,
  value,
  change,
  trend,
  icon: Icon,
  color,
  subtitle
}: {
  title: string;
  value: string;
  change?: string;
  trend?: 'up' | 'down' | 'neutral';
  icon: React.ElementType;
  color: string;
  subtitle?: string;
}) => (
  <div className="bg-white rounded-2xl border border-gray-100 shadow-lg shadow-gray-200/50 p-6 hover:shadow-xl hover:shadow-gray-200/60 transition-shadow duration-300">
    <div className="flex items-start justify-between">
      <div className={`p-3 rounded-xl ${color}`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      {trend && change && (
        <span className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
          trend === 'up' ? 'bg-emerald-50 text-emerald-700' :
          trend === 'down' ? 'bg-red-50 text-red-700' :
          'bg-gray-50 text-gray-600'
        }`}>
          {trend === 'up' ? <ArrowUpRight className="w-3 h-3" /> : trend === 'down' ? <ArrowDownRight className="w-3 h-3" /> : null}
          {change}
        </span>
      )}
    </div>
    <div className="mt-4">
      <h3 className="text-gray-500 text-sm font-medium">{title}</h3>
      <p className="text-3xl font-bold text-gray-900 mt-2 tracking-tight">{value}</p>
      {subtitle && <p className="text-gray-400 text-xs mt-1">{subtitle}</p>}
    </div>
  </div>
);

// 快捷入口卡片
const QuickActionCard = ({
  icon: Icon,
  title,
  description,
  color,
  onClick
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  color: string;
  onClick?: () => void;
}) => (
  <button
    onClick={onClick}
    className="flex items-center gap-4 p-4 bg-white rounded-xl border border-gray-100 hover:border-gray-200 hover:bg-gray-50 transition-all duration-200 group"
  >
    <div className={`p-2.5 rounded-lg ${color}`}>
      <Icon className="w-5 h-5 text-white" />
    </div>
    <div className="flex-1">
      <h4 className="font-semibold text-gray-900 group-hover:text-indigo-600">{title}</h4>
      <p className="text-xs text-gray-500 mt-0.5">{description}</p>
    </div>
    <ArrowUpRight className="w-4 h-4 text-gray-400 group-hover:text-indigo-500 transition-colors" />
  </button>
);

// 表格组件
const DataTable = ({
  title,
  icon: Icon,
  children
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) => (
  <div className="bg-white rounded-2xl border border-gray-100 shadow-lg shadow-gray-200/50 overflow-hidden">
    <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-3">
      <Icon className="w-5 h-5 text-indigo-600" />
      <h3 className="font-bold text-gray-900">{title}</h3>
    </div>
    {children}
  </div>
);

export const HomeView: React.FC = () => {
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);

  // 获取当前用户信息
  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        const response = await getCurrentUser();
        if (response.data.code === 0) {
          const info = response.data.data;
          setUserInfo(info);
          // 更新本地存储
          localStorage.setItem('userInfo', JSON.stringify(info));
        }
      } catch (error) {
        console.error('获取用户信息失败:', error);
      }
    };
    fetchUserInfo();
  }, []);

  // 获取当前日期
  const today = new Date();
  const dateStr = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日`;

  return (
    <div className="p-6 space-y-6 bg-gradient-to-br from-gray-50 to-indigo-50/30 min-h-full">
      {/* 页面标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">工作台</h1>
          <p className="text-gray-500 mt-1">欢迎回来，{userInfo?.nickName || '用户'} · 今天是 {dateStr}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200">
            <Zap className="w-4 h-4" />
            <span className="font-medium">快速核算</span>
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-white text-gray-700 rounded-lg hover:bg-gray-50 transition-colors border border-gray-200">
            <Calendar className="w-4 h-4" />
            <span className="font-medium">切换周期</span>
          </button>
        </div>
      </div>

      {/* 统计卡片网格 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="本月总销售额"
          value="¥2,450万"
          change="+12.5%"
          trend="up"
          icon={DollarSign}
          color="bg-gradient-to-br from-indigo-500 to-indigo-600"
          subtitle="环比上月增长"
        />
        <StatCard
          title="综合毛利率"
          value="18.2%"
          change="-0.4%"
          trend="down"
          icon={Activity}
          color="bg-gradient-to-br from-emerald-500 to-emerald-600"
          subtitle="目标值: 18%"
        />
        <StatCard
          title="目标达成率"
          value="95.2%"
          change="达标"
          trend="neutral"
          icon={Target}
          color="bg-gradient-to-br from-amber-500 to-amber-600"
          subtitle="142个目标已设定"
        />
        <StatCard
          title="团队规模"
          value="64人"
          change="+2"
          trend="up"
          icon={Users}
          color="bg-gradient-to-br from-blue-500 to-blue-600"
          subtitle="本月新增员工"
        />
      </div>

      {/* 快捷入口 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <QuickActionCard
          icon={BarChart3}
          title="指标定义"
          description="管理业务指标"
          color="bg-indigo-500"
        />
        <QuickActionCard
          icon={Target}
          title="数据配置"
          description="指标与商品数据"
          color="bg-emerald-500"
        />
        <QuickActionCard
          icon={ClipboardCheck}
          title="评分审批"
          description="审核评分申请"
          color="bg-amber-500"
        />
        <QuickActionCard
          icon={PieChartIcon}
          title="结果查看"
          description="查看核算结果"
          color="bg-blue-500"
        />
      </div>

      {/* 主要图表区域 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 销售趋势图 */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-lg shadow-gray-200/50 p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <TrendingUp className="w-5 h-5 text-indigo-600" />
              <h3 className="font-bold text-gray-900">销售趋势分析</h3>
            </div>
            <select className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white">
              <option>近6个月</option>
              <option>近12个月</option>
              <option>本年度</option>
            </select>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={MONTHLY_TREND_DATA}>
                <defs>
                  <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} unit="万" />
                <Tooltip
                  cursor={{fill: '#F3F4F6'}}
                  contentStyle={{
                    borderRadius: '12px',
                    border: 'none',
                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                    padding: '12px 16px'
                  }}
                />
                <Legend wrapperStyle={{fontSize: '12px'}} />
                <Area type="monotone" dataKey="sales" stroke="#6366F1" fill="url(#salesGradient)" strokeWidth={2} name="实际销售额" />
                <Line type="monotone" dataKey="target" stroke="#10B981" strokeWidth={2} dot={{fill: '#10B981', r: 4}} name="目标销售额" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 产品类别占比 */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-lg shadow-gray-200/50 p-6">
          <div className="flex items-center gap-3 mb-6">
            <PieChartIcon className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-gray-900">产品类别占比</h3>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={PRODUCT_CATEGORY_DATA}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {PRODUCT_CATEGORY_DATA.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={['#6366F1', '#8B5CF6', '#EC4899', '#F59E0B'][index]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: 'none',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 space-y-2">
            {PRODUCT_CATEGORY_DATA.map((item, index) => (
              <div key={index} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={`w-3 h-3 rounded-full`} style={{backgroundColor: ['#6366F1', '#8B5CF6', '#EC4899', '#F59E0B'][index]}} />
                  <span className="text-sm text-gray-600">{item.name}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-900">{item.amount}万</span>
                  <span className="text-xs text-gray-400">{item.value}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 数据表格区域 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 部门业绩排行 */}
        <DataTable title="部门业绩达成" icon={Building2}>
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50/50">
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">部门</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">人数</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">目标</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">达成率</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {DEPARTMENT_DATA.map((dept, index) => (
                <tr key={index} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-2.5 h-2.5 rounded-full`} style={{backgroundColor: dept.color}} />
                      <span className="font-medium text-gray-900">{dept.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">{dept.employees}人</td>
                  <td className="px-6 py-4 text-sm text-gray-600">{dept.target}%</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold ${dept.achieved >= 100 ? 'text-emerald-600' : 'text-gray-900'}`}>
                        {dept.achieved}%
                      </span>
                      <div className="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${dept.achieved >= 100 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                          style={{width: `${Math.min(dept.achieved, 100)}%`}}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                      dept.achieved >= 100 ? 'bg-emerald-50 text-emerald-700' :
                      dept.achieved >= 90 ? 'bg-amber-50 text-amber-700' :
                      'bg-red-50 text-red-700'
                    }`}>
                      {dept.achieved >= 100 ? '已达标' : dept.achieved >= 90 ? '接近达标' : '需关注'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTable>

        {/* 员工绩效明星 */}
        <DataTable title="绩效明星榜" icon={Award}>
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50/50">
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">排名</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">员工</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">部门</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">达成率</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">奖励</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {TOP_PERFORMERS.map((person, index) => (
                <tr key={index} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs ${
                      index === 0 ? 'bg-gradient-to-br from-amber-400 to-amber-500 text-white' :
                      index === 1 ? 'bg-gradient-to-br from-gray-300 to-gray-400 text-white' :
                      index === 2 ? 'bg-gradient-to-br from-orange-400 to-orange-500 text-white' :
                      'bg-gray-100 text-gray-600'
                    }`}>
                      {person.rank}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                        index === 0 ? 'bg-indigo-100 text-indigo-700' :
                        index === 1 ? 'bg-purple-100 text-purple-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {person.avatar}
                      </div>
                      <span className="font-medium text-gray-900">{person.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">{person.department}</td>
                  <td className="px-6 py-4">
                    <span className={`text-sm font-bold ${
                      person.achievement >= 140 ? 'text-emerald-600' :
                      person.achievement >= 120 ? 'text-indigo-600' :
                      'text-gray-900'
                    }`}>
                      {person.achievement}%
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {index < 3 && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 bg-amber-50 rounded-full text-xs font-medium text-amber-700">
                        <Award className="w-3 h-3" />
                        {index === 0 ? '月度之星' : index === 1 ? '优秀员工' : '突出表现'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTable>
      </div>

      {/* 待办事项区域 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 待办事项 */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-lg shadow-gray-200/50 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-indigo-600" />
              <h3 className="font-bold text-gray-900">待办事项</h3>
            </div>
            <span className="bg-indigo-100 text-indigo-700 px-2.5 py-1 rounded-full text-xs font-medium">
              {TODO_ITEMS.length}项待处理
            </span>
          </div>
          <div className="space-y-3">
            {TODO_ITEMS.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between p-4 rounded-xl border ${
                  item.urgent ? 'border-red-200 bg-red-50/30' : 'border-gray-100 bg-gray-50/50'
                } hover:shadow-md transition-all cursor-pointer`}
              >
                <div className="flex items-center gap-3">
                  {item.type === 'approval' && <ClipboardCheck className="w-4 h-4 text-indigo-500" />}
                  {item.type === 'task' && <Target className="w-4 h-4 text-emerald-500" />}
                  {item.type === 'report' && <FileText className="w-4 h-4 text-blue-500" />}
                  <div>
                    <p className={`font-medium ${item.urgent ? 'text-red-900' : 'text-gray-900'}`}>{item.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">截止: {item.deadline}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {item.urgent && (
                    <span className="flex items-center gap-1 px-2 py-1 bg-red-100 rounded-full text-xs font-medium text-red-700">
                      <AlertTriangle className="w-3 h-3" />
                      紧急
                    </span>
                  )}
                  <button className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors">
                    处理
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 系统状态概览 */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-lg shadow-gray-200/50 p-6">
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-gray-900">系统状态</h3>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-emerald-50 rounded-lg">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                <span className="text-sm text-emerald-900">数据同步</span>
              </div>
              <span className="text-xs text-emerald-600 font-medium">正常运行</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-emerald-50 rounded-lg">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                <span className="text-sm text-emerald-900">核算引擎</span>
              </div>
              <span className="text-xs text-emerald-600 font-medium">就绪</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                <span className="text-sm text-blue-900">规则引擎</span>
              </div>
              <span className="text-xs text-blue-600 font-medium">已加载 12 条规则</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-amber-50 rounded-lg">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-amber-500 rounded-full" />
                <span className="text-sm text-amber-900">待审批流程</span>
              </div>
              <span className="text-xs text-amber-600 font-medium">8个待处理</span>
            </div>
          </div>
          <div className="mt-4 p-3 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-lg">
            <div className="flex items-center justify-between">
              <span className="text-sm text-indigo-900 font-medium">本月核算进度</span>
              <span className="text-xs text-indigo-600">78%</span>
            </div>
            <div className="mt-2 h-2 bg-indigo-200 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full" style={{width: '78%'}} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HomeView;