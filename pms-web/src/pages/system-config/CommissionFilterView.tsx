import React, { useState, useMemo, useCallback } from 'react';
import {
    Filter, Plus, Calendar, ToggleLeft, ToggleRight, X, Save, Trash2,
    ShieldAlert, ShieldCheck, Package, Users, MapPin, Tag, Briefcase,
    Building2, User as UserIcon, ChevronDown, ChevronUp, AlertTriangle,
    FileText, Sparkles, Copy, CheckCircle2
} from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { CommissionFilterRule, FilterScope } from '@/types';
import { FilterScopeDrawer } from './FilterScopeDrawer';
import { PRODUCTS } from '@/constants';
import { ConfirmDialog, useConfirmDialog } from '@/components/modal/ConfirmDialog';

// --- Empty filter scope factory ---
const emptyScope = (): FilterScope => ({
    productTags: [],
    productCategories: [],
    productSkus: [],
    departments: [],
    roles: [],
    userIds: [],
    provinces: [],
    channels: [],
});

const emptyRule = (): CommissionFilterRule => ({
    id: `cf_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    name: '',
    dateRange: ['', ''],
    enabled: true,
    inclusion: emptyScope(),
    exclusionEnabled: false,
    exclusion: emptyScope(),
});

// --- Tag component ---
const ScopeTag: React.FC<{ label: string; onRemove: () => void; variant?: 'default' | 'danger' }> = ({
    label, onRemove, variant = 'default',
}) => (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-all group ${variant === 'danger'
            ? 'bg-red-100 text-red-700 border border-red-200'
            : 'bg-indigo-100 text-indigo-700 border border-indigo-200'
        }`}>
        {label}
        <button
            onClick={(e) => { e.stopPropagation(); onRemove(); }}
            className={`w-3.5 h-3.5 rounded-full flex items-center justify-center ml-0.5 transition opacity-70 hover:opacity-100 ${variant === 'danger'
                    ? 'hover:bg-red-200 text-red-600'
                    : 'hover:bg-indigo-200 text-indigo-600'
                }`}
        >
            <X className="w-2.5 h-2.5" />
        </button>
    </span>
);

// --- Dimension card ---
interface DimensionBlockProps {
    title: string;
    subtitle: string;
    icon: React.ElementType;
    scope: FilterScope;
    onOpenDrawer: (tab: 'product' | 'people' | 'region') => void;
    onScopeChange: (scope: FilterScope) => void;
    tabKey: 'product' | 'people' | 'region';
    variant?: 'default' | 'danger';
}

