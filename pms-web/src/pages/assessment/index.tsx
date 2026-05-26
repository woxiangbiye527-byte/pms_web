import React, { useState, useMemo } from 'react';
import { Plus, Search, User, Briefcase, Trash2, Save, AlertCircle, CheckCircle2, X, Users, LayoutGrid, ListFilter, CheckSquare, Square, AlertTriangle, Link as LinkIcon, Calculator, Target, Edit } from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { RoleType, ConfigItem, Metric } from '@/types';
import { ConfirmDialog, useConfirmDialog } from '@/components/modal/ConfirmDialog';

interface GroupedConfig {
    key: string;
    targetName: string;
    targetType: 'ROLE' | 'USER' | 'CUSTOM';
    deptName?: string;
    subLabel?: string;
    items: ConfigItem[];
}

interface StagedItem {
    id: string;
    name: string;
    type: 'WEIGHT' | 'COEFFICIENT';
    value: number;
    linkedMetricId: string;
}

export const AssessmentItemView: React.FC = () => {
    const { users, systemConfigs, setSystemConfigs, metrics } = useAppContext();
    const { showConfirm, dialogProps } = useConfirmDialog();

    // --- View State ---
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState<'ALL' | 'DEPT' | 'USER'>('ALL');

    // --- Modal State ---
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [showMetricPicker, setShowMetricPicker] = useState(false);

    // --- Form State (Target) ---
    const [targetType, setTargetType] = useState<'ROLE' | 'CUSTOM'>('ROLE');
    const [formDept, setFormDept] = useState('');
    const [formRole, setFormRole] = useState('');
    const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
    const [userSearchTerm, setUserSearchTerm] = useState('');

    // --- Form State (Item Entry) ---
    const [itemName, setItemName] = useState('');
    const [itemType, setItemType] = useState<'WEIGHT' | 'COEFFICIENT'>('WEIGHT');
    const [itemValue, setItemValue] = useState<number>(0);
    const [linkedMetricId, setLinkedMetricId] = useState('');

    // --- Staging State (Batch Items) ---
    const [stagedItems, setStagedItems] = useState<StagedItem[]>([]);
    const [editingStageId, setEditingStageId] = useState<string | null>(null);

    // --- Derived Lists ---
    const departments = useMemo(() => Array.from(new Set(users.map(u => u.departmentId))), [users]);

    const roles = useMemo(() => {
        const userRoles = new Set(users.map(u => u.role));
        Object.values(RoleType).forEach(r => userRoles.add(r));
        // Filter out DEPT_ALL from automatic list to avoid duplication, we add it manually
        return Array.from(userRoles).filter(r => r !== RoleType.DEPT_ALL);
    }, [users]);

    // Filtered Users for Batch Selection
    const filteredUsersToSelect = useMemo(() => {
        return users.filter(u =>
            u.name.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
            u.departmentId.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
            u.role.toLowerCase().includes(userSearchTerm.toLowerCase())
        );
    }, [users, userSearchTerm]);

    // --- Helper: Calculate Existing Weight ---
    const calculateExistingWeight = (target: { type: 'ROLE', role: string, dept: string } | { type: 'USER', userId: string }) => {
        return systemConfigs
            .filter(c => {
                if (c.type !== 'assessment_rule') return false;
                // Only sum WEIGHT types (default is WEIGHT)
                const isWeight = c.extraParams?.calcType === 'WEIGHT' || !c.extraParams?.calcType;
                if (!isWeight) return false;

                if (target.type === 'ROLE') {
                    return c.role === target.role && c.extraParams?.departmentId === target.dept;
                } else {
                    return c.userId === target.userId;
                }
            })
            .reduce((acc, c) => acc + c.value, 0);
    };

    // --- Grouping Logic (Display) ---
    const groupedConfigs = useMemo<GroupedConfig[]>(() => {
        const groups: Record<string, GroupedConfig> = {};

        systemConfigs.forEach(c => {
            if (c.type !== 'assessment_rule') return;

            let key = '';
            let targetName = '';
            let tType: GroupedConfig['targetType'] = 'CUSTOM';
            let deptName = undefined;
            let subLabel = '';

            if (c.role === RoleType.DEPT_ALL) {
                key = `DEPT_ALL|${c.extraParams?.departmentId}`;
                targetName = '部门通用规则';
                deptName = c.extraParams?.departmentId;
                tType = 'ROLE';
                subLabel = '适用于该部门全员';
            } else if (c.role) {
                key = `ROLE|${c.role}|${c.extraParams?.departmentId || 'GLOBAL'}`;
                targetName = c.role;
                deptName = c.extraParams?.departmentId;
                tType = 'ROLE';
                subLabel = deptName ? `${deptName} - 特定岗位` : '全局岗位';
            } else if (c.userId) {
                key = `USER|${c.userId}`;
                const u = users.find(user => user.id === c.userId);
                targetName = u ? u.name : c.userId;
                deptName = u?.departmentId;
                tType = 'USER';
                subLabel = u ? `${u.role}` : '个人';
            } else {
                key = `CUSTOM|${c.extraParams?.customTarget || 'Unknown'}`;
                targetName = c.extraParams?.customTarget || '自定义对象';
                tType = 'CUSTOM';
            }

            if (!groups[key]) {
                groups[key] = { key, targetName, targetType: tType, deptName, subLabel, items: [] };
            }
            groups[key].items.push(c);
        });

        let result = Object.values(groups);

        if (filterType === 'DEPT') result = result.filter(g => g.targetType === 'ROLE');
        if (filterType === 'USER') result = result.filter(g => g.targetType === 'USER');
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            result = result.filter(g => g.targetName.toLowerCase().includes(lower) || g.deptName?.toLowerCase().includes(lower));
        }

        return result.sort((a, b) => (a.deptName || '').localeCompare(b.deptName || ''));
    }, [systemConfigs, users, filterType, searchTerm]);

    // --- Handlers ---

    const handleOpenModal = () => {
        setIsModalOpen(true);
        setTargetType('ROLE');
        setFormDept(departments[0] || '');
        setFormRole('');
        setSelectedUserIds([]);
        setUserSearchTerm('');
        setStagedItems([]);
        resetItemForm();
    };

    const resetItemForm = () => {
        setItemName('');
        setItemType('WEIGHT');
        setItemValue(0);
        setLinkedMetricId('');
        setEditingStageId(null);
    };

    const handleSelectMetric = (m: Metric) => {
        setLinkedMetricId(m.id);
        setItemName(m.name);
        setShowMetricPicker(false);
    };

    const handleDeleteItem = (configId: string, itemName: string) => {
        showConfirm({
            title: '删除考核项',
            message: `确定要删除考核项"${itemName}"吗？此操作不可撤销。`,
            confirmText: '删除',
            onConfirm: () => setSystemConfigs(prev => prev.filter(c => c.id !== configId)),
        });
    };

    const toggleUserSelection = (userId: string) => {
        setSelectedUserIds(prev =>
            prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
        );
    };

    const handleSelectAllFiltered = () => {
        const idsToAdd = filteredUsersToSelect.map(u => u.id);
        setSelectedUserIds(prev => Array.from(new Set([...prev, ...idsToAdd])));
    };

    const handleClearSelection = () => {
        setSelectedUserIds([]);
    };

    // --- Staging Handlers ---

    const handleAddStageItem = () => {
        if (!itemName) return alert("请输入考核项名称");
        if (itemValue <= 0) return alert("数值必须大于0");

        if (editingStageId) {
            // Update Mode
            setStagedItems(prev => prev.map(item =>
                item.id === editingStageId
                    ? { ...item, name: itemName, type: itemType, value: itemValue, linkedMetricId }
                    : item
            ));
            setEditingStageId(null);
        } else {
            // Add Mode
            const newItem: StagedItem = {
                id: `temp_${Date.now()}`,
                name: itemName,
                type: itemType,
                value: itemValue,
                linkedMetricId
            };
            setStagedItems(prev => [...prev, newItem]);
        }
        resetItemForm();
    };

    const handleEditStageItem = (item: StagedItem) => {
        setItemName(item.name);
        setItemType(item.type);
        setItemValue(item.value);
        setLinkedMetricId(item.linkedMetricId);
        setEditingStageId(item.id);
    };

    const handleRemoveStageItem = (id: string) => {
        setStagedItems(prev => prev.filter(i => i.id !== id));
        if (editingStageId === id) {
            resetItemForm();
        }
    };

    // --- MAIN SAVE HANDLER (With Strict Validation) ---
    const handleSaveAll = () => {
        // 1. Target Validation
        if (targetType === 'ROLE') {
            if (!formDept || !formRole) return alert("请选择部门和岗位");
        } else {
            if (selectedUserIds.length === 0) return alert("请至少选择一名应用人员");
        }

        if (stagedItems.length === 0) return alert("请先添加至少一个考核项");

        // 2. Weight Validation Logic
        const newWeightSum = stagedItems
            .filter(i => i.type === 'WEIGHT')
            .reduce((acc, i) => acc + i.value, 0);

        // Identify Targets and their EXISTING weights
        let targetsToCheck: Array<{ name: string, currentWeight: number }> = [];

        if (targetType === 'ROLE') {
            const w = calculateExistingWeight({ type: 'ROLE', role: formRole, dept: formDept });
            targetsToCheck.push({ name: `${formDept}-${formRole}`, currentWeight: w });
        } else {
            // Batch Users: Check EACH user
            selectedUserIds.forEach(uid => {
                const uName = users.find(u => u.id === uid)?.name || uid;
                const w = calculateExistingWeight({ type: 'USER', userId: uid });
                targetsToCheck.push({ name: uName, currentWeight: w });
            });
        }

        // 3. Verify Total == 100%
        for (const target of targetsToCheck) {
            const total = target.currentWeight + newWeightSum;
            if (total !== 100) {
                alert(
                    `无法保存！权重校验失败。\n\n` +
                    `对象: ${target.name}\n` +
                    `已有权重: ${target.currentWeight}%\n` +
                    `本次新增: ${newWeightSum}%\n` +
                    `总计: ${total}%\n\n` +
                    `系统要求总权重必须严格等于 100%。请调整考核项数值。`
                );
                return; // Halt saving
            }
        }

        // 4. Construct Payloads & Save
        const newConfigs: ConfigItem[] = [];

        stagedItems.forEach((staged) => {
            const baseConfig = {
                metricId: `ai_gen_${Math.random().toString(36).substr(2, 9)}`,
                type: 'assessment_rule' as const,
                period: '2023-10',
                value: staged.value,
                status: 'approved' as const,
                extraParams: {
                    itemName: staged.name,
                    calcType: staged.type,
                    linkedMetricId: staged.linkedMetricId || undefined,
                }
            };

            if (targetType === 'ROLE') {
                newConfigs.push({
                    ...baseConfig,
                    id: `cfg_ar_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
                    role: formRole as RoleType,
                    extraParams: { ...baseConfig.extraParams, departmentId: formDept }
                });
            } else {
                // Batch create for users
                selectedUserIds.forEach((uid, index) => {
                    newConfigs.push({
                        ...baseConfig,
                        id: `cfg_ar_${Date.now()}_u${index}_${Math.random().toString(36).substr(2, 5)}`,
                        metricId: `ai_gen_${Math.random().toString(36).substr(2, 9)}`, // Unique ID
                        userId: uid,
                        role: undefined,
                        extraParams: { ...baseConfig.extraParams }
                    });
                });
            }
        });

        setSystemConfigs(prev => [...prev, ...newConfigs]);
        alert("保存成功！");
        setIsModalOpen(false);
    };

    // --- Render Helpers ---
    const getIcon = (type: string) => {
        switch (type) {
            case 'ROLE': return <Briefcase className="w-5 h-5" />;
            case 'USER': return <User className="w-5 h-5" />;
            case 'CUSTOM': return <Users className="w-5 h-5" />;
            default: return <Target className="w-5 h-5" />;
        }
    };

    const getCardColor = (type: string) => {
        switch (type) {
            case 'ROLE': return 'bg-indigo-50 text-indigo-700 border-indigo-100';
            case 'USER': return 'bg-blue-50 text-blue-700 border-blue-100';
            case 'CUSTOM': return 'bg-emerald-50 text-emerald-700 border-emerald-100';
            default: return 'bg-gray-50 text-gray-700 border-gray-100';
        }
    };

    // --- Real-time Calc for UI Display ---
    const currentStagedWeight = stagedItems.filter(i => i.type === 'WEIGHT').reduce((a, b) => a + b.value, 0);

    // Calculate existing weight based on *current* selection
    const previewExistingWeight = useMemo(() => {
        if (targetType === 'ROLE' && formRole) {
            return calculateExistingWeight({ type: 'ROLE', role: formRole, dept: formDept });
        } else if (targetType === 'CUSTOM' && selectedUserIds.length > 0) {
            // Take the max of selected users to show worst-case or representative scenario
            return Math.max(...selectedUserIds.map(uid => calculateExistingWeight({ type: 'USER', userId: uid })));
        }
        return 0;
    }, [targetType, formRole, formDept, selectedUserIds, systemConfigs]);

    const previewTotal = previewExistingWeight + currentStagedWeight;

    return (
        <div className="space-y-6 pb-20 animate-fade-in">

            {/* Header Bar */}
            <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <div>
                    <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                        <ListFilter className="w-6 h-6 text-indigo-600" /> 考核项配置中心
                    </h2>
                    <p className="text-sm text-gray-500 mt-1">
                        定义各类对象的考核规则。支持特定岗位及自定义人员群体的灵活配置。
                    </p>
                </div>
                <div className="flex items-center gap-3 w-full md:w-auto">
                    <div className="relative flex-1 md:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            placeholder="搜索对象名称..."
                            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                    <button
                        onClick={handleOpenModal}
                        className="flex items-center gap-2 px-6 py-2 bg-indigo-600 text-white text-sm font-bold rounded-lg hover:bg-indigo-700 transition shadow-sm whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4" /> 新建配置
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="flex gap-2">
                <button onClick={() => setFilterType('ALL')} className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${filterType === 'ALL' ? 'bg-gray-800 text-white' : 'bg-white text-gray-500 border border-gray-200'}`}>全部</button>
                <button onClick={() => setFilterType('DEPT')} className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${filterType === 'DEPT' ? 'bg-purple-600 text-white' : 'bg-white text-gray-500 border border-gray-200'}`}>部门/岗位</button>
                <button onClick={() => setFilterType('USER')} className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${filterType === 'USER' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 border border-gray-200'}`}>个人/自定义</button>
            </div>

            {/* Content Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {groupedConfigs.map(group => {
                    const totalWeight = group.items.reduce((acc, i) => (i.extraParams?.calcType === 'WEIGHT' || !i.extraParams?.calcType) ? acc + i.value : acc, 0);
                    const isWeightValid = totalWeight === 100;

                    return (
                        <div key={group.key} className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition flex flex-col overflow-hidden group relative">
                            <div className={`p-4 border-b flex justify-between items-start ${getCardColor(group.targetType)}`}>
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-white/60 rounded-lg flex items-center justify-center shadow-sm">
                                        {getIcon(group.targetType)}
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-sm truncate max-w-[150px]">{group.targetName}</h3>
                                        <div className="flex items-center gap-1 text-xs opacity-80">
                                            {group.deptName && <span className="bg-white/50 px-1 rounded">{group.deptName}</span>}
                                            <span>{group.subLabel}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="p-4 flex-1 space-y-3">
                                {group.items.length === 0 ? (
                                    <div className="text-center text-xs text-gray-400 py-4">暂无考核项</div>
                                ) : (
                                    group.items.map(item => (
                                        <div key={item.id} className="flex justify-between items-center text-sm group/item">
                                            <div className="flex items-center gap-2 overflow-hidden">
                                                <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${item.extraParams?.calcType === 'WEIGHT' ? 'bg-indigo-500' : 'bg-orange-500'}`}></div>
                                                <span className="text-gray-700 truncate" title={item.extraParams?.itemName}>{item.extraParams?.itemName}</span>
                                            </div>
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                <span className="font-mono font-bold text-xs text-gray-900 bg-gray-100 px-1.5 py-0.5 rounded">
                                                    {item.value}{item.extraParams?.calcType === 'WEIGHT' ? '%' : ''}
                                                </span>
                                                <button
                                                    onClick={() => handleDeleteItem(item.id, item.extraParams?.itemName || '该考核项')}
                                                    className="text-gray-300 hover:text-red-500 opacity-0 group-hover/item:opacity-100 transition"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            <div className={`px-4 py-2 border-t text-xs flex justify-between items-center ${isWeightValid ? 'bg-green-50 border-green-100 text-green-700' : 'bg-amber-50 border-amber-100 text-amber-700'}`}>
                                <span>{group.items.length} 个考核项</span>
                                <span className="flex items-center gap-1 font-bold">
                                    {isWeightValid ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                                    总权重: {totalWeight}% {totalWeight !== 100 && '(须=100%)'}
                                </span>
                            </div>
                        </div>
                    );
                })}

                {groupedConfigs.length === 0 && (
                    <div className="col-span-full flex flex-col items-center justify-center h-64 border-2 border-dashed border-gray-200 rounded-xl text-gray-400">
                        <LayoutGrid className="w-12 h-12 text-gray-200 mb-3" />
                        <p>暂无配置数据</p>
                        <button onClick={handleOpenModal} className="text-indigo-600 font-bold text-sm mt-2 hover:underline">立即创建</button>
                    </div>
                )}
            </div>

            {/* --- Create/Edit Modal --- */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-scale-in">
                    <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                                <Plus className="w-5 h-5 text-indigo-600" /> 新增考核配置 (批量)
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">

                            {/* 1. Target Section */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <section className="bg-gray-50 p-4 rounded-xl border border-gray-100 h-full">
                                    <h4 className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center gap-2">
                                        <span className="w-5 h-5 rounded-full bg-black text-white flex items-center justify-center text-[10px]">1</span>
                                        选择考核对象
                                    </h4>

                                    <div className="grid grid-cols-2 gap-3 mb-4">
                                        <button onClick={() => setTargetType('ROLE')} className={`p-3 rounded-xl border text-center transition ${targetType === 'ROLE' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-200 hover:bg-gray-50'}`}>
                                            <Briefcase className="w-6 h-6 mx-auto mb-2 opacity-80" />
                                            <div className="text-xs font-bold">岗位 (Role)</div>
                                        </button>
                                        <button onClick={() => setTargetType('CUSTOM')} className={`p-3 rounded-xl border text-center transition ${targetType === 'CUSTOM' ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-gray-200 hover:bg-gray-50'}`}>
                                            <Users className="w-6 h-6 mx-auto mb-2 opacity-80" />
                                            <div className="text-xs font-bold">人员 (Batch)</div>
                                        </button>
                                    </div>

                                    {targetType === 'ROLE' ? (
                                        <div className="space-y-4 animate-fade-in">
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1 block">所属部门</label>
                                                <select value={formDept} onChange={e => setFormDept(e.target.value)} className="w-full border rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                                                    {departments.map(d => <option key={d} value={d}>{d}</option>)}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1 block">选择岗位</label>
                                                <select value={formRole} onChange={e => setFormRole(e.target.value)} className="w-full border rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                                                    <option value="">-- 请选择 --</option>
                                                    <option value={RoleType.DEPT_ALL} className="font-bold text-indigo-600">【全部】部门通用 (All)</option>
                                                    {roles.map(r => <option key={r} value={r}>{r}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="animate-fade-in space-y-2">
                                            <div className="flex justify-between items-end">
                                                <label className="text-xs font-bold text-gray-500 block">搜索并选择</label>
                                                <div className="flex gap-2">
                                                    <button onClick={handleSelectAllFiltered} className="text-[10px] text-indigo-600 hover:underline">全选</button>
                                                    <button onClick={handleClearSelection} className="text-[10px] text-gray-400 hover:text-gray-600">清空</button>
                                                </div>
                                            </div>
                                            <div className="border rounded-xl bg-white overflow-hidden shadow-sm flex flex-col h-48">
                                                <div className="p-2 border-b border-gray-100 flex items-center gap-2">
                                                    <Search className="w-4 h-4 text-gray-300" />
                                                    <input
                                                        value={userSearchTerm}
                                                        onChange={e => setUserSearchTerm(e.target.value)}
                                                        placeholder="搜索姓名..."
                                                        className="w-full text-xs outline-none"
                                                    />
                                                </div>
                                                <div className="overflow-y-auto p-1 custom-scrollbar flex-1">
                                                    {filteredUsersToSelect.map(u => {
                                                        const isSelected = selectedUserIds.includes(u.id);
                                                        return (
                                                            <div key={u.id} onClick={() => toggleUserSelection(u.id)} className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition ${isSelected ? 'bg-emerald-50' : 'hover:bg-gray-50'}`}>
                                                                {isSelected ? <CheckSquare className="w-4 h-4 text-emerald-600" /> : <Square className="w-4 h-4 text-gray-300" />}
                                                                <div className="flex-1 text-xs">
                                                                    <div className={`font-bold ${isSelected ? 'text-emerald-800' : 'text-gray-700'}`}>{u.name}</div>
                                                                    <div className="text-gray-400">{u.role}</div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </section>

                                {/* 2. Add Rule Form */}
                                <section className={`p-4 rounded-xl border shadow-sm h-full flex flex-col transition-colors ${editingStageId ? 'bg-amber-50 border-amber-200' : 'bg-white border-gray-200'}`}>
                                    <h4 className={`text-xs font-bold uppercase mb-3 flex items-center gap-2 ${editingStageId ? 'text-amber-700' : 'text-gray-500'}`}>
                                        <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${editingStageId ? 'bg-amber-500 text-white' : 'bg-black text-white'}`}>2</span>
                                        {editingStageId ? '编辑规则 (Editing)' : '录入规则'}
                                    </h4>

                                    <div className="space-y-4 flex-1">
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1 block">考核项名称</label>
                                            <div className="flex gap-2">
                                                <input
                                                    value={itemName}
                                                    onChange={e => { setItemName(e.target.value); setLinkedMetricId(''); }}
                                                    className="flex-1 border rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-bold bg-white"
                                                    placeholder="输入名称..."
                                                />
                                                <button onClick={() => setShowMetricPicker(true)} className="px-3 bg-gray-50 text-gray-600 text-xs font-bold rounded-lg border border-gray-200 hover:bg-gray-100"><LinkIcon className="w-3 h-3" /></button>
                                            </div>
                                            {linkedMetricId && <p className="text-[10px] text-green-600 mt-1 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> {linkedMetricId}</p>}
                                        </div>

                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1 block">类型</label>
                                                <select value={itemType} onChange={(e: any) => setItemType(e.target.value)} className="w-full border rounded-lg p-2 text-sm bg-white">
                                                    <option value="WEIGHT">权重 %</option>
                                                    <option value="COEFFICIENT">系数 x</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1 block">数值</label>
                                                <input
                                                    type="number"
                                                    value={itemValue}
                                                    onChange={e => setItemValue(Number(e.target.value))}
                                                    className="w-full border rounded-lg p-2 text-sm font-mono font-bold bg-white"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex gap-2 mt-4">
                                        {editingStageId && (
                                            <button onClick={resetItemForm} className="px-4 py-2 bg-white border border-gray-300 text-gray-600 rounded-lg text-sm font-bold hover:bg-gray-50 transition">
                                                取消
                                            </button>
                                        )}
                                        <button
                                            onClick={handleAddStageItem}
                                            className={`flex-1 py-2 text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2 ${editingStageId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-gray-900 hover:bg-black'}`}
                                        >
                                            {editingStageId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                                            {editingStageId ? '更新规则' : '添加到列表'}
                                        </button>
                                    </div>
                                </section>
                            </div>

                            {/* 3. Staging List & Validation */}
                            <section className="border-t border-gray-100 pt-4">
                                <h4 className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-full bg-black text-white flex items-center justify-center text-[10px]">3</span>
                                    待添加列表 (Staging)
                                </h4>

                                <div className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden min-h-[150px]">
                                    {stagedItems.length > 0 ? (
                                        <table className="w-full text-sm text-left">
                                            <thead className="bg-gray-100 text-xs text-gray-500 uppercase">
                                                <tr>
                                                    <th className="px-4 py-2">名称</th>
                                                    <th className="px-4 py-2">类型</th>
                                                    <th className="px-4 py-2 text-right">数值</th>
                                                    <th className="px-4 py-2 w-20 text-right">操作</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-200">
                                                {stagedItems.map((item) => (
                                                    <tr key={item.id} className={`hover:bg-gray-50 transition ${editingStageId === item.id ? 'bg-amber-50' : 'bg-white'}`}>
                                                        <td className="px-4 py-2 font-medium text-gray-800">
                                                            {item.name}
                                                            {editingStageId === item.id && <span className="text-[10px] text-amber-600 ml-2">(正在编辑)</span>}
                                                        </td>
                                                        <td className="px-4 py-2">
                                                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${item.type === 'WEIGHT' ? 'bg-indigo-100 text-indigo-700' : 'bg-orange-100 text-orange-700'}`}>
                                                                {item.type === 'WEIGHT' ? '权重' : '系数'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-2 text-right font-mono">{item.value}</td>
                                                        <td className="px-4 py-2 text-right flex items-center justify-end gap-2">
                                                            <button
                                                                onClick={() => handleEditStageItem(item)}
                                                                className={`p-1.5 rounded transition ${editingStageId === item.id ? 'text-amber-600 bg-amber-100' : 'text-gray-400 hover:text-indigo-600 hover:bg-indigo-50'}`}
                                                                title="编辑"
                                                            >
                                                                <Edit className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                onClick={() => handleRemoveStageItem(item.id)}
                                                                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition"
                                                                title="删除"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center h-40 text-gray-400 text-sm">
                                            <LayoutGrid className="w-8 h-8 mb-2 opacity-50" />
                                            <p>列表为空，请在上方录入规则并添加。</p>
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>

                        {/* Footer / Save */}
                        <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-between items-center">
                            <div className="flex items-center gap-4 text-xs">
                                <div className="flex flex-col">
                                    <span className="text-gray-500">已有权重 (Max)</span>
                                    <span className="font-mono text-gray-700">{previewExistingWeight}%</span>
                                </div>
                                <span className="text-gray-300 text-lg">+</span>
                                <div className="flex flex-col">
                                    <span className="text-gray-500">本次新增</span>
                                    <span className="font-mono text-indigo-600 font-bold">{currentStagedWeight}%</span>
                                </div>
                                <span className="text-gray-300 text-lg">=</span>
                                <div className={`flex flex-col px-3 py-1 rounded border ${previewTotal === 100 ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`}>
                                    <span className={`font-bold ${previewTotal === 100 ? 'text-green-700' : 'text-amber-700'}`}>总计: {previewTotal}%</span>
                                    {previewTotal !== 100 && <span className="text-[9px] text-amber-600">必须等于 100%</span>}
                                </div>
                            </div>

                            <div className="flex gap-3">
                                <button onClick={() => setIsModalOpen(false)} className="px-5 py-2 text-gray-600 bg-white border border-gray-200 hover:bg-gray-50 rounded-lg text-sm font-medium transition">取消</button>
                                <button
                                    onClick={handleSaveAll}
                                    className={`px-6 py-2 text-white rounded-lg text-sm font-bold shadow-sm transition flex items-center gap-2 ${previewTotal === 100 && stagedItems.length > 0 ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-gray-400 cursor-not-allowed'}`}
                                >
                                    <Save className="w-4 h-4" /> 保存全部配置
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Nested Metric Picker */}
                    {showMetricPicker && (
                        <div className="absolute inset-0 z-[110] flex items-center justify-center bg-black/20 backdrop-blur-[1px]">
                            <div className="bg-white rounded-xl shadow-xl w-80 max-h-[400px] flex flex-col border border-gray-200 animate-scale-in">
                                <div className="p-3 border-b flex justify-between items-center bg-gray-50 rounded-t-xl">
                                    <span className="font-bold text-sm text-gray-700">选择指标</span>
                                    <button onClick={() => setShowMetricPicker(false)}><X className="w-4 h-4 text-gray-400" /></button>
                                </div>
                                <div className="overflow-y-auto p-2">
                                    {metrics.map(m => (
                                        <button key={m.id} onClick={() => handleSelectMetric(m)} className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 rounded text-gray-700 hover:text-indigo-700">
                                            {m.name} <span className="text-xs text-gray-400 block">{m.id}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
        <ConfirmDialog {...dialogProps} />
    );
};