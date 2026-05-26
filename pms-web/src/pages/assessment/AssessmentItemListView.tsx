import React, { useState, useMemo } from 'react';
import { Briefcase, User, Trash2, List, Percent, X, Building2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { ConfirmDialog, useConfirmDialog } from '@/components/modal/ConfirmDialog';

export const AssessmentItemListView: React.FC = () => {
    const { systemConfigs, setSystemConfigs, users } = useAppContext();
    const { showConfirm, dialogProps } = useConfirmDialog();
    const [filterType, setFilterType] = useState<'ALL' | 'ROLE' | 'USER'>('ALL');

    // 1. Get all assessment rules from config
    const assessmentRules = useMemo(() => {
        return systemConfigs.filter(c => c.type === 'assessment_rule');
    }, [systemConfigs]);

    // 2. Group by Target (Role + Department OR User)
    const groupedRules = useMemo(() => {
        const groups: Record<string, typeof assessmentRules> = {};

        assessmentRules.forEach(rule => {
            let key = '';
            if (rule.role) {
                // For Roles, include Department to separate different dept configs
                const dept = rule.extraParams?.departmentId || 'GLOBAL';
                key = `ROLE|${rule.role}|${dept}`;
            } else {
                key = `USER|${rule.userId}`;
            }

            if (!groups[key]) groups[key] = [];
            groups[key].push(rule);
        });

        return groups;
    }, [assessmentRules]);

    const groupKeys = Object.keys(groupedRules).filter(key => {
        if (filterType === 'ALL') return true;
        if (filterType === 'ROLE') return key.startsWith('ROLE|');
        if (filterType === 'USER') return key.startsWith('USER|');
        return true;
    });

    const handleDeleteGroup = (e: React.MouseEvent, groupKey: string, groupName: string) => {
        e.preventDefault();
        e.stopPropagation();

        const parts = groupKey.split('|');
        const type = parts[0];
        const id = parts[1];
        const dept = parts[2];

        showConfirm({
            title: '删除配置组',
            message: `确定要删除"${groupName}"的考核配置吗？此操作不可撤销。`,
            confirmText: '删除',
            onConfirm: () => {
                setSystemConfigs(prev => prev.filter(c => {
                    if (c.type !== 'assessment_rule') return true;

                    if (type === 'ROLE') {
                        const cDept = c.extraParams?.departmentId || 'GLOBAL';
                        // Remove if Role matches AND Department matches
                        return !(c.role === id && cDept === dept);
                    } else {
                        return c.userId !== id;
                    }
                }));
            },
        });
    };

    return (
        <div className="space-y-6 pb-20 animate-fade-in">
            {/* Header */}
            <div className="flex justify-between items-center bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <div>
                    <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                        <List className="w-6 h-6 text-indigo-600" /> 考核项列表
                    </h2>
                    <p className="text-sm text-gray-500 mt-1">
                        查看已保存的所有岗位或个人的考核配置详情。
                    </p>
                </div>

                <div className="flex bg-gray-100 p-1 rounded-lg">
                    <button
                        onClick={() => setFilterType('ALL')}
                        className={`px-4 py-2 text-xs font-bold rounded-md transition ${filterType === 'ALL' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        全部
                    </button>
                    <button
                        onClick={() => setFilterType('ROLE')}
                        className={`px-4 py-2 text-xs font-bold rounded-md transition ${filterType === 'ROLE' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        仅岗位
                    </button>
                    <button
                        onClick={() => setFilterType('USER')}
                        className={`px-4 py-2 text-xs font-bold rounded-md transition ${filterType === 'USER' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        仅个人
                    </button>
                </div>
            </div>

            {/* List */}
            {groupKeys.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {groupKeys.map(key => {
                        const parts = key.split('|');
                        const type = parts[0];
                        const id = parts[1];
                        const deptKey = parts[2];
                        const rules = groupedRules[key];

                        const isRole = type === 'ROLE';

                        // Display Info
                        const name = isRole ? id : (users.find(u => u.id === id)?.name || id);
                        let subInfo = '';

                        if (isRole) {
                            subInfo = deptKey === 'GLOBAL' ? '部门通用' : deptKey;
                        } else {
                            subInfo = users.find(u => u.id === id)?.departmentId || '未知部门';
                        }

                        // Calculate Weight
                        const totalWeight = rules.reduce((sum, r) => (r.extraParams?.calcType === 'WEIGHT' || !r.extraParams?.calcType) ? sum + r.value : sum, 0);
                        const isWeightValid = totalWeight === 100;

                        return (
                            <div key={key} className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition overflow-hidden flex flex-col group relative">
                                <div className={`p-4 border-b border-gray-100 flex justify-between items-start ${isRole ? 'bg-purple-50/50' : 'bg-blue-50/50'}`}>
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg font-bold ${isRole ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                                            {isRole ? <Briefcase className="w-5 h-5" /> : (name.charAt(0) || <User className="w-5 h-5" />)}
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-gray-900">{name}</h3>
                                            <div className="flex items-center gap-1 text-xs text-gray-500">
                                                {isRole && <Building2 className="w-3 h-3" />}
                                                {subInfo}
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={(e) => handleDeleteGroup(e, key, name)}
                                        className="text-gray-300 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition z-50 bg-white border border-gray-200 shadow-sm absolute top-4 right-4"
                                    >
                                        <Trash2 className="w-4 h-4 pointer-events-none" />
                                    </button>
                                </div>

                                <div className="p-4 flex-1">
                                    <div className="space-y-3">
                                        {rules.map(rule => {
                                            const displayName = rule.extraParams?.itemName || '未命名项目';
                                            const calcType = rule.extraParams?.calcType || 'WEIGHT';
                                            return (
                                                <div key={rule.id} className="flex justify-between items-center text-sm">
                                                    <span className="text-gray-700 truncate max-w-[180px]" title={displayName}>{displayName}</span>
                                                    <span className={`font-mono font-bold px-2 py-0.5 rounded text-xs ${calcType === 'WEIGHT' ? 'bg-indigo-50 text-indigo-700' : 'bg-orange-50 text-orange-700'}`}>
                                                        {rule.value}%
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className={`p-3 border-t text-xs flex justify-between items-center ${isWeightValid ? 'bg-green-50 border-green-100 text-green-700' : 'bg-amber-50 border-amber-100 text-amber-700'}`}>
                                    <span>共 {rules.length} 项考核</span>
                                    <span className="flex items-center gap-1 font-bold">
                                        {isWeightValid ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                                        总权重: {totalWeight}% {totalWeight !== 100 && '(须=100%)'}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center h-64 bg-white rounded-xl border-2 border-dashed border-gray-200 text-gray-400">
                    <List className="w-12 h-12 text-gray-200 mb-3" />
                    <p className="text-sm font-medium">暂无已保存的考核项</p>
                    <p className="text-xs text-gray-400 mt-1">请前往"考核项设置"进行配置并保存。</p>
                </div>
            )}
        </div>
        <ConfirmDialog {...dialogProps} />
    );
};