const DimensionBlock: React.FC<DimensionBlockProps> = ({
    title, subtitle, icon: Icon, scope, onOpenDrawer, onScopeChange, tabKey, variant = 'default',
}) => {
    const { users } = useAppContext();

    const removeFromScope = (key: keyof FilterScope, value: string) => {
        onScopeChange({
            ...scope,
            [key]: (scope[key] as string[]).filter(v => v !== value),
        });
    };

    // Gather all tags for this dimension
    const tags: { label: string; key: keyof FilterScope; value: string }[] = [];

    if (tabKey === 'product') {
        scope.productTags.forEach(t => tags.push({ label: `标签: ${t}`, key: 'productTags', value: t }));
        scope.productCategories.forEach(c => tags.push({ label: `分类: ${c}`, key: 'productCategories', value: c }));
        scope.productSkus.forEach(s => {
            const prod = PRODUCTS.find(p => p.sku === s);
            tags.push({ label: prod ? prod.name : s, key: 'productSkus', value: s });
        });
    } else if (tabKey === 'people') {
        scope.departments.forEach(d => tags.push({ label: `部门: ${d}`, key: 'departments', value: d }));
        scope.roles.forEach(r => tags.push({ label: `岗位: ${r}`, key: 'roles', value: r }));
        scope.userIds.forEach(uid => {
            const u = users.find(u => u.id === uid);
            tags.push({ label: u ? u.name : uid, key: 'userIds', value: uid });
        });
    } else {
        scope.provinces.forEach(p => tags.push({ label: p, key: 'provinces', value: p }));
        scope.channels.forEach(c => tags.push({ label: `渠道: ${c}`, key: 'channels', value: c }));
    }

    const hasTags = tags.length > 0;
    const borderColor = variant === 'danger'
        ? (hasTags ? 'border-red-200 bg-red-50/30' : 'border-gray-200 bg-white')
        : (hasTags ? 'border-indigo-200 bg-indigo-50/30' : 'border-gray-200 bg-white');

    return (
        <div className={`rounded-xl border-2 border-dashed p-5 transition-all duration-200 ${borderColor}`}>
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${variant === 'danger' ? 'bg-red-100 text-red-600' : 'bg-indigo-100 text-indigo-600'
                        }`}>
                        <Icon className="w-5 h-5" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-gray-900">{title}</h4>
                        <p className="text-[11px] text-gray-400">{subtitle}</p>
                    </div>
                </div>
                <button
                    onClick={() => onOpenDrawer(tabKey)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all shadow-sm ${variant === 'danger'
                            ? 'bg-red-600 text-white hover:bg-red-700'
                            : 'bg-indigo-600 text-white hover:bg-indigo-700'
                        }`}
                >
                    <Plus className="w-3.5 h-3.5" />
                    指定范围
                </button>
            </div>

            {hasTags ? (
                <div className="flex flex-wrap gap-1.5 mt-2">
                    {tags.map(tag => (
                        <ScopeTag
                            key={`${tag.key}-${tag.value}`}
                            label={tag.label}
                            variant={variant}
                            onRemove={() => removeFromScope(tag.key, tag.value)}
                        />
                    ))}
                </div>
            ) : (
                <p className="text-xs text-gray-400 italic mt-1">
                    当前设定：{tabKey === 'product' ? '全部商品' : tabKey === 'people' ? '全员' : '全区域'}适用
                </p>
            )}
        </div>
    );
};


