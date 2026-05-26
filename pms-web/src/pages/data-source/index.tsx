import React, { useState, useMemo } from 'react';
import { Database, Play, Save, Code, Table, ChevronRight, Info } from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { MetricSource, Metric } from '@/types';

// Mock schema definition for the UI
const TABLE_SCHEMA = {
    tableName: 'transactions',
    columns: [
        { name: 'id', type: 'string', desc: '流水号' },
        { name: 'billerId', type: 'string', desc: '人员ID' },
        { name: 'date', type: 'string', desc: '交易日期' },
        { name: 'sku', type: 'string', desc: '商品编码' },
        { name: 'productName', type: 'string', desc: '商品名称' },
        { name: 'productType', type: 'enum', desc: '类型(A/B)' },
        { name: 'price', type: 'number', desc: '实销价' },
        { name: 'minPrice', type: 'number', desc: '底价' },
        { name: 'quantity', type: 'number', desc: '数量' },
        { name: 'isValid', type: 'boolean', desc: '有效性' }
    ]
};

// Simple mock SQL engine for the preview button
const executePreviewSql = (sql: string, transactions: any[], previewUserId: string) => {
    try {
        // 1. Basic Validation
        if (!sql.toUpperCase().startsWith('SELECT')) return "Error: Only SELECT queries are supported.";

        // 2. Replace Context Variable
        const executableSql = sql.replace(/{userId}/g, previewUserId);

        // 3. Filter Data (WHERE clause simulation - very basic)
        // Assume format: ... FROM transactions WHERE ...
        const whereSplit = executableSql.split(/WHERE/i);
        let filteredData = transactions;

        if (whereSplit.length > 1) {
            const conditionPart = whereSplit[1].trim();
            // Basic support for billerId check
            if (conditionPart.includes(`billerId = '${previewUserId}'`)) {
                filteredData = transactions.filter(t => t.billerId === previewUserId);
            }
            // Add more basic filters if needed for demo
            if (conditionPart.includes("productType = 'A'")) {
                filteredData = filteredData.filter(t => t.productType === 'A');
            }
            if (conditionPart.includes("price >= minPrice")) {
                filteredData = filteredData.filter(t => t.price >= t.minPrice);
            }
        } else {
            // Default safety: if no WHERE, warn or just show all (but usually we want user specific)
        }

        // 4. Aggregation (SELECT clause simulation)
        // Supported: SUM(field), COUNT(*), SUM(expr)
        const selectPart = whereSplit[0].replace(/SELECT/i, '').replace(/FROM transactions/i, '').trim();

        if (selectPart.toUpperCase().includes('COUNT(*)')) {
            return filteredData.length;
        }

        if (selectPart.toUpperCase().includes('SUM')) {
            // Extract content between parens: SUM(price * quantity)
            const match = selectPart.match(/SUM\((.*?)\)/i);
            if (match && match[1]) {
                const expr = match[1];
                // Safe eval for the expression
                const total = filteredData.reduce((acc, row) => {
                    try {
                        // Create a function that takes the row properties as variables
                        const keys = Object.keys(row);
                        const values = Object.values(row);
                        // Very naive eval for demo purposes
                        const func = new Function(...keys, `return ${expr};`);
                        return acc + (func(...values) || 0);
                    } catch (e) { return acc; }
                }, 0);
                return total;
            }
        }

        return "Query parsed, but aggregation type not supported in Preview.";

    } catch (e) {
        return "SQL Syntax Error";
    }
};

