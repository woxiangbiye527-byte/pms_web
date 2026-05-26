import React, { useState } from 'react';
import { Star, Check, Upload, Download, Edit2, CheckCircle } from 'lucide-react';
import { RoleType, ConfigItem } from '@/types';
import { ExcelImportModal } from '@/components/upload/ExcelImportModal';
import { useAppContext } from '@/store/appStore';
import * as XLSX from 'xlsx';

const EMPLOYEES_TO_SCORE = [
  { id: 1, name: "李四", role: RoleType.INNER_ADMIN, department: "商业一部", metric: "主管能力评分", maxScore: 10, currentScore: null as number | null },
  { id: 2, name: "王五", role: RoleType.BILLER, department: "商业一部", metric: "服务质量", maxScore: 100, currentScore: 92 },
  { id: 3, name: "陈六", role: RoleType.UNIT_HEAD, department: "区域A", metric: "团队领导力", maxScore: 10, currentScore: null as number | null },
  { id: "u_hxy", name: "黄星月", role: RoleType.BILLER, department: "内勤", metric: "manager_score", maxScore: 2, currentScore: null as number | null }
];

export const ScoringView: React.FC = () => {
  const { systemConfigs, setSystemConfigs } = useAppContext();
  const [showImport, setShowImport] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingScoreInput, setEditingScoreInput] = useState<string>('');

  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['员工工号', '员工姓名', '评分项名称', '变量名', '分数', '考核周期']
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "评分模板");
    XLSX.writeFile(wb, "评分导入模板.xlsx");
  };

  const handleImport = (rows: Record<string, string>[]) => {
    const newConfigs: ConfigItem[] = rows.map(r => ({
      id: `score_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      metricId: r['评分项名称'] || r['评分项'] || 'unknown',
      userId: r['员工工号'] || 'unknown_user',
      period: r['考核周期'] || '2023-10',
      value: parseFloat(r['分数']) || 0,
      type: 'score',
      status: 'pending' as const,
      extraParams: { variableKey: r['变量名'] || '' }
    }));

    setSystemConfigs(prev => [...prev, ...newConfigs]);
    alert(`✅ 成功导入 ${newConfigs.length} 条评分数据，状态为待确认，可以修改后确认评分`);
  };

  const handleStartEdit = (config: ConfigItem) => {
    setEditingId(config.id);
    setEditingScoreInput(String(config.value ?? ''));
  };

  const handleSaveScore = (configId: string, maxScore: number) => {
    const parsed = Number(editingScoreInput.trim());
    if (!Number.isFinite(parsed)) {
      alert('请输入合法分数');
      return;
    }
    const nextScore = Math.min(parsed, maxScore);
    setSystemConfigs(prev =>
      prev.map(c => c.id === configId ? { ...c, value: nextScore } : c)
    );
    setEditingId(null);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingScoreInput('');
  };

  const handleConfirmScore = (configId: string) => {
    setSystemConfigs(prev =>
      prev.map(c => c.id === configId ? { ...c, status: 'approved' as const } : c)
    );
    alert(`✅ 评分已确认，不能再修改`);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-indigo-600 rounded-xl p-8 text-white shadow-lg">
         <div className="flex justify-between items-start">
           <div>
             <h2 className="text-2xl font-bold mb-2">评分中心</h2>
             <p className="text-indigo-100 opacity-90">请完成2023年10月的待办人工评分。这些分数将直接影响"第二阶段"的计算逻辑。</p>
           </div>
           <div className="flex items-center gap-3">
             <button
               onClick={handleDownloadTemplate}
               className="flex items-center gap-2 px-4 py-2 bg-white/10 text-white text-sm font-bold rounded-lg hover:bg-white/20 backdrop-blur transition"
             >
               <Download className="w-4 h-4" /> 模板下载
             </button>
             <button
               onClick={() => setShowImport(true)}
               className="flex items-center gap-2 px-4 py-2 bg-white/20 text-white text-sm font-bold rounded-lg hover:bg-white/30 backdrop-blur transition"
             >
               <Upload className="w-4 h-4" /> 批量导入
             </button>
           </div>
         </div>

         <div className="flex gap-6 mt-6">
            <div className="text-center">
               <span className="block text-3xl font-bold">3</span>
               <span className="text-xs uppercase tracking-wide opacity-80">待处理</span>
            </div>
            <div className="text-center">
               <span className="block text-3xl font-bold">12</span>
               <span className="text-xs uppercase tracking-wide opacity-80">已完成</span>
            </div>
         </div>
      </div>

      <div className="space-y-4">
        {EMPLOYEES_TO_SCORE.map((emp) => {
          const scoreConfig = systemConfigs.find(c => c.type === 'score' && c.userId === String(emp.id) && c.metricId === (emp.metric || 'unknown'));
          const displayScore = scoreConfig !== undefined ? scoreConfig.value : emp.currentScore;
          const isPending = scoreConfig?.status === 'pending';
          const isApproved = scoreConfig?.status === 'approved';
          const isEditing = editingId === scoreConfig?.id;

          return (
          <div key={emp.id} className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between group hover:border-indigo-300 transition-all">
             <div className="flex items-center gap-4">
               <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold ${displayScore !== null ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                 {emp.name.charAt(0)}
               </div>
               <div>
                 <h4 className="font-bold text-gray-900">{emp.name}</h4>
                 <div className="flex items-center gap-2 text-sm text-gray-500">
                    <span>{emp.role}</span>
                    <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                    <span>{emp.metric}</span>
                    {scoreConfig && (
                      <>
                        <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${isPending ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}`}>
                          {isPending ? '待确认' : '已确认'}
                        </span>
                      </>
                    )}
                 </div>
               </div>
             </div>

             <div className="flex items-center gap-6">
               <div className="text-right">
                  <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">评分 (满分 {emp.maxScore})</label>
                  {scoreConfig === undefined ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        className="w-20 px-3 py-2 border border-gray-300 rounded-lg text-right font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                        placeholder="0"
                        max={emp.maxScore}
                      />
                    </div>
                  ) : isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        className="w-20 px-3 py-2 border border-indigo-300 rounded-lg text-right font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                        value={editingScoreInput}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const next = e.target.value;
                          if (/^-?\d*(\.\d*)?$/.test(next)) {
                            setEditingScoreInput(next);
                          }
                        }}
                      />
                      <button
                        onClick={() => handleSaveScore(scoreConfig.id, emp.maxScore)}
                        className="p-1.5 bg-green-500 text-white rounded-lg hover:bg-green-600 transition"
                        title="保存"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        className="p-1.5 bg-gray-400 text-white rounded-lg hover:bg-gray-500 transition"
                        title="取消"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <div className="text-xl font-bold text-green-600 flex items-center justify-end gap-2">
                       {scoreConfig.value} {isApproved && <Check className="w-5 h-5" />}
                    </div>
                  )}
               </div>

               <div className="flex items-center gap-2">
                 {scoreConfig === undefined && (
                   <button className="p-3 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition">
                      <Star className="w-5 h-5" />
                   </button>
                 )}
                 {isPending && !isEditing && (
                   <>
                     <button
                       onClick={() => handleStartEdit(scoreConfig!)}
                       className="p-3 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition"
                       title="修改分数"
                     >
                       <Edit2 className="w-5 h-5" />
                     </button>
                     <button
                       onClick={() => handleConfirmScore(scoreConfig.id)}
                       className="px-4 py-3 bg-green-500 text-white text-sm font-bold rounded-lg hover:bg-green-600 transition flex items-center gap-2"
                       title="确认评分"
                     >
                       <CheckCircle className="w-5 h-5" /> 确认
                     </button>
                   </>
                 )}
               </div>
             </div>
          </div>
        )})}
      </div>

      <ExcelImportModal
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        title="评分数据导入"
        expectedColumns={['员工工号', '员工姓名', '评分项名称', '变量名', '分数', '考核周期']}
        onImport={handleImport}
      />
    </div>
  );
};
