
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Select } from 'antd';
import { Target, Database, Plus, Trash2, X, Code, Play, Server, CheckCircle2, AlertCircle, Edit, FolderPlus, Tag, ArrowLeft, Table2, Loader2, Calendar, RefreshCw, Copy, Users as UsersIcon, Search } from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { MetricSource, Metric, DatabaseConnectionConfig, BackendMetric } from '@/types';
import { ConfirmDialog, useConfirmDialog } from '@/components/modal/ConfirmDialog';
import { showRuleEngineNotice } from '@/components/modal/ruleEngineNotice';
import { DepartmentLanding } from '@/components/department/DepartmentLanding';
import { MonthDimensionPicker } from '@/components/month-dimension/MonthDimensionPicker';
import { currentMonthInShanghai, normalizeMonthValue } from '@/services/periodDimension';
import { getDepartments, getStaff, BackendStaff } from '@/api/staffApi';
import {
  getDatabaseConfigList,
  getDatabaseConfigById,
  saveDatabaseConfig,
  testDatabaseConnection,
  deleteDatabaseConfig,
  getMetrics,
  createMetric,
  createQualitativeMetricsBatch,
  updateMetric as updateMetricApi,
  deleteMetric as deleteMetricApi,
  executeSQL,
  bulkSyncSourceData,
  copyMetricsToPeriod,
  triggerTimerA,
  DatabaseConfigSummary,
  DatabaseConfig,
} from '@/api/metricApi';
import { encryptDbPassword, isEncryptedPassword } from '@/utils/dbPasswordCrypto';

import { CrossPeriodCopySqlMetricsModal } from '@/components/indicator/CrossPeriodCopySqlMetricsModal';

type QualitativeConfig = {
    totalScore: number;
    startMonth: string;
    endMonth: string;
    description: string;
};

type QualitativeBatchItem = {
    id: string;
    name: string;
    variableName: string;
    description: string;
    startMonth: string;
    endMonth: string;
    totalScore: number;
    category?: string;
};

type EditableMetric = Partial<Metric> & {
    designMode?: 'SQL' | 'QUALITATIVE';
    qualitativeTotalScore?: number;
    qualitativeStartMonth?: string;
    qualitativeEndMonth?: string;
    qualitativeDescription?: string;
};

const QUALITATIVE_SQL_PREFIX = 'QUALITATIVE:';

const buildQualitativePayload = (config: QualitativeConfig) =>
    `${QUALITATIVE_SQL_PREFIX}${JSON.stringify(config)}`;

const parseQualitativePayload = (sql?: string): QualitativeConfig => {
    const fallbackMonth = normalizeMonthValue(currentMonthInShanghai()) || currentMonthInShanghai();
    if (!sql || !sql.startsWith(QUALITATIVE_SQL_PREFIX)) {
        return {
            totalScore: 100,
            startMonth: fallbackMonth,
            endMonth: fallbackMonth,
            description: '',
        };
    }
    try {
        const parsed = JSON.parse(sql.slice(QUALITATIVE_SQL_PREFIX.length));
        return {
            totalScore: Number(parsed?.totalScore) > 0 ? Number(parsed.totalScore) : 100,
            startMonth: normalizeMonthValue(parsed?.startMonth) || fallbackMonth,
            endMonth: normalizeMonthValue(parsed?.endMonth) || normalizeMonthValue(parsed?.startMonth) || fallbackMonth,
            description: String(parsed?.description || ''),
        };
    } catch {
        return {
            totalScore: 100,
            startMonth: fallbackMonth,
            endMonth: fallbackMonth,
            description: '',
        };
    }
};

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

const executePreviewSql = (sql: string, transactions: any[], previewUserId: string) => {
    try {
        if (!sql) return "Empty Query";
        if (!sql.toUpperCase().startsWith('SELECT')) return "Error: Only SELECT queries are supported.";

        const selectPart = sql.split(/FROM/i)[0].replace(/SELECT/i, '').trim();
        const knownFields = TABLE_SCHEMA.columns.map(c => c.name);
        const usedFields = (selectPart.match(/[a-zA-Z_]+/g) || []) as string[];
        const hasUnknownFields = usedFields.some(f =>
            !knownFields.includes(f) &&
            !['SUM', 'COUNT', 'AVG', 'MAX', 'MIN', 'AS', 'DISTINCT'].includes(f.toUpperCase())
        );

        if (hasUnknownFields) {
            return Math.floor(Math.random() * 10000) + 500;
        }

        const executableSql = sql.replace(/{userId}/g, previewUserId);
        const whereSplit = executableSql.split(/WHERE/i);
        let filteredData = transactions;

        if (whereSplit.length > 1) {
            const conditionPart = whereSplit[1].trim();
            if (conditionPart.includes(`billerId = '${previewUserId}'`)) {
                filteredData = transactions.filter(t => t.billerId === previewUserId);
            }
            if (conditionPart.includes("productType = 'A'")) {
                filteredData = filteredData.filter(t => t.productType === 'A');
            }
            if (conditionPart.includes("price >= minPrice")) {
                filteredData = filteredData.filter(t => t.price >= t.minPrice);
            }
        }

        if (selectPart.toUpperCase().includes('COUNT(*)')) return filteredData.length;

        if (selectPart.toUpperCase().includes('SUM')) {
            const match = selectPart.match(/SUM\((.*?)\)/i);
            if (match && match[1]) {
                const expr = match[1];
                const total = filteredData.reduce((acc, row) => {
                    try {
                        const keys = Object.keys(row);
                        const values = Object.values(row);
                        const func = new Function(...keys, `return ${expr};`);
                        return acc + (func(...values) || 0);
                    } catch (e) { return acc; }
                }, 0);
                return total;
            }
        }

        return 9999;
    } catch (e) {
        return "SQL Syntax Error (But you can still save)";
    }
};