export const DataSourceView: React.FC = () => {
    const { transactions, metrics, addMetric, users } = useAppContext();

    const [sqlQuery, setSqlQuery] = useState("SELECT SUM(price * quantity) \nFROM transactions \nWHERE billerId = '{userId}'");
    const [metricName, setMetricName] = useState("");
    const [metricUnit, setMetricUnit] = useState("元");
    const [metricId, setMetricId] = useState("");
    const [previewResult, setPreviewResult] = useState<string | number | null>(null);

    // Pick a random user for preview context
    const previewUser = users[0];

    const handlePreview = () => {
        const res = executePreviewSql(sqlQuery, transactions, previewUser.id);
        setPreviewResult(res);
    };

    const handleSaveMetric = () => {
        if (!metricName || !metricId || !sqlQuery) {
            alert("请填写完整的指标信息 (ID, 名称, SQL)");
            return;
        }

        const newMetric: Metric = {
            id: metricId,
            name: metricName,
            sourceType: MetricSource.L1_SQL,
            unit: metricUnit,
            sql: sqlQuery
        };

        addMetric(newMetric);
        alert("指标保存成功！已添加到 L3 指标池。");

        // Reset
        setMetricName("");
        setMetricId("");
        setMetricUnit("");
    };

    const existingSqlMetrics = useMemo(() => metrics.filter(m => m.sourceType === MetricSource.L1_SQL), [metrics]);

    return (
        <div className="space-y-6 pb-20">

            {/* Header Info */}
            <div className="bg-indigo-900 text-white p-6 rounded-2xl shadow-lg flex justify-between items-center relative overflow-hidden">
                <div className="relative z-10">
                    <h2 className="text-2xl font-bold flex items-center gap-2">
                        <Database className="w-6 h-6 text-indigo-300" /> SQL 数据查询工作台
                    </h2>
                    <p className="text-indigo-200 mt-2 text-sm max-w-2xl">
                        在此处直接编写 SQL 查询数据库中的原始流水。查询结果将被封装为 "L1 指标"，供后续规则引擎使用。
                        <br />支持变量: <code className="bg-indigo-800 px-1 py-0.5 rounded text-xs">{`{userId}`}</code> 代表当前计算的员工ID。
                    </p>
                </div>
                <div className="hidden md:block absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-indigo-800 to-transparent opacity-50"></div>
                <Code className="absolute right-8 top-1/2 -translate-y-1/2 w-32 h-32 text-indigo-800 opacity-50" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

                {/* Left: Schema & History */}
                <div className="lg:col-span-3 space-y-6">
                    {/* Table Schema */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="p-3 bg-gray-50 border-b border-gray-200 flex items-center gap-2">
                            <Table className="w-4 h-4 text-gray-500" />
                            <span className="font-bold text-xs text-gray-700 uppercase">Schema: {TABLE_SCHEMA.tableName}</span>
                        </div>
                        <div className="max-h-[400px] overflow-y-auto">
                            <table className="w-full text-xs text-left">
                                <tbody>
                                    {TABLE_SCHEMA.columns.map(col => (
                                        <tr key={col.name} className="border-b border-gray-100 hover:bg-gray-50">
                                            <td className="p-3 font-mono text-indigo-600 font-medium">{col.name}</td>
                                            <td className="p-3 text-gray-400">{col.type}</td>
                                            <td className="p-3 text-gray-600 text-right">{col.desc}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Existing Metrics */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="p-3 bg-gray-50 border-b border-gray-200">
                            <span className="font-bold text-xs text-gray-700 uppercase">已定义的 SQL 指标</span>
                        </div>
                        <div className="max-h-[300px] overflow-y-auto p-2 space-y-1">
                            {existingSqlMetrics.map(m => (
                                <div
                                    key={m.id}
                                    onClick={() => {
                                        setSqlQuery(m.sql || '');
                                        setMetricId(m.id);
                                        setMetricName(m.name);
                                        setMetricUnit(m.unit);
                                    }}
                                    className="p-2 hover:bg-indigo-50 rounded cursor-pointer group border border-transparent hover:border-indigo-100"
                                >
                                    <div className="flex justify-between items-center mb-1">
                                        <span className="font-bold text-xs text-gray-700">{m.name}</span>
                                        <ChevronRight className="w-3 h-3 text-gray-300 group-hover:text-indigo-400" />
                                    </div>
                                    <code className="text-[10px] text-gray-400 font-mono block truncate">{m.sql}</code>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Right: SQL Editor */}
                <div className="lg:col-span-9 space-y-4">

                    {/* Editor Container */}
                    <div className="bg-gray-900 rounded-xl shadow-lg border border-gray-700 overflow-hidden flex flex-col h-[500px]">
                        {/* Toolbar */}
                        <div className="bg-gray-800 p-2 flex items-center justify-between border-b border-gray-700">
                            <div className="flex items-center gap-2 px-2">
                                <Code className="w-4 h-4 text-green-400" />
                                <span className="text-xs text-gray-300 font-mono">query_editor.sql</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-500 mr-2">Context: {previewUser.name} ({previewUser.id})</span>
                                <button
                                    onClick={handlePreview}
                                    className="flex items-center gap-1 px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded transition"
                                >
                                    <Play className="w-3 h-3" /> 运行测试 (Run)
                                </button>
                            </div>
                        </div>

                        {/* Text Area */}
                        <div className="flex-1 relative">
                            <textarea
                                value={sqlQuery}
                                onChange={(e) => setSqlQuery(e.target.value)}
                                className="w-full h-full bg-gray-900 text-gray-100 font-mono text-sm p-6 outline-none resize-none leading-relaxed"
                                spellCheck="false"
                            />
                        </div>

                        {/* Console / Output */}
                        <div className="h-32 bg-black/30 border-t border-gray-700 p-4 font-mono text-sm overflow-y-auto">
                            <div className="text-xs text-gray-500 mb-2 uppercase tracking-wide">Output Console</div>
                            {previewResult !== null ? (
                                <div className="flex items-center gap-2">
                                    <span className="text-green-500">➜</span>
                                    <span className="text-white font-bold">{previewResult}</span>
                                </div>
                            ) : (
                                <span className="text-gray-600 italic">Ready to execute...</span>
                            )}
                        </div>
                    </div>

                    {/* Save Controls */}
                    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col md:flex-row items-end md:items-center gap-4">
                        <div className="flex-1 w-full grid grid-cols-3 gap-4">
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase block mb-1">指标 ID (唯一)</label>
                                <input
                                    value={metricId}
                                    onChange={e => setMetricId(e.target.value)}
                                    placeholder="e.g. sales_amt_sql"
                                    className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase block mb-1">指标名称</label>
                                <input
                                    value={metricName}
                                    onChange={e => setMetricName(e.target.value)}
                                    placeholder="e.g. 10月销售额"
                                    className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase block mb-1">单位</label>
                                <input
                                    value={metricUnit}
                                    onChange={e => setMetricUnit(e.target.value)}
                                    placeholder="e.g. 元"
                                    className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                        </div>
                        <button
                            onClick={handleSaveMetric}
                            className="h-10 px-6 bg-green-600 hover:bg-green-700 text-white font-bold text-sm rounded-lg shadow flex items-center gap-2 whitespace-nowrap"
                        >
                            <Save className="w-4 h-4" /> 保存至指标库
                        </button>
                    </div>

                </div>
            </div>
        </div>
    );
};