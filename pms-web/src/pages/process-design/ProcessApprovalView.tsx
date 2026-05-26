import React, { useState, useEffect, useMemo } from 'react';
import {
    CheckSquare, CheckCircle2, XCircle, Calendar, Star, Clock, Hash, Award,
    Settings2, AlertCircle, Target, ArrowRight, X, Save, Users, Building2,
    Edit3, ChevronRight
} from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { ConfigItem, RoleType } from '@/types';

type CenterTab = 'target_fill' | 'score_approval';

export const ProcessApprovalView: React.FC = () => {
    const { systemConfigs, setSystemConfigs, users, metrics, targetDefinitions, personTargets, setPersonTargets } = useAppContext();

    const [activeTab, setActiveTab] = useState<CenterTab>('target_fill');

    // ── Scoring state ──
    const [viewMode, setViewMode] = useState<'LIST' | 'BATCH'>('LIST');
    const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
    const [scoreInputs, setScoreInputs] = useState<Record<string, number>>({});
    const [gradeInputs, setGradeInputs] = useState<Record<string, string>>({});

    // ── Target-fill state ──
    const [selectedDefId, setSelectedDefId] = useState<string | null>(null);
    const [fillInputs, setFillInputs] = useState<Record<string, number>>({});
    const [showSaveSuccess, setShowSaveSuccess] = useState(false);

    const pendingScores = useMemo(() => systemConfigs.filter(c => c.type === 'score' && c.status === 'pending'), [systemConfigs]);
    const approvedScores = useMemo(() => systemConfigs.filter(c => c.type === 'score' && (c.status === 'approved' || c.status === 'rejected')), [systemConfigs]);

    const distributedDefs = useMemo(() => targetDefinitions.filter(d => d.distributionStatus === 'distributed' || d.distributionStatus === 'confirmed'), [targetDefinitions]);
    const selectedDef = useMemo(() => distributedDefs.find(d => d.id === selectedDefId) ?? null, [distributedDefs, selectedDefId]);

    // Initialize fill inputs when a target is selected
    useEffect(() => {
        if (!selectedDef) { setFillInputs({}); return; }
        const init: Record<string, number> = {};
        selectedDef.appliedUserIds.forEach(uid => {
            const pt = personTargets.find(p => p.targetDefinitionId === selectedDef.id && p.userId === uid);
            init[uid] = pt?.value ?? 0;
        });
        setFillInputs(init);
    }, [selectedDef, personTargets]);

    const handleSaveFill = () => {
        if (!selectedDef) return;
        const now = new Date().toISOString();
        setPersonTargets(prev => {
            const next = prev.filter(p => p.targetDefinitionId !== selectedDef.id);
            selectedDef.appliedUserIds.forEach(uid => {
                next.push({
                    id: `pt_${selectedDef.id}_${uid}`,
                    targetDefinitionId: selectedDef.id,
                    userId: uid,
                    value: fillInputs[uid] ?? 0,
                    filledBy: '系统管理员',
                    filledAt: now,
                    status: 'filled',
                });
            });
            return next;
        });
        setShowSaveSuccess(true);

    };

    // ── Score handlers ──
    const handleScoreChange = (id: string, val: string) => setScoreInputs(prev => ({ ...prev, [id]: Number(val) }));
    const handleGradeChange = (id: string, grade: string) => {
        const mapping: Record<string, number> = { 'S': 100, 'A': 90, 'B': 80, 'C': 70, 'D': 60 };
        setScoreInputs(prev => ({ ...prev, [id]: mapping[grade] }));
        setGradeInputs(prev => ({ ...prev, [id]: grade }));
    };

    const handleApprove = (item: ConfigItem, silent = false) => {
        let score = scoreInputs[item.id];
        const isGrade = item.extraParams?.scoreType === 'GRADE';
        if (score === undefined && !isGrade) score = 0;
        if (score === undefined) { if (!silent) alert(isGrade ? '请选择评级等级' : '请输入有效的评分'); return; }
        if (!isGrade && item.max && score > item.max) { if (!silent) alert(`评分不能超过满分 ${item.max}`); return; }
        setSystemConfigs(prev => prev.map(c => c.id === item.id ? { ...c, value: score, status: 'approved', extraParams: { ...c.extraParams, grade: gradeInputs[item.id] } } : c));
        setScoreInputs(prev => { const n = { ...prev }; delete n[item.id]; return n; });
        setGradeInputs(prev => { const n = { ...prev }; delete n[item.id]; return n; });
        if (selectedTaskId === item.id) setSelectedTaskId(null);
    };

    const handleReject = (id: string) => {
        setSystemConfigs(prev => prev.map(c => c.id === id ? { ...c, status: 'rejected' } : c));
        if (selectedTaskId === id) setSelectedTaskId(null);
    };

    const getPerformanceContext = (userId: string) => {
        const isHigh = userId.charCodeAt(userId.length - 1) % 2 !== 0;
        return [
            { label: '月度销售额', target: 1000000, actual: isHigh ? 1250000 : 850000, unit: '元', desc: '核心KPI' },
            { label: '毛利额', target: 200000, actual: isHigh ? 210000 : 195000, unit: '元', desc: '盈利指标' },
        ];
    };

    // ─────────────────────────────────────────
    // L3 Target Fill Sidebar
    // ─────────────────────────────────────────
    const renderFillSidebar = () => {
        if (!selectedDef) return null;
        const relatedUsers = selectedDef.appliedUserIds.map(uid => users.find(u => u.id === uid)).filter(Boolean) as typeof users;
        return (
            <div className="fixed top-1/2 -translate-y-1/2 right-0 w-[440px] max-h-[85vh] bg-white shadow-2xl z-[90] flex flex-col rounded-l-2xl border-l border-gray-200 animate-slide-in-right">
                {/* Header */}
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50 rounded-tl-2xl flex-shrink-0">
                    <div>
                        <h3 className="font-bold text-gray-900 text-base">{selectedDef.name} 目标填写</h3>
                        <p className="text-xs text-gray-400 mt-0.5">单位：{selectedDef.unit} · 共 {relatedUsers.length} 人</p>
                    </div>
                    <button onClick={() => setSelectedDefId(null)} className="p-2 hover:bg-gray-200 rounded-lg text-gray-400 transition">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-2">
                    {relatedUsers.map(u => (
                        <div key={u.id} className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:border-indigo-100 hover:bg-indigo-50/30 transition">
                            <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center text-xs font-bold text-indigo-700 flex-shrink-0">
                                {u.name.charAt(0)}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="text-sm font-bold text-gray-900 truncate">{u.name}</div>
                                <div className="text-[10px] text-gray-400">{u.departmentId} · {u.role}</div>
                            </div>
                            <div className="relative flex-shrink-0">
                                <input
                                    type="number"
                                    min={0}
                                    value={fillInputs[u.id] ?? 0}
                                    onChange={e => setFillInputs(prev => ({ ...prev, [u.id]: Number(e.target.value) }))}
                                    className="w-32 border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono text-right outline-none focus:ring-2 focus:ring-indigo-400/30 focus:border-indigo-400 transition"
                                />
                                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none">{selectedDef.unit}</span>
                            </div>
                        </div>
                    ))}
                    {relatedUsers.length === 0 && (
                        <div className="text-center py-12 text-gray-400">
                            <Users className="w-10 h-10 mx-auto mb-2 text-gray-200" />
                            <p className="text-sm">该目标没有适用人员</p>
                        </div>
                    )}
                </div>
                {/* Footer */}
                <div className="px-6 py-4 border-t border-gray-100 bg-white rounded-bl-2xl flex-shrink-0">
                    <button onClick={handleSaveFill} className="w-full py-2.5 bg-indigo-600 text-white font-bold text-sm rounded-xl hover:bg-indigo-700 shadow-sm transition flex items-center justify-center gap-2">
                        <Save className="w-4 h-4" /> 保存所有目标值
                    </button>
                </div>
            </div>
        );
    };

    // ─────────────────────────────────────────
    // Tab: Target Fill
    // ─────────────────────────────────────────
    const renderTargetFill = () => (
        <div className="animate-fade-in">
            {distributedDefs.length === 0 ? (
                <div className="bg-white border-2 border-dashed border-gray-200 rounded-2xl p-16 text-center">
                    <Target className="w-14 h-14 text-gray-200 mx-auto mb-3" />
                    <h3 className="font-bold text-gray-500 text-base mb-1">暂无已下放的目标</h3>
                    <p className="text-xs text-gray-400">请先在「配置管理 → 数据配置」中新建指标并下放</p>
                    <div className="flex items-center justify-center gap-1.5 mt-3 text-indigo-500 text-xs font-bold">
                        配置管理 <ArrowRight className="w-3.5 h-3.5" /> 数据配置 <ArrowRight className="w-3.5 h-3.5" /> 下放
                    </div>
                </div>
            ) : (
                <div className="space-y-3">
                    {distributedDefs.map(def => {
                        const pts = personTargets.filter(p => p.targetDefinitionId === def.id);
                        const filled = pts.filter(p => p.status === 'filled').length;
                        const total = def.appliedUserIds.length;
                        const pct = total > 0 ? Math.round((filled / total) * 100) : 0;
                        const isSelected = selectedDefId === def.id;

                        return (
                            <div key={def.id}
                                className={`bg-white rounded-2xl border-2 p-5 cursor-pointer transition-all duration-200 ${isSelected ? 'border-indigo-500 shadow-md bg-indigo-50/30' : 'border-gray-200 hover:border-indigo-200 hover:shadow-sm'}`}
                                onClick={() => setSelectedDefId(isSelected ? null : def.id)}
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${isSelected ? 'bg-indigo-600' : 'bg-indigo-100'}`}>
                                            <Target className={`w-5 h-5 ${isSelected ? 'text-white' : 'text-indigo-600'}`} />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="font-bold text-gray-900 text-sm">{def.name}
                                                <span className="text-gray-400 font-normal ml-1 text-xs">({def.unit})</span>
                                            </h3>
                                            <p className="text-[10px] text-gray-400 truncate">{def.description || def.period + (def.periodEnd ? ` ~ ${def.periodEnd}` : '')}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 flex-shrink-0">
                                        {/* Progress */}
                                        <div className="text-right">
                                            <div className="text-sm font-bold text-gray-900">{filled} / {total}</div>
                                            <div className="text-[10px] text-gray-400">已填写</div>
                                        </div>
                                        <div className="w-20">
                                            <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                                <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                                            </div>
                                            <div className="text-[10px] text-indigo-600 font-bold mt-0.5 text-center">{pct}%</div>
                                        </div>
                                        <ChevronRight className={`w-4 h-4 text-gray-400 transition-transform ${isSelected ? 'rotate-90' : ''}`} />
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            {/* Sidebar */}
            {selectedDefId && renderFillSidebar()}
        </div>
    );

    // ─────────────────────────────────────────
    // HUD Sidebar (Score)
    // ─────────────────────────────────────────
    const renderHUD = () => {
        if (!selectedTaskId) return null;
        const item = pendingScores.find(i => i.id === selectedTaskId);
        if (!item) return null;
        const user = users.find(u => u.id === item.userId);
        const metric = metrics.find(m => m.id === item.metricId);
        const displayName = item.extraParams?.configName || metric?.name || '未知项目';
        const isGrade = item.extraParams?.scoreType === 'GRADE';
        const perfData = getPerformanceContext(item.userId || '');

        return (
            <div className="fixed inset-y-0 right-0 w-[480px] bg-white shadow-2xl border-l border-gray-200 z-50 flex flex-col animate-slide-in-right">
                <div className="p-6 border-b border-gray-100 flex justify-between items-start bg-gray-50">
                    <div className="flex gap-4">
                        <div className="w-14 h-14 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 font-bold text-xl">
                            {user?.name.charAt(0)}
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-gray-900">{user?.name}</h3>
                            <p className="text-sm text-gray-500">{user?.departmentId} · {user?.role}</p>
                            <div className="mt-2 flex items-center gap-2">
                                <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs font-bold rounded">{displayName}</span>
                                <span className="text-xs text-gray-400">{item.period}</span>
                            </div>
                        </div>
                    </div>
                    <button onClick={() => setSelectedTaskId(null)} className="p-2 text-gray-400 hover:bg-gray-200 rounded-full transition"><XCircle className="w-6 h-6" /></button>
                </div>
                <div className="flex-1 overflow-y-auto p-6 space-y-8">
                    {/* Scoring */}
                    <div className="bg-indigo-50/50 p-5 rounded-xl border border-indigo-100">
                        <label className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2 block">
                            <Star className="w-4 h-4 text-amber-500 fill-current" /> 请打分 / 评级
                        </label>
                        {isGrade ? (
                            <div className="flex gap-2">
                                {['S', 'A', 'B', 'C', 'D'].map(g => (
                                    <button key={g} onClick={() => handleGradeChange(item.id, g)}
                                        className={`flex-1 py-3 rounded-lg font-bold text-sm border-2 transition-all ${gradeInputs[item.id] === g ? 'bg-indigo-600 border-indigo-600 text-white shadow-md scale-105' : 'bg-white border-gray-200 text-gray-600 hover:border-indigo-300'}`}>
                                        {g}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="flex items-center gap-3">
                                <input type="range" min={0} max={item.max || 100} value={scoreInputs[item.id] || 0}
                                    onChange={e => handleScoreChange(item.id, e.target.value)}
                                    className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-600" />
                                <div className="w-20 relative">
                                    <input type="number" value={scoreInputs[item.id] ?? 0}
                                        onChange={e => handleScoreChange(item.id, e.target.value)}
                                        className="w-full pl-3 pr-8 py-2 border-2 border-indigo-100 rounded-lg text-lg font-bold text-indigo-700 outline-none focus:border-indigo-500" />
                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400">分</span>
                                </div>
                            </div>
                        )}
                    </div>
                    {/* Perf context */}
                    <div>
                        <h4 className="text-xs font-bold text-gray-500 uppercase mb-4 flex items-center gap-2"><Target className="w-4 h-4" /> 目标 vs 实际</h4>
                        {perfData.map((d, i) => {
                            const pct = Math.min((d.actual / d.target) * 100, 100);
                            const ok = d.actual >= d.target;
                            return (
                                <div key={i} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm mb-3">
                                    <div className="flex justify-between items-start mb-2">
                                        <div><div className="text-sm font-bold">{d.label}</div><div className="text-[10px] text-gray-400">{d.desc}</div></div>
                                        <div className={ok ? 'text-green-700' : 'text-amber-700'}>
                                            <div className="text-lg font-bold font-mono">{d.actual.toLocaleString()} <span className="text-xs font-normal text-gray-400">/ {d.target.toLocaleString()} {d.unit}</span></div>
                                        </div>
                                    </div>
                                    <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden mb-1">
                                        <div className={`h-full rounded-full ${ok ? 'bg-green-500' : 'bg-amber-500'}`} style={{ width: `${pct}%` }} />
                                    </div>
                                    <div className="text-xs text-right text-gray-400">达成率 <span className={`font-bold ${ok ? 'text-green-600' : 'text-gray-600'}`}>{(d.actual / d.target * 100).toFixed(1)}%</span></div>
                                </div>
                            );
                        })}
                    </div>
                    <div className="bg-blue-50 p-4 rounded-lg flex gap-3 items-start">
                        <AlertCircle className="w-4 h-4 text-blue-500 mt-0.5" />
                        <div><h5 className="text-xs font-bold text-blue-700 mb-1">评分参考</h5><p className="text-[10px] text-blue-600">请依据上方客观数据打分。S级建议达成率超120%。</p></div>
                    </div>
                </div>
                <div className="p-6 border-t border-gray-100 flex gap-3">
                    <button onClick={() => handleReject(item.id)} className="flex-1 py-3 text-red-600 bg-red-50 hover:bg-red-100 rounded-xl font-bold text-sm transition">驳回</button>
                    <button onClick={() => handleApprove(item)} className="flex-[2] py-3 bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl font-bold text-sm shadow-sm transition flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-5 h-5" /> 确认提交
                    </button>
                </div>
            </div>
        );
    };

    // ─────────────────────────────────────────
    // Tab: Score Approval (simplified)
    // ─────────────────────────────────────────
    const renderScoreApproval = () => (
        <div className="space-y-6 animate-fade-in">
            {renderHUD()}
            <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3">
                    <div className="bg-amber-100 p-2 rounded-lg"><Clock className="w-5 h-5 text-amber-700" /></div>
                    <div>
                        <h2 className="text-base font-bold text-gray-900">待办评分</h2>
                        <p className="text-xs text-gray-500">待处理：<span className="font-bold text-amber-600">{pendingScores.length}</span></p>
                    </div>
                </div>
                <div className="flex bg-gray-100 p-1 rounded-lg">
                    {(['LIST', 'BATCH'] as const).map(m => (
                        <button key={m} onClick={() => setViewMode(m)}
                            className={`px-3 py-1.5 text-xs font-bold rounded-md transition ${viewMode === m ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                            {m === 'LIST' ? '列表视图' : '批量表格'}
                        </button>
                    ))}
                </div>
            </div>

            {pendingScores.length === 0 ? (
                <div className="bg-white p-12 rounded-xl border border-dashed border-gray-200 text-center text-gray-400 flex flex-col items-center">
                    <CheckSquare className="w-10 h-10 text-gray-300 mb-3" />
                    <h3 className="font-bold text-gray-900">太棒了！</h3>
                    <p className="mt-1 text-sm">当前没有待处理的评分任务。</p>
                </div>
            ) : viewMode === 'LIST' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {pendingScores.map(item => {
                        const user = users.find(u => u.id === item.userId);
                        const displayName = item.extraParams?.configName || metrics.find(m => m.id === item.metricId)?.name || '未知项目';
                        const isGrade = item.extraParams?.scoreType === 'GRADE';
                        return (
                            <div key={item.id} className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm relative overflow-hidden group hover:shadow-md transition">
                                <div className="absolute top-0 left-0 w-1 h-full bg-amber-400" />
                                <div className="flex justify-between items-start mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center font-bold text-gray-600">{user?.name.charAt(0)}</div>
                                        <div><div className="font-bold text-gray-900">{user?.name}</div><div className="text-xs text-gray-500">{user?.departmentId}</div></div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-xs text-gray-400 flex items-center gap-1"><Calendar className="w-3 h-3" /> {item.period}</div>
                                        <span className="bg-amber-50 text-amber-600 text-[10px] font-bold px-2 py-0.5 rounded border border-amber-100 mt-1 block">待评分</span>
                                    </div>
                                </div>
                                <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 mb-4 flex justify-between">
                                    <div><div className="text-xs text-gray-500 mb-0.5">评分项目</div><div className="font-bold text-gray-800 text-sm">{displayName}</div></div>
                                    {isGrade ? <span className="text-[10px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-bold"><Award className="w-3 h-3 inline mr-1" />等级制</span>
                                        : <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold"><Hash className="w-3 h-3 inline mr-1" />分值制</span>}
                                </div>
                                <div className="flex gap-2">
                                    <button onClick={() => setSelectedTaskId(item.id)} className="flex-1 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold hover:bg-indigo-700 transition flex items-center justify-center gap-2">
                                        <Settings2 className="w-4 h-4" /> 开始评分
                                    </button>
                                    <button onClick={() => handleReject(item.id)} className="px-3 py-2 text-red-500 hover:bg-red-50 rounded-lg text-sm font-bold transition border border-transparent hover:border-red-100">驳回</button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <div className="p-4 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
                        <h3 className="font-bold text-gray-700">批量评分表 <span className="text-xs text-gray-400 ml-2">共 {pendingScores.length} 人</span></h3>
                    </div>
                    <table className="w-full text-sm text-left">
                        <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 w-48">员工姓名</th>
                                <th className="px-6 py-3">评分项目</th>
                                <th className="px-6 py-3 w-64">评分 / 评级</th>
                                <th className="px-6 py-3 text-right">操作</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {pendingScores.map(item => {
                                const user = users.find(u => u.id === item.userId);
                                const isGrade = item.extraParams?.scoreType === 'GRADE';
                                return (
                                    <tr key={item.id} className="hover:bg-gray-50 group">
                                        <td className="px-6 py-3 font-medium text-gray-900">{user?.name}<div className="text-xs text-gray-400 font-normal">{user?.departmentId}</div></td>
                                        <td className="px-6 py-3 text-gray-600">{item.extraParams?.configName || item.metricId}</td>
                                        <td className="px-6 py-3">
                                            {isGrade ? (
                                                <div className="flex gap-1">{['S', 'A', 'B', 'C'].map(g => (
                                                    <button key={g} onClick={() => handleGradeChange(item.id, g)}
                                                        className={`w-8 h-8 rounded border text-xs font-bold transition ${gradeInputs[item.id] === g ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-200 text-gray-500 hover:border-indigo-300'}`}>{g}</button>
                                                ))}</div>
                                            ) : (
                                                <input type="number" value={scoreInputs[item.id] ?? ''} onChange={e => handleScoreChange(item.id, e.target.value)}
                                                    className="w-24 border border-gray-300 rounded px-2 py-1.5 text-sm outline-none focus:border-indigo-500 font-mono" placeholder={`Max ${item.max}`} />
                                            )}
                                        </td>
                                        <td className="px-6 py-3 text-right opacity-0 group-hover:opacity-100 transition">
                                            <button onClick={() => handleApprove(item, true)} className="text-indigo-600 hover:underline text-xs font-bold mr-3">提交</button>
                                            <button onClick={() => handleReject(item.id)} className="text-red-500 hover:underline text-xs">驳回</button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {/* History */}
            <section className="mt-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="bg-gray-100 p-2 rounded-lg"><CheckCircle2 className="w-5 h-5 text-gray-600" /></div>
                    <h2 className="text-base font-bold text-gray-900">审批历史</h2>
                </div>
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
                            <tr><th className="px-6 py-3">申请人</th><th className="px-6 py-3">项目</th><th className="px-6 py-3">周期</th><th className="px-6 py-3">得分/评级</th></tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {approvedScores.map(item => {
                                const user = users.find(u => u.id === item.userId);
                                const displayName = item.extraParams?.configName || metrics.find(m => m.id === item.metricId)?.name || '未知';
                                const isGrade = item.extraParams?.scoreType === 'GRADE';
                                return (
                                    <tr key={item.id} className="hover:bg-gray-50">
                                        <td className="px-6 py-4 font-medium">{user?.name}</td>
                                        <td className="px-6 py-4 text-gray-600">{displayName}</td>
                                        <td className="px-6 py-4 text-gray-400 text-xs font-mono">{item.period}</td>
                                        <td className="px-6 py-4">
                                            {item.status === 'approved'
                                                ? <span className="text-green-600 font-bold flex items-center gap-1">{isGrade ? <><span className="bg-purple-100 text-purple-700 px-1.5 rounded mr-1">{item.extraParams?.grade || 'N/A'}</span><span className="text-gray-400 font-normal text-xs">({item.value})</span></> : <>{item.value}<span className="text-gray-400 font-normal">/ {item.max}</span></>}<CheckCircle2 className="w-4 h-4 ml-1" /></span>
                                                : <span className="text-red-500 font-bold flex items-center gap-1">已驳回 <XCircle className="w-4 h-4" /></span>}
                                        </td>
                                    </tr>
                                );
                            })}
                            {approvedScores.length === 0 && <tr><td colSpan={4} className="px-6 py-8 text-center text-gray-400">暂无历史记录</td></tr>}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );

    // ─────────────────────────────────────────
    return (
        <div className="space-y-6 pb-20 animate-fade-in">
            {/* Page Header */}
            <div className="flex items-center gap-4 bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
                <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-xl flex items-center justify-center shadow-md">
                    <Target className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1">
                    <h1 className="text-lg font-black text-gray-900">目标与评价中心</h1>
                    <p className="text-xs text-gray-400">填写人员目标值，并进行评分审批</p>
                </div>
                {/* Tab Switcher */}
                <div className="flex bg-gray-100 p-1 rounded-xl">
                    <button onClick={() => setActiveTab('target_fill')}
                        className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition ${activeTab === 'target_fill' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                        <Edit3 className="w-3.5 h-3.5" /> 目标填写
                    </button>
                    <button onClick={() => setActiveTab('score_approval')}
                        className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition ${activeTab === 'score_approval' ? 'bg-white text-amber-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                        <Star className="w-3.5 h-3.5" /> 评分审批
                        {pendingScores.length > 0 && <span className="bg-amber-500 text-white rounded-full text-[10px] w-4 h-4 flex items-center justify-center">{pendingScores.length}</span>}
                    </button>
                </div>
            </div>

            {activeTab === 'target_fill' ? renderTargetFill() : renderScoreApproval()}

            {/* 保存成功弹窗 */}
            {showSaveSuccess && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center" onClick={() => setShowSaveSuccess(false)}>
                    <div className="absolute inset-0 bg-black/20" />
                    <div className="relative bg-white rounded-2xl shadow-2xl px-10 py-8 flex flex-col items-center gap-4 animate-fade-in border border-gray-200" onClick={e => e.stopPropagation()}>
                        <div className="w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center">
                            <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                        </div>
                        <p className="text-base font-bold text-gray-900">保存成功</p>
                        <p className="text-xs text-gray-400">目标值已成功保存</p>
                        <button onClick={() => setShowSaveSuccess(false)} className="mt-1 px-8 py-2 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 transition shadow-sm">
                            确定
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};