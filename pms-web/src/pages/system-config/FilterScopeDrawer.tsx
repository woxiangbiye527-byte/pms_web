import React, { useState, useMemo, useEffect } from 'react';
import { X, Search, Package, Check, Tag } from 'lucide-react';
import { FilterScope } from '@/types';
import { PRODUCTS } from '@/constants';
import { useAppContext } from '@/store/appStore';

// --- Checkbox list item ---
const CheckItem: React.FC<{
    label: string;
    sublabel?: string;
    checked: boolean;
    onChange: () => void;
    icon?: React.ElementType;
}> = ({ label, sublabel, checked, onChange, icon: Icon }) => (
    <button
        onClick={onChange}
        className={`w-full flex items-center gap-3 px-4 py-2.5 text-left rounded-lg transition-all duration-150 group ${checked ? 'bg-emerald-50' : 'hover:bg-gray-50'
            }`}
    >
        <div
            className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all flex-shrink-0 ${checked
                ? 'bg-emerald-600 border-emerald-600'
                : 'border-gray-300 group-hover:border-emerald-400'
                }`}
        >
            {checked && <Check className="w-3 h-3 text-white" />}
        </div>
        {Icon && <Icon className={`w-4 h-4 flex-shrink-0 ${checked ? 'text-emerald-600' : 'text-gray-400'}`} />}
        <div className="min-w-0 flex-1">
            <div className={`text-sm truncate ${checked ? 'font-bold text-emerald-700' : 'text-gray-700'}`}>{label}</div>
            {sublabel && <div className="text-[11px] text-gray-400 truncate">{sublabel}</div>}
        </div>
    </button>
);



const PRODUCT_TAGS = ['A品', 'B品', 'AB品'];
// PRODUCT_CATEGORIES 已改为从指标层动态读取

type DrawerTab = 'product' | 'people' | 'region';

interface FilterScopeDrawerProps {
    visible: boolean;
    onClose: () => void;
    scope: FilterScope;
    onScopeChange: (scope: FilterScope) => void;
    mode: 'inclusion' | 'exclusion';
    initialTab?: DrawerTab;
}




export const FilterScopeDrawer: React.FC<FilterScopeDrawerProps> = ({
    visible, onClose, scope, onScopeChange, mode, initialTab = 'product',
}) => {
    const [search, setSearch] = useState('');
    const { metrics } = useAppContext();

    // 从指标层动态读取 category === '商品类别' 的指标名称作为可选分类
    const productCategories = useMemo(() => {
        const cats = metrics
            .filter(m => (m as any).category === '商品类别')
            .map(m => m.name);
        return [...new Set(cats)];
    }, [metrics]);

    // Reset when drawer opens
    useEffect(() => {
        if (visible) setSearch('');
    }, [visible]);

    const toggleInArray = (arr: string[], val: string): string[] =>
        arr.includes(val) ? arr.filter(v => v !== val) : [...arr, val];

    const updateScope = (key: keyof FilterScope, value: string) => {
        onScopeChange({ ...scope, [key]: toggleInArray(scope[key] as string[], value) });
    };



    const filteredProducts = useMemo(() => {
        const q = search.toLowerCase();
        return PRODUCTS.filter(p =>
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q)
        );
    }, [search]);

    return (
        <>
            {/* Backdrop */}
            <div
                className={`fixed inset-0 bg-black/30 backdrop-blur-[2px] z-[90] transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                onClick={onClose}
            />

            {/* Drawer - 80vh height, vertically centered, anchored to right */}
            <div
                className={`fixed top-1/2 -translate-y-1/2 right-0 w-[50vw] min-w-[480px] max-w-[640px] bg-white shadow-2xl z-[95] flex flex-col rounded-l-2xl transition-transform duration-300 ease-out ${visible ? 'translate-x-0' : 'translate-x-full'
                    }`}
                style={{ height: '80vh' }}
            >
                {/* Header */}
                <div className="px-6 py-4 border-b bg-gray-50 border-gray-100 flex items-center justify-between flex-shrink-0">
                    <div>
                        <h3 className="text-lg font-bold text-gray-900">
                            指定适用商品范围
                        </h3>
                        <p className="text-xs mt-0.5 text-gray-500">
                            勾选后将限定提成计算的数据范围
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full text-gray-400 transition">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Single Tab Identity */}
                <div className="flex border-b border-gray-100 flex-shrink-0">
                    <div className="flex-1 py-3 text-sm font-bold border-b-2 transition-all duration-150 flex items-center justify-center gap-2 border-emerald-600 text-emerald-600 bg-emerald-50/50">
                        <Package className="w-4 h-4" />
                        适用商品
                    </div>
                </div>

                {/* Search */}
                <div className="px-4 py-3 border-b border-gray-100 flex-shrink-0">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="搜索..."
                            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition"
                        />
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto px-4 py-3">
                    {/* === Product Tab === */}
                    <div className="space-y-5">
                        {/* Product Tags */}
                        <div>
                            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 px-1 flex items-center gap-1.5">
                                <Tag className="w-3.5 h-3.5" /> 商品标签
                            </h4>
                            <div className="space-y-0.5">
                                {PRODUCT_TAGS.map(tag => (
                                    <CheckItem
                                        key={tag}
                                        label={tag}
                                        checked={scope.productTags.includes(tag)}
                                        onChange={() => updateScope('productTags', tag)}
                                        icon={Tag}
                                    />
                                ))}
                            </div>
                        </div>

                        {/* Categories - 与指标层联动 */}
                        <div>
                            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 px-1 flex items-center gap-1.5">
                                <Package className="w-3.5 h-3.5" /> 商品分类
                                <span className="text-[10px] font-normal text-gray-400 normal-case ml-1">（来自指标层）</span>
                            </h4>
                            {productCategories.length > 0 ? (
                                <div className="space-y-0.5">
                                    {productCategories.map(cat => (
                                        <CheckItem
                                            key={cat}
                                            label={cat}
                                            checked={scope.productCategories.includes(cat)}
                                            onChange={() => updateScope('productCategories', cat)}
                                            icon={Package}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-gray-400 italic px-2 py-2 bg-gray-50 rounded-lg">
                                    指标层暂无"商品类别"指标，请先在指标定义页面创建并选择"商品类别"分类的指标。
                                </p>
                            )}
                        </div>

                        {/* SKU List */}
                        <div>
                            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 px-1 flex items-center gap-1.5">
                                <Package className="w-3.5 h-3.5" /> 指定 SKU
                            </h4>
                            <div className="space-y-0.5">
                                {filteredProducts.map(p => (
                                    <CheckItem
                                        key={p.sku}
                                        label={p.name}
                                        sublabel={p.sku}
                                        checked={scope.productSkus.includes(p.sku)}
                                        onChange={() => updateScope('productSkus', p.sku)}
                                        icon={Package}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t bg-gray-50 border-gray-100 flex items-center justify-between flex-shrink-0">
                    <div className="text-xs text-gray-500">
                        已选：
                        <span className="font-bold text-gray-700 ml-1">
                            {scope.productTags.length + scope.productCategories.length + scope.productSkus.length} 项
                        </span>
                    </div>
                    <button
                        onClick={onClose}
                        className="px-6 py-2 text-white text-sm font-bold rounded-lg shadow-sm transition bg-emerald-600 hover:bg-emerald-700"
                    >
                        确认
                    </button>
                </div>
            </div>
        </>
    );
};