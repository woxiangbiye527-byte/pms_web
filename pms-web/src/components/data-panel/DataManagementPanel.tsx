import React, { useState } from 'react';
import { Download, Upload, Trash2, Database, X, AlertTriangle } from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import {
    DEMO_USERS, DEMO_PRODUCTS, DEMO_TRANSACTIONS, DEMO_METRICS,
    DEMO_SYSTEM_CONFIGS, DEMO_SCHEMES, DEMO_ASSESSMENT_GROUPS,
    DEMO_PROCESSES, DEMO_TEMPLATES, DEMO_DB_CONFIG
} from '@/constants';

interface DataManagementPanelProps {
    onClose: () => void;
}

const STORAGE_PREFIX = 'pms_';

export const DataManagementPanel: React.FC<DataManagementPanelProps> = ({ onClose }) => {
    const {
        schemes, setSchemes,
        assessmentGroups, setAssessmentGroups,
        users, setUsers,
        transactions, setTransactions,
        systemConfigs, setSystemConfigs,
        activityDefs, setActivityDefs,
        metrics, setMetrics,
        dbConfig, setDbConfig,
        processes, setProcesses,
        templates, setTemplates,
    } = useAppContext();

    const [importStatus, setImportStatus] = useState<string | null>(null);

    // Export all data as JSON
    const handleExport = () => {
        const data = {
            schemes, assessmentGroups, users, transactions,
            systemConfigs, activityDefs, metrics, dbConfig,
            processes, templates
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pms_data_export_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    // Import JSON data
    const handleImport = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = (e: any) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const data = JSON.parse(ev.target?.result as string);
                    if (data.schemes) setSchemes(data.schemes);
                    if (data.assessmentGroups) setAssessmentGroups(data.assessmentGroups);
                    if (data.users) setUsers(data.users);
                    if (data.transactions) setTransactions(data.transactions);
                    if (data.systemConfigs) setSystemConfigs(data.systemConfigs);
                    if (data.activityDefs) setActivityDefs(data.activityDefs);
                    if (data.metrics) setMetrics(data.metrics);
                    if (data.dbConfig) setDbConfig(data.dbConfig);
                    if (data.processes) setProcesses(data.processes);
                    if (data.templates) setTemplates(data.templates);
                    setImportStatus('✅ 数据导入成功！');
                } catch (err) {
                    setImportStatus('❌ 导入失败：无效的 JSON 文件');
                }
            };
            reader.readAsText(file);
        };
        input.click();
    };

    // Reset all data
    const handleReset = () => {
        setSchemes([]);
        setAssessmentGroups([]);
        setUsers([]);
        setTransactions([]);
        setSystemConfigs([]);
        setActivityDefs([]);
        setMetrics([]);
        setDbConfig({ host: '', port: '3306', username: '', password: '', database: '', type: 'mysql', isConnected: false });
        setProcesses([]);
        setTemplates([]);
        setImportStatus('✅ 所有数据已重置为空');
    };

    // Load demo data
    const handleLoadDemo = () => {
        setUsers(DEMO_USERS);
        setTransactions(DEMO_TRANSACTIONS);
        setMetrics(DEMO_METRICS);
        setSystemConfigs(DEMO_SYSTEM_CONFIGS);
        setSchemes(DEMO_SCHEMES);
        setAssessmentGroups(DEMO_ASSESSMENT_GROUPS);
        setProcesses(DEMO_PROCESSES);
        setTemplates(DEMO_TEMPLATES);
        setDbConfig(DEMO_DB_CONFIG);
        setActivityDefs([]);
        setImportStatus('✅ 演示数据已加载');
    };

    // Calculate storage usage
    const storageKeys = ['schemes', 'assessmentGroups', 'users', 'transactions', 'systemConfigs', 'activityDefs', 'metrics', 'dbConfig', 'processes', 'templates'];
    const storageInfo = storageKeys.map(key => {
        const val = localStorage.getItem(STORAGE_PREFIX + key);
        return { key, size: val ? val.length : 0, items: val ? (() => { try { const p = JSON.parse(val); return Array.isArray(p) ? p.length : 1; } catch { return '?'; } })() : 0 };
    });

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[9999] backdrop-blur-sm" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-2xl w-[640px] max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-slate-800 to-slate-700 text-white">
                    <div className="flex items-center gap-3">
                        <Database className="w-5 h-5" />
                        <div>
                            <h2 className="font-bold text-lg">数据管理面板</h2>
                            <p className="text-xs text-slate-300">Ctrl + Alt + Shift + D | 开发者工具</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1 hover:bg-white/20 rounded transition">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto max-h-[calc(80vh-80px)]">
                    {/* Actions */}
                    <div className="grid grid-cols-2 gap-3">
                        <button onClick={handleExport} className="flex items-center gap-3 p-4 bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 transition text-left">
                            <Download className="w-5 h-5 text-blue-600 flex-shrink-0" />
                            <div>
                                <div className="font-bold text-sm text-blue-900">导出数据</div>
                                <div className="text-xs text-blue-600">下载全部数据为 JSON 文件</div>
                            </div>
                        </button>
                        <button onClick={handleImport} className="flex items-center gap-3 p-4 bg-green-50 border border-green-200 rounded-xl hover:bg-green-100 transition text-left">
                            <Upload className="w-5 h-5 text-green-600 flex-shrink-0" />
                            <div>
                                <div className="font-bold text-sm text-green-900">导入数据</div>
                                <div className="text-xs text-green-600">从 JSON 文件恢复数据</div>
                            </div>
                        </button>
                        <button onClick={handleLoadDemo} className="flex items-center gap-3 p-4 bg-purple-50 border border-purple-200 rounded-xl hover:bg-purple-100 transition text-left">
                            <Database className="w-5 h-5 text-purple-600 flex-shrink-0" />
                            <div>
                                <div className="font-bold text-sm text-purple-900">加载演示数据</div>
                                <div className="text-xs text-purple-600">加载内置商业业务部示例</div>
                            </div>
                        </button>
                        <button onClick={handleReset} className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl hover:bg-red-100 transition text-left">
                            <Trash2 className="w-5 h-5 text-red-600 flex-shrink-0" />
                            <div>
                                <div className="font-bold text-sm text-red-900">重置所有数据</div>
                                <div className="text-xs text-red-600">清空全部数据并恢复初始状态</div>
                            </div>
                        </button>
                    </div>

                    {/* Status */}
                    {importStatus && (
                        <div className="px-4 py-3 bg-gray-100 rounded-lg text-sm font-medium text-gray-700">
                            {importStatus}
                        </div>
                    )}

                    {/* Storage Info */}
                    <div>
                        <h3 className="text-xs font-bold text-gray-500 uppercase mb-2">localStorage 数据概览</h3>
                        <div className="bg-gray-50 rounded-lg border border-gray-200 divide-y divide-gray-200">
                            {storageInfo.map(s => (
                                <div key={s.key} className="flex items-center justify-between px-4 py-2 text-sm">
                                    <span className="font-mono text-gray-700">{s.key}</span>
                                    <div className="flex items-center gap-4">
                                        <span className="text-xs text-gray-500">{s.items} 条</span>
                                        <span className="text-xs text-gray-400">{(s.size / 1024).toFixed(1)} KB</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-start gap-2 p-3 bg-amber-50 rounded-lg border border-amber-200">
                        <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                        <p className="text-xs text-amber-700">
                            数据存储在浏览器 localStorage 中。清除浏览器数据会导致所有数据丢失。建议定期导出备份。
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};