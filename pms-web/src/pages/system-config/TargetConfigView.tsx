import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Plus, X, Save, Trash2, Target, Calendar, ArrowLeft,
    Hash, BellRing, Workflow, GitMerge, Edit2, AlertCircle
} from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { TargetDefinition, DistributionStatus } from '@/types';
import { ConfirmDialog, useConfirmDialog } from '@/components/modal/ConfirmDialog';
import { createTarget, deleteTarget, getTargets, updateTarget } from '@/api/targetApi';
import { MonthDimensionPicker } from '@/components/month-dimension/MonthDimensionPicker';
import { currentMonthInShanghai, extractMonthValue, normalizeMonthValue, splitYearMonth } from '@/services/periodDimension';

// 鈹€鈹€ helpers 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
const genId = () => `td_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
const genVarKey = (name: string) =>
    'target_' + name.toLowerCase().replace(/[^\w\u4e00-\u9fa5]/g, '_').slice(0, 20);

const STATUS_LABELS: Record<DistributionStatus, { label: string; cls: string }> = {
    draft: { label: '草稿', cls: 'bg-gray-100 text-gray-500' },
    distributed: { label: '已启用', cls: 'bg-blue-100 text-blue-700' },
    confirmed: { label: '已确认', cls: 'bg-emerald-100 text-emerald-700' },
};

function emptyDef(): TargetDefinition {
    const m = currentMonthInShanghai();
    return {
        id: genId(),
        backendId: undefined,
        name: '',
        description: '',
        unit: '元',
        period: m,
        periodEnd: m,
        distributionStatus: 'draft',
        createdBy: '系统管理员',
        createdAt: new Date().toISOString(),
        variableKey: '',
    };
}

const StatusBadge: React.FC<{ status: DistributionStatus }> = ({ status }) => {
    const { label, cls } = STATUS_LABELS[status];
    return <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${cls}`}>{label}</span>;
};

// 鈹€鈹€ Toast 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
const Toast: React.FC<{ msg: string; onClose: () => void }> = ({ msg, onClose }) => (
    <div className="fixed top-6 right-6 z-[999] animate-fade-in">
        <div className="flex items-center gap-3 bg-white border border-emerald-200 rounded-2xl shadow-2xl px-5 py-4 max-w-xs">
            <BellRing className="w-5 h-5 text-emerald-500 flex-shrink-0" />
            <p className="text-sm text-gray-800 flex-1">{msg}</p>
            <button onClick={onClose} className="text-gray-300 hover:text-gray-500"><X className="w-4 h-4" /></button>
        </div>
    </div>
);

export interface TargetConfigViewProps {
    /** YYYY-MM锛岀洰鏍囧垪琛ㄦ寜涓庢湰鏈堥噸鍙犵殑 period 杩囨护 */
    maintenanceMonth: string;
}

