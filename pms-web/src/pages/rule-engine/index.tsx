
import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import '@gorules/jdm-editor/dist/style.css';
import {
    Plus, Minus, Maximize2, Trash2, X, Search, Play, Cpu, ArrowLeft, GitBranch,
    Settings, Upload, BarChart3, Building2, CheckCircle2, Eye, ArrowRight, FileText, Save, XCircle, Loader2, AlertTriangle
} from 'lucide-react';
import {
    MonthlyReport, PayslipItem, CalculationTraceStep, RuleEngineGraph, RENodeType,
    REPort, RENode, REEdge, DecisionTableConfig, DTColumn, DTRow,
    ExpressionConfig, FunctionConfig, SwitchCondition, SwitchConfig
} from '@/types';
import { useAppContext } from '@/store/appStore';
import { importGoRulesJson } from '@/services/GoRulesAdapter';
// JDM Editor imports
import { message, Button, Space, Input, Tabs, Alert, Tooltip, Skeleton, Modal, Tag } from 'antd';
import { PlayCircleOutlined, CloseOutlined, SyncOutlined, FileTextOutlined, FormatPainterOutlined, CopyOutlined, SearchOutlined } from '@ant-design/icons';
import { Editor } from '@monaco-editor/react';
import type { DecisionGraphType } from '@gorules/jdm-editor';
import JdmDecisionEditor from '@/components/jdm-editor/JdmDecisionEditor';
import { simulateRule, type SimulateRequest, type TraceNodeData } from '@/api/jdmApi';
import { saveRuleGraph, getRuleGraph, deleteRuleGraph, listRuleGraphs } from '@/api/ruleEngineApi';
import { getDepartments } from '@/api/staffApi';
import { useTabValue } from '@/hooks/useTabState';
import { ConfirmDialog, useConfirmDialog } from '@/components/modal/ConfirmDialog';
import { setupMonaco } from '@/utils/monacoSetup';
import { useThrottle } from '@/utils/throttle';
import { DepartmentLanding } from '@/components/department/DepartmentLanding';
import { AiRuleAssistantPanel } from '@/components/rule-engine/AiRuleAssistantPanel';
import { loadMinimaxConfig } from '@/services/aiRuleAssistant';

// 閰嶇疆 Monaco Editor
setupMonaco();

