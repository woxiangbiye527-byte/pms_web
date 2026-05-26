import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
    Plus, Search, Award, Hash, Clock, CheckCircle2, Save, Trash2, ArrowLeft, Send, Settings, User as UserIcon, Bell, Box, Star, Columns, LayoutGrid, Tag, FolderPlus, PackagePlus, AlertCircle, Wand2, Variable, X, Gift, ChevronRight, Filter, Upload, Download, Edit2, XCircle
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useAppContext } from '@/store/appStore';
import { ConfigItem, RoleType, MetricSource, ProductType, ActivityDefinition, ActivityColumnDef } from '@/types';
import { PRODUCTS } from '@/constants';
import { CommissionConfigView } from './CommissionConfigView';
import { SalesProductConfigView } from './SalesProductConfigView';
import { DynamicFormTemplateManager } from './DynamicFormTemplateManager';
import { TargetConfigView } from './TargetConfigView';
import { TargetEntryView } from './TargetEntryView';
import { ExcelImportModal } from '@/components/upload/ExcelImportModal';
import { ConfirmDialog, useConfirmDialog } from '@/components/modal/ConfirmDialog';
import { showRuleEngineNotice } from '@/components/modal/ruleEngineNotice';
import { getStaff, getDepartments, type BackendStaff } from '@/api/staffApi';
import { createScoreBase, deleteScoreBase, getScoreBases, updateScoreBase, type BackendScoreBase } from '@/api/scoreBaseApi';
import { getTargets, createTarget, type BackendTarget } from '@/api/targetApi';
import { DepartmentLanding, type SyncSourceItem } from '@/components/department/DepartmentLanding';
import { MonthDimensionPicker } from '@/components/month-dimension/MonthDimensionPicker';
import { currentMonthInShanghai, extractMonthValue, normalizeMonthValue } from '@/services/periodDimension';
import { ensureProcessRuntime, getExecutionGuard, getRuntimeUserId, upsertTaskStatuses } from '@/services/processRuntime';
import { clearPendingScoreDetails, clearPendingScoreDetailsByUsers, confirmPendingScoreDetails, getScoreDetails, importScoreDetails, updateScoreDetail, type ImportScoreDetailsResponse, type ScoreDetailItem } from '@/api/scoreDetailApi';
import { loadMinimaxConfig, saveMinimaxConfig, testBackendConnection, testMinimaxConnection } from '@/services/aiRuleAssistant';
import type { MinimaxConfig } from '@/types/aiRuleAssistant';
import { message } from 'antd';

interface SystemConfigViewProps {
    subTab: 'target' | 'score' | 'commission' | 'activity' | 'constant';
}

/** 鎷夊彇鏌愰儴闂ㄤ笅鍏ㄩ儴 score_base锛堝悗绔崟椤垫渶澶?200 鏉★級 */
async function fetchAllScoreBasesForDepartment(department: string): Promise<BackendScoreBase[]> {
    const dept = String(department || '').trim();
    if (!dept) return [];
    const all: BackendScoreBase[] = [];
    let page = 1;
    const pageSize = 200;
    // eslint-disable-next-line no-constant-condition
    while (true) {
        const res = await getScoreBases({ department: dept, page, page_size: pageSize });
        const payload = res.data.data;
        const items = payload?.items ?? [];
        all.push(...items);
        const total = Number(payload?.total ?? 0);
        if (items.length === 0 || all.length >= total) break;
        page += 1;
    }
    return all;
}

