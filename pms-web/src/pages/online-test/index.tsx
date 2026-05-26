import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    ArrowLeft, Play, Terminal, CheckCircle2, Cpu, Users, BarChart3, Clock, Calculator, XCircle
} from 'lucide-react';
import { message, Button, Tag } from 'antd';
import { PlayCircleOutlined, CloseOutlined, FormatPainterOutlined, SearchOutlined } from '@ant-design/icons';
import { Editor } from '@monaco-editor/react';
import { setupMonaco } from '@/utils/monacoSetup';
import type { ScoreResultDetail } from '@/api/scoreResultApi';
import { validateScoreResult } from '@/api/scoreResultApi';
import { useAppContext } from '@/store/appStore';

// 配置 Monaco Editor
setupMonaco();

export const OnlineTestView: React.FC<{ onNavigate?: (view: string) => void }> = ({ onNavigate }) => {
    const { sidebarCollapsed } = useAppContext();
    // 侧边栏展开宽度 246px，收起宽度 64px
    const simulatorLeft = sidebarCollapsed ? '64px' : '246px';

    // 从 sessionStorage 读取详情数据
    const [detailData, setDetailData] = useState<ScoreResultDetail | null>(null);
    const [loading, setLoading] = useState(true);

    // 模拟器面板状态
    const [simulatorVisible, setSimulatorVisible] = useState(false);
    const [requestInput, setRequestInput] = useState('');
    const [simulatorRunning, setSimulatorRunning] = useState(false);
    const [activeSimTab, setActiveSimTab] = useState('output');
    const [outputResult, setOutputResult] = useState<Record<string, any> | null>(null);
    const [nodeResults, setNodeResults] = useState<{ id: string; name: string; duration: string; status: 'success' | 'error'; order: number; nodeData: any }[]>([]);
    const [selectedNode, setSelectedNode] = useState<string | null>(null);
    const [nodeSearchText, setNodeSearchText] = useState('');
    const [requestError, setRequestError] = useState<string | null>(null);
    const [runtimeError, setRuntimeError] = useState<string | null>(null); // 运行时错误
    const [simulatorHeight, setSimulatorHeight] = useState(300);
    const [isResizing, setIsResizing] = useState(false);
    const [traceData, setTraceData] = useState<Record<string, any> | null>(null);

    // 模拟器面板 ref
    const simulatorRef = useRef<HTMLDivElement>(null);
    const isResizingRef = useRef(false);
    const startYRef = useRef(0);
    const startHeightRef = useRef(300);
    const [leftPanelWidth, setLeftPanelWidth] = useState(35);
    const middlePanelFixedWidth = 224;

    // 标记是否已经自动运行过一次
    const hasAutoRunRef = useRef(false);

    // 状态映射
    const STATUS_MAP: Record<string, { label: string; color: string }> = {
        PENDING: { label: '待计算', color: 'warning' },
        COMPLETED: { label: '已完成', color: 'success' },
        APPROVED: { label: '已审批', color: 'blue' },
        REJECTED: { label: '已驳回', color: 'red' },
        FAILED: { label: '失败', color: 'red' },
    };

    // 页面加载时从 sessionStorage 读取数据
    useEffect(() => {
        const storedDetail = sessionStorage.getItem('onlineTestDetail');
        if (storedDetail) {
            try {
                const data = JSON.parse(storedDetail) as ScoreResultDetail;
                setDetailData(data);

                // 设置输出结果
                setOutputResult(data.summary_results_cn?.reduce((acc: Record<string, any>, item: any) => {
                    acc[item.field_key] = item.field_value;
                    return acc;
                }, {}) || {});

                // 设置默认请求输入（优先使用后端返回的 input_data）
                if (data.input_data) {
                    setRequestInput(JSON.stringify(data.input_data, null, 2));
                } else {
                    setRequestInput(JSON.stringify({
                        salesman_id: data.salesman_id,
                        year: data.year,
                        month: data.month,
                    }, null, 2));
                }

                // 清除 sessionStorage
                sessionStorage.removeItem('onlineTestDetail');

                // 不自动打开模拟器，等待用户点击"打开模拟器"按钮
            } catch (error) {
                console.error('解析详情数据失败:', error);
                message.error('数据加载失败');
            }
        }
        setLoading(false);
    }, []);

    // 当用户点击"打开模拟器"按钮时，自动运行一次模拟
    useEffect(() => {
        // 只有在模拟器打开且有输入数据时才运行
        if (simulatorVisible && requestInput && !simulatorRunning && !loading && !hasAutoRunRef.current) {
            hasAutoRunRef.current = true;
            // 延迟执行，确保模拟器面板已完全渲染
            const timer = setTimeout(() => {
                handleRunSimulator();
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [simulatorVisible]);

    // 获取提成金额总和
    const getTotalCommission = () => {
        const item = detailData?.summary_results_cn?.find((i: any) => i.field_key === 'total_commission');
        return item?.field_value || 0;
    };

    // 获取最终绩效得分
    const getFinalScore = () => {
        const item = detailData?.summary_results_cn?.find((i: any) => i.field_key === 'final_performance_score');
        return item?.field_value || detailData?.score || 0;
    };

    // 运行模拟器
    const handleRunSimulator = useCallback(async () => {
        setSimulatorRunning(true);
        setRequestError(null);
        setRuntimeError(null); // 清除之前的运行时错误
        try {
            // 解析请求输入
            let requestData: Record<string, any> = {};
            try {
                requestData = JSON.parse(requestInput);
            } catch (e) {
                throw new Error('请求 JSON 格式错误');
            }

            // 调用验证接口
            const response = await validateScoreResult(requestData);

            if (response.data.code === 0) {
                const { result, trace, error } = response.data.data;

                // 处理错误情况
                if (error) {
                    const errorNodeId = error.nodeId;
                    const errorNodeName = error.nodeName || errorNodeId;
                    const errorSource = error.source || '未知错误';
                    const errorType = error.type || 'NodeError';

                    // 设置运行时错误信息（显示在输出区域）
                    const errorMessage = `[${errorType}] ${errorNodeName}: ${errorSource}`;
                    setRuntimeError(errorMessage);

                    // 显示错误节点（不选中，让错误信息在输出区域显示）
                    setNodeResults([{
                        id: errorNodeId,
                        name: errorNodeName,
                        duration: '-',
                        status: 'error',
                        order: 0,
                        nodeData: {
                            input: null,
                            output: null,
                            error: error
                        }
                    }]);
                    setSelectedNode(null);
                    setOutputResult(null);
                    setTraceData(null);
                    setSimulatorRunning(false);
                    return;
                }

                // 设置输出结果
                setOutputResult(result);
                setTraceData(trace);

                // 设置节点列表（按 order 排序）
                const nodeResultsList: { id: string; name: string; duration: string; status: 'success' | 'error'; order: number; nodeData: any }[] = [];
                // 从 trace 中提取节点信息
                if (trace && typeof trace === 'object') {
                    Object.entries(trace).forEach(([key, value]: [string, any]) => {
                        if (value && typeof value === 'object' && value.name) {
                            nodeResultsList.push({
                                id: key,
                                name: value.name,
                                duration: value.performance || '-',
                                status: 'success' as const,
                                order: typeof value.order === 'number' ? value.order : 999,
                                nodeData: value
                            });
                        }
                    });
                }
                // 按 order 排序
                nodeResultsList.sort((a, b) => a.order - b.order);
                setNodeResults(nodeResultsList);
                setSelectedNode(null);

                // 获取最后一个节点的 Summary_Results 更新页面显示
                if (nodeResultsList.length > 0) {
                    const lastNode = nodeResultsList[nodeResultsList.length - 1];
                    const summaryResults = lastNode.nodeData?.output?.Summary_Results;
                    if (summaryResults && typeof summaryResults === 'object') {
                        // 保存原始的 field_key 到 field_name 的映射，以及字段顺序
                        const fieldNameMap: Record<string, string> = {};
                        const fieldOrder: string[] = [];
                        detailData?.summary_results_cn?.forEach((item: any) => {
                            fieldNameMap[item.field_key] = item.field_name;
                            fieldOrder.push(item.field_key);
                        });

                        // 按照原始顺序生成新的 summary_results_cn 数组
                        const newSummaryResults = fieldOrder
                            .filter(key => summaryResults.hasOwnProperty(key))
                            .map(key => ({
                                field_key: key,
                                field_name: fieldNameMap[key] || key,
                                field_value: summaryResults[key]
                            }));

                        // 更新 detailData 的 summary_results_cn
                        setDetailData(prev => prev ? { ...prev, summary_results_cn: newSummaryResults } : prev);
                    }
                }

                message.success('验证成功');
            } else {
                throw new Error(response.data.message || '验证失败');
            }
        } catch (error: any) {
            console.error('验证失败:', error);
            setRequestError(error.message || '网络错误');
            message.error(`验证失败：${error.message || '网络错误'}`);
        } finally {
            setSimulatorRunning(false);
        }
    }, [requestInput, detailData]);

    // 优化的拖动处理
    const handleResizeStart = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        isResizingRef.current = true;
        startYRef.current = e.clientY;
        startHeightRef.current = simulatorHeight;
        setIsResizing(true);

        const handleMouseMove = (moveEvent: MouseEvent) => {
            if (!isResizingRef.current || !simulatorRef.current) return;

            const deltaY = startYRef.current - moveEvent.clientY;
            const newHeight = Math.min(Math.max(startHeightRef.current + deltaY, 200), 500);

            // 直接操作 DOM，避免 React 重渲染
            simulatorRef.current.style.height = `${newHeight}px`;
        };

        const handleMouseUp = () => {
            if (!isResizingRef.current) return;

            isResizingRef.current = false;
            setIsResizing(false);

            // 拖动结束后同步状态
            if (simulatorRef.current) {
                const finalHeight = parseInt(simulatorRef.current.style.height);
                setSimulatorHeight(finalHeight);
            }

            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    }, [simulatorHeight]);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full">
                <div className="text-center">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-500 mb-3"></div>
                    <p className="text-gray-600">加载中...</p>
                </div>
            </div>
        );
    }

    if (!detailData) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] animate-fade-in">
                <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-6">
                    <Play className="w-12 h-12 text-gray-300" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">暂无数据</h3>
                <p className="text-sm text-gray-500 text-center max-w-md mb-6">
                    请从结果展示页面点击"在线核验"按钮进入
                </p>
                <Button type="primary" onClick={() => window.location.hash = '#layer5_result'}>
                    返回结果展示
                </Button>
            </div>
        );
    }

    return (
        <div className="relative space-y-4 pb-4 animate-fade-in">
            {/* 顶部导航栏 */}
            <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center flex-none">
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => {
                            onNavigate ? onNavigate('layer5_result') : (window.location.hash = '#layer5_result');
                        }}
                        className="p-2 hover:bg-gray-100 rounded-lg text-gray-400 transition"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 m-0">
                        <Play className="w-5 h-5 text-indigo-600 fill-current" />
                        在线核验
                    </h2>
                </div>
                <Button
                    type="primary"
                    icon={<PlayCircleOutlined />}
                    onClick={() => setSimulatorVisible(!simulatorVisible)}
                    className="bg-indigo-600 hover:bg-indigo-700"
                >
                    {simulatorVisible ? '关闭模拟器' : '打开模拟器'}
                </Button>
            </div>

            {/* 核心指标卡片 */}
            <div className="grid grid-cols-5 gap-3">
                {/* 个人信息卡片 */}
                <div className="p-3 bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl border border-purple-400 shadow-lg shadow-purple-200">
                    <div className="text-xs font-bold text-purple-100 uppercase mb-0.5">个人信息</div>
                    <div className="text-lg font-black text-white truncate">
                        <span className="truncate">{detailData.name}</span>
                        <span className="text-purple-300 mx-1">|</span>
                        <span className="truncate">{detailData.dept}</span>
                        <span className="text-purple-300 mx-1">|</span>
                        <span className="truncate">{detailData.post}</span>
                    </div>
                </div>
                <div className="p-3 bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-xl border border-indigo-400 shadow-lg shadow-indigo-200">
                    <div className="text-xs font-bold text-indigo-100 uppercase mb-0.5">绩效得分</div>
                    <div className="text-2xl font-black text-white">{getFinalScore().toFixed(2)}</div>
                </div>
                <div className="p-3 bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-xl border border-emerald-400 shadow-lg shadow-emerald-200">
                    <div className="text-xs font-bold text-emerald-100 uppercase mb-0.5">绩效金额</div>
                    <div className="text-2xl font-black text-white">
                        {detailData.performance_amount !== undefined && detailData.performance_amount !== null
                            ? `¥${detailData.performance_amount.toFixed(2)}`
                            : '-'}
                    </div>
                </div>
                <div className="p-3 bg-gradient-to-br from-amber-500 to-amber-600 rounded-xl border border-amber-400 shadow-lg shadow-amber-200">
                    <div className="text-xs font-bold text-amber-100 uppercase mb-0.5">提成金额总和</div>
                    <div className="text-2xl font-black text-white">¥{getTotalCommission().toLocaleString()}</div>
                </div>
                <div className="p-3 bg-gradient-to-br from-green-500 to-green-600 rounded-xl border border-green-400 shadow-lg shadow-green-200">
                    <div className="text-xs font-bold text-green-100 uppercase mb-0.5">计算结果项</div>
                    <div className="text-2xl font-black text-white">{detailData.summary_results_cn?.length || 0}</div>
                </div>
            </div>

            {/* 计算结果数据 */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-2 border-b border-gray-100 bg-gradient-to-r from-blue-50 to-cyan-50">
                    <h4 className="font-bold text-gray-800 flex items-center gap-2">
                        <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
                            <Calculator className="w-4 h-4 text-white" />
                        </div>
                        计算结果数据
                    </h4>
                </div>
                <div className="p-4">
                    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                        {detailData.summary_results_cn?.map((item: any, index: number) => (
                            <div key={item.field_key} className={`flex justify-between items-center py-2 ${index < (detailData.summary_results_cn?.length || 0) - 2 ? 'border-b border-gray-50' : ''}`}>
                                <span className="text-gray-600 text-sm">{item.field_name}</span>
                                <span className="font-mono font-bold text-gray-900 text-sm">
                                    {typeof item.field_value === 'number' ? item.field_value.toFixed(2) : item.field_value || '-'}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* 模拟器面板 */}
            {simulatorVisible && (
                <div
                    ref={simulatorRef}
                    className="fixed bottom-0 right-0 bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.08)] flex flex-col z-50 rounded-t-xl border-t border-l border-gray-200"
                    style={{ height: `${simulatorHeight}px`, left: simulatorLeft }}
                >
                    {/* 拖动条 */}
                    <div
                        onMouseDown={handleResizeStart}
                        className="h-3 cursor-ns-resize flex items-center justify-center group hover:bg-gray-50 transition-colors"
                    >
                        <div className={`w-12 h-0.5 rounded-full transition-colors ${isResizing ? 'bg-[#4E47DD]' : 'bg-gray-300 group-hover:bg-gray-400'}`} />
                    </div>

                    {/* 面板标题栏 */}
                    <div className="flex items-center justify-between px-4 py-1 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white">
                        <div className="flex items-center gap-2">
                            <div className="w-1 h-3 bg-[#4E47DD] rounded-full" />
                            <span className="font-medium text-gray-800 text-sm flex items-center gap-2">
                                <Cpu className="w-4 h-4 text-[#4E47DD]" />
                                模拟器
                            </span>
                        </div>
                        <Button
                            type="text"
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={() => setSimulatorVisible(false)}
                            className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg"
                        />
                    </div>

                    {/* 内容区域 */}
                    <div className="relative flex-1 flex overflow-hidden w-full min-w-0 gap-px bg-gray-200">
                        {/* 左侧：Request 输入 */}
                        <div className="relative flex flex-col bg-white" style={{ width: `${leftPanelWidth}%`, minWidth: 200 }}>
                            <div className="h-8 flex items-center justify-between px-3 border-b border-gray-100 bg-gray-50/50 flex-shrink-0">
                                <span className="text-xs font-medium text-gray-700">请求</span>
                                <div className="flex items-center gap-1">
                                    <Button
                                        type="text"
                                        size="small"
                                        onClick={() => setRequestInput('')}
                                        className="text-xs text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-md h-6 leading-none"
                                    >
                                        清除
                                    </Button>
                                    <Button
                                        type="text"
                                        size="small"
                                        onClick={() => {
                                            navigator.clipboard.writeText(requestInput);
                                            message.success('已复制到剪贴板');
                                        }}
                                        className="text-xs text-gray-500 hover:text-[#4E47DD] hover:bg-[#F0EEFA] rounded-md h-6 leading-none"
                                    >
                                        复制
                                    </Button>
                                    <Button
                                        type="primary"
                                        size="small"
                                        icon={<PlayCircleOutlined />}
                                        onClick={handleRunSimulator}
                                        loading={simulatorRunning}
                                        className="text-xs bg-[#4E47DD] border-[#4E47DD] hover:bg-[#4339C4] hover:border-[#4339C4] rounded-md shadow-sm h-6 leading-none"
                                    >
                                        运行
                                    </Button>
                                </div>
                            </div>
                            <div className="flex-1 m-2 rounded-lg overflow-hidden border border-gray-200">
                                <Editor
                                    language="json"
                                    value={requestInput}
                                    onChange={(value) => setRequestInput(value || '')}
                                    theme="vs-light"
                                    height="100%"
                                    options={{
                                        minimap: { enabled: false },
                                        fontSize: 12,
                                        automaticLayout: true,
                                        scrollBeyondLastLine: false,
                                        lineNumbers: 'on',
                                    }}
                                />
                            </div>
                        </div>

                        {/* 中间：节点列表 */}
                        <div className="relative flex-none flex flex-col bg-white" style={{ width: middlePanelFixedWidth }}>
                            <div className="p-2 border-b border-gray-100 bg-gray-50/50 flex-shrink-0">
                                <div className="text-xs text-gray-500">节点列表</div>
                            </div>
                            <div className="flex-1 overflow-auto p-1.5 space-y-0.5">
                                {nodeResults.filter(node => node.name.toLowerCase().includes(nodeSearchText.toLowerCase())).map(node => (
                                    <div
                                        key={node.id}
                                        onClick={() => setSelectedNode(node.id)}
                                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-md cursor-pointer transition-all duration-150 ${
                                            selectedNode === node.id
                                                ? 'bg-[#F0EEFA] border border-[#4E47DD]'
                                                : node.status === 'error'
                                                    ? 'bg-red-50 hover:bg-red-100 border border-red-200 hover:border-red-300'
                                                    : 'bg-gray-50 hover:bg-gray-100 border border-transparent hover:border-gray-200'
                                        }`}
                                    >
                                        <div className="flex items-center gap-1.5">
                                            {node.status === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />}
                                            {node.status === 'error' && <XCircle className="w-3.5 h-3.5 text-red-500" />}
                                            <span className={`text-xs ${selectedNode === node.id ? 'font-semibold text-[#4E47DD]' : 'font-medium text-gray-700'}`}>
                                                {node.name}
                                            </span>
                                        </div>
                                        <span className="text-xs text-gray-400 font-mono">{node.duration}</span>
                                    </div>
                                ))}
                                {nodeResults.length === 0 && (
                                    <div className="text-center text-gray-400 text-xs py-6">
                                        点击运行执行模拟
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* 右侧：输出区域 */}
                        <div className="flex-1 flex flex-col bg-white min-w-64">
                            <div className="h-8 flex items-center px-2 gap-0.5 border-b border-gray-100 bg-gray-50/50 flex-shrink-0">
                                {['output', 'input', 'trace'].map(tab => (
                                    <button
                                        key={tab}
                                        onClick={() => setActiveSimTab(tab)}
                                        className={`px-3 py-1 text-xs font-medium rounded-md transition-all duration-150 ${
                                            activeSimTab === tab
                                                ? 'bg-[#F0EEFA] text-[#4E47DD] font-semibold'
                                                : 'text-gray-500 hover:text-gray-700 hover:bg-white/50'
                                        }`}
                                    >
                                        {tab === 'output' ? '输出' : tab === 'input' ? '输入' : '跟踪'}
                                    </button>
                                ))}
                            </div>
                            <div className="flex-1 overflow-hidden p-2">
                                {(() => {
                                    // 显示运行时错误
                                    if (runtimeError && activeSimTab === 'output' && !selectedNode) {
                                        return (
                                            <div className="h-full flex flex-col bg-red-50 rounded-lg border border-red-200 overflow-hidden">
                                                <div className="flex items-center gap-2 px-3 py-2 bg-red-100 border-b border-red-200 flex-shrink-0">
                                                    <XCircle className="w-4 h-4 text-red-500" />
                                                    <span className="text-sm font-bold text-red-700">执行错误</span>
                                                </div>
                                                <div className="flex-1 p-3 overflow-auto">
                                                    <pre className="text-sm text-red-800 whitespace-pre-wrap font-mono">{runtimeError}</pre>
                                                </div>
                                            </div>
                                        );
                                    }

                                    // 获取选中节点的数据
                                    const selectedNodeData = nodeResults.find(n => n.id === selectedNode)?.nodeData;

                                    // 根据当前 tab 获取要显示的数据
                                    let displayData = null;
                                    if (selectedNodeData) {
                                        // 显示选中节点的数据
                                        if (activeSimTab === 'output') {
                                            displayData = selectedNodeData.output;
                                        } else if (activeSimTab === 'input') {
                                            displayData = selectedNodeData.input;
                                        } else if (activeSimTab === 'trace') {
                                            displayData = selectedNodeData.traceData;
                                        }
                                    } else {
                                        // 无选中节点时的全局数据
                                        if (activeSimTab === 'output') {
                                            displayData = outputResult;
                                        } else if (activeSimTab === 'input') {
                                            try {
                                                displayData = JSON.parse(requestInput);
                                            } catch {
                                                displayData = requestInput;
                                            }
                                        } else if (activeSimTab === 'trace') {
                                            displayData = traceData;
                                        }
                                    }

                                    return displayData ? (
                                        <div className="h-full rounded-lg overflow-hidden border border-gray-200">
                                            <Editor
                                                language="json"
                                                value={typeof displayData === 'string' ? displayData : JSON.stringify(displayData, null, 2)}
                                                theme="vs-light"
                                                height="100%"
                                                options={{
                                                    minimap: { enabled: false },
                                                    fontSize: 12,
                                                    automaticLayout: true,
                                                    scrollBeyondLastLine: false,
                                                    readOnly: true,
                                                    lineNumbers: 'on',
                                                }}
                                            />
                                        </div>
                                    ) : (
                                        <div className="h-full flex items-center justify-center text-gray-400 flex-col gap-3 bg-gray-50 rounded-lg">
                                            <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
                                                <PlayCircleOutlined className="text-2xl text-gray-300" />
                                            </div>
                                            <span className="text-xs">{nodeResults.length > 0 ? '请选择节点查看详情' : '点击运行执行模拟'}</span>
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default OnlineTestView;