// ==========================================
// Main View Component
// ==========================================
export const CommissionFilterView: React.FC = () => {
    const { commissionFilters, setCommissionFilters, users } = useAppContext();
    const { showConfirm, dialogProps } = useConfirmDialog();

    // --- Local editing state ---
    const [editingRule, setEditingRule] = useState<CommissionFilterRule | null>(null);
    const [drawerVisible, setDrawerVisible] = useState(false);
    const [drawerMode, setDrawerMode] = useState<'inclusion' | 'exclusion'>('inclusion');
    const [drawerTab, setDrawerTab] = useState<'product' | 'people' | 'region'>('product');
    const [justSaved, setJustSaved] = useState(false);

    // --- Handlers ---
    const handleNew = () => {
        setEditingRule(emptyRule());
    };

    const handleEdit = (rule: CommissionFilterRule) => {
        setEditingRule({ ...rule, inclusion: { ...rule.inclusion }, exclusion: { ...rule.exclusion } });
    };

    const handleDelete = (id: string, name: string) => {
        showConfirm({
            title: '删除筛选规则',
            message: `确定要删除筛选规则"${name}"吗？此操作不可撤销。`,
            confirmText: '删除',
            onConfirm: () => {
                setCommissionFilters(prev => prev.filter(r => r.id !== id));
                if (editingRule?.id === id) setEditingRule(null);
            },
        });
    };

    const handleSave = () => {
        if (!editingRule) return;
        if (!editingRule.name.trim()) {
            alert('请输入规则名称');
            return;
        }

        setCommissionFilters(prev => {
            const exists = prev.find(r => r.id === editingRule.id);
            if (exists) {
                return prev.map(r => r.id === editingRule.id ? editingRule : r);
            }
            return [...prev, editingRule];
        });

        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 2000);
    };

    const handleToggleEnabled = (id: string) => {
        setCommissionFilters(prev => prev.map(r =>
            r.id === id ? { ...r, enabled: !r.enabled } : r
        ));
        if (editingRule?.id === id) {
            setEditingRule(prev => prev ? { ...prev, enabled: !prev.enabled } : null);
        }
    };

    const openDrawer = (mode: 'inclusion' | 'exclusion', tab: 'product' | 'people' | 'region') => {
        setDrawerMode(mode);
        setDrawerTab(tab);
        setDrawerVisible(true);
    };

    const handleDrawerScopeChange = (scope: FilterScope) => {
        if (!editingRule) return;
        if (drawerMode === 'inclusion') {
            setEditingRule({ ...editingRule, inclusion: scope });
        } else {
            setEditingRule({ ...editingRule, exclusion: scope });
        }
    };

    // --- Natural language summary ---
    const generateSummary = useCallback((rule: CommissionFilterRule): string => {
        const parts: string[] = [];
        const inc = rule.inclusion;
        const exc = rule.exclusion;

        // Who
        const whoParts: string[] = [];
        if (inc.departments.length) whoParts.push(`[${inc.departments.join('、')}]`);
        if (inc.roles.length) whoParts.push(`的 [${inc.roles.join('、')}]`);
        if (inc.userIds.length) {
            const names = inc.userIds.map(id => users.find(u => u.id === id)?.name || id);
            whoParts.push(`指定人员 [${names.join('、')}]`);
        }
        if (whoParts.length) {
            parts.push(`适用于 ${whoParts.join('')}`);
        }

        // What
        const whatParts: string[] = [];
        if (inc.productTags.length) whatParts.push(`标签: ${inc.productTags.join('、')}`);
        if (inc.productCategories.length) whatParts.push(`分类: ${inc.productCategories.join('、')}`);
        if (inc.productSkus.length) {
            const names = inc.productSkus.map(s => PRODUCTS.find(p => p.sku === s)?.name || s);
            whatParts.push(names.join('、'));
        }
        if (whatParts.length) {
            parts.push(`销售 [${whatParts.join('、')}] 时生效`);
        }

        // Where
        const whereParts: string[] = [];
        if (inc.provinces.length) whereParts.push(inc.provinces.join('、'));
        if (inc.channels.length) whereParts.push(`渠道: ${inc.channels.join('、')}`);
        if (whereParts.length) {
            parts.push(`限 [${whereParts.join('、')}] 区域`);
        }

        // Exclusion
        if (rule.exclusionEnabled) {
            const excParts: string[] = [];
            if (exc.productTags.length) excParts.push(`标签: ${exc.productTags.join('、')}`);
            if (exc.productCategories.length) excParts.push(`分类: ${exc.productCategories.join('、')}`);
            if (exc.productSkus.length) {
                const names = exc.productSkus.map(s => PRODUCTS.find(p => p.sku === s)?.name || s);
                excParts.push(names.join('、'));
            }
            if (exc.departments.length) excParts.push(`部门: ${exc.departments.join('、')}`);
            if (exc.roles.length) excParts.push(`岗位: ${exc.roles.join('、')}`);
            if (exc.userIds.length) {
                const names = exc.userIds.map(id => users.find(u => u.id === id)?.name || id);
                excParts.push(`人员: ${names.join('、')}`);
            }
            if (exc.provinces.length) excParts.push(exc.provinces.join('、'));
            if (exc.channels.length) excParts.push(`渠道: ${exc.channels.join('、')}`);

            if (excParts.length) {
                parts.push(`但剔除 [${excParts.join('、')}] 的销售数据`);
            }
        }

        if (parts.length === 0) {
            return '本规则适用于全部商品、全员、全区域（无任何限制条件）。';
        }

        return `本规则${parts.join('；')}。`;
    }, [users]);

    const scopeCount = (scope: FilterScope) =>
        scope.productTags.length + scope.productCategories.length + scope.productSkus.length
        + scope.departments.length + scope.roles.length + scope.userIds.length
        + scope.provinces.length + scope.channels.length;

    // ==========================================
    // Render
    // ==========================================
    return (
        <div className="space-y-6 animate-fade-in pb-10 max-w-[1100px]">
            {/* Page Header */}
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shadow-lg">
                        <Filter className="w-6 h-6 text-white" />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">提成数据筛选配置</h2>
                        <p className="text-sm text-gray-500 mt-0.5">
                            定义哪些销售数据（订单）有资格进入提成计算 · 仅负责圈定作用域
                        </p>
                    </div>
                </div>
                <button
                    onClick={handleNew}
                    className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-sm font-bold rounded-xl hover:from-emerald-700 hover:to-teal-700 shadow-md hover:shadow-lg transition-all"
                >
                    <Plus className="w-4 h-4" /> 新建筛选规则
                </button>
            </div>

            {/* Existing Rules List */}
            {commissionFilters.length > 0 && !editingRule && (
                <div className="space-y-3">
                    <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider px-1">已配置的规则</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {commissionFilters.map(rule => (
                            <div
                                key={rule.id}
                                className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer group"
                                onClick={() => handleEdit(rule)}
                            >
                                <div className="flex items-start justify-between mb-3">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${rule.enabled ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-400'
                                            }`}>
                                            <Filter className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h4 className="font-bold text-gray-900 text-sm">{rule.name || '未命名规则'}</h4>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                {rule.dateRange[0] && (
                                                    <span className="text-[11px] text-gray-400 flex items-center gap-1">
                                                        <Calendar className="w-3 h-3" />
                                                        {rule.dateRange[0]} ~ {rule.dateRange[1]}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={(e) => { e.stopPropagation(); handleToggleEnabled(rule.id); }}
                                            className="p-1"
                                        >
                                            {rule.enabled
                                                ? <ToggleRight className="w-7 h-7 text-emerald-600" />
                                                : <ToggleLeft className="w-7 h-7 text-gray-300" />
                                            }
                                        </button>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); handleDelete(rule.id, rule.name); }}
                                            className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded transition"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 text-[11px]">
                                    <span className={`px-2 py-0.5 rounded-full font-bold ${rule.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                                        }`}>
                                        {rule.enabled ? '已启用' : '已停用'}
                                    </span>
                                    <span className="text-gray-400">
                                        白名单 {scopeCount(rule.inclusion)} 项
                                    </span>
                                    {rule.exclusionEnabled && (
                                        <span className="text-red-400">
                                            · 黑名单 {scopeCount(rule.exclusion)} 项
                                        </span>
                                    )}
                                </div>

                                {/* Mini summary */}
                                <p className="text-xs text-gray-500 mt-3 line-clamp-2 border-t border-gray-50 pt-2">
                                    {generateSummary(rule)}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Empty state */}
            {commissionFilters.length === 0 && !editingRule && (
                <div className="flex flex-col items-center justify-center h-72 bg-white rounded-xl border-2 border-dashed border-gray-200 text-gray-400">
                    <Filter className="w-16 h-16 text-gray-200 mb-4" />
                    <p className="text-base font-bold text-gray-500 mb-1">暂无筛选规则</p>
                    <p className="text-sm text-gray-400 mb-4">点击上方按钮创建第一条数据筛选规则</p>
                    <button
                        onClick={handleNew}
                        className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-sm font-bold rounded-lg hover:bg-emerald-700 transition shadow-sm"
                    >
                        <Plus className="w-4 h-4" /> 立即创建
                    </button>
                </div>
            )}

            {/* ==========================================
          Rule Editor
      ========================================== */}
            {editingRule && (
                <div className="space-y-6">
                    {/* Back / Actions bar */}
                    <div className="flex items-center justify-between">
                        <button
                            onClick={() => setEditingRule(null)}
                            className="text-sm text-gray-500 hover:text-gray-900 flex items-center gap-1 transition"
                        >
                            ← 返回规则列表
                        </button>
                        <div className="flex items-center gap-3">
                            {justSaved && (
                                <span className="text-xs text-emerald-600 font-bold flex items-center gap-1 animate-fade-in">
                                    <CheckCircle2 className="w-4 h-4" /> 已保存
                                </span>
                            )}
                            <button
                                onClick={handleSave}
                                className="flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-sm font-bold rounded-xl hover:from-emerald-700 hover:to-teal-700 shadow-md transition-all"
                            >
                                <Save className="w-4 h-4" /> 保存规则
                            </button>
                        </div>
                    </div>

                    {/* Card 1: Basic Info */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/80">
                            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                                <FileText className="w-5 h-5 text-emerald-600" /> 基础信息
                            </h3>
                        </div>
                        <div className="p-6">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="md:col-span-1">
                                    <label className="text-xs font-bold text-gray-500 mb-1.5 block">规则名称</label>
                                    <input
                                        type="text"
                                        value={editingRule.name}
                                        onChange={(e) => setEditingRule({ ...editingRule, name: e.target.value })}
                                        placeholder="e.g. 商业二组-A品提成规则"
                                        className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 mb-1.5 block">生效周期</label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="date"
                                            value={editingRule.dateRange[0]}
                                            onChange={(e) => setEditingRule({ ...editingRule, dateRange: [e.target.value, editingRule.dateRange[1]] })}
                                            className="flex-1 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition"
                                        />
                                        <span className="text-gray-400 text-xs">至</span>
                                        <input
                                            type="date"
                                            value={editingRule.dateRange[1]}
                                            onChange={(e) => setEditingRule({ ...editingRule, dateRange: [editingRule.dateRange[0], e.target.value] })}
                                            className="flex-1 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 transition"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 mb-1.5 block">启用状态</label>
                                    <button
                                        onClick={() => setEditingRule({ ...editingRule, enabled: !editingRule.enabled })}
                                        className={`flex items-center gap-3 px-4 py-2.5 rounded-lg border-2 w-full transition-all ${editingRule.enabled
                                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                                : 'border-gray-200 bg-gray-50 text-gray-500'
                                            }`}
                                    >
                                        {editingRule.enabled
                                            ? <ToggleRight className="w-6 h-6 text-emerald-600" />
                                            : <ToggleLeft className="w-6 h-6 text-gray-400" />
                                        }
                                        <span className="text-sm font-bold">
                                            {editingRule.enabled ? '已启用' : '已停用'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Card 2: Inclusion (White List) */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-emerald-50 to-teal-50">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-emerald-100 rounded-lg flex items-center justify-center">
                                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-gray-900">适用范围配置</h3>
                                    <p className="text-[11px] text-gray-500">正向圈定（白名单）· 定义哪些数据参与提成计算</p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <DimensionBlock
                                title="适用商品 (What)"
                                subtitle="商品标签 · 分类 · SKU"
                                icon={Package}
                                scope={editingRule.inclusion}
                                onScopeChange={(s) => setEditingRule({ ...editingRule, inclusion: s })}
                                onOpenDrawer={(tab) => openDrawer('inclusion', tab)}
                                tabKey="product"
                            />
                            <DimensionBlock
                                title="适用人员 (Who)"
                                subtitle="部门 · 岗位 · 个人"
                                icon={Users}
                                scope={editingRule.inclusion}
                                onScopeChange={(s) => setEditingRule({ ...editingRule, inclusion: s })}
                                onOpenDrawer={(tab) => openDrawer('inclusion', tab)}
                                tabKey="people"
                            />
                            <DimensionBlock
                                title="适用场景 (Where)"
                                subtitle="省市区 · 客户渠道"
                                icon={MapPin}
                                scope={editingRule.inclusion}
                                onScopeChange={(s) => setEditingRule({ ...editingRule, inclusion: s })}
                                onOpenDrawer={(tab) => openDrawer('inclusion', tab)}
                                tabKey="region"
                            />
                        </div>
                    </div>

                    {/* Card 3: Exclusion (Black List) */}
                    <div className={`rounded-xl border overflow-hidden shadow-sm transition-all duration-300 ${editingRule.exclusionEnabled
                            ? 'bg-white border-red-200'
                            : 'bg-white border-gray-200'
                        }`}>
                        <div className={`px-6 py-4 border-b flex items-center justify-between transition-all ${editingRule.exclusionEnabled
                                ? 'bg-gradient-to-r from-red-50 to-rose-50 border-red-100'
                                : 'bg-gray-50/80 border-gray-100'
                            }`}>
                            <div className="flex items-center gap-3">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${editingRule.exclusionEnabled ? 'bg-red-100' : 'bg-gray-100'
                                    }`}>
                                    <ShieldAlert className={`w-5 h-5 ${editingRule.exclusionEnabled ? 'text-red-600' : 'text-gray-400'}`} />
                                </div>
                                <div>
                                    <h3 className={`text-base font-bold ${editingRule.exclusionEnabled ? 'text-red-900' : 'text-gray-600'}`}>
                                        例外与剔除规则
                                    </h3>
                                    <p className={`text-[11px] ${editingRule.exclusionEnabled ? 'text-red-500' : 'text-gray-400'}`}>
                                        {editingRule.exclusionEnabled
                                            ? '反向剔除（黑名单）· 此处添加的条件将不参与提成计算'
                                            : '是否有需要特殊排除的商品、人员或区域？'}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setEditingRule({
                                    ...editingRule,
                                    exclusionEnabled: !editingRule.exclusionEnabled,
                                    exclusion: editingRule.exclusionEnabled ? editingRule.exclusion : emptyScope(),
                                })}
                                className="flex items-center gap-2"
                            >
                                {editingRule.exclusionEnabled
                                    ? <ToggleRight className="w-8 h-8 text-red-600" />
                                    : <ToggleLeft className="w-8 h-8 text-gray-300" />
                                }
                            </button>
                        </div>

                        {editingRule.exclusionEnabled && (
                            <div className="p-6 bg-red-50/20">
                                {/* Warning banner */}
                                <div className="flex items-center gap-2 mb-4 px-3 py-2 bg-red-100 border border-red-200 rounded-lg">
                                    <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
                                    <span className="text-xs text-red-700 font-medium">
                                        以下添加的商品、人员或区域将被排除在提成计算之外
                                    </span>
                                </div>
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                    <DimensionBlock
                                        title="排除商品"
                                        subtitle="排除指定商品"
                                        icon={Package}
                                        scope={editingRule.exclusion}
                                        onScopeChange={(s) => setEditingRule({ ...editingRule, exclusion: s })}
                                        onOpenDrawer={(tab) => openDrawer('exclusion', tab)}
                                        tabKey="product"
                                        variant="danger"
                                    />
                                    <DimensionBlock
                                        title="排除人员"
                                        subtitle="排除指定组织/人员"
                                        icon={Users}
                                        scope={editingRule.exclusion}
                                        onScopeChange={(s) => setEditingRule({ ...editingRule, exclusion: s })}
                                        onOpenDrawer={(tab) => openDrawer('exclusion', tab)}
                                        tabKey="people"
                                        variant="danger"
                                    />
                                    <DimensionBlock
                                        title="排除区域"
                                        subtitle="排除指定区域/渠道"
                                        icon={MapPin}
                                        scope={editingRule.exclusion}
                                        onScopeChange={(s) => setEditingRule({ ...editingRule, exclusion: s })}
                                        onOpenDrawer={(tab) => openDrawer('exclusion', tab)}
                                        tabKey="region"
                                        variant="danger"
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Natural Language Echo */}
                    <div className="bg-gradient-to-r from-slate-50 via-white to-slate-50 rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="px-6 py-3 border-b border-gray-100 flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-500" />
                            <h3 className="text-sm font-bold text-gray-700">规则摘要 · 自然语言回显</h3>
                        </div>
                        <div className="px-6 py-4">
                            <p className="text-sm text-gray-700 leading-relaxed">
                                {generateSummary(editingRule)}
                            </p>
                            {editingRule.dateRange[0] && editingRule.dateRange[1] && (
                                <p className="text-xs text-gray-400 mt-2">
                                    生效期间：{editingRule.dateRange[0]} 至 {editingRule.dateRange[1]}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Drawer */}
            {editingRule && (
                <FilterScopeDrawer
                    visible={drawerVisible}
                    onClose={() => setDrawerVisible(false)}
                    scope={drawerMode === 'inclusion' ? editingRule.inclusion : editingRule.exclusion}
                    onScopeChange={handleDrawerScopeChange}
                    mode={drawerMode}
                    initialTab={drawerTab}
                />
            )}
            <ConfirmDialog {...dialogProps} />
        </div>
    );
};