export const SystemConfigView: React.FC<SystemConfigViewProps> = ({ subTab }) => {
    const { systemConfigs, setSystemConfigs, metrics, users, activityDefs, setActivityDefs, targetDefinitions, setTargetDefinitions, calculationScope, setCalculationScope, processes, processInstances, setProcessInstances } = useAppContext();
    const { showConfirm, dialogProps } = useConfirmDialog();
    const [isAdding, setIsAdding] = useState(false);
    const [staffList, setStaffList] = useState<BackendStaff[]>([]);
    const [showTemplateManager, setShowTemplateManager] = useState(false);

    const [targetSubTab, setTargetSubTab] = useState<'CONFIG' | 'ENTRY' | 'SALES_PRODUCT'>('CONFIG');
    const [targetInitialProjectId, setTargetInitialProjectId] = useState<string | null>(null);
    /** 鐩爣 / 璇勫垎妯″潡锛氬厛閫夐儴闂紙涓?staff.department / 鍚庣 department 鍙傛暟涓€鑷达級 */
    const [targetWorkspaceDept, setTargetWorkspaceDept] = useState<string | null>(null);
    const [scoreWorkspaceDept, setScoreWorkspaceDept] = useState<string | null>(null);
    const [landingDepartments, setLandingDepartments] = useState<string[]>([]);
    const [landingLoading, setLandingLoading] = useState(false);
    const [landingError, setLandingError] = useState<string | null>(null);
    const [landingCounts, setLandingCounts] = useState<Record<string, number>>({});
    const [landingRefreshVersion, setLandingRefreshVersion] = useState(0);

    // 鈹€鈹€ 鍚屾澶嶇敤锛氭簮鍐呭鍒楄〃 鈹€鈹€
    const [allTargetsForSync, setAllTargetsForSync] = useState<BackendTarget[]>([]);
    const [allScoreBasesForSync, setAllScoreBasesForSync] = useState<BackendScoreBase[]>([]);
    const [syncSourceLoading, setSyncSourceLoading] = useState(false);

    const excelFileRef = useRef<HTMLInputElement>(null);
    const [excelToast, setExcelToast] = useState<string | null>(null);
    const [showImportScore, setShowImportScore] = useState(false);
    const [scoreDetailRows, setScoreDetailRows] = useState<ScoreDetailItem[]>([]);
    const [scoreDetailAllRows, setScoreDetailAllRows] = useState<ScoreDetailItem[]>([]);
    const [selectedScoreDetailIds, setSelectedScoreDetailIds] = useState<Set<number>>(new Set());
    // 璇勫垎璇︽儏鍒楄〃鍒嗛〉
    const [scoreDetailPage, setScoreDetailPage] = useState(1);
    const [scoreDetailPageSize, setScoreDetailPageSize] = useState(20);
    const [scoreDetailTotal, setScoreDetailTotal] = useState(0);
    const [isLoadingScoreDetails, setIsLoadingScoreDetails] = useState(false);
    const scoreDetailPageSizeOptions = [5, 10, 20, 50];
    // 璇勫垎璇︽儏骞存湀绛涢€?    const [scoreDetailYearMonth, setScoreDetailYearMonth] = useState('');
    // 璇勫垎璇︽儏缂栬緫鐘舵€?    const [editingDetailId, setEditingDetailId] = useState<number | null>(null);
    const [editingScoreValue, setEditingScoreValue] = useState<number | null>(null);
    const [editingGrade, setEditingGrade] = useState('');
    const [scoreDetailDrafts, setScoreDetailDrafts] = useState<Record<number, { scoreValue: number | null; grade: string }>>({});
    const [isSavingDetail, setIsSavingDetail] = useState(false);
    const [editingLocalUserId, setEditingLocalUserId] = useState<string | null>(null);
    const [editingLocalScoreValue, setEditingLocalScoreValue] = useState<number | null>(null);
    const [editingLocalGrade, setEditingLocalGrade] = useState('');

    const selectedScoreDetailRows = useMemo(
        () => scoreDetailRows.filter(row => selectedScoreDetailIds.has(Number(row.id))),
        [scoreDetailRows, selectedScoreDetailIds],
    );
    const pageScoreDetailIds = useMemo(
        () => scoreDetailRows.map(row => Number(row.id)).filter(Number.isFinite),
        [scoreDetailRows],
    );
    const isAllPageScoreDetailsSelected = pageScoreDetailIds.length > 0 && pageScoreDetailIds.every(id => selectedScoreDetailIds.has(id));

    // Excel import handler (shared between both target sub-tabs)
    const handleTargetExcelImport = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const text = ev.target?.result as string;
                const lines = text.split(/\r?\n/).filter(l => l.trim());
                if (lines.length < 2) { setExcelToast('至少需要标题行和数据行'); return; }
                const headers = lines[0].split(',').map(h => h.trim());
                const nameIdx = headers.findIndex(h => /名称|name/i.test(h));
                const unitIdx = headers.findIndex(h => /单位|unit/i.test(h));
                const descIdx = headers.findIndex(h => /描述|desc/i.test(h));
                const periodIdx = headers.findIndex(h => /周期|period|开始/i.test(h));
                const periodEndIdx = headers.findIndex(h => /结束|end/i.test(h));
                if (nameIdx < 0) { setExcelToast('未找到“名称”列'); return; }
                const newDefs: any[] = [];
                for (let i = 1; i < lines.length; i++) {
                    const cells = lines[i].split(',').map(c => c.trim());
                    const name = cells[nameIdx];
                    if (!name) continue;
                    newDefs.push({
                        id: `td_${Date.now()}_${i}`,
                        name,
                        description: descIdx >= 0 ? (cells[descIdx] || '') : '',
                        unit: unitIdx >= 0 ? (cells[unitIdx] || '元') : '元',
                        period: periodIdx >= 0 ? (cells[periodIdx] || '') : '',
                        periodEnd: periodEndIdx >= 0 ? (cells[periodEndIdx] || '') : '',
                        distributionStatus: 'draft' as const,
                        createdBy: '系统管理员',
                        createdAt: new Date().toISOString(),
                        variableKey: name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_').toUpperCase(),
                    });
                }
                if (newDefs.length === 0) { setExcelToast('未解析到有效数据'); return; }
                setTargetDefinitions((prev: any[]) => [...prev, ...newDefs]);
                setExcelToast('成功导入 ' + newDefs.length + ' 条目标');
            } catch {
                setExcelToast('鏂囦欢瑙ｆ瀽澶辫触');
            }
        };
        reader.readAsText(file);
        e.target.value = '';
        setTimeout(() => setExcelToast(null), 3000);
    };

    // --- Common State ---
    // 鐩爣鍒楄〃/閰嶇疆榛樿缁存姢鏈堜唤锛涚洰鏍囦换鍔″綍鍏ラ〉浼氬湪椤甸潰鍐呮彁渚涚嫭绔嬬殑骞翠唤/鏈堜唤绛涢€夈€?    const [targetPeriod, setTargetPeriod] = useState(() => currentMonthInShanghai());
    const targetableMetrics = useMemo(() => metrics.filter(m => m.sourceType === MetricSource.L1_SQL || m.sourceType === MetricSource.L3_DERIVED), [metrics]);
    const departments = useMemo(() => Array.from(new Set(users.map(u => u.departmentId))), [users]);

    // staff
    useEffect(() => {
        (async () => {
            try {
                const res = await getStaff();
                setStaffList(res.data.data || []);
            } catch {
                setStaffList([]);
            }
        })();
    }, []);

    useEffect(() => {
        setTargetWorkspaceDept(null);
        setScoreWorkspaceDept(null);
        setTargetInitialProjectId(null);
    }, [subTab, landingRefreshVersion]);

    useEffect(() => {
        const hash = window.location.hash.replace(/^#/, '');
        const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
        if (!query) return;
        const params = new URLSearchParams(query);
        const tab = params.get('tab');
        const department = params.get('department');
        const period = normalizeMonthValue(params.get('period') || '') || params.get('period') || '';
        const projectId = params.get('projectId');

        if (subTab === 'target') {
            if (tab === 'entry') setTargetSubTab('ENTRY');
            if (tab === 'config') setTargetSubTab('CONFIG');
            if (department) setTargetWorkspaceDept(department);
            if (period) setTargetPeriod(period);
            if (projectId) setTargetInitialProjectId(projectId);
        }
        if (subTab === 'score') {
            if (department) setScoreWorkspaceDept(department);
            if (period) {
                setTargetPeriod(period);
                setScoreDetailYearMonth(period);
            }
        }
    }, [subTab]);

    // 鐩爣 / 璇勫垎閮ㄩ棬棣栭〉锛欸ET /staff/get_department + 鍚勬ā鍧?total 浣滀负鍗＄墖瑙掓爣
    // Department landing pages share the same department source as indicator.
    useEffect(() => {
        if (subTab !== 'target' && subTab !== 'score') return;
        let cancelled = false;

        const loadLandingData = async () => {
            setLandingLoading(true);
            setLandingError(null);
            try {
                const deptRes = await getDepartments();
                const depts = (deptRes.data.data ?? []).map(d => String(d).trim()).filter(Boolean);
                if (cancelled) return;
                setLandingDepartments(depts);

                const counts: Record<string, number> = {};
                await Promise.all(depts.map(async (department) => {
                    try {
                        const res = subTab === 'target'
                            ? await getTargets({ department, page: 1, page_size: 1 })
                            : await getScoreBases({ department, page: 1, page_size: 1 });
                        counts[department] = Number(res.data.data?.total ?? 0);
                    } catch {
                        counts[department] = 0;
                    }
                }));

                if (cancelled) return;
                setLandingCounts(counts);
            } catch (e: any) {
                if (!cancelled) {
                    setLandingDepartments([]);
                    setLandingCounts({});
                    setLandingError(e?.response?.data?.message || e?.message || 'Failed to load departments');
                }
            } finally {
                if (!cancelled) setLandingLoading(false);
            }
        };

        void loadLandingData();

        return () => {
            cancelled = true;
        };
    }, [subTab]);

    // 鈹€鈹€ 鍚屾澶嶇敤锛氬墠绔复鏃跺瓨鍌?+ 绀轰緥鏁版嵁锛堜笉璋冪敤鍚庣 API锛夆攢鈹€
    // 示例目标数据
    const targetSyncSourceItems: SyncSourceItem[] = useMemo(() => {
        // 如果后端已拉取到数据，则使用后端数据；否则展示 2 条示例
        if (allTargetsForSync.length > 0) {
            return allTargetsForSync.map(t => ({
                id: t.id,
                name: t.name,
                description: (t.department || '未知部门') + ' · ' + (t.variable_key || '') + ' · ' + (t.unit || ''),
            }));
        }
        return [
            { id: 'demo_target_1', name: '月度销售额目标', description: '商业业务部 · monthly_sales · 万元' },
            { id: 'demo_target_2', name: '客户满意度目标', description: '客服中心 · customer_satisfaction · 分' },
        ];
    }, [allTargetsForSync]);

    // 示例评分项目数据
    const scoreSyncSourceItems: SyncSourceItem[] = useMemo(() => {
        if (allScoreBasesForSync.length > 0) {
            return allScoreBasesForSync.map(s => ({
                id: s.id,
                name: s.name,
                description: (s.department || '未知部门') + ' · ' + (s.variable_key || '') + ' · ' + (s.score_type === 'GRADE' ? '等级制' : '分数制'),
            }));
        }
        return [
            { id: 'demo_score_1', name: '工作态度评分', description: '人力资源部 · work_attitude · 分数制' },
            { id: 'demo_score_2', name: '团队协作评分', description: '运营管理部 · teamwork_grade · 等级制' },
        ];
    }, [allScoreBasesForSync]);
    // 前端演示模式：不调用后端 API 加载同步源，直接使用示例数据

    // 同步复用确认：前端临时存储（不调用后端创建 API）
    const handleSyncTargets = async (targetDepts: string[], selectedIds: (number | string)[]) => {
        const sourceItems = targetSyncSourceItems.filter(t => selectedIds.includes(t.id));
        if (sourceItems.length === 0) throw new Error('未找到选中的目标');
        // 前端临时存储：将选中内容记录到 sessionStorage
        const syncRecord = {
            type: 'target',
            timestamp: new Date().toISOString(),
            targetDepartments: targetDepts,
            items: sourceItems,
        };
        const existingRecords = JSON.parse(sessionStorage.getItem('pms_sync_records') || '[]');
        existingRecords.push(syncRecord);
        sessionStorage.setItem('pms_sync_records', JSON.stringify(existingRecords));
        alert('同步完成：成功将 ' + sourceItems.length + ' 个目标同步到 ' + targetDepts.length + ' 个部门（数据已存储到前端临时存储）');
    };

    const handleSyncScoreBases = async (targetDepts: string[], selectedIds: (number | string)[]) => {
        const sourceItems = scoreSyncSourceItems.filter(s => selectedIds.includes(s.id));
        if (sourceItems.length === 0) throw new Error('未找到选中的评分项目');
        // 前端临时存储
        const syncRecord = {
            type: 'score',
            timestamp: new Date().toISOString(),
            targetDepartments: targetDepts,
            items: sourceItems,
        };
        const existingRecords = JSON.parse(sessionStorage.getItem('pms_sync_records') || '[]');
        existingRecords.push(syncRecord);
        sessionStorage.setItem('pms_sync_records', JSON.stringify(existingRecords));
        alert('同步完成：成功将 ' + sourceItems.length + ' 个评分项目同步到 ' + targetDepts.length + ' 个部门（数据已存储到前端临时存储）');
    };


    // 评分申请：score_project / 人员 score 行以当前所选部门的 score_base 为权威来源，进入模块或切换部门/月份时全量同步（删除 DB 后不再被本地缓存“复活”）
    useEffect(() => {
        if (subTab !== 'score' || !scoreWorkspaceDept) return;
        let cancelled = false;
        (async () => {
            try {
                const bases = await fetchAllScoreBasesForDepartment(scoreWorkspaceDept);
                if (cancelled) return;
                setSystemConfigs(prev => {
                    const others = prev.filter(c => c.type !== 'score_project' && c.type !== 'score');
                    const names = new Set(bases.map(b => b.name));
                    const keptScores = prev.filter(
                        c => c.type === 'score' && names.has(String(c.extraParams?.configName || '')),
                    );
                    const metas: ConfigItem[] = bases.map(b => ({
                        id: `score_proj_base_${b.id}`,
                        metricId: `score_project_base_${b.id}`,
                        period: targetPeriod,
                        value: 0,
                        max: (b.max_score ?? 100) as number,
                        type: 'score_project',
                        status: (b.status?.toLowerCase?.() === 'active' ? 'approved' : 'pending') as any,
                        extraParams: {
                            baseId: b.id,
                            configName: b.name,
                            description: b.description,
                            scoreType: (b.score_type === 'GRADE' ? 'GRADE' : 'NUMERIC'),
                            variableKey: b.variable_key,
                            department: b.department,
                            maxScore: b.max_score,
                            scorePeriodStart: extractMonthValue(b.period_start) || normalizeMonthValue(String(b.period_start || '').slice(0, 7)),
                            scorePeriodEnd: extractMonthValue(b.period_end) || normalizeMonthValue(String(b.period_end || '').slice(0, 7)),
                        },
                    }));
                    return [...others, ...metas, ...keptScores];
                });
            } catch {
                // ignore
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [subTab, scoreWorkspaceDept, targetPeriod]);

    // --- Score Application State ---
    const [isAddingScoreApp, setIsAddingScoreApp] = useState(false);
    const [scoreName, setScoreName] = useState('');
    const [scoreDesc, setScoreDesc] = useState(''); // New field
    const [scoreVarKey, setScoreVarKey] = useState(''); // Variable key
    const [scoreMax, setScoreMax] = useState<string>('100');
    const [scoreType, setScoreType] = useState<'NUMERIC' | 'GRADE'>('NUMERIC');
    const [scorePeriodStart, setScorePeriodStart] = useState('');
    const [scorePeriodEnd, setScorePeriodEnd] = useState('');
    const normalizeScoreMaxInput = (raw: string) => {
        const digitsOnly = raw.replace(/\D/g, '');
        if (!digitsOnly) return '';
        return digitsOnly.replace(/^0+(?=\d)/, '');
    };

    // Project Detail Navigation
    const [viewingProjectName, setViewingProjectName] = useState<string | null>(null);
    const [isEditingScoreProject, setIsEditingScoreProject] = useState(false);
    const [selectedProjectNames, setSelectedProjectNames] = useState<string[]>([]);
    const [tempScores, setTempScores] = useState<Record<string, { value: number, grade: string }>>({});

    // Batch selection state
    const [scoreFilterDept, setScoreFilterDept] = useState('');
    const [scoreFilterGroup, setScoreFilterGroup] = useState('');
    const [scoreFilterRole, setScoreFilterRole] = useState('');
    const [scoreSearchUser, setScoreSearchUser] = useState('');
    const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

    // 璇勫垎椤圭洰涓诲垪琛ㄥ垎椤?+ keyword锛堟寜褰撳墠椤靛睍绀猴級
    const [scoreProjectPage, setScoreProjectPage] = useState(1);
    const [scoreProjectPageSize, setScoreProjectPageSize] = useState(20);
    const [scoreProjectKeyword, setScoreProjectKeyword] = useState('');

    const scoreProjectPageSizeOptions = [5, 10, 20, 50];

    const [notifyScoreName, setNotifyScoreName] = useState<string | null>(null);
    const handleScoreNotify = (userName: string) => {
        setNotifyScoreName(userName);
        setTimeout(() => setNotifyScoreName(null), 3000);
    };

    const resetScoreProjectEditingState = () => {
        setIsEditingScoreProject(false);
        setScoreName('');
        setScoreDesc('');
        setScoreVarKey('');
        setScoreMax('100');
        setScoreType('NUMERIC');
        setScorePeriodStart('');
        setScorePeriodEnd('');
        setSelectedUserIds([]);
        setTempScores({});

        // 娓呯悊鈥滆瘎鍒嗚鎯呭崟鏉＄紪杈戔€濅复鏃剁姸鎬侊紝閬垮厤鍥炲埌鍒楄〃鍚庝粛娈嬬暀
        setEditingDetailId(null);
        setEditingScoreValue(null);
        setEditingGrade('');
        setScoreDetailDrafts({});
        setEditingLocalUserId(null);
        setEditingLocalScoreValue(null);
        setEditingLocalGrade('');
    };

    const scoreDepartments = useMemo(() => Array.from(new Set(staffList.map(s => s.department).filter(Boolean))), [staffList]);
    const scoreGroups = useMemo(() => Array.from(new Set(staffList.map(s => s.group).filter(Boolean))), [staffList]);
    const scorePositions = useMemo(() => Array.from(new Set(staffList.map(s => s.position).filter(Boolean))), [staffList]);

    // Filtered staff for the table (璇勫垎鐢宠浜哄憳鏉ユ簮=staff)
    const filteredScoreTableUsers = useMemo(() => {
        return staffList.filter(u => {
            if (scoreFilterDept && String(u.department || '') !== scoreFilterDept) return false;
            if (scoreFilterGroup && String(u.group || '') !== scoreFilterGroup) return false;
            if (scoreFilterRole && String(u.position || '') !== scoreFilterRole) return false;
            if (scoreSearchUser && !String(u.name || '').toLowerCase().includes(scoreSearchUser.toLowerCase())) return false;
            return true;
        });
    }, [staffList, scoreFilterDept, scoreFilterGroup, scoreFilterRole, scoreSearchUser]);

    const allFilteredUserIds = useMemo(() => filteredScoreTableUsers.map(u => String(u.id)), [filteredScoreTableUsers]);
    const isAllSelected = allFilteredUserIds.length > 0 && allFilteredUserIds.every(id => selectedUserIds.includes(String(id)));
    const staffByName = useMemo(() => {
        const m = new Map<string, BackendStaff>();
        staffList.forEach(s => {
            const key = String(s.name || '').trim();
            if (key) m.set(key, s);
        });
        return m;
    }, [staffList]);
    const scoreDetailLatestByUserId = useMemo(() => {
        const m = new Map<string, ScoreDetailItem>();
        scoreDetailAllRows.forEach(it => {
            const nameKey = String(it.staff_name || '').trim();
            if (!nameKey) return;
            const staff = staffByName.get(nameKey);
            if (!staff) return;
            const uid = String(staff.id);
            const prev = m.get(uid);
            if (!prev) {
                m.set(uid, it);
                return;
            }
            const prevTs = Date.parse(String(prev.updated_at || prev.created_at || ''));
            const currTs = Date.parse(String(it.updated_at || it.created_at || ''));
            if (Number.isNaN(prevTs) || (!Number.isNaN(currTs) && currTs >= prevTs)) {
                m.set(uid, it);
            }
        });
        return m;
    }, [scoreDetailAllRows, staffByName]);
    const lockedSelectedUserIds = useMemo(() => {
        const s = new Set<string>();
        scoreDetailLatestByUserId.forEach((it, uid) => {
            if (String(it.score_status || '').toUpperCase() === 'APPROVED') {
                s.add(uid);
            }
        });
        return s;
    }, [scoreDetailLatestByUserId]);


    // --- Commission Config State ---
    const [commDimension, setCommDimension] = useState<'CATEGORY' | 'SKU'>('CATEGORY');
    const [commCategory, setCommCategory] = useState('');
    const [commSku, setCommSku] = useState('');
    const [commName, setCommName] = useState('');
    const [commValue, setCommValue] = useState<number>(0);
    const [commUnitType, setCommUnitType] = useState<'AMOUNT' | 'COEFFICIENT'>('COEFFICIENT');

    // --- Activity Config State ---
    const [selectedActivityId, setSelectedActivityId] = useState<string>('');
    // 'LIST' = 棣栭〉鍗＄墖, 'DETAIL' = 璇︽儏椤?    const [activityView, setActivityView] = useState<'LIST' | 'DETAIL'>('LIST');
    const [isCreatingActivity, setIsCreatingActivity] = useState(false);
    const [editingActivity, setEditingActivity] = useState<boolean>(false);
    const [productSearch, setProductSearch] = useState('');
    const [showAddProductModal, setShowAddProductModal] = useState(false);
    const [addProductMode, setAddProductMode] = useState<'SELECT' | 'CATEGORY' | 'CUSTOM'>('SELECT');
    const [customProdName, setCustomProdName] = useState('');
    const [customProdSku, setCustomProdSku] = useState('');
    const [selectedCategoryToAdd, setSelectedCategoryToAdd] = useState('');
    const [newActName, setNewActName] = useState('');
    const [newActDesc, setNewActDesc] = useState(''); // 鏂板锛氭椿鍔ㄦ弿杩?    const [newActStart, setNewActStart] = useState('');
    const [newActEnd, setNewActEnd] = useState('');
    const [newColLabel, setNewColLabel] = useState('');
    const [newColKey, setNewColKey] = useState('');
    const [newColType, setNewColType] = useState<'number' | 'string' | 'percent'>('number');
    // 鑷畾涔夊弬鏁扮紪杈戜复鏃剁姸鎬?    const [newParamKey, setNewParamKey] = useState('');
    const [newParamLabel, setNewParamLabel] = useState('');
    const [newParamValue, setNewParamValue] = useState<number>(0);

    // --- Constant Config State ---
    const [constKey, setConstKey] = useState('');
    const [constName, setConstName] = useState('');
    const [constVal, setConstVal] = useState<number>(0);
    const [constDesc, setConstDesc] = useState('');
    const [aiConfig, setAiConfig] = useState<MinimaxConfig>(loadMinimaxConfig());
    const [aiConfigStatus, setAiConfigStatus] = useState<string | null>(null);
    const [testingAiBackend, setTestingAiBackend] = useState(false);
    const [testingAiModel, setTestingAiModel] = useState(false);

    useEffect(() => {
        if (activityDefs.length > 0 && !selectedActivityId) {
            setSelectedActivityId(activityDefs[0].id);
        }
    }, [activityDefs, selectedActivityId]);

    // --- Activity Data Helper ---
    const activityRows = useMemo<{ type: 'SKU' | 'CATEGORY' | 'CUSTOM', id: string, name: string, sub?: string, realConfigId?: string }[]>(() => {
        const data = systemConfigs.filter(c => c.type === 'activity' && c.metricId === selectedActivityId);
        const rows: { type: 'SKU' | 'CATEGORY' | 'CUSTOM', id: string, name: string, sub?: string, realConfigId?: string }[] = [];

        const categories = new Set<string>(data.filter(c => c.productCategory).map(c => c.productCategory!));
        categories.forEach(cat => {
            const config = data.find(c => c.productCategory === cat);
            rows.push({ type: 'CATEGORY', id: cat, name: cat + ' 类产品', sub: '产品类别', realConfigId: config?.id });
        });

        const skus = new Set<string>(data.filter(c => c.productId).map(c => c.productId!));
        skus.forEach(sku => {
            const prod = PRODUCTS.find(p => p.sku === sku);
            const config = data.find(c => c.productId === sku);
            if (prod) {
                rows.push({ type: 'SKU', id: sku, name: prod.name, sub: sku, realConfigId: config?.id });
            } else {
                const rawCustomName = config?.extraParams?._customName;
                const customName = typeof rawCustomName === 'string' ? rawCustomName : '自定义商品';
                rows.push({ type: 'CUSTOM', id: sku, name: customName, sub: sku, realConfigId: config?.id });
            }
        });

        return rows;
    }, [systemConfigs, selectedActivityId]);

    const availableToAdd = useMemo(() => PRODUCTS.filter(p => !activityRows.some(r => r.id === p.sku)), [activityRows]);

    // --- Score Application Data ---
    const scoreConfigs = useMemo(() => systemConfigs.filter(c => c.type === 'score'), [systemConfigs]);
    const scoreProjectMetas = useMemo(() => systemConfigs.filter(c => c.type === 'score_project'), [systemConfigs]);
    const scoreProjects = useMemo(() => {
        // 鍚屾椂鍏煎 score_project 涓?score锛岄伩鍏嶅悕绉颁笉鍚屾瀵艰嚧璇︽儏椤垫壘涓嶅埌椤圭洰
        const metaNames = Array.from(new Set(scoreProjectMetas.map(m => m.extraParams?.configName).filter(Boolean) as string[]));
        const scoreNames = Array.from(new Set(scoreConfigs.map(c => c.extraParams?.configName).filter(Boolean) as string[]));
        const names = Array.from(new Set([...metaNames, ...scoreNames]));

        const monthKey = normalizeMonthValue(targetPeriod);

        return names.map(name => {
            const allForName = scoreConfigs.filter(c => c.extraParams?.configName === name);
            const meta = scoreProjectMetas.find(m => m.extraParams?.configName === name);
            const rsRaw = meta?.extraParams?.scorePeriodStart;
            const reRaw = meta?.extraParams?.scorePeriodEnd;
            const rs = typeof rsRaw === 'string' ? (normalizeMonthValue(rsRaw) || rsRaw) : '';
            const re = typeof reRaw === 'string' ? (normalizeMonthValue(reRaw) || reRaw) : '';

            let projectConfigs: ConfigItem[];
            if (monthKey && rs && re) {
                const s0 = normalizeMonthValue(rs) || rs;
                const e0 = normalizeMonthValue(re) || re;
                projectConfigs = monthKey >= s0 && monthKey <= e0 ? allForName : [];
            } else if (monthKey) {
                projectConfigs = allForName.filter(c => extractMonthValue(c.period) === monthKey);
            } else {
                projectConfigs = allForName;
            }

            const approved = projectConfigs.filter(c => c.status === 'approved').length;
            const ref = meta || projectConfigs[0] || allForName[0];
            const periodStart =
                rs ||
                (ref?.extraParams?.scorePeriodStart
                    ? normalizeMonthValue(String(ref.extraParams.scorePeriodStart)) ||
                      extractMonthValue(String(ref.extraParams.scorePeriodStart))
                    : '');
            const periodEnd =
                re ||
                (ref?.extraParams?.scorePeriodEnd
                    ? normalizeMonthValue(String(ref.extraParams.scorePeriodEnd)) ||
                      extractMonthValue(String(ref.extraParams.scorePeriodEnd))
                    : '');

            const isGrade = ref?.extraParams?.scoreType === 'GRADE';
            const rawMaxScore = meta?.extraParams?.maxScore ?? ref?.extraParams?.maxScore;
            const maxScoreFromDb =
                rawMaxScore !== undefined && rawMaxScore !== null
                    ? Number(rawMaxScore)
                    : isGrade
                      ? null
                      : (ref?.max ?? 100);

            return {
                name,
                count: projectConfigs.length,
                approved,
                type: (isGrade ? '等级制' : '分数制') as '分数制' | '等级制',
                max: ref?.max || 100,
                /** 涓?score_base.max_score 瀵归綈锛涚瓑绾у埗涓€鑸负 null */
                maxScore: maxScoreFromDb,
                desc: ref?.extraParams?.description || '',
                variableKey: ref?.extraParams?.variableKey || '',
                baseId: ref?.extraParams?.baseId,
                department: ref?.extraParams?.department || '',
                periodStart: periodStart || '',
                periodEnd: periodEnd || '',
                items: projectConfigs
            };
        }).filter(p => {
            if (!monthKey) return true;
            const meta = scoreProjectMetas.find(m => m.extraParams?.configName === p.name);
            const mrs = meta?.extraParams?.scorePeriodStart;
            const mre = meta?.extraParams?.scorePeriodEnd;
            if (mrs && mre) {
                const s0 = normalizeMonthValue(String(mrs)) || String(mrs);
                const e0 = normalizeMonthValue(String(mre)) || String(mre);
                return monthKey >= s0 && monthKey <= e0;
            }
            return p.count > 0;
        });
    }, [scoreConfigs, scoreProjectMetas, targetPeriod]);

    const scoreProjectsFiltered = useMemo(() => {
        const kw = scoreProjectKeyword.trim().toLowerCase();
        if (!kw) return scoreProjects;
        return scoreProjects.filter(p => {
            const name = String(p.name || '').toLowerCase();
            const key = String(p.variableKey || '').toLowerCase();
            return name.includes(kw) || key.includes(kw);
        });
    }, [scoreProjects, scoreProjectKeyword]);

    const scoreProjectsPaged = useMemo(() => {
        const total = scoreProjectsFiltered.length;
        const totalPages = Math.max(1, Math.ceil(total / scoreProjectPageSize));
        const safePage = Math.min(totalPages, Math.max(1, scoreProjectPage));

        const start = (safePage - 1) * scoreProjectPageSize;
        return scoreProjectsFiltered.slice(start, start + scoreProjectPageSize);
    }, [scoreProjectsFiltered, scoreProjectPage, scoreProjectPageSize]);

    const scoreProjectsTotalPages = Math.max(1, Math.ceil(scoreProjectsFiltered.length / scoreProjectPageSize));

    useEffect(() => {
        setScoreProjectPage(1);
    }, [scoreProjectKeyword]);

    useEffect(() => {
        setScoreProjectPage(1);
    }, [targetPeriod]);

    useEffect(() => {
        // 纭繚鍦ㄧ炕椤靛悗锛屽綋杩囨护缁撴灉鍙樺皯涓嶄細瓒婄晫
        setScoreProjectPage(p => Math.min(scoreProjectsTotalPages, Math.max(1, p)));
    }, [scoreProjectsTotalPages]);

    useEffect(() => {
        if (subTab !== 'score' || !scoreWorkspaceDept || scoreProjects.length === 0 || staffList.length === 0) return;
        const runtimePeriod = scoreDetailYearMonth || targetPeriod;
        setProcessInstances(prev =>
            ensureProcessRuntime({
                processes,
                processInstances: prev,
                scene: 'SCORE',
                department: scoreWorkspaceDept,
                period: runtimePeriod,
                projects: scoreProjects.map(project => ({
                    id: String(project.baseId || project.variableKey || project.name),
                    name: project.name,
                    type: 'SCORE',
                    department: scoreWorkspaceDept,
                })),
                staff: staffList.map(item => ({
                    id: Number(item.id),
                    name: item.name,
                    department: item.department,
                })),
            }),
        );
    }, [subTab, scoreWorkspaceDept, scoreProjects, staffList, scoreDetailYearMonth, targetPeriod, processes, setProcessInstances]);

    const scoreExecutionGuard = useMemo(() => {
        if (subTab !== 'score' || !scoreWorkspaceDept) return { allowed: true, readonly: false, tasks: [] as any[] };
        return getExecutionGuard({
            processInstances,
            scene: 'SCORE',
            department: scoreWorkspaceDept,
            period: scoreDetailYearMonth || targetPeriod,
            userId: getRuntimeUserId(),
        });
    }, [subTab, scoreWorkspaceDept, processInstances, scoreDetailYearMonth, targetPeriod]);

    const markScoreRuntimeTask = (project: any, status: 'IN_PROGRESS' | 'SUBMITTED') => {
        const keys = new Set([String(project?.baseId || ''), String(project?.variableKey || ''), String(project?.name || '')].filter(Boolean));
        const taskIds = scoreExecutionGuard.tasks.filter(item => keys.has(String(item.projectId))).map(item => item.id);
        if (taskIds.length > 0) {
            setProcessInstances(prev => upsertTaskStatuses(prev, taskIds, status));
        }
    };

    const resolveScoreProjectBaseId = async (project: any): Promise<number | null> => {
        let baseId = project?.baseId as number | undefined;
        if (!baseId) {
            try {
                const res = await getScoreBases({ department: calculationScope?.department });
                const matched = (res.data.data?.items || []).find(b =>
                    b.name === project?.name || (project?.variableKey && b.variable_key === project.variableKey)
                );
                baseId = matched?.id;
            } catch {
                return null;
            }
        }
        return baseId || null;
    };

    /** 瑙ｆ瀽褰撳墠璇勫垎璇︽儏骞存湀锛岃繑鍥?{ ym, year, month } 鎴?null */
    const resolveScoreDetailPeriod = () => {
        const ym = normalizeMonthValue(scoreDetailYearMonth) || normalizeMonthValue(targetPeriod) || currentMonthInShanghai();
        const [yearStr, monthStr] = String(ym || '').split('-');
        const year = Number(yearStr);
        const month = Number(monthStr);
        if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
            return null;
        }
        return { ym, year, month };
    };

    const loadScoreDetails = async (project: any, pageOverride?: number) => {
        const baseId = await resolveScoreProjectBaseId(project);
        if (!baseId) {
            setScoreDetailRows([]);
            setScoreDetailTotal(0);
            return;
        }
        const page = pageOverride ?? scoreDetailPage;
        const period = resolveScoreDetailPeriod();
        const year = period?.year;
        const month = period?.month;
        try {
            setIsLoadingScoreDetails(true);
            setScoreDetailRows([]);
            const resp = await getScoreDetails(baseId, { page, pageSize: scoreDetailPageSize, year, month });
            setScoreDetailRows(resp.data.data?.items || []);
            setSelectedScoreDetailIds(new Set());
            const total = resp.data.data?.total ?? 0;
            setScoreDetailTotal(total);
            const totalPages = Math.max(1, Math.ceil(total / scoreDetailPageSize));
            if (page > totalPages) setScoreDetailPage(totalPages);
        } catch {
            setScoreDetailRows([]);
            setScoreDetailTotal(0);
        } finally {
            setIsLoadingScoreDetails(false);
        }
    };

    const loadAllScoreDetails = async (project: any): Promise<ScoreDetailItem[]> => {
        const baseId = await resolveScoreProjectBaseId(project);
        if (!baseId) {
            setScoreDetailAllRows([]);
            return [];
        }
        const period = resolveScoreDetailPeriod();
        const year = period?.year;
        const month = period?.month;
        const pageSizeForAll = 200;
        let page = 1;
        let total = 0;
        const allRows: ScoreDetailItem[] = [];
        try {
            while (true) {
                const resp = await getScoreDetails(baseId, { page, page_size: pageSizeForAll, year, month });
                const items = resp.data.data?.items || [];
                total = resp.data.data?.total ?? total;
                allRows.push(...items);
                if (page * pageSizeForAll >= total) break;
                page += 1;
            }
        } catch {
            setScoreDetailAllRows([]);
            return [];
        }
        setScoreDetailAllRows(allRows);
        return allRows;
    };

    // 寮€濮嬬紪杈戣瘎鍒嗚鎯?    const handleStartEditDetail = (detail: ScoreDetailItem) => {
        if (!scoreExecutionGuard.allowed || scoreExecutionGuard.readonly) return;
        setEditingDetailId(detail.id);
        setEditingScoreValue(detail.score_value ?? null);
        setEditingGrade(detail.grade ?? '');
        setScoreDetailDrafts(prev => ({
            ...prev,
            [detail.id]: {
                scoreValue: detail.score_value ?? null,
                grade: detail.grade ?? '',
            },
        }));
    };

    // 鍙栨秷缂栬緫
    const handleCancelEditDetail = () => {
        if (editingDetailId !== null) {
            setScoreDetailDrafts(prev => {
                const next = { ...prev };
                delete next[editingDetailId];
                return next;
            });
        }
        setEditingDetailId(null);
        setEditingScoreValue(null);
        setEditingGrade('');
    };

    const handleCancelLocalEditDetail = () => {
        setEditingLocalUserId(null);
        setEditingLocalScoreValue(null);
        setEditingLocalGrade('');
    };

    // 保存编辑后的评分详情
    const handleSaveDetail = async (detailId: number, project: any) => {
        if (!scoreExecutionGuard.allowed || scoreExecutionGuard.readonly) {
            showRuleEngineNotice('warning', { title: '????', message: scoreExecutionGuard.reason || '???????????' });
            return;
        }
        if (isSavingDetail) return;
        // 分数制校验：不能超过最大分值
        if (project.type !== '等级制' && editingScoreValue !== null && editingScoreValue !== undefined) {
            const maxScore = project.max ?? 0;
            if (Number(editingScoreValue) > Number(maxScore)) {
                showRuleEngineNotice('warning', {
                    title: '分数超出上限',
                    message: '当前评分项目「' + project.name + '」的最大分值为 ' + maxScore + ' 分，填写的 ' + editingScoreValue + ' 分已超出上限，请修改后重试。',
                });
                return;
            }
        }
        try {
            setIsSavingDetail(true);
            await updateScoreDetail(detailId, {
                score_value: editingScoreValue,
                grade: editingGrade,
                score_status: 'PENDING',
            });
            markScoreRuntimeTask(project, 'IN_PROGRESS');
            // 閲嶆柊鍔犺浇璇勫垎璇︽儏
            await loadScoreDetails(project);
            await loadAllScoreDetails(project);
        } catch (e: any) {
            showRuleEngineNotice('error', {
                title: '淇濆瓨璇勫垎澶辫触',
                message: e?.response?.data?.message || e?.message || '鏇存柊澶辫触',
            });
        } finally {
            handleCancelEditDetail();
            setIsSavingDetail(false);
        }
    };

    const handleSubmitSelectedScoreDetails = async (project: any) => {
        if (!scoreExecutionGuard.allowed || scoreExecutionGuard.readonly) {
            showRuleEngineNotice('warning', { title: '????', message: scoreExecutionGuard.reason || '???????????' });
            return;
        }
        if (selectedScoreDetailRows.length === 0) {
            showRuleEngineNotice('warning', { title: '未选择记录', message: '请先勾选需要提交的评分记录。' });
            return;
        }
        const invalid = selectedScoreDetailRows.filter(row => {
            if (project.type === '等级制') return !String(row.grade || '').trim();
            return row.score_value === null || row.score_value === undefined || !Number.isFinite(Number(row.score_value));
        });
        if (invalid.length > 0) {
            showRuleEngineNotice('warning', {
                title: '存在未填写评分',
                message: '已选择 ' + selectedScoreDetailRows.length + ' 条记录，其中 ' + invalid.length + ' 条没有填写评分，不能提交。',
            });
            return;
        }
        try {
            setIsSavingDetail(true);
            await Promise.all(selectedScoreDetailRows.map(row => updateScoreDetail(Number(row.id), { score_status: 'CONFIRMED' })));
            markScoreRuntimeTask(project, 'SUBMITTED');
            setSelectedScoreDetailIds(new Set());
            await loadScoreDetails(project, scoreDetailPage);
            await loadAllScoreDetails(project);
            showRuleEngineNotice('success', { title: '提交成功', message: '已提交 ' + selectedScoreDetailRows.length + ' 条评分记录。' });
        } catch (e: any) {
            showRuleEngineNotice('error', { title: '提交失败', message: e?.response?.data?.message || e?.message || '提交失败' });
        } finally {
            setIsSavingDetail(false);
        }
    };

    const handleRejectSelectedScoreDetails = async (project: any) => {
        if (!scoreExecutionGuard.allowed || scoreExecutionGuard.readonly) {
            showRuleEngineNotice('warning', { title: '????', message: scoreExecutionGuard.reason || '???????????' });
            return;
        }
        if (selectedScoreDetailRows.length === 0) {
            showRuleEngineNotice('warning', { title: '未选择记录', message: '请先勾选需要驳回的评分记录。' });
            return;
        }
        try {
            setIsSavingDetail(true);
            await Promise.all(selectedScoreDetailRows.map(row => updateScoreDetail(Number(row.id), { score_status: 'REJECTED' })));
            setSelectedScoreDetailIds(new Set());
            await loadScoreDetails(project, scoreDetailPage);
            await loadAllScoreDetails(project);
            showRuleEngineNotice('success', { title: '已驳回', message: '已驳回 ' + selectedScoreDetailRows.length + ' 条评分记录。' });
        } catch (e: any) {
            showRuleEngineNotice('error', { title: '椹冲洖澶辫触', message: e?.response?.data?.message || e?.message || '椹冲洖澶辫触' });
        } finally {
            setIsSavingDetail(false);
        }
    };

    const handleStartLocalEditDetail = (userId: string, project: any) => {
        if (!scoreExecutionGuard.allowed || scoreExecutionGuard.readonly) return;
        const latest = scoreDetailLatestByUserId.get(String(userId));
        setEditingLocalUserId(String(userId));
        if (project.type === '等级制') {
            setEditingLocalGrade(String(latest?.grade || ''));
            setEditingLocalScoreValue(null);
        } else {
            setEditingLocalScoreValue(latest?.score_value ?? null);
            setEditingLocalGrade('');
        }
    };

    const handleSaveLocalDetail = async (project: any, user: BackendStaff) => {
        if (!scoreExecutionGuard.allowed || scoreExecutionGuard.readonly) {
            alert(scoreExecutionGuard.reason || '???????????');
            return;
        }
        if (isSavingDetail) return;
        const baseId = await resolveScoreProjectBaseId(project);
        if (!baseId) {
            alert('鏈壘鍒拌瘎鍒嗛」鐩?baseId');
            return;
        }
        const period = resolveScoreDetailPeriod();
        if (!period) {
            alert('鏃犳硶瑙ｆ瀽璇勫垎骞存湀锛岃鍏堥€夋嫨鏈夋晥骞存湀');
            return;
        }
        try {
            setIsSavingDetail(true);
            await importScoreDetails(baseId, {
                items: [{
                    staff_id: String(user.zhiybh || ''),
                    staff_name: String(user.name || ''),
                    year: period.year,
                    month: period.month,
                    department: String(user.department || ''),
                    position: String(user.position || ''),
                    score_value: project.type === '等级制' ? null : editingLocalScoreValue,
                    grade: project.type === '等级制' ? String(editingLocalGrade || '').trim() : '',
                    remark: '',
                }],
                mode: 'UPSERT',
            });
            markScoreRuntimeTask(project, 'IN_PROGRESS');
            await loadScoreDetails(project);
            await loadAllScoreDetails(project);
            handleCancelLocalEditDetail();
        } catch (e: any) {
            alert(e?.response?.data?.message || e?.message || '褰曞叆璇勫垎澶辫触');
        } finally {
            setIsSavingDetail(false);
        }
    };

    useEffect(() => {
        if (!viewingProjectName) {
            setScoreDetailRows([]);
            setScoreDetailTotal(0);
            return;
        }
        if (isEditingScoreProject) {
            // 缂栬緫鎬佷篃闇€瑕佹寜鏈堜唤鍔犺浇鍏ㄩ儴璇勫垎璇︽儏锛屼互姝ｇ‘鏄剧ず閿佸畾/宸插鍏ョ姸鎬?            const project = scoreProjects.find(p => p.name === viewingProjectName);
            if (project) void loadAllScoreDetails(project);
            return;
        }
        const project = scoreProjects.find(p => p.name === viewingProjectName);
        if (!project) {
            setScoreDetailRows([]);
            return;
        }
        void loadScoreDetails(project);
    }, [viewingProjectName, scoreProjects, scoreDetailPage, scoreDetailPageSize, isEditingScoreProject, scoreDetailYearMonth]);

    useEffect(() => {
        if (!viewingProjectName) {
            setScoreDetailAllRows([]);
            return;
        }
        const project = scoreProjects.find(p => p.name === viewingProjectName);
        if (!project) {
            setScoreDetailAllRows([]);
            return;
        }
        void loadAllScoreDetails(project);
    }, [viewingProjectName, scoreProjects, scoreDetailYearMonth]);

    // --- Handlers ---

    const handleDeleteConfig = (e: React.MouseEvent, id: string, name?: string) => {
        e.preventDefault(); e.stopPropagation();
        showConfirm({
            title: '删除配置',
            message: '确定要删除该配置项吗？此操作不可撤销。',
            confirmText: '删除',
            onConfirm: () => setSystemConfigs(prev => prev.filter(c => c.id !== id)),
        });
    };

    const handleAddScoreConfig = () => {
        if (!scoreName) { alert('请填写评分项目名称'); return; }
        const ps = normalizeMonthValue(scorePeriodStart) || scorePeriodStart;
        const pe = normalizeMonthValue(scorePeriodEnd) || scorePeriodEnd;
        if (!ps || !pe) { alert('请选择评分开始月份与结束月份'); return; }
        if (ps > pe) { alert('结束月份不能早于开始月份'); return; }
        // 允许不选择人员也创建评分项目（count = 0）
        const metaItem: ConfigItem = {
            id: `score_proj_${Date.now()}`,
            metricId: `score_project_${Date.now()}`,
            period: targetPeriod,
            value: 0,
            max: scoreType === 'NUMERIC' ? Number(scoreMax || 0) : 100,
            type: 'score_project',
            status: 'pending',
            extraParams: {
                configName: scoreName,
                description: scoreDesc,
                scoreType: scoreType,
                variableKey: scoreVarKey,
                maxScore: scoreType === 'NUMERIC' ? Number(scoreMax || 0) : null,
                scorePeriodStart: ps,
                scorePeriodEnd: pe,
            }
        };

        // If we are editing an existing project, we might need to handle it differently, 
        // but for now, let's keep the creation logic separate.
        const newItems: ConfigItem[] = selectedUserIds.map((userId, index) => {
            const scoreMetricId = `score_def_${Date.now()}_${index}`;
            return {
                id: `sc_${Date.now()}_${index}`,
                metricId: scoreMetricId,
                userId: String(userId),
                period: targetPeriod,
                value: 0,
                max: scoreType === 'NUMERIC' ? Number(scoreMax || 0) : 100,
                type: 'score',
                status: 'pending',
                extraParams: {
                    configName: scoreName,
                    description: scoreDesc,
                    scoreType: scoreType,
                    variableKey: scoreVarKey,
                    scorePeriodStart: ps,
                    scorePeriodEnd: pe,
                }
            };
        });

        // 先创建 score_base（基础 CRUD 联调）
        (async () => {
            try {
                const res = await createScoreBase({
                    name: scoreName,
                    variable_key: scoreVarKey || scoreName.toLowerCase().replace(/\s/g, '_'),
                    description: scoreDesc,
                    score_type: scoreType,
                    max_score: scoreType === 'NUMERIC' ? Number(scoreMax || 0) : null,
                    department: calculationScope?.department || scoreWorkspaceDept || '',
                    status: 'DRAFT',
                    period: ps,
                    period_end: pe,
                });
                const baseId = res.data.data?.id;

                // 涓洪€変腑浜哄憳鎸夎瘎鍒嗗懆鏈熷唴姣忎釜鏈堝垱寤?score_details 璁板綍
                if (baseId && selectedUserIds.length > 0) {
                    const months: { year: number; month: number }[] = [];
                    const startMatch = String(ps).match(/^(\d{4})-(\d{2})/);
                    const endMatch = String(pe).match(/^(\d{4})-(\d{2})/);
                    if (startMatch && endMatch) {
                        let y = parseInt(startMatch[1]);
                        let m = parseInt(startMatch[2]);
                        const endY = parseInt(endMatch[1]);
                        const endM = parseInt(endMatch[2]);
                        while (y < endY || (y === endY && m <= endM)) {
                            months.push({ year: y, month: m });
                            m++;
                            if (m > 12) { m = 1; y++; }
                        }
                    }
                    if (months.length > 0) {
                        const newDetailItems = selectedUserIds.flatMap(uid => {
                            const staff = staffList.find(s => String(s.id) === String(uid));
                            if (!staff) return [];
                            return months.map(({ year, month }) => ({
                                staff_id: String(staff.zhiybh || ''),
                                staff_name: String(staff.name || ''),
                                year,
                                month,
                                department: String(staff.department || ''),
                                position: String(staff.position || ''),
                                score_value: null as number | null,
                                grade: '',
                                remark: '',
                            }));
                        });
                        if (newDetailItems.length > 0) {
                            try {
                                await importScoreDetails(Number(baseId), { items: newDetailItems as any });
                            } catch (e: any) {
                                console.error('鍒涘缓璇勫垎璇︽儏璁板綍澶辫触:', e);
                            }
                        }
                    }
                }

                setSystemConfigs(prev => [
                    ...prev,
                    { ...metaItem, extraParams: { ...metaItem.extraParams, baseId } },
                    ...newItems
                ]);
            } catch (e: any) {
                alert(e?.response?.data?.message || e?.message || '鍒涘缓璇勫垎鍩烘湰淇℃伅澶辫触');
            }
        })();
        setIsAddingScoreApp(false);
        setScoreName(''); setScoreDesc(''); setScoreVarKey(''); setScoreMax('100'); setScoreType('NUMERIC');
        setScorePeriodStart(''); setScorePeriodEnd('');
        setSelectedUserIds([]);
    };

    const handleUpdateScoreProject = async () => {
        if (!viewingProjectName) return;
        if (!scoreName) { alert('项目名称不能为空'); return; }

        // 更新 score_base（仅基础 CRUD 联调）
        const meta = systemConfigs.find(c => c.type === 'score_project' && c.extraParams?.configName === viewingProjectName);
        let baseId = meta?.extraParams?.baseId as number | undefined;

        // 兼容历史项目（无 meta/baseId）：按项目名/变量名回查后端
        if (!baseId) {
            try {
                const res = await getScoreBases({ department: calculationScope?.department });
                const all = res.data.data?.items || [];
                const matched = all.find(b =>
                    b.name === viewingProjectName ||
                    b.name === scoreName ||
                    (scoreVarKey && b.variable_key === scoreVarKey)
                );
                baseId = matched?.id;
            } catch {
                // ignore
            }
        }

        const ups = normalizeMonthValue(scorePeriodStart) || scorePeriodStart;
        const upe = normalizeMonthValue(scorePeriodEnd) || scorePeriodEnd;
        if (!ups || !upe) { alert('请选择评分开始月份与结束月份'); return; }
        if (ups > upe) { alert('结束月份不能早于开始月份'); return; }

        if (baseId) {
            try {
                const res = await updateScoreBase(Number(baseId), {
                    name: scoreName,
                    variable_key: scoreVarKey || String(meta?.extraParams?.variableKey || '').trim() || scoreName.toLowerCase().replace(/\s/g, '_'),
                    description: scoreDesc,
                    score_type: scoreType,
                    max_score: scoreType === 'NUMERIC' ? Number(scoreMax || 0) : null,
                    department: String(meta?.extraParams?.department || ''),
                    period: ups,
                    period_end: upe,
                });
                if (res.data.data?.score_type_changed) {
                    alert('评分制式已变更，原导入数据已清空，请重新下载模板并重新导入。');
                }

                // 按当前选中月份调整应用人员
                const period = resolveScoreDetailPeriod();
                if (period) {
                    const currentMonthUserIds = new Set(
                        scoreDetailAllRows
                            .map(it => staffByName.get(String(it.staff_name || '').trim())?.id)
                            .filter((id): id is number => id !== undefined && id !== null)
                            .map(String)
                    );

                    // 1. 鏂板锛氫粎涓哄綋鍓嶆湀浠藉垱寤?PENDING 璁板綍
                    const newUserIds = selectedUserIds.filter(id => !currentMonthUserIds.has(String(id)));
                    if (newUserIds.length > 0) {
                        const newItems = newUserIds.map(uid => {
                            const staff = staffList.find(s => String(s.id) === String(uid));
                            if (!staff) return null;
                            return {
                                staff_id: String(staff.zhiybh || ''),
                                staff_name: String(staff.name || ''),
                                year: period.year,
                                month: period.month,
                                department: String(staff.department || ''),
                                position: String(staff.position || ''),
                                score_value: null as number | null,
                                grade: '',
                                remark: '',
                            };
                        }).filter(Boolean);

                        if (newItems.length > 0) {
                            try {
                                await importScoreDetails(Number(baseId), { items: newItems as any });
                            } catch (e: any) {
                                console.error('涓烘柊鐢ㄦ埛鍒涘缓璇勫垎璁板綍澶辫触:', e);
                            }
                        }
                    }

                    // 2. 鍒犻櫎锛氭竻闄ゅ綋鍓嶆湀浠戒笅琚彇娑堝嬀閫夌殑 PENDING 璁板綍锛堝凡纭鐨勪笉鍒狅級
                    const removedNames = scoreDetailAllRows
                        .filter(it => {
                            const staff = staffByName.get(String(it.staff_name || '').trim());
                            if (!staff) return false;
                            return !selectedUserIds.includes(String(staff.id));
                        })
                        .filter(it => String(it.score_status || '').toUpperCase() !== 'APPROVED')
                        .map(it => String(it.staff_name || '').trim())
                        .filter((v, i, arr) => v && arr.indexOf(v) === i);

                    if (removedNames.length > 0) {
                        try {
                            await clearPendingScoreDetailsByUsers(Number(baseId), {
                                year: period.year,
                                month: period.month,
                                staff_names: removedNames,
                            });
                        } catch (e: any) {
                            console.error('娓呴櫎宸茬Щ闄ょ敤鎴风殑璇勫垎璁板綍澶辫触:', e);
                        }
                    }
                }

                setScoreDetailPage(1);
                await loadScoreDetails({
                    name: scoreName,
                    variableKey: scoreVarKey,
                    baseId,
                }, 1);
                await loadAllScoreDetails({
                    name: scoreName,
                    variableKey: scoreVarKey,
                    baseId,
                });
            } catch (e: any) {
                alert(e?.response?.data?.message || e?.message || '鏇存柊璇勫垎鍩烘湰淇℃伅澶辫触');
                return;
            }
        }

        setSystemConfigs(prev => {
            // 保留无关项目
            const unrelatedConfigs = prev.filter(c => !(c.extraParams?.configName === viewingProjectName && (c.type === 'score' || c.type === 'score_project')));
            const oldMeta = prev.find(c => c.type === 'score_project' && c.extraParams?.configName === viewingProjectName);

            // 重建 score 参与项
            const updatedItems: ConfigItem[] = selectedUserIds.map((userId, index) => {
                const existing = prev.find(c => c.type === 'score' && c.extraParams?.configName === viewingProjectName && String(c.userId) === String(userId));

                return {
                    id: existing?.id || `sc_${Date.now()}_${index}`,
                    metricId: existing?.metricId || `score_def_${Date.now()}_${index}`,
                    userId: String(userId),
                    period: existing?.period || targetPeriod,
                    value: existing?.value || 0,
                    max: scoreType === 'NUMERIC' ? Number(scoreMax || 0) : 100,
                    type: 'score',
                    status: existing?.status || 'pending',
                    extraParams: {
                        ...existing?.extraParams,
                        configName: scoreName,
                        description: scoreDesc,
                        scoreType: scoreType,
                        variableKey: scoreVarKey,
                        grade: existing?.extraParams?.grade || ''
                    }
                };
            });

            // 同步重建 score_project 元数据，确保名称/变量名等与详情编辑一致
            const updatedMeta: ConfigItem = {
                id: oldMeta?.id || `score_proj_${Date.now()}`,
                metricId: oldMeta?.metricId || `score_project_${Date.now()}`,
                period: oldMeta?.period || targetPeriod,
                value: oldMeta?.value ?? 0,
                max: scoreType === 'NUMERIC' ? Number(scoreMax || 0) : 100,
                type: 'score_project',
                status: oldMeta?.status || 'pending',
                extraParams: {
                    ...(oldMeta?.extraParams || {}),
                    configName: scoreName,
                    description: scoreDesc,
                    scoreType,
                    variableKey: scoreVarKey || String(oldMeta?.extraParams?.variableKey || '').trim() || scoreName.toLowerCase().replace(/\s/g, '_'),
                    baseId: oldMeta?.extraParams?.baseId ?? baseId,
                    department: oldMeta?.extraParams?.department || '',
                    scorePeriodStart: ups,
                    scorePeriodEnd: upe,
                    maxScore: scoreType === 'NUMERIC' ? Number(scoreMax || 0) : null,
                }
            };

            return [...unrelatedConfigs, updatedMeta, ...updatedItems];
        });

        setViewingProjectName(scoreName);
        setIsEditingScoreProject(false);
    };

    const handleDeleteScoreProject = async (projName: string) => {
        const project = scoreProjects.find(p => p.name === projName);
        showConfirm({
            title: '删除评分项目',
            message: `确定要删除评分项目“${projName}”及其下所有人员的评分申请吗？`,
            confirmText: '删除',
            onConfirm: async () => {
                let baseId = project?.baseId as number | undefined;
                if (!baseId) {
                    try {
                        const res = await getScoreBases({ department: scoreWorkspaceDept || calculationScope?.department });
                        const matched = (res.data.data?.items || []).find(b => b.name === projName);
                        baseId = matched?.id;
                    } catch {
                        // ignore
                    }
                }
                if (baseId) {
                    try { await deleteScoreBase(Number(baseId)); } catch { /* ignore */ }
                }
                setSystemConfigs(prev => prev.filter(c =>
                    !((c.type === 'score' || c.type === 'score_project') && c.extraParams?.configName === projName),
                ));
                resetScoreProjectEditingState();
                setViewingProjectName(null);
            },
        });
    };

    const handleAddCommissionConfig = () => {
        if ((commDimension === 'CATEGORY' && !commCategory) || (commDimension === 'SKU' && !commSku) || !commName) {
            alert('请完善提成配置项信息');
            return;
        }
        const metricId = `comm_param_${Date.now()} `;
        const newItem: ConfigItem = {
            id: `comm_${Date.now()} `,
            metricId: metricId,
            productCategory: commDimension === 'CATEGORY' ? commCategory : undefined,
            productId: commDimension === 'SKU' ? commSku : undefined,
            period: targetPeriod,
            value: Number(commValue),
            type: 'commission',
            status: 'approved',
            extraParams: { configName: commName, unitType: commUnitType }
        };
        setSystemConfigs(prev => [...prev, newItem]); setIsAdding(false);
        setCommCategory(''); setCommSku(''); setCommName(''); setCommValue(0); setCommUnitType('COEFFICIENT');
    };

    const handleAddConstantConfig = () => {
        if (!constKey || !constName) {
            alert('请填写参数 Key 和显示名称');
            return;
        }
        const newItem: ConfigItem = {
            id: `gc_${Date.now()} `,
            metricId: constKey,
            type: 'parameter',
            value: Number(constVal),
            period: 'GLOBAL',
            status: 'approved',
            extraParams: { configName: constName, description: constDesc }
        };
        setSystemConfigs(prev => [...prev, newItem]); setIsAdding(false);
        setConstKey(''); setConstName(''); setConstVal(0); setConstDesc('');
    };

    const handleSaveAiConfig = () => {
        const nextConfig: MinimaxConfig = {
            ...aiConfig,
            undoSnapshotLimit: Math.max(1, Number(aiConfig.undoSnapshotLimit || 1)),
        };
        setAiConfig(nextConfig);
        saveMinimaxConfig(nextConfig);
        setAiConfigStatus(`已保存：${new Date().toLocaleString('zh-CN', { hour12: false })}`);
        message.success('AI 设置已保存');
    };

    const handleTestAiBackend = async () => {
        setTestingAiBackend(true);
        try {
            const result = await testBackendConnection(aiConfig.backendBaseUrl);
            setAiConfigStatus(result.message);
            message.success(result.message);
        } catch (error: any) {
            const nextMessage = error?.message || '鍚庡彴杩炴帴澶辫触';
            setAiConfigStatus(nextMessage);
            message.error(nextMessage);
        } finally {
            setTestingAiBackend(false);
        }
    };

    const handleTestAiModel = async () => {
        setTestingAiModel(true);
        try {
            const result = await testMinimaxConnection(aiConfig);
            setAiConfigStatus(result.message);
            message.success(result.message);
        } catch (error: any) {
            const nextMessage = error?.message || '妯″瀷杩炴帴澶辫触';
            setAiConfigStatus(nextMessage);
            message.error(nextMessage);
        } finally {
            setTestingAiModel(false);
        }
    };

    const handleCreateActivity = () => {
        if (!newActName) { alert('请输入活动名称'); return; }
        if (activityDefs.some(a => a.name === newActName)) {
            alert('活动名称“' + newActName + '”已存在，请使用唯一名称');
            return;
        }
        const newId = `act_${Date.now()} `;
        const newActivity: ActivityDefinition = {
            id: newId,
            name: newActName,
            description: newActDesc, // 淇濆瓨鎻忚堪
            startDate: newActStart,
            endDate: newActEnd,
            columns: [],
            status: 'active',
            customParams: [],
        };
        setActivityDefs(prev => [...prev, newActivity]);
        setSelectedActivityId(newId);
        setIsCreatingActivity(false);
        setEditingActivity(true);
        setActivityView('DETAIL');
        setNewActName(''); setNewActDesc(''); setNewActStart(''); setNewActEnd('');
    };

    const handleDeleteActivity = () => {
        if (!selectedActivityId) return;
        const activityName = activityDefs.find(a => a.id === selectedActivityId)?.name || '该活动';
        showConfirm({
            title: '删除活动',
            message: '确定删除活动“' + activityName + '”及其所有配置吗？此操作不可撤销。',
            confirmText: '删除',
            onConfirm: () => {
                setActivityDefs(prev => prev.filter(a => a.id !== selectedActivityId));
                setSystemConfigs(prev => prev.filter(c => c.type !== 'activity' || c.metricId !== selectedActivityId));
                setSelectedActivityId('');
                setActivityView('LIST');
            },
        });
    };

    const handleAddActivityColumn = () => {
        if (!newColLabel.trim() || !newColKey.trim()) return alert('请填写完整的列信息');
        setActivityDefs(prev => prev.map(act => act.id === selectedActivityId ? { ...act, columns: [...(act.columns || []), { key: newColKey.trim(), label: newColLabel.trim(), type: newColType }] } : act));
        setNewColLabel(''); setNewColKey('');
    };

    const handleDeleteActivityColumn = (e: React.MouseEvent, activityId: string, key: string, label: string) => {
        e.preventDefault(); e.stopPropagation();
        showConfirm({
            title: '删除列',
            message: `确定要删除列“${label}”吗？`,
            confirmText: '删除',
            onConfirm: () => {
                setActivityDefs(prev => prev.map(act => act.id === activityId ? { ...act, columns: (act.columns || []).filter(c => c.key !== key) } : act));
            },
        });
    };

    const generateRandomKey = () => { setNewColKey(`field_${Math.random().toString(36).substring(2, 6)} `); };

    const handleActivityDataChange = (rowType: 'SKU' | 'CATEGORY', rowId: string, colKey: string, val: string | number) => {
        const existingConfig = systemConfigs.find(c => c.type === 'activity' && c.metricId === selectedActivityId && (rowType === 'SKU' ? c.productId === rowId : c.productCategory === rowId));
        if (existingConfig) {
            const updatedParams = { ...existingConfig.extraParams, [colKey]: val };
            setSystemConfigs(prev => prev.map(c => c.id === existingConfig.id ? { ...c, extraParams: updatedParams } : c));
        } else {
            const newConfig: ConfigItem = { id: `act_conf_${Date.now()}_${rowId} `, metricId: selectedActivityId, productId: rowType === 'SKU' ? rowId : undefined, productCategory: rowType === 'CATEGORY' ? rowId : undefined, period: targetPeriod, value: 0, type: 'activity', status: 'approved', extraParams: { [colKey]: val } };
            setSystemConfigs(prev => [...prev, newConfig]);
        }
    };

    const handleAddProduct = (sku: string, isCustom = false, customName = '') => {
        if (systemConfigs.some(c => c.type === 'activity' && c.metricId === selectedActivityId && c.productId === sku)) return;
        const newConfig: ConfigItem = { id: `act_conf_${Date.now()}_${sku} `, metricId: selectedActivityId, productId: sku, period: targetPeriod, value: 0, type: 'activity', status: 'approved', extraParams: isCustom ? { _isCustom: true, _customName: customName } : {} };
        setSystemConfigs(prev => [...prev, newConfig]);
        if (isCustom) { setShowAddProductModal(false); setCustomProdName(''); setCustomProdSku(''); }
    };

    const handleAddCategory = () => {
        if (!selectedCategoryToAdd) return alert("璇烽€夋嫨绫诲埆");
        if (systemConfigs.some(c => c.type === 'activity' && c.metricId === selectedActivityId && c.productCategory === selectedCategoryToAdd)) return;
        const newConfig: ConfigItem = { id: `act_conf_cat_${Date.now()}_${selectedCategoryToAdd} `, metricId: selectedActivityId, productCategory: selectedCategoryToAdd, period: targetPeriod, value: 0, type: 'activity', status: 'approved', extraParams: {} };
        setSystemConfigs(prev => [...prev, newConfig]);
        setShowAddProductModal(false); setSelectedCategoryToAdd('');
    };

    const handleCreateCustomProduct = () => {
        if (!customProdName || !customProdSku) {
            return alert('请填写商品信息');
        }
        handleAddProduct(customProdSku, true, customProdName);
    };

    const renderScoreConfig = () => {
        // 卡片仅展示当前页；详情检索使用全量数据，避免切页后详情丢失。
        const projects = scoreProjectsPaged;
        const projectsAll = scoreProjects;

        const renderScoreProjectDetail = () => {
            if (!viewingProjectName) return null;
            const project = projectsAll.find(p => p.name === viewingProjectName);
            if (!project) return null;

            const scoreStatusLabel = (status: string) => {
                if (status === 'approved') return '已评分';
                if (status === 'pending') return '已导入待处理';
                if (status === 'rejected') return '驳回';
                if (status === 'draft') return '草稿';
                return status || '-';
            };
            const backendScoreStatusLabel = (status: string) => {
                const s = String(status || '').toUpperCase();
                if (s === 'APPROVED' || s === 'CONFIRMED') return '已确认';
                if (s === 'PENDING') return '待处理';
                if (s === 'REJECTED') return '已驳回';
                return s || '-';
            };

            const backendScoreStatusClassName = (status: string) => {
                const s = String(status || '').toUpperCase();
                if (s === 'APPROVED' || s === 'CONFIRMED') return 'bg-emerald-50 text-emerald-600 border-emerald-100';
                if (s === 'REJECTED') return 'bg-red-50 text-red-600 border-red-100';
                return 'bg-amber-50 text-amber-600 border-amber-100';
            };

            const handleDownloadScoreTemplate = async () => {
                // 根据评分项目类型动态生成表头最后一列。
                const scoreColumn = project.type === '等级制'
                    ? '等级'
                    : `分数（满分${project.maxScore || 100}分）`;
                const header = ['姓名', '年份', '月份', '部门', '岗位', scoreColumn];

                // 1) 琛岄泦鍚堝浐瀹氫负 project.items锛堝弬涓庝汉鍛橈級
                // 2) 鍒嗘暟/绛夌骇蹇呴』浠庡悗绔媺鍏ㄩ噺 score_details锛堥伩鍏嶅垎椤靛鑷寸己琛?绌哄€硷級
                const baseId = await resolveScoreProjectBaseId(project);
                if (!baseId) {
                    alert('未找到评分项目 baseId，无法生成模板');
                    return;
                }

                const scoreByStaffName = new Map<
                    string,
                    { score_value: number | null; grade: string; department?: string; position?: string }
                >();

                try {
                    const pageSizeForDownload = 200;
                    let page = 1;
                    let total = 0;

                    while (true) {
                        const resp = await getScoreDetails(baseId, { page, page_size: pageSizeForDownload });
                        const items = resp.data.data?.items || [];
                        total = resp.data.data?.total ?? total;

                        items.forEach((it: any) => {
                            const key = String(it.staff_name || '').trim();
                            if (!key) return;
                            scoreByStaffName.set(key, {
                                score_value: it.score_value ?? null,
                                grade: it.grade ?? '',
                                department: it.department,
                                position: it.position,
                            });
                        });

                        if (page * pageSizeForDownload >= total) break;
                        page++;
                    }
                } catch {
                    // 鎷夊彇澶辫触鍒欎粛鍙鍑衡€濈┖鍒嗘暟妯℃澘鈥?                }

                // 鏋勫缓 Excel 鏁版嵁锛堝寘鍚〃澶达級
                const data = [header];
                (project.items || []).forEach((it: any) => {
                    const staff = staffList.find(s => String(s.id) === String(it.userId));
                    const name = staff?.name || '';
                    const matched = name ? scoreByStaffName.get(name) : undefined;

                    const score =
                        project.type === '等级制'
                            ? (matched?.grade || it.extraParams?.grade || '')
                            : (matched?.score_value ?? it.value ?? '');

                    const dept = staff?.department || matched?.department || '';
                    const pos = staff?.position || matched?.position || '';

                    // 骞翠唤鍜屾湀浠介渶瑕佷粠椤圭洰鍛ㄦ湡涓幏鍙栨垨鐣欑┖璁╃敤鎴峰～鍐?                    data.push([name, '', '', dept, pos, score]);
                });

                // 鍒涘缓宸ヤ綔绨垮拰宸ヤ綔琛?                const worksheet = XLSX.utils.aoa_to_sheet(data);
                const workbook = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(workbook, worksheet, '璇勫垎妯℃澘');

                // 瀵煎嚭鏂囦欢
                XLSX.writeFile(workbook, `${project.name || '璇勫垎椤圭洰'}_璇勫垎妯℃澘.xlsx`);
            };

            return (
                <div className="fixed inset-0 z-50 bg-gray-50 flex flex-col animate-fade-in overflow-hidden">
                    <div className="bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center shadow-sm flex-shrink-0 z-10">
                        <div className="flex items-center gap-4">
                        <button
                            onClick={() => { resetScoreProjectEditingState(); setViewingProjectName(null); }}
                            className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors"
                        >
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                            <div>
                                <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                                    {isEditingScoreProject ? '编辑评分项目' : project.name}
                                    {!isEditingScoreProject && (
                                        <span className={`text-[10px] px-2 py-0.5 rounded border ${project.type === '等级制' ? 'bg-purple-50 text-purple-600 border-purple-100' : 'bg-blue-50 text-blue-600 border-blue-100'}`}>
                                            {project.type}
                                        </span>
                                    )}
                                </h2>
                                <p className="text-xs text-gray-500 mt-1">
                                    {isEditingScoreProject ? '修改项目基础配置或调整参与人员' : (project.desc || '无描述说明')}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <ExcelImportModal
                                isOpen={showImportScore}
                                onClose={() => setShowImportScore(false)}
                                title={`批量导入《${project.name}》评分`}
                                expectedColumns={['姓名', '职员编号(可选)', '年份', '月份', '部门', '岗位', '分数（100分）/等级']}
                                onImport={(rows) => {
                                    const runImport = async () => {
                                        try {
                                            const baseId = await resolveScoreProjectBaseId(project);
                                            if (!baseId) {
                                                alert('未找到评分项目 baseId，无法导入');
                                                return;
                                            }
                                            const payload = rows
                                                .map((r, rowIdx) => {
                                                    const staffName = String(r['姓名'] || r['员工姓名'] || '').trim();
                                                    const staffId = String(r['职员编号'] || r['人员编号'] || r['工号'] || r['zhiybh'] || r['staff_id'] || '').trim();
                                                    const yearRaw = String(r['年份'] || r['year'] || '').trim();
                                                    const monthRaw = String(r['月份'] || r['month'] || '').trim();
                                                    const year = Number(yearRaw);
                                                    const month = Number(monthRaw);

                                                    // 兼容不同版本的模板列名，避免因满分值或中英文括号差异导致读取失败。
                                                    const knownScoreColumns = [
                                                        `分数（满分${project.maxScore || 100}分）`,
                                                        `分数(${project.maxScore || 100}分)`,
                                                        '分数（100分）/等级',
                                                        '分数(100分)/等级',
                                                        '分数（100分）',
                                                        '分数（100分）',
                                                        '分数',
                                                    ];
                                                    let scoreCell: unknown = '';
                                                    for (const col of knownScoreColumns) {
                                                        if (Object.prototype.hasOwnProperty.call(r, col)) {
                                                            scoreCell = r[col];
                                                            break;
                                                        }
                                                    }
                                                    // 兜底：只要列名以“分数”开头，都认为是分数字段。
                                                    if (scoreCell === '' || scoreCell === undefined || scoreCell === null) {
                                                        const matchedKey = Object.keys(r).find((k) => /^分数/.test(String(k).trim()));
                                                        if (matchedKey) scoreCell = r[matchedKey];
                                                    }
                                                    const scoreRaw = String(scoreCell ?? '').trim();
                                                    const gradeRaw = String(r['等级'] || '').trim();
                                                    if (!staffName || !Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
                                                    const parsedScore = scoreRaw === '' ? null : Number(scoreRaw.replace(/,/g, ''));
                                                    return {
                                                        staff_id: staffId || '',
                                                        source_row: rowIdx + 2,
                                                        staff_name: staffName,
                                                        year,
                                                        month,
                                                        department: String(r['部门'] || '').trim(),
                                                        position: String(r['岗位'] || '').trim(),
                                                        score_value: project.type === '等级制'
                                                            ? null
                                                            : (Number.isNaN(parsedScore as number) ? null : parsedScore),
                                                        grade: project.type === '等级制'
                                                            ? (gradeRaw || scoreRaw || '')
                                                            : '',
                                                        remark: String(r['备注'] || '').trim(),
                                                    };
                                                })
                                                .filter(Boolean) as any[];
                                            if (payload.length === 0) {
                                                showRuleEngineNotice('warning', {
                                                    title: '评分导入提示',
                                                    message: '未解析到有效导入行（至少需要"姓名"）',
                                                });
                                                return;
                                            }
                                            const importResp = await importScoreDetails(baseId, { items: payload });
                                            setScoreDetailPage(1);
                                            await loadScoreDetails(project, 1);
                                            await loadAllScoreDetails(project);
                                            const d: ImportScoreDetailsResponse | undefined = importResp.data.data;
                                            if (d) {
                                                const filteredLines = (d.filtered_details || []).map(fd => {
                                                    const rows = (fd.source_rows || []).length > 0 ? (fd.source_rows || []).join('、') : '-';
                                                    const reasonText = fd.reason === 'NOT_IN_STAFF' ? '不在系统统计的业务员范围内' : (fd.reason || '-');
                                                    return `失败人员：${fd.person_key || '-'}；失败行号：${rows}；失败原因：${reasonText}`;
                                                });
                                                const filteredMsg = d.filtered_count > 0
                                                    ? `；过滤（人员不存在）${d.filtered_count} 条`
                                                    : '';
                                                showRuleEngineNotice('success', {
                                                    title: '评分导入结果',
                                                    message: `评分导入完成：请求 ${d.requested_count} 条，成功导入 ${d.imported_count} 条${filteredMsg}（默认状态：PENDING）。`,
                                                    details: filteredLines.slice(0, 30).concat((d.filtered_truncated || filteredLines.length > 30) ? ['因长度限制已截断显示'] : []),
                                                });
                                            } else {
                                                showRuleEngineNotice('success', {
                                                    title: '评分导入结果',
                                                    message: '成功导入 ' + payload.length + ' 条评分数据（默认状态：PENDING）。',
                                                });
                                            }
                                        } catch (e: any) {
                                            showRuleEngineNotice('error', {
                                                title: '璇勫垎瀵煎叆澶辫触',
                                                message: e?.response?.data?.message || e?.message || '瀵煎叆澶辫触',
                                            });
                                        }
                                    };
                                    void runImport();
                                }}
                            />
                            {isEditingScoreProject ? (
                                <>
                                    <button onClick={() => setIsEditingScoreProject(false)} className="px-5 py-2 hover:bg-gray-200 rounded-xl text-sm font-medium text-gray-700 transition">鍙栨秷</button>
                                    <button onClick={handleUpdateScoreProject} className="flex items-center gap-2 px-6 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold shadow-sm hover:bg-indigo-700 transition"><Save className="w-4 h-4" /> 淇濆瓨淇敼</button>
                                </>
                            ) : (
                                <>
                                    <button onClick={handleDownloadScoreTemplate} className="flex items-center gap-2 px-5 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold shadow-sm hover:bg-gray-50 transition"><Download className="w-4 h-4" /> 下载模板</button>
                                    <button onClick={() => setShowImportScore(true)} className="flex items-center gap-2 px-5 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold shadow-sm hover:bg-gray-50 transition"><Upload className="w-4 h-4" /> 批量导入</button>
                                     <button
                                         onClick={() => handleSubmitSelectedScoreDetails(project)}
                                         disabled={selectedScoreDetailRows.length === 0 || isSavingDetail}
                                         className="flex items-center gap-2 px-5 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold shadow-sm hover:bg-indigo-700 transition disabled:opacity-40 disabled:cursor-not-allowed"
                                     >
                                         <CheckCircle2 className="w-4 h-4" /> {'\u63d0\u4ea4\u9009\u4e2d'}
                                     </button>
                                     <button
                                         onClick={() => handleRejectSelectedScoreDetails(project)}
                                         disabled={selectedScoreDetailRows.length === 0 || isSavingDetail}
                                         className="flex items-center gap-2 px-5 py-2 bg-white border border-red-200 text-red-600 rounded-xl text-sm font-bold shadow-sm hover:bg-red-50 transition disabled:opacity-40 disabled:cursor-not-allowed"
                                     >
                                         <XCircle className="w-4 h-4" /> {'\u9a73\u56de\u9009\u4e2d'}
                                     </button>
                                    <button onClick={() => {
                                        const run = async () => {
                                            try {
                                                const baseId = await resolveScoreProjectBaseId(project);
                                                if (!baseId) return alert('未找到评分项目 baseId');
                                                const period = resolveScoreDetailPeriod();
                                                if (!period) return alert('请先选择年月');
                                                // 校验：当前月份下所有记录是否都已填写评分。
                                                const pendingRows = scoreDetailAllRows.filter(
                                                    it => !['APPROVED', 'CONFIRMED'].includes(String(it.score_status || '').toUpperCase())
                                                );
                                                const unscored = pendingRows.filter(it => {
                                                    if (project.type === '等级制') return !it.grade?.trim();
                                                    return it.score_value === null || it.score_value === undefined;
                                                });
                                                if (unscored.length > 0) {
                                                    const names = [...new Set(unscored.map(it => it.staff_name).filter(Boolean))];
                                                    showRuleEngineNotice('warning', {
                                                        title: '无法确认评分',
                                                        message: '评分项目「' + project.name + '」在 ' + period.ym + ' 共有关联 ' + pendingRows.length + ' 条待确认记录，其中 ' + unscored.length + ' 条尚未填写评分。所有记录都填写完成后才能确认。',
                                                        details: [
                                                            '以下人员尚未填写评分：' + names.join('、'),
                                                            '如无需对这些人员评分，请先到“编辑项目 > 调整应用人员”中取消勾选后再确认。',
                                                        ],
                                                        okText: '我知道了',
                                                    });
                                                    return;
                                                }
                                                const res = await confirmPendingScoreDetails(baseId, { year: period.year, month: period.month });
                                                setScoreDetailPage(1);
                                                await loadScoreDetails(project, 1);
                                                await loadAllScoreDetails(project);
                                                showRuleEngineNotice('success', {
                                                    title: '确认评分成功',
                                                    message: period.ym + ' 已确认 ' + (res.data.data?.count || 0) + ' 条评分记录，并已同步到业务员指标数据（metrics_targets_data）。',
                                                });
                                            } catch (e: any) {
                                                showRuleEngineNotice('error', {
                                                    title: '纭璇勫垎澶辫触',
                                                    message: e?.response?.data?.message || e?.message || '纭璇勫垎澶辫触',
                                                });
                                            }
                                        };
                                        void run();
                                    }} className="flex items-center gap-2 px-5 py-2 bg-white border border-emerald-200 text-emerald-700 rounded-xl text-sm font-bold shadow-sm hover:bg-emerald-50 transition"><CheckCircle2 className="w-4 h-4" /> 纭璇勫垎</button>
                                    <button onClick={() => {
                                        const run = async () => {
                                            const period = resolveScoreDetailPeriod();
                                            if (!period) return alert('请先选择年月');
                                            if (!confirm('确定清空 ' + period.ym + ' 下所有 PENDING 评分记录吗？')) return;
                                            try {
                                                const baseId = await resolveScoreProjectBaseId(project);
                                                if (!baseId) return alert('未找到评分项目 baseId');
                                                const res = await clearPendingScoreDetails(baseId, { year: period.year, month: period.month });
                                                setScoreDetailPage(1);
                                                await loadScoreDetails(project, 1);
                                                await loadAllScoreDetails(project);
                                                alert(period.ym + ' 已清空 ' + (res.data.data?.count || 0) + ' 条 PENDING 记录');
                                            } catch (e: any) {
                                                alert(e?.response?.data?.message || e?.message || '清空待评分失败');
                                            }
                                        };
                                        void run();
                                    }} className="flex items-center gap-2 px-5 py-2 bg-white border border-red-200 text-red-600 rounded-xl text-sm font-bold shadow-sm hover:bg-red-50 transition"><Trash2 className="w-4 h-4" /> 娓呯┖寰呰瘎鍒</button>
                                    <button onClick={() => {
                                        setIsEditingScoreProject(true);
                                        setScoreName(project.name);
                                        setScoreDesc(project.desc);
                                        setScoreVarKey(project.variableKey || '');
                                        setScoreMax(String(project.max ?? ''));
                                        setScoreType(project.type === '等级制' ? 'GRADE' : 'NUMERIC');
                                        const pm = normalizeMonthValue(targetPeriod) || targetPeriod;
                                        setScorePeriodStart((project as { periodStart?: string }).periodStart || pm);
                                        setScorePeriodEnd((project as { periodEnd?: string }).periodEnd || (project as { periodStart?: string }).periodStart || pm);
                                        setSelectedUserIds(project.items.map(i => String(i.userId)));
                                        setTempScores({});
                                        const initSelectionFromDb = async () => {
                                            const allRows = await loadAllScoreDetails(project);
                                            const importedUserIds = allRows
                                                .map(it => staffByName.get(String(it.staff_name || '').trim())?.id)
                                                .filter((id): id is number => id !== undefined && id !== null)
                                                .map(String);
                                            // 鏁版嵁搴撴湁璁板綍鏃朵互鏁版嵁搴撲负鍑嗭紙娓呯┖寰呰瘎鍒嗗悗宸插垹闄ょ殑璁板綍涓嶄細鍐嶅嚭鐜帮級
                                            // 鏁版嵁搴撴棤璁板綍鏃朵负鏂板缓椤圭洰灏氭湭瀵煎叆锛屽洖閫€鍒版湰鍦?project.items
                                            if (importedUserIds.length > 0) {
                                                setSelectedUserIds(importedUserIds);
                                            } else {
                                                setSelectedUserIds(project.items.map((i: any) => String(i.userId)));
                                            }
                                        };
                                        void initSelectionFromDb();
                                    }} className="flex items-center gap-2 px-5 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold shadow-sm hover:bg-gray-50 transition"><Settings className="w-4 h-4" /> 编辑项目</button>
                                    <button onClick={(e) => {
                                        e.stopPropagation();
                                        if (confirm('确定要删除评分项目“' + project.name + '”吗？此操作不可撤销。')) {
                                            const doDelete = async () => {
                                                let baseId = project.baseId as number | undefined;
                                                if (!baseId) {
                                                    try {
                                                        const res = await getScoreBases({ department: calculationScope?.department });
                                                        const matched = (res.data.data?.items || []).find(b =>
                                                            b.name === project.name || (project.variableKey && b.variable_key === project.variableKey)
                                                        );
                                                        baseId = matched?.id;
                                                    } catch {
                                                        // ignore
                                                    }
                                                }
                                                if (baseId) {
                                                    try { await deleteScoreBase(Number(baseId)); } catch { /* ignore */ }
                                                }
                                            };
                                            void doDelete();
                                            setSystemConfigs(prev => prev.filter(c =>
                                                !((c.type === 'score_project' || c.type === 'score') && c.extraParams?.configName === project.name)
                                            ));
                                            setViewingProjectName(null);
                                        }
                                    }} className="p-2.5 bg-white border border-red-100 text-red-500 rounded-xl hover:bg-red-50 transition shadow-sm" title="鍒犻櫎椤圭洰"><Trash2 className="w-4 h-4" /></button>
                                </>
                            )}
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        <div className="max-w-6xl mx-auto space-y-6">
                            {isEditingScoreProject && (
                                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5 animate-slide-up">
                                    <h3 className="text-sm font-bold text-gray-800 border-b border-gray-100 pb-3 flex items-center gap-2"><Settings className="w-4 h-4 text-indigo-500" /> 鍩虹閰嶇疆淇敼</h3>
                                    <div className="grid grid-cols-2 gap-6">
                                        <div className="col-span-2"><label className="text-xs font-bold text-gray-500 mb-1.5 block">椤圭洰鍚嶇О</label><input value={scoreName} onChange={e => setScoreName(e.target.value)} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30" /></div>
                                        <div className="col-span-2"><label className="text-xs font-bold text-gray-500 mb-1.5 block">鍙橀噺鍚嶅畾涔?(Variable Key)</label><input value={scoreVarKey} onChange={e => setScoreVarKey(e.target.value.toLowerCase().replace(/\s/g, '_'))} placeholder="e.g. manager_score" className="w-full border border-gray-200 rounded-xl p-2.5 text-sm font-mono outline-none focus:ring-2 focus:ring-indigo-500/30" /></div>
                                        <div className="col-span-2"><label className="text-xs font-bold text-gray-500 mb-1.5 block">鎻忚堪璇存槑</label><textarea value={scoreDesc} onChange={e => setScoreDesc(e.target.value)} rows={2} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 resize-none" /></div>
                                        <div className="col-span-2 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
                                            <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
                                                <Clock className="w-4 h-4 text-indigo-500 shrink-0" /> 璇勫垎鍛ㄦ湡閰嶇疆
                                            </div>
                                            <p className="text-xs text-gray-500">修改后将同步更新 score_base 的周期字段。</p>
                                            <div className="flex flex-wrap gap-2">
                                                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-900">开始月份: {normalizeMonthValue(scorePeriodStart) || '-'}</span>
                                                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-900">结束月份: {normalizeMonthValue(scorePeriodEnd) || '-'}</span>
                                                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-bold text-gray-700">周期范围: {normalizeMonthValue(scorePeriodStart) || '-'} 至 {normalizeMonthValue(scorePeriodEnd) || '-'}</span>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <div>
                                                    <label className="text-xs font-bold text-gray-500 mb-1.5 block">开始月份</label>
                                                    <MonthDimensionPicker tone="indigo" value={scorePeriodStart} onChange={(v) => setScorePeriodStart(normalizeMonthValue(v) || v)} className="w-full max-w-none" />
                                                </div>
                                                <div>
                                                    <label className="text-xs font-bold text-gray-500 mb-1.5 block">结束月份</label>
                                                    <MonthDimensionPicker tone="indigo" value={scorePeriodEnd} onChange={(v) => setScorePeriodEnd(normalizeMonthValue(v) || v)} className="w-full max-w-none" />
                                                </div>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-2 block">评分制式</label>
                                            <div className="flex bg-gray-100/80 p-1.5 rounded-xl border border-gray-200/50">
                                                <button onClick={() => setScoreType('NUMERIC')} className={'flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ' + (scoreType === 'NUMERIC' ? 'bg-white text-indigo-600 shadow-sm border border-gray-200/50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50')}><Hash className="w-3.5 h-3.5" /> 分值制</button>
                                                <button onClick={() => setScoreType('GRADE')} className={'flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ' + (scoreType === 'GRADE' ? 'bg-white text-indigo-600 shadow-sm border border-gray-200/50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50')}><Award className="w-3.5 h-3.5" /> 等级制</button>
                                            </div>
                                        </div>
                                        {scoreType === 'NUMERIC' && (<div><label className="text-xs font-bold text-gray-500 mb-1.5 block">璇勫垎婊″垎 (Max)</label><input type="text" value={scoreMax} onWheel={e => e.currentTarget.blur()} onChange={e => setScoreMax(normalizeScoreMaxInput(e.target.value))} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 font-mono bg-gray-50" /></div>)}
                                    </div>
                                </div>
                            )}
                            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col h-[600px]">
                                <div className="p-4 border-b border-gray-100 bg-gray-50/50 flex flex-wrap items-center gap-3 justify-between">
                                    <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2"><UserIcon className="w-4 h-4 text-indigo-500" /> {isEditingScoreProject ? '璋冩暣搴旂敤浜哄憳' : '搴旂敤浜哄憳鍒楄〃'}</h3>
                                    <div className="flex items-center gap-3">
                                        <MonthDimensionPicker
                                            value={scoreDetailYearMonth}
                                            onChange={(v) => {
                                                setScoreDetailYearMonth(v);
                                                setScoreDetailPage(1);
                                            }}
                                            placeholder="閫夋嫨骞存湀"
                                            allowClear={false}
                                            tone="indigo"
                                            className="max-w-[180px]"
                                            minMonth={normalizeMonthValue(isEditingScoreProject ? scorePeriodStart : (project as any).periodStart) || undefined}
                                            maxMonth={normalizeMonthValue(isEditingScoreProject ? scorePeriodEnd : (project as any).periodEnd) || undefined}
                                        />
                                        {isEditingScoreProject && (
                                            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold text-indigo-700">
                                                当前调整月份：{normalizeMonthValue(scoreDetailYearMonth) || normalizeMonthValue(targetPeriod) || currentMonthInShanghai()}
                                            </span>
                                        )}
                                        <select value={scoreFilterDept} onChange={e => setScoreFilterDept(e.target.value)} className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none bg-white"><option value="">鍏ㄩ儴閮ㄩ棬</option>{scoreDepartments.map(d => <option key={d} value={d}>{d}</option>)}</select>
                                        <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input placeholder="鎼滅储浜哄憳濮撳悕..." value={scoreSearchUser} onChange={e => setScoreSearchUser(e.target.value)} className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm w-48 outline-none" /></div>
                                    </div>
                                </div>
                                <div className="flex-1 overflow-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className={'bg-gray-50/80 border-b border-gray-200 sticky top-0 ' + (showImportScore ? 'z-0' : 'z-10')}>
                                            <tr>
                                                {isEditingScoreProject && (
                                                    <th className="px-5 py-3 w-12">
                                                        <input
                                                            type="checkbox"
                                                            checked={isAllSelected}
                                                            onChange={e => {
                                                                if (e.target.checked) {
                                                                    setSelectedUserIds(Array.from(new Set([...selectedUserIds, ...allFilteredUserIds])));
                                                                    return;
                                                                }
                                                                setSelectedUserIds(selectedUserIds.filter(id => !(allFilteredUserIds.includes(id) && !lockedSelectedUserIds.has(id))));
                                                            }}
                                                            className="w-4 h-4 text-indigo-600 rounded"
                                                        />
                                                    </th>
                                                )}
                                                {!isEditingScoreProject && (
                                                    <th className="px-5 py-3 w-12">
                                                        <input
                                                            type="checkbox"
                                                            checked={isAllPageScoreDetailsSelected}
                                                            onChange={e => {
                                                                if (e.target.checked) {
                                                                    setSelectedScoreDetailIds(new Set(pageScoreDetailIds));
                                                                    return;
                                                                }
                                                                setSelectedScoreDetailIds(new Set());
                                                            }}
                                                            className="w-4 h-4 text-indigo-600 rounded"
                                                        />
                                                    </th>
                                                )}
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500">姓名</th>
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500">部门</th>
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500">岗位</th>
                                                {!isEditingScoreProject && <th className="px-5 py-3 text-xs font-bold text-gray-500">年份</th>}
                                                {!isEditingScoreProject && <th className="px-5 py-3 text-xs font-bold text-gray-500">月份</th>}
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500">评分状态</th>
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500 text-right w-44">{project.type === '等级制' ? '等级' : ('分数（' + project.max + '分）')}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {(isEditingScoreProject
                                                ? filteredScoreTableUsers
                                                : (isLoadingScoreDetails
                                                    ? []
                                                    : scoreDetailRows
                                                  )
                                                ).map((row: any) => {
                                                const isUser = !!row.id && !row.metricId;
                                                const isBackendDetail = !isEditingScoreProject && row && typeof row.staff_name === 'string' && !row.metricId;
                                                const u = isBackendDetail
                                                    ? { id: row.id, name: row.staff_name, department: row.department, position: row.position }
                                                    : (isUser ? row : row._user);
                                                const config = isUser ? project.items.find(i => String(i.userId) === String(u.id)) : row;
                                                const isSelected = u && selectedUserIds.includes(String(u.id));
                                                const isBackendSelected = isBackendDetail && selectedScoreDetailIds.has(Number(row.id));

                                                if (!u) return null;

                                                const rowKey = isBackendDetail ? 'detail_' + row.id : 'user_' + u.id;
                                                const rowClassName = [
                                                    'hover:bg-indigo-50/30',
                                                    'transition-colors',
                                                    isEditingScoreProject ? 'cursor-pointer' : '',
                                                    (isSelected && isEditingScoreProject) ? 'bg-indigo-50/50' : '',
                                                    isBackendSelected ? 'bg-indigo-50/40' : ''
                                                ].filter(Boolean).join(' ');
                                                const handleRowClick = () => {
                                                    if (isEditingScoreProject) {
                                                        setSelectedUserIds(prev => {
                                                            // 已确认(APPROVED)的用户不允许取消勾选
                                                            if (isSelected && lockedSelectedUserIds.has(String(u.id))) return prev;
                                                            return isSelected ? prev.filter(id => String(id) !== String(u.id)) : [...prev, String(u.id)];
                                                        });
                                                    }
                                                };

                                                return (
                                                    <tr key={rowKey} className={rowClassName} onClick={handleRowClick}>
                                                        {isEditingScoreProject && (
                                                            <td className="px-5 py-3">
                                                                <input type="checkbox" checked={isSelected} readOnly disabled={lockedSelectedUserIds.has(String(u.id))} className={'w-4 h-4 text-indigo-600 rounded pointer-events-none ' + (lockedSelectedUserIds.has(String(u.id)) ? 'opacity-50 cursor-not-allowed' : '')} />
                                                            </td>
                                                        )}
                                                        {!isEditingScoreProject && isBackendDetail && (
                                                            <td className="px-5 py-3">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isBackendSelected}
                                                                    onChange={e => {
                                                                        const id = Number(row.id);
                                                                        setSelectedScoreDetailIds(prev => {
                                                                            const next = new Set(prev);
                                                                            if (e.target.checked) next.add(id);
                                                                            else next.delete(id);
                                                                            return next;
                                                                        });
                                                                    }}
                                                                    className="w-4 h-4 text-indigo-600 rounded"
                                                                />
                                                            </td>
                                                        )}
                                                        <td className="px-5 py-3 font-bold text-gray-900">{u.name}</td>
                                                        <td className="px-5 py-3 text-gray-500 text-xs">{u.department || '-'}</td>
                                                        <td className="px-5 py-3 text-gray-400 text-xs font-medium">{u.position || '-'}</td>
                                                        {!isEditingScoreProject && <td className="px-5 py-3 text-gray-500 text-xs">{row.year || '-'}</td>}
                                                        {!isEditingScoreProject && <td className="px-5 py-3 text-gray-500 text-xs">{row.month ? row.month + '月' : '-'}</td>}
                                                        <td className="px-5 py-3">
                                                            {isEditingScoreProject ? (() => {
                                                                // 编辑模式下展示数据库实际评分状态
                                                                const dbDetail = scoreDetailLatestByUserId.get(String(u.id));
                                                                if (dbDetail) {
                                                                    return <span className={'px-2 py-0.5 rounded-full text-[10px] font-bold border ' + backendScoreStatusClassName(dbDetail.score_status)}>{backendScoreStatusLabel(dbDetail.score_status)}</span>;
                                                                }
                                                                return isSelected ? <span className="text-amber-500 text-[10px]">待分配</span> : <span className="text-gray-300 text-[10px]">未分配</span>;
                                                            })() : isBackendDetail ? (
                                                                <span className={'px-2 py-0.5 rounded-full text-[10px] font-bold border ' + backendScoreStatusClassName(row.score_status)}>
                                                                    {backendScoreStatusLabel(row.score_status)}
                                                                </span>
                                                            ) : config ? (
                                                                <span className={'px-2 py-0.5 rounded-full text-[10px] font-bold border ' + (config.status === 'approved' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100')}>
                                                                    {config.status === 'approved' ? '已评分' : '审核中'}
                                                                </span>
                                                            ) : (
                                                                <span className="text-gray-300 text-[10px]">未分配</span>
                                                            )}
                                                        </td>
                                                        <td className="px-5 py-3 text-right w-44" onClick={e => e.stopPropagation()}>
                                                            {isEditingScoreProject ? (() => {
                                                                // 编辑模式下只读展示数据库实际分数，不支持修改
                                                                if (!isSelected) return <span className="text-gray-300">--</span>;
                                                                const dbDetail = scoreDetailLatestByUserId.get(String(u.id));
                                                                if (dbDetail) {
                                                                    return <span className="font-mono font-bold text-gray-700">
                                                                        {project.type === '等级制'
                                                                            ? (dbDetail.grade || <span className="text-amber-500 opacity-60">待评分</span>)
                                                                            : (dbDetail.score_value ?? <span className="text-amber-500 opacity-60">待评分</span>)}
                                                                    </span>;
                                                                }
                                                                return <span className="text-amber-500 opacity-60">待评分</span>;
                                                            })() : isBackendDetail ? (
                                                                editingDetailId === row.id ? (
                                                                    <div className="flex items-center justify-end gap-2 min-w-[220px]">
                                                                        {project.type === '等级制' ? (                                                                        {['PENDING', 'REJECTED'].includes(String(row.score_status || '').toUpperCase()) && (
                                                                            <button
                                                                                onClick={() => handleStartEditDetail(row)}
                                                                                className="inline-flex items-center justify-center w-8 h-8 text-blue-500 hover:bg-blue-50 rounded-lg transition"
                                                                                title="修改"
                                                                            >
                                                                                <Edit2 className="w-3.5 h-3.5" />
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                )
                                                            ) : (
                                                                <span className="font-mono font-bold text-gray-700">
                                                                    {config?.status === 'approved'
                                                                        ? (config.extraParams?.scoreType === 'GRADE' ? config.extraParams.grade : config.value)
                                                                        : (config ? <span className="text-amber-500 opacity-60">待评分</span> : '--')}
                                                                </span>
                                                            )}                                                                        <option value="">待评分</option>
                                                                                <option value="A">A</option>
                                                                                <option value="B">B</option>
                                                                                <option value="C">C</option>
                                                                                <option value="D">D</option>
                                                                                <option value="E">E</option>
                                                                            </select>
                                                                        ) : (
                                                                            <input
                                                                                type="number"
                                                                                min={0}
                                                                                max={project.max}
                                                                                value={scoreDetailDrafts[row.id]?.scoreValue ?? editingScoreValue ?? ''}
                                                                                onChange={e => {
                                                                                    const nextValue = e.target.value ? Number(e.target.value) : null;
                                                                                    setEditingScoreValue(nextValue);
                                                                                    setScoreDetailDrafts(prev => ({
                                                                                        ...prev,
                                                                                        [row.id]: {
                                                                                            scoreValue: nextValue,
                                                                                            grade: prev[row.id]?.grade ?? row.grade ?? '',
                                                                                        },
                                                                                    }));
                                                                                }}
                                                                                onBlur={() => handleSaveDetail(row.id, project)}
                                                                                onKeyDown={e => { if (e.key === 'Enter') handleSaveDetail(row.id, project); }}
                                                                                className="h-11 w-28 border border-indigo-300 rounded-xl px-3 text-sm text-right font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500/30 bg-white shadow-sm"
                                                                            />
                                                                        )}
                                                                    </div>
                                                                ) : (
                                                                    <div className="flex items-center justify-end gap-2">
                                                                        <span className="font-mono font-bold text-gray-700">
                                                                            {project.type === '等级制'
                                                                                ? (row.grade || <span className="text-amber-500 opacity-60">待评分</span>)
                                                                                : (row.score_value ?? <span className="text-amber-500 opacity-60">待评分</span>)}
                                                                        </span>
                                                                        {['PENDING', 'REJECTED'].includes(String(row.score_status || '').toUpperCase()) && (
                                         <div className="bg-wh                    <div className="bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center shadow-sm flex-shrink-0 z-10">
                        <div className="flex items-center gap-4">
                            <button onClick={() => setIsAddingScoreApp(false)} className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors"><ArrowLeft className="w-5 h-5" /></button>
                            <div><h2 className="text-xl font-black text-gray-900 flex items-center gap-2">发起评分申请</h2><p className="text-xs text-gray-500 mt-1">配置评分基础信息，并批量选择需要参与评分的人员</p></div>
                        </div>
                        <div className="flex items-center gap-3"><button onClick={() => setIsAddingScoreApp(false)} className="px-5 py-2 hover:bg-gray-200 rounded-xl text-sm font-medium text-gray-700 transition">取消</button><button onClick={handleAddScoreConfig} className="flex items-center gap-2 px-6 py-2 bg-amber-600 text-white rounded-xl text-sm font-bold shadow-sm hover:bg-amber-700 transition"><Send className="w-4 h-4" /> 提交申请 ({selectedUserIds.length}人)</button></div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        <div className="max-w-6xl mx-auto space-y-6">
                            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
                                <h3 className="text-sm font-bold text-gray-800 border-b border-gray-100 pb-3 flex items-center gap-2"><Settings className="w-4 h-4 text-amber-500" /> 评分基础设置</h3>��分基础设置</h3>><Settings className="w-4 h-4 text-amber-500" /> 评分基础设置</h3>          </span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                    {!isEditingScoreProject && (
                                        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
                                            <div className="text-xs text-gray-500">
                                                共 {scoreDetailTotal} 条 · 第 {scoreDetailPage} / {Math.max(1, Math.ceil(scoreDetailTotal / scoreDetailPageSize))} 页
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-gray-400 whitespace-nowrap">每页</span>
                                                    <select
                                                        value={scoreDetailPageSize}
                                                        onChange={(e) => {
                                                            const next = Number(e.target.value);
                                                            setScoreDetailPageSize(next);
                                                            setScoreDetailPage(1);
                                                        }}
                                                        className="border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none bg-white"
                                                    >
                                                        {scoreDetailPageSizeOptions.map(s => (
                                                            <option key={s} value={s}>{s}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <button
                                                    disabled={scoreDetailPage <= 1 || isLoadingScoreDetails}
                                                    onClick={() => setScoreDetailPage(p => Math.max(1, p - 1))}
                                                    className={'px-3 py-1.5 text-xs rounded-lg border transition ' + (scoreDetailPage <= 1 || isLoadingScoreDetails ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100')}
                                                >
                                                    上一页
                                                </button>
                                                <button
                                                    disabled={scoreDetailPage >= Math.max(1, Math.ceil(scoreDetailTotal / scoreDetailPageSize)) || isLoadingScoreDetails}
                                                    onClick={() => setScoreDetailPage(p => Math.min(Math.max(1, Math.ceil(scoreDetailTotal / scoreDetailPageSize)), p + 1))}
                                                    className={'px-3 py-1.5 text-xs rounded-lg border transition ' + (scoreDetailPage >= Math.max(1, Math.ceil(scoreDetailTotal / scoreDetailPageSize)) || isLoadingScoreDetails ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100')}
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
                </div>
            );
        };

        if (viewingProjectName) return renderScoreProjectDetail();
        if (isAddingScoreApp) {
            return (
                <div className="fixed inset-0 z-50 bg-gray-50 flex flex-col animate-fade-in overflow-hidden">
                    <div className="bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center shadow-sm flex-shrink-0 z-10">
                        <div className="flex items-center gap-4">
                            <button onClick={() => setIsAddingScoreApp(false)} className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors"><ArrowLeft className="w-5 h-5" /></button>
                            <div><h2 className="text-xl font-black text-gray-900 flex items-center gap-2">鍙戣捣璇勫垎鐢宠</h2><p className="text-xs text-gray-500 mt-1">閰嶇疆璇勫垎鍩虹淇℃伅锛屽苟鎵归噺閫夋嫨闇€瑕佸弬涓庤瘎鍒嗙殑浜哄憳</p></div>
                        </div>
                        <div className="flex items-center gap-3"><button onClick={() => setIsAddingScoreApp(false)} className="px-5 py-2 hover:bg-gray-200 rounded-xl text-sm font-medium text-gray-700 transition">鍙栨秷</button><button onClick={handleAddScoreConfig} className="flex items-center gap-2 px-6 py-2 bg-amber-600 text-white rounded-xl text-sm font-bold shadow-sm hover:bg-amber-700 transition"><Send className="w-4 h-4" /> 鎻愪氦鐢宠 ({selectedUserIds.length}浜?</button></div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        <div className="max-w-6xl mx-auto space-y-6">
                            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
                                <h3 className="text-sm font-bold text-gray-800 border-b border-gray-100 pb-3 flex items-center gap-2"><Settings className="w-4 h-4 text-amber-500" /> 璇勫垎鍩虹璁剧疆</h3>
                                <div className="grid grid-cols-2 gap-6">
                                    <div className="col-span-2"><label className="text-xs font-bold text-gray-500 mb-1.5 block">璇勫垎椤圭洰鍚嶇О <span className="text-red-400">*</span></label><input value={scoreName} onChange={e => setScoreName(e.target.value)} placeholder="e.g. 10鏈堜富绠￠瀵煎姏璇勫垎" className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition" /></div>
                                    <div className="col-span-2"><label className="text-xs font-bold text-gray-500 mb-1.5 block">鍙橀噺鍚嶅畾涔?(Variable Key)</label><input value={scoreVarKey} onChange={e => setScoreVarKey(e.target.value.toLowerCase().replace(/\s/g, '_'))} placeholder="e.g. manager_score" className="w-full border border-gray-200 rounded-xl p-2.5 text-sm font-mono outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition" /></div>
                                    <div className="col-span-2"><label className="text-xs font-bold text-gray-500 mb-1.5 block">鎻忚堪璇存槑</label><textarea value={scoreDesc} onChange={e => setScoreDesc(e.target.value)} placeholder="绠€瑕佹弿杩版湰娆¤瘎鍒嗙殑渚濇嵁鎴栬姹?.." rows={2} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition resize-none" /></div>
                                    <div className="col-span-2 rounded-2xl border border-amber-100 bg-amber-50/50 p-4 space-y-3">
                                        <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
                                            <Clock className="w-4 h-4 text-amber-500 shrink-0" /> 璇勫垎鍛ㄦ湡閰嶇疆
                                        </div>
                                        <p className="text-xs text-gray-500">寮€濮嬩笌缁撴潫鏈堜唤涓洪」鐩敓鏁堝尯闂达紙涓婃捣鏃跺尯鑷劧鏈堬級锛屽皢鍐欏叆 score_base 骞跺湪鍒楄〃涓睍绀恒€</p>
                                        <div className="flex flex-wrap gap-2">
                                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-900">开始月份: {normalizeMonthValue(scorePeriodStart) || '-'}</span>
                                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-900">结束月份: {normalizeMonthValue(scorePeriodEnd) || '-'}</span>
                                            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-bold text-gray-700">周期范围: {normalizeMonthValue(scorePeriodStart) || '-'} 至 {normalizeMonthValue(scorePeriodEnd) || '-'}</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block">寮€濮嬫湀浠</label>
                                                <MonthDimensionPicker tone="amber" value={scorePeriodStart} onChange={(v) => setScorePeriodStart(normalizeMonthValue(v) || v)} className="w-full max-w-none" />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-500 mb-1.5 block">缁撴潫鏈堜唤</label>
                                                <MonthDimensionPicker tone="amber" value={scorePeriodEnd} onChange={(v) => setScorePeriodEnd(normalizeMonthValue(v) || v)} className="w-full max-w-none" />
                                            </div>
                                        </div>
                                    </div>
                                    <div><label className="text-xs font-bold text-gray-500 mb-2 block">评分制式</label><div className="flex bg-gray-100/80 p-1.5 rounded-xl border border-gray-200/50">
                                        <button onClick={() => setScoreType('NUMERIC')} className={'flex-1 py-1 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ' + (scoreType === 'NUMERIC' ? 'bg-white text-amber-600 shadow-sm border border-gray-200/50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50')}><Hash className="w-3.5 h-3.5" /> 分值制</button>
                                        <button onClick={() => setScoreType('GRADE')} className={'flex-1 py-1 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ' + (scoreType === 'GRADE' ? 'bg-white text-amber-600 shadow-sm border border-gray-200/50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50')}><Award className="w-3.5 h-3.5" /> 等级制</button>
                                    </div></div>
                                    {scoreType === 'NUMERIC' && (<div><label className="text-xs font-bold text-gray-500 mb-1.5 block">评分满分 (Max)</label><input type="text" value={scoreMax} onWheel={e => e.currentTarget.blur()} onChange={e => setScoreMax(normalizeScoreMaxInput(e.target.value))} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition font-mono bg-gray-50" /></div>)}
                                </div>
                            </div>
                            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col h-[500px]">
                                <div className="p-4 border-b border-gray-100 bg-gray-50/50 flex flex-wrap items-center gap-3 justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className="relative">
                                            <Search className="absolute left-3 top-1/2 -reverse-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                            <input value={scoreSearchUser} onChange={e => setScoreSearchUser(e.target.value)} placeholder="鎼滅储浜哄憳濮撳悕..." className="pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm w-48 focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 outline-none transition" />
                                        </div>
                                        <select value={scoreFilterDept} onChange={e => setScoreFilterDept(e.target.value)} className="border border-gray-200 rounded-xl p-2 text-sm focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 outline-none transition bg-white text-gray-600">
                                            <option value="">鎵€鏈夐儴闂</option>
                                            {scoreDepartments.map(d => <option key={d} value={d}>{d}</option>)}
                                        </select>
                                        <select value={scoreFilterGroup} onChange={e => setScoreFilterGroup(e.target.value)} className="border border-gray-200 rounded-xl p-2 text-sm focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 outline-none transition bg-white text-gray-600">
                                            <option value="">鎵€鏈夊皬缁</option>
                                            {scoreGroups.map(g => <option key={g} value={g}>{g}</option>)}
                                        </select>
                                        <select value={scoreFilterRole} onChange={e => setScoreFilterRole(e.target.value)} className="border border-gray-200 rounded-xl p-2 text-sm focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 outline-none transition bg-white text-gray-600">
                                            <option value="">鎵€鏈夊矖浣</option>
                                            {scorePositions.map(r => <option key={r} value={r}>{r}</option>)}
                                        </select>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button onClick={() => setSelectedUserIds(filteredScoreTableUsers.map(u => String(u.id)))} className="text-[10px] font-bold text-amber-600 hover:text-amber-700 px-2 py-1 bg-amber-50 rounded-lg transition-colors border border-amber-100">鍏ㄩ€夋湰椤</button>
                                        <button onClick={() => setSelectedUserIds([])} className="text-[10px] font-bold text-gray-500 hover:text-gray-600 px-2 py-1 bg-gray-100 rounded-lg transition-colors border border-gray-200">娓呯┖宸查€</button>
                                    </div>
                                </div>
                                <div className="flex-1 overflow-y-auto">
                                    <table className="w-full text-left border-collapse">
                                        <thead className="sticky top-0 bg-gray-50/95 backdrop-blur-sm z-10 border-b border-gray-200">
                                            <tr>
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase w-10">
                                                    <div className="flex items-center">
                                                        <input type="checkbox" checked={selectedUserIds.length === filteredScoreTableUsers.length && filteredScoreTableUsers.length > 0} onChange={e => e.target.checked ? setSelectedUserIds(filteredScoreTableUsers.map(u => String(u.id))) : setSelectedUserIds([])} className="w-4 h-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500" />
                                                    </div>
                                                </th>
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">濮撳悕</th>
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">閮ㄩ棬</th>
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">灏忕粍</th>
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">宀椾綅</th>
                                                <th className="px-5 py-3 text-xs font-bold text-gray-500 uppercase">褰撳墠瀛樺湪鐨勮瘎鍒嗛」 (鏈綊妗?</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {filteredScoreTableUsers.map(u => {
                                                const isSelected = selectedUserIds.includes(String(u.id));
                                                const existingScores = systemConfigs.filter(sc => sc.type === 'score' && String(sc.userId) === String((u as any).id) && sc.status !== 'approved');

                                                return (
                                                    <tr
                                                        key={u.id}
                                                        className={'hover:bg-indigo-50/30 transition-colors cursor-pointer ' + (isSelected ? 'bg-indigo-50/50' : '')}
                                                        onClick={() => {
                                                            setSelectedUserIds(prev =>
                                                                isSelected ? prev.filter(id => id !== String(u.id)) : [...prev, String(u.id)]
                                                            );
                                                        }}
                                                    >
                                                        <td className="px-5 py-3">
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                readOnly
                                                                className="w-4 h-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500 pointer-events-none"
                                                            />
                                                        </td>
                                                        <td className="px-5 py-3">
                                                            <div className="flex items-center gap-2">
                                                                <div className="w-7 h-7 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-700 font-bold text-xs">{u.name.charAt(0)}</div>
                                                                <span className="font-bold text-gray-900">{u.name}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-5 py-3 text-gray-500 text-xs">{(u as any).department || '-'}</td>
                                                        <td className="px-5 py-3 text-gray-500 text-xs">{(u as any).group || '-'}</td>
                                                        <td className="px-5 py-3">
                                                            <span className="bg-gray-100 text-gray-600 px-2 py-0.5 rounded text-[10px] font-bold border border-gray-200">{(u as any).position || '-'}</span>
                                                        </td>
                                                        <td className="px-5 py-3">
                                                            {existingScores.length > 0 ? (
                                                                <div className="flex flex-wrap gap-1">
                                                                    {existingScores.slice(0, 3).map(es => (
                                                                        <span key={es.id} className="text-[10px] bg-amber-50 text-amber-700 border border-amber-100 px-1.5 py-0.5 rounded truncate max-w-[120px]" title={es.extraParams?.configName}>
                                                                            {es.extraParams?.configName || '未命名'}
                                                                        </span>
                                                                    ))}
                                                                    {existingScores.length > 3 && <span className="text-[10px] text-gray-400">+{existingScores.length - 3}</span>}
                                                                </div>
                                                            ) : (
                                                                <span className="text-gray-300 text-xs">-</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                            {filteredScoreTableUsers.length === 0 && (
                                                <tr>
                                                    <td colSpan={6} className="px-5 py-12 text-center text-gray-400">
                                                        <UserIcon className="w-8 h-8 opacity-20 mx-auto mb-2" />
                                                        <p className="text-sm">娌℃湁鎵惧埌鍖归厤鐨勪汉鍛</p>
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="p-3 bg-gray-50 border-t border-gray-200 text-xs text-gray-500 flex justify-between items-center">
                                    <span>鎬昏 {filteredScoreTableUsers.length} 浜</span>
                                    <span>宸查€? <strong className="text-indigo-600">{selectedUserIds.length}</strong> 浜</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            );
        }

        return (
            <>
            <div className="space-y-6 animate-fade-in">
                {/* Header */}
                <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
                    <div>
                        <h3 className="text-xl font-black text-gray-900">璇勫垎鐢宠涓績</h3>
                        <p className="text-xs text-gray-500 mt-1">鎸夐」鐩鐞嗚瘎鍒嗙敵璇凤紝鐐瑰嚮鍗＄墖鍙煡鐪嬭缁嗗垎鍙戝悕鍗曞強璇勫垎杩涘害銆傚彸閿偣鍑诲崱鐗囧彲鎵归噺閫夋嫨銆</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-3">
                            <MonthDimensionPicker
                                value={targetPeriod}
                                onChange={(v) => {
                                    const next = normalizeMonthValue(v);
                                    if (next) setTargetPeriod(next);
                                }}
                                tone="amber"
                                className="max-w-[200px]"
                            />
                            <div className="inline-flex items-center rounded-full border border-amber-100 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800">
                                当前维护月份: {normalizeMonthValue(targetPeriod) || targetPeriod}
                            </div>
                        </div>
                        {selectedProjectNames.length > 0 && (
                            <button onClick={() => {
                                const totalUsers = projectsAll
                                    .filter(p => selectedProjectNames.includes(p.name))
                                    .reduce((acc, p) => acc + (p?.count || 0), 0);
                                handleScoreNotify('已推送打分通知，涉及 ' + selectedProjectNames.length + ' 个项目、' + totalUsers + ' 位人员。');
                                setSelectedProjectNames([]);
                            }} className="flex items-center gap-2 px-5 py-2.5 bg-amber-500 text-white text-sm font-bold rounded-xl hover:bg-amber-600 transition shadow-sm animate-fade-in">
                                <Send className="w-4 h-4" /> 鎵撳垎鎺ㄩ€?({selectedProjectNames.length})
                            </button>
                        )}
                    <input
                        value={scoreProjectKeyword}
                        onChange={(e) => { setScoreProjectKeyword(e.target.value); setScoreProjectPage(1); }}
                        placeholder="关键词搜索（项目名称、Variable Key）"
                        className="w-72 max-w-[35vw] border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                    />
                        <button onClick={() => {
                            setIsAddingScoreApp(true);
                            setScoreName(''); setScoreDesc(''); setSelectedUserIds([]);
                            const pm = normalizeMonthValue(targetPeriod) || targetPeriod;
                            setScorePeriodStart(pm);
                            setScorePeriodEnd(pm);
                        }} className="flex items-center gap-2 px-5 py-2.5 bg-amber-600 text-white text-sm font-bold rounded-xl hover:bg-amber-700 transition shadow-md shadow-amber-200">
                            <Plus className="w-5 h-5" /> 鍒涘缓璇勫垎椤圭洰
                        </button>
                    </div>
                </div>

                {/* Project List */}
                {projects.length > 0 ? (
                    <>
                    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 border-b border-gray-100">
                                <tr>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase w-10">
                                        <input
                                            type="checkbox"
                                            checked={projects.length > 0 && projects.every(p => selectedProjectNames.includes(p.name))}
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    setSelectedProjectNames(Array.from(new Set([...selectedProjectNames, ...projects.map(p => p.name)])));
                                                } else {
                                                    setSelectedProjectNames(selectedProjectNames.filter(n => !projects.some(p => p.name === n)));
                                                }
                                            }}
                                            className="w-4 h-4 text-amber-600 rounded border-gray-300"
                                        />
                                    </th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">名称</th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">制式</th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">满分</th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">评分周期</th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">更新人</th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">应用部门</th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase">操作</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {projects.map(proj => {
                                    const checked = selectedProjectNames.includes(proj.name);
                                    return (
                                        <tr
                                            key={proj.name}
                                            className={'transition-colors hover:bg-gray-50/70 ' + (checked ? 'bg-amber-50/40' : '')}
                                        >
                                            <td className="px-5 py-4">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => setSelectedProjectNames(prev => checked ? prev.filter(n => n !== proj.name) : [...prev, proj.name])}
                                                    className="w-4 h-4 text-amber-600 rounded border-gray-300"
                                                />
                                            </td>
                                            <td className="px-5 py-4">
                                                <button
                                                    onClick={() => {
                                                        const defaultYm = normalizeMonthValue(targetPeriod) || currentMonthInShanghai();
                                                        setScoreDetailYearMonth(defaultYm);
                                                        setViewingProjectName(proj.name);
                                                    }}
                                                    className="font-bold text-gray-900 hover:text-amber-700 transition"
                                                >
                                                    {proj.name}
                                                </button>
                                                {proj.desc && <div className="text-xs text-gray-400 truncate max-w-[260px] mt-0.5">{proj.desc}</div>}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span className={'text-[10px] font-bold px-2 py-1 rounded-lg border ' + (proj.type === '等级制' ? 'bg-purple-50 text-purple-600 border-purple-100' : 'bg-blue-50 text-blue-600 border-blue-100')}>
                                                    {proj.type}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 text-xs text-gray-600">
                                                {proj.type === '等级制' ? (
                                                    <span className="text-gray-400">-</span>
                                                ) : proj.maxScore !== null && proj.maxScore !== undefined ? (
                                                    <span>{proj.maxScore}分</span>
                                                ) : (
                                                    <span className="text-gray-400">-</span>
                                                )}
                                            </td>
                                            <td className="px-5 py-4 text-xs text-gray-500">
                                                {proj.periodStart && proj.periodEnd ? proj.periodStart + ' 至 ' + proj.periodEnd : <span className="text-gray-300">未设置</span>}
                                            </td>
                                            <td className="px-5 py-4 text-xs text-gray-500">系统管理员</td>
                                            <td className="px-5 py-4 text-xs text-gray-500">{proj.department || calculationScope?.department || '-'}</td>
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={() => {
                                                            const defaultYm = normalizeMonthValue(targetPeriod) || currentMonthInShanghai();
                                                            setScoreDetailYearMonth(defaultYm);
                                                            setViewingProjectName(proj.name);
                                                            // 鍏堣繘鍏ヨ鎯呴〉锛屼繚鐣欏鍏?妯℃澘/纭绛夊畬鏁存搷浣滃叆鍙?                                                            setIsEditingScoreProject(false);
                                                            setScoreName(proj.name);
                                                            setScoreDesc(proj.desc);
                                                            setScoreVarKey(proj.variableKey || '');
                                                            setScoreMax(String(proj.max ?? ''));
                                                            setScoreType(proj.type === '等级制' ? 'GRADE' : 'NUMERIC');
                                                            const pm = normalizeMonthValue(targetPeriod) || targetPeriod;
                                                            setScorePeriodStart((proj as { periodStart?: string }).periodStart || pm);
                                                            setScorePeriodEnd((proj as { periodEnd?: string }).periodEnd || (proj as { periodStart?: string }).periodStart || pm);
                                                            setSelectedUserIds(proj.items.map(i => String(i.userId)));
                                                            const initialTemps: Record<string, { value: number, grade: string }> = {};
                                                            proj.items.forEach(item => {
                                                                initialTemps[String(item.userId)] = {
                                                                    value: item.value || 0,
                                                                    grade: item.extraParams?.grade || ''
                                                                };
                                                            });
                                                            setTempScores(initialTemps);
                                                        }}
                                                        className="text-xs font-bold text-amber-600 hover:text-amber-700"
                                                    >
                                                        缂栬緫
                                                    </button>
                                                    <button
                                                        onClick={() => handleScoreNotify('已推送“' + proj.name + '”打分通知，涉及 ' + proj.count + ' 位人员。')}
                                                        className="text-xs font-bold text-blue-600 hover:text-blue-700"
                                                    >
                                                        推送
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteScoreProject(proj.name)}
                                                        className="text-xs font-bold text-red-500 hover:text-red-600"
                                                    >
                                                        鍒犻櫎
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    {/* 椤圭洰涓诲垪琛ㄥ垎椤?*/}
                    <div className="flex items-center justify-between px-2 pt-4">
                        <div className="text-xs text-gray-500">
                            鍏?{scoreProjectsFiltered.length} 鏉?路 绗?{scoreProjectPage} / {scoreProjectsTotalPages} 椤?                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-400 whitespace-nowrap">姣忛〉</span>
                                <select
                                    value={scoreProjectPageSize}
                                    onChange={(e) => {
                                        const next = Number(e.target.value);
                                        setScoreProjectPageSize(next);
                                        setScoreProjectPage(1);
                                    }}
                                    className="border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none bg-white"
                                >
                                    {scoreProjectPageSizeOptions.map(s => (
                                        <option key={s} value={s}>{s}</option>
                                    ))}
                                </select>
                            </div>
                            <button
                                disabled={scoreProjectPage <= 1}
                                onClick={() => setScoreProjectPage(p => Math.max(1, p - 1))}
                                className={'px-3 py-1.5 text-xs rounded-lg border transition ' + (scoreProjectPage <= 1 ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100')}
                            >
                                涓婁竴椤?                            </button>
                            <button
                                disabled={scoreProjectPage >= scoreProjectsTotalPages}
                                onClick={() => setScoreProjectPage(p => Math.min(scoreProjectsTotalPages, p + 1))}
                                className={'px-3 py-1.5 text-xs rounded-lg border transition ' + (scoreProjectPage >= scoreProjectsTotalPages ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100')}
                            >
                                涓嬩竴椤?                            </button>
                        </div>
                    </div>
                    </>
                ) : (
                    <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-20 flex flex-col items-center justify-center text-gray-400">
                        <Box className="w-16 h-16 opacity-10 mb-4" />
                        <p className="text-sm">鏆傛棤璇勫垎椤圭洰锛岃鐐瑰嚮涓婃柟鎸夐挳鍙戣捣</p>
                    </div>
                )}
            </div>
            <ConfirmDialog {...dialogProps} />
        </>
        );
    };

    const renderConstantConfig = () => {
        const constants = systemConfigs.filter(c => c.type === 'parameter');

        return (
            <>
            <div className="space-y-6 animate-fade-in">
                <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <div>
                        <h3 className="text-lg font-bold text-gray-900">绯绘暟鐭╅樀 (Global Constants)</h3>
                        <p className="text-xs text-gray-500">瀹氫箟鍏ㄥ眬閫氱敤鐨勫父閲忋€佺郴鏁版垨姣斾緥锛屽疄鐜扳€滈€昏緫涓庢暟鍊煎垎绂烩€濄€</p>
                    </div>
                    <button onClick={() => setIsAdding(true)} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-bold rounded-lg hover:bg-indigo-700 transition shadow-sm">
                        <Plus className="w-4 h-4" /> 娣诲姞甯搁噺
                    </button>
                </div>

                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <h4 className="text-base font-bold text-gray-900">AI 设置</h4>
                            <p className="mt-1 text-xs text-gray-500">
                                统一维护规则助手的模型参数、撤回快照数量和内嵌知识。规则页会实时读取这里的配置。
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={handleTestAiBackend} className="px-3 py-2 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50" disabled={testingAiBackend}>
                                {testingAiBackend ? '测试中...' : '测试后台'}
                            </button>
                            <button onClick={handleTestAiModel} className="px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-medium text-indigo-700 hover:bg-indigo-100" disabled={testingAiModel}>
                                {testingAiModel ? '测试中...' : '测试模型'}
                            </button>
                            <button onClick={handleSaveAiConfig} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700">保存配置</button>
                        </div>
                    </div>
                    {aiConfigStatus && (
                        <div className="rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
                            {aiConfigStatus}
                        </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-bold text-gray-500 mb-1 block">模型接口地址</label>
                            <input value={aiConfig.baseUrl} onChange={e => setAiConfig(prev => ({ ...prev, baseUrl: e.target.value }))} className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500" placeholder="https://api.minimaxi.com/v1/chat/completions" />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-500 mb-1 block">后台接口基址</label>
                            <input value={aiConfig.backendBaseUrl} onChange={e => setAiConfig(prev => ({ ...prev, backendBaseUrl: e.target.value }))} className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500" placeholder="http://localhost:8090/api" />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-500 mb-1 block">模型名称</label>
                            <input value={aiConfig.model} onChange={e => setAiConfig(prev => ({ ...prev, model: e.target.value }))} className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500" placeholder="MiniMax-M1" />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-500 mb-1 block">撤回快照数量</label>
                            <input type="number" min={1} max={100} value={aiConfig.undoSnapshotLimit} onChange={e => setAiConfig(prev => ({ ...prev, undoSnapshotLimit: Math.max(1, Number(e.target.value || 1)) }))} className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-mono" />
                            <p className="mt-1 text-[11px] text-gray-400">每次应用 AI 修改时会记录一个快照，超过上限后自动丢弃最旧记录。</p>
                        </div>
                    </div>
                    <div>
                        <label className="text-xs font-bold text-gray-500 mb-1 block">API Key</label>
                        <input type="password" value={aiConfig.apiKey} onChange={e => setAiConfig(prev => ({ ...prev, apiKey: e.target.value }))} className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500" placeholder="请输入 API Key" />
                    </div>
                    <div className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-3 text-xs text-amber-800 leading-6">
                        <div className="font-bold">内嵌知识与 RAG 说明</div>
                        <div className="mt-1">当前系统使用的是 prompt 注入方式，不是 RAG。这里适合放稳定的小规模规则，例如 GoRules 语法、引用路径规则、patch 输出契约。</div>
                        <div className="mt-1">如果是大量、可频繁变化的业务资料，例如 Excel 规则库、部门制度、历史案例，更适合通过 RAG 先检索再注入模型。</div>
                    </div>
                    <div>
                        <label className="text-xs font-bold text-gray-500 mb-1 block">附加知识</label>
                        <textarea
                            value={aiConfig.embeddedKnowledge}
                            onChange={e => setAiConfig(prev => ({ ...prev, embeddedKnowledge: e.target.value }))}
                            className="w-full border rounded-lg p-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500 h-48 resize-y font-mono"
                            placeholder="在这里维护需要额外注入给规则助手的知识，例如 GoRules 语法、引用规范、测算约束。"
                        />
                        <p className="mt-1 text-[11px] text-gray-400">建议只放稳定规则，不要直接堆积整份业务资料；大体量资料更适合走检索式上下文。</p>
                    </div>
                </div>

                {/* Modal */}
                {isAdding && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
                        <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden">
                            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                                <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                                    <Variable className="w-5 h-5 text-indigo-600" /> 鏂板缓鍏ㄥ眬甯搁噺
                                </h3>
                                <button onClick={() => setIsAdding(false)} className="p-2 hover:bg-gray-200 rounded-full text-gray-400">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 mb-1 block">鍙傛暟 Key (鍙橀噺鍚?</label>
                                    <input
                                        value={constKey}
                                        onChange={e => setConstKey(e.target.value.toUpperCase())}
                                        placeholder="e.g. EXTRA_PROFIT_RATE"
                                        className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-indigo-600 font-bold uppercase"
                                    />
                                    <p className="text-[10px] text-gray-400 mt-1">鍦ㄥ叕寮忎腑鐩存帴寮曠敤姝?Key銆</p>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 mb-1 block">鏄剧ず鍚嶇О</label>
                                    <input
                                        value={constName}
                                        onChange={e => setConstName(e.target.value)}
                                        placeholder="e.g. 瓒呴姣涘埄鎻愭垚姣斾緥"
                                        className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 mb-1 block">鏁板€?(Value)</label>
                                    <input
                                        type="number"
                                        value={constVal}
                                        onChange={e => setConstVal(Number(e.target.value))}
                                        className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-bold"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 mb-1 block">澶囨敞璇存槑</label>
                                    <textarea
                                        value={constDesc}
                                        onChange={e => setConstDesc(e.target.value)}
                                        placeholder="鎻忚堪璇ュ弬鏁扮殑鐢ㄩ€?.."
                                        className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 h-20 resize-none"
                                    />
                                </div>
                            </div>
                            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
                                <button onClick={() => setIsAdding(false)} className="px-5 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium transition">鍙栨秷</button>
                                <button onClick={handleAddConstantConfig} className="px-6 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold shadow-sm hover:bg-indigo-700 transition">淇濆瓨鍙傛暟</button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Constants Grid */}
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-2">
                    {constants.map(config => (
                        <div key={config.id} className="bg-white p-2 rounded border border-gray-200 shadow-sm hover:shadow-md transition group relative overflow-hidden">
                            <div className="absolute top-0 left-0 w-0.5 h-full bg-indigo-500"></div>
                            <div className="flex justify-between items-start gap-1 pl-1.5">
                                <div className="flex-1 min-w-0">
                                    <h4 className="font-bold text-gray-900 text-[10px] leading-tight truncate" title={config.extraParams?.configName}>{config.extraParams?.configName}</h4>
                                    <div className="text-[8px] font-mono text-indigo-600 bg-indigo-50 px-0.5 py-0.5 rounded mt-0.5 w-fit border border-indigo-100 truncate max-w-full">
                                        {config.metricId}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={(e) => handleDeleteConfig(e, config.id)}
                                    className="text-gray-300 hover:text-red-500 p-0.5 rounded transition relative z-10 flex-shrink-0"
                                >
                                    <Trash2 className="w-3 h-3 pointer-events-none" />
                                </button>
                            </div>

                            <div className="pl-1.5 mt-1.5">
                                <div className="text-sm font-bold text-gray-800 font-mono leading-tight">
                                    {config.value}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {constants.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-64 bg-white rounded-xl border-2 border-dashed border-gray-200 text-gray-400">
                        <Variable className="w-12 h-12 text-gray-200 mb-3" />
                        <p className="text-sm font-medium">鏆傛棤鍏ㄥ眬甯搁噺</p>
                    </div>
                )}
            </div>
            <ConfirmDialog {...dialogProps} />
        </>
        );
    };

    const renderCommissionConfig = () => {
        return (
            <>
                <div className="animate-fade-in overflow-y-auto max-h-[calc(100vh-140px)] pr-1">
                    <CommissionConfigView />
                </div>
                <ConfirmDialog {...dialogProps} />
            </>
        );
    };

    const handleAddCustomParam = () => {
        if (!newParamKey.trim() || !newParamLabel.trim()) return alert('请填写参数Key和名称');
        setActivityDefs(prev => prev.map(act => {
            if (act.id !== selectedActivityId) return act;
            const existing = act.customParams || [];
            if (existing.some(p => p.key === newParamKey.trim())) { alert('该Key已存在'); return act; }
            return { ...act, customParams: [...existing, { key: newParamKey.trim(), label: newParamLabel.trim(), value: newParamValue }] };
        }));
        setNewParamKey(''); setNewParamLabel(''); setNewParamValue(0);
    };

    const handleDeleteCustomParam = (key: string, label: string) => {
        showConfirm({
            title: '删除参数',
            message: '确定要删除参数“' + label + '”吗？',
            confirmText: '删除',
            onConfirm: () => {
                setActivityDefs(prev => prev.map(act =>
                    act.id !== selectedActivityId ? act : { ...act, customParams: (act.customParams || []).filter(p => p.key !== key) }
                ));
            },
        });
    };

    const handleUpdateCustomParamValue = (key: string, value: number) => {
        setActivityDefs(prev => prev.map(act =>
            act.id !== selectedActivityId ? act : {
                ...act,
                customParams: (act.customParams || []).map(p => p.key === key ? { ...p, value } : p)
            }
        ));
    };

    const renderActivityConfig = () => {
        const currentActivity = activityDefs.find(a => a.id === selectedActivityId);

        // 棣栭〉锛氬崱鐗囧睍绀?        if (activityView === 'LIST') {
            return (
                <div className="space-y-6 animate-fade-in">
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center">
                        <div>
                            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2"><Gift className="w-6 h-6 text-purple-600" /> 娲诲姩閰嶇疆宸ュ巶</h2>
                            <p className="text-sm text-gray-500 mt-1">绠＄悊钀ラ攢娲诲姩瀹氫箟锛屾椿鍔ㄥ弬鏁板彲鍏ヨ鍒欏紩鎿庡彉閲忓尯渚涜鍒欎娇鐢ㄣ€</p>
                        </div>
                        <button onClick={() => setIsCreatingActivity(true)} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-bold rounded-lg hover:bg-indigo-700 transition shadow-sm">
                            <Plus className="w-4 h-4" /> 鏂板缓娲诲姩
                        </button>
                    </div>

                    {activityDefs.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            {activityDefs.map(act => (
                                <div key={act.id}
                                    onClick={() => { setSelectedActivityId(act.id); setActivityView('DETAIL'); }}
                                    className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm hover:shadow-lg hover:border-purple-300 transition cursor-pointer group relative overflow-hidden flex flex-col min-h-[160px]"
                                >
                                    <div className="absolute top-0 left-0 w-1 h-full bg-purple-500" />
                                    <div className="flex justify-between items-start mb-3">
                                        <div className="w-10 h-10 bg-purple-50 rounded-xl flex items-center justify-center text-purple-600 group-hover:scale-110 transition">
                                            <Gift className="w-5 h-5" />
                                        </div>
                                        <span className={'text-[10px] px-2 py-0.5 rounded-full font-bold border ' + (act.status === 'active' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-gray-50 text-gray-500 border-gray-200')}>
                                            {act.status === 'active' ? '进行中' : '已结束'}
                                        </span>
                                    </div>
                                    <h3 className="font-bold text-gray-900 group-hover:text-purple-700 transition mb-1">{act.name}</h3>
                                    <p className="text-xs text-gray-400 line-clamp-2 flex-1">{act.description || '暂无描述'}</p>
                                    <div className="flex flex-wrap gap-1.5 mt-3">
                                        {act.startDate && <span className="text-[10px] bg-gray-50 text-gray-500 px-2 py-0.5 rounded border border-gray-100">{act.startDate}</span>}
                                        {act.endDate && <span className="text-[10px] bg-gray-50 text-gray-500 px-2 py-0.5 rounded border border-gray-100">鑷?{act.endDate}</span>}
                                        {(act.customParams?.length ?? 0) > 0 && <span className="text-[10px] bg-purple-50 text-purple-600 px-2 py-0.5 rounded border border-purple-100">{act.customParams!.length} 鑷畾涔夊弬鏁</span>}
                                        {act.columns.length > 0 && <span className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded border border-indigo-100">{act.columns.length} 鍒楀瓧娈</span>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-64 bg-white rounded-xl border-2 border-dashed border-gray-200 text-gray-400">
                            <Gift className="w-16 h-16 text-gray-200 mb-4" />
                            <p className="text-sm font-medium">鏆傛棤娲诲姩锛岃鐐瑰嚮鏂板缓</p>
                        </div>
                    )}

                    {/* 鏂板缓娲诲姩 Modal */}
                    {isCreatingActivity && (
                        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
                            <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
                                <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                                    <h3 className="font-bold text-lg text-gray-900">鍒涘缓鏂拌惀閿€娲诲姩</h3>
                                    <button onClick={() => setIsCreatingActivity(false)} className="p-2 hover:bg-gray-200 rounded-full text-gray-400"><X className="w-5 h-5" /></button>
                                </div>
                                <div className="p-6 space-y-4">
                                    <div>
                                        <label className="text-xs font-bold text-gray-500 mb-1 block">娲诲姩鍚嶇О</label>
                                        <input className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500" placeholder="e.g. 2024鍙屽崄涓€澶т績" value={newActName} onChange={e => setNewActName(e.target.value)} />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-gray-500 mb-1 block">娲诲姩鎻忚堪</label>
                                        <textarea rows={2} className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 resize-none" placeholder="绠€瑕佹弿杩版椿鍔ㄥ唴瀹瑰拰瑙勫垯..." value={newActDesc} onChange={e => setNewActDesc(e.target.value)} />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1 block">寮€濮嬫棩鏈</label>
                                            <input type="date" className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500" value={newActStart} onChange={e => setNewActStart(e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 mb-1 block">缁撴潫鏃ユ湡</label>
                                            <input type="date" className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500" value={newActEnd} onChange={e => setNewActEnd(e.target.value)} />
                                        </div>
                                    </div>
                                </div>
                                <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
                                    <button onClick={() => setIsCreatingActivity(false)} className="px-4 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium transition">鍙栨秷</button>
                                    <button onClick={handleCreateActivity} className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold shadow-sm hover:bg-indigo-700 transition">鍒涘缓娲诲姩</button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            );
        }

        // 璇︽儏椤?        if (!currentActivity) { return <div className="text-gray-400 text-center py-20">娲诲姩涓嶅瓨鍦</div>; }

        return (
            <>
            <div className="flex flex-col h-[calc(100vh-140px)] gap-4 animate-fade-in">
                {/* 璇︽儏椤垫爣棰樻爮 */}
                <div className="flex-none bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <button onClick={() => setActivityView('LIST')} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 transition"><ArrowLeft className="w-5 h-5" /></button>
                        <div className="w-9 h-9 bg-purple-100 rounded-lg flex items-center justify-center text-purple-700"><Gift className="w-5 h-5" /></div>
                        <div>
                            <h2 className="text-base font-bold text-gray-900">{currentActivity.name}</h2>
                            <p className="text-xs text-gray-400">{currentActivity.description || '鏆傛棤鎻忚堪'}</p>
                        </div>
                    </div>
                    <div className="flex gap-2">
                        {activityDefs.length > 0 && (
                            <button onClick={() => setEditingActivity(!editingActivity)}
                                className={'flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-lg transition border ' + (editingActivity ? 'bg-purple-600 text-white border-purple-600 shadow-md' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50')}>
                                {editingActivity ? <CheckCircle2 className="w-4 h-4" /> : <Columns className="w-4 h-4" />}
                                {editingActivity ? '瀹屾垚瀹氫箟' : '瀹氫箟妯″瀷'}
                            </button>
                        )}
                        <button onClick={handleDeleteActivity} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition" title="鍒犻櫎娲诲姩"><Trash2 className="w-5 h-5" /></button>
                    </div>
                </div>

                {/* Add Product / Category Modal */}
                {showAddProductModal && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
                        <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
                            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                                <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2"><PackagePlus className="w-5 h-5 text-indigo-600" /> 娣诲姞閰嶇疆瀵硅薄</h3>
                                <button onClick={() => setShowAddProductModal(false)} className="p-2 hover:bg-gray-200 rounded-full text-gray-400"><X className="w-5 h-5" /></button>
                            </div>
                            <div className="flex border-b border-gray-100">
                                <button onClick={() => setAddProductMode('SELECT')} className={'flex-1 py-3 text-sm font-bold border-b-2 transition ' + (addProductMode === 'SELECT' ? 'border-indigo-600 text-indigo-600 bg-indigo-50' : 'border-transparent text-gray-500 hover:bg-gray-50')}>选择单品</button>
                                <button onClick={() => setAddProductMode('CATEGORY')} className={'flex-1 py-3 text-sm font-bold border-b-2 transition ' + (addProductMode === 'CATEGORY' ? 'border-indigo-600 text-indigo-600 bg-indigo-50' : 'border-transparent text-gray-500 hover:bg-gray-50')}>按类别添加</button>
                                <button onClick={() => setAddProductMode('CUSTOM')} className={'flex-1 py-3 text-sm font-bold border-b-2 transition ' + (addProductMode === 'CUSTOM' ? 'border-indigo-600 text-indigo-600 bg-indigo-50' : 'border-transparent text-gray-500 hover:bg-gray-50')}>自定义</button>
                            </div>
                            <div className="p-6 flex-1 overflow-y-auto">
                                {addProductMode === 'SELECT' && (
                                    <div className="space-y-2">
                                        {availableToAdd.length > 0 ? availableToAdd.map(p => (
                                            <div key={p.sku} className="flex justify-between items-center p-3 border border-gray-100 rounded-lg hover:bg-gray-50 group">
                                                <div><div className="font-bold text-gray-800 text-sm">{p.name}</div><div className="text-xs text-gray-400">{p.sku}</div></div>
                                                <button onClick={() => handleAddProduct(p.sku)} className="px-3 py-1.5 bg-indigo-50 text-indigo-600 text-xs font-bold rounded hover:bg-indigo-600 hover:text-white transition">娣诲姞</button>
                                            </div>
                                        )) : <div className="text-center py-8 text-gray-400 text-xs">鎵€鏈夋爣鍑嗗晢鍝佸凡娣诲姄銆</div>}
                                    </div>
                                )}
                                {addProductMode === 'CATEGORY' && (
                                    <div className="space-y-4">
                                        <div>
                                            <label className="text-xs font-bold text-gray-500 block mb-1">閫夋嫨浜у搧绫诲埆</label>
                                            <select value={selectedCategoryToAdd} onChange={e => setSelectedCategoryToAdd(e.target.value)} className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                                                <option value="">-- 璇烽€夋嫨 --</option>
                                                {Object.values(ProductType).map(t => <option key={t} value={t}>{t} 绫讳骇鍝</option>)}
                                            </select>
                                        </div>
                                        <button onClick={handleAddCategory} className="w-full py-2 bg-indigo-600 text-white rounded-lg font-bold text-sm shadow-sm hover:bg-indigo-700 transition">纭娣诲姞绫诲埆</button>
                                    </div>
                                )}
                                {addProductMode === 'CUSTOM' && (
                                    <div className="space-y-4">
                                        <div><label className="text-xs font-bold text-gray-500 block mb-1">鍟嗗搧鍚嶇О</label><input className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500" placeholder="e.g. 璧犲搧-姣涘阀" value={customProdName} onChange={e => setCustomProdName(e.target.value)} /></div>
                                        <div><label className="text-xs font-bold text-gray-500 block mb-1">鑷畾涔?SKU</label><input className="w-full border rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500" placeholder="e.g. CUST-001" value={customProdSku} onChange={e => setCustomProdSku(e.target.value)} /></div>
                                        <button onClick={handleCreateCustomProduct} className="w-full py-2 bg-indigo-600 text-white rounded-lg font-bold text-sm shadow-sm hover:bg-indigo-700 transition">纭鍒涘缓骞舵坊鍔</button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                <div className="flex-1 flex gap-4 overflow-hidden min-h-0">
                    {/* 宸︿晶锛氶厤缃璞?+ 鑷畾涔夊弬鏁?*/}
                    <div className="w-72 flex-shrink-0 flex flex-col gap-4 overflow-y-auto">
                        {/* 鑷畾涔夊弬鏁版ā鍧?*/}
                        <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
                            <div className="p-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
                                <h3 className="text-xs font-bold text-gray-600 uppercase flex items-center gap-1.5"><Settings className="w-3.5 h-3.5 text-purple-500" /> 鑷畾涔夊弬鏁</h3>
                                <span className="text-[10px] text-gray-400">浼犲叆瑙勫垯鍙橀噺鍖</span>
                            </div>
                            <div className="p-3 space-y-2">
                                {(currentActivity.customParams || []).map(p => (
                                    <div key={p.key} className="flex items-center gap-2 p-2 bg-purple-50 rounded-lg border border-purple-100">
                                        <div className="flex-1 min-w-0">
                                            <div className="text-xs font-bold text-purple-800 truncate">{p.label}</div>
                                            <div className="text-[10px] text-purple-400 font-mono">{p.key}</div>
                                        </div>
                                        <input
                                            type="number"
                                            value={p.value}
                                            onChange={e => handleUpdateCustomParamValue(p.key, Number(e.target.value))}
                                            className="w-20 border border-purple-200 rounded px-2 py-1 text-xs text-right font-mono outline-none focus:border-purple-500 bg-white"
                                        />
                                        <button onClick={() => handleDeleteCustomParam(p.key, p.label)} className="p-0.5 text-gray-300 hover:text-red-500 transition"><X className="w-3.5 h-3.5" /></button>
                                    </div>
                                ))}
                                {(currentActivity.customParams?.length ?? 0) === 0 && (
                                    <p className="text-[10px] text-gray-400 text-center py-2">鏆傛棤鑷畾涔夊弬鏁</p>
                                )}
                                <div className="pt-2 border-t border-gray-100 space-y-2">
                                    <input value={newParamLabel} onChange={e => setNewParamLabel(e.target.value)} placeholder="鍙傛暟鍚嶇О" className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-purple-400" />
                                    <div className="flex gap-1">
                                        <input value={newParamKey} onChange={e => setNewParamKey(e.target.value)} placeholder="鍙橀噺Key" className="flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-xs font-mono outline-none focus:border-purple-400" />
                                        <input type="number" value={newParamValue} onChange={e => setNewParamValue(Number(e.target.value))} className="w-16 border border-gray-200 rounded-lg px-2 py-1.5 text-xs text-right font-mono outline-none focus:border-purple-400" />
                                    </div>
                                    <button onClick={handleAddCustomParam} className="w-full py-1.5 bg-purple-600 text-white text-xs font-bold rounded-lg hover:bg-purple-700 transition flex items-center justify-center gap-1">
                                        <Plus className="w-3 h-3" /> 娣诲姞鍙傛暟
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* 閰嶇疆瀵硅薄鍒楄〃 */}
                        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col flex-1">
                            <div className="p-3 bg-gray-50 border-b border-gray-100">
                                <h3 className="text-xs font-bold text-gray-500 uppercase mb-2">閰嶇疆瀵硅薄鍒楄〃</h3>
                                <div className="flex gap-1">
                                    <div className="relative flex-1">
                                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                                        <input className="w-full border border-gray-200 rounded-lg pl-7 pr-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-indigo-500" placeholder="鎼滅储..." value={productSearch} onChange={e => setProductSearch(e.target.value)} />
                                    </div>
                                    <button onClick={() => { setShowAddProductModal(true); setAddProductMode('SELECT'); }} className="p-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition" title="娣诲姞瀵硅薄"><Plus className="w-4 h-4" /></button>
                                </div>
                            </div>
                            <div className="flex-1 overflow-y-auto p-2">
                                {activityRows.length > 0 ? (
                                    activityRows.filter(r => r.name.includes(productSearch) || (r.sub && r.sub.includes(productSearch))).map(row => (
                                        <div key={row.id} className="p-2.5 mb-1 bg-white border border-gray-100 rounded-lg hover:border-red-200 transition group flex justify-between items-center">
                                            <div className="flex items-center gap-2">
                                                <div className={'w-7 h-7 rounded-lg flex items-center justify-center ' + (row.type === 'CATEGORY' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600')}>
                                                    {row.type === 'CATEGORY' ? <Tag className="w-3.5 h-3.5" /> : <Box className="w-3.5 h-3.5" />}
                                                </div>
                                                <div><div className="font-bold text-xs text-gray-800">{row.name}</div><div className="text-[10px] text-gray-400 font-mono">{row.sub}</div></div>
                                            </div>
                                            <button type="button" onClick={e => { if (row.realConfigId) handleDeleteConfig(e, row.realConfigId); }} className="p-1 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded transition"><Trash2 className="w-3.5 h-3.5 pointer-events-none" /></button>
                                        </div>
                                    ))
                                ) : (
                                    <div className="p-4 text-center"><p className="text-xs text-gray-400 mb-2">鍒楄〃涓虹┖</p><button onClick={() => setShowAddProductModal(true)} className="text-xs text-indigo-600 font-bold hover:underline">+ 娣诲姞鍟嗗搧/绫诲埆</button></div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 鍙充晶锛氭椿鍔ㄦ暟鎹〃鏍?*/}
                    <div className="flex-1 bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col overflow-hidden">
                        {/* 鍒楀瓧娈电紪杈戝尯 */}
                        {editingActivity && (
                            <div className="p-4 bg-purple-50 border-b border-purple-100 animate-fade-in flex-none">
                                <h4 className="text-xs font-bold text-purple-800 uppercase mb-3 flex items-center gap-2"><Columns className="w-4 h-4" /> 瀹氫箟娲诲姩鏁版嵁妯″瀷 (鍒楀瓧娈?</h4>
                                <div className="flex gap-2 items-end mb-4">
                                    <div><label className="text-[10px] font-bold text-purple-600 block mb-1">鍒楁爣棰?(Label)</label><input value={newColLabel} onChange={e => setNewColLabel(e.target.value)} className="border rounded px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-purple-500" placeholder="e.g. 淇冮攢搴曚环" /></div>
                                    <div><label className="text-[10px] font-bold text-purple-600 block mb-1">瀛楁Key (鑻辨枃)</label><div className="flex"><input value={newColKey} onChange={e => setNewColKey(e.target.value)} className="border rounded-l px-2 py-1 text-xs font-mono w-24 outline-none focus:ring-1 focus:ring-purple-500" placeholder="promo_price" /><button onClick={generateRandomKey} className="bg-white border border-l-0 rounded-r px-2 text-xs text-gray-500 hover:text-purple-600 transition" title="鐢熸垚闅忔満Key"><Wand2 className="w-3 h-3" /></button></div></div>
                                    <div><label className="text-[10px] font-bold text-purple-600 block mb-1">鏁版嵁绫诲瀷</label><select value={newColType} onChange={e => setNewColType(e.target.value as any)} className="border rounded px-2 py-1 text-xs outline-none bg-white"><option value="number">鏁板€</option><option value="string">鏂囨湰</option><option value="percent">鐧惧垎姣</option></select></div>
                                    <button onClick={handleAddActivityColumn} className="bg-purple-600 text-white px-3 py-1 rounded text-xs font-bold hover:bg-purple-700 transition shadow-sm">娣诲姞鍒</button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {currentActivity.columns.map(col => (
                                        <div key={col.key} className="flex items-center gap-1 bg-white border border-purple-200 px-2 py-1 rounded text-xs text-purple-700 shadow-sm">
                                            <span className="font-bold">{col.label}</span>
                                            <span className="font-mono text-[10px] text-purple-400">({col.key})</span>
                                            <button type="button" onClick={e => handleDeleteActivityColumn(e, currentActivity.id, col.key, col.label)} className="text-purple-300 hover:text-red-500 ml-1"><X className="w-3 h-3" /></button>
                                        </div>
                                    ))}
                                    {currentActivity.columns.length === 0 && <span className="text-xs text-purple-400 italic">鏆傛棤鍒楀畾涔夛紝璇锋坊鍔犮€</span>}
                                </div>
                            </div>
                        )}

                        <div className="flex-1 overflow-auto">
                            {activityRows.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                                    <Plus className="w-12 h-12 mb-3 text-gray-200" />
                                    <p>娲诲姩鏆傛棤閰嶇疆瀵硅薄銆</p>
                                    <button onClick={() => setShowAddProductModal(true)} className="mt-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold shadow-sm hover:bg-indigo-700 transition">娣诲姞閰嶇疆瀵硅薄</button>
                                </div>
                            ) : (
                                <table className="w-full text-sm text-left border-collapse">
                                    <thead className="bg-gray-50 sticky top-0 z-10 shadow-sm">
                                        <tr>
                                            <th className="px-4 py-3 border-b border-r border-gray-200 w-48 bg-gray-50 sticky left-0 z-20">瀵硅薄鍚嶇О</th>
                                            {currentActivity.columns.map(col => (<th key={col.key} className="px-4 py-3 border-b border-gray-200 min-w-[120px]"><div className="flex items-center gap-1">{col.label}<span className="text-[10px] text-gray-400">({col.type})</span></div></th>))}
                                            <th className="px-2 py-3 border-b border-gray-200 w-10"></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {activityRows.map(row => {
                                            const rowConfig = systemConfigs.find(c =>
                                                c.type === 'activity' && c.metricId === selectedActivityId &&
                                                (row.type === 'SKU' || row.type === 'CUSTOM' ? c.productId === row.id : c.productCategory === row.id)
                                            );
                                            const params = (rowConfig?.extraParams || {}) as Record<string, any>;
                                            return (
                                                <tr key={row.type + '_' + row.id} className="hover:bg-gray-50 group">
                                                    <td className="px-4 py-2 border-b border-r border-gray-100 bg-white sticky left-0 group-hover:bg-gray-50 z-10">
                                                        <div className="flex items-center gap-2">
                                                            {row.type === 'CATEGORY' && <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700 text-[10px] font-bold">绫</span>}
                                                            <div><div className="font-medium text-gray-900">{row.name}</div><div className="text-xs text-gray-400 font-mono">{row.sub}</div></div>
                                                        </div>
                                                    </td>
                                                    {currentActivity.columns.map(col => (
                                                        <td key={col.key} className="px-4 py-2 border-b border-gray-100">
                                                            <input
                                                                className="w-full bg-transparent border-b border-transparent focus:border-indigo-500 focus:bg-indigo-50 outline-none text-right font-mono text-gray-700 px-2 py-1 rounded transition"
                                                                placeholder="-"
                                                                value={String(params[col.key] ?? '')}
                                                                onChange={e => handleActivityDataChange(row.type === 'CATEGORY' ? 'CATEGORY' : 'SKU', row.id, col.key, e.target.value)}
                                                            />
                                                        </td>
                                                    ))}
                                                    <td className="px-2 py-2 border-b border-gray-100"></td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            </div>
            <ConfirmDialog {...dialogProps} />
        </>
        );
    };

    if (subTab === 'target') {
        if (!targetWorkspaceDept) {
            return (
                <>
                    <DepartmentLanding
                        title="数据配置部门首页"
                        description="请先选择要维护的部门，再进入指标数据或销售商品数据配置。"
                        itemLabel="数据项"
                        departments={landingDepartments}
                        counts={landingCounts}
                        onSelect={(d) => {
                            setCalculationScope(prev => ({ ...prev, department: d }));
                            setTargetWorkspaceDept(d);
                        }}
                        allowOrgEditing={false}
                        onOpenOrgManager={() => {
                            window.location.hash = '#staff_maintenance';
                        }}
                        orgManagerLabel={'\u53bb\u7ec4\u7ec7\u67b6\u6784\u7ef4\u62a4'}
                        loading={landingLoading}
                        error={landingError}
                        onDepartmentsChanged={() => setLandingRefreshVersion(value => value + 1)}
                        syncConfig={{
                            itemLabel: '鐩爣',
                            sourceItems: targetSyncSourceItems,
                            loadingItems: syncSourceLoading,
                            onConfirm: handleSyncTargets,
                        }}
                    />
                    <ConfirmDialog {...dialogProps} />
                </>
            );
        }
        return (
            <>
            <div className="space-y-4 animate-fade-in flex flex-col h-full">
                <div className="mx-6 mt-4 flex items-center gap-3 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setTargetWorkspaceDept(null)}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-600 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
                        title="杩斿洖閮ㄩ棬棣栭〉"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        返回部门首页
                    </button>
                    <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-full px-3 py-1">
                        当前部门: {targetWorkspaceDept}
                    </span>
                    <div className="ml-auto">
                        <button
                            onClick={() => setShowTemplateManager(true)}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-violet-200 bg-violet-50 text-sm font-bold text-violet-700 shadow-sm transition hover:bg-violet-100 hover:border-violet-300"
                        >
                            <LayoutGrid className="w-4 h-4" />
                            妯℃澘绠＄悊
                        </button>
                    </div>
                </div>

                {excelToast && (
                    <div className="mx-6 px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium rounded-xl animate-fade-in flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4" /> {excelToast}
                    </div>
                )}

                {/* 鏁版嵁閰嶇疆鍐呴儴浜岀骇 Tab 鍒囨崲 */}
                <div className="flex bg-white rounded-xl border border-gray-200 shadow-sm p-1 mx-6 w-fit">
                    <button
                        onClick={() => setTargetSubTab('CONFIG')}
                        className={'px-6 py-2 rounded-lg text-sm font-bold transition-all ' + (targetSubTab === 'CONFIG' ? 'bg-indigo-50 text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50')}
                    >
                        鎸囨爣璁剧疆瀛楀吀
                    </button>
                    <button
                        onClick={() => setTargetSubTab('ENTRY')}
                        className={'px-6 py-2 rounded-lg text-sm font-bold transition-all ' + (targetSubTab === 'ENTRY' ? 'bg-indigo-50 text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50')}
                    >
                        鎸囨爣鏁版嵁褰曞叆
                    </button>
                    <button
                        onClick={() => setTargetSubTab('SALES_PRODUCT')}
                        className={'px-6 py-2 rounded-lg text-sm font-bold transition-all ' + (targetSubTab === 'SALES_PRODUCT' ? 'bg-indigo-50 text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50')}
                    >
                        閿€鍞晢鍝佹暟鎹?                    </button>
                </div>

                {/* 鍐呭瑙嗗彛 */}
                <div className="flex-1 overflow-y-auto px-6 pb-6">
                    {targetSubTab === 'CONFIG' && <TargetConfigView maintenanceMonth={targetPeriod} />}
                    {targetSubTab === 'ENTRY' && <TargetEntryView maintenanceMonth={targetPeriod} workspaceDepartment={targetWorkspaceDept} initialTargetId={targetInitialProjectId} />}
                    {targetSubTab === 'SALES_PRODUCT' && <SalesProductConfigView embeddedDepartment={targetWorkspaceDept} />}
                </div>
            </div>
            <ConfirmDialog {...dialogProps} />
            <DynamicFormTemplateManager
                visible={showTemplateManager}
                department={targetWorkspaceDept || ''}
                onClose={() => setShowTemplateManager(false)}
            />
        </>
        );
    }
    if (subTab === 'score') {
        if (!scoreWorkspaceDept) {
            return (
                <>
                    <DepartmentLanding
                        title="评分申请部门首页"
                        description="请先选择要维护的部门，再进入该部门下的评分项目创建、人员分发与进度管理。"
                        itemLabel="评分项目"
                        departments={landingDepartments}
                        counts={landingCounts}
                        onSelect={(d) => {
                            setCalculationScope(prev => ({ ...prev, department: d }));
                            setScoreWorkspaceDept(d);
                        }}
                        allowOrgEditing={false}
                        onOpenOrgManager={() => {
                            window.location.hash = '#staff_maintenance';
                        }}
                        orgManagerLabel={'\u53bb\u7ec4\u7ec7\u67b6\u6784\u7ef4\u62a4'}
                        loading={landingLoading}
                        error={landingError}
                        onDepartmentsChanged={() => setLandingRefreshVersion(value => value + 1)}
                        syncConfig={{
                            itemLabel: '璇勫垎椤圭洰',
                            sourceItems: scoreSyncSourceItems,
                            loadingItems: syncSourceLoading,
                            onConfirm: handleSyncScoreBases,
                        }}
                    />
                    <ConfirmDialog {...dialogProps} />
                </>
            );
        }
        return (
            <>
                <div className="mx-6 mt-4 flex items-center gap-3 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setScoreWorkspaceDept(null)}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-600 shadow-sm transition hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700"
                        title="杩斿洖閮ㄩ棬棣栭〉"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        返回部门首页
                    </button>
                    <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-100 rounded-full px-3 py-1">
                        当前部门: {scoreWorkspaceDept}
                    </span>
                </div>
                {!scoreExecutionGuard.allowed && (
                    <div className="mx-6 mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">
                        流程限制: {scoreExecutionGuard.reason || '当前没有可执行评分任务'}。当前页面只允许查看，不允许导入、评分或确认。
                    </div>
                )}
                {renderScoreConfig()}
            </>
        );
    }
    if (subTab === 'commission') return renderCommissionConfig();
    if (subTab === 'constant') return renderConstantConfig();
    return renderActivityConfig();
};