// 根据SQL生成预览表格数据
const generatePreviewTableData = (sql: string, transactions: any[], previewUserId: string): { columns: string[], rows: Record<string, any>[] } => {
    if (!sql || !sql.trim()) return { columns: [], rows: [] };

    let executableSql = sql.replace(/{userId}/g, previewUserId);
    const selectPart = executableSql.split(/FROM/i)[0].replace(/SELECT/i, '').trim();
    const whereSplit = executableSql.split(/WHERE/i);

    // Filter transactions based on simple WHERE parsing
    let filteredData = transactions;
    if (whereSplit.length > 1) {
        const conditionPart = whereSplit[1].trim();
        if (conditionPart.includes(`billerId = '${previewUserId}'`)) {
            filteredData = transactions.filter(t => t.billerId === previewUserId);
        }
        if (conditionPart.includes("productType = 'A'")) {
            filteredData = filteredData.filter(t => t.productType === 'A');
        }
        if (conditionPart.includes("price >= minPrice")) {
            filteredData = filteredData.filter(t => t.price >= t.minPrice);
        }
    }

    // 尝试推断列名
    let columns: string[] = [];
    if (selectPart === '*') {
        columns = TABLE_SCHEMA.columns.map(c => c.name);
    } else {
        const parts = selectPart.split(',').map(p => p.trim());
        columns = parts.map(p => {
            const asMatch = p.match(/AS\s+([\w]+)/i);
            if (asMatch) return asMatch[1];
            const funcMatch = p.match(/(SUM|COUNT|AVG|MAX|MIN)\s*\(/i);
            if (funcMatch) return `${funcMatch[1].toLowerCase()}_result`;
            return p.replace(/[^a-zA-Z0-9_.*+\-\/\s]/g, '') || 'value';
        });
    }

    // if aggregating SUM, return 1 row
    if (selectPart.toUpperCase().includes('SUM')) {
        const match = selectPart.match(/SUM\((.*?)\)/i);
        if (match && match[1]) {
            const expr = match[1];
            const total = filteredData.reduce((acc, row) => {
                try {
                    const keys = Object.keys(row);
                    const values = Object.values(row);
                    const func = new Function(...keys, `return ${expr};`);
                    return acc + (func(...values) || 0);
                } catch (e) { return acc; }
            }, 0);
            return { columns: ['sum_result'], rows: [{ 'sum_result': total }] };
        }
    }

    // Else return raw filtered rows mapped to columns
    const rows = filteredData.slice(0, 50).map(t => {
        const rowData: any = {};
        if (selectPart === '*') {
            columns.forEach(c => rowData[c] = t[c]);
        } else {
            // Very roughly map requested fields
            columns.forEach(c => rowData[c] = t[c] !== undefined ? t[c] : (c === 'value' ? 'eval...' : t[c]));
        }
        return rowData;
    });

    return { columns, rows };
};

// 类别颜色映射
const getCategoryColor = (cat: string) => {
    const colors: Record<string, string> = {
        '商品类别': 'indigo',
        '数额类别': 'emerald',
    };
    const defaultColors = ['violet', 'amber', 'rose', 'cyan', 'orange'];
    const c = colors[cat];
    if (c) return c;
    // 根据字符串hash选择颜色
    let hash = 0;
    for (let i = 0; i < cat.length; i++) hash = cat.charCodeAt(i) + ((hash << 5) - hash);
    return defaultColors[Math.abs(hash) % defaultColors.length];
};

const catBadgeClass = (color: string) => {
    const map: Record<string, string> = {
        indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
        emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
        violet: 'bg-violet-50 text-violet-600 border-violet-100',
        amber: 'bg-amber-50 text-amber-600 border-amber-100',
        rose: 'bg-rose-50 text-rose-600 border-rose-100',
        cyan: 'bg-cyan-50 text-cyan-600 border-cyan-100',
        orange: 'bg-orange-50 text-orange-600 border-orange-100',
    };
    return map[color] || 'bg-gray-50 text-gray-600 border-gray-100';
};

const catTabClass = (color: string, active: boolean) => {
    const activeMap: Record<string, string> = {
        indigo: 'bg-indigo-600 text-white',
        emerald: 'bg-emerald-600 text-white',
        violet: 'bg-violet-600 text-white',
        amber: 'bg-amber-600 text-white',
        rose: 'bg-rose-600 text-white',
        cyan: 'bg-cyan-600 text-white',
        orange: 'bg-orange-600 text-white',
    };
    return active ? (activeMap[color] || 'bg-indigo-600 text-white') : 'text-gray-600 hover:bg-gray-100';
};

const metricTypeBadgeClass = (type?: 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME') => {
    if (type === 'CALCULATED') return 'bg-violet-50 text-violet-700 border-violet-100';
    if (type === 'RUNTIME') return 'bg-amber-50 text-amber-800 border-amber-100';
    return 'bg-emerald-50 text-emerald-700 border-emerald-100';
};

const metricTypeLabel = (type?: 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME') =>
    type === 'CALCULATED' ? '计算指标' : type === 'RUNTIME' ? '运行时指标' : '源数据指标';

const isQualitativeMetric = (metric?: EditableMetric | Metric) =>
    (metric as EditableMetric | undefined)?.designMode === 'QUALITATIVE' ||
    String(metric?.sql || '').startsWith(QUALITATIVE_SQL_PREFIX);

/** 与后端 validateSQLQuery 一致（SOURCE_DATA / CALCULATED，需同步业务员表） */
function validateSyncMetricSqlShape(sql: string, variableName: string): string | null {
    const trimmed = (sql || '').trim();
    if (!trimmed) return 'SQL 指标必须包含查询语句';
    const upperSQL = trimmed.toUpperCase();
    if (!upperSQL.includes('SELECT')) return 'SQL 查询必须包含 SELECT 语句';
    if (!trimmed.includes('业务员') && !upperSQL.includes('NAME')) {
        return 'SQL 查询必须包含「业务员」列或「NAME」列';
    }
    const varName = (variableName || '').trim();
    if (!varName) return '请填写指标变量名';
    const upperVar = varName.toUpperCase();
    const hasAsAlias =
        upperSQL.includes(` AS ${upperVar}`) ||
        upperSQL.includes(` AS \`${upperVar}\``) ||
        upperSQL.includes(` AS "${upperVar}"`);
    if (!hasAsAlias) {
        return `SQL 查询必须包含 AS ${varName}（或反引号/双引号包裹别名），用于识别指标列`;
    }
    return null;
}

/** 运行时指标：与后端 validateSQLQueryRuntimeOnly 一致，不要求业务员列与 AS */
function validateRuntimeMetricSqlShape(sql: string): string | null {
    const trimmed = (sql || '').trim();
    if (!trimmed) return 'SQL 指标必须包含查询语句';
    if (!trimmed.toUpperCase().includes('SELECT')) return 'SQL 查询必须包含 SELECT 语句';
    return null;
}

function findForbiddenChineseChars(input: string): string[] {
    if (!input) return [];
    const matched = input.match(/[，。！？；：（）【】「」『』《》、￥“”‘’—…～]/g) || [];
    return Array.from(new Set(matched)).slice(0, 8);
}

export const IndicatorView: React.FC = () => {
    const { removeMetric, transactions, users, dbConfig, setDbConfig, metricCategories, setMetricCategories, calculationScope, setCalculationScope } = useAppContext();
    const nowYm = normalizeMonthValue(currentMonthInShanghai()) || currentMonthInShanghai();
    const nowYear = Number(nowYm.slice(0, 4));
    const nowMonth = Number(nowYm.slice(5, 7));
    const yearOptions = useMemo(() => {
        const y = Number.isFinite(nowYear) ? nowYear : new Date().getFullYear();
        return [y - 1, y, y + 1];
    }, [nowYear]);

    // 确认弹框
    const { showConfirm, dialogProps } = useConfirmDialog();

    // 从 URL 参数读取初始状态
    const getInitialStateFromUrl = () => {
        const hash = window.location.hash;
        const params = new URLSearchParams(hash.split('?')[1] || '');
        const view = params.get('view') as 'list' | 'editor' | 'detail' | null;
        const id = params.get('id');
        return { view: view || 'list', id };
    };

    const initialState = getInitialStateFromUrl();
    const [indicatorView, setIndicatorView] = useState<'list' | 'editor' | 'detail'>(initialState.view);
    const [isConfiguringDB, setIsConfiguringDB] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [previewTableData, setPreviewTableData] = useState<{ columns: string[], rows: Record<string, any>[] } | null>(null);
    const [previewPage, setPreviewPage] = useState(1);
    const previewPageSizeOptions = [5, 10, 20, 50];
    const [previewPageSize, setPreviewPageSize] = useState(10);
    const [urlStateProcessed, setUrlStateProcessed] = useState(false);

    // 重新跑 SQL / 切换结果时，回到第一页
    useEffect(() => {
        setPreviewPage(1);
    }, [previewTableData]);

    // 左侧 Tab 状态
    const [activeTab, setActiveTab] = useState<string>('ALL');
    const [isAddingCategory, setIsAddingCategory] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [isCopyModalOpen, setIsCopyModalOpen] = useState(false);
    const [isQualitativeBatchOpen, setIsQualitativeBatchOpen] = useState(false);
    const [editingQualitativeMetricId, setEditingQualitativeMetricId] = useState<number | null>(null);
    const [qualitativeBatchItems, setQualitativeBatchItems] = useState<QualitativeBatchItem[]>([]);

    // 创建/编辑状态
    const [currentMetric, setCurrentMetric] = useState<EditableMetric>({
        id: '',
        name: '',
        sourceType: MetricSource.L1_SQL,
        metricType: 'SOURCE_DATA',
        designMode: 'SQL',
        year: nowYear,
        month: nowMonth,
        unit: '',
        sql: "SELECT SUM(price * quantity) \nFROM transactions \nWHERE billerId = '{userId}'",
        category: '',
        targetUserIds: [],
        qualitativeTotalScore: 100,
        qualitativeStartMonth: nowYm,
        qualitativeEndMonth: nowYm,
        qualitativeDescription: '',
    });
    const forbiddenSqlChars = useMemo(
        () => currentMetric.designMode === 'QUALITATIVE' ? [] : findForbiddenChineseChars(currentMetric.sql || ''),
        [currentMetric.designMode, currentMetric.sql]
    );

    const [tempDbConfig, setTempDbConfig] = useState(dbConfig);
    const [dbStatus, setDbStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
    const [previewResult, setPreviewResult] = useState<string | number | null>(null);
    const [dbConfigList, setDbConfigList] = useState<DatabaseConfigSummary[]>([]);

    // 数据库配置Modal状态
    const [dbViewMode, setDbViewMode] = useState<'list' | 'create' | 'edit'>('list');
    const [editingDbConfig, setEditingDbConfig] = useState<DatabaseConfig | null>(null);
    const [editingDbConfigOriginal, setEditingDbConfigOriginal] = useState<string>('');

    // 后端联调状态
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingMetrics, setIsLoadingMetrics] = useState(false);
    /** 批量源数据同步成功后递增以刷新列表 */
    const [metricListNonce, setMetricListNonce] = useState(0);
    const [apiError, setApiError] = useState<string | null>(null);
    const [backendMetrics, setBackendMetrics] = useState<BackendMetric[]>([]);
    const [hasLoadedFromBackend, setHasLoadedFromBackend] = useState(false);
    const [selectedMetricIds, setSelectedMetricIds] = useState<Set<string>>(new Set());

    /** 未选择部门时展示部门首页；选择后与后端 department 字段对齐 */
    const [workspaceDepartment, setWorkspaceDepartment] = useState<string | null>(null);
    const [deptList, setDeptList] = useState<string[]>([]);
    const [deptLoading, setDeptLoading] = useState(true);
    const [deptLoadError, setDeptLoadError] = useState<string | null>(null);
    const [deptCounts, setDeptCounts] = useState<Record<string, number>>({});

    /** 员工列表（用于运行时指标的目标用户选择） */
    const [staffList, setStaffList] = useState<BackendStaff[]>([]);
    const [staffLoading, setStaffLoading] = useState(false);

    // 部门列表：与后端 GET /staff/get_department 一致（staff.department）
    useEffect(() => {
        let cancelled = false;
        (async () => {
            setDeptLoading(true);
            setDeptLoadError(null);
            try {
                const res = await getDepartments();
                const list = (res.data.data ?? []).map(d => String(d).trim()).filter(Boolean);
                if (cancelled) return;
                setDeptList(list);
                const counts: Record<string, number> = {};
                await Promise.all(
                    list.map(async (d) => {
                        try {
                            const m = await getMetrics({ department: d, page: 1, page_size: 1 });
                            counts[d] = Number(m.data.data?.total ?? 0);
                        } catch {
                            counts[d] = 0;
                        }
                    }),
                );
                if (!cancelled) setDeptCounts(counts);
            } catch (e: any) {
                if (!cancelled) {
                    setDeptLoadError(e?.response?.data?.message || e?.message || '加载部门失败');
                    setDeptList([]);
                }
            } finally {
                if (!cancelled) setDeptLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    // 分页 + keyword（按当前页展示）
    const [metricPage, setMetricPage] = useState(1);
    const [metricPageSize, setMetricPageSize] = useState(20);
    const [metricTotal, setMetricTotal] = useState(0);
    const [metricKeyword, setMetricKeyword] = useState('');
    const [metricCreatedMonth, setMetricCreatedMonth] = useState(() => currentMonthInShanghai());

    const metricPageSizeOptions = [5, 10, 20, 50];

    // 更新 URL 参数
    const updateUrlParams = (view: 'list' | 'editor' | 'detail', id?: string | null) => {
        const hash = window.location.hash.split('?')[0];
        const params = new URLSearchParams();
        if (view !== 'list') {
            params.set('view', view);
            if (id) params.set('id', id);
        }
        const newHash = params.toString() ? `${hash}?${params.toString()}` : hash;
        window.history.replaceState(null, '', `#${newHash}`);
    };

    // 打开编辑器（新建或编辑）
    const handleOpenEditor = (id: string | null) => {
        setEditingId(id);
        setPreviewResult(null);
        setPreviewTableData(null);
        setIndicatorView('editor');
        updateUrlParams('editor', id);
        // 加载员工列表（用于运行时指标的目标用户选择）
        loadStaffList();
    };

    const createQualitativeBatchItem = (seed?: Partial<QualitativeBatchItem>): QualitativeBatchItem => ({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: seed?.name || '',
        variableName: seed?.variableName || '',
        description: seed?.description || '',
        startMonth: normalizeMonthValue(seed?.startMonth) || metricCreatedMonth,
        endMonth: normalizeMonthValue(seed?.endMonth) || normalizeMonthValue(seed?.startMonth) || metricCreatedMonth,
        totalScore: Number(seed?.totalScore || 100),
        category: seed?.category || (activeTab !== 'ALL' ? activeTab : ''),
    });

    const handleOpenQualitativeBatch = (metric?: Metric) => {
        if (metric && isQualitativeMetric(metric)) {
            const config = parseQualitativePayload(metric.sql);
            setEditingQualitativeMetricId(metric.backendId || null);
            setQualitativeBatchItems([
                createQualitativeBatchItem({
                    name: metric.name,
                    variableName: metric.variableName || metric.id,
                    description: config.description,
                    startMonth: config.startMonth,
                    endMonth: config.endMonth,
                    totalScore: config.totalScore,
                    category: metric.category || '',
                }),
            ]);
        } else {
            setEditingQualitativeMetricId(null);
            setQualitativeBatchItems([createQualitativeBatchItem()]);
        }
        setIsQualitativeBatchOpen(true);
    };

    const handleCloseQualitativeBatch = () => {
        setIsQualitativeBatchOpen(false);
        setEditingQualitativeMetricId(null);
        setQualitativeBatchItems([]);
    };

    // 返回列表
    const handleGoList = () => {
        setIndicatorView('list');
        setEditingId(null);
        updateUrlParams('list');
    };

    // 返回编辑器（从详情页）
    const handleGoEditor = () => {
        setIndicatorView('editor');
        updateUrlParams('editor', editingId);
    };

    // 加载员工列表（用于运行时指标的目标用户选择）
    const loadStaffList = async () => {
        setStaffLoading(true);
        try {
            const response = await getStaff();
            const { code, data } = response.data;
            if (code === 0 && data) {
                // 过滤掉没有 zhiybh 的员工
                setStaffList(data.filter(s => s.zhiybh));
            }
        } catch (error) {
            console.error('获取员工列表失败:', error);
        } finally {
            setStaffLoading(false);
        }
    };

    // 左侧分类统计与列表：仅使用当前部门下从后端拉取的指标（不使用本地 IDB 缓存）
    const sourceMetricsForTabs = useMemo(() => {
        if (!workspaceDepartment || !hasLoadedFromBackend) return [];
        return backendMetrics.map(m => ({
            id: m.VariableName,
            backendId: m.ID,
            name: m.Name,
            variableName: m.VariableName,
            year: m.Year,
            month: m.Month,
            dbConfigId: m.DBConfigID,
            unit: m.Unit,
            sourceType: MetricSource.L1_SQL,
            sql: m.SQLQuery,
            category: m.Category || '',
            metricType: m.Type,
            status: m.Status,
            created_at: m.CreatedAt,
            updated_at: m.UpdatedAt,
            department: m.Department,
            targetUserIds: m.TargetUsers || [],
            designMode: String(m.SQLQuery || '').startsWith(QUALITATIVE_SQL_PREFIX) ? 'QUALITATIVE' : 'SQL',
            qualitativeTotalScore: parseQualitativePayload(m.SQLQuery).totalScore,
            qualitativeStartMonth: parseQualitativePayload(m.SQLQuery).startMonth,
            qualitativeEndMonth: parseQualitativePayload(m.SQLQuery).endMonth,
            qualitativeDescription: parseQualitativePayload(m.SQLQuery).description,
        } as EditableMetric));
    }, [workspaceDepartment, backendMetrics, hasLoadedFromBackend]);

    const tabCounts = useMemo(() => {
        const counts: Record<string, number> = { ALL: sourceMetricsForTabs.length };
        for (const m of sourceMetricsForTabs) {
            const cat = (m.category || '未分类');
            counts[cat] = (counts[cat] || 0) + 1;
        }
        return counts;
    }, [sourceMetricsForTabs]);

    // 根据当前 Tab 筛选指标（优先使用后端数据）
    const displayedMetrics = useMemo(() => {
        if (activeTab === 'ALL') return sourceMetricsForTabs;
        return sourceMetricsForTabs.filter(m => (m.category || '未分类') === activeTab);
    }, [sourceMetricsForTabs, activeTab]);

    // 切换分页/筛选条件后，清空勾选状态（避免删除错对象）
    useEffect(() => {
        setSelectedMetricIds(new Set());
    }, [workspaceDepartment, activeTab, metricPage, metricPageSize, metricKeyword, metricCreatedMonth, metricListNonce]);

    const selectedMetrics = useMemo(() => {
        if (selectedMetricIds.size === 0) return [];
        return displayedMetrics.filter(m => selectedMetricIds.has(m.id));
    }, [displayedMetrics, selectedMetricIds]);

    // 验证并应用 URL 中的状态（依赖后端列表 sourceMetricsForTabs，而非本地缓存 metrics）
    useEffect(() => {
        if (!workspaceDepartment) return;
        if (urlStateProcessed) return;

        const { view, id } = initialState;

        if (view === 'editor' && id) {
            const metric = sourceMetricsForTabs.find(m => m.id === id);
            if (metric) {
                setEditingId(id);
                setCurrentMetric({ ...metric });
                setIndicatorView('editor');
                setUrlStateProcessed(true);
            } else if (hasLoadedFromBackend) {
                window.history.replaceState(null, '', window.location.hash.split('?')[0]);
                setUrlStateProcessed(true);
            }
        } else if (view === 'editor') {
            setIndicatorView('editor');
            setUrlStateProcessed(true);
        } else {
            setUrlStateProcessed(true);
        }
    }, [sourceMetricsForTabs, urlStateProcessed, workspaceDepartment, hasLoadedFromBackend]);

    const metricTotalPages = Math.max(1, Math.ceil(metricTotal / metricPageSize));

    // 从后端加载数据库配置
    useEffect(() => {
        const loadBackendData = async () => {
            setIsLoading(true);
            setApiError(null);

            try {
                // 加载数据库配置
                try {
                    const dbListRes = await getDatabaseConfigList();
                    setDbConfigList(dbListRes.data?.data || []);
                } catch (err) {
                    console.log('No saved database config found');
                }

                // 指标列表改为分页 effect 单独加载
            } catch (error: any) {
                console.error('Failed to load backend data:', error);
                setApiError(error.response?.data?.message || error.message || '加载数据失败');
            } finally {
                setIsLoading(false);
            }
        };

        loadBackendData();
    }, []);

    // 分页加载指标列表（keyword：名称/变量名/分类），按当前所选部门过滤
    useEffect(() => {
        if (!workspaceDepartment) {
            setBackendMetrics([]);
            setMetricTotal(0);
            setHasLoadedFromBackend(false);
            return;
        }
        const loadMetrics = async () => {
            setIsLoadingMetrics(true);
            setHasLoadedFromBackend(false);
            setApiError(null);
            try {
                const cm = normalizeMonthValue(metricCreatedMonth) || metricCreatedMonth;
                // 将 "YYYY-MM" 格式解析成 year 和 month 传递给后端
                let year: number | undefined, month: number | undefined;
                if (cm && cm.length >= 7) {
                    year = Number(cm.slice(0, 4));
                    month = Number(cm.slice(5, 7));
                }
                const metricsRes = await getMetrics({
                    page: metricPage,
                    page_size: metricPageSize,
                    keyword: metricKeyword,
                    department: workspaceDepartment,
                    year,
                    month,
                });
                if (metricsRes.data?.data) {
                    setBackendMetrics(metricsRes.data.data.items);
                    setMetricTotal(metricsRes.data.data.total);
                    setHasLoadedFromBackend(true);
                }
            } catch (error: any) {
                console.error('Failed to load metrics:', error);
                setApiError(error.response?.data?.message || error.message || '加载指标失败');
            } finally {
                setIsLoadingMetrics(false);
            }
        };
        loadMetrics();
    }, [metricPage, metricPageSize, metricKeyword, metricCreatedMonth, workspaceDepartment, metricListNonce]);

    const handlePreview = () => {
        if (!currentMetric.sql) return;
        const res = executePreviewSql(currentMetric.sql, transactions, users[0]?.id || 'u1');
        setPreviewResult(res);
    };

    const handleRunSql = async () => {
        if (!currentMetric.sql) return;
        if (!currentMetric.year || !currentMetric.month) return;
        if (forbiddenSqlChars.length > 0) {
            alert(`SQL 中不允许中文标点（如 ，、）。检测到：${forbiddenSqlChars.join(' ')}`);
            return;
        }
        if (currentMetric.designMode !== 'QUALITATIVE' && !currentMetric.dbConfigId) {
            alert('请先选择数据库连接');
            return;
        }

        // 严格使用用户选择的数据库连接ID
        const summaryConfig = dbConfigList.find(cfg => cfg.id === currentMetric.dbConfigId);

        if (!summaryConfig) {
            alert('所选数据库连接不存在或已被删除');
            return;
        }

        setIsLoading(true);
        setApiError(null);

        try {
            const result = await executeSQL({
                sql_query: currentMetric.sql,
                year: Number(currentMetric.year),
                month: Number(currentMetric.month),
                department: workspaceDepartment || currentMetric.department || '',
                db_config_id: summaryConfig.id,
            });

            if (result.data?.data) {
                setPreviewTableData({
                    columns: result.data.data.columns || [],
                    rows: result.data.data.rows || [],
                });
            }
        } catch (error: any) {
            setApiError(error.response?.data?.message || error.message || 'SQL 执行失败');
            setPreviewTableData(null);
            alert(`SQL 执行失败: ${error.response?.data?.message || error.message || '未知错误'}`);
        } finally {
            setIsLoading(false);
        }
    };

    const handleOpenCreate = () => {
        const ym = normalizeMonthValue(metricCreatedMonth) || nowYm;
        setCurrentMetric({
            id: '',
            variableName: '',
            name: '',
            sourceType: MetricSource.L1_SQL,
            metricType: 'SOURCE_DATA',
            designMode: 'SQL',
            year: Number(ym.slice(0, 4)),
            month: Number(ym.slice(5, 7)),
            unit: '',
            status: 'ACTIVE',
            sql: "SELECT SUM(price * quantity) AS total_amount\nFROM transactions \nWHERE billerId = '{userId}'",
            category: activeTab !== 'ALL' ? activeTab : '',
            dbConfigId: dbConfig.id || dbConfigList[0]?.id,
            targetUserIds: [],
            qualitativeTotalScore: 100,
        });
        handleOpenEditor(null);
    };

    const handleOpenEdit = (metric: Metric) => {
        if (isQualitativeMetric(metric)) {
            handleOpenQualitativeBatch(metric);
            return;
        }
        setCurrentMetric({
            ...metric,
            variableName: metric.variableName || metric.id, // 如果没有 variableName，使用 id
            targetUserIds: metric.targetUserIds || [],
            designMode: isQualitativeMetric(metric) ? 'QUALITATIVE' : 'SQL',
            qualitativeTotalScore: parseQualitativePayload(metric.sql).totalScore,
            qualitativeStartMonth: parseQualitativePayload(metric.sql).startMonth,
            qualitativeEndMonth: parseQualitativePayload(metric.sql).endMonth,
            qualitativeDescription: parseQualitativePayload(metric.sql).description,
        });
        handleOpenEditor(metric.id);
    };

    const handleSave = async () => {
        const isQualitative = currentMetric.designMode === 'QUALITATIVE';
        const payloadSql = isQualitative
            ? buildQualitativePayload({
                totalScore: Number(currentMetric.qualitativeTotalScore || 0),
                startMonth: normalizeMonthValue(currentMetric.qualitativeStartMonth) || metricCreatedMonth,
                endMonth: normalizeMonthValue(currentMetric.qualitativeEndMonth) || normalizeMonthValue(currentMetric.qualitativeStartMonth) || metricCreatedMonth,
                description: currentMetric.qualitativeDescription || '',
            })
            : currentMetric.sql || '';
        // 验证必填字段
        if (!currentMetric.name || !currentMetric.unit) {
            alert("请填写指标名称和单位");
            return;
        }
        if (!currentMetric.variableName) {
            alert("请填写指标变量名");
            return;
        }
        if (currentMetric.designMode !== 'QUALITATIVE' && !currentMetric.sql) {
            alert("SQL 指标必须包含查询语句");
            return;
        }
        if (forbiddenSqlChars.length > 0) {
            alert(`SQL 中不允许中文标点（如 ，、）。检测到：${forbiddenSqlChars.join(' ')}`);
            return;
        }
        if (!currentMetric.metricType) {
            alert("请选择指标类型");
            return;
        }
        if (currentMetric.designMode !== 'QUALITATIVE' && !currentMetric.dbConfigId) {
            alert("请选择数据库连接");
            return;
        }
        if (!currentMetric.year || !currentMetric.month) {
            alert("请选择指标年月");
            return;
        }

        if (currentMetric.designMode === 'QUALITATIVE') {
            if (!Number(currentMetric.qualitativeTotalScore || 0)) {
                alert("请填写定性指标总分");
                return;
            }
            if (!normalizeMonthValue(currentMetric.qualitativeStartMonth) || !normalizeMonthValue(currentMetric.qualitativeEndMonth)) {
                alert("请选择定性指标的开始和结束月份");
                return;
            }
        } else if (currentMetric.metricType === 'RUNTIME') {
            const rtErr = validateRuntimeMetricSqlShape(currentMetric.sql || '');
            if (rtErr) {
                alert(rtErr);
                return;
            }
            // 运行时指标必须选择目标用户
            if (!currentMetric.targetUserIds || currentMetric.targetUserIds.length === 0) {
                alert("运行时指标必须选择目标用户");
                return;
            }
        } else {
            const syncErr = validateSyncMetricSqlShape(currentMetric.sql || '', currentMetric.variableName || '');
            if (syncErr) {
                alert(syncErr);
                return;
            }
        }

        setIsLoading(true);
        setApiError(null);

        try {
            if (editingId && currentMetric.backendId) {
                // 更新现有指标
                const res = await updateMetricApi(currentMetric.backendId, {
                    name: currentMetric.name,
                    variable_name: currentMetric.variableName,
                    year: Number(currentMetric.year),
                    month: Number(currentMetric.month),
                    db_config_id: currentMetric.designMode === 'QUALITATIVE' ? undefined : Number(currentMetric.dbConfigId),
                    unit: currentMetric.unit,
                    department: workspaceDepartment || calculationScope.department,
                    category: currentMetric.category || '',
                    type: currentMetric.metricType,
                    sql_query: payloadSql,
                    status: currentMetric.status || 'ACTIVE',
                    target_users: currentMetric.metricType === 'RUNTIME' ? currentMetric.targetUserIds : undefined,
                });

                // 更新本地状态
                const updatedMetric = res.data.data;
                setBackendMetrics(prev => prev.map(m => m.ID === updatedMetric.ID ? updatedMetric : m));
            } else {
                // 创建新指标
                const res = await createMetric({
                    name: currentMetric.name,
                    variable_name: currentMetric.variableName,
                    year: Number(currentMetric.year),
                    month: Number(currentMetric.month),
                    db_config_id: currentMetric.designMode === 'QUALITATIVE' ? undefined : Number(currentMetric.dbConfigId),
                    unit: currentMetric.unit,
                    department: workspaceDepartment || calculationScope.department,
                    category: currentMetric.category || '',
                    type: currentMetric.metricType,
                    sql_query: payloadSql,
                    status: 'ACTIVE',
                    target_users: currentMetric.metricType === 'RUNTIME' ? currentMetric.targetUserIds : undefined,
                });

                // 添加到本地状态
                if (res.data.data?.metric) {
                    setBackendMetrics(prev => [...prev, res.data.data.metric]);
                }
            }

            handleGoList();
        } catch (error: any) {
            setApiError(error.response?.data?.message || error.message || '保存指标失败');
            alert(`保存失败: ${error.response?.data?.message || error.message || '未知错误'}`);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = (e: React.MouseEvent, id: string, name: string, backendId?: number) => {
        e.stopPropagation();
        e.preventDefault();
        showConfirm({
            title: '删除指标',
            message: `确定要删除指标"${name}"吗？此操作不可撤销。`,
            confirmText: '删除',
            onConfirm: async () => {
                if (backendId) {
                    try {
                        setIsLoading(true);
                        await deleteMetricApi(backendId);
                        setBackendMetrics(prev => prev.filter(m => m.ID !== backendId));
                    } catch (error: any) {
                        setApiError(error.response?.data?.message || error.message || '删除失败');
                        alert(`删除失败: ${error.response?.data?.message || error.message || '未知错误'}`);
                    } finally {
                        setIsLoading(false);
                    }
                } else {
                    // 本地指标删除
                    removeMetric(id);
                }
            },
        });
    };

    const updateQualitativeBatchItem = (itemId: string, patch: Partial<QualitativeBatchItem>) => {
        setQualitativeBatchItems(prev =>
            prev.map(item => (item.id === itemId ? { ...item, ...patch } : item)),
        );
    };

    const addQualitativeBatchItem = () => {
        setQualitativeBatchItems(prev => [...prev, createQualitativeBatchItem()]);
    };

    const removeQualitativeBatchItem = (itemId: string) => {
        setQualitativeBatchItems(prev => (prev.length <= 1 ? prev : prev.filter(item => item.id !== itemId)));
    };

    const handleSaveQualitativeBatch = async () => {
        const normalizedItems = qualitativeBatchItems.map(item => ({
            ...item,
            startMonth: normalizeMonthValue(item.startMonth) || '',
            endMonth: normalizeMonthValue(item.endMonth) || '',
            totalScore: Number(item.totalScore || 0),
        }));

        for (const item of normalizedItems) {
            if (!item.name || !item.variableName) {
                alert('请填写定性指标名称和变量名');
                return;
            }
            if (!item.startMonth || !item.endMonth) {
                alert('请填写定性指标的开始和结束月份');
                return;
            }
            if (!item.totalScore) {
                alert('请填写定性指标总分');
                return;
            }
        }

        setIsLoading(true);
        setApiError(null);
        try {
            if (editingQualitativeMetricId && normalizedItems.length === 1) {
                const item = normalizedItems[0];
                const [startYear, startMonth] = item.startMonth.split('-').map(Number);
                const payload = buildQualitativePayload({
                    totalScore: item.totalScore,
                    startMonth: item.startMonth,
                    endMonth: item.endMonth,
                    description: item.description || '',
                });
                const res = await updateMetricApi(editingQualitativeMetricId, {
                    name: item.name,
                    variable_name: item.variableName,
                    year: startYear,
                    month: startMonth,
                    unit: '定性',
                    department: workspaceDepartment || calculationScope.department,
                    category: item.category || '',
                    type: 'SOURCE_DATA',
                    sql_query: payload,
                    status: 'ACTIVE',
                });
                setBackendMetrics(prev => prev.map(m => (m.ID === res.data.data.ID ? res.data.data : m)));
            } else {
                const responses = await createQualitativeMetricsBatch(
                    normalizedItems.map(item => ({
                        name: item.name,
                        variable_name: item.variableName,
                        start_month: item.startMonth,
                        end_month: item.endMonth,
                        description: item.description,
                        total_score: item.totalScore,
                        unit: '定性',
                        department: workspaceDepartment || calculationScope.department,
                        category: item.category || '',
                        status: 'ACTIVE',
                    })),
                );
                setBackendMetrics(prev => [
                    ...prev,
                    ...responses
                        .map(response => response.data.data?.metric)
                        .filter(Boolean),
                ]);
            }
            setMetricListNonce(n => n + 1);
            handleCloseQualitativeBatch();
        } catch (error: any) {
            const msg = error.response?.data?.message || error.message || '保存定性指标失败';
            setApiError(msg);
            alert(`保存失败: ${msg}`);
        } finally {
            setIsLoading(false);
        }
    };

    const handleBatchDelete = () => {
        if (selectedMetrics.length === 0) {
            alert('请先选择要删除的指标');
            return;
        }

        showConfirm({
            title: '批量删除指标',
            message: `确定要删除选中的 ${selectedMetrics.length} 个指标吗？此操作不可撤销。`,
            confirmText: '删除',
            confirmVariant: 'danger',
            onConfirm: async () => {
                setIsLoading(true);
                setApiError(null);

                const backendIds = Array.from(new Set(selectedMetrics.map(m => m.backendId).filter((id): id is number => typeof id === 'number')));
                const localIds = selectedMetrics.filter(m => !m.backendId).map(m => m.id);

                const successBackendIds: number[] = [];
                let backendFailCount = 0;

                try {
                    // 后端指标：逐个删除（暂无 bulk delete API）
                    for (const id of backendIds) {
                        try {
                            await deleteMetricApi(id);
                            successBackendIds.push(id);
                        } catch {
                            backendFailCount++;
                        }
                    }

                    // 本地指标：删除（通常列表仅展示后端数据，但保留兼容逻辑）
                    localIds.forEach(id => removeMetric(id));

                    if (successBackendIds.length > 0) {
                        setBackendMetrics(prev => prev.filter(m => !successBackendIds.includes(m.ID)));
                    }

                    setSelectedMetricIds(new Set());
                    setMetricPage(1);
                    setMetricListNonce(n => n + 1); // 让分页/总数等重新拉取对齐

                    if (backendFailCount > 0) {
                        alert(`已删除 ${successBackendIds.length} 个指标，${backendFailCount} 个删除失败。`);
                    } else {
                        alert(`删除完成：${selectedMetrics.length} 个指标`);
                    }
                } catch (error: any) {
                    const msg = error?.response?.data?.message || error.message || '批量删除失败';
                    setApiError(msg);
                    alert(`批量删除失败: ${msg}`);
                } finally {
                    setIsLoading(false);
                }
            },
        });
    };

    const handleAddCategory = () => {
        const name = newCategoryName.trim();
        if (!name) return;
        if (metricCategories.includes(name)) {
            showConfirm({
                title: '提示',
                message: '该类别已存在',
                confirmText: '知道了',
                confirmVariant: 'primary',
                onConfirm: () => {},
            });
            return;
        }
        setMetricCategories(prev => [...prev, name]);
        setActiveTab(name);
        setNewCategoryName('');
        setIsAddingCategory(false);
    };

    const handleDeleteCategory = (cat: string) => {
        showConfirm({
            title: '删除类别',
            message: `确定删除类别"${cat}"？该类别下的指标将变为"未分类"。`,
            confirmText: '删除',
            onConfirm: () => {
                setMetricCategories(prev => prev.filter(c => c !== cat));
                if (activeTab === cat) setActiveTab('ALL');
            },
        });
    };

    const handleBulkSyncSourceData = () => {
        showConfirm({
            title: '批量同步源数据指标',
            message:
                '将按服务器 Asia/Shanghai 的「上一自然月」作为目标年月，对指标表中所有 ACTIVE、类型为 SOURCE_DATA、且年月与该月一致的记录按 department 分组，从 StarRocks 拼接查询并写入 metrics_targets_data.source_data_metrics（全系统各部门，非仅当前部门）。数仓任一步失败则整体不写库。是否继续？',
            confirmText: '开始同步',
            onConfirm: async () => {
                setIsLoading(true);
                setApiError(null);
                try {
                    const res = await bulkSyncSourceData();
                    const d = res.data.data;
                    if (d?.message) {
                        alert(d.message);
                    } else {
                        alert(
                            `同步完成：目标 ${d?.target_year}-${String(d?.target_month ?? 0).padStart(2, '0')}，部门数 ${d?.departments}，指标条数 ${d?.metrics_total}，写入合并 ${d?.merge_calls} 次，数仓行 ${d?.rows_from_warehouse}（未填部门的指标已跳过 ${d?.skipped_empty_department} 条）`,
                        );
                    }
                    setMetricListNonce(n => n + 1);
                } catch (error: any) {
                    const msg = error.response?.data?.message || error.message || '批量同步失败';
                    setApiError(msg);
                    alert(msg);
                } finally {
                    setIsLoading(false);
                }
            },
        });
    };

    const handleOpenCopyModal = () => {
        setIsCopyModalOpen(true);
    };

    const handleTriggerTimerA = () => {
        showConfirm({
            title: '手动触发定时器A',
            message:
                '将从 PMS.staff 表拉取所有员工信息，写入 salesman_metrics_targets.employee_info（目标年月 = 当前年月 - 1个月，Asia/Shanghai时区）。此操作仅更新 employee_info 字段，不会覆盖 metrics_targets_data 和 calculation_result。是否继续？',
            confirmText: '开始同步',
            onConfirm: async () => {
                setIsLoading(true);
                setApiError(null);
                try {
                    const res = await triggerTimerA();
                    const d = res.data.data;
                    if (d?.message) {
                        alert(d.message);
                    } else {
                        alert(
                            `定时器A执行成功：目标年月 ${d?.target_year}-${String(d?.target_month ?? 0).padStart(2, '0')}`,
                        );
                    }
                    setMetricListNonce(n => n + 1);
                } catch (error: any) {
                    const msg = error.response?.data?.message || error.message || '定时器A执行失败';
                    setApiError(msg);
                    alert(msg);
                } finally {
                    setIsLoading(false);
                }
            },
        });
    };

    const testDbConnection = async () => {
        if (!editingDbConfig) return;
        setDbStatus('testing');
        setApiError(null);

        try {
            const formChanged =
                editingDbConfigOriginal !== '' &&
                JSON.stringify(editingDbConfig) !== editingDbConfigOriginal;

            if (editingDbConfig.id && !formChanged) {
                await testDatabaseConnection({ config_id: editingDbConfig.id });
            } else {
                const payload = { ...editingDbConfig };
                if (payload.password && !isEncryptedPassword(payload.password)) {
                    payload.password = await encryptDbPassword(payload.password);
                }
                await testDatabaseConnection(payload);
            }
            setDbStatus('success');
        } catch (error: any) {
            setDbStatus('error');
            setApiError(error.response?.data?.message || error.message || '连接测试失败');
        }
    };

    const saveDbConfig = async () => {
        if (!editingDbConfig) return;
        setIsLoading(true);
        setApiError(null);

        try {
            const payload = { ...editingDbConfig };
            if (payload.password && !isEncryptedPassword(payload.password)) {
                payload.password = await encryptDbPassword(payload.password);
            }
            await saveDatabaseConfig(payload);
            // 刷新列表
            const dbListRes = await getDatabaseConfigList();
            setDbConfigList(dbListRes.data?.data || []);
            setDbViewMode('list');
            setEditingDbConfig(null);
            setDbStatus('idle');
        } catch (error: any) {
            setApiError(error.response?.data?.message || error.message || '保存配置失败');
        } finally {
            setIsLoading(false);
        }
    };

    // 删除数据库配置
    const handleDeleteDbConfig = async (id: number) => {
        showConfirm({
            title: '删除数据库连接',
            message: '确定要删除此数据库连接吗？如果有指标正在使用此连接，删除将失败。',
            confirmText: '删除',
            onConfirm: async () => {
                try {
                    await deleteDatabaseConfig(id);
                    // 刷新列表
                    const dbListRes = await getDatabaseConfigList();
                    setDbConfigList(dbListRes.data?.data || []);
                } catch (error: any) {
                    const respData = error.response?.data;
                    const metrics: string[] = respData?.metrics || [];
                    if (metrics.length > 0) {
                        showRuleEngineNotice('error', {
                            title: '删除失败',
                            message: respData?.message || '该数据库连接正在被使用，无法删除',
                            details: metrics,
                            okText: '我知道了',
                        });
                    } else {
                        showRuleEngineNotice('error', {
                            title: '删除失败',
                            message: respData?.message || error.message,
                        });
                    }
                }
            },
        });
    };

    // 测试列表中的连接
    const handleTestListConfig = async (id: number) => {
        setDbStatus('testing');
        try {
            await testDatabaseConnection({ config_id: id });
            setDbStatus('success');
            setTimeout(() => setDbStatus('idle'), 2000);
        } catch (error: any) {
            setDbStatus('error');
            alert(`连接失败: ${error.response?.data?.message || error.message}`);
        }
    };

    const allTabs = ['ALL', ...metricCategories];

    const handleDeptLandingSelect = (d: string) => {
        setCalculationScope(prev => ({ ...prev, department: d }));
        setWorkspaceDepartment(d);
    };

    const handleBackToDeptHome = () => {
        setWorkspaceDepartment(null);
        setUrlStateProcessed(false);
        setIndicatorView('list');
        setEditingId(null);
        updateUrlParams('list');
    };

    if (!workspaceDepartment) {
        return (
            <>
                <DepartmentLanding
                    title="指标定义部门首页"
                    description="请先选择要维护的部门，再进入该部门下的 SQL 指标与定性指标维护。"
                    itemLabel="指标"
                    departments={deptList}
                    counts={deptCounts}
                    onSelect={handleDeptLandingSelect}
                    allowOrgEditing={false}
                    onOpenOrgManager={() => {
                        window.location.hash = '#staff_maintenance';
                    }}
                    orgManagerLabel={'\u53bb\u7ec4\u7ec7\u67b6\u6784\u7ef4\u62a4'}
                    loading={deptLoading}
                    error={deptLoadError}
                />
                <ConfirmDialog {...dialogProps} />
            </>
        );
    }

    return (
        <>
            <div className="mb-3 flex items-center gap-3 flex-wrap">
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
            <div className="flex gap-4 animate-fade-in" style={{ height: 'calc(100vh - 90px)' }}>

                {/* ── 左侧类别 Tab 面板 ── */}
                <div className="flex-none w-48 flex flex-col h-full sticky top-0">
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex-1 flex flex-col">
                        <div className="px-3 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between flex-shrink-0">
                            <span className="text-xs font-bold text-gray-500 uppercase">指标分类</span>
                            <button
                                onClick={() => setIsAddingCategory(true)}
                                className="p-1 rounded hover:bg-gray-200 text-gray-400 hover:text-indigo-600 transition"
                                title="新增类别"
                            >
                                <FolderPlus className="w-3.5 h-3.5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-2 space-y-1">
                            {allTabs.map(tab => {
                                const color = tab === 'ALL' ? 'indigo' : getCategoryColor(tab);
                                const count = tabCounts[tab] || 0;
                                return (
                                    <div key={tab} className="relative group">
                                        <button
                                            onClick={() => setActiveTab(tab)}
                                            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition flex items-center ${catTabClass(color, activeTab === tab)}`}
                                        >
                                            <span className="flex-1">{tab === 'ALL' ? '📋 全部' : tab}</span>
                                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${activeTab === tab ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'}`}>{count}</span>
                                            {tab !== 'ALL' && <span className="w-5 flex-shrink-0" />}
                                        </button>
                                        {tab !== 'ALL' && (
                                            <button
                                                onClick={() => handleDeleteCategory(tab)}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-100 hover:text-red-500 transition z-10"
                                            >
                                                <Trash2 className="w-3 h-3" />
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {/* 新增类别输入框 */}
                        {isAddingCategory && (
                            <div className="p-2 border-t border-gray-100 space-y-2 animate-fade-in">
                                <input
                                    autoFocus
                                    value={newCategoryName}
                                    onChange={e => setNewCategoryName(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') handleAddCategory(); if (e.key === 'Escape') setIsAddingCategory(false); }}
                                    placeholder="类别名称..."
                                    className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-indigo-400"
                                />
                                <div className="flex gap-1">
                                    <button onClick={handleAddCategory} className="flex-1 py-1 bg-indigo-600 text-white text-xs rounded-lg hover:bg-indigo-700 transition">确认</button>
                                    <button onClick={() => { setIsAddingCategory(false); setNewCategoryName(''); }} className="flex-1 py-1 bg-gray-100 text-gray-600 text-xs rounded-lg hover:bg-gray-200 transition">取消</button>
                                </div>
                            </div>
                        )}
                        {/* DB 连接状态卡片 */}
                        <button
                            onClick={() => { setDbViewMode('list'); setIsConfiguringDB(true); }}
                            className={`flex-shrink-0 w-full flex items-center gap-2 px-3 py-2.5 border-t text-xs font-bold transition ${dbConfigList.length > 0 ? 'bg-green-50 text-green-700 hover:bg-green-100' : 'bg-red-50 text-red-700 hover:bg-red-100'}`}
                        >
                            <Server className="w-3.5 h-3.5 flex-shrink-0" />
                            <span className="truncate">{dbConfigList.length > 0 ? `数据库连接 (${dbConfigList.length})` : '配置数据库'}</span>
                        </button>
                    </div>
                </div>

                {/* ── 右侧内容区 ── */}
                <div className="flex-1 min-w-0 min-h-0 space-y-4 h-full flex flex-col">
                    {/* Header */}
                    <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center">
                        <div>
                            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                <Tag className="w-5 h-5 text-indigo-600" />
                                {activeTab === 'ALL' ? '全部指标' : activeTab}
                                <span className="text-sm font-normal text-gray-400">（{displayedMetrics.length} 个）</span>
                            </h2>
                            <p className="text-xs text-gray-500 mt-0.5">使用 SQL 语句直接从业务数据源提取核心考核指标。</p>
                        </div>
                        <div className="flex flex-wrap items-end gap-3">
                            <div className="min-w-[200px]">
                                <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-gray-400">
                                    <Calendar className="w-3 h-3" /> 指标月份（上海）
                                </div>
                                <MonthDimensionPicker
                                    value={metricCreatedMonth}
                                    onChange={(v) => {
                                        const next = normalizeMonthValue(v);
                                        if (next) {
                                            setMetricCreatedMonth(next);
                                            setMetricPage(1);
                                        }
                                    }}
                                    tone="indigo"
                                    className="w-full max-w-[240px]"
                                />
                            </div>
                            <input
                                value={metricKeyword}
                                onChange={(e) => { setMetricKeyword(e.target.value); setMetricPage(1); }}
                                placeholder="关键字搜索（名称/变量名/分类）"
                                className="w-64 max-w-[50vw] border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                            />
                            <button
                                type="button"
                                onClick={handleBulkSyncSourceData}
                                disabled={isLoading || dbConfigList.length === 0}
                                className="flex items-center gap-2 px-3 py-2 border border-indigo-200 bg-indigo-50 text-indigo-800 text-sm font-bold rounded-lg hover:bg-indigo-100 transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                                title={dbConfigList.length === 0 ? '请先新增数据库连接' : '按上一自然月批量同步 ACTIVE 源数据指标'}
                            >
                                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                                批量同步源数据
                            </button>
                            <button
                                type="button"
                                onClick={handleOpenCopyModal}
                                disabled={isLoading || dbConfigList.length === 0 || !metricCreatedMonth}
                                className="flex items-center gap-2 px-3 py-2 border border-indigo-200 bg-white text-indigo-800 text-sm font-bold rounded-lg hover:bg-indigo-50 transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                                title={dbConfigList.length === 0 ? '请先新增数据库连接' : '跨期复制 SQL 指标（并立即同步）'}
                            >
                                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                                跨期复制并同步
                            </button>
                            <button
                                type="button"
                                onClick={handleTriggerTimerA}
                                disabled={isLoading}
                                className="flex items-center gap-2 px-3 py-2 border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm font-bold rounded-lg hover:bg-emerald-100 transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                                title="手动触发定时器A：从 PMS.staff 同步员工信息到 employee_info（目标年月 = 当前年月 - 1个月）"
                            >
                                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
                                定时器A同步
                            </button>
                            <button
                                onClick={handleOpenCreate}
                                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-bold rounded-lg hover:bg-indigo-700 transition shadow-sm"
                            >
                                <Plus className="w-4 h-4" /> 新建 SQL 指标
                            </button>
                            <button
                                onClick={() => handleOpenQualitativeBatch()}
                                className="flex items-center gap-2 px-4 py-2 border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-bold rounded-lg hover:bg-emerald-100 transition shadow-sm"
                            >
                                <FolderPlus className="w-4 h-4" /> 批量创建定性指标
                            </button>

                            {selectedMetricIds.size > 0 && (
                                <button
                                    type="button"
                                    onClick={handleBatchDelete}
                                    disabled={isLoading}
                                    className="flex items-center gap-2 px-3 py-2 border border-red-200 bg-red-50 text-red-700 text-sm font-bold rounded-lg hover:bg-red-100 transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                                    title="批量删除选中的指标"
                                >
                                    <Trash2 className="w-4 h-4" /> 批量删除({selectedMetricIds.size})
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto pr-2 pb-2">
                    {/* Grid 卡片列表 */}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {/* 新增按钮卡片 */}
                        <button
                            onClick={handleOpenCreate}
                            className="flex flex-col items-center justify-center p-3 border-2 border-dashed border-gray-300 rounded-xl hover:border-indigo-500 hover:bg-indigo-50 transition group min-h-[96px]"
                        >
                            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 transition shadow-sm group-hover:bg-indigo-200 group-hover:text-indigo-600">
                                <Plus className="w-4 h-4 text-gray-400 group-hover:text-indigo-600" />
                            </div>
                            <span className="font-bold text-gray-600 group-hover:text-indigo-700 text-sm">新建指标</span>
                            <span className="text-xs text-gray-400 mt-0.5">L1 基础数据层</span>
                        </button>
                        <button
                            onClick={() => handleOpenQualitativeBatch()}
                            className="flex flex-col items-center justify-center p-3 border-2 border-dashed border-emerald-300 rounded-xl hover:border-emerald-500 hover:bg-emerald-50 transition group min-h-[96px]"
                        >
                            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 transition shadow-sm group-hover:bg-emerald-200 group-hover:text-emerald-700">
                                <FolderPlus className="w-4 h-4 text-emerald-500 group-hover:text-emerald-700" />
                            </div>
                            <span className="font-bold text-emerald-700 text-sm">批量创建定性指标</span>
                            <span className="text-xs text-emerald-500 mt-0.5">总分制 + 时间范围</span>
                        </button>

                        {displayedMetrics.map(metric => {
                            const catColor = getCategoryColor(metric.category || '');
                            return (
                                <div
                                    key={metric.id}
                                    onClick={() => handleOpenEdit(metric)}
                                    className={`bg-white p-3 rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-indigo-300 transition group flex flex-col cursor-pointer relative min-h-[104px] ${
                                        selectedMetricIds.has(metric.id) ? 'border-indigo-400 ring-2 ring-indigo-50' : ''
                                    }`}
                                >
                                    {/* 类别标签 */}
                                    <div className="absolute top-2 left-2 z-10">
                                        <input
                                            type="checkbox"
                                            checked={selectedMetricIds.has(metric.id)}
                                            onClick={(e) => e.stopPropagation()}
                                            onChange={(e) => {
                                                e.stopPropagation();
                                                const checked = e.target.checked;
                                                setSelectedMetricIds(prev => {
                                                    const next = new Set(prev);
                                                    if (checked) next.add(metric.id);
                                                    else next.delete(metric.id);
                                                    return next;
                                                });
                                            }}
                                            className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                            aria-label={`选择指标 ${metric.name}`}
                                        />
                                    </div>
                                    {metric.category && (
                                        <div className={`absolute top-2 right-2 text-[9px] font-bold px-1.5 py-0.5 rounded border ${catBadgeClass(catColor)}`}>
                                            {metric.category}
                                        </div>
                                    )}

                                    <div className="flex items-start gap-2.5 mb-2">
                                        <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600 flex-shrink-0">
                                            <Target className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className="font-bold text-gray-900 group-hover:text-indigo-600 transition text-sm truncate pr-10">{metric.name}</h3>
                                            <p className="text-[10px] text-gray-400 font-mono truncate">ID: {metric.id}</p>
                                        </div>
                                    </div>
                                    <div className="mb-2">
                                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border ${metricTypeBadgeClass(metric.metricType)}`}>
                                            {metricTypeLabel(metric.metricType)}
                                        </span>
                                    </div>

                                        {isQualitativeMetric(metric) ? (
                                            <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-2 mb-2 flex-1 overflow-hidden">
                                                <div className="text-[10px] font-bold text-emerald-700">定性指标</div>
                                                <div className="mt-1 text-[10px] text-emerald-600 truncate">
                                                    {parseQualitativePayload(metric.sql).startMonth} 至 {parseQualitativePayload(metric.sql).endMonth}
                                                </div>
                                                <div className="mt-1 text-[10px] text-emerald-700 truncate">
                                                    总分 {parseQualitativePayload(metric.sql).totalScore}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="bg-gray-900 rounded-lg p-2 mb-2 flex-1 overflow-hidden relative group/code border border-gray-800 group-hover:border-indigo-900 transition">
                                                <code className="text-[9px] text-green-400 font-mono leading-relaxed block h-10 overflow-hidden">
                                                    {metric.sql}
                                                </code>
                                                <div className="absolute inset-0 bg-gradient-to-b from-transparent to-gray-900/90 pointer-events-none"></div>
                                                <Database className="absolute bottom-1.5 right-1.5 w-3 h-3 text-gray-600 group-hover:text-indigo-400 transition" />
                                            </div>
                                        )}

                                    <div className="flex justify-between items-center text-xs pt-2 border-t border-gray-50">
                                        <span className="text-gray-400 text-[10px]">单位: <span className="font-bold text-gray-600">{metric.unit}</span></span>
                                        <div className="flex items-center gap-1">
                                            <Edit className="w-3 h-3 text-gray-300 group-hover:text-indigo-400" />
                                            <button onClick={(e) => handleDelete(e, metric.id, metric.name, metric.backendId)} className="text-gray-300 hover:text-red-500 p-0.5 rounded transition hover:bg-red-50 z-10">
                                                <Trash2 className="w-3 h-3" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}

                        {displayedMetrics.length === 0 && activeTab !== 'ALL' && (
                            <div className="col-span-full flex flex-col items-center justify-center h-48 bg-white rounded-xl border-2 border-dashed border-gray-200 text-gray-400">
                                <Target className="w-10 h-10 text-gray-200 mb-2" />
                                <p className="text-sm font-medium">此类别暂无指标</p>
                                <button onClick={handleOpenCreate} className="mt-2 text-xs text-indigo-500 hover:underline">点击新建 SQL 指标</button>
                            </div>
                        )}
                    </div>

                    {/* 分页控件（按当前页展示） */}
                    <div className="flex items-center justify-between px-1 mt-3">
                        <div className="text-xs text-gray-500">
                            共 {metricTotal} 条 · 第 {metricPage} / {metricTotalPages} 页
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-400 whitespace-nowrap">每页</span>
                                <select
                                    value={metricPageSize}
                                    onChange={(e) => {
                                        const next = Number(e.target.value);
                                        setMetricPageSize(next);
                                        setMetricPage(1);
                                    }}
                                    className="border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none bg-white"
                                >
                                    {metricPageSizeOptions.map(s => (
                                        <option key={s} value={s}>{s}</option>
                                    ))}
                                </select>
                            </div>
                            <button
                                disabled={metricPage <= 1}
                                onClick={() => setMetricPage(p => Math.max(1, p - 1))}
                                className={`px-3 py-1.5 text-xs rounded-lg border transition ${metricPage <= 1 ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100'}`}
                            >
                                上一页
                            </button>
                            <button
                                disabled={metricPage >= metricTotalPages}
                                onClick={() => setMetricPage(p => Math.min(metricTotalPages, p + 1))}
                                className={`px-3 py-1.5 text-xs rounded-lg border transition ${metricPage >= metricTotalPages ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100'}`}
                            >
                                下一页
                            </button>
                        </div>
                    </div>
                    </div>
                </div>

                {/* ── SQL 编辑二级页面 ── */}
                {indicatorView === 'editor' && (
                    <div className="fixed inset-0 z-50 bg-gray-50 flex flex-col animate-fade-in overflow-hidden">
                        {/* 顶部工具栏 */}
                        <div className="bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center shadow-sm flex-shrink-0 z-10">
                            <div className="flex items-center gap-4">
                                <button onClick={() => handleGoList()} className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors">
                                    <ArrowLeft className="w-5 h-5" />
                                </button>
                                <div>
                                    <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                                        <Code className="w-5 h-5 text-indigo-600" />
                                        {editingId ? '编辑 SQL 指标' : '新建 SQL 指标'}
                                    </h2>
                                    <p className="text-xs text-gray-500 mt-1">编写 SQL 查询语句，运行后可预览数据表</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <button onClick={() => handleGoList()} className="px-5 py-2 hover:bg-gray-200 rounded-xl text-sm font-medium text-gray-700 transition">取消</button>
                                <button onClick={handleSave} className="flex items-center gap-2 px-6 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold shadow-sm hover:bg-indigo-700 transition">
                                    <CheckCircle2 className="w-4 h-4" /> 保存指标
                                </button>
                            </div>
                        </div>

                        {/* 主体区域 */}
                        <div className="flex-1 overflow-y-auto p-6">
                            <div className="max-w-6xl mx-auto space-y-6">
                                {/* 基础信息卡片 */}
                                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                                    <h3 className="text-sm font-bold text-gray-800 border-b border-gray-100 pb-3 mb-4 flex items-center gap-2">
                                        <Target className="w-4 h-4 text-indigo-500" /> 基础信息
                                    </h3>
                                    <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">指标名称 <span className="text-red-400">*</span></label>
                                            <input
                                                value={currentMetric.name}
                                                onChange={e => setCurrentMetric({ ...currentMetric, name: e.target.value })}
                                                placeholder="e.g. 10月销售额"
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 font-bold text-gray-800 transition"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">指标变量名 <span className="text-red-400">*</span></label>
                                            <input
                                                value={currentMetric.variableName || ''}
                                                onChange={e => setCurrentMetric({ ...currentMetric, variableName: e.target.value })}
                                                placeholder="请输入变量名，如: sales_amount"
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none font-mono focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 text-gray-600 transition"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">单位 <span className="text-red-400">*</span></label>
                                            <input
                                                value={currentMetric.unit}
                                                onChange={e => setCurrentMetric({ ...currentMetric, unit: e.target.value })}
                                                placeholder="e.g. 元, 个, %"
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">所属类别</label>
                                            <select
                                                value={currentMetric.category || ''}
                                                onChange={e => setCurrentMetric({ ...currentMetric, category: e.target.value })}
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 bg-white transition"
                                            >
                                                <option value="">— 未分类 —</option>
                                                {metricCategories.map(cat => (
                                                    <option key={cat} value={cat}>{cat}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">创建方式</label>
                                            <input
                                                value="SQL 指标"
                                                disabled
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm bg-gray-50 text-gray-500"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">指标类型 <span className="text-red-400">*</span></label>
                                            <select
                                                value={currentMetric.metricType || 'SOURCE_DATA'}
                                                onChange={e => setCurrentMetric({ ...currentMetric, metricType: e.target.value as 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME' })}
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 bg-white transition"
                                            >
                                                <option value="SOURCE_DATA">源数据指标</option>
                                                <option value="CALCULATED">计算指标</option>
                                                <option value="RUNTIME">运行时指标</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">数据库连接 <span className="text-red-400">*</span></label>
                                            <select
                                                value={currentMetric.dbConfigId || ''}
                                                onChange={e => setCurrentMetric({ ...currentMetric, dbConfigId: Number(e.target.value) || undefined })}
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 bg-white transition"
                                            >
                                                <option value="">请选择数据库连接</option>
                                                {dbConfigList.map(cfg => (
                                                    <option key={cfg.id} value={cfg.id}>
                                                        {cfg.description || `${cfg.type}://${cfg.host}:${cfg.port}/${cfg.database}`}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">年份 <span className="text-red-400">*</span></label>
                                            <select
                                                value={currentMetric.year || nowYear}
                                                onChange={e => setCurrentMetric({ ...currentMetric, year: Number(e.target.value) })}
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 bg-white transition"
                                            >
                                                {yearOptions.map(y => (
                                                    <option key={y} value={y}>{y}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">月份 <span className="text-red-400">*</span></label>
                                            <select
                                                value={currentMetric.month || nowMonth}
                                                onChange={e => setCurrentMetric({ ...currentMetric, month: Number(e.target.value) })}
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 bg-white transition"
                                            >
                                                {Array.from({ length: 12 }).map((_, i) => {
                                                    const m = i + 1;
                                                    return <option key={m} value={m}>{m}</option>;
                                                })}
                                            </select>
                                        </div>
                                        {/* 目标用户配置：仅在运行时指标时显示 */}
                                        {currentMetric.metricType === 'RUNTIME' && currentMetric.designMode !== 'QUALITATIVE' && (
                                            <div className="col-span-2 lg:col-span-6">
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block flex items-center gap-1">
                                                    <UsersIcon className="w-3.5 h-3.5" /> 目标用户 <span className="text-red-400">*</span>
                                                </label>
                                                {staffLoading ? (
                                                    <div className="flex items-center gap-2 py-2 text-gray-400 text-sm">
                                                        <Loader2 className="w-4 h-4 animate-spin" /> 加载中...
                                                    </div>
                                                ) : (
                                                    <Select
                                                        mode="multiple"
                                                        value={currentMetric.targetUserIds || []}
                                                        onChange={(values) => setCurrentMetric({ ...currentMetric, targetUserIds: values })}
                                                        placeholder="请选择目标用户"
                                                        allowClear
                                                        showSearch
                                                        filterOption={(input, option) =>
                                                            (option?.label as string ?? '').toLowerCase().includes(input.toLowerCase())
                                                        }
                                                        options={staffList.map(s => ({
                                                            label: `${s.name}（${s.department} - ${s.position}）`,
                                                            value: s.zhiybh
                                                        }))}
                                                        className="w-full"
                                                        style={{ width: '100%' }}
                                                        variant="borderless"
                                                        suffixIcon={<Search className="w-4 h-4 text-gray-400" />}
                                                        dropdownStyle={{ borderRadius: 12 }}
                                                        maxTagCount={5}
                                                        maxTagPlaceholder={(omitted) => (
                                                            <span className="inline-flex items-center px-2 py-0.5 text-xs bg-amber-100 text-amber-700 rounded-full font-medium">
                                                                +{omitted.length} 人
                                                            </span>
                                                        )}
                                                        tagRender={(props) => {
                                                            const { value, closable, onClose } = props;
                                                            const staff = staffList.find(s => s.zhiybh === value);
                                                            const currentIndex = (currentMetric.targetUserIds || []).indexOf(value);
                                                            const maxCount = 5;
                                                            if (currentIndex >= maxCount) return null;
                                                            return (
                                                                <span key={value} className="inline-flex items-center gap-1 px-2 py-0.5 mr-1 text-xs bg-amber-50 text-amber-700 rounded-full border border-amber-200">
                                                                    {staff?.name || value}
                                                                    {closable && (
                                                                        <X className="w-3 h-3 cursor-pointer hover:text-amber-900" onClick={onClose} />
                                                                    )}
                                                                </span>
                                                            );
                                                        }}
                                                    />
                                                )}
                                                {currentMetric.targetUserIds && currentMetric.targetUserIds.length > 0 && (
                                                    <div className="mt-3 p-3 bg-amber-50 rounded-xl border border-amber-100 text-sm text-amber-800">
                                                        <div className="font-bold">已选择 {currentMetric.targetUserIds.length} 人</div>
                                                        <div className="text-amber-500 mt-1 flex flex-wrap gap-1">
                                                            {currentMetric.targetUserIds.slice(0, 10).map(id => {
                                                                const staff = staffList.find(s => s.zhiybh === id);
                                                                return staff ? (
                                                                    <span key={id} className="px-2 py-0.5 bg-white rounded-full text-xs border border-amber-200">
                                                                        {staff.name}
                                                                    </span>
                                                                ) : null;
                                                            })}
                                                            {currentMetric.targetUserIds.length > 10 && (
                                                                <span className="px-2 py-0.5 bg-amber-100 rounded-full text-xs border border-amber-200">
                                                                    +{currentMetric.targetUserIds.length - 10} 人
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* SQL 编辑器卡片 */}
                                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                                    <div className="px-6 py-3 bg-gray-50 border-b border-gray-100 flex justify-between items-center">
                                        <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                                            <Database className="w-4 h-4 text-indigo-500" /> SQL 编辑器
                                        </h3>
                                        <div className="flex items-center gap-2 text-xs text-gray-400">
                                            <span>表: <code className="font-mono text-indigo-500">transactions</code></span>
                                            <span className="text-gray-300">|</span>
                                            <span>{TABLE_SCHEMA.columns.map(c => c.name).join(', ')}</span>
                                        </div>
                                    </div>
                                    <div className="bg-gray-900 p-4" style={{ minHeight: '200px' }}>
                                        <textarea
                                            value={currentMetric.sql}
                                            onChange={e => setCurrentMetric({ ...currentMetric, sql: e.target.value })}
                                            className="w-full bg-transparent text-green-400 font-mono text-sm outline-none resize-none leading-relaxed"
                                            placeholder="SELECT ..."
                                            spellCheck={false}
                                            rows={8}
                                        />
                                    </div>
                                    {forbiddenSqlChars.length > 0 && (
                                        <div className="px-6 py-2 border-t border-amber-200 bg-amber-50 text-amber-800 text-xs">
                                            SQL 中不允许中文标点（如 ，、）。检测到：{forbiddenSqlChars.join(' ')}
                                        </div>
                                        )}
                                    <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 flex justify-end">
                                        <button
                                            onClick={handleRunSql}
                                            className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold shadow-sm hover:bg-emerald-700 transition"
                                        >
                                            <Play className="w-4 h-4" /> 去查询
                                        </button>
                                    </div>
                                </div>

                                {/* 预览结果表格 */}
                                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden animate-slide-up">
                                    <div className="px-6 py-3 bg-gray-50 border-b border-gray-100 flex justify-between items-center">
                                        <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                                            <Table2 className="w-4 h-4 text-emerald-500" /> 查询结果列表
                                            {previewTableData?.rows && previewTableData.rows.length > 0 && (
                                                <span className="text-xs font-normal text-gray-400">
                                                    （共 {previewTableData.rows.length} 条 · 第 {previewPage} / {Math.max(1, Math.ceil(previewTableData.rows.length / previewPageSize))} 页）
                                                </span>
                                            )}
                                        </h3>
                                    </div>
                                    <div className="overflow-x-auto">
                                        {previewTableData?.rows && previewTableData.rows.length > 0 ? (
                                            <table className="w-full text-sm text-left">
                                                <thead className="bg-gray-50/80 border-b border-gray-200">
                                                    <tr>
                                                        <th className="px-4 py-2.5 text-xs font-bold text-gray-500 w-12">#</th>
                                                        {previewTableData.columns?.map(col => (
                                                            <th key={col} className="px-4 py-2.5 text-xs font-bold text-gray-500 uppercase">{col}</th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-50">
                                                    {previewTableData.rows
                                                        ?.slice((previewPage - 1) * previewPageSize, previewPage * previewPageSize)
                                                        .map((row, i) => (
                                                        <tr key={(previewPage - 1) * previewPageSize + i} className="hover:bg-indigo-50/30 transition-colors">
                                                            <td className="px-4 py-2 text-xs text-gray-400 font-mono">
                                                                {(previewPage - 1) * previewPageSize + i + 1}
                                                            </td>
                                                            {previewTableData.columns?.map(col => (
                                                                <td key={col} className="px-4 py-2 text-xs text-gray-700 font-mono">
                                                                    {typeof row[col] === 'boolean' ? (row[col] ? '✓' : '✗') : String(row[col])}
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        ) : (
                                            <div className="py-12 flex flex-col items-center justify-center text-gray-400">
                                                <Database className="w-8 h-8 opacity-20 mb-2" />
                                                <p className="text-sm">点击上方「去查询」按钮预览数据列表</p>
                                            </div>
                                        )}
                                    </div>
                                    {previewTableData?.rows && previewTableData.rows.length > 0 && (
                                        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100">
                                            <div className="text-xs text-gray-500">
                                                共 {previewTableData.rows.length} 条 · 第 {previewPage} / {Math.max(1, Math.ceil(previewTableData.rows.length / previewPageSize))} 页
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-gray-400 whitespace-nowrap">每页</span>
                                                    <select
                                                        value={previewPageSize}
                                                        onChange={(e) => {
                                                            const next = Number(e.target.value);
                                                            setPreviewPageSize(next);
                                                            setPreviewPage(1);
                                                        }}
                                                        className="border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none bg-white"
                                                    >
                                                        {previewPageSizeOptions.map(s => (
                                                            <option key={s} value={s}>{s}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <button
                                                    disabled={previewPage <= 1}
                                                    onClick={() => setPreviewPage(p => Math.max(1, p - 1))}
                                                    className={`px-3 py-1.5 text-xs rounded-lg border transition ${
                                                        previewPage <= 1 ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100'
                                                    }`}
                                                >
                                                    上一页
                                                </button>
                                                <button
                                                    disabled={
                                                        previewPage >= Math.max(1, Math.ceil(previewTableData.rows.length / previewPageSize))
                                                    }
                                                    onClick={() =>
                                                        setPreviewPage(p =>
                                                            Math.min(
                                                                Math.max(1, Math.ceil(previewTableData.rows.length / previewPageSize)),
                                                                p + 1,
                                                            )
                                                        )
                                                    }
                                                    className={`px-3 py-1.5 text-xs rounded-lg border transition ${
                                                        previewPage >= Math.max(1, Math.ceil(previewTableData.rows.length / previewPageSize))
                                                            ? 'text-gray-300 bg-gray-50 cursor-not-allowed'
                                                            : 'hover:bg-gray-100'
                                                    }`}
                                                >
                                                    下一页
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── 数据详情全屏页面 ── */}
                {indicatorView === 'detail' && previewTableData && (() => {
                    // 生成完整数据
                    const fullData = generatePreviewTableData(currentMetric.sql || '', transactions, users[0]?.id || 'u1');
                    return (
                        <div className="fixed inset-0 z-50 bg-gray-50 flex flex-col animate-fade-in overflow-hidden">
                            <div className="bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center shadow-sm flex-shrink-0 z-10">
                                <div className="flex items-center gap-4">
                                    <button onClick={() => handleGoEditor()} className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors">
                                        <ArrowLeft className="w-5 h-5" />
                                    </button>
                                    <div>
                                        <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                                            <Table2 className="w-5 h-5 text-emerald-600" />
                                            数据详情
                                        </h2>
                                        <p className="text-xs text-gray-500 mt-1">
                                            {currentMetric.name || '未命名指标'} — 完整查询结果（{fullData.rows.length} 条记录）
                                        </p>
                                    </div>
                                </div>
                                <button onClick={() => handleGoEditor()} className="px-5 py-2 hover:bg-gray-200 rounded-xl text-sm font-medium text-gray-700 transition">
                                    返回编辑
                                </button>
                            </div>
                            <div className="flex-1 overflow-auto p-6">
                                <div className="max-w-7xl mx-auto bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-gray-50/95 border-b border-gray-200 sticky top-0 z-10">
                                            <tr>
                                                <th className="px-4 py-3 text-xs font-bold text-gray-500 w-12">#</th>
                                                {fullData.columns.map(col => (
                                                    <th key={col} className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">{col}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {fullData.rows.map((row, i) => (
                                                <tr key={i} className="hover:bg-indigo-50/30 transition-colors">
                                                    <td className="px-4 py-2.5 text-xs text-gray-400 font-mono">{i + 1}</td>
                                                    {fullData.columns.map(col => (
                                                        <td key={col} className="px-4 py-2.5 text-xs text-gray-700 font-mono">
                                                            {typeof row[col] === 'boolean' ? (row[col] ? '✓' : '✗') : String(row[col])}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    );
                })()}

                {isQualitativeBatchOpen && (
                    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
                        <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
                            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                                <div>
                                    <h3 className="text-xl font-black text-gray-900">
                                        {editingQualitativeMetricId ? '编辑定性指标' : '批量创建定性指标'}
                                    </h3>
                                    <p className="mt-1 text-sm text-gray-500">在这个界面里一次配置多个定性指标，按总分制和时间范围统一创建。</p>
                                </div>
                                <button onClick={handleCloseQualitativeBatch} className="rounded-xl p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600">
                                    <X className="h-5 w-5" />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto bg-gray-50 px-6 py-6">
                                <div className="space-y-4">
                                    {qualitativeBatchItems.map((item, index) => (
                                        <div key={item.id} className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
                                            <div className="mb-4 flex items-center justify-between">
                                                <div className="text-sm font-bold text-emerald-700">定性指标 {index + 1}</div>
                                                <button
                                                    type="button"
                                                    onClick={() => removeQualitativeBatchItem(item.id)}
                                                    disabled={qualitativeBatchItems.length <= 1}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-500 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                    删除
                                                </button>
                                            </div>
                                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                                                <div>
                                                    <label className="mb-1.5 block text-xs font-bold text-gray-500">指标名 <span className="text-red-400">*</span></label>
                                                    <input
                                                        value={item.name}
                                                        onChange={e => updateQualitativeBatchItem(item.id, { name: e.target.value })}
                                                        className="w-full rounded-xl border border-gray-200 p-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                                        placeholder="例如：服务态度评价"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-1.5 block text-xs font-bold text-gray-500">变量名 <span className="text-red-400">*</span></label>
                                                    <input
                                                        value={item.variableName}
                                                        onChange={e => updateQualitativeBatchItem(item.id, { variableName: e.target.value })}
                                                        className="w-full rounded-xl border border-gray-200 p-2.5 text-sm font-mono outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                                        placeholder="例如：service_attitude"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-1.5 block text-xs font-bold text-gray-500">开始月份 <span className="text-red-400">*</span></label>
                                                    <input
                                                        type="month"
                                                        value={item.startMonth}
                                                        onChange={e => updateQualitativeBatchItem(item.id, { startMonth: e.target.value })}
                                                        className="w-full rounded-xl border border-gray-200 p-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-1.5 block text-xs font-bold text-gray-500">结束月份 <span className="text-red-400">*</span></label>
                                                    <input
                                                        type="month"
                                                        value={item.endMonth}
                                                        onChange={e => updateQualitativeBatchItem(item.id, { endMonth: e.target.value })}
                                                        className="w-full rounded-xl border border-gray-200 p-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-1.5 block text-xs font-bold text-gray-500">总分 <span className="text-red-400">*</span></label>
                                                    <input
                                                        type="number"
                                                        min={1}
                                                        value={item.totalScore}
                                                        onChange={e => updateQualitativeBatchItem(item.id, { totalScore: Number(e.target.value || 0) })}
                                                        className="w-full rounded-xl border border-gray-200 p-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                                        placeholder="100"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-1.5 block text-xs font-bold text-gray-500">所属分类</label>
                                                    <select
                                                        value={item.category || ''}
                                                        onChange={e => updateQualitativeBatchItem(item.id, { category: e.target.value })}
                                                        className="w-full rounded-xl border border-gray-200 p-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 bg-white"
                                                    >
                                                        <option value="">未分类</option>
                                                        {metricCategories.map(cat => (
                                                            <option key={cat} value={cat}>{cat}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div className="md:col-span-2 xl:col-span-2">
                                                    <label className="mb-1.5 block text-xs font-bold text-gray-500">描述</label>
                                                    <textarea
                                                        value={item.description}
                                                        onChange={e => updateQualitativeBatchItem(item.id, { description: e.target.value })}
                                                        rows={3}
                                                        className="w-full rounded-xl border border-gray-200 p-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                                        placeholder="描述该定性指标的评价内容与适用范围"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                {!editingQualitativeMetricId && (
                                    <button
                                        type="button"
                                        onClick={addQualitativeBatchItem}
                                        className="mt-4 inline-flex items-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-white px-4 py-2 text-sm font-bold text-emerald-700 transition hover:bg-emerald-50"
                                    >
                                        <Plus className="h-4 w-4" />
                                        添加一个定性指标
                                    </button>
                                )}
                            </div>

                            <div className="flex items-center justify-between border-t border-gray-100 bg-white px-6 py-4">
                                <div className="text-sm text-gray-500">
                                    {editingQualitativeMetricId ? '当前为单条编辑模式。' : `本次将创建 ${qualitativeBatchItems.length} 条定性指标。`}
                                </div>
                                <div className="flex items-center gap-3">
                                    <button onClick={handleCloseQualitativeBatch} className="rounded-xl px-5 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-100">
                                        取消
                                    </button>
                                    <button
                                        onClick={handleSaveQualitativeBatch}
                                        disabled={isLoading}
                                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        <CheckCircle2 className="h-4 w-4" />
                                        {editingQualitativeMetricId ? '保存定性指标' : '批量创建'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── 数据库配置管理 Modal ── */}
                {isConfiguringDB && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
                        <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                            {/* Header */}
                            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50 flex-shrink-0">
                                <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                                    <Database className="w-5 h-5 text-indigo-600" />
                                    {dbViewMode === 'list' && '数据库连接管理'}
                                    {dbViewMode === 'create' && '新建数据库连接'}
                                    {dbViewMode === 'edit' && '编辑数据库连接'}
                                </h3>
                                <button onClick={() => { setIsConfiguringDB(false); setDbViewMode('list'); setEditingDbConfig(null); }} className="p-2 hover:bg-gray-200 rounded-full text-gray-400">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Content */}
                            <div className="flex-1 overflow-y-auto p-6">
                                {dbViewMode === 'list' && (
                                    <div className="space-y-4">
                                        {/* 新建按钮 */}
                                        <button
                                            onClick={() => {
                                                setEditingDbConfig({
                                                    type: 'MySQL',
                                                    host: '',
                                                    port: 3306,
                                                    database: '',
                                                    schema: '',
                                                    username: '',
                                                    password: '',
                                                    description: '',
                                                });
                                                setEditingDbConfigOriginal('');
                                                setDbViewMode('create');
                                                setDbStatus('idle');
                                            }}
                                            className="w-full py-3 border-2 border-dashed border-gray-300 rounded-xl hover:border-indigo-500 hover:bg-indigo-50 transition flex items-center justify-center gap-2"
                                        >
                                            <Plus className="w-4 h-4" />
                                            <span className="text-sm font-bold text-gray-600">新建数据库连接</span>
                                        </button>

                                        {/* 配置列表 */}
                                        {dbConfigList.map(config => (
                                            <div key={config.id} className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                                                <div className="flex justify-between items-start mb-2">
                                                    <div className="flex-1">
                                                        <h4 className="font-bold text-gray-900 text-sm">
                                                            {config.description || `${config.type}://${config.host}:${config.port}/${config.database}`}
                                                        </h4>
                                                        <p className="text-xs text-gray-500 mt-1 font-mono">
                                                            {config.username}@{config.host}:{config.port}/{config.database}
                                                            {config.schema && config.type === 'PostgreSQL' && ` [schema: ${config.schema}]`}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            onClick={() => handleTestListConfig(config.id)}
                                                            disabled={dbStatus === 'testing'}
                                                            className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-500 transition"
                                                            title="测试连接"
                                                        >
                                                            {dbStatus === 'testing' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                                                        </button>
                                                        <button
                                                            onClick={async () => {
                                                                const res = await getDatabaseConfigById(config.id);
                                                                const cfg = res.data.data;
                                                                setEditingDbConfig(cfg);
                                                                setEditingDbConfigOriginal(JSON.stringify(cfg));
                                                                setDbViewMode('edit');
                                                                setDbStatus('idle');
                                                            }}
                                                            className="p-1.5 rounded-lg hover:bg-indigo-100 text-indigo-600 transition"
                                                            title="编辑"
                                                        >
                                                            <Edit className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteDbConfig(config.id)}
                                                            className="p-1.5 rounded-lg hover:bg-red-100 text-red-500 transition"
                                                            title="删除"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                                {config.created_at && (
                                                    <p className="text-[10px] text-gray-400">
                                                        创建于 {new Date(config.created_at).toLocaleString('zh-CN')}
                                                        {config.created_by && ` · 由 ${config.created_by} 创建`}
                                                    </p>
                                                )}
                                            </div>
                                        ))}

                                        {dbConfigList.length === 0 && (
                                            <div className="text-center py-8 text-gray-400">
                                                <Server className="w-12 h-12 mx-auto mb-2 opacity-20" />
                                                <p className="text-sm">暂无数据库连接</p>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {(dbViewMode === 'create' || dbViewMode === 'edit') && (
                                    <div className="space-y-4">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block">描述名称</label>
                                                <input
                                                    value={editingDbConfig?.description || ''}
                                                    onChange={e => { setEditingDbConfig(prev => ({ ...prev!, description: e.target.value })); setDbStatus('idle'); }}
                                                    placeholder="如：生产环境StarRocks"
                                                    className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block">数据库类型</label>
                                                <select
                                                    value={editingDbConfig?.type || 'MySQL'}
                                                    onChange={e => { setEditingDbConfig(prev => ({ ...prev!, type: e.target.value as any })); setDbStatus('idle'); }}
                                                    className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 bg-white transition"
                                                >
                                                    <option value="MySQL">MySQL</option>
                                                    <option value="PostgreSQL">PostgreSQL</option>
                                                    <option value="StarRocks">StarRocks</option>
                                                </select>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block">Host</label>
                                                <input
                                                    value={editingDbConfig?.host || ''}
                                                    onChange={e => { setEditingDbConfig(prev => ({ ...prev!, host: e.target.value })); setDbStatus('idle'); }}
                                                    placeholder="localhost 或 IP 地址"
                                                    className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 font-mono transition"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block">Port</label>
                                                <input
                                                    type="number"
                                                    value={editingDbConfig?.port || 3306}
                                                    onChange={e => { setEditingDbConfig(prev => ({ ...prev!, port: parseInt(e.target.value) || 0 })); setDbStatus('idle'); }}
                                                    className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 font-mono transition"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1.5 block">Database Name</label>
                                            <input
                                                value={editingDbConfig?.database || ''}
                                                onChange={e => { setEditingDbConfig(prev => ({ ...prev!, database: e.target.value })); setDbStatus('idle'); }}
                                                placeholder={editingDbConfig?.type === 'PostgreSQL' ? "数据库名（如：postgres）" : "数据库名称"}
                                                className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 font-mono transition"
                                            />
                                        </div>

                                        {/* PostgreSQL Schema 字段 */}
                                        {editingDbConfig?.type === 'PostgreSQL' && (
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block">Schema（可选）</label>
                                                <input
                                                    value={editingDbConfig?.schema || ''}
                                                    onChange={e => { setEditingDbConfig(prev => ({ ...prev!, schema: e.target.value })); setDbStatus('idle'); }}
                                                    placeholder="PostgreSQL schema，如：PMS、public"
                                                    className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 font-mono transition"
                                                />
                                                <p className="text-[10px] text-gray-400 mt-1">如果表在特定 schema 下，请填写</p>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block">Username</label>
                                                <input
                                                    value={editingDbConfig?.username || ''}
                                                    onChange={e => { setEditingDbConfig(prev => ({ ...prev!, username: e.target.value })); setDbStatus('idle'); }}
                                                    placeholder="用户名"
                                                    className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block">Password</label>
                                                <input
                                                    type="password"
                                                    value={editingDbConfig?.password || ''}
                                                    onChange={e => { setEditingDbConfig(prev => ({ ...prev!, password: e.target.value })); setDbStatus('idle'); }}
                                                    onCopy={e => dbViewMode === 'edit' && e.preventDefault()}
                                                    onCut={e => dbViewMode === 'edit' && e.preventDefault()}
                                                    placeholder={dbViewMode === 'edit' ? '留空表示不修改密码；否则为已存密文' : '密码'}
                                                    className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                                                />
                                            </div>
                                        </div>

                                        {/* 测试连接状态提示 */}
                                        {dbStatus === 'testing' && (
                                            <div className="flex items-center gap-2 text-xs text-indigo-600 bg-indigo-50 rounded-lg p-3">
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                                <span>正在测试连接...</span>
                                            </div>
                                        )}
                                        {dbStatus === 'success' && (
                                            <div className="flex items-center gap-2 text-xs text-green-600 bg-green-50 rounded-lg p-3">
                                                <CheckCircle2 className="w-4 h-4" />
                                                <span>连接测试成功！</span>
                                            </div>
                                        )}
                                        {dbStatus === 'error' && (
                                            <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 rounded-lg p-3">
                                                <AlertCircle className="w-4 h-4" />
                                                <span>连接测试失败，请检查配置</span>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Footer */}
                            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-between items-center flex-shrink-0">
                                {dbViewMode === 'list' ? (
                                    <div className="text-xs text-gray-400">
                                        已配置 {dbConfigList.length} 个数据库连接
                                    </div>
                                ) : (
                                    <>
                                        <button
                                            onClick={testDbConnection}
                                            disabled={dbStatus === 'testing' || !editingDbConfig?.host}
                                            className="text-indigo-600 text-sm font-bold hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            测试连接
                                        </button>
                                        <div className="flex gap-3">
                                            <button
                                                onClick={() => {
                                                    setDbViewMode('list');
                                                    setEditingDbConfig(null);
                                                    setDbStatus('idle');
                                                }}
                                                className="px-4 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium transition"
                                            >
                                                {dbViewMode === 'create' ? '取消' : '返回'}
                                            </button>
                                            <button
                                                onClick={saveDbConfig}
                                                disabled={isLoading || dbStatus === 'testing' || !editingDbConfig?.host || !editingDbConfig?.database || !editingDbConfig?.username || (dbViewMode === 'create' && !editingDbConfig?.password) || (dbViewMode === 'create' ? dbStatus !== 'success' : (JSON.stringify(editingDbConfig) !== editingDbConfigOriginal && dbStatus !== 'success'))}
                                                className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold shadow-sm hover:bg-indigo-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                            >
                                                {dbViewMode === 'create' ? '创建连接' : '保存修改'}
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>
            <ConfirmDialog {...dialogProps} />
            <CrossPeriodCopySqlMetricsModal
                isOpen={isCopyModalOpen}
                onClose={() => setIsCopyModalOpen(false)}
                targetMonth={metricCreatedMonth}
                sourceDepartment={workspaceDepartment || ''}
                departments={deptList}
                categories={metricCategories}
                onCopy={async (req) => {
                    setApiError(null);
                    const res = await copyMetricsToPeriod(req);
                    const d = res.data.data;
                    if (d) {
                        // 复制完成后刷新当前部门列表
                        setMetricListNonce(n => n + 1);
                        alert(
                            `复制完成：创建 ${d.created}，跳过 ${d.skipped}，失败 ${d.failed.length}（源匹配 ${d.source_count}）`
                        );
                    }
                    return d;
                }}
            />

            {/* 全局加载遮罩 */}
            {isLoading && (
                <div className="fixed inset-0 z-[200] bg-black/30 backdrop-blur-sm flex items-center justify-center">
                    <div className="bg-white rounded-2xl p-6 shadow-2xl flex flex-col items-center gap-3">
                        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
                        <p className="text-sm font-medium text-gray-700">处理中...</p>
                    </div>
                </div>
            )}

            {/* API 错误提示 */}
            {apiError && (
                <div className="fixed bottom-4 right-4 z-[200] bg-red-50 border border-red-200 rounded-xl p-4 shadow-lg max-w-md animate-slide-up">
                    <div className="flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                        <div className="flex-1">
                            <p className="text-sm font-medium text-red-800">操作失败</p>
                            <p className="text-xs text-red-600 mt-1">{apiError}</p>
                        </div>
                        <button onClick={() => setApiError(null)} className="text-red-400 hover:text-red-600">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}
        </>
    );
};
