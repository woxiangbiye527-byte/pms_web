import React, { useState, useMemo } from 'react';
import { Search, Filter, CheckCircle2, Clock, AlertCircle, Eye, X, ChevronRight, FileText, User as UserIcon, Star, CheckSquare, ArrowRight } from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { ConfigItem } from '@/types';

interface ProcessNode {
  id: string;
  label: string;
  status: 'COMPLETED' | 'CURRENT' | 'PENDING';
  date?: string;
}

export const ProcessMonitorView: React.FC = () => {
  const { users, systemConfigs } = useAppContext();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  // 1. Filter Users based on search
  // REQUIREMENT: Defaults to empty if no search
  const filteredUsers = useMemo(() => {
    if (!searchTerm.trim()) return [];
    const lower = searchTerm.toLowerCase();
    return users.filter(u => u.name.toLowerCase().includes(lower) || u.departmentId.toLowerCase().includes(lower));
  }, [users, searchTerm]);

  // 2. Get User Details
  const selectedUser = useMemo(() => users.find(u => u.id === selectedUserId), [users, selectedUserId]);

  // 3. Get Related Configs for Details
  const userConfigs = useMemo(() => {
    if (!selectedUserId) return [];
    return systemConfigs.filter(c =>
      c.userId === selectedUserId ||
      (selectedUser && c.role === selectedUser.role)
    );
  }, [systemConfigs, selectedUserId, selectedUser]);

  // 4. Mock Process Flow Status Generator
  const getProcessSteps = (userId: string): ProcessNode[] => {
    // Deterministic mock based on ID length for demo purposes
    // In real app, check systemConfigs status
    const seed = userId.length;

    return [
      {
        id: 'step1',
        label: '目标制定',
        status: 'COMPLETED',
        date: '2023-10-01'
      },
      {
        id: 'step2',
        label: '员工自评',
        status: seed % 3 === 0 ? 'COMPLETED' : 'CURRENT',
        date: seed % 3 === 0 ? '2023-10-05' : undefined
      },
      {
        id: 'step3',
        label: '上级考评',
        status: seed % 3 === 0 ? (seed % 2 === 0 ? 'COMPLETED' : 'CURRENT') : 'PENDING'
      },
      {
        id: 'step4',
        label: '结果确认',
        status: seed % 3 === 0 && seed % 2 === 0 ? 'CURRENT' : 'PENDING'
      }
    ];
  };

  const currentSteps = selectedUserId ? getProcessSteps(selectedUserId) : [];

  return (
    <div className="space-y-6 animate-fade-in pb-20 relative min-h-[500px]">
       {/* Search Header */}
       <div className="flex justify-between items-center bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
           <div>
               <h2 className="text-xl font-bold text-gray-900">流程监控中心</h2>
               <p className="text-sm text-gray-500 mt-1">
                   查看全员绩效考核流程进度 (管理员视图)
               </p>
           </div>
           <div className="flex gap-3">
               <div className="relative w-64">
                   <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                   <input
                       value={searchTerm}
                       onChange={e => setSearchTerm(e.target.value)}
                       placeholder="搜索姓名或部门..."
                       className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 transition"
                   />
               </div>
               <button className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 transition">
                   <Filter className="w-4 h-4" /> 筛选
               </button>
           </div>
       </div>

       {/* User List Table */}
       <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden min-h-[400px]">
           {filteredUsers.length > 0 ? (
             <table className="w-full text-sm text-left">
               <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
                   <tr>
                       <th className="px-6 py-4">员工信息</th>
                       <th className="px-6 py-4">当前节点</th>
                       <th className="px-6 py-4">流程状态</th>
                       <th className="px-6 py-4 text-right">操作</th>
                   </tr>
               </thead>
               <tbody className="divide-y divide-gray-100">
                   {filteredUsers.map((u) => {
                       const steps = getProcessSteps(u.id);
                       const currentStep = steps.find(s => s.status === 'CURRENT') || steps[steps.length - 1];
                       const isCompleted = steps.every(s => s.status === 'COMPLETED');

                       return (
                           <tr
                              key={u.id}
                              className="hover:bg-gray-50 group cursor-pointer transition"
                              onClick={() => setSelectedUserId(u.id)}
                           >
                               <td className="px-6 py-4">
                                   <div className="flex items-center gap-3">
                                       {/* REQUIREMENT: Avatar is just Name */}
                                       <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold shadow-sm">
                                           {u.name.charAt(0)}
                                       </div>
                                       <div>
                                           <div className="font-bold text-gray-900">{u.name}</div>
                                           <div className="text-xs text-gray-500">{u.departmentId} | {u.role}</div>
                                       </div>
                                   </div>
                               </td>
                               <td className="px-6 py-4">
                                   <span className="font-medium text-gray-700 bg-gray-100 px-2 py-1 rounded text-xs border border-gray-200">
                                       {currentStep.label}
                                   </span>
                               </td>
                               <td className="px-6 py-4">
                                   {isCompleted ? (
                                       <span className="flex items-center gap-1 text-green-600 text-xs font-bold bg-green-50 px-2 py-1 rounded-full w-fit">
                                           <CheckCircle2 className="w-3 h-3" /> 已完成
                                       </span>
                                   ) : (
                                       <span className="flex items-center gap-1 text-blue-600 text-xs font-bold bg-blue-50 px-2 py-1 rounded-full w-fit">
                                           <Clock className="w-3 h-3" /> 进行中
                                       </span>
                                   )}
                               </td>
                               <td className="px-6 py-4 text-right">
                                   <button className="p-2 text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition">
                                       <Eye className="w-4 h-4" />
                                   </button>
                               </td>
                           </tr>
                       );
                   })}
               </tbody>
             </table>
           ) : (
             <div className="flex flex-col items-center justify-center h-[400px] text-gray-400">
                 {searchTerm ? (
                    <>
                      <Search className="w-12 h-12 mb-3 opacity-20" />
                      <p>未找到匹配的员工</p>
                    </>
                 ) : (
                    <>
                      <Filter className="w-12 h-12 mb-3 opacity-20" />
                      <p className="font-medium">请输入搜索条件查看员工流程</p>
                      <p className="text-xs mt-1">支持按姓名或部门搜索</p>
                    </>
                 )}
             </div>
           )}
       </div>

       {/* Detail Drawer / Modal */}
       {selectedUser && (
         <div className="fixed inset-0 z-[100] flex justify-end bg-black/30 backdrop-blur-[1px] animate-fade-in">
            <div className="w-full max-w-2xl bg-white h-full shadow-2xl p-6 flex flex-col animate-slide-in-right overflow-y-auto">
                {/* Drawer Header */}
                <div className="flex justify-between items-start mb-8">
                    <div className="flex items-center gap-4">
                         <div className="w-16 h-16 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-2xl shadow-md">
                             {selectedUser.name.charAt(0)}
                         </div>
                         <div>
                             <h2 className="text-2xl font-bold text-gray-900">{selectedUser.name}</h2>
                             <p className="text-sm text-gray-500">{selectedUser.departmentId} · {selectedUser.role}</p>
                             <div className="mt-2 flex gap-2">
                                <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded font-mono">ID: {selectedUser.id}</span>
                             </div>
                         </div>
                    </div>
                    <button
                      onClick={() => setSelectedUserId(null)}
                      className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition"
                    >
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* REQUIREMENT: Horizontal Process Flow (Node + Line) */}
                <section className="mb-10">
                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-6 border-l-4 border-indigo-500 pl-3">
                        流程进度 (Process Flow)
                    </h3>

                    <div className="relative flex items-center justify-between px-4">
                        {/* Background Line */}
                        <div className="absolute left-0 right-0 top-1/2 h-0.5 bg-gray-200 -z-10 mx-8"></div>

                        {currentSteps.map((step, idx) => {
                            const isCompleted = step.status === 'COMPLETED';
                            const isCurrent = step.status === 'CURRENT';

                            return (
                                <div key={step.id} className="flex flex-col items-center bg-white px-2">
                                    <div
                                      className={`
                                        w-10 h-10 rounded-full flex items-center justify-center border-2 z-10 transition-all duration-300
                                        ${isCompleted
                                            ? 'bg-green-100 border-green-500 text-green-600'
                                            : isCurrent
                                                ? 'bg-blue-100 border-blue-500 text-blue-600 scale-110 shadow-lg'
                                                : 'bg-white border-gray-300 text-gray-300'}
                                      `}
                                    >
                                        {isCompleted ? <CheckCircle2 className="w-5 h-5" /> :
                                         isCurrent ? <Clock className="w-5 h-5 animate-pulse" /> :
                                         <div className="w-3 h-3 rounded-full bg-gray-300" />}
                                    </div>
                                    <div className="mt-3 text-center">
                                        <div className={`text-xs font-bold ${isCurrent ? 'text-blue-600' : isCompleted ? 'text-green-600' : 'text-gray-400'}`}>
                                            {step.label}
                                        </div>
                                        {step.date && <div className="text-[10px] text-gray-400 mt-0.5">{step.date}</div>}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* Linked Assessment Items */}
                <section className="flex-1">
                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-4 border-l-4 border-indigo-500 pl-3">
                        关联考核项详情
                    </h3>

                    {userConfigs.length > 0 ? (
                        <div className="space-y-3">
                            {userConfigs.map(conf => {
                                const isScore = conf.type === 'score';
                                const isTarget = conf.type === 'target';
                                const statusColor = conf.status === 'approved' ? 'text-green-600 bg-green-50 border-green-100' :
                                                    conf.status === 'pending' ? 'text-amber-600 bg-amber-50 border-amber-100' :
                                                    'text-gray-500 bg-gray-50 border-gray-100';

                                return (
                                    <div key={conf.id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:border-indigo-200 transition">
                                        <div className="flex justify-between items-start mb-2">
                                            <div className="flex items-center gap-2">
                                                {isScore ? <Star className="w-4 h-4 text-amber-500" /> : <FileText className="w-4 h-4 text-blue-500" />}
                                                <span className="font-bold text-sm text-gray-800">
                                                    {conf.extraParams?.itemName || conf.extraParams?.configName || conf.metricId}
                                                </span>
                                            </div>
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusColor}`}>
                                                {conf.status.toUpperCase()}
                                            </span>
                                        </div>

                                        <div className="flex justify-between items-end">
                                            <div className="text-xs text-gray-500">
                                                类型: {isScore ? '主观评分' : isTarget ? '客观目标' : conf.type}
                                                <br/>
                                                周期: {conf.period}
                                            </div>
                                            <div className="text-right">
                                                <div className="text-lg font-mono font-bold text-gray-900">
                                                    {conf.value}
                                                    {isScore && conf.max ? <span className="text-xs text-gray-400 font-normal"> / {conf.max}</span> : ''}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="bg-gray-50 border border-dashed border-gray-200 rounded-xl p-8 text-center text-gray-400">
                            <p className="text-sm">暂无关联的考核配置项</p>
                        </div>
                    )}
                </section>

                <div className="mt-8 pt-6 border-t border-gray-100 flex justify-end">
                    <button
                        onClick={() => setSelectedUserId(null)}
                        className="px-6 py-2 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200 transition text-sm"
                    >
                        关闭详情
                    </button>
                </div>
            </div>
         </div>
       )}
    </div>
  );
};