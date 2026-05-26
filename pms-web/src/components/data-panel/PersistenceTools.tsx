import React from 'react';
import { Save, CloudUpload, CloudCheck, RefreshCw } from 'lucide-react';
import { useAppContext } from '@/store/appStore';

export const PersistenceTools: React.FC = () => {
    // @ts-ignore
    const { saveData, lastSaved, isDataLoaded } = useAppContext();

    if (!isDataLoaded) {
        return (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 text-amber-600 rounded-lg border border-amber-100 animate-pulse">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span className="text-xs font-bold">正在载入数据...</span>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-3">
            <div className="flex flex-col items-end">
                <div className="flex items-center gap-1.5 text-emerald-600">
                    <CloudCheck className="w-4 h-4" />
                    <span className="text-[10px] font-bold uppercase tracking-wider">数据源: pms_data.json</span>
                </div>
                {lastSaved && (
                    <span className="text-[9px] text-gray-400">上次保存: {lastSaved}</span>
                )}
            </div>

            <button
                onClick={saveData}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 active:scale-95 transition-all group"
            >
                <Save className="w-4 h-4 group-hover:rotate-12 transition-transform" />
                保存到硬盘
            </button>
        </div>
    );
};