// 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
// Main View
// 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
export const TargetConfigView: React.FC<TargetConfigViewProps> = ({ maintenanceMonth }) => {
    const { targetDefinitions, setTargetDefinitions, processes, calculationScope } = useAppContext();
    const { showConfirm, dialogProps } = useConfirmDialog();

    const [view, setView] = useState<'list' | 'edit'>('list');
    const [editing, setEditing] = useState<TargetDefinition | null>(null);
    const [toast, setToast] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [apiError, setApiError] = useState<string | null>(null);
    const [pendingCountMap, setPendingCountMap] = useState<Map<number, number>>(new Map());

    // 鍒嗛〉 + keyword锛堟寜褰撳墠椤靛睍绀猴級
    const [targetPage, setTargetPage] = useState(1);
    const [targetPageSize, setTargetPageSize] = useState(20);
    const [targetTotal, setTargetTotal] = useState(0);
    const [targetKeyword, setTargetKeyword] = useState('');
    const initYM = normalizeMonthValue(maintenanceMonth) || maintenanceMonth;
    // 鑰冩牳鍛ㄦ湡绛涢€夛細寮€濮嬫湀浠?~ 缁撴潫鏈堜唤锛堝彧绮剧‘鍒版湀浠斤級
    const [periodRangeStart, setPeriodRangeStart] = useState(initYM);
    const [periodRangeEnd, setPeriodRangeEnd] = useState(initYM);
    const targetPageSizeOptions = [5, 10, 20, 50];
    const targetTotalPages = Math.max(1, Math.ceil(targetTotal / targetPageSize));

    const showToast = (msg: string) => {
        setToast(msg);
        setTimeout(() => setToast(null), 2500);
    };

    const toDateInput = (val: any) => {
        if (!val) return '';
        if (typeof val === 'string') return val.slice(0, 10);
        try {
            const d = new Date(val);
            if (Number.isNaN(d.getTime())) return '';
            return d.toISOString().slice(0, 10);
        } catch {
            return '';
        }
    };

    const toMonthInput = (val: any) =>
        extractMonthValue(val) || normalizeMonthValue(toDateInput(val)) || String(toDateInput(val) || '').slice(0, 7);

    const backendStatusToDistribution = (status: string): DistributionStatus => {
        if (status === 'ACTIVE') return 'distributed';
        if (status === 'CONFIRMED') return 'confirmed';
        return 'draft';
    };

    const distributionToBackendStatus = (ds: DistributionStatus): 'DRAFT' | 'ACTIVE' | 'CONFIRMED' => {
        if (ds === 'distributed') return 'ACTIVE';
        if (ds === 'confirmed') return 'CONFIRMED';
        return 'DRAFT';
    };

    useEffect(() => {
        setPeriodRangeStart(initYM);
        setPeriodRangeEnd(initYM);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [maintenanceMonth]);

    // 鍒嗛〉 + keyword + 鏃堕棿鍖洪棿鍔犺浇鐩爣閰嶇疆鍒楄〃
    useEffect(() => {
        const load = async () => {
            setIsLoading(true);
            setApiError(null);
            try {
                const start = normalizeMonthValue(periodRangeStart) || periodRangeStart;
                const end = normalizeMonthValue(periodRangeEnd) || periodRangeEnd;
                const statsYm = splitYearMonth(start);
                const res = await getTargets({
                    page: targetPage,
                    page_size: targetPageSize,
                    keyword: targetKeyword,
                    department: calculationScope?.department,
                    ...(start && end ? { period_month_start: start, period_month_end: end } : {}),
                    ...(statsYm ? { progress_year: statsYm.year, progress_month: statsYm.month } : {}),
                });
                const list = res.data.data?.items ?? [];
                const nextDefs: TargetDefinition[] = list.map(t => ({
                    id: String(t.id),
                    backendId: t.id,
                    name: t.name,
                    description: t.description || '',
                    unit: t.unit,
                    period: toMonthInput(t.period_start),
                    periodEnd: toMonthInput(t.period_end),
                    distributionStatus: backendStatusToDistribution(t.status),
                    createdBy: t.created_by || 'system',
                    createdAt: t.created_at || new Date().toISOString(),
                    variableKey: t.variable_key,
                }));
                const nextPendingMap = new Map<number, number>();
                list.forEach(t => {
                    nextPendingMap.set(t.id, Number(t.pending_count ?? 0));
                });
                setTargetDefinitions(nextDefs);
                setPendingCountMap(nextPendingMap);
                setTargetTotal(res.data.data?.total ?? 0);
            } catch (e: any) {
                setApiError(e?.response?.data?.message || e?.message || '加载目标配置失败');
            } finally {
                setIsLoading(false);
            }
        };
        load();
    }, [setTargetDefinitions, targetPage, targetPageSize, targetKeyword, calculationScope?.department, periodRangeStart, periodRangeEnd]);

    useEffect(() => {
        setTargetPage(1);
    }, [maintenanceMonth, calculationScope?.department]);

    // 鈹€鈹€ CRUD 鈹€鈹€
    const handleNew = () => { setEditing(emptyDef()); setView('edit'); };
    const handleEdit = (def: TargetDefinition) => { setEditing(JSON.parse(JSON.stringify(def))); setView('edit'); };
    const handleDelete = (id: string, name: string) => {
        const def = targetDefinitions.find(d => d.id === id);
        const backendId = def?.backendId;
        showConfirm({
            title: '删除目标',
            message: `确定要删除目标 "${name}" 吗？此操作不可撤销。`,
            confirmText: '删除',
            onConfirm: async () => {
                if (!backendId) {
                    setTargetDefinitions(prev => prev.filter(d => d.id !== id));
                    return;
                }
                try {
                    setIsLoading(true);
                    await deleteTarget(backendId);
                    setTargetDefinitions(prev => prev.filter(d => d.backendId !== backendId));
                    showToast('目标已删除');
                } catch (e: any) {
                    setApiError(e?.response?.data?.message || e?.message || '删除失败');
                } finally {
                    setIsLoading(false);
                }
            },
        });
    };
    const handleSave = async () => {
        if (!editing) return;
        if (!editing.name.trim()) { alert('请填写目标名称'); return; }
        const ps = normalizeMonthValue(editing.period) || editing.period.trim();
        const pe = normalizeMonthValue(editing.periodEnd) || editing.periodEnd.trim();
        if (!ps || !pe) { alert('请选择考核开始月份与结束月份'); return; }
        if (ps > pe) { alert('结束月份不能早于开始月份'); return; }
        const withKey = {
            ...(editing.variableKey ? editing : { ...editing, variableKey: genVarKey(editing.name) }),
            period: ps,
            periodEnd: pe,
        };
        const dept = (calculationScope?.department ?? '').trim();
        try {
            setIsLoading(true);
            setApiError(null);
            if (withKey.backendId) {
                const res = await updateTarget(withKey.backendId, {
                    name: withKey.name,
                    unit: withKey.unit,
                    variableKey: withKey.variableKey,
                    period: withKey.period,
                    periodEnd: withKey.periodEnd,
                    description: withKey.description,
                    status: distributionToBackendStatus(withKey.distributionStatus),
                    department: dept,
                });
                const t = res.data.data!;
                const saved: TargetDefinition = {
                    ...withKey,
                    backendId: t.id,
                    id: String(t.id),
                    variableKey: t.variable_key,
                    period: toMonthInput(t.period_start),
                    periodEnd: toMonthInput(t.period_end),
                    distributionStatus: backendStatusToDistribution(t.status),
                    createdBy: t.created_by || withKey.createdBy,
                    createdAt: t.created_at || withKey.createdAt,
                };
                setTargetDefinitions(prev => prev.map(d => d.backendId === saved.backendId ? saved : d));
            } else {
                const res = await createTarget({
                    name: withKey.name,
                    unit: withKey.unit,
                    variableKey: withKey.variableKey,
                    period: withKey.period,
                    periodEnd: withKey.periodEnd,
                    description: withKey.description,
                    department: dept,
                });
                const t = res.data.data!;
                const saved: TargetDefinition = {
                    ...withKey,
                    backendId: t.id,
                    id: String(t.id),
                    variableKey: t.variable_key,
                    period: toMonthInput(t.period_start),
                    periodEnd: toMonthInput(t.period_end),
                    distributionStatus: backendStatusToDistribution(t.status),
                    createdBy: t.created_by || withKey.createdBy,
                    createdAt: t.created_at || withKey.createdAt,
                };
                setTargetDefinitions(prev => [saved, ...prev]);
            }
            setView('list');
            setEditing(null);
            showToast('目标保存成功');
        } catch (e: any) {
            setApiError(e?.response?.data?.message || e?.message || '保存失败');
        } finally {
            setIsLoading(false);
        }
    };

    const toggleStatus = (id: string) => {
        const def = targetDefinitions.find(d => d.id === id);
        if (!def?.backendId) return;
        const next: DistributionStatus = def.distributionStatus === 'draft' ? 'distributed' : 'draft';
        (async () => {
            try {
                setIsLoading(true);
                setApiError(null);
                const res = await updateTarget(def.backendId!, {
                    status: distributionToBackendStatus(next),
                });
                const t = res.data.data!;
                setTargetDefinitions(prev => prev.map(d => d.backendId === def.backendId ? ({
                    ...d,
                    distributionStatus: backendStatusToDistribution(t.status),
                }) : d));
            } catch (e: any) {
                setApiError(e?.response?.data?.message || e?.message || '状态更新失败');
            } finally {
                setIsLoading(false);
            }
        })();
    };

    // 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€ RENDER: EDIT 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
    const renderEdit = () => {
        if (!editing) return null;
        const isNew = !targetDefinitions.find(d => d.id === editing.id);
        return (
            <div className="animate-fade-in space-y-5">
                {/* Header */}
                <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex items-center gap-3">
                    <button onClick={() => { setView('list'); setEditing(null); }} className="p-2 hover:bg-gray-100 rounded-lg text-gray-400">
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="flex-1">
                        <h2 className="text-lg font-black text-gray-900">{isNew ? '新建目标' : '编辑目标'}</h2>
                        <p className="text-xs text-gray-400">目标将通过流程设计中的「目标下放」步骤关联人员。</p>
                    </div>
                    <button onClick={handleSave} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 shadow-sm transition">
                        <Save className="w-4 h-4" /> 保存
                    </button>
                </div>

                {/* 鎻愮ず淇℃伅 */}
                <div className="flex items-start gap-3 bg-amber-50 border border-amber-100 rounded-xl p-4">
                    <AlertCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-700">目标不再直接绑定部门/岗位/人员。请在<strong>流程设计</strong>的「目标下放」步骤中选择此目标，由流程管控下发范围与通知。</p>
                </div>

                {/* 鍩虹瀛楁 */}
                <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-5">
                    <h4 className="text-sm font-bold text-gray-700 flex items-center gap-2">
                        <Target className="w-4 h-4 text-indigo-500" /> 目标信息
                    </h4>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="col-span-2">
                            <label className="block text-xs font-bold text-gray-500 mb-1.5">目标名称 <span className="text-red-400">*</span></label>
                            <input
                                value={editing.name}
                                onChange={e => setEditing({ ...editing, name: e.target.value, variableKey: genVarKey(e.target.value) })}
                                placeholder="e.g. 月度销售额"
                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1.5">单位</label>
                            <input
                                value={editing.unit}
                                onChange={e => setEditing({ ...editing, unit: e.target.value })}
                                placeholder="e.g. 元 / 件 / %"
                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1.5 flex items-center gap-1">
                                <Hash className="w-3 h-3" /> 规则变量名
                            </label>
                            <input
                                value={editing.variableKey}
                                onChange={e => setEditing({ ...editing, variableKey: e.target.value })}
                                placeholder="自动生成，可手动修改"
                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm font-mono outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition"
                            />
                        </div>

                        <div className="col-span-2">
                            <label className="block text-xs font-bold text-gray-500 mb-1.5">鎻忚堪</label>
                            <textarea
                                value={editing.description}
                                onChange={e => setEditing({ ...editing, description: e.target.value })}
                                rows={2}
                                placeholder="目标说明（选填）"
                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition resize-none"
                            />
                        </div>
                    </div>

                    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5 space-y-4">
                        <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
                            <Calendar className="w-4 h-4 text-indigo-500 shrink-0" /> 考核周期
                        </div>
                        <p className="text-xs text-gray-500">开始和结束月份将作为目标的生效区间（上海时区自然月），并在列表与流程中展示。</p>
                        <div className="flex flex-wrap gap-2">
                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-900">开始月份：{normalizeMonthValue(editing.period) || '-'}</span>
                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-900">结束月份：{normalizeMonthValue(editing.periodEnd) || '-'}</span>
                            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-bold text-gray-700">当前周期：{normalizeMonthValue(editing.period) || '-'} 至 {normalizeMonthValue(editing.periodEnd) || '-'}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 mb-1.5">开始月份</label>
                                <MonthDimensionPicker
                                    tone="indigo"
                                    value={editing.period}
                                    onChange={(v) => setEditing({ ...editing, period: normalizeMonthValue(v) || v })}
                                    className="w-full max-w-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 mb-1.5">结束月份</label>
                                <MonthDimensionPicker
                                    tone="indigo"
                                    value={editing.periodEnd}
                                    onChange={(v) => setEditing({ ...editing, periodEnd: normalizeMonthValue(v) || v })}
                                    className="w-full max-w-none"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    // 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€ RENDER: LIST 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
    const renderList = () => (
        <div className="animate-fade-in">
            {/* Header */}
                <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-xl flex items-center justify-center shadow-md">
                        <Target className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h2 className="text-lg font-black text-gray-900">指标设置字典</h2>
                        <p className="text-xs text-gray-400">定义考核指标基础信息（含目标、扣减项等），由流程设计关联人员范围</p>
                    </div>
                </div>
                    <div className="flex items-center gap-2">
                    <MonthDimensionPicker
                        tone="indigo"
                        value={periodRangeStart}
                        onChange={(v) => {
                            const next = normalizeMonthValue(v) || v;
                            setPeriodRangeStart(next);
                            if (periodRangeEnd && next && String(next) > String(periodRangeEnd)) {
                                setPeriodRangeEnd(next);
                            }
                        }}
                        placeholder="开始月份"
                    />
                    <span className="text-xs font-bold text-gray-400">~</span>
                    <MonthDimensionPicker
                        tone="indigo"
                        value={periodRangeEnd}
                        onChange={(v) => {
                            const next = normalizeMonthValue(v) || v;
                            setPeriodRangeEnd(next);
                            if (periodRangeStart && next && String(periodRangeStart) > String(next)) {
                                setPeriodRangeStart(next);
                            }
                        }}
                        placeholder="结束月份"
                    />
                        <input
                            value={targetKeyword}
                            onChange={(e) => { setTargetKeyword(e.target.value); setTargetPage(1); }}
                        placeholder="关键字搜索（目标名/变量名）"
                            className="w-64 max-w-[40vw] border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                        />
                    <button onClick={handleNew} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 transition shadow-sm">
                        <Plus className="w-4 h-4" /> 新建目标
                    </button>
                </div>
            </div>

            {apiError && (
                <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-xs font-bold rounded-xl flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" /> {apiError}
                </div>
            )}

            {!isLoading && targetDefinitions.length === 0 && (
                <div className="flex flex-col items-center justify-center h-64 bg-white rounded-2xl border-2 border-dashed border-gray-200 gap-3">
                    <Target className="w-12 h-12 text-gray-200" />
                    <p className="font-bold text-gray-400">暂无目标</p>
                    <button onClick={handleNew} className="mt-2 flex items-center gap-2 px-6 py-2 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 transition shadow-sm">
                        <Plus className="w-4 h-4" /> 新建目标
                    </button>
                </div>
            )}

            {targetDefinitions.length > 0 && (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-gray-50 border-b border-gray-100">
                            <tr>
                                <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">目标名称</th>
                                <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">单位</th>
                                <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">规则变量名</th>
                                <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">考核周期</th>
                                <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">鏁版嵁杩涘害</th>
                                <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">状态</th>
                                <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">操作</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {targetDefinitions.map(def => {
                                return (
                                    <tr key={def.id} className="hover:bg-gray-50/60 transition-colors">
                                        <td className="px-5 py-4">
                                            <div className="font-bold text-gray-900">{def.name}</div>
                                            {def.description && <div className="text-xs text-gray-400 truncate max-w-[160px]">{def.description}</div>}
                                        </td>
                                        <td className="px-5 py-4 text-gray-600 text-xs">{def.unit}</td>
                                        <td className="px-5 py-4">
                                            <code className="text-[11px] bg-gray-100 text-indigo-700 px-2 py-0.5 rounded font-mono">{def.variableKey || '-'}</code>
                                        </td>
                                        <td className="px-5 py-4 text-xs text-gray-500">
                                            {def.period && def.periodEnd ? `${normalizeMonthValue(def.period) || def.period} 至 ${normalizeMonthValue(def.periodEnd) || def.periodEnd}` : <span className="text-gray-300">未设置</span>}
                                        </td>
                                        {/* 鏁版嵁杩涘害鍒?*/}
                                        <td className="px-5 py-4">
                                            {(() => {
                                                const pendingCount = pendingCountMap.get(def.backendId || 0) ?? 0;
                                                if (pendingCount === 0) {
                                                    return (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                                                            ✓ 已完成
                                                        </span>
                                                    );
                                                }
                                                return (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700">
                                                        待处理({pendingCount})
                                                    </span>
                                                );
                                            })()}
                                        </td>
                                        <td className="px-5 py-4">
                                            <StatusBadge status={def.distributionStatus} />
                                        </td>
                                        <td className="px-5 py-4">
                                            <div className="flex items-center gap-2">
                                                <button onClick={() => handleEdit(def)} className="p-1.5 hover:bg-indigo-50 rounded-lg text-gray-400 hover:text-indigo-600 transition" title="编辑">
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => toggleStatus(def.id)}
                                                    className={`text-xs px-2.5 py-1 rounded-lg font-bold transition ${def.distributionStatus === 'draft' ? 'bg-blue-50 text-blue-600 hover:bg-blue-100' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                                                    {def.distributionStatus === 'draft' ? '启用' : '停用'}
                                                </button>
                                                <button onClick={() => handleDelete(def.id, def.name)} className="p-1.5 hover:bg-red-50 rounded-lg text-gray-300 hover:text-red-500 transition" title="删除">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>

                    {/* 鍒嗛〉鎺т欢锛堟寜褰撳墠椤靛睍绀猴級 */}
                    <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100">
                        <div className="text-xs text-gray-500">
                            共 {targetTotal} 条 · 第 {targetPage} / {targetTotalPages} 页
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-400 whitespace-nowrap">每页</span>
                                <select
                                    value={targetPageSize}
                                    onChange={(e) => {
                                        const next = Number(e.target.value);
                                        setTargetPageSize(next);
                                        setTargetPage(1);
                                    }}
                                    className="border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none bg-white"
                                >
                                    {targetPageSizeOptions.map(s => (
                                        <option key={s} value={s}>{s}</option>
                                    ))}
                                </select>
                            </div>
                            <button
                                disabled={targetPage <= 1}
                                onClick={() => setTargetPage(p => Math.max(1, p - 1))}
                                className={`px-3 py-1.5 text-xs rounded-lg border transition ${targetPage <= 1 ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100'}`}
                            >
                                上一页
                            </button>
                            <button
                                disabled={targetPage >= targetTotalPages}
                                onClick={() => setTargetPage(p => Math.min(targetTotalPages, p + 1))}
                                className={`px-3 py-1.5 text-xs rounded-lg border transition ${targetPage >= targetTotalPages ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100'}`}
                            >
                                下一页
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );

    return (
        <div>
            {view === 'list' ? renderList() : renderEdit()}
            {toast && <Toast msg={toast} onClose={() => setToast(null)} />}
            <ConfirmDialog {...dialogProps} />
        </div>
    );
};