// 鈹€鈹€ Constants 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
const NODE_W = 230;
const genId = () => `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

const NODE_COLORS: Record<RENodeType, { bg: string; border: string; iconBg: string; icon: string }> = {
    request: { bg: '#FFF7ED', border: '#FDBA74', iconBg: '#F97316', icon: 'IN' },
    decisionTable: { bg: '#F0FDF4', border: '#86EFAC', iconBg: '#22C55E', icon: 'DT' },
    expression: { bg: '#EFF6FF', border: '#93C5FD', iconBg: '#3B82F6', icon: '#' },
    function: { bg: '#FFF1F2', border: '#FDA4AF', iconBg: '#EF4444', icon: 'JS' },
    switch: { bg: '#FAF5FF', border: '#C4B5FD', iconBg: '#8B5CF6', icon: 'SW' },
};

type AiUndoSnapshot = {
    graph: DecisionGraphType;
    createdAt: string;
    summary: string;
    nodeNames: string[];
    operationTypes: string[];
};

function defaultConfig(type: RENodeType): any {
    switch (type) {
        case 'request': return { fields: [] };
        case 'decisionTable': return { columns: [], rows: [] } as DecisionTableConfig;
        case 'expression': return { rows: [{ id: genId(), key: '', expression: '' }] } as ExpressionConfig;
        case 'function': return { code: 'export const handler = async (input) => {\n  return input;\n};' } as FunctionConfig;
        case 'switch': return { conditions: [{ id: genId(), expression: '' }], hitPolicy: 'first' } as SwitchConfig;
        default: return {};
    }
}

function defaultPorts(type: RENodeType): REPort[] {
    if (type === 'switch') return [{ id: 'cond_0', label: 'If' }];
    return [{ id: 'out' }];
}

function getNodeHeight(node: RENode): number {
    if (node.type === 'switch') {
        const sc = node.config as SwitchConfig;
        return Math.max(100, 70 + (sc?.conditions?.length || 1) * 48 + 30);
    }
    return 100;
}

// 鈹€鈹€ Component 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
export const RuleEngine2View: React.FC = () => {
    const { metrics, targetDefinitions, systemConfigs, monthlyReports, currentUser } = useAppContext();

    // 纭寮规
    const { showConfirm, dialogProps } = useConfirmDialog();

    // 鐘舵€佹寔涔呭寲 Key
    const STATE_PERSISTENCE_KEY = 'rule_engine_state_persistence';

    // 鍥捐氨鍒楄〃鐘舵€侊紙浠庡悗绔幏鍙栵級
    const [graphs, setGraphs] = useState<RuleEngineGraph[]>([]);
    const [loading, setLoading] = useState(false);
    const [listLoading, setListLoading] = useState(true);

    // 浠?URL 鍙傛暟璇诲彇鍒濆鐘舵€?
    const getInitialStateFromUrl = () => {
        // 鍏堟竻鐞?hash 涓殑澶氶噸 # 鍙?
        const cleanHash = window.location.hash.replace(/^#+/, '');
        const params = new URLSearchParams(cleanHash.split('?')[1] || '');
        const view = params.get('view') as 'home' | 'editor' | null;
        const id = params.get('id');
        return { view: view || 'home', id };
    };

    const initialState = getInitialStateFromUrl();
    const [activeGraphId, setActiveGraphId] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [workspaceDepartment, setWorkspaceDepartment] = useState<string | null>(null);
    const [departments, setDepartments] = useState<string[]>([]);
    const [deptLoading, setDeptLoading] = useState(true);
    const [deptLoadError, setDeptLoadError] = useState<string | null>(null);
    const [engineView, setEngineView] = useState<'home' | 'editor'>('home');
    const [urlStateProcessed, setUrlStateProcessed] = useState(false);

    // 妫€娴嬪浘璋辨槸鍚︿慨鏀?
    const [originalGraphData, setOriginalGraphData] = useState<any>(null);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

    // 淇濆瓨纭寮规鐘舵€?
    const [saveConfirmVisible, setSaveConfirmVisible] = useState(false);
    const [saveConfirmLoading, setSaveConfirmLoading] = useState(false);

    // 鈹€鈹€ JDM Editor State 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
    const [jdmGraph, setJdmGraph] = useState<DecisionGraphType>({ nodes: [], edges: [] });
    const [simulatorVisible, setSimulatorVisible] = useState(false);
    const [requestInput, setRequestInput] = useState('');
    const [simulatorRunning, setSimulatorRunning] = useState(false);
    const [activeSimTab, setActiveSimTab] = useState('output');
    const [outputResult, setOutputResult] = useState<Record<string, unknown> | null>(null);
    const [originalOutputResult, setOriginalOutputResult] = useState<Record<string, unknown> | null>(null);
    const [nodeResults, setNodeResults] = useState<{ id: string; name: string; duration: string; status: 'success' | 'error' }[]>([]);
    const [simulatorHeight, setSimulatorHeight] = useState(50);
    const [activeTab, setActiveTab] = useState<string | null>(null);
    const [traceData, setTraceData] = useState<Record<string, TraceNodeData> | null>(null);
    const [selectedNode, setSelectedNode] = useState<string | null>(null);
    const [nodeSearchText, setNodeSearchText] = useState('');
    const [highlightNodeIds, setHighlightNodeIds] = useState<string[]>([]);
    const [errorNodeIds, setErrorNodeIds] = useState<string[]>([]); // 閿欒鑺傜偣ID鍒楄〃
    const [requestError, setRequestError] = useState<string | null>(null);
    const [runtimeError, setRuntimeError] = useState<string | null>(null); // 杩愯鏃堕敊璇?
    const requestEditorRef = useRef<any>(null);
    const outputEditorRef = useRef<any>(null);
    const undoAiPatchStackRef = useRef<AiUndoSnapshot[]>([]);
    const [undoAiPatchCount, setUndoAiPatchCount] = useState(0);
    const [undoHistoryOpen, setUndoHistoryOpen] = useState(false);
    const isInternalChangeRef = useRef(false); // 鏍囪鏄惁鏄唴閮ㄥ彉鏇达紙閬垮厤鍏夋爣璺冲姩锛?
    const [isResizing, setIsResizing] = useState(false);
    const [isResizingLeft, setIsResizingLeft] = useState(false);   // 宸︿晶鍒嗛殧鏉℃嫋鍔ㄧ姸鎬?
    const [isResizingRight, setIsResizingRight] = useState(false); // 鍙充晶鍒嗛殧鏉℃嫋鍔ㄧ姸鎬?
    const [leftPanelWidth, setLeftPanelWidth] = useState(35);      // 宸︿晶璇锋眰闈㈡澘瀹藉害鐧惧垎姣?
    const middlePanelFixedWidth = 224;                             // 涓棿鑺傜偣鍒楄〃鍥哄畾瀹藉害 (w-56 = 224px)

    // 鈹€鈹€ 鐘舵€佹寔涔呭寲锛氫繚瀛樼姸鎬?鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
    const graphNameRef = useRef<string>('');

    const saveStateToStorage = useCallback(() => {
        if (engineView === 'editor' && activeGraphId) {
            const stateToSave = {
                engineView,
                activeGraphId,
                jdmGraph,
                simulatorVisible,
                requestInput,
                leftPanelWidth,
                graphName: graphNameRef.current,
                savedAt: Date.now(),
            };
            sessionStorage.setItem(STATE_PERSISTENCE_KEY, JSON.stringify(stateToSave));
            console.log('[RuleEngine] 鐘舵€佸凡淇濆瓨:', activeGraphId);
        }
    }, [engineView, activeGraphId, jdmGraph, simulatorVisible, requestInput, leftPanelWidth]);

    // 鈹€鈹€ 鐘舵€佹寔涔呭寲锛氭仮澶嶇姸鎬?鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
    const restoreStateFromStorage = useCallback(() => {
        try {
            const savedState = sessionStorage.getItem(STATE_PERSISTENCE_KEY);
            if (savedState) {
                const parsed = JSON.parse(savedState);
                // 妫€鏌ユ槸鍚︽槸鏈€杩戜繚瀛樼殑锛?鍒嗛挓鍐咃級
                if (parsed.savedAt && Date.now() - parsed.savedAt < 5 * 60 * 1000) {
                    return parsed;
                }
            }
        } catch (e) {
            console.error('鎭㈠瑙勫垯寮曟搸鐘舵€佸け璐?', e);
        }
        return null;
    }, []);

    // 鍔犺浇鍥捐氨鍒楄〃
    const fetchGraphList = useCallback(async () => {
        setListLoading(true);
        try {
            const response = await listRuleGraphs({ page: 1, size: 100 });
            const { code, data } = response.data;
            if (code === 0 && data) {
                // 杞崲鍒楄〃鏁版嵁涓哄唴閮ㄦ牸寮忥紙鍒楄〃涓嶅惈 graphData锛屾墍浠ュ彧淇濈暀鍏冧俊鎭級
                const graphList: RuleEngineGraph[] = data.list.map(item => ({
                    id: item.id,
                    name: item.name,
                    description: item.description,
                    tags: item.tags,
                    department: item.department,
                    status: item.status,
                    author: item.author,
                    node_count: item.node_count,
                    edge_count: item.edge_count,
                    created_at: item.created_at,
                    updated_at: item.updated_at,
                    nodes: [],  // 鍒楄〃涓嶅寘鍚缁嗘暟鎹?
                    edges: [],
                }));
                setGraphs(graphList);
            }
        } catch (error) {
            console.error('鍔犺浇鍥捐氨鍒楄〃澶辫触:', error);
        } finally {
            setListLoading(false);
        }
    }, []);

    // 闈欓粯鍒锋柊鍥捐氨鍒楄〃锛堜笉鏄剧ず鍔犺浇鐘舵€侊紝淇濇寔璺ㄧ鏁版嵁鍚屾锛?
    const silentRefreshGraphList = useCallback(async () => {
        try {
            const response = await listRuleGraphs({ page: 1, size: 100 });
            const { code, data } = response.data;
            if (code === 0 && data) {
                const graphList: RuleEngineGraph[] = data.list.map(item => ({
                    id: item.id,
                    name: item.name,
                    description: item.description,
                    tags: item.tags,
                    department: item.department,
                    status: item.status,
                    author: item.author,
                    node_count: item.node_count,
                    edge_count: item.edge_count,
                    created_at: item.created_at,
                    updated_at: item.updated_at,
                    nodes: [],
                    edges: [],
                }));
                setGraphs(graphList);
            }
        } catch (error) {
            console.error('闈欓粯鍒锋柊鍥捐氨鍒楄〃澶辫触:', error);
        }
    }, []);

    // 缁勪欢鎸傝浇鏃跺姞杞藉垪琛?
    useEffect(() => {
        fetchGraphList();
    }, [fetchGraphList]);

    useEffect(() => {
        const loadDepartments = async () => {
            setDeptLoading(true);
            setDeptLoadError(null);
            try {
                const res = await getDepartments();
                setDepartments(res.data.data || []);
            } catch (error) {
                console.error('鍔犺浇瑙勫垯寮曟搸閮ㄩ棬鍒楄〃澶辫触:', error);
                setDeptLoadError('鍔犺浇閮ㄩ棬鍒楄〃澶辫触');
            } finally {
                setDeptLoading(false);
            }
        };

        loadDepartments();
    }, []);

    const handleDeptLandingSelect = useCallback((department: string) => {
        setWorkspaceDepartment(department);
        setSearchTerm('');
    }, []);

    const handleBackToDeptHome = useCallback(() => {
        setWorkspaceDepartment(null);
        setSearchTerm('');
    }, []);

    // 鈹€鈹€ 鐘舵€佹寔涔呭寲锛氱粍浠跺嵏杞芥椂淇濆瓨鐘舵€?鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
    useEffect(() => {
        return () => {
            // 缁勪欢鍗歌浇鏃朵繚瀛樼姸鎬?
            saveStateToStorage();
        };
    }, [saveStateToStorage]);

    // 鈹€鈹€ 鐘舵€佹寔涔呭寲锛氱粍浠舵寕杞芥椂鎭㈠鐘舵€?鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
    const stateRestoredRef = useRef(false);
    useEffect(() => {
        if (stateRestoredRef.current) return;

        const restoredState = restoreStateFromStorage();
        if (restoredState && restoredState.engineView === 'editor' && restoredState.activeGraphId) {
            stateRestoredRef.current = true;
            console.log('[RuleEngine] 姝ｅ湪鎭㈠鐘舵€?', restoredState.activeGraphId);

            // 鏋勫缓鎭㈠鐨勫浘璋辨暟鎹?
            const restoredGraph: RuleEngineGraph = {
                id: restoredState.activeGraphId,
                name: restoredState.graphName || '鏈懡鍚嶈鍒欏浘',
                nodes: [],
                edges: [],
                status: 2,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            };

            // 鏇存柊 graphs 鏁扮粍
            setGraphs(prev => {
                const exists = prev.some(g => g.id === restoredState.activeGraphId);
                if (exists) {
                    return prev.map(g => g.id === restoredState.activeGraphId ? restoredGraph : g);
                }
                return [restoredGraph, ...prev];
            });

            // 鎭㈠缂栬緫鍣ㄧ姸鎬?
            setActiveGraphId(restoredState.activeGraphId);
            setEngineView('editor');
            setJdmGraph(restoredState.jdmGraph);
            setSimulatorVisible(restoredState.simulatorVisible || false);
            setRequestInput(restoredState.requestInput || '');
            setLeftPanelWidth(restoredState.leftPanelWidth || 35);
            setUrlStateProcessed(true);

            // 娓呴櫎宸叉仮澶嶇殑鐘舵€侊紙閬垮厤閲嶅鎭㈠锛?
            sessionStorage.removeItem(STATE_PERSISTENCE_KEY);
        }
    }, [restoreStateFromStorage]);

    // 瀹氭椂闈欓粯鍒锋柊鏈哄埗锛堟瘡30绉掑埛鏂颁竴娆★紝浠呭湪棣栭〉鏃剁敓鏁堬級
    useEffect(() => {
        if (engineView !== 'home') return;

        const interval = setInterval(() => {
            silentRefreshGraphList();
        }, 30000); // 30绉掑埛鏂颁竴娆?

        return () => clearInterval(interval);
    }, [engineView, silentRefreshGraphList]);

    // 楠岃瘉骞跺簲鐢?URL 涓殑鐘舵€?
    useEffect(() => {
        if (urlStateProcessed || listLoading) return;

        const { view, id } = initialState;

        // 濡傛灉 URL 涓湁缂栬緫鍣ㄥ弬鏁?
        if (view === 'editor' && id) {
            // 妫€鏌ュ浘璋辨槸鍚﹀瓨鍦?
            const graphExists = graphs.some(g => g.id === id);
            const graphHasData = graphs.find(g => g.id === id)?.nodes?.length > 0;

            // 濡傛灉鏄复鏃禝D锛坣ew_寮€澶达級锛岀洿鎺ヨ繘鍏ョ紪杈戞ā寮忥紝鏃犻渶浠庡悗绔姞杞?
            if (id.startsWith('new_')) {
                setActiveGraphId(id);
                setEngineView('editor');
                setUrlStateProcessed(true);
            } else if (graphExists && graphHasData) {
                // 鍥捐氨瀛樺湪涓旀湁鏁版嵁锛屽彲浠ョ洿鎺ヨ缃姸鎬?
                setActiveGraphId(id);
                setEngineView('editor');
                setUrlStateProcessed(true);
            } else {
                // 鍥捐氨涓嶅瓨鍦ㄦ垨娌℃湁鏁版嵁锛屽皾璇曚粠鍚庣鍔犺浇璇ュ浘璋?
                const loadTargetGraph = async () => {
                    try {
                        const response = await getRuleGraph(id);
                        const { code, data } = response.data;

                        if (code === 0 && data) {
                            // 灏咷oRules鏍煎紡杞崲涓哄唴閮ㄦ牸寮?
                            // 娉ㄦ剰锛氬厛灞曞紑graphData锛岀劧鍚庣敤API杩斿洖鐨勫厓鏁版嵁瑕嗙洊锛岀‘淇漣d銆乶ame绛変笉琚鐩?
                            const convertedData = importGoRulesJson(JSON.stringify(data.graphData));
                            const internalGraph: RuleEngineGraph = {
                                ...convertedData,
                                id: data.id,
                                name: data.name,
                                description: data.description,
                                tags: data.tags,
                                department: data.department,
                                status: data.status,
                                author: data.author,
                            };

                            // 鏇存柊鏈湴鍥捐氨鏁版嵁
                            setGraphs(prev => {
                                const exists = prev.some(g => g.id === id);
                                if (exists) {
                                    return prev.map(g => g.id === id ? internalGraph : g);
                                }
                                return [...prev, internalGraph];
                            });

                            // 璁剧疆JDM缂栬緫鍣ㄧ殑鏁版嵁
                            setJdmGraph(data.graphData);

                            // 璁剧疆鍘熷鏁版嵁鐢ㄤ簬淇敼妫€娴?
                            setOriginalGraphData(JSON.parse(JSON.stringify(internalGraph)));
                            setHasUnsavedChanges(false);

                            // 璁剧疆娲昏穬鍥捐氨ID骞跺垏鎹㈠埌缂栬緫鍣ㄨ鍥?
                            setActiveGraphId(id);
                            setEngineView('editor');
                            setUrlStateProcessed(true);
                        } else {
                            // 鍔犺浇澶辫触锛屼繚鎸佸綋鍓嶇姸鎬佸苟鏍囪涓哄凡澶勭悊URL
                            setUrlStateProcessed(true);
                        }
                    } catch (error) {
                        console.error('浠嶶RL鍔犺浇鐩爣鍥捐氨澶辫触:', error);
                        // 鍔犺浇澶辫触锛屼繚鎸佸綋鍓嶇姸鎬佸苟鏍囪涓哄凡澶勭悊URL
                        setUrlStateProcessed(true);
                    }
                };

                loadTargetGraph();
            }
        } else {
            setUrlStateProcessed(true);
        }
    }, [graphs, listLoading, urlStateProcessed]);

    // 鏇存柊 URL 鍙傛暟
    const updateUrlParams = (view: 'home' | 'editor', id: string | null) => {
        // 鑾峰彇骞插噣鐨刪ash鍊硷紙绉婚櫎鎵€鏈夊墠瀵?锛?
        const cleanHash = window.location.hash.replace(/^#+/, '');
        const baseHash = cleanHash.split('?')[0];
        const params = new URLSearchParams();
        if (view === 'editor') {
            params.set('view', 'editor');
            if (id) params.set('id', id);
        }
        const newHash = params.toString() ? `${baseHash}?${params.toString()}` : baseHash;
        // 纭繚鍙湁鍗曚釜 # 鍙峰墠缂€
        window.history.replaceState(null, '', `#${newHash}`);
    };

    // 鎵撳紑缂栬緫鍣ㄥ苟鍔犺浇鍥捐氨璇︽儏
    const handleOpenEditor = async (id: string) => {
        setLoading(true);
        try {
            const response = await getRuleGraph(id);
            const { code, data } = response.data;

            if (code === 0 && data) {
                // 灏咷oRules鏍煎紡杞崲涓哄唴閮ㄦ牸寮?
                // 娉ㄦ剰锛氬厛灞曞紑graphData锛岀劧鍚庣敤API杩斿洖鐨勫厓鏁版嵁瑕嗙洊锛岀‘淇漣d銆乶ame绛変笉琚鐩?
                const convertedData = importGoRulesJson(JSON.stringify(data.graphData));

                const internalGraph: RuleEngineGraph = {
                    ...convertedData,
                    id: data.id,  // 纭繚浣跨敤API杩斿洖鐨勫浘璋盜D锛岃€屼笉鏄浆鎹㈢粨鏋滀腑鐨勮妭鐐笽D
                    name: data.name,
                    description: data.description,
                    tags: data.tags,
                    department: data.department,
                    status: data.status,
                    author: data.author,
                };

                // 鍏堟洿鏂版湰鍦板浘璋辨暟鎹?
                setGraphs(prev => {
                    const exists = prev.some(g => g.id === id);
                    if (exists) {
                        return prev.map(g => g.id === id ? internalGraph : g);
                    }
                    return [...prev, internalGraph];
                });

                // 璁剧疆JDM缂栬緫鍣ㄧ殑鏁版嵁涓哄姞杞界殑鍥炬暟鎹?
                setJdmGraph(data.graphData);

                // 浠?data.requestParams 鍔犺浇榛樿鐨?request 杈撳叆鏁版嵁
                if (data.requestParams) {
                    try {
                        setRequestInput(JSON.stringify(data.requestParams, null, 2));
                    } catch (e) {
                        console.error('瑙ｆ瀽 requestParams 澶辫触:', e);
                        setRequestInput('');
                    }
                } else {
                    setRequestInput('');
                }

                // 娓呴櫎涔嬪墠鐨勭姸鎬?
                setRuntimeError(null);
                setErrorNodeIds([]);
                setOutputResult(null);
                setNodeResults([]);

                // 鐒跺悗鍚屾璁剧疆澶氫釜鐘舵€侊紝纭繚瀹冧滑鍚屾椂鏇存柊
                setOriginalGraphData(JSON.parse(JSON.stringify(internalGraph)));
                setHasUnsavedChanges(false);
                setActiveGraphId(id);

                // 鍙湁鍦ㄦ墍鏈夋暟鎹兘鍑嗗濂藉悗鎵嶅垏鎹㈣鍥?
                setEngineView('editor');
                updateUrlParams('editor', id);
            } else {
                message.error('鍔犺浇鍥捐氨澶辫触');
            }
        } catch (error: any) {
            console.error('鍔犺浇鍥捐氨澶辫触:', error);
            message.error(error.message || '鍔犺浇鍥捐氨澶辫触');
        } finally {
            setLoading(false);
        }
    };

    // 杩斿洖棣栭〉
    const handleGoHome = () => {
        if (hasUnsavedChanges) {
            setSaveConfirmVisible(true);
        } else {
            goToHome();
        }
    };

    // 瀹為檯杩斿洖棣栭〉鐨勬搷浣?
    const goToHome = () => {
        setActiveGraphId(null);
        setEngineView('home');
        setHasUnsavedChanges(false);
        setOriginalGraphData(null);
        setSaveConfirmVisible(false);
        setSaveConfirmLoading(false);
        updateUrlParams('home', null);

        // 杩斿洖棣栭〉鏃跺埛鏂板浘璋卞垪琛紝纭繚鏄剧ず鏈€鏂扮殑鏁版嵁
        fetchGraphList();

        // 娓呯悊缂栬緫鍣ㄧ浉鍏崇姸鎬?
        setOpenTabs([]);
        setActiveTab(null);
        setTraceData(null);
        setOutputResult(null);
        setNodeResults([]);
        setHighlightNodeIds([]);
        setErrorNodeIds([]);
        setRuntimeError(null);
    };

    // 澶勭悊淇濆瓨骞惰繑鍥?
    const handleSaveAndGoHome = async () => {
        setSaveConfirmLoading(true);
        const success = await handleSaveGraph();
        setSaveConfirmLoading(false);
        if (success) {
            goToHome();
        }
    };

    // 涓嶄繚瀛樼洿鎺ヨ繑鍥?
    const handleDiscardAndGoHome = () => {
        // 濡傛灉褰撳墠娲诲姩鍥捐氨鏄柊鍒涘缓鐨勶紙ID浠?'new_' 寮€澶达級锛屽垯浠庡垪琛ㄤ腑绉婚櫎瀹?
        if (activeGraphId && activeGraphId.startsWith('new_')) {
            setGraphs(prev => prev.filter(g => g.id !== activeGraphId));
        }
        goToHome();
    };

    // 璁＄畻褰撳墠娲昏穬鐨勫浘璋?- 纭繚渚濊禆椤瑰寘鍚?graphs銆乤ctiveGraphId 鍜?listLoading
    // 瀵逛簬鏂板缓鐨勪复鏃跺浘璋憋紙ID浠?'new_' 寮€澶达級锛屽湪listLoading鐘舵€佷笅涔熷簲璇ヨ兘澶熸樉绀?
    const activeGraph = useMemo(() => {
        console.log('[activeGraph] activeGraphId:', activeGraphId, 'graphs:', graphs.length);
        if (!activeGraphId) {
            return null;
        }

        // 瀵逛簬涓存椂鍒涘缓鐨勫浘璋憋紝鍗充娇 listLoading 涓?true锛屾垜浠篃搴旇鑳藉鎵惧埌瀹?
        if (listLoading && activeGraphId.startsWith('new_')) {
            return graphs.find(g => g.id === activeGraphId) || null;
        }

        // 褰搇istLoading涓簍rue鏃讹紝妫€鏌ユ垜浠鎵剧殑鍥捐氨鏄惁宸茬粡鍦ㄦ湰鍦癵raphs涓?
        if (listLoading) {
            // 鍗充娇鍒楄〃鍦ㄥ姞杞斤紝浣嗗鏋滄垜浠鎵剧殑鍥捐氨宸茬粡鍦ㄦ湰鍦癵raphs涓紝搴旇杩斿洖瀹?
            return graphs.find(g => g.id === activeGraphId) || null;
        }

        return graphs.find(g => g.id === activeGraphId) || null;
    }, [graphs, activeGraphId, listLoading]);

    const cloneDecisionGraph = useCallback((graph: DecisionGraphType) => JSON.parse(JSON.stringify(graph)), []);

    const pushUndoAiPatchSnapshot = useCallback((
        graph: DecisionGraphType,
        summary: string,
        details?: { nodeNames?: string[]; operationTypes?: string[] }
    ) => {
        const settings = loadMinimaxConfig();
        const limit = Math.max(1, Number(settings.undoSnapshotLimit || 20));
        const snapshot: AiUndoSnapshot = {
            graph: cloneDecisionGraph(graph),
            createdAt: new Date().toISOString(),
            summary,
            nodeNames: Array.from(new Set((details?.nodeNames || []).filter(Boolean))),
            operationTypes: Array.from(new Set((details?.operationTypes || []).filter(Boolean))),
        };
        undoAiPatchStackRef.current = [...undoAiPatchStackRef.current.slice(-(limit - 1)), snapshot];
        setUndoAiPatchCount(undoAiPatchStackRef.current.length);
    }, [cloneDecisionGraph]);

    const restoreUndoSnapshot = useCallback((snapshotIndex: number) => {
        const snapshot = undoAiPatchStackRef.current[snapshotIndex];
        if (!snapshot) {
            message.warning('娌℃湁鍙挙鍥炵殑 AI 淇敼');
            return;
        }

        undoAiPatchStackRef.current = undoAiPatchStackRef.current.slice(0, snapshotIndex);
        setUndoAiPatchCount(undoAiPatchStackRef.current.length);
        setJdmGraph(snapshot.graph);
        setHasUnsavedChanges(true);
        setUndoHistoryOpen(false);
        message.success('已撤回到所选快照');
    }, []);

    useEffect(() => {
        undoAiPatchStackRef.current = [];
        setUndoAiPatchCount(0);
        setUndoHistoryOpen(false);
    }, [activeGraphId]);

    const undoHistory = useMemo(() => {
        return [...undoAiPatchStackRef.current].reverse().map((snapshot, reverseIndex) => ({
            ...snapshot,
            actualIndex: undoAiPatchStackRef.current.length - 1 - reverseIndex,
        }));
    }, [undoAiPatchCount]);

    const activeJdmNode = useMemo(() => {
        if (!activeTab) {
            return null;
        }

        return (jdmGraph.nodes || []).find((node: any) => node.id === activeTab) || null;
    }, [activeTab, jdmGraph.nodes]);

    const activeNodeSummary = useMemo(() => {
        if (!activeJdmNode) {
            return null;
        }

        if (activeJdmNode.type === 'decisionTableNode') {
            const inputs = (activeJdmNode.content?.inputs || [])
                .map((item: any) => item.field || item.name)
                .filter(Boolean)
                .join(', ');
            const outputs = (activeJdmNode.content?.outputs || [])
                .map((item: any) => item.field || item.name)
                .filter(Boolean)
                .join(', ');
            const ruleCount = (activeJdmNode.content?.rules || []).length;

            return {
                id: activeJdmNode.id,
                name: activeJdmNode.name || activeJdmNode.id,
                type: activeJdmNode.type,
                summary: `????????${inputs || '?'}?????${outputs || '?'}??????${ruleCount}`,
            };
        }

        if (activeJdmNode.type === 'expressionNode') {
            const expressions = activeJdmNode.content?.expressions || [];
            const firstExpression = expressions[0];

            return {
                id: activeJdmNode.id,
                name: activeJdmNode.name || activeJdmNode.id,
                type: activeJdmNode.type,
                summary: `琛ㄨ揪寮忚妭鐐癸紝鍏?${expressions.length} 鏉¤〃杈惧紡${firstExpression ? `锛岀涓€鏉★細${firstExpression.key} = ${firstExpression.value}` : ''}`,
            };
        }

        return {
            id: activeJdmNode.id,
            name: activeJdmNode.name || activeJdmNode.id,
            type: activeJdmNode.type,
            summary: `鑺傜偣绫诲瀷锛?{activeJdmNode.type}`,
        };
    }, [activeJdmNode]);

    // 鏇存柊鍥捐氨鍚嶇О寮曠敤锛堢敤浜庝繚瀛樼姸鎬侊級
    useEffect(() => {
        if (activeGraph?.name) {
            graphNameRef.current = activeGraph.name;
        }
    }, [activeGraph?.name]);

    // 鏈湴妫€娴嬪浘璋变慨鏀癸紙瀵规瘮JSON锛?
    const checkGraphModification = useCallback(() => {
        if (!activeGraph || !originalGraphData) {
            return false;
        }
        const currentJson = JSON.stringify(activeGraph);
        const originalJson = JSON.stringify(originalGraphData);
        const hasChanges = currentJson !== originalJson;
        setHasUnsavedChanges(hasChanges);
        return hasChanges;
    }, [activeGraph, originalGraphData]);

    // 褰撴縺娲荤殑鍥捐氨鍙樺寲鏃讹紝涓嶅仛浠讳綍鎿嶄綔
    // hasUnsavedChanges 鍜?originalGraphData 鐢卞悇鑷殑澶勭悊鍑芥暟绠＄悊锛?
    // - handleCreateGraph: 璁剧疆 hasUnsavedChanges=true, originalGraphData=null
    // - handleOpenEditor: 璁剧疆 hasUnsavedChanges=false, originalGraphData=鍥捐氨鏁版嵁
    // - handleSaveGraph: 璁剧疆 hasUnsavedChanges=false, originalGraphData=褰撳墠鍥捐氨鏁版嵁

    // 澶勭悊澶栭儴璺宠浆锛堜粠鍏朵粬椤甸潰璺宠浆鍒扮壒瀹氬浘璋憋級
    useEffect(() => {
        const targetId = localStorage.getItem('pms_target_graph_id');
        if (targetId && graphs.some(g => g.id === targetId) && !listLoading) {
            handleOpenEditor(targetId);
            localStorage.removeItem('pms_target_graph_id');
        }
    }, [graphs, listLoading]);

    // 鑱氬悎鎵€鏈夊叧鑱旀鍥捐氨鐨勪汉鍛樻姤鍛?
    const relatedReports = useMemo(() => {
        if (!activeGraph || !monthlyReports) return [];
        const results: { report: MonthlyReport, item: PayslipItem }[] = [];
        
        // 鍊掑簭閬嶅巻鏈堝害鎶ュ憡锛岃幏鍙栨渶鏂扮殑蹇収鏁版嵁
        for (let i = monthlyReports.length - 1; i >= 0; i--) {
            const report = monthlyReports[i];
            for (const item of report.items || []) {
                const isIdMatch = item.trace?.ruleId === activeGraph.id;
                const isNameMatch = item.trace?.ruleName === activeGraph.name;
                const hasSharedNodes = item.trace?.steps?.some(step => 
                    activeGraph.nodes.some(n => n.id === step.nodeId)
                );

                if (isIdMatch || isNameMatch || hasSharedNodes) {
                    results.push({ report, item });
                }
            }
        }
        return results;
    }, [activeGraph, monthlyReports]);

    // 褰撶粍浠跺嵏杞芥椂锛屾垨鑰呭綋 hasUnsavedChanges 鍙樺寲鏃讹紝璁剧疆椤甸潰鍗歌浇璀﹀憡
    useEffect(() => {
        const handleBeforeUnload = (event) => {
            if (hasUnsavedChanges) {
                event.preventDefault();
                event.returnValue = '鎮ㄦ湁鏈繚瀛樼殑鏇存敼锛岀‘瀹氳绂诲紑鍚楋紵';
                return '鎮ㄦ湁鏈繚瀛樼殑鏇存敼锛岀‘瀹氳绂诲紑鍚楋紵';
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [hasUnsavedChanges]);

    const [peopleSearchTerm, setPeopleSearchTerm] = useState('');
    const [selectedReportIdx, setSelectedReportIdx] = useState<number | null>(null);

    // 榛樿灞曠ず鏈€鍚庝竴鏉′汉鍛樻暟鎹?
    useEffect(() => {
        if (relatedReports.length > 0 && selectedReportIdx === null) {
            setSelectedReportIdx(0); 
        }
    }, [relatedReports, selectedReportIdx]);

    const filteredPeopleResults = useMemo(() => {
        if (!peopleSearchTerm) return relatedReports;
        return relatedReports.filter(r => r.report.userName.includes(peopleSearchTerm));
    }, [relatedReports, peopleSearchTerm]);

    const activeResult = selectedReportIdx !== null ? relatedReports[selectedReportIdx] : null;
    const latestTrace = activeResult?.item.trace || null;

    // Canvas state
    const canvasRef = useRef<HTMLDivElement>(null);
    const [pan, setPan] = useState({ x: 60, y: 40 });
    const [zoom, setZoom] = useState(1);
    const [draggingNode, setDraggingNode] = useState<string | null>(null);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [panStart, setPanStart] = useState({ x: 0, y: 0 });
    const [connecting, setConnecting] = useState<{ nodeId: string; portId: string; portIdx: number } | null>(null);
    const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
    const [hoveredInputPort, setHoveredInputPort] = useState<string | null>(null);

    // Node settings drawer
    const [drawerNodeId, setDrawerNodeId] = useState<string | null>(null);
    const drawerNode = activeGraph?.nodes.find(n => n.id === drawerNodeId) || null;
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Editor tabs
    const [openTabs, setOpenTabs] = useState<{ nodeId: string; label: string; type: RENodeType }[]>([]);
    const [bottomTab, setBottomTab] = useState<'output' | 'input' | 'trace'>('output');
    const [sandboxResult, setSandboxResult] = useState<{
        performance: string;
        finalContext: any;
        traces: { id: string; label: string; duration: string; outputs: any; }[];
    } | null>(null);
    const [selectedTraceId, setSelectedTraceId] = useState<string | null>('final');
    const [selectedTraceNode, setSelectedTraceNode] = useState<string | null>(null);
    const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
    const [activeTraceNodeIdx, setActiveTraceNodeIdx] = useState(0);
    const [sandboxInput] = useState<string>(JSON.stringify({
        "dept": "鍐呭嫟",
        "name": "黄星月",
        "sale_amount": 8846.07,
        "sale_goal": 9175.00,
        "manager_score": 100,
        "gross_amount": 0,
        "gross_goal": 0,
        "liability_rate": 0
    }, null, 2));

    // 闃叉姈妫€鏌?JSON 鏍煎紡閿欒
    const jsonCheckTimerRef = useRef<NodeJS.Timeout | null>(null);
    useEffect(() => {
        // 娓呴櫎涔嬪墠鐨勫畾鏃跺櫒
        if (jsonCheckTimerRef.current) {
            clearTimeout(jsonCheckTimerRef.current);
        }
        // 寤惰繜 300ms 妫€鏌?JSON 鏍煎紡
        jsonCheckTimerRef.current = setTimeout(() => {
            try {
                if (requestInput && requestInput.trim()) {
                    JSON.parse(requestInput);
                }
                setRequestError(null);
            } catch (e: any) {
                setRequestError(e.message);
            }
        }, 300);
        return () => {
            if (jsonCheckTimerRef.current) {
                clearTimeout(jsonCheckTimerRef.current);
            }
        };
    }, [requestInput]);

    const nodeCounters = useRef<Record<string, number>>({ request: 0, decisionTable: 0, expression: 0, function: 0, switch: 0 });

    // Graph CRUD - 鍒涘缓鏂板浘璋憋紙浠呭墠绔垱寤猴紝涓嶄繚瀛橈級
    const handleCreateGraph = async () => {
        // 娓呯悊涔嬪墠鍙兘瀛樺湪鐨勬湭淇濆瓨涓存椂鍥捐氨
        setGraphs(prev => prev.filter(g => !g.id.startsWith('new_')));

        // 鐢熸垚鏃ユ湡鏃堕棿鏍煎紡鐨勫悕绉帮細瑙勫垯_YYYYMMDD_HHMM
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const graphName = `瑙勫垯_${year}${month}${day}_${hours}${minutes}`;

        // 鍒濆鍖朖DM缂栬緫鍣ㄧ殑榛樿鏁版嵁缁撴瀯
        const defaultJdmGraph = {
            contentType: "application/vnd.gorules.decision",
            nodes: [{
                id: genId(),
                type: 'inputNode',
                name: 'request',
                position: { x: 365, y: 355 },
                content: {
                    schema: "{\n  \"type\": \"object\",\n  \"properties\": {}\n}"
                }
            }],
            edges: []
        };

        // 绔嬪嵆璋冪敤鍚庣鍒涘缓鍥捐氨锛岃幏鍙栫湡瀹?ID
        try {
            const response = await saveRuleGraph({
                name: graphName,
                department: workspaceDepartment || undefined,
                graphData: defaultJdmGraph,
                requestParams: {}
            });

            const { code, data, message: msg } = response.data;
            if (code === 0 && data.id) {
                // 鍒涘缓鎴愬姛锛屼娇鐢ㄥ悗绔繑鍥炵殑鐪熷疄 ID
                const realId = data.id;

                // 鍒涘缓鏈湴鍥捐氨瀵硅薄
                const newGraph: RuleEngineGraph = {
                    id: realId,
                    name: data.name || graphName,
                    department: workspaceDepartment || undefined,
                    nodes: [
                        { id: genId(), type: 'request', label: '杈撳叆鏁版嵁', x: 50, y: 150, config: { fields: [] }, outputPorts: [{ id: 'out' }] }
                    ],
                    edges: []
                };

                // 娣诲姞鍒板浘璋卞垪琛?
                setGraphs(prev => [...prev, newGraph]);

                // 璁剧疆 JDM 缂栬緫鍣ㄦ暟鎹?
                setJdmGraph(defaultJdmGraph);

                // 璁剧疆涓烘椿璺冨浘璋卞苟鍒囨崲鍒扮紪杈戝櫒瑙嗗浘
                setActiveGraphId(realId);
                setEngineView('editor');
                updateUrlParams('editor', realId);

                // 璁剧疆鍏朵粬鐩稿叧鐘舵€?
                setOriginalGraphData(JSON.parse(JSON.stringify(newGraph)));
                setHasUnsavedChanges(false);
                setOpenTabs([]);
                setActiveTab(null);
                setRequestInput('');

                // 娓呯悊妯℃嫙鍣ㄧ浉鍏崇姸鎬?
                setTraceData(null);
                setOutputResult(null);
                setNodeResults([]);
                setHighlightNodeIds([]);
                setErrorNodeIds([]);
                setRuntimeError(null);

                message.success('鍒涘缓鎴愬姛');
            } else {
                message.error(msg || '鍒涘缓鍥捐氨澶辫触');
            }
        } catch (error: any) {
            console.error('鍒涘缓鍥捐氨澶辫触:', error);
            message.error(error.message || '鍒涘缓鍥捐氨澶辫触');
        }
    };

    // GoRules JSON import
    const handleImportGoRules = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const json = ev.target?.result as string;
                const importedGraph = importGoRulesJson(json);

                // 妫€鏌ユ槸鍚﹀凡瀛樺湪鍚屽悕鍥捐氨锛屽鏋滄湁鍒欐浛鎹紱鍚﹀垯娣诲姞鏂板浘璋?
                setGraphs(prev => {
                    const existingIndex = prev.findIndex(g => g.name === importedGraph.name);
                    if (existingIndex >= 0) {
                        const updated = [...prev];
                        // 淇濇寔鍘熷浘鐨処D锛屽彧鏇存柊鍐呭
                        updated[existingIndex] = { ...importedGraph, id: prev[existingIndex].id };
                        return updated;
                    } else {
                        // 濡傛灉涓嶅瓨鍦ㄥ悓鍚嶅浘璋憋紝鍒欎娇鐢ㄥ鍏ョ殑鍥捐氨锛堜繚鐣欏叾鐢熸垚鐨処D锛?
                        return [...prev, importedGraph];
                    }
                });

                // 璁剧疆涓哄垰瀵煎叆/鏇存柊鐨勫浘璋变负娲诲姩鍥?
                setTimeout(() => {
                    // 鏌ユ壘瀵煎叆鐨勫浘璋辩殑ID
                    setGraphs(currentGraphs => {
                        const graphToActivate = currentGraphs.find(g => g.name === importedGraph.name);
                        if (graphToActivate) {
                            setOpenTabs([]);
                            setActiveTab(null);
                            handleOpenEditor(graphToActivate.id);
                        }
                        return currentGraphs;
                    });

                    alert('成功导入 GoRules 图谱：' + importedGraph.name);
                }, 100); // 鐭殏寤惰繜浠ョ‘淇濈姸鎬佹洿鏂?

            } catch (err) {
                alert('导入失败：JSON 格式不正确');
                console.error(err);
            }
        };
        reader.readAsText(file);
        e.target.value = ''; // reset
    };

    // Export current graph as GoRules compatible JSON
    const handleExportGraph = () => {
        if (!activeGraph) {
            alert('???????????');
            return;
        }

        // 杞崲褰撳墠鍥捐氨涓?GoRules 鏍煎紡
        const goRulesFormat = convertToGoRulesFormat(activeGraph);

        const dataStr = JSON.stringify(goRulesFormat, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);

        const exportFileDefaultName = `${activeGraph.name || 'graph'}.json`;

        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        linkElement.click();

        alert(`鉁?鍥捐氨宸插鍑? ${exportFileDefaultName}`);
    };

    // Export all graphs as GoRules compatible JSON
    const handleExportAllGraphs = () => {
        if (graphs.length === 0) {
            alert('鉂?娌℃湁鍥捐氨鍙互瀵煎嚭');
            return;
        }

        // 杞崲鎵€鏈夊浘璋变负 GoRules 鏍煎紡
        let allGraphsGoRulesFormat = [];

        graphs.forEach(graph => {
            allGraphsGoRulesFormat.push(convertToGoRulesFormat(graph));
        });

        const dataStr = JSON.stringify(allGraphsGoRulesFormat, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);

        const exportFileDefaultName = `rule_graphs_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;

        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        linkElement.click();

        alert(`鉁?鍏ㄩ儴鍥捐氨宸插鍑? ${exportFileDefaultName}`);
    };

    // Convert internal graph format to GoRules format
    const convertToGoRulesFormat = (graph) => {
        const graphNodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
        const graphEdges = Array.isArray(graph?.edges) ? graph.edges : [];
        const nodes = graphNodes.map(node => {
            // 鏄犲皠鍐呴儴鑺傜偣绫诲瀷鍒?GoRules 鑺傜偣绫诲瀷
            let goRulesType;
            switch (node.type) {
                case 'request': goRulesType = 'inputNode'; break;
                case 'decisionTable': goRulesType = 'decisionTableNode'; break;
                case 'expression': goRulesType = 'expressionNode'; break;
                case 'switch': goRulesType = 'switchNode'; break;
                case 'function': goRulesType = 'functionNode'; break;
                default: goRulesType = 'expressionNode';
            }

            let content = {};

            // 鏍规嵁鑺傜偣绫诲瀷杞崲鍐呭
            switch (node.type) {
                case 'decisionTable':
                    const dtConfig = node.config || {};
                    const dtColumns = Array.isArray(dtConfig.columns) ? dtConfig.columns : [];
                    const dtRows = Array.isArray(dtConfig.rows) ? dtConfig.rows : [];
                    // 杞崲鍐崇瓥琛ㄩ厤缃?
                    const inputs = [];
                    const outputs = [];
                    const rules = [];

                    if (dtColumns.length) {
                        dtColumns.forEach(col => {
                            if (col.kind === 'input') {
                                inputs.push({
                                    id: col.id.substring(0, 2), // 绠€鍖朓D
                                    name: col.fieldType,
                                    field: col.field
                                });
                            } else if (col.kind === 'output') {
                                outputs.push({
                                    id: col.id.substring(0, 2), // 绠€鍖朓D
                                    name: col.fieldType,
                                    field: col.field
                                });
                            }
                        });
                    }

                    if (dtRows.length) {
                        dtRows.forEach((row, rowIndex) => {
                            const rule = { _id: `r${rowIndex + 1}` };

                            Object.keys(row.cells || {}).forEach(colId => {
                                const cellValue = row.cells[colId];
                                // 鏍规嵁鍒桰D鏄犲皠鍒癎oRules瀛楁ID
                                const colDef = dtColumns.find(c => c.id === colId);
                                if (colDef) {
                                    const fieldDef = inputs.concat(outputs).find(f => f.field === colDef.field);
                                    if (fieldDef) {
                                        rule[fieldDef.id] = cellValue;
                                    } else {
                                        // 濡傛灉鎵句笉鍒板尮閰嶇殑瀛楁锛屼娇鐢ㄧ畝鍖朓D
                                        rule[colId.substring(0, 2)] = cellValue;
                                    }
                                }
                            });

                            rules.push(rule);
                        });
                    }

                    content = {
                        hitPolicy: 'first',
                        rules,
                        inputs,
                        outputs,
                        passThrough: true,
                        inputField: null,
                        outputPath: null,
                        executionMode: 'single'
                    };
                    break;

                case 'expression':
                    const expConfig = node.config || {};
                    const expRows = Array.isArray(expConfig.rows) ? expConfig.rows : [];
                    const expressions = [];

                    if (expRows.length) {
                        expRows.forEach((row, idx) => {
                            expressions.push({
                                id: `e${idx + 1}`,
                                key: row.key || `key${idx}`,
                                value: row.expression || ''
                            });
                        });
                    }

                    content = {
                        expressions,
                        passThrough: false,
                        inputField: null,
                        outputPath: null,
                        executionMode: 'single'
                    };
                    break;

                case 'switch':
                    const switchConfig = node.config || {};
                    const switchConditions = Array.isArray(switchConfig.conditions) ? switchConfig.conditions : [];
                    const statements = [];

                    if (switchConditions.length) {
                        switchConditions.forEach((condition, idx) => {
                            statements.push({
                                id: `stmt_${idx}_${Date.now()}`,
                                condition: condition.expression || '',
                                isDefault: false
                            });
                        });
                    }

                    content = {
                        hitPolicy: switchConfig.hitPolicy || 'first',
                        statements
                    };
                    break;

                case 'request':
                    content = {
                        schema: node.config?.fields ? JSON.stringify(node.config.fields) : "{\n  \"type\": \"object\",\n  \"properties\": {}\n}"
                    };
                    break;

                case 'function':
                    content = {
                        code: node.config?.code || '// function code'
                    };
                    break;
            }

            return {
                id: node.id,
                type: goRulesType,
                name: node.label,
                position: {
                    x: Math.max(0, node.x - 500), // 璋冩暣鍧愭爣锛屼娇鍏跺尮閰嶅鍏ユ椂鐨勫亸绉?
                    y: Math.max(0, node.y - 100)
                },
                content
            };
        });

        // 澶勭悊杈?
        const edges = graphEdges.map(edge => {
            return {
                id: edge.id,
                sourceId: edge.sourceNodeId,
                targetId: edge.targetNodeId,
                type: 'edge',
                sourceHandle: edge.sourcePortId !== 'out' ? edge.sourcePortId : undefined // 浠呭湪闈為粯璁ょ鍙ｆ椂璁剧疆
            };
        });

        return {
            contentType: "application/vnd.gorules.decision",
            nodes,
            edges
        };
    };


    const updateGraph = useCallback((fn: (g: RuleEngineGraph) => RuleEngineGraph) => {
        setGraphs(prev => prev.map(g => g.id === activeGraphId ? fn(g) : g));

        // 妫€娴嬩慨鏀圭姸鎬?
        if (activeGraphId && activeGraph) {
            checkGraphModification();
        }
    }, [activeGraphId, activeGraph, checkGraphModification]);

    const updateGraphName = useCallback((id: string, newName: string) => {
        setGraphs(prev => prev.map(g => g.id === id ? { ...g, name: newName } : g));

        // 妫€娴嬩慨鏀圭姸鎬?
        if (activeGraphId === id && activeGraph) {
            checkGraphModification();
        }
    }, [setGraphs, activeGraphId, activeGraph, checkGraphModification]);

    // Node CRUD
    const addNode = useCallback((type: RENodeType, x: number, y: number) => {
        nodeCounters.current[type]++;
        const labels: Record<RENodeType, string> = {
            request: '瑕佹眰', decisionTable: `鍐崇瓥琛?{nodeCounters.current.decisionTable}`,
            expression: `琛ㄨ揪寮?{nodeCounters.current.expression}`, function: `鍑芥暟${nodeCounters.current.function}`,
            switch: `switch${nodeCounters.current.switch}`,
        };
        const node: RENode = { id: genId(), type, label: labels[type], x, y, config: defaultConfig(type), outputPorts: defaultPorts(type) };
        updateGraph(g => ({ ...g, nodes: [...g.nodes, node] }));

        // 妫€娴嬩慨鏀圭姸鎬?
        checkGraphModification();
    }, [updateGraph, checkGraphModification]);

    const deleteNode = useCallback((nodeId: string) => {
        updateGraph(g => ({ ...g, nodes: g.nodes.filter(n => n.id !== nodeId), edges: g.edges.filter(e => e.sourceNodeId !== nodeId && e.targetNodeId !== nodeId) }));
        setOpenTabs(prev => prev.filter(t => t.nodeId !== nodeId));
        if (activeTab === nodeId) setActiveTab(null);

        // 妫€娴嬩慨鏀圭姸鎬?
        checkGraphModification();
    }, [updateGraph, activeTab, checkGraphModification]);

    const updateNodeConfig = useCallback((nodeId: string, config: any) => {
        updateGraph(g => ({ ...g, nodes: g.nodes.map(n => n.id === nodeId ? { ...n, config } : n) }));

        // 妫€娴嬩慨鏀圭姸鎬?
        checkGraphModification();
    }, [updateGraph, checkGraphModification]);

    // Update node label from drawer
    const updateNodeLabel = useCallback((nodeId: string, label: string) => {
        updateGraph(g => ({ ...g, nodes: g.nodes.map(n => n.id === nodeId ? { ...n, label } : n) }));

        // 妫€娴嬩慨鏀圭姸鎬?
        checkGraphModification();
    }, [updateGraph, checkGraphModification]);

    // Update node outputPath (stored in config)
    const updateNodeOutputPath = useCallback((nodeId: string, outputPath: string) => {
        updateGraph(g => ({ ...g, nodes: g.nodes.map(n => n.id === nodeId ? { ...n, config: { ...n.config, outputPath } } : n) }));

        // 妫€娴嬩慨鏀圭姸鎬?
        checkGraphModification();
    }, [updateGraph, checkGraphModification]);

    const updateNodePorts = useCallback((nodeId: string, ports: REPort[]) => {
        updateGraph(g => ({ ...g, nodes: g.nodes.map(n => n.id === nodeId ? { ...n, outputPorts: ports } : n) }));

        // 妫€娴嬩慨鏀圭姸鎬?
        checkGraphModification();
    }, [updateGraph, checkGraphModification]);

    // Edge CRUD
    const addEdge = useCallback((srcId: string, srcPort: string, tgtId: string) => {
        if (srcId === tgtId) return;
        updateGraph(g => {
            if (g.edges.some(e => e.sourceNodeId === srcId && e.sourcePortId === srcPort && e.targetNodeId === tgtId)) return g;
            return { ...g, edges: [...g.edges, { id: genId(), sourceNodeId: srcId, sourcePortId: srcPort, targetNodeId: tgtId }] };
        });

        // 妫€娴嬩慨鏀圭姸鎬?
        checkGraphModification();
    }, [updateGraph, checkGraphModification]);

    const deleteEdge = useCallback((id: string) => {
        updateGraph(g => ({ ...g, edges: g.edges.filter(e => e.id !== id) }));

        // 妫€娴嬩慨鏀圭姸鎬?
        checkGraphModification();
    }, [updateGraph, checkGraphModification]);

    // Canvas helpers
    const screenToCanvas = useCallback((sx: number, sy: number) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return { x: 0, y: 0 };
        return { x: (sx - rect.left - pan.x) / zoom, y: (sy - rect.top - pan.y) / zoom };
    }, [pan, zoom]);

    const getOutputPortPos = (node: RENode, portIdx: number) => {
        if (node.type === 'switch') {
            // Port is on the node border, vertically aligned with delete icon
            // Header: ~40px, each condition row: 48px
            // Port Y = node.y + header(40) + portIdx * 48 + 24 (center of condition)
            return { x: node.x + NODE_W, y: node.y + 38 + portIdx * 48 + 24 };
        }
        return { x: node.x + NODE_W, y: node.y + getNodeHeight(node) / 2 };
    };

    const getInputPortPos = (node: RENode) => ({ x: node.x, y: node.y + getNodeHeight(node) / 2 });

    // Mouse handlers 鈥?improved to separate panning, node dragging, and connecting
    const handleCanvasMouseDown = (e: React.MouseEvent) => {
        // Only left button
        if (e.button !== 0) return;
        // If connecting, clicking on blank canvas cancels the connection
        if (connecting) {
            setConnecting(null);
            return;
        }
        // Only start panning if clicking on blank canvas (not on a node or port)
        const target = e.target as HTMLElement;
        if (target === canvasRef.current || target.dataset?.canvas === 'true') {
            setIsPanning(true);
            setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
            setDrawerNodeId(null); // Close drawer on blank click
            e.preventDefault(); // Prevent text selection
        }
    };

    const handleCanvasMouseMove = (e: React.MouseEvent) => {
        setMousePos({ x: e.clientX, y: e.clientY });
        if (isPanning) {
            setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
        }
        if (draggingNode && activeGraph) {
            const pos = screenToCanvas(e.clientX, e.clientY);
            const snapX = Math.round((pos.x - dragStart.x) / 20) * 20;
            const snapY = Math.round((pos.y - dragStart.y) / 20) * 20;
            updateGraph(g => ({ ...g, nodes: g.nodes.map(n => n.id === draggingNode ? { ...n, x: snapX, y: snapY } : n) }));
        }
    };

    const handleCanvasMouseUp = () => {
        setIsPanning(false);
        setDraggingNode(null);
        if (connecting && activeGraph) {
            const pos = screenToCanvas(mousePos.x, mousePos.y);
            for (const nd of activeGraph.nodes) {
                if (nd.id === connecting.nodeId) continue;
                const ip = getInputPortPos(nd);
                if (Math.abs(pos.x - ip.x) < 30 && Math.abs(pos.y - ip.y) < 30) {
                    addEdge(connecting.nodeId, connecting.portId, nd.id);
                    break;
                }
            }
            setConnecting(null);
        }
    };

    // Global mouseup to handle mouse released outside canvas
    useEffect(() => {
        const handleGlobalMouseUp = () => {
            if (isPanning) setIsPanning(false);
            if (draggingNode) setDraggingNode(null);
            // Don't cancel connecting on global mouseup - only on canvas click or successful connection
        };
        window.addEventListener('mouseup', handleGlobalMouseUp);
        return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
    }, [isPanning, draggingNode]);

    const handleNodeMouseDown = (e: React.MouseEvent, nodeId: string) => {
        e.stopPropagation();
        if (e.button !== 0) return;
        if (connecting) return; // Don't start dragging while connecting
        const pos = screenToCanvas(e.clientX, e.clientY);
        const nd = activeGraph?.nodes.find(n => n.id === nodeId);
        if (nd) { setDragStart({ x: pos.x - nd.x, y: pos.y - nd.y }); setDraggingNode(nodeId); }
    };

    const handleOutputPortClick = (e: React.MouseEvent, nodeId: string, portId: string, portIdx: number) => {
        e.stopPropagation();
        e.preventDefault();
        setConnecting({ nodeId, portId, portIdx });
    };

    const handleInputPortClick = (e: React.MouseEvent, nodeId: string) => {
        e.stopPropagation();
        e.preventDefault();
        if (connecting && connecting.nodeId !== nodeId) {
            addEdge(connecting.nodeId, connecting.portId, nodeId);
            setConnecting(null);
        }
    };

    // 澶勭悊鑺傜偣閫変腑锛堜粎楂樹寒鏄剧ず锛屼笉杩涘叆缂栬緫妯″紡锛?
    const handleNodeSelect = (e: React.MouseEvent, node: RENode) => {
        e.stopPropagation();
        // 璁剧疆涓洪€変腑鐘舵€侊紙楂樹寒鏄剧ず锛?
        setDrawerNodeId(node.id);
    };

    const handleNodeClick = (e: React.MouseEvent, node: RENode) => {
        e.stopPropagation();
        setDrawerNodeId(node.id);
        // switch 鑺傜偣鐗规畩锛屼笉杩涘叆缂栬緫椤?
        if (node.type !== 'request' && node.type !== 'switch') {
            if (!openTabs.find(t => t.nodeId === node.id)) setOpenTabs(prev => [...prev, { nodeId: node.id, label: node.label, type: node.type }]);
            setActiveTab(node.id);
        }
    };

    // Drag from toolbar
    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        const type = e.dataTransfer.getData('nodeType') as RENodeType;
        if (!type || !activeGraph) return;
        const pos = screenToCanvas(e.clientX, e.clientY);
        addNode(type, Math.round(pos.x / 20) * 20, Math.round(pos.y / 20) * 20);
    };

    // Build input data
    const contextInputData = useMemo(() => ({
        metrics: metrics.map(m => ({ id: m.id, name: m.name, unit: m.unit })),
        targets: targetDefinitions.map(t => ({ id: t.id, name: t.name, variableKey: t.variableKey })),
        scores: (systemConfigs || []).filter(c => c.type === 'score').map(c => ({ id: c.id, metricId: c.metricId, value: c.value })),
    }), [metrics, targetDefinitions, systemConfigs]);

    // 淇濆瓨鍥捐氨鍒板悗绔?
    const handleSaveGraph = async (): Promise<boolean> => {
        if (!activeGraph) {
            message.error('娌℃湁鍙繚瀛樼殑鍥捐氨');
            return false;
        }

        try {
            // 浣跨敤JDM缂栬緫鍣ㄧ殑瀹為檯鏁版嵁浣滀负graphData锛岀‘淇濅繚瀛樼殑鏄敾甯冧笂鐨勬渶鏂扮姸鎬?
            let parsedRequestParams: Record<string, any> = {};
            if (requestInput.trim()) {
                try {
                    parsedRequestParams = JSON.parse(requestInput);
                } catch (e) {
                    console.error('requestInput JSON 瑙ｆ瀽澶辫触:', e);
                    message.warning('Request JSON ?????????????');
                }
            }

            const graphData = {
                ...jdmGraph,
                contentType: jdmGraph.contentType || "application/vnd.gorules.decision",
            };

            const saveData = {
                name: activeGraph.name,
                description: activeGraph.description,
                tags: activeGraph.tags,
                department: activeGraph.department || workspaceDepartment || undefined,
                graphData: graphData,
                requestParams: parsedRequestParams
            };

            // 鎵€鏈夊浘璋遍兘鏈夌湡瀹?ID锛岀洿鎺ヤ娇鐢?activeGraph.id
            const response = await saveRuleGraph(saveData, activeGraph.id);

            const { code, message: msg, data } = response.data;
            if (code === 0) {
                message.success(msg || '淇濆瓨鎴愬姛');

                // 鏇存柊鏈湴鍥捐氨鏁版嵁
                const updatedGraph = {
                    ...activeGraph,
                    name: data.name || activeGraph.name,
                    nodes: activeGraph.nodes,
                    edges: activeGraph.edges
                };

                // 鏇存柊鍘熷鏁版嵁鐢ㄤ簬淇敼妫€娴?
                setOriginalGraphData(JSON.parse(JSON.stringify(updatedGraph)));
                setHasUnsavedChanges(false);

                // 濡傛灉鍚嶇О琚悗绔慨鏀癸紝鏇存柊鏈湴鐘舵€?
                if (data.name && data.name !== activeGraph.name) {
                    setGraphs(prev => prev.map(g =>
                        g.id === activeGraph.id
                            ? { ...g, name: data.name }
                            : g
                    ));
                }
                return true;
            } else if (code === 421) {
                // 鍚嶇О閲嶅
                message.error(msg || '瑙勫垯鍥惧悕绉板凡瀛樺湪锛岃浣跨敤鍏朵粬鍚嶇О');
                return false;
            } else {
                message.error(msg || '淇濆瓨澶辫触');
                return false;
            }
        } catch (error: any) {
            // 澶勭悊 axios 鍝嶅簲閿欒
            if (error.response?.data?.code === 421) {
                message.error(error.response.data.message || '瑙勫垯鍥惧悕绉板凡瀛樺湪锛岃浣跨敤鍏朵粬鍚嶇О');
            } else {
                console.error('淇濆瓨鍥捐氨澶辫触:', error);
                message.error(error.message || '淇濆瓨澶辫触锛岃绋嶅悗閲嶈瘯');
            }
            return false;
        }
    };

    // 鑺傛祦 refs
    const saveThrottleRef = useRef(0);
    const runThrottleRef = useRef(0);

    // 鍒犻櫎鍥捐氨 - 缁戝畾妯℃澘鎻愮ず寮圭獥
    const [boundTemplatesModalVisible, setBoundTemplatesModalVisible] = useState(false);
    const [boundTemplates, setBoundTemplates] = useState<{
        id: number;
        name: string;
        type: string;
        department?: string;
    }[]>([]);


    // 鍒犻櫎鍥捐氨
    const handleDeleteGraph = async (id: string, name: string) => {
        showConfirm({
            title: '?????',
            message: `????????"${name}"??????????`,
            confirmText: '??',
            onConfirm: async () => {
                try {
                    const response = await deleteRuleGraph(id);
                    const { code, message: msg, data } = response.data;

                    if (code === 0) {
                        message.success(msg || '鍒犻櫎鎴愬姛');
                        setGraphs(prev => prev.filter(g => g.id !== id));
                        if (activeGraphId === id) {
                            handleGoHome();
                            setOpenTabs([]);
                            setActiveTab(null);
                        }
                    } else if (code === 420 && data?.bound_templates) {
                        // 瑙勫垯鍥捐妯℃澘缁戝畾锛屾樉绀虹粦瀹氫俊鎭?
                        setBoundTemplates(data.bound_templates);
                        setBoundTemplatesModalVisible(true);
                    } else {
                        message.error(msg || '鍒犻櫎澶辫触');
                    }
                } catch (error: any) {
                    // 澶勭悊 axios 鍝嶅簲閿欒
                    if (error.response?.data?.code === 420 && error.response?.data?.data?.bound_templates) {
                        setBoundTemplates(error.response.data.data.bound_templates);
                        setBoundTemplatesModalVisible(true);
                    } else {
                        console.error('鍒犻櫎鍥捐氨澶辫触:', error);
                        message.error(error.message || '鍒犻櫎澶辫触锛岃绋嶅悗閲嶈瘯');
                    }
                }
            },
        });
    };

    // Bezier path for SVG edge overlay
    const bezier = (x1: number, y1: number, x2: number, y2: number) => {
        const d = Math.abs(x2 - x1) * 0.5;
        return `M${x1},${y1} C${x1 + d},${y1} ${x2 - d},${y2} ${x2},${y2}`;
    };

    const deptCounts = useMemo(
        () =>
            departments.reduce<Record<string, number>>((acc, department) => {
                acc[department] = graphs.filter(g => g.department === department).length;
                return acc;
            }, {}),
        [departments, graphs],
    );

    const filteredGraphs = graphs
        .filter(g => !workspaceDepartment || g.department === workspaceDepartment)
        .filter(g => g.name.toLowerCase().includes(searchTerm.toLowerCase()))
        .sort((a, b) => {
            // 鎸夊垱寤烘椂闂存搴忔帓鍒楋紙鏈€鏃╁垱寤虹殑鍦ㄦ渶鍓嶉潰锛?
            const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
            const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
            return timeA - timeB;
        });

    // 鈹€鈹€ Render: Tab editors 鈹€鈹€
    const renderDecisionTableEditor = (node: RENode) => {
        const rawCfg = (node.config || {}) as Partial<DecisionTableConfig> & Record<string, any>;
        const columns = Array.isArray(rawCfg.columns) ? rawCfg.columns : [];
        const rows = Array.isArray(rawCfg.rows) ? rawCfg.rows : [];
        const cfg = { ...rawCfg, columns, rows } as DecisionTableConfig & Record<string, any>;
        const inputCols = columns.filter(c => c.kind === 'input');
        const outputCols = columns.filter(c => c.kind === 'output');
        const addCol = (kind: 'input' | 'output') => updateNodeConfig(node.id, { ...cfg, columns: [...columns, { id: genId(), field: '', fieldType: 'string', kind }] });
        const addRow = () => { const row: DTRow = { id: genId(), cells: {} }; columns.forEach(c => row.cells[c.id] = ''); updateNodeConfig(node.id, { ...cfg, rows: [...rows, row] }); };
        const upCell = (rid: string, cid: string, v: string) => updateNodeConfig(node.id, { ...cfg, rows: rows.map(r => r.id === rid ? { ...r, cells: { ...r.cells, [cid]: v } } : r) });
        const upColName = (cid: string, f: string) => updateNodeConfig(node.id, { ...cfg, columns: columns.map(c => c.id === cid ? { ...c, field: f } : c) });
        const upColType = (cid: string, ft: string) => updateNodeConfig(node.id, { ...cfg, columns: columns.map(c => c.id === cid ? { ...c, fieldType: ft } : c) });
        const delCol = (cid: string) => updateNodeConfig(node.id, { ...cfg, columns: columns.filter(c => c.id !== cid) });

        // 鑾峰彇褰撳墠鑺傜偣鐨勮绠楃粨鏋?
        const nodeTrace = traceData?.[node.id];
        const nodeOutput = nodeTrace?.output || null;
        const hasSimulationResult = nodeOutput !== null;

        return (
            <div className="flex-1 overflow-auto bg-white">
                {/* 鏄剧ず璁＄畻缁撴灉 */}
                {hasSimulationResult && (
                    <div className="px-4 py-2 bg-green-50 border-b border-green-200 flex items-center gap-3">
                        <span className="text-xs font-medium text-green-700">璁＄畻缁撴灉:</span>
                        {outputCols.map(col => {
                            const resultValue = nodeOutput?.[col.field];
                            return (
                                <span key={col.id} className="text-xs">
                                    <span className="text-gray-500">{col.field}:</span>
                                    <span className="ml-1 font-mono font-medium text-green-600">
                                        {resultValue !== undefined
                                            ? (typeof resultValue === 'object' ? JSON.stringify(resultValue) : String(resultValue))
                                            : '-'}
                                    </span>
                                </span>
                            );
                        })}
                    </div>
                )}
                <div className="flex items-center gap-2 px-4 py-2 border-b border-gray-200 bg-gray-50 text-sm">
                    <button className="px-3 py-1 bg-white border border-gray-300 rounded hover:bg-gray-50 text-xs font-medium">Export Excel</button>
                    <button className="px-3 py-1 bg-white border border-gray-300 rounded hover:bg-gray-50 text-xs font-medium">Import Excel</button>
                </div>
                <div className="overflow-auto">
                    <table className="text-sm border-collapse min-w-full">
                        <thead>
                            <tr className="bg-gray-50">
                                <th className="border border-gray-200 px-3 py-2 text-gray-400 w-10"></th>
                                <th colSpan={Math.max(inputCols.length, 1)} className="border border-gray-200 px-3 py-2 text-left font-semibold text-gray-700">
                                    <input
                                        value={node.config._inputGroupLabel || 'Inputs'}
                                        onChange={e => updateNodeConfig(node.id, { ...cfg, _inputGroupLabel: e.target.value })}
                                        className="bg-transparent outline-none font-semibold text-gray-700 w-20 cursor-text hover:bg-blue-50 rounded px-1 transition"
                                        onMouseDown={e => e.stopPropagation()}
                                    />
                                    <button onClick={() => addCol('input')} className="ml-2 text-blue-500 text-xs hover:text-blue-700">+</button>
                                </th>
                                <th colSpan={Math.max(outputCols.length, 1)} className="border border-gray-200 px-3 py-2 text-left font-semibold text-gray-700">
                                    <input
                                        value={node.config._outputGroupLabel || 'Outputs'}
                                        onChange={e => updateNodeConfig(node.id, { ...cfg, _outputGroupLabel: e.target.value })}
                                        className="bg-transparent outline-none font-semibold text-gray-700 w-20 cursor-text hover:bg-blue-50 rounded px-1 transition"
                                        onMouseDown={e => e.stopPropagation()}
                                    />
                                    <button onClick={() => addCol('output')} className="ml-2 text-blue-500 text-xs hover:text-blue-700">+</button>
                                </th>
                                <th className="border border-gray-200 px-3 py-2 font-semibold text-gray-500">Description</th>
                            </tr>
                            <tr>
                                <th className="border border-gray-200"></th>
                                {inputCols.map(col => (
                                    <th key={col.id} className="border border-gray-200 px-2 py-1.5 min-w-[140px]">
                                        <input value={col.field} onChange={e => upColName(col.id, e.target.value)} placeholder="字段名" className="w-full text-sm font-bold outline-none mb-1" />
                                        <div className="flex items-center gap-1">
                                            <input value={col.fieldType || ''} onChange={e => upColType(col.id, e.target.value)} placeholder="字段类型(可选)" className="w-full text-[10px] bg-green-50 text-green-700 rounded px-1.5 py-0.5 border border-transparent focus:border-green-300 outline-none" />
                                            <button onClick={() => delCol(col.id)} className="text-gray-300 hover:text-red-400 ml-auto"><X className="w-3 h-3" /></button>
                                        </div>
                                    </th>
                                ))}
                                {inputCols.length === 0 && <th className="border border-gray-200 text-xs text-gray-300 px-2">点击 + 添加</th>}
                                {outputCols.map(col => (
                                    <th key={col.id} className="border border-gray-200 px-2 py-1.5 min-w-[140px]">
                                        <input value={col.field} onChange={e => upColName(col.id, e.target.value)} placeholder="字段名(如 dept)" className="w-full text-sm font-bold outline-none mb-1 text-gray-800 focus:text-blue-600" />
                                        <div className="flex items-center gap-1">
                                            <input value={col.fieldType || ''} onChange={e => upColType(col.id, e.target.value)} placeholder="字段类型(可选)" className="w-full text-[10px] bg-blue-50 text-blue-600 rounded px-1.5 py-0.5 border border-transparent focus:border-blue-300 outline-none" />
                                            <button onClick={() => delCol(col.id)} className="text-gray-300 hover:text-red-400 ml-auto flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
                                        </div>
                                    </th>
                                ))}
                                {outputCols.length === 0 && <th className="border border-gray-200 text-xs text-gray-300 px-2">点击 + 添加</th>}
                                <th className="border border-gray-200"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, ri) => (
                                <tr key={row.id} className="hover:bg-blue-50/30">
                                    <td className="border border-gray-200 px-3 py-2 text-center text-gray-400 text-xs">{ri + 1}</td>
                                    {inputCols.map(col => (
                                        <td key={col.id} className="border border-gray-200 px-2 py-1">
                                            <input value={row.cells[col.id] || ''} onChange={e => upCell(row.id, col.id, e.target.value)} placeholder=">100" className="w-full outline-none text-sm" />
                                        </td>
                                    ))}
                                    {inputCols.length === 0 && <td className="border border-gray-200"></td>}
                                    {outputCols.map(col => (
                                        <td key={col.id} className="border border-gray-200 px-2 py-1">
                                            <input value={row.cells[col.id] || ''} onChange={e => upCell(row.id, col.id, e.target.value)} className="w-full outline-none text-sm" />
                                        </td>
                                    ))}
                                    {outputCols.length === 0 && <td className="border border-gray-200"></td>}
                                    <td className="border border-gray-200 px-2 py-1">
                                        <input value={row.cells['__desc'] || ''} onChange={e => upCell(row.id, '__desc', e.target.value)} className="w-full outline-none text-sm text-gray-400" />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <button onClick={addRow} className="flex items-center gap-1 text-blue-500 hover:text-blue-700 text-sm px-4 py-2">
                    <Plus className="w-4 h-4" /> Add row
                </button>
            </div>
        );
    };

    const renderExpressionEditor = (node: RENode) => {
        const rawCfg = (node.config || {}) as Partial<ExpressionConfig>;
        const rows = Array.isArray(rawCfg.rows) ? rawCfg.rows : [];
        const cfg = { ...rawCfg, rows } as ExpressionConfig;
        const addRow = () => updateNodeConfig(node.id, { ...cfg, rows: [...rows, { id: genId(), key: '', expression: '' }] });
        const upRow = (rid: string, f: 'key' | 'expression', v: string) => updateNodeConfig(node.id, { ...cfg, rows: rows.map(r => r.id === rid ? { ...r, [f]: v } : r) });
        const delRow = (rid: string) => updateNodeConfig(node.id, { ...cfg, rows: rows.filter(r => r.id !== rid) });

        // 鑾峰彇褰撳墠鑺傜偣鐨勮绠楃粨鏋?
        const nodeTrace = traceData?.[node.id];
        const nodeOutput = nodeTrace?.output || null;
        const hasSimulationResult = nodeOutput !== null;

        return (
            <div className="flex-1 overflow-auto bg-white">
                <table className="text-sm border-collapse min-w-full">
                    <thead><tr className="bg-gray-50">
                        <th className="border border-gray-200 px-4 py-2.5 text-left font-semibold text-gray-600 w-10"></th>
                        <th className="border border-gray-200 px-4 py-2.5 text-left font-semibold text-gray-600 w-1/4">Key</th>
                        <th className="border border-gray-200 px-4 py-2.5 text-left font-semibold text-gray-600">Expression</th>
                        <th className="border border-gray-200 px-4 py-2.5 text-left font-semibold text-gray-600 w-28">缁撴灉</th>
                        <th className="border border-gray-200 px-4 py-2.5 w-10"></th>
                    </tr></thead>
                    <tbody>
                        {rows.map((r, ri) => {
                            // 鑾峰彇璇?key 瀵瑰簲鐨勮绠楃粨鏋?
                            const resultValue = nodeOutput?.[r.key];
                            const resultDisplay = hasSimulationResult
                                ? (resultValue !== undefined
                                    ? (typeof resultValue === 'object' ? JSON.stringify(resultValue) : String(resultValue))
                                    : '-')
                                : null;

                            return (
                                <tr key={r.id} className="hover:bg-blue-50/30">
                                    <td className="border border-gray-200 px-3 py-2 text-center text-gray-400 text-xs">{ri + 1}</td>
                                    <td className="border border-gray-200 px-2 py-1">
                                        <input value={r.key} onChange={e => upRow(r.id, 'key', e.target.value)} placeholder="输出字段名" className="w-full outline-none text-sm font-medium" />
                                    </td>
                                    <td className="border border-gray-200 px-2 py-1">
                                        <input value={r.expression} onChange={e => upRow(r.id, 'expression', e.target.value)} placeholder="Expression" className="w-full outline-none text-sm font-mono text-gray-500" />
                                    </td>
                                    <td className="border border-gray-200 px-2 py-1 text-xs">
                                        {hasSimulationResult ? (
                                            <span className={`font-mono ${resultValue !== undefined ? 'text-green-600 font-medium' : 'text-gray-400'}`}>
                                                {resultDisplay}
                                            </span>
                                        ) : (
                                            <span className="text-gray-300">-</span>
                                        )}
                                    </td>
                                    <td className="border border-gray-200 px-2 py-1 text-center">
                                        <button onClick={() => delRow(r.id)} className="text-gray-300 hover:text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <button onClick={addRow} className="flex items-center gap-1 text-blue-500 hover:text-blue-700 text-sm px-4 py-2"><Plus className="w-4 h-4" /> Add row</button>
            </div>
        );
    };

    const renderFunctionEditor = (node: RENode) => {
        const rawCfg = (node.config || {}) as Partial<FunctionConfig>;
        const cfg = { ...rawCfg, code: String(rawCfg.code || '') } as FunctionConfig;
        return (
            <div className="flex-1 overflow-auto bg-gray-900">
                <div className="flex items-center px-4 py-2 bg-gray-800 border-b border-gray-700"><span className="text-xs text-gray-400 font-mono">handler.js</span></div>
                <div className="relative">
                    <div className="absolute left-0 top-0 w-10 bg-gray-800 h-full flex flex-col items-end pr-2 pt-3 text-gray-600 text-xs font-mono select-none">
                        {cfg.code.split('\n').map((_: string, i: number) => <div key={i} className="leading-6">{i + 1}</div>)}
                    </div>
                    <textarea value={cfg.code} onChange={e => updateNodeConfig(node.id, { ...cfg, code: e.target.value })}
                        className="w-full bg-transparent text-green-400 font-mono text-sm p-3 pl-12 outline-none resize-none min-h-[300px] leading-6" spellCheck={false} />
                </div>
            </div>
        );
    };

    // 鈹€鈹€ Render: Canvas node (pure div) 鈹€鈹€
    const renderNode = (node: RENode) => {
        const colors = NODE_COLORS[node.type];
        const h = getNodeHeight(node);
        const isSwitch = node.type === 'switch';
        const outputPorts = Array.isArray(node.outputPorts) ? node.outputPorts : [];
        const rawSwitchConfig = isSwitch ? (node.config as Partial<SwitchConfig> | null) : null;
        const sc = isSwitch
          ? ({ ...(rawSwitchConfig || {}), conditions: Array.isArray(rawSwitchConfig?.conditions) ? rawSwitchConfig!.conditions : [] } as SwitchConfig)
          : null;

        return (
            <div
                key={node.id}
                style={{
                    position: 'absolute', left: node.x, top: node.y, width: NODE_W, minHeight: h,
                    background: colors.bg,
                    border: `1.5px solid ${drawerNodeId === node.id ? '#3B82F6' : colors.border}`,
                    borderRadius: 10,
                    boxShadow: drawerNodeId === node.id ? '0 0 0 3px rgba(59,130,246,0.3), 2px 2px 8px rgba(0,0,0,0.1)' : '2px 2px 8px rgba(0,0,0,0.06)',
                    cursor: draggingNode === node.id ? 'grabbing' : 'pointer',
                    userSelect: 'none',
                    zIndex: (draggingNode === node.id || drawerNodeId === node.id) ? 10 : 1,
                    transition: 'box-shadow 0.2s, border-color 0.2s'
                }}
                onMouseDown={e => handleNodeMouseDown(e, node.id)}
                onClick={e => handleNodeSelect(e, node)}  // 淇敼涓哄彧閫変腑鑺傜偣
            >
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'center', padding: '10px 12px', gap: 8 }}>
                    <div style={{ width: 28, height: 28, borderRadius: 6, background: colors.iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 'bold', fontSize: 11, fontFamily: 'monospace', flexShrink: 0 }}>{colors.icon}</div>
                    <span
                      style={{ fontWeight: 'bold', fontSize: 13, color: '#1F2937', flex: 1, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      onClick={e => { e.stopPropagation(); handleNodeClick(e, node); }}  // 鐐瑰嚮鏍囬鏂囨湰鎵嶈繘鍏ョ紪杈?
                    >
                      {node.label}
                    </span>
                </div>

                {/* Subtitles */}
                {node.type === 'request' && (
                  <div
                    style={{ padding: '0 12px 8px', fontSize: 10, color: '#9CA3AF', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    onClick={e => { e.stopPropagation(); handleNodeClick(e, node); }}
                  >
                    配置
                  </div>
                )}
                {(node.type === 'decisionTable' || node.type === 'expression') && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 12px 8px', fontSize: 10, color: '#6B7280' }}>
                        <span
                          style={{ cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          onClick={e => { e.stopPropagation(); handleNodeClick(e, node); }}
                        >
                          {node.type === 'decisionTable' ? '编辑表格' : '编辑表达式'}
                        </span>
                        <span
                          style={{ cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          onClick={e => { e.stopPropagation(); handleNodeClick(e, node); }}
                        >
                          设置
                        </span>
                    </div>
                )}
                {node.type === 'function' && (
                  <div
                    style={{ padding: '0 12px 8px', fontSize: 10, color: '#6B7280', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    onClick={e => { e.stopPropagation(); handleNodeClick(e, node); }}
                  >
                    编辑函数
                  </div>
                )}

                {/* Switch conditions */}
                {isSwitch && sc && sc.conditions.map((cond, ci) => (
                    <div key={cond.id} style={{ position: 'relative', margin: '8px 12px', padding: '8px 8px', background: 'white', border: '1px solid #E5E7EB', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontWeight: 'bold', fontSize: 11, color: '#4B5563', flexShrink: 0 }}>If</span>
                        <input
                            value={cond.expression}
                            onChange={e => { const nc = sc.conditions.map(c => c.id === cond.id ? { ...c, expression: e.target.value } : c); updateNodeConfig(node.id, { ...sc, conditions: nc }); }}
                            onMouseDown={e => e.stopPropagation()}
                            placeholder="条件表达式"
                            style={{ flex: 1, border: 'none', outline: 'none', fontSize: 11, background: 'transparent', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        />
                        <button onClick={e => { e.stopPropagation(); const nc = sc.conditions.filter(c => c.id !== cond.id); if (!nc.length) return; updateNodeConfig(node.id, { ...sc, conditions: nc }); updateNodePorts(node.id, nc.map((_: SwitchCondition, i: number) => ({ id: `cond_${i}`, label: 'If' }))); }}
                            style={{ color: '#D1D5DB', cursor: 'pointer', background: 'none', border: 'none', flexShrink: 0 }}>
                            <Trash2 size={14} />
                        </button>
                    </div>
                ))}
                {isSwitch && sc && (
                    <button onClick={e => { e.stopPropagation(); const nc = { id: genId(), expression: '' }; const all = [...sc.conditions, nc]; updateNodeConfig(node.id, { ...sc, conditions: all }); updateNodePorts(node.id, all.map((_: SwitchCondition, i: number) => ({ id: `cond_${i}`, label: 'If' }))); }}
                        style={{ margin: '4px 12px 8px', color: '#3B82F6', fontSize: 11, background: 'none', border: 'none', cursor: 'pointer' }}>
                        Add Condition
                    </button>
                )}

                {/* Input port (left) 鈥?with hover highlight */}
                {node.type !== 'request' && (
                    <div
                        onClick={e => handleInputPortClick(e, node.id)}
                        onMouseEnter={() => connecting && setHoveredInputPort(node.id)}
                        onMouseLeave={() => setHoveredInputPort(null)}
                        style={{
                            position: 'absolute', left: -6, top: h / 2 - 6, width: 12, height: 12, borderRadius: '50%',
                            background: hoveredInputPort === node.id && connecting ? '#3B82F6' : 'white',
                            border: `2px solid ${hoveredInputPort === node.id && connecting ? '#2563EB' : '#93C5FD'}`,
                            cursor: connecting ? 'pointer' : 'default', zIndex: 10,
                            transition: 'all 0.15s ease',
                            transform: hoveredInputPort === node.id && connecting ? 'scale(1.3)' : 'scale(1)',
                            boxShadow: hoveredInputPort === node.id && connecting ? '0 0 8px rgba(59,130,246,0.5)' : 'none',
                        }}
                    />
                )}

                {/* Output port (right) - for switch nodes - aligned with delete icons */}
                {isSwitch && outputPorts.map((port, pi) => (
                    <div
                        key={port.id}
                        onClick={e => handleOutputPortClick(e, node.id, port.id, pi)}
                        style={{
                            position: 'absolute',
                            right: -6,
                            top: 38 + pi * 48 + 24 - 6, // Same vertical position as delete icon
                            width: 12,
                            height: 12,
                            borderRadius: '50%',
                            background: connecting?.nodeId === node.id ? '#3B82F6' : 'white',
                            border: '2px solid ' + (connecting?.nodeId === node.id ? '#2563EB' : '#93C5FD'),
                            cursor: 'crosshair',
                            zIndex: 10,
                            transition: 'all 0.15s ease',
                            transform: connecting?.nodeId === node.id ? 'scale(1.3)' : 'scale(1)'
                        }}
                    />
                ))}

                {/* Output port (right) - for non-switch */}
                {!isSwitch && outputPorts.map((port, pi) => (
                    <div key={port.id}>
                        <div
                            onClick={e => handleOutputPortClick(e, node.id, port.id, pi)}
                            style={{
                                position: 'absolute', right: -6, top: h / 2 - 6, width: 12, height: 12, borderRadius: '50%',
                                background: connecting?.nodeId === node.id ? '#3B82F6' : 'white',
                                border: '2px solid ' + (connecting?.nodeId === node.id ? '#2563EB' : '#93C5FD'),
                                cursor: 'crosshair', zIndex: 10,
                                transition: 'all 0.15s ease',
                                transform: connecting?.nodeId === node.id ? 'scale(1.3)' : 'scale(1)',
                            }}
                        />
                        <span style={{ position: 'absolute', right: -20, top: h / 2 - 6, color: '#9CA3AF', fontSize: 14 }}>→</span>
                    </div>
                ))}
            </div>
        );
    };

    const renderTabContent = () => {
        if (!activeTab || !activeGraph) return null;
        const node = activeGraph.nodes.find(n => n.id === activeTab);
        if (!node) return null;
        if (node.type === 'decisionTable') return renderDecisionTableEditor(node);
        if (node.type === 'expression') return renderExpressionEditor(node);
        if (node.type === 'function') return renderFunctionEditor(node);
        return null;
    };

    // 鈹€鈹€ Main Render 鈹€鈹€
    // Homepage: list of rule graphs
    if (engineView === 'home') {
        if (!workspaceDepartment) {
            return (
                <>
                    <DepartmentLanding
                        title={'规则引擎部门首页'}
                        description={'请先选择要维护的部门，再进入对应部门下创建、编辑和管理规则图。新建规则会自动归属到当前部门。'}
                        itemLabel={'规则'}
                        departments={departments}
                        counts={deptCounts}
                        onSelect={handleDeptLandingSelect}
                        allowOrgEditing={false}
                        onOpenOrgManager={() => {
                            window.location.hash = '#staff_maintenance';
                        }}
                        orgManagerLabel={'前往组织架构维护'}
                        loading={deptLoading}
                        error={deptLoadError}
                    />
                    <ConfirmDialog {...dialogProps} />
                </>
            );
        }

        return (
            <div className="space-y-6">
                <div className="animate-fade-in space-y-6">
                <div className="mb-1 flex items-center gap-3 flex-wrap">
                    <button
                        type="button"
                        onClick={handleBackToDeptHome}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-600 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
                        title="返回部门首页"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        返回部门首页
                    </button>
                    <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-full px-3 py-1">
                        当前部门：{workspaceDepartment}
                    </span>
                </div>

                {/* Header */}
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center">
                    <div className="flex items-center gap-2">
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-cyan-600 rounded-xl flex items-center justify-center shadow-md">
                            <Cpu className="w-5 h-5 text-white" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-gray-900">规则引擎</h2>
                            <p className="text-sm text-gray-500 mt-0.5">管理和编辑规则模板图，点击规则开始编辑。</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={fetchGraphList}
                            disabled={listLoading}
                            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 text-sm font-medium rounded-xl hover:bg-gray-50 transition-all disabled:opacity-50"
                        >
                            <SyncOutlined spin={listLoading} /> 刷新
                        </button>
                        <button
                            onClick={handleCreateGraph}
                            className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-sm font-bold rounded-xl hover:from-blue-700 hover:to-cyan-700 shadow-md transition-all"
                        >
                            <Plus className="w-4 h-4" /> 新建规则图
                        </button>
                    </div>
                </div>

                {/* Loading State */}
                {listLoading ? (
                    <div className="flex flex-col items-center justify-center py-24 text-gray-500">
                        <Loader2 className="w-10 h-10 animate-spin text-blue-500 mb-3" />
                        <p className="text-sm">正在加载规则图列表...</p>
                    </div>
                ) : (
                    <>
                        {/* Search */}
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                placeholder="搜索规则模板..."
                                className="w-full pl-11 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 shadow-sm transition"
                            />
                        </div>

                        {/* Rule Graphs Grid */}
                        {filteredGraphs.length > 0 ? (
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                                {/* Create New Card */}
                                <button
                                    onClick={handleCreateGraph}
                                    className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-gray-300 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition group min-h-[108px]"
                                >
                                    <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 transition shadow-sm group-hover:bg-blue-100">
                                        <Plus className="w-4 h-4 text-gray-400 group-hover:text-blue-600" />
                                    </div>
                                    <span className="font-bold text-gray-600 group-hover:text-blue-700">新建规则图</span>
                                </button>

                                {filteredGraphs.map(g => (
                                    <div
                                        key={g.id}
                                        onClick={() => { setOpenTabs([]); setActiveTab(null); handleOpenEditor(g.id); }}
                                        className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-blue-300 transition group flex flex-col cursor-pointer relative min-h-[112px]"
                                    >
                                        <div className="flex items-start gap-3 mb-2">
                                            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-green-500 shadow-sm">
                                                <span className="text-white text-xs font-bold">GR</span>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <h3 className="font-bold text-gray-900 group-hover:text-blue-600 transition truncate">{g.name}</h3>
                                                <p className="text-[10px] text-gray-400 font-mono truncate">ID: {g.id}</p>
                                                <p className="text-[11px] text-indigo-500 truncate mt-1">{g.department || '未归属部门'}</p>
                                            </div>
                                            <button
                                                onClick={e => { e.stopPropagation(); handleDeleteGraph(g.id, g.name); }}
                                                className="text-gray-300 hover:text-red-500 p-1 rounded transition hover:bg-red-50 opacity-0 group-hover:opacity-100"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                        <div className="flex-1 flex flex-col justify-end">
                                            <div className="flex items-center gap-3 text-xs text-gray-400 border-t border-gray-50 pt-3">
                                                <span className="flex items-center gap-1">
                                                    <Cpu className="w-3 h-3" /> {g.node_count ?? g.nodes.length} 个节点
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <GitBranch className="w-3 h-3" /> {g.edge_count ?? g.edges.length} 条连线
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-64 bg-white rounded-2xl border-2 border-dashed border-gray-200">
                                <Cpu className="w-12 h-12 text-gray-200 mb-3" />
                                <p className="font-bold text-gray-400">暂无规则图</p>
                                <p className="text-xs text-gray-300 mt-1">点击“新建规则图”开始创建</p>
                            </div>
                        )}
                    </>
                )}
            </div>
                <ConfirmDialog {...dialogProps} />

            {/* 绑定模板提示弹窗 */}
            <Modal
                open={boundTemplatesModalVisible}
                title={
                    <div className="flex items-center gap-2">
                        <AlertTriangle className="w-5 h-5 text-amber-500" />
                        <span>无法删除</span>
                    </div>
                }
                onCancel={() => setBoundTemplatesModalVisible(false)}
                footer={
                    <Button onClick={() => setBoundTemplatesModalVisible(false)}>
                        我知道了
                    </Button>
                }
                centered
                width={480}
            >
                <div className="py-2">
                    <p className="text-gray-600 mb-4">该规则图已被以下模板绑定，无法删除：</p>
                    <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                        {boundTemplates.map((template) => (
                            <div key={template.id} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-gray-100">
                                <div className="flex items-center gap-2">
                                    <FileText className="w-4 h-4 text-indigo-500" />
                                    <span className="font-medium text-gray-800">{template.name}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    {template.type === 'DEPARTMENT' && (
                                        <Tag color="blue">{template.department || '部门模板'}</Tag>
                                    )}
                                    {template.type === 'PERSONAL' && (
                                        <Tag color="green">个人模板</Tag>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                    <p className="text-sm text-gray-500 mt-4">请先在模板管理中解除绑定后再删除。</p>
                </div>
            </Modal>
            </div>
        );
    }

    // Editor view
    // 鏄剧ず鍔犺浇鐘舵€侊紝鐩村埌 activeGraph 鍑嗗灏辩华
    if (engineView === 'editor' && (!activeGraphId || !activeGraph)) {
        return (
            <div className="h-full flex items-center justify-center bg-white rounded-xl border border-gray-200 shadow-sm">
                <div className="text-center">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500 mb-3"></div>
                    <p className="text-gray-600">正在加载规则图...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col gap-4 animate-fade-in">
            {/* 椤堕儴宸ュ叿鏍?*/}
            <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center flex-none">
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => handleGoHome()}
                        className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 transition"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <input
                        value={activeGraph?.name || ''}
                        onChange={e => {
                            if (activeGraphId) {
                                updateGraphName(activeGraphId, e.target.value);
                            }
                        }}
                        placeholder="规则图名称"
                        className="text-base font-black text-gray-900 bg-transparent border-b border-gray-200 focus:border-[#4E47DD] outline-none px-1 w-72"
                    />
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        size="small"
                        disabled={undoAiPatchCount === 0}
                        onClick={() => setUndoHistoryOpen(true)}
                    >
                        撤回配置
                    </Button>
                    <button
                    onClick={() => {
                        // 鑺傛祦妫€鏌?
                        const now = Date.now();
                        if (now - saveThrottleRef.current < 1000) {
                            return;
                        }
                        saveThrottleRef.current = now;
                        handleSaveGraph();
                    }}
                    className="flex items-center gap-2 px-5 py-2 bg-[#4E47DD] text-white text-sm font-bold rounded-xl hover:bg-[#4339C4] shadow-sm transition"
                >
                        <Save className="w-3.5 h-3.5" /> 保存
                    </button>
                </div>
            </div>

            {/* Main area - JDM Canvas */}
            <div className="flex-1 min-h-0 flex relative bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="flex-1 min-w-0 flex flex-col relative">
                <JdmDecisionEditor
                    value={jdmGraph}
                    onChange={(newGraph) => {
                        setJdmGraph(newGraph);

                        // 褰揓DM缂栬緫鍣ㄦ暟鎹彉鍖栨椂锛屽悓姝ユ洿鏂板唴閮ㄥ浘鏁版嵁
                        if (activeGraphId) {
                            // 鏇存柊JDM鍥炬暟鎹湰韬紝浠ヤ繚鎸佹渶鏂扮姸鎬?
                            setJdmGraph(newGraph);

                            // 鏍囪鏈夋湭淇濆瓨鐨勬洿鏀?
                            setHasUnsavedChanges(true);

                            // 鍚屾鍐呴儴鍥炬暟鎹?
                            updateGraph(g => {
                                // 鏍规嵁鏂板浘鏁版嵁鏇存柊鍐呴儴鑺傜偣
                                const graphNodes = Array.isArray(newGraph?.nodes) ? newGraph.nodes : [];
                                const graphEdges = Array.isArray(newGraph?.edges) ? newGraph.edges : [];
                                const newInternalNodes = graphNodes.map(node => {
                                    // 鏌ユ壘鐜版湁鑺傜偣浠ヨ幏鍙栧彲鑳藉凡淇敼鐨勬爣绛?
                                    const existingNode = g.nodes.find(n => n.id === node.id);

                                    // 鏍规嵁JDM鑺傜偣绫诲瀷鏄犲皠鍒板唴閮ㄨ妭鐐圭被鍨?
                                    let internalType: RENodeType = 'expression';
                                    switch (node.type) {
                                        case 'inputNode':
                                            internalType = 'request';
                                            break;
                                        case 'decisionTableNode':
                                            internalType = 'decisionTable';
                                            break;
                                        case 'expressionNode':
                                            internalType = 'expression';
                                            break;
                                        case 'functionNode':
                                            internalType = 'function';
                                            break;
                                        case 'switchNode':
                                            internalType = 'switch';
                                            break;
                                    }

                                    // 鏍规嵁鑺傜偣绫诲瀷鏋勫缓鐩稿簲鐨勯厤缃?
                                    let config: any = existingNode?.config || defaultConfig(internalType);
                                    if (internalType === 'request' && node.content.schema) {
                                        config = { fields: [] }; // 绠€鍖栧鐞嗭紝淇濈暀宸叉湁鐨勫瓧娈典俊鎭?
                                    } else if (internalType === 'decisionTable' && Array.isArray(node.content?.rules)) {
                                        // 鏋勫缓鍐崇瓥琛ㄩ厤缃?
                                        config = {
                                            columns: [],
                                            rows: node.content.rules.map((rule: any) => ({
                                                id: rule._id,
                                                cells: rule
                                            }))
                                        };
                                        // 娣诲姞杈撳叆鍜岃緭鍑哄垪瀹氫箟
                                        if (Array.isArray(node.content?.inputs)) {
                                            node.content.inputs.forEach((input: any) => {
                                                config.columns.push({
                                                    id: input.id,
                                                    field: input.field,
                                                    fieldType: input.name,
                                                    kind: 'input'
                                                });
                                            });
                                        }
                                        if (Array.isArray(node.content?.outputs)) {
                                            node.content.outputs.forEach((output: any) => {
                                                config.columns.push({
                                                    id: output.id,
                                                    field: output.field,
                                                    fieldType: output.name,
                                                    kind: 'output'
                                                });
                                            });
                                        }
                                    } else if (internalType === 'expression' && Array.isArray(node.content?.expressions)) {
                                        // 鏋勫缓琛ㄨ揪寮忛厤缃?
                                        config = {
                                            rows: node.content.expressions.map((expr: any) => ({
                                                id: expr.id,
                                                key: expr.key || '',
                                                expression: expr.value || ''
                                            }))
                                        };
                                    } else if (internalType === 'switch' && Array.isArray(node.content?.statements)) {
                                        // 鏋勫缓switch閰嶇疆
                                        config = {
                                            conditions: node.content.statements.map((stmt: any) => ({
                                                id: stmt.id,
                                                expression: stmt.condition || ''
                                            })),
                                            hitPolicy: node.content.hitPolicy || 'first'
                                        };
                                    } else if (internalType === 'function' && node.content.code) {
                                        config = { code: node.content.code };
                                    }

                                    return {
                                        id: node.id,
                                        type: internalType,
                                        label: existingNode?.label || node.name || `鑺傜偣_${node.id.substring(0, 4)}`,
                                        x: node.position?.x || 0,
                                        y: node.position?.y || 0,
                                        config,
                                        outputPorts: existingNode?.outputPorts || defaultPorts(internalType)
                                    };
                                });

                                // 澶勭悊杈?- 浣跨敤JDM鍥炬暟鎹殑杈?
                                const newInternalEdges = graphEdges.map(edge => ({
                                    id: edge.id,
                                    sourceNodeId: edge.sourceId,
                                    sourcePortId: edge.sourceHandle || 'out',
                                    targetNodeId: edge.targetId
                                }));

                                // 杩斿洖鏇存柊鍚庣殑鍥炬暟鎹紝淇濈暀鍚嶇О鍜屽叾浠栧厓鏁版嵁
                                return {
                                    ...g,
                                    nodes: newInternalNodes,
                                    edges: newInternalEdges
                                };
                            });
                        }
                    }}
                    onSimulatorClick={() => setSimulatorVisible(prev => !prev)}
                    highlightNodes={highlightNodeIds}
                    errorNodes={errorNodeIds}
                    traceData={traceData}
                />

                {/* Simulator Panel - Modern Design */}
                {simulatorVisible && (
                    <div
                        className="absolute bottom-0 left-0 right-0 bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.08)] flex flex-col z-10 rounded-t-xl border-t border-gray-200"
                        style={{ height: `${simulatorHeight}%` }}
                    >
                        {/* Drag bar */}
                        <div
                            onMouseDown={(e) => {
                                e.preventDefault();
                                setIsResizing(true);
                                const startY = e.clientY;
                                const startHeight = simulatorHeight;

                                const handleMouseMove = (moveEvent: MouseEvent) => {
                                    const deltaY = startY - moveEvent.clientY;
                                    const containerHeight = window.innerHeight * 0.7;
                                    const deltaPercent = (deltaY / containerHeight) * 100;
                                    const newHeight = Math.min(Math.max(startHeight + deltaPercent, 20), 80);
                                    setSimulatorHeight(newHeight);
                                };

                                const handleMouseUp = () => {
                                    setIsResizing(false);
                                    document.removeEventListener('mousemove', handleMouseMove);
                                    document.removeEventListener('mouseup', handleMouseUp);
                                };

                                document.addEventListener('mousemove', handleMouseMove);
                                document.addEventListener('mouseup', handleMouseUp);
                            }}
                            className="h-3 cursor-ns-resize flex items-center justify-center group hover:bg-gray-50 transition-colors"
                        >
                            <div className={`w-12 h-0.5 rounded-full transition-colors ${isResizing ? 'bg-[#4E47DD]' : 'bg-gray-300 group-hover:bg-gray-400'}`} />
                        </div>

                        {/* Panel header */}
                        <div className="flex items-center justify-between px-4 py-1 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white">
                            <div className="flex items-center gap-2">
                                <div className="w-1 h-3 bg-[#4E47DD] rounded-full" />
                                <span className="font-medium text-gray-800 text-sm">模拟器</span>
                            </div>
                            <Button
                                type="text"
                                size="small"
                                icon={<CloseOutlined />}
                                onClick={() => setSimulatorVisible(false)}
                                className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg"
                            />
                        </div>

                        {/* Content area */}
                        <div className="relative flex-1 flex overflow-hidden w-full min-w-0 gap-px bg-gray-200">
                            {/* Left: Request input */}
                            <div className="relative flex flex-col bg-white" style={{ width: `${leftPanelWidth}%`, minWidth: 200 }}>
                                <div className="h-8 flex items-center justify-between px-3 border-b border-gray-100 bg-gray-50/50 flex-shrink-0">
                                    <span className="text-xs font-medium text-gray-700">璇锋眰</span>
                                    <Space size={4}>
                                        <Button
                                            type="text"
                                            size="small"
                                            onClick={() => {
                                                setRequestInput('');
                                                if (requestEditorRef.current) {
                                                    requestEditorRef.current.setValue('');
                                                }
                                                setRequestError(null);
                                            }}
                                            className="text-xs text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-md h-6 leading-none"
                                        >
                                            娓呴櫎
                                        </Button>
                                        <Button
                                            type="text"
                                            size="small"
                                            onClick={() => {
                                                const currentValue = requestEditorRef.current?.getValue() || requestInput;
                                                navigator.clipboard.writeText(currentValue);
                                                message.success('???????');
                                            }}
                                            className="text-xs text-gray-500 hover:text-[#4E47DD] hover:bg-[#F0EEFA] rounded-md h-6 leading-none"
                                        >
                                            澶嶅埗
                                        </Button>
                                        <Button
                                            type="text"
                                            size="small"
                                            icon={<FormatPainterOutlined />}
                                            onClick={() => {
                                                try {
                                                    const currentValue = requestEditorRef.current?.getValue() || requestInput;
                                                    const formatted = JSON.stringify(JSON.parse(currentValue), null, 2);
                                                    // 鏇存柊 Editor 鍐呭
                                                    if (requestEditorRef.current) {
                                                        requestEditorRef.current.setValue(formatted);
                                                    }
                                                    setRequestInput(formatted);
                                                    setRequestError(null);
                                                } catch (e: any) {
                                                    setRequestError(e.message);
                                                }
                                            }}
                                            className="text-xs text-gray-500 hover:text-[#4E47DD] hover:bg-[#F0EEFA] rounded-md h-6 leading-none"
                                        >
                                            鏍煎紡鍖?
                                        </Button>
                                        <Button
                                            type="primary"
                                            size="small"
                                            icon={<PlayCircleOutlined />}
                                            onClick={async () => {
                                                // 鑺傛祦妫€鏌?
                                                const now = Date.now();
                                                if (now - runThrottleRef.current < 1000) {
                                                    return;
                                                }
                                                runThrottleRef.current = now;

                                                setSimulatorRunning(true);
                                                setOutputResult(null);
                                                setNodeResults([]);
                                                setRuntimeError(null); // 娓呴櫎涔嬪墠鐨勮繍琛屾椂閿欒
                                                setErrorNodeIds([]); // 娓呴櫎閿欒鑺傜偣
                                                setHighlightNodeIds([]); // 娓呴櫎楂樹寒鑺傜偣

                                                try {
                                                    // 浼樺厛浠?Editor 鑾峰彇鏈€鏂板€?
                                                    const currentInput = requestEditorRef.current?.getValue() || requestInput;
                                                    let contextObj: Record<string, any> = {};
                                                    if (currentInput.trim()) {
                                                        contextObj = JSON.parse(currentInput);
                                                    }

                                                    const requestData: SimulateRequest = {
                                                        context: contextObj,
                                                        content: {
                                                            nodes: jdmGraph.nodes.map(node => ({
                                                                type: node.type || '',
                                                                content: node.content || {},
                                                                id: node.id,
                                                                name: node.name || '',
                                                                position: node.position || { x: 0, y: 0 }
                                                            })),
                                                            edges: jdmGraph.edges
                                                        }
                                                    };

                                                    const response = await simulateRule(requestData);

                                                    // 鏍规嵁鍚庣鍝嶅簲鏍煎紡锛屾鏌ユ槸鍚︽垚鍔?
                                                    // 妯℃嫙API鍙兘浣跨敤涓嶅悓鐨勫搷搴旀牸寮忥紝闇€瑕佸吋瀹逛袱绉嶆儏鍐?
                                                    const isSuccess = response.data.code === '200' ||
                                                                      response.data.code === 0 ||
                                                                      response.data.code === 200;
                                                    if (isSuccess && response.data.data) {
                                                        const actualData = response.data.data.result;
                                                        const traceDataFromResponse = response.data.data.trace;
                                                        const errorInfo = response.data.data.error;

                                                        // 澶勭悊閿欒鎯呭喌
                                                        if (errorInfo) {
                                                            const errorNodeId = errorInfo.nodeId;
                                                            const errorSource = errorInfo.source || '鏈煡閿欒';
                                                            const errorType = errorInfo.type || 'NodeError';

                                                            // 浠?jdmGraph.nodes 涓煡鎵捐妭鐐瑰悕绉?
                                                            const errorNode = jdmGraph.nodes.find(n => n.id === errorNodeId);
                                                            const errorNodeName = errorNode?.name || errorNodeId;

                                                            // 璁剧疆杩愯鏃堕敊璇俊鎭紙鏄剧ず鍦ㄨ緭鍑哄尯鍩燂級
                                                            const errorMessage = `[${errorType}] ${errorNodeName}: ${errorSource}`;
                                                            setRuntimeError(errorMessage);
                                                            message.error(`鑺傜偣鎵ц閿欒: ${errorNodeName}`);

                                                            // 鏄剧ず閿欒鑺傜偣
                                                            setNodeResults([{
                                                                id: errorNodeId,
                                                                name: errorNodeName,
                                                                duration: '-',
                                                                status: 'error'
                                                            }]);
                                                            setSelectedNode(errorNodeId);
                                                            setErrorNodeIds([errorNodeId]); // 璁剧疆閿欒鑺傜偣ID
                                                            setOutputResult(null);
                                                            setSimulatorRunning(false);
                                                            return;
                                                        }

                                                        if (traceDataFromResponse) {
                                                            setTraceData(traceDataFromResponse);
                                                            const results: { id: string; name: string; duration: string; status: 'success' | 'error' }[] = [];
                                                            const executedNodeIds: string[] = [];

                                                            const orderedTraceEntries = Object.entries(traceDataFromResponse)
                                                                .filter(([nodeId, nodeTrace]) => {
                                                                    const nodeName = (nodeTrace as any).name || nodeId;
                                                                    const nodeType = (nodeTrace as any).type || '';
                                                                    const isRequestNode = nodeName.toLowerCase().includes('request') ||
                                                                        nodeType.toLowerCase().includes('inputnode') ||
                                                                        nodeId.includes('request');
                                                                    return !isRequestNode;
                                                                })
                                                                .sort(([, a], [, b]) => (a as any).order - (b as any).order);

                                                            for (const [nodeId, nodeTrace] of orderedTraceEntries) {
                                                                const perf = (nodeTrace as any).performance;
                                                                const duration = perf ? Math.round(parseFloat(perf)) + 'ms' : '-';
                                                                results.push({
                                                                    id: nodeId,
                                                                    name: (nodeTrace as any).name || nodeId,
                                                                    duration,
                                                                    status: 'success',
                                                                });
                                                                executedNodeIds.push(nodeId);
                                                            }

                                                            setHighlightNodeIds(executedNodeIds);

                                                            const graphPerf = response.data.data.performance;
                                                            const graphDuration = graphPerf ? Math.round(parseFloat(graphPerf)) + 'ms' : '-';
                                                            results.unshift({
                                                                id: 'graph',
                                                                name: 'Graph',
                                                                duration: graphDuration,
                                                                status: 'success',
                                                            });

                                                            setNodeResults(results);
                                                        }

                                                        setOriginalOutputResult(actualData);
                                                        setOutputResult(actualData);
                                                        setSelectedNode('graph');
                                                        message.success('妯℃嫙鎵ц鎴愬姛');
                                                    } else {
                                                        message.error(`鍚庣杩斿洖閿欒: ${response.data.message || '鏈煡閿欒'}`);
                                                        setNodeResults([{ id: 'graph', name: 'Graph', duration: '-', status: 'error' }]);
                                                    }
                                                } catch (error: any) {
                                                    console.error('妯℃嫙鎵ц閿欒:', error);
                                                    message.error(`妯℃嫙鎵ц澶辫触: ${error.message || '缃戠粶閿欒'}`);
                                                    setNodeResults([{ id: 'graph', name: 'Graph', duration: '-', status: 'error' }]);
                                                } finally {
                                                    setSimulatorRunning(false);
                                                }
                                            }}
                                            loading={simulatorRunning}
                                            className="text-xs bg-[#4E47DD] border-[#4E47DD] hover:bg-[#4339C4] hover:border-[#4339C4] rounded-md shadow-sm h-6 leading-none"
                                        >
                                            杩愯
                                        </Button>
                                    </Space>
                                </div>
                                <div className={`flex-1 m-2 rounded-lg overflow-hidden border transition-colors ${requestError ? 'border-red-300' : 'border-gray-200 hover:border-[#4E47DD]/30'}`}>
                                    <Editor
                                        language="json"
                                        defaultValue={requestInput}
                                        key={activeGraphId || 'new'}
                                        onChange={(value) => {
                                            setRequestInput(value || '');
                                        }}
                                        onMount={(editor) => {
                                            requestEditorRef.current = editor;
                                        }}
                                        theme="vs-light"
                                        height="100%"
                                        options={{
                                            minimap: { enabled: false },
                                            fontSize: 12,
                                            automaticLayout: true,
                                            scrollBeyondLastLine: false,
                                            lineNumbers: 'on',
                                            autoClosingBrackets: 'always',
                                            autoClosingQuotes: 'always',
                                            formatOnPaste: true,
                                            formatOnType: true,
                                        }}
                                    />
                                </div>
                                {requestError && (
                                    <div className="px-2 pb-1">
                                        <Alert type="error" message={`JSON 鏍煎紡閿欒: ${requestError}`} className="text-xs" />
                                    </div>
                                )}

                                {/* Left resize handle */}
                                <div
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setIsResizingLeft(true);
                                        const startX = e.clientX;
                                        const startWidth = leftPanelWidth;

                                        const handleMouseMove = (moveEvent: MouseEvent) => {
                                            const deltaX = moveEvent.clientX - startX;
                                            const containerWidth = window.innerWidth;
                                            const deltaPercent = (deltaX / containerWidth) * 100;
                                            const newWidth = Math.min(Math.max(startWidth + deltaPercent, 15), 50);
                                            setLeftPanelWidth(newWidth);
                                        };

                                        const handleMouseUp = () => {
                                            setIsResizingLeft(false);
                                            document.removeEventListener('mousemove', handleMouseMove);
                                            document.removeEventListener('mouseup', handleMouseUp);
                                        };

                                        document.addEventListener('mousemove', handleMouseMove);
                                        document.addEventListener('mouseup', handleMouseUp);
                                    }}
                                    className="absolute -right-[2px] top-0 bottom-0 w-[4px] cursor-col-resize flex items-center justify-center transition-colors z-20"
                                >
                                    <div className={`h-12 w-0.5 rounded-full transition-colors ${isResizingLeft ? 'bg-[#4E47DD]' : 'bg-gray-300 hover:bg-gray-400'}`} />
                                </div>
                            </div>

                            {/* Middle: Nodes list */}
                            <div className="relative flex-none flex flex-col bg-white" style={{ width: middlePanelFixedWidth }}>
                                <div className="p-2 border-b border-gray-100 bg-gray-50/50 flex-shrink-0">
                                    <Input
                                        placeholder="鎼滅储鑺傜偣"
                                        prefix={<SearchOutlined className="text-gray-400 text-xs" />}
                                        value={nodeSearchText}
                                        onChange={(e) => setNodeSearchText(e.target.value)}
                                        className="h-6 text-xs rounded-md w-full"
                                    />
                                </div>
                                <div className="flex-1 overflow-auto p-1.5 space-y-0.5">
                                    {nodeResults.filter(node => node.name.toLowerCase().includes(nodeSearchText.toLowerCase())).map(node => (
                                        <div
                                            key={node.id}
                                            onClick={() => {
                                                setSelectedNode(node.id);
                                                if (node.id === 'graph') {
                                                    setOutputResult(originalOutputResult || null);
                                                } else if (traceData && traceData[node.id]) {
                                                    const nodeTrace = traceData[node.id];
                                                    setOutputResult({
                                                        input: nodeTrace.input,
                                                        output: nodeTrace.output,
                                                        traceData: nodeTrace.traceData
                                                    });
                                                }
                                            }}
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
                                            鏆傛棤鑺傜偣鏁版嵁
                                        </div>
                                    )}
                                </div>

                                {/* Right resize handle */}
                                <div
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setIsResizingRight(true);
                                        const startX = e.clientX;
                                        const startWidth = leftPanelWidth;

                                        const handleMouseMove = (moveEvent: MouseEvent) => {
                                            const deltaX = moveEvent.clientX - startX;
                                            const containerWidth = window.innerWidth;
                                            const deltaPercent = (deltaX / containerWidth) * 100;
                                            const newWidth = Math.min(Math.max(startWidth + deltaPercent, 15), 50);
                                            setLeftPanelWidth(newWidth);
                                        };

                                        const handleMouseUp = () => {
                                            setIsResizingRight(false);
                                            document.removeEventListener('mousemove', handleMouseMove);
                                            document.removeEventListener('mouseup', handleMouseUp);
                                        };

                                        document.addEventListener('mousemove', handleMouseMove);
                                        document.addEventListener('mouseup', handleMouseUp);
                                    }}
                                    className="absolute -right-[2px] top-0 bottom-0 w-[4px] cursor-col-resize flex items-center justify-center transition-colors z-20"
                                >
                                    <div className={`h-12 w-0.5 rounded-full transition-colors ${isResizingRight ? 'bg-[#4E47DD]' : 'bg-gray-300 hover:bg-gray-400'}`} />
                                </div>
                            </div>

                            {/* Right: Output area - fills remaining space */}
                            <div className="flex-1 flex flex-col bg-white min-w-64">
                                {/* Tabs */}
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
                                            {tab === 'output' ? '杈撳嚭' : tab === 'input' ? '杈撳叆' : '璺熻釜'}
                                        </button>
                                    ))}
                                </div>
                                <div className="flex-1 overflow-hidden p-2">
                                    {runtimeError ? (
                                        // 鏄剧ず杩愯鏃堕敊璇?
                                        <div className="h-full flex flex-col bg-red-50 rounded-lg border border-red-200 overflow-hidden">
                                            <div className="flex items-center gap-2 px-3 py-2 bg-red-100 border-b border-red-200 flex-shrink-0">
                                                <XCircle className="w-4 h-4 text-red-500" />
                                                <span className="text-sm font-bold text-red-700">鎵ц閿欒</span>
                                            </div>
                                            <div className="flex-1 p-3 overflow-auto">
                                                <pre className="text-sm text-red-800 whitespace-pre-wrap font-mono">{runtimeError}</pre>
                                            </div>
                                        </div>
                                    ) : outputResult ? (
                                        <div className="h-full rounded-lg overflow-hidden border border-gray-200">
                                            <Editor
                                                language="json"
                                                value={JSON.stringify(
                                                    activeSimTab === 'trace' && selectedNode !== 'graph' && (outputResult as any).traceData
                                                        ? (outputResult as any).traceData
                                                        : activeSimTab === 'input' && (outputResult as any).input
                                                            ? (outputResult as any).input
                                                            : (outputResult as any).output || outputResult,
                                                    null, 2
                                                )}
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
                                            <span className="text-xs">鐐瑰嚮杩愯鎵ц妯℃嫙</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
                </div>
                <AiRuleAssistantPanel
                    graph={jdmGraph}
                    graphId={activeGraphId}
                    graphName={activeGraph?.name || '未命名规则'}
                    department={workspaceDepartment || activeGraph?.department || null}
                    departments={departments}
                    activeNode={activeNodeSummary}
                    currentUserName={currentUser?.nickName || currentUser?.username || undefined}
                    onApplyGraph={(nextGraph, summary, details) => {
                        pushUndoAiPatchSnapshot(jdmGraph, summary, details);
                        setJdmGraph(nextGraph);
                        setHasUnsavedChanges(true);
                        message.success(`已应用修改：${summary}`);
                    }}
                />
            </div>
            <ConfirmDialog {...dialogProps} />
            <Modal
                open={undoHistoryOpen}
                title="撤回配置"
                onCancel={() => setUndoHistoryOpen(false)}
                footer={null}
                width={520}
                centered
            >
                <div className="space-y-3 max-h-[420px] overflow-y-auto">
                    {undoHistory.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-6 text-sm text-gray-500">
                            当前没有可撤回的 AI 修改快照。
                        </div>
                    ) : (
                        undoHistory.map((snapshot) => (
                            <div key={snapshot.createdAt + '_' + snapshot.actualIndex} className="rounded-xl border border-gray-200 bg-white px-4 py-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0 space-y-1">
                                        <div className="text-sm font-medium text-gray-900">{snapshot.summary || 'AI 修改'}</div>
                                        <div className="text-xs text-gray-500">
                                            修改时间：{new Date(snapshot.createdAt).toLocaleString('zh-CN', { hour12: false })}
                                        </div>
                                        <div className="text-xs text-gray-600">
                                            涉及节点：{snapshot.nodeNames.length ? snapshot.nodeNames.join('、') : '未记录'}
                                        </div>
                                    </div>
                                    <Button size="small" type="primary" className="bg-[#4E47DD]" onClick={() => restoreUndoSnapshot(snapshot.actualIndex)}>
                                        撤回到此
                                    </Button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </Modal>
            <Modal
                open={saveConfirmVisible}
                title="保存提示"
                onCancel={() => !saveConfirmLoading && setSaveConfirmVisible(false)}
                footer={null}
                centered
            >
                <p className="text-gray-600 mb-6">您有未保存的更改，是否保存？</p>
                <div className="flex justify-end gap-2">
                    <Button
                        onClick={handleDiscardAndGoHome}
                        danger
                        disabled={saveConfirmLoading}
                    >
                        不保存
                    </Button>
                    <Button
                        onClick={() => setSaveConfirmVisible(false)}
                        disabled={saveConfirmLoading}
                    >
                        取消
                    </Button>
                    <Button
                        type="primary"
                        onClick={handleSaveAndGoHome}
                        className="bg-[#4E47DD]"
                        loading={saveConfirmLoading}
                    >
                        保存
                    </Button>
                </div>
            </Modal>

            {/* 绑定模板提示弹窗 */}
            <Modal
                open={boundTemplatesModalVisible}
                title={
                    <div className="flex items-center gap-2">
                        <AlertTriangle className="w-5 h-5 text-amber-500" />
                        <span>无法删除</span>
                    </div>
                }
                onCancel={() => setBoundTemplatesModalVisible(false)}
                footer={
                    <Button onClick={() => setBoundTemplatesModalVisible(false)}>
                        我知道了
                    </Button>
                }
                centered
                width={480}
            >
                <div className="py-2">
                    <p className="text-gray-600 mb-4">该规则图已被以下模板绑定，无法删除：</p>
                    <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                        {boundTemplates.map((template) => (
                            <div key={template.id} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-gray-100">
                                <div className="flex items-center gap-2">
                                    <FileText className="w-4 h-4 text-indigo-500" />
                                    <span className="font-medium text-gray-800">{template.name}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    {template.type === 'DEPARTMENT' && (
                                        <Tag color="blue">{template.department || '部门模板'}</Tag>
                                    )}
                                    {template.type === 'PERSONAL' && (
                                        <Tag color="green">个人模板</Tag>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                    <p className="text-sm text-gray-500 mt-4">请先在模板管理中解除绑定后再删除。</p>
                </div>
            </Modal>
        </div>
    );
};
