import React, { useState, useCallback, useMemo } from 'react';
import {
    Plus, X, Save, Trash2, Calculator, Package, Settings,
    ChevronRight, ToggleLeft, ToggleRight, Percent, Coins, Calendar,
    CheckCircle2, FileText
} from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { CommissionConfig, FilterScope } from '@/types';
import { PRODUCTS } from '@/constants';
import { FilterScopeDrawer } from './FilterScopeDrawer';
import { ConfirmDialog, useConfirmDialog } from '@/components/modal/ConfirmDialog';

// ────────────────────────────────
// Helpers
// ────────────────────────────────
const emptyScope = (): FilterScope => ({
    productTags: [], productCategories: [], productSkus: [],
    departments: [], roles: [], userIds: [],
    provinces: [], channels: [],
});

const emptyConfig = (): CommissionConfig => ({
    id: `cc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    name: '',
    description: '',
    productScope: emptyScope(),
    period: '',
    periodEnd: '',
    unitType: 'COEFFICIENT',
    value: 0,
    filterEnabled: false,
    filter: emptyScope(),
    exclusionEnabled: false,
    exclusion: emptyScope(),
    enabled: true,
    createdAt: new Date().toISOString(),
});

// ────────────────────────────────
// ProductScopeRow
// ────────────────────────────────
const ScopeTag: React.FC<{ label: string; onRemove: () => void; }> = ({ label, onRemove }) => (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 border border-emerald-200">
        {label}
        <button onClick={(e) => { e.stopPropagation(); onRemove(); }} className="w-3.5 h-3.5 rounded-full flex items-center justify-center ml-0.5 opacity-70 hover:opacity-100 transition">
            <X className="w-2.5 h-2.5" />
        </button>
    </span>
);

const ProductScopeRow: React.FC<{
    scope: FilterScope;
    onScopeChange: (s: FilterScope) => void;
    onOpenDrawer: () => void;
}> = ({ scope, onScopeChange, onOpenDrawer }) => {
    const removeFrom = (key: keyof FilterScope, val: string) =>
        onScopeChange({ ...scope, [key]: (scope[key] as string[]).filter(v => v !== val) });

    const tags: { label: string; key: keyof FilterScope; value: string }[] = [];
    scope.productTags.forEach(t => tags.push({ label: `标签: ${t}`, key: 'productTags', value: t }));
    scope.productCategories.forEach(c => tags.push({ label: `分类: ${c}`, key: 'productCategories', value: c }));
    scope.productSkus.forEach(s => {
        const p = PRODUCTS.find(x => x.sku === s);
        tags.push({ label: p?.name || s, key: 'productSkus', value: s });
    });

    const hasTags = tags.length > 0;

    return (
        <div className={`rounded-xl border-2 border-dashed p-4 transition-all duration-200 ${hasTags
            ? 'border-emerald-200 bg-emerald-50/30'
            : 'border-gray-200 bg-white'}`}>
            <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
                        <Package className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-bold text-gray-800">指定商品范围</span>
                </div>
                <button
                    onClick={onOpenDrawer}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition"
                >
                    <Plus className="w-3 h-3" /> 限定商品
                </button>
            </div>
            {hasTags ? (
                <div className="flex flex-wrap gap-1">
                    {tags.map(t => <ScopeTag key={`${t.key}-${t.value}`} label={t.label} onRemove={() => removeFrom(t.key, t.value)} />)}
                </div>
            ) : (
                <p className="text-xs text-gray-400 italic">全部商品适用</p>
            )}
        </div>
    );
};



// ────────────────────────────────
// L1: Config Card
// ────────────────────────────────
const ConfigCard: React.FC<{
    config: CommissionConfig;
    onEdit: () => void;
    onDelete: () => void;
    onToggle: () => void;
}> = ({ config, onEdit, onDelete, onToggle }) => {
    const ps = config.productScope || emptyScope();
    const productLabel = ps.productTags.length > 0 || ps.productCategories.length > 0 || ps.productSkus.length > 0
        ? [
            ...ps.productTags.map(t => `标签:${t}`),
            ...ps.productCategories.map(c => `分类:${c}`),
            ...ps.productSkus.map(s => PRODUCTS.find(p => p.sku === s)?.name || s)
        ].join('、')
        : '全部商品';

    return (
        <div
            onClick={onEdit}
            className={`relative bg-white rounded-2xl border-2 p-5 cursor-pointer shadow-sm hover:shadow-lg transition-all duration-200 group overflow-hidden ${config.enabled ? 'border-gray-200 hover:border-emerald-300' : 'border-gray-100 opacity-60'}`}
        >
            {/* Colored accent top strip */}
            <div className={`absolute top-0 left-0 right-0 h-1 rounded-t-2xl ${config.enabled ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-gray-200'}`} />

            {/* Top row: icon + title + actions */}
            <div className="flex items-start justify-between mt-1">
                <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${config.enabled ? 'bg-emerald-100' : 'bg-gray-100'}`}>
                        <Calculator className={`w-5 h-5 ${config.enabled ? 'text-emerald-600' : 'text-gray-400'}`} />
                    </div>
                    <div className="min-w-0">
                        <h3 className="font-bold text-gray-900 text-base leading-tight truncate">{config.name || '未命名配置'}</h3>
                        {config.description && (
                            <p className="text-[11px] text-gray-400 truncate mt-0.5 italic">{config.description}</p>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0 ml-2" onClick={e => e.stopPropagation()}>
                    <button onClick={onToggle} className="p-1">
                        {config.enabled
                            ? <ToggleRight className="w-6 h-6 text-emerald-500" />
                            : <ToggleLeft className="w-6 h-6 text-gray-300" />}
                    </button>
                    <button onClick={onDelete} className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition">
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* Body */}
            <div className="mt-4 space-y-2.5">
                {/* Product */}
                <div className="flex items-center gap-2 text-xs text-gray-600">
                    <Package className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    <span className="truncate">适用商品：{productLabel}</span>
                </div>

                {/* Period */}
                {config.period && (
                    <div className="flex items-center gap-2 text-xs text-gray-600">
                        <Calendar className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                        <span>{config.period}{config.periodEnd ? ` ~ ${config.periodEnd}` : ''}</span>
                    </div>
                )}

                {/* Value */}
                <div className="mt-3 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-xl p-3 border border-emerald-100/60">
                    <div className="flex items-end justify-between">
                        <span className="text-[10px] text-emerald-600 uppercase font-bold tracking-wider">
                            {config.unitType === 'AMOUNT' ? '固定金额' : '提成系数'}
                        </span>
                        <span className="text-2xl font-black text-emerald-700 font-mono">
                            {config.unitType === 'AMOUNT' ? '¥' : ''}
                            {config.value.toLocaleString()}
                            {config.unitType === 'COEFFICIENT' ? '%' : ''}
                        </span>
                    </div>
                </div>
            </div>



            {/* Hover arrow */}
            <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                <ChevronRight className="w-5 h-5 text-emerald-400" />
            </div>
        </div>
    );
};



// ────────────────────────────────
// Main View
// ────────────────────────────────
export const CommissionConfigView: React.FC = () => {
    const { commissionConfigs, setCommissionConfigs, users } = useAppContext();
    const { showConfirm, dialogProps } = useConfirmDialog();

    // L2 state
    const [editing, setEditing] = useState<CommissionConfig | null>(null);
    const [editingValueInput, setEditingValueInput] = useState('');
    const [justSaved, setJustSaved] = useState(false);

    // L3 state
    const [filterPanelOpen, setFilterPanelOpen] = useState(false);

    // ── handlers ──
    const handleNew = () => {
        setEditing(emptyConfig());
        setEditingValueInput('');
        setFilterPanelOpen(false);
    };
    const handleEdit = (c: CommissionConfig) => {
        // Fallback for old data
        if (!c.productScope) c.productScope = emptyScope();
        setEditing({ ...c });
        setEditingValueInput(Number.isFinite(c.value) ? String(c.value) : '');
        setFilterPanelOpen(false);
    };
    const handleClose = () => {
        setEditing(null);
        setEditingValueInput('');
        setFilterPanelOpen(false);
    };
    const handleToggle = (id: string) => setCommissionConfigs(prev => prev.map(c => c.id === id ? { ...c, enabled: !c.enabled } : c));
    const handleDelete = (e: React.MouseEvent, id: string, name: string) => {
        e.stopPropagation();
        showConfirm({
            title: '删除提成配置',
            message: `确定要删除提成配置"${name}"吗？此操作不可撤销。`,
            confirmText: '删除',
            onConfirm: () => {
                setCommissionConfigs(prev => prev.filter(c => c.id !== id));
                if (editing?.id === id) setEditing(null);
            },
        });
    };

    const handleSave = () => {
        if (!editing) return;
        if (!editing.name.trim()) { alert('请填写提成配置名称'); return; }
        const parsedValue = Number(editingValueInput.trim());
        if (!Number.isFinite(parsedValue)) {
            alert('请输入合法数值');
            return;
        }
        const nextEditing: CommissionConfig = { ...editing, value: parsedValue };
        setCommissionConfigs(prev => {
            const idx = prev.findIndex(c => c.id === nextEditing.id);
            if (idx >= 0) return prev.map(c => c.id === nextEditing.id ? nextEditing : c);
            return [...prev, nextEditing];
        });
        setEditing(nextEditing);
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 2000);
    };

    // ── L2 panel positioning ──
    // Use inline style for transform to avoid Tailwind class conflicts
    const l2PanelStyle: React.CSSProperties = {
        width: 'min(58vw, 840px)',
        maxHeight: '88vh',
        overflowY: 'auto',
        position: 'fixed',
        top: '6vh',
        left: '50%',
        transform: filterPanelOpen
            ? 'translateX(calc(-50% - 26vw))'
            : 'translateX(-50%)',
        transition: 'transform 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
        zIndex: 50,
    };

    return (
        <div className="animate-fade-in">
            {/* ── L1: Card list ── */}
            <div className={`transition-all duration-300 ${editing ? 'opacity-40 pointer-events-none' : ''}`}>
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shadow-md">
                            <Calculator className="w-5 h-5 text-white" />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-gray-900">提成配置中心</h2>
                            <p className="text-xs text-gray-400">管理各品类/单品的提成参数与适用规则</p>
                        </div>
                    </div>
                    <button
                        onClick={handleNew}
                        className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-sm font-bold rounded-xl hover:from-emerald-700 hover:to-teal-700 shadow-md hover:shadow-lg transition-all"
                    >
                        <Plus className="w-4 h-4" /> 新建提成配置
                    </button>
                </div>

                {/* Grid */}
                {commissionConfigs.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {commissionConfigs.map(c => (
                            <ConfigCard
                                key={c.id}
                                config={c}
                                onEdit={() => handleEdit(c)}
                                onDelete={(e) => handleDelete(e as any, c.id, c.name)}
                                onToggle={() => handleToggle(c.id)}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-64 bg-white rounded-2xl border-2 border-dashed border-gray-200">
                        <Calculator className="w-14 h-14 text-gray-200 mb-3" />
                        <p className="text-sm font-bold text-gray-500 mb-1">暂无提成配置</p>
                        <p className="text-xs text-gray-400 mb-4">创建第一个提成配置，定义产品的提成规则</p>
                        <button onClick={handleNew} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-sm font-bold rounded-lg hover:bg-emerald-700 transition shadow-sm">
                            <Plus className="w-4 h-4" /> 立即创建
                        </button>
                    </div>
                )}
            </div>

            {/* ── L2 Overlay: Panel (centered, modal style) ── */}
            {editing && (
                <>
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 bg-black/30 backdrop-blur-[2px] z-[40] animate-fade-in"
                        onClick={handleClose}
                    />

                    {/* L2 Panel - truly centered, shifts left when L3 opens */}
                    <div
                        className="rounded-2xl bg-white shadow-2xl border border-gray-200 animate-fade-in"
                        style={l2PanelStyle}
                        onClick={e => e.stopPropagation()}
                    >
                        {/* L2 Header */}
                        <div className="sticky top-0 z-10 px-6 py-4 bg-white border-b border-gray-100 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-emerald-100 rounded-lg flex items-center justify-center">
                                    <Settings className="w-4 h-4 text-emerald-600" />
                                </div>
                                <div>
                                    <h3 className="text-base font-black text-gray-900">
                                        {commissionConfigs.find(c => c.id === editing.id) ? '编辑提成配置' : '新建提成配置'}
                                    </h3>
                                    <p className="text-[11px] text-gray-400">配置提成参数与适用数据范围</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {justSaved && (
                                    <span className="text-xs text-emerald-600 font-bold flex items-center gap-1">
                                        <CheckCircle2 className="w-3.5 h-3.5" /> 已保存
                                    </span>
                                )}
                                <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-sm font-bold rounded-xl hover:bg-emerald-700 shadow-sm transition">
                                    <Save className="w-4 h-4" /> 保存
                                </button>
                                <button onClick={handleClose} className="p-2 hover:bg-gray-100 rounded-lg text-gray-400 transition">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        {/* L2 Body */}
                        <div className="p-6 space-y-6">
                            {/* ① Basic Info */}
                            <section>
                                <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                                    <FileText className="w-4 h-4 text-emerald-500" /> 基础信息
                                </h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="col-span-1">
                                        <label className="block text-xs font-bold text-gray-500 mb-1.5">提成名称 <span className="text-red-400">*</span></label>
                                        <input
                                            value={editing.name}
                                            onChange={e => setEditing({ ...editing, name: e.target.value })}
                                            placeholder="e.g. A品提成·商业组"
                                            className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition"
                                        />
                                    </div>
                                    <div className="col-span-1">
                                        <label className="block text-xs font-bold text-gray-500 mb-1.5">简短描述</label>
                                        <input
                                            value={editing.description}
                                            onChange={e => setEditing({ ...editing, description: e.target.value })}
                                            placeholder="e.g. 针对门诊渠道A品的提成策略"
                                            className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition"
                                        />
                                    </div>
                                    <div className="col-span-2">
                                        <label className="block text-xs font-bold text-gray-500 mb-1.5">变量提取名（用于给规则编辑器传参调用）</label>
                                        <input
                                            value={editing.variableKey || ''}
                                            onChange={e => setEditing({ ...editing, variableKey: e.target.value })}
                                            placeholder="e.g. comm_a_prod_sales (留空或不规范可能使用默认ID)"
                                            className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition"
                                        />
                                    </div>
                                </div>
                            </section>

                            {/* ② Product Selection */}
                            <section>
                                <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                                    <Package className="w-4 h-4 text-emerald-500" /> 提成商品
                                    <span className="text-[10px] items-center text-gray-400 font-normal ml-1">（可选）精细化指定商品</span>
                                </h4>
                                <ProductScopeRow
                                    scope={editing.productScope || emptyScope()}
                                    onScopeChange={s => setEditing({ ...editing, productScope: s })}
                                    onOpenDrawer={() => setFilterPanelOpen(true)}
                                />
                            </section>

                            {/* ③ Period + Value */}
                            <section>
                                <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                                    <Coins className="w-4 h-4 text-emerald-500" /> 提成设定
                                </h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1.5">生效周期（起）</label>
                                        <input
                                            type="date"
                                            value={editing.period}
                                            onChange={e => setEditing({ ...editing, period: e.target.value })}
                                            className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1.5">生效周期（止）</label>
                                        <input
                                            type="date"
                                            value={editing.periodEnd}
                                            onChange={e => setEditing({ ...editing, periodEnd: e.target.value })}
                                            className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1.5">数值类型</label>
                                        <div className="flex bg-gray-100 p-1 rounded-lg">
                                            <button
                                                onClick={() => setEditing({ ...editing, unitType: 'COEFFICIENT' })}
                                                className={`flex-1 py-2 text-xs font-bold rounded-md transition flex items-center justify-center gap-1.5 ${editing.unitType === 'COEFFICIENT' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                                            >
                                                <Percent className="w-3.5 h-3.5" /> 提成系数 (%)
                                            </button>
                                            <button
                                                onClick={() => setEditing({ ...editing, unitType: 'AMOUNT' })}
                                                className={`flex-1 py-2 text-xs font-bold rounded-md transition flex items-center justify-center gap-1.5 ${editing.unitType === 'AMOUNT' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                                            >
                                                <Coins className="w-3.5 h-3.5" /> 固定金额 (元)
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 mb-1.5">
                                            数值 <span className="text-gray-400 font-normal">{editing.unitType === 'COEFFICIENT' ? '(%)' : '(元)'}</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-bold">
                                                {editing.unitType === 'AMOUNT' ? '¥' : '%'}
                                            </span>
                                            <input
                                                type="text"
                                                inputMode="decimal"
                                                value={editingValueInput}
                                                onFocus={(e) => e.currentTarget.select()}
                                                onChange={e => {
                                                    const next = e.target.value;
                                                    if (/^-?\d*(\.\d*)?$/.test(next)) {
                                                        setEditingValueInput(next);
                                                    }
                                                }}
                                                className="w-full border border-gray-200 rounded-lg pl-8 pr-3 py-2.5 text-sm font-mono outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </section>

                        </div>
                    </div>

                    {/* ── L3: Filter Scope Drawer (Drawer) ── */}
                    <FilterScopeDrawer
                        visible={filterPanelOpen}
                        onClose={() => setFilterPanelOpen(false)}
                        scope={editing.productScope || emptyScope()}
                        onScopeChange={(scope) => setEditing({ ...editing, productScope: scope })}
                        mode="inclusion"
                        initialTab="product"
                    />
                </>
            )}
            <ConfirmDialog {...dialogProps} />
        </div>
    );
};
