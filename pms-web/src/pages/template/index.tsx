import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import dayjs from 'dayjs';
import { ConfigProvider, DatePicker, message, Select, Progress } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import 'dayjs/locale/zh-cn';

dayjs.locale('zh-cn');
import {
    LayoutTemplate, Plus, Trash2, Save, ArrowLeft, FileText,
    Search, X, Code, Play, Loader2, ExternalLink, Calendar, Building2, Users as UsersIcon, CheckCircle2, XCircle, AlertCircle, Workflow
} from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { ConfirmDialog, useConfirmDialog } from '@/components/modal/ConfirmDialog';
import { listRuleGraphs } from '@/api/ruleEngineApi';
import {
    getTemplateList, getTemplateDetail, createTemplate, updateTemplate, deleteTemplate,
    TemplateListItem, TemplateDetail, TemplateType, TemplateStatus, CreateTemplateRequest, UpdateTemplateRequest
} from '@/api/templateApi';
import { getStaff, getDepartments, BackendStaff } from '@/api/staffApi';
import {
    submitCalculation, getExecutionStatus,
    ExecutionStatus, ExecutionStatusResponse
} from '@/api/scoreCalculationApi';
import { validateData, ValidationResponse, ValidationWarning } from '@/api/validationApi';
import { startSceneRuntime } from '@/services/processRuntime';

// 鈹€鈹€ 缁熶竴鐨勬ā鏉跨紪杈戣〃鍗曟暟鎹?鈹€鈹€
interface TemplateFormData {
    id?: number | string;
    name: string;
    templateType: TemplateType;
    description: string;
    department: string;          // 閮ㄩ棬妯℃澘涓撶敤
    linkedRuleGraphId: string;
    linkedProcessId: string;     // 鍏宠仈娴佺▼
    userIds: string[];           // 涓汉妯℃澘涓撶敤
    status: TemplateStatus;
    period?: string;             // 骞存湀鏈熼棿 (YYYY-MM)
}

// 绌鸿〃鍗曟暟鎹敓鎴愬嚱鏁?
const emptyFormData = (type: TemplateType): TemplateFormData => ({
    name: '',
    templateType: type,
    description: '',
    department: '',
    linkedRuleGraphId: '',
    linkedProcessId: '',
    userIds: [],
    status: 'DRAFT',
    period: new Date().toISOString().slice(0, 7), // 榛樿褰撳墠骞存湀
});

// 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
export const TemplateManagementView: React.FC<{ onNavigate?: (view: any) => void }> = ({ onNavigate }) => {
    const { showConfirm, dialogProps } = useConfirmDialog();
    const { processes, processInstances, setProcessInstances } = useAppContext();

    // 鈹€鈹€ 娴佺▼鍒楄〃閫夐」 鈹€鈹€
    const processOptions = useMemo(() =>
        (processes || []).map(p => ({ label: p.name || p.id, value: p.id })),
        [processes]
    );

    // 鈹€鈹€ 鍚庣鏁版嵁鐘舵€?鈹€鈹€
    const [templateList, setTemplateList] = useState<TemplateListItem[]>([]);
    const [templateLoading, setTemplateLoading] = useState(false);
    const [templateTotal, setTemplateTotal] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // 鈹€鈹€ 瑙勫垯鍥惧垪琛紙浠庡悗绔幏鍙栵級 鈹€鈹€
    const [ruleGraphList, setRuleGraphList] = useState<{ id: string; name: string }[]>([]);
    const [ruleGraphLoading, setRuleGraphLoading] = useState(false);

    // 鈹€鈹€ 鍛樺伐鍒楄〃锛堜粠鍚庣鑾峰彇锛?鈹€鈹€
    const [staffList, setStaffList] = useState<BackendStaff[]>([]);
    const [staffLoading, setStaffLoading] = useState(false);

    // 鈹€鈹€ 閮ㄩ棬鍒楄〃锛堜粠鍚庣鑾峰彇锛?鈹€鈹€
    const [departmentList, setDepartmentList] = useState<string[]>([]);

    // Tab
    const [mainTab, setMainTab] = useState<'general' | 'personal'>(() => {
        // 浠?sessionStorage 鎭㈠ Tab 鐘舵€?
        const saved = sessionStorage.getItem('template_mainTab');
        return (saved === 'general' || saved === 'personal') ? saved : 'general';
    });

    // 鈹€鈹€ 缁熶竴缂栬緫鐘舵€?鈹€鈹€
    const [viewMode, setViewMode] = useState<'LIST' | 'EDIT'>('LIST');
    const [editingTemplate, setEditingTemplate] = useState<TemplateFormData | null>(null);
    const [originalTemplate, setOriginalTemplate] = useState<TemplateFormData | null>(null);
    const [isCreating, setIsCreating] = useState(false);

    // 鈹€鈹€ 璁＄畻瑙﹀彂 Modal 鐘舵€?鈹€鈹€
    const [calcModalOpen, setCalcModalOpen] = useState(false);
    const [calcTemplate, setCalcTemplate] = useState<TemplateListItem | null>(null);
    const [calcPeriod, setCalcPeriod] = useState('');
    const [calcStep, setCalcStep] = useState<1 | 2 | 3>(1);
    const [calcRunning, setCalcRunning] = useState(false);
    const [executionId, setExecutionId] = useState<string | null>(null);
    const [executionStatus, setExecutionStatus] = useState<ExecutionStatusResponse | null>(null);
    const pollingRef = React.useRef<NodeJS.Timeout | null>(null);

    // 鈹€鈹€ 鏁版嵁鏍￠獙寮规鐘舵€?鈹€鈹€
    const [validationModalOpen, setValidationModalOpen] = useState(false);
    const [validationResult, setValidationResult] = useState<ValidationResponse | null>(null);
    const [validationLoading, setValidationLoading] = useState(false);

    // 鈹€鈹€ 鎸夐挳鑺傛祦 鈹€鈹€
    const createThrottleRef = useRef(0);
    const deleteThrottleRef = useRef(0);
    const runCalcThrottleRef = useRef(0);
    const saveThrottleRef = useRef(0);

    const handleStartTemplateProcess = (tpl: TemplateListItem, e?: React.MouseEvent) => {
        e?.stopPropagation();

        if (!tpl.linkedProcessId) {
            message.warning('请先绑定流程');
            return;
        }

        const process = (processes || []).find(item => String(item.id) === String(tpl.linkedProcessId));
        if (!process) {
            message.error('未找到流程定义');
            return;
        }

        const department = tpl.department || process.department || '';
        const period = tpl.period || dayjs().format('YYYY-MM');

        const sceneConfigs = [
            { scene: 'TARGET' as const },
            { scene: 'SCORE' as const },
            { scene: 'RESULT' as const },
        ];

        setProcessInstances(prev =>
            sceneConfigs.reduce((instances, config) => {
                return startSceneRuntime({
                    process,
                    processInstances: instances,
                    scene: config.scene,
                    department,
                    period,
                    projects: [],
                    staff: [],
                });
            }, prev),
        );

        message.success(`已发起流程：${process.name || process.id}`);
    };

    // 鈹€鈹€ 鑾峰彇妯℃澘鍒楄〃 鈹€鈹€
    const fetchTemplateList = useCallback(async () => {
        setTemplateLoading(true);
        try {
            const response = await getTemplateList({
                page: currentPage,
                size: pageSize,
                templateType: mainTab === 'general' ? 'DEPARTMENT' : 'PERSONAL',
            });
            const { code, data } = response.data;
            if (code === 0 && data) {
                setTemplateList(data.list);
                setTemplateTotal(data.total);
            }
        } catch (error) {
            console.error('获取模板列表失败:', error);
            message.error('获取模板列表失败');
        } finally {
            setTemplateLoading(false);
        }
    }, [currentPage, pageSize, mainTab]);

    // 鈹€鈹€ 鑾峰彇瑙勫垯鍥惧垪琛?鈹€鈹€
    const fetchRuleGraphList = useCallback(async () => {
        setRuleGraphLoading(true);
        try {
            const response = await listRuleGraphs({ page: 1, size: 100 });
            const { code, data } = response.data;
            if (code === 0 && data) {
                setRuleGraphList(data.list.map(item => ({ id: item.id, name: item.name })));
            }
        } catch (error) {
            console.error('鑾峰彇瑙勫垯鍥惧垪琛ㄥけ璐?', error);
        } finally {
            setRuleGraphLoading(false);
        }
    }, []);

    // 鈹€鈹€ 鑾峰彇鍛樺伐鍒楄〃 鈹€鈹€
    const fetchStaffList = useCallback(async () => {
        setStaffLoading(true);
        try {
            const response = await getStaff();
            const { code, data } = response.data;
            if (code === 0 && data) {
                // 杩囨护鎺夋病鏈?zhiybh 鐨勫憳宸?
                setStaffList(data.filter(s => s.zhiybh));
            }
        } catch (error) {
            console.error('获取员工列表失败:', error);
        } finally {
            setStaffLoading(false);
        }
    }, []);

    // 鈹€鈹€ 鑾峰彇閮ㄩ棬鍒楄〃 鈹€鈹€
    const fetchDepartmentList = useCallback(async () => {
        try {
            const response = await getDepartments();
            const { code, data } = response.data;
            if (code === 0 && data) {
                setDepartmentList(data);
            }
        } catch (error) {
            console.error('获取部门列表失败:', error);
        }
    }, []);

    // 鍒濆鍖栧姞杞?
    useEffect(() => {
        fetchTemplateList();
    }, [fetchTemplateList]);

    // 缂栬緫妯″紡涓嬪姞杞借鍒欏浘鍒楄〃鍜屽憳宸?閮ㄩ棬鍒楄〃
    useEffect(() => {
        if (viewMode === 'EDIT') {
            fetchRuleGraphList();
            fetchStaffList();
            fetchDepartmentList();
        }
    }, [viewMode, fetchRuleGraphList, fetchStaffList, fetchDepartmentList]);

    // Tab 鍒囨崲鏃堕噸鏂板姞杞?
    useEffect(() => {
        setViewMode('LIST');
        setEditingTemplate(null);
        setOriginalTemplate(null);
        setCurrentPage(1);
    }, [mainTab]);

    // 淇濆瓨 Tab 鐘舵€佸埌 sessionStorage
    useEffect(() => {
        sessionStorage.setItem('template_mainTab', mainTab);
    }, [mainTab]);

    // 鈹€鈹€ 妯℃澘 CRUD 鎿嶄綔 鈹€鈹€
    const handleCreateTemplate = () => {
        // 鑺傛祦妫€鏌?
        const now = Date.now();
        if (now - createThrottleRef.current < 1000) {
            return;
        }
        createThrottleRef.current = now;

        const newTemplate = emptyFormData(mainTab === 'general' ? 'DEPARTMENT' : 'PERSONAL');
        setEditingTemplate(newTemplate);
        setOriginalTemplate(JSON.parse(JSON.stringify(newTemplate)));
        setIsCreating(true);
        setViewMode('EDIT');
    };

    const handleEditTemplate = async (tpl: TemplateListItem) => {
        try {
            const response = await getTemplateDetail(tpl.id);
            const { code, data } = response.data;
            if (code === 0 && data) {
                const formData: TemplateFormData = {
                    id: data.id,
                    name: data.name,
                    templateType: data.templateType,
                    description: data.description || '',
                    department: data.department || '',
                    linkedRuleGraphId: data.linkedRuleGraphId || '',
                    linkedProcessId: data.linkedProcessId || '',
                    userIds: data.userIds || [],
                    status: data.status,
                    period: data.period,
                };
                setEditingTemplate(formData);
                setOriginalTemplate(JSON.parse(JSON.stringify(formData)));
                setIsCreating(false);
                setViewMode('EDIT');
            }
        } catch (error) {
            console.error('获取模板详情失败:', error);
            message.error('获取模板详情失败');
        }
    };

    const handleDeleteTemplate = (id: number | string, name: string, e?: React.MouseEvent) => {
        e?.stopPropagation();

        // 鑺傛祦妫€鏌?
        const now = Date.now();
        if (now - deleteThrottleRef.current < 1000) {
            return;
        }
        deleteThrottleRef.current = now;

        showConfirm({
            title: '删除模板',
            message: `确定要删除模板“${name}”吗？此操作不可撤销。`,
            confirmText: '删除',
            onConfirm: async () => {
                try {
                    const response = await deleteTemplate(id);
                    const { code } = response.data;
                    if (code === 0) {
                        message.success('删除成功');
                        fetchTemplateList();
                    }
                } catch (error) {
                    console.error('删除模板失败:', error);
                    message.error('删除模板失败');
                }
            },
        });
    };

    // 鏋勫缓淇濆瓨璇锋眰
    const buildSaveRequest = (formData: TemplateFormData, isCreate: boolean): CreateTemplateRequest | UpdateTemplateRequest => {
        const request: CreateTemplateRequest = {
            name: formData.name,
            templateType: formData.templateType,
            description: formData.description,
            linkedRuleGraphId: formData.linkedRuleGraphId || undefined,
            linkedProcessId: formData.linkedProcessId || undefined,
            status: formData.status,
            period: formData.period || undefined,
        };

        if (formData.templateType === 'DEPARTMENT') {
            request.department = formData.department || undefined;
        } else {
            request.userIds = formData.userIds;
        }

        return request;
    };

    // 淇濆瓨妯℃澘
    const saveTemplate = async (formData: TemplateFormData) => {
        try {
            const request = buildSaveRequest(formData, isCreating);
            let response;
            if (isCreating || !formData.id) {
                response = await createTemplate(request);
            } else {
                response = await updateTemplate(formData.id, request);
            }
            const { code, message: msg } = response.data;
            if (code === 0) {
                message.success(isCreating ? '创建成功' : '保存成功');
                setViewMode('LIST');
                setEditingTemplate(null);
                setOriginalTemplate(null);
                fetchTemplateList();
            } else {
                message.error(msg || '保存失败');
            }
        } catch (error) {
            console.error('保存模板失败:', error);
            message.error('保存模板失败');
        }
    };

    // 妫€娴嬫ā鏉挎槸鍚︽湁淇敼
    const hasTemplateChanged = () => {
        if (!editingTemplate || !originalTemplate) return false;
        return JSON.stringify(editingTemplate) !== JSON.stringify(originalTemplate);
    };

    // 淇濆瓨楠岃瘉
    const handleSaveWithValidation = () => {
        // 鑺傛祦妫€鏌?
        const now = Date.now();
        if (now - saveThrottleRef.current < 1000) {
            return;
        }
        saveThrottleRef.current = now;

        if (!editingTemplate?.name?.trim()) {
            message.warning('请输入模板名称');
            return;
        }
        saveTemplate(editingTemplate);
    };

    // 杩斿洖鎸夐挳澶勭悊锛堝甫纭锛?
    const handleBackToList = () => {
        if (hasTemplateChanged()) {
            showConfirm({
                title: '存在未保存的修改',
                message: '当前模板有未保存的修改，请选择后续操作。',
                confirmText: '不保存',
                cancelText: '取消',
                saveText: '保存',
                showSaveButton: true,
                onConfirm: () => {
                    setViewMode('LIST');
                    setEditingTemplate(null);
                    setOriginalTemplate(null);
                },
                onSave: handleSaveWithValidation,
            });
        } else {
            setViewMode('LIST');
            setEditingTemplate(null);
            setOriginalTemplate(null);
        }
    };

    // 鏇存柊缂栬緫涓殑妯℃澘瀛楁
    const updateTemplateField = <K extends keyof TemplateFormData>(field: K, value: TemplateFormData[K]) => {
        if (!editingTemplate) return;
        setEditingTemplate({ ...editingTemplate, [field]: value });
    };

    // 鈹€鈹€ 璁＄畻鐩稿叧 鈹€鈹€
    const openCalcModal = (tpl: TemplateListItem, e?: React.MouseEvent) => {
        e?.stopPropagation();
        setCalcTemplate(tpl);
        setCalcPeriod(tpl.period || new Date().toISOString().slice(0, 7));
        setCalcStep(1);
        setCalcRunning(false);
        setExecutionId(null);
        setExecutionStatus(null);
        setCalcModalOpen(true);
    };

    // 娓呯悊杞
    const stopPolling = useCallback(() => {
        if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
        }
    }, []);

    // 杞鎵ц鐘舵€?
    const pollExecutionStatus = useCallback(async (execId: string) => {
        try {
            const response = await getExecutionStatus(execId);
            const { code, data } = response.data;
            if (code === 0 && data) {
                setExecutionStatus(data);

                // 妫€鏌ユ槸鍚﹀畬鎴?
                if (['COMPLETED', 'PARTIAL', 'FAILED'].includes(data.status)) {
                    stopPolling();
                    setCalcRunning(false);
                    setCalcStep(3);
                }
            }
        } catch (error) {
            console.error('鏌ヨ鎵ц鐘舵€佸け璐?', error);
        }
    }, [stopPolling]);

    const handleRunCalc = async () => {
        if (!calcTemplate || !calcPeriod) return;

        // 鑺傛祦妫€鏌?
        const now = Date.now();
        if (now - runCalcThrottleRef.current < 1000) {
            return;
        }
        runCalcThrottleRef.current = now;

        // 瑙ｆ瀽骞存湀
        const [year, month] = calcPeriod.split('-').map(Number);

        // 閮ㄩ棬妯℃澘闇€瑕佸厛鏍￠獙鏁版嵁
        if (mainTab === 'general') {
            setValidationLoading(true);
            try {
                const response = await validateData({
                    year,
                    month,
                    templateId: Number(calcTemplate.id),
                });
                const { code, data } = response.data;
                // code 200 琛ㄧず鎴愬姛锛寃arnings 涓虹┖鏁扮粍琛ㄧず鏁版嵁榻愬叏
                if (code === 200 || code === 0) {
                    if (data && data.warnings && data.warnings.length === 0) {
                        // 鏁版嵁榻愬叏锛岀洿鎺ユ彁浜よ绠椾换鍔?
                        await submitCalcTask(year, month);
                    } else {
                        // 鏁版嵁涓嶉綈鍏紝鏄剧ず鏍￠獙澶辫触寮规
                        setValidationResult(data);
                        setValidationModalOpen(true);
                    }
                } else {
                    // code 400 鎴栧叾浠栭敊璇爜
                    if (data && data.warnings && data.warnings.length > 0) {
                        setValidationResult(data);
                        setValidationModalOpen(true);
                    } else {
                        message.error('数据校验失败');
                    }
                }
            } catch (error: any) {
                console.error('数据校验失败:', error);
                message.error(error.message || '数据校验失败');
            } finally {
                setValidationLoading(false);
            }
        } else {
            // 涓汉妯℃澘鐩存帴鎻愪氦璁＄畻浠诲姟
            await submitCalcTask(year, month);
        }
    };

    // 鎻愪氦璁＄畻浠诲姟
    const submitCalcTask = async (year: number, month: number) => {
        if (!calcTemplate) return;

        setCalcStep(2);
        setCalcRunning(true);

        try {
            // 鎻愪氦璁＄畻浠诲姟
            const response = await submitCalculation({
                template_id: Number(calcTemplate.id),
                year,
                month,
                department: calcTemplate.department,
            });

            const { code, data, message: msg } = response.data;
            if (code === 0 && data) {
                setExecutionId(data.execution_id);
                message.success('任务已提交，共 ' + data.total_count + ' 名员工待计算');

                // 寮€濮嬭疆璇㈢姸鎬?
                pollingRef.current = setInterval(() => {
                    pollExecutionStatus(data.execution_id);
                }, 1500);

                // 绔嬪嵆鏌ヨ涓€娆?
                pollExecutionStatus(data.execution_id);
            } else {
                message.error(msg || '提交任务失败');
                setCalcRunning(false);
                setCalcStep(1);
            }
        } catch (error: any) {
            console.error('提交计算任务失败:', error);
            message.error(error.message || '提交计算任务失败');
            setCalcRunning(false);
            setCalcStep(1);
        }
    };

    // 鍏抽棴寮圭獥鏃舵竻鐞嗚疆璇?
    const handleCloseCalcModal = useCallback(() => {
        stopPolling();
        setCalcModalOpen(false);
    }, [stopPolling]);

    // 缁勪欢鍗歌浇鏃舵竻鐞?
    useEffect(() => {
        return () => {
            stopPolling();
        };
    }, [stopPolling]);

    // 鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹?
    // RENDER: 缁熶竴妯℃澘缂栬緫鍣?
    // 鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹?
    const renderEditor = () => {
        if (!editingTemplate) return null;
        const isDepartment = editingTemplate.templateType === 'DEPARTMENT';

        return (
            <div className="h-[40vh] flex flex-col gap-3 animate-fade-in mb-8">
                {/* 椤堕儴宸ュ叿鏍?*/}
                <div className="bg-white px-4 py-3 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center flex-none">
                    <div className="flex items-center gap-3">
                        <button onClick={handleBackToList} className="p-2 hover:bg-gray-100 rounded-lg text-gray-400 transition"><ArrowLeft className="w-5 h-5" /></button>
                        <input
                            value={editingTemplate.name}
                            onChange={e => updateTemplateField('name', e.target.value)}
                            placeholder="模板名称（必填）"
                            className={`text-lg font-black text-gray-900 bg-transparent border-b ${!editingTemplate.name?.trim() ? 'border-red-300' : 'border-gray-200 focus:border-indigo-500'} outline-none px-1 w-72`}
                        />
                        {!editingTemplate.name?.trim() && <span className="text-red-500 text-xs">*必填</span>}
                    </div>
                    <button onClick={handleSaveWithValidation} className="flex items-center gap-2 px-5 py-2 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 shadow-sm transition"><Save className="w-4 h-4" /> 保存模板</button>
                </div>

                {/* 4涓崱鐗囨í鍚戞帓鍒?*/}
                <div className="flex gap-3 flex-1 overflow-hidden">
                    {/* 绗竴涓崱鐗囷細閮ㄩ棬缁戝畾/鍏宠仈鐢ㄦ埛 */}
                    <div className="flex-1 flex flex-col overflow-hidden">
                        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex-1 flex flex-col">
                            <div className={`px-4 py-3 border-b border-gray-100 flex-shrink-0 ${isDepartment ? 'bg-gradient-to-r from-violet-50 to-purple-50' : 'bg-gradient-to-r from-emerald-50 to-teal-50'}`}>
                                <h4 className="font-bold text-gray-800 flex items-center gap-2">
                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isDepartment ? 'bg-violet-500' : 'bg-emerald-500'}`}>
                                        {isDepartment ? <Building2 className="w-4 h-4 text-white" /> : <UsersIcon className="w-4 h-4 text-white" />}
                                    </div>
                                    {isDepartment ? '部门绑定' : '关联用户'}
                                </h4>
                                <p className="text-[10px] text-gray-400 mt-1 ml-10">
                                    {isDepartment ? '选择适用该模板的部门' : '选择模板适用的用户'}
                                </p>
                            </div>
                            <div className="p-4 flex-1 overflow-y-auto">
                                <label className="block text-xs font-bold text-gray-500 mb-2">
                                    {isDepartment ? '选择部门' : '选择用户'}
                                </label>
                                {isDepartment ? (
                                    <Select
                                        value={editingTemplate.department || undefined}
                                        onChange={(value) => updateTemplateField('department', value)}
                                        placeholder="请选择部门"
                                        allowClear
                                        showSearch
                                        filterOption={(input, option) =>
                                            (option?.label as string ?? '').toLowerCase().includes(input.toLowerCase())
                                        }
                                        options={departmentList.map(dept => ({ label: dept, value: dept }))}
                                        className="w-full"
                                        style={{ width: '100%' }}
                                        variant="borderless"
                                        suffixIcon={<Search className="w-4 h-4 text-gray-400" />}
                                        dropdownStyle={{ borderRadius: 12 }}
                                    />
                                ) : (
                                    staffLoading ? (
                                        <div className="flex items-center justify-center py-8">
                                            <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
                                            <span className="ml-2 text-gray-400 text-sm">加载中...</span>
                                        </div>
                                    ) : (
                                        <Select
                                            mode="multiple"
                                            value={editingTemplate.userIds || []}
                                            onChange={(values) => updateTemplateField('userIds', values)}
                                            placeholder="请选择用户"
                                            allowClear
                                            showSearch
                                            filterOption={(input, option) =>
                                                (option?.label as string ?? '').toLowerCase().includes(input.toLowerCase())
                                            }
                                            options={staffList.map(s => ({ label: `${s.name}（${s.department} - ${s.position}）`, value: s.zhiybh }))}
                                            className="w-full"
                                            style={{ width: '100%' }}
                                            variant="borderless"
                                            suffixIcon={<Search className="w-4 h-4 text-gray-400" />}
                                            dropdownStyle={{ borderRadius: 12 }}
                                            maxTagCount={5}
                                            maxTagPlaceholder={(omitted) => (
                                                <span className="inline-flex items-center px-2 py-0.5 text-xs bg-emerald-100 text-emerald-700 rounded-full font-medium">
                                                    +{omitted.length} 人
                                                </span>
                                            )}
                                            tagRender={(props) => {
                                                const { value, closable, onClose } = props;
                                                const staff = staffList.find(s => s.zhiybh === value);
                                                // 鑾峰彇褰撳墠鍊煎湪鏁扮粍涓殑绱㈠紩
                                                const currentIndex = (editingTemplate.userIds || []).indexOf(value);
                                                const maxCount = 5;

                                                // 瓒呭嚭 maxTagCount 鐨勯儴鍒嗕笉鍦ㄨ繖閲屾覆鏌擄紝鐢?maxTagPlaceholder 澶勭悊
                                                if (currentIndex >= maxCount) {
                                                    return null;
                                                }

                                                return (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 mr-1 text-xs bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200">
                                                        {staff?.name || value}
                                                        {closable && (
                                                            <X className="w-3 h-3 cursor-pointer hover:text-emerald-900" onClick={onClose} />
                                                        )}
                                                    </span>
                                                );
                                            }}
                                        />
                                    )
                                )}
                                {/* 宸茬粦瀹氭彁绀?*/}
                                {isDepartment && editingTemplate.department && (
                                    <div className="mt-4 p-3 bg-violet-50 rounded-xl border border-violet-100 text-sm text-violet-800">
                                        <div className="font-bold">已绑定</div>
                                        <div className="text-violet-500">{editingTemplate.department}</div>
                                    </div>
                                )}
                                {!isDepartment && editingTemplate.userIds && editingTemplate.userIds.length > 0 && (
                                    <div className="mt-4 p-3 bg-emerald-50 rounded-xl border border-emerald-100 text-sm text-emerald-800">
                                        <div className="font-bold">已关联 {editingTemplate.userIds.length} 人</div>
                                        <div className="text-emerald-500 mt-1 flex flex-wrap gap-1">
                                            {editingTemplate.userIds.map(id => {
                                                const staff = staffList.find(s => s.zhiybh === id);
                                                return staff ? (
                                                    <span key={id} className="px-2 py-0.5 bg-white rounded-full text-xs border border-emerald-200">
                                                        {staff.name}
                                                    </span>
                                                ) : null;
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 绗簩涓崱鐗囷細瑙勫垯缁戝畾锛堝叡鐢級 */}
                    <div className="flex-1 flex flex-col overflow-hidden">
                        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex-1 flex flex-col">
                            <div className="px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-blue-50 to-cyan-50 flex-shrink-0">
                                <h4 className="font-bold text-gray-800 flex items-center gap-2">
                                    <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center"><Code className="w-4 h-4 text-white" /></div>
                                    规则绑定
                                </h4>
                                <p className="text-[10px] text-gray-400 mt-1 ml-10">从规则引擎中选择一个规则图</p>
                            </div>
                            <div className="p-4 flex-1 overflow-y-auto">
                                <label className="block text-xs font-bold text-gray-500 mb-2">选择规则图</label>
                                {ruleGraphLoading ? (
                                    <div className="flex items-center justify-center py-8">
                                        <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                                        <span className="ml-2 text-gray-400 text-sm">加载中...</span>
                                    </div>
                                ) : (
                                    <Select
                                        value={editingTemplate.linkedRuleGraphId || undefined}
                                        onChange={(value) => updateTemplateField('linkedRuleGraphId', value || '')}
                                        placeholder="请选择规则图"
                                        allowClear
                                        showSearch
                                        filterOption={(input, option) =>
                                            (option?.label as string ?? '').toLowerCase().includes(input.toLowerCase())
                                        }
                                        options={ruleGraphList.map(g => ({ label: g.name, value: g.id }))}
                                        className="w-full"
                                        style={{ width: '100%' }}
                                        variant="borderless"
                                        suffixIcon={<Search className="w-4 h-4 text-gray-400" />}
                                        dropdownStyle={{ borderRadius: 12 }}
                                    />
                                )}
                                {editingTemplate.linkedRuleGraphId && (
                                    <div className="mt-4 p-3 bg-blue-50 rounded-xl border border-blue-100 text-sm text-blue-800">
                                        <div className="font-bold">已绑定</div>
                                        <div className="text-blue-500">{ruleGraphList.find(g => g.id === editingTemplate.linkedRuleGraphId)?.name}</div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 绗笁涓崱鐗囷細娴佺▼缁戝畾 */}
                    <div className="flex-1 flex flex-col overflow-hidden" style={{ maxWidth: '25%' }}>
                        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex-1 flex flex-col">
                            <div className="px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-indigo-50 to-violet-50 flex-shrink-0">
                                <h4 className="font-bold text-gray-800 flex items-center gap-2">
                                    <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center"><Workflow className="w-4 h-4 text-white" /></div>
                                    绑定流程
                                </h4>
                                <p className="text-[10px] text-gray-400 mt-1 ml-10">关联绩效流程，按绑定流程自动触发</p>
                            </div>
                            <div className="p-4 flex-1 overflow-y-auto">
                                <label className="block text-xs font-bold text-gray-500 mb-2">选择流程</label>
                                <Select
                                    value={editingTemplate.linkedProcessId || undefined}
                                    onChange={(value) => updateTemplateField('linkedProcessId', value || '')}
                                    placeholder="请选择流程"
                                    allowClear
                                    showSearch
                                    filterOption={(input, option) =>
                                        (option?.label as string ?? '').toLowerCase().includes(input.toLowerCase())
                                    }
                                    options={processOptions}
                                    className="w-full"
                                    style={{ width: '100%' }}
                                    variant="borderless"
                                    suffixIcon={<Search className="w-4 h-4 text-gray-400" />}
                                    dropdownStyle={{ borderRadius: 12 }}
                                />
                                {editingTemplate.linkedProcessId && (
                                    <div className="mt-4 p-3 bg-indigo-50 rounded-xl border border-indigo-100 text-sm text-indigo-800">
                                        <div className="font-bold flex items-center gap-1.5"><Workflow className="w-3.5 h-3.5" /> 已绑定</div>
                                        <div className="text-indigo-500">{processOptions.find(o => String(o.value) === String(editingTemplate.linkedProcessId))?.label || '未找到流程名称'}</div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 绗洓涓崱鐗囷細鍩烘湰淇℃伅锛堝叡鐢級 */}
                    <div className="flex-1 flex flex-col overflow-hidden">
                        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex-1 flex flex-col">
                            <div className="px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-slate-50 flex-shrink-0">
                                <h4 className="font-bold text-gray-800 flex items-center gap-2">
                                    <div className="w-8 h-8 bg-gray-500 rounded-lg flex items-center justify-center"><FileText className="w-4 h-4 text-white" /></div>
                                    基本信息
                                </h4>
                                <p className="text-[10px] text-gray-400 mt-1 ml-10">模板描述信息</p>
                            </div>
                            <div className="p-4 pb-[10px] flex-1 overflow-y-auto">
                                <label className="block text-xs font-bold text-gray-500 mb-2">模板描述</label>
                                <textarea
                                    value={editingTemplate.description}
                                    onChange={e => updateTemplateField('description', e.target.value)}
                                    rows={6}
                                    placeholder="请输入模板描述"
                                    className="w-full border border-gray-200 rounded-xl p-3 text-sm resize-none outline-none focus:border-indigo-400 transition"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    // 鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹?
    // RENDER: 鍒楄〃涓婚〉
    // 鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹佲攣鈹?
    const renderList = () => (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-white px-4 py-3 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex justify-between items-center mb-2.5">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2"><LayoutTemplate className="w-5 h-5 text-indigo-600" /> 绩效模板管理</h2>
                        <p className="text-xs text-gray-500 mt-1">部门模板定义考核内容；个人模板在部门模板基础上定制，统一纳入方案管理。</p>
                    </div>
                    <button onClick={handleCreateTemplate} className="flex items-center gap-2 px-3.5 py-2 bg-indigo-600 text-white text-sm font-bold rounded-lg hover:bg-indigo-700 transition shadow-sm">
                        <Plus className="w-4 h-4" /> 新建{mainTab === 'general' ? '部门' : '个人'}模板
                    </button>
                </div>
                <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
                    {([['general', '部门模板', '定义考核内容与适用对象'], ['personal', '个人模板', '基于部门模板进行定制']] as const).map(([key, label, sub]) => (
                        <button key={key} onClick={() => setMainTab(key)} className={`flex-1 py-2 px-3 rounded-lg text-sm font-bold transition text-left ${mainTab === key ? 'bg-white shadow-sm text-indigo-700' : 'text-gray-500 hover:text-gray-700'}`}>
                            <div>{label}</div>
                            <div className="text-[10px] font-normal text-gray-400">{sub}</div>
                        </button>
                    ))}
                </div>
            </div>

            {/* 妯℃澘鍒楄〃 */}
            {templateLoading ? (
                <div className="flex items-center justify-center h-48">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                    <span className="ml-3 text-gray-400">加载中...</span>
                </div>
            ) : templateList.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 bg-white rounded-2xl border-2 border-dashed border-gray-200 text-gray-400">
                    {mainTab === 'general' ? <LayoutTemplate className="w-10 h-10 mb-2 text-gray-200" /> : <UsersIcon className="w-10 h-10 mb-2 text-gray-200" />}
                    <p className="text-sm">暂无{mainTab === 'general' ? '部门' : '个人'}模板</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {templateList.map(tpl => (
                        <div key={tpl.id} onClick={() => handleEditTemplate(tpl)} className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-indigo-300 transition cursor-pointer group relative overflow-hidden flex flex-col min-h-[84px]">
                            <div className={`absolute top-0 left-0 w-1 h-full ${mainTab === 'general' ? 'bg-indigo-500' : 'bg-violet-500'}`} />
                            <div className="flex justify-between items-start mb-1.5">
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900">{tpl.name || '未命名模板'}</h3>
                                    {tpl.schemeName && <div className="text-[10px] text-indigo-600 font-bold mt-0.5">方案: {tpl.schemeName}</div>}
                                </div>
                                <button onClick={e => handleDeleteTemplate(tpl.id, tpl.name, e)} className="opacity-0 group-hover:opacity-100 p-1 text-gray-300 hover:text-red-500 transition"><Trash2 className="w-4 h-4" /></button>
                            </div>
                            <p className="text-[11px] leading-5 text-gray-400 line-clamp-2 mb-2 flex-1">{tpl.description || '暂无描述'}</p>
                            <div className="flex flex-wrap gap-2 mt-auto">
                                {tpl.period && (
                                    <span className="text-[11px] bg-indigo-50 text-indigo-600 px-2 py-1 rounded-lg font-medium flex items-center gap-1">
                                        <Calendar className="w-3 h-3" /> {tpl.period}
                                    </span>
                                )}
                                {mainTab === 'general' && tpl.department && (
                                    <span className="text-[11px] bg-blue-50 text-blue-600 px-2 py-1 rounded-lg font-medium">{tpl.department}</span>
                                )}
                                {mainTab === 'personal' && tpl.userIds && tpl.userIds.length > 0 && (
                                    <span className="text-[11px] bg-emerald-50 text-emerald-600 px-2 py-1 rounded-lg font-medium">{tpl.userIds.length} 人</span>
                                )}
                                {tpl.linkedRuleGraphId && (
                                    <span className="text-[11px] bg-gray-100 text-gray-600 px-2 py-1 rounded-lg font-medium">已绑定规则</span>
                                )}
                                {tpl.linkedProcessId && (
                                    <span className="text-[11px] bg-violet-50 text-violet-600 px-2 py-1 rounded-lg font-medium">
                                        {processOptions.find(o => String(o.value) === String(tpl.linkedProcessId))?.label || '已绑定流程'}
                                    </span>
                                )}
                            </div>
                            <button onClick={e => handleStartTemplateProcess(tpl, e)} className="mt-2 w-full flex items-center justify-center gap-1.5 py-1.5 bg-gradient-to-r from-indigo-500 to-violet-500 text-white text-xs font-bold rounded-lg hover:from-indigo-600 hover:to-violet-600 shadow-sm transition opacity-0 group-hover:opacity-100">
                                <Workflow className="w-3 h-3" /> 执行流程
                            </button>
                            <button onClick={e => openCalcModal(tpl, e)} className="mt-1.5 w-full flex items-center justify-center gap-1.5 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-bold rounded-lg hover:from-emerald-600 hover:to-teal-600 shadow-sm transition opacity-0 group-hover:opacity-100">
                                <Play className="w-3 h-3 fill-current" /> 执行计算
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );

    // 鈹€鈹€ 璁＄畻 Modal 鈹€鈹€
    const renderCalcModal = () => {
        if (!calcModalOpen || !calcTemplate) return null;

        // 鐘舵€佸浘鏍囧拰棰滆壊
        const getStatusIcon = () => {
            if (!executionStatus) return <Loader2 className="w-5 h-5 text-emerald-500 animate-spin" />;
            switch (executionStatus.status) {
                case 'COMPLETED':
                    return <CheckCircle2 className="w-5 h-5 text-emerald-500" />;
                case 'PARTIAL':
                    return <AlertCircle className="w-5 h-5 text-amber-500" />;
                case 'FAILED':
                    return <XCircle className="w-5 h-5 text-red-500" />;
                default:
                    return <Loader2 className="w-5 h-5 text-emerald-500 animate-spin" />;
            }
        };

        // 璁＄畻杩涘害
        const getProgress = () => {
            if (!executionStatus || executionStatus.total_count === 0) return 0;
            return Math.round((executionStatus.success_count + executionStatus.failed_count) / executionStatus.total_count * 100);
        };

        return (
            <div className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh]">
                    {/* Header */}
                    <div className="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-emerald-50 to-teal-50 flex justify-between items-center flex-none">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-200"><Play className="w-5 h-5 text-white fill-current" /></div>
                            <div>
                                <h3 className="font-bold text-gray-900">执行绩效计算</h3>
                                <p className="text-xs text-gray-500">模板: {calcTemplate.name}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="flex gap-1">{[1,2,3].map(s => (<div key={s} className={`w-2.5 h-2.5 rounded-full transition ${calcStep >= s ? 'bg-emerald-500' : 'bg-gray-200'}`} />))}</div>
                            <button onClick={handleCloseCalcModal} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 transition"><X className="w-5 h-5" /></button>
                        </div>
                    </div>

                    {/* Step 1: Configure */}
                    {calcStep === 1 && (
                        <div className="p-6 space-y-5 overflow-y-auto">
                            <div>
                                <label className="text-xs font-bold text-gray-500 mb-1.5 block flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> 考核周期（必填）</label>
                                <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#4E47DD' } }}>
                                    <DatePicker
                                        picker="month"
                                        value={calcPeriod ? dayjs(calcPeriod) : null}
                                        onChange={(date) => setCalcPeriod(date ? date.format('YYYY-MM') : '')}
                                        className="w-full"
                                        style={{ width: '100%' }}
                                        format="YYYY-MM"
                                        placeholder="请选择年月"
                                        allowClear
                                    />
                                </ConfigProvider>
                            </div>
                            {calcTemplate.department && (
                                <div className="p-3 bg-blue-50 rounded-xl border border-blue-100">
                                    <div className="flex items-center gap-2">
                                        <Building2 className="w-4 h-4 text-blue-600" />
                                        <span className="text-sm font-medium text-blue-900">部门: {calcTemplate.department}</span>
                                    </div>
                                </div>
                            )}
                            <button onClick={handleRunCalc} disabled={!calcPeriod || validationLoading} className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-bold rounded-xl hover:from-emerald-600 hover:to-teal-600 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-lg shadow-emerald-200 flex items-center justify-center gap-2">
                                {validationLoading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" /> 校验数据中...
                                    </>
                                ) : (
                                    <>
                                        <Play className="w-4 h-4 fill-current" /> 开始计算
                                    </>
                                )}
                            </button>
                        </div>
                    )}

                    {/* Step 2: Running */}
                    {calcStep === 2 && (
                        <div className="p-6 space-y-5 overflow-y-auto">
                            <div className="text-center py-4">
                                <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                    {getStatusIcon()}
                                </div>
                                <h4 className="text-lg font-bold text-gray-900 mb-1">
                                    {executionStatus?.status === 'RUNNING' ? '计算执行中...' : executionStatus?.status === 'PENDING' ? '等待执行...' : '处理中'}
                                </h4>
                                {executionStatus && (
                                    <p className="text-sm text-gray-500">
                                        已完成 <span className="font-bold text-emerald-600">{executionStatus.success_count}</span> / {executionStatus.total_count} 条
                                    </p>
                                )}
                            </div>

                            {executionStatus && (
                                <div className="space-y-3">
                                    <Progress
                                        percent={getProgress()}
                                        status={executionStatus.failed_count > 0 ? 'exception' : 'active'}
                                        strokeColor={executionStatus.failed_count > 0 ? '#ef4444' : '#10b981'}
                                    />
                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="p-3 bg-emerald-50 rounded-xl text-center border border-emerald-100">
                                            <div className="text-xl font-black text-emerald-700">{executionStatus.success_count}</div>
                                            <div className="text-[10px] text-emerald-600 font-bold">成功</div>
                                        </div>
                                        <div className="p-3 bg-red-50 rounded-xl text-center border border-red-100">
                                            <div className="text-xl font-black text-red-700">{executionStatus.failed_count}</div>
                                            <div className="text-[10px] text-red-600 font-bold">失败</div>
                                        </div>
                                        <div className="p-3 bg-gray-50 rounded-xl text-center border border-gray-200">
                                            <div className="text-xl font-black text-gray-700">{executionStatus.total_count - executionStatus.success_count - executionStatus.failed_count}</div>
                                            <div className="text-[10px] text-gray-600 font-bold">待处理</div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {executionId && (
                                <div className="text-center text-xs text-gray-400 font-mono">
                                    执行 ID: {executionId}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Step 3: Done */}
                    {calcStep === 3 && executionStatus && (
                        <div className="p-6 space-y-5 overflow-y-auto">
                            <div className="text-center py-4">
                                <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
                                    executionStatus.status === 'COMPLETED' ? 'bg-emerald-100' :
                                    executionStatus.status === 'PARTIAL' ? 'bg-amber-100' : 'bg-red-100'
                                }`}>
                                    {getStatusIcon()}
                                </div>
                                <h4 className="text-xl font-bold text-gray-900 mb-1">
                                    {executionStatus.status === 'COMPLETED' ? '计算完成' :
                                     executionStatus.status === 'PARTIAL' ? '部分完成' : '计算失败'}
                                </h4>
                                <p className="text-sm text-gray-500">
                                    考核期间: <span className="font-bold">{executionStatus.period}</span>
                                </p>
                            </div>

                            <div className="grid grid-cols-3 gap-3">
                                <div className="p-3 bg-emerald-50 rounded-xl text-center border border-emerald-100">
                                    <div className="text-2xl font-black text-emerald-700">{executionStatus.success_count}</div>
                                    <div className="text-[10px] text-emerald-600 font-bold">成功</div>
                                </div>
                                <div className="p-3 bg-red-50 rounded-xl text-center border border-red-100">
                                    <div className="text-2xl font-black text-red-700">{executionStatus.failed_count}</div>
                                    <div className="text-[10px] text-red-600 font-bold">失败</div>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-xl text-center border border-gray-200">
                                    <div className="text-2xl font-black text-gray-700">{executionStatus.total_count}</div>
                                    <div className="text-[10px] text-gray-600 font-bold">总计</div>
                                </div>
                            </div>

                            {executionStatus.started_at && (
                                <div className="text-xs text-gray-400 text-center space-y-1">
                                    <div>开始: {dayjs(executionStatus.started_at).format('YYYY-MM-DD HH:mm:ss')}</div>
                                    {executionStatus.finished_at && (
                                        <div>完成: {dayjs(executionStatus.finished_at).format('YYYY-MM-DD HH:mm:ss')}</div>
                                    )}
                                </div>
                            )}

                            <button onClick={handleCloseCalcModal} className="w-full py-3 bg-gradient-to-r from-indigo-500 to-violet-500 text-white font-bold rounded-xl hover:from-indigo-600 hover:to-violet-600 transition shadow-lg shadow-indigo-200 flex items-center justify-center gap-2">
                                <ExternalLink className="w-4 h-4" /> 完成
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    };

    // 鈹€鈹€ 鏁版嵁鏍￠獙寮规 鈹€鈹€
    const renderValidationModal = () => {
        if (!validationModalOpen || !validationResult) return null;

        return (
            <div className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden max-h-[80vh] flex flex-col">
                    {/* Header */}
                    <div className="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-amber-50 to-orange-50 flex-shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center shadow-lg shadow-amber-200">
                                <AlertCircle className="w-5 h-5 text-white" />
                            </div>
                            <div>
                                <h3 className="font-bold text-gray-900">数据校验未通过</h3>
                                <p className="text-xs text-gray-500">以下问题需要处理后才能执行计算</p>
                            </div>
                        </div>
                    </div>

                    {/* Content */}
                    <div className="p-6 overflow-y-auto flex-1">
                        <div className="space-y-4">
                            {validationResult.warnings.map((moduleWarning, mIndex) => (
                                <div key={mIndex} className="border border-gray-200 rounded-xl overflow-hidden">
                                    {/* 妯″潡鏍囬 */}
                                    <div className="px-4 py-2 bg-gray-50 border-b border-gray-200">
                                        <h4 className="font-bold text-gray-800 text-sm">{moduleWarning.title}</h4>
                                    </div>
                                    {/* 闂鍒楄〃 */}
                                    <div className="p-3">
                                        <div className="space-y-2">
                                            {moduleWarning.items.map((item, iIndex) => {
                                                // 鑾峰彇鏄剧ず鏂囨湰
                                                let displayText = '';
                                                switch (moduleWarning.module) {
                                                    case 'scoreConfig':
                                                        displayText = item.scoreName || '';
                                                        break;
                                                    case 'targetConfig':
                                                        displayText = item.targetName || '';
                                                        break;
                                                    case 'salesProductConfig':
                                                        displayText = `${item.salesmanName || ''} - ${item.productName || ''}${item.productCode ? ` (${item.productCode})` : ''}`;
                                                        break;
                                                }

                                                // 闂绫诲瀷鏍峰紡
                                                const isPending = item.issueType === 'PENDING';
                                                const tagBg = isPending ? 'bg-amber-100' : 'bg-red-100';
                                                const tagText = isPending ? 'text-amber-700' : 'text-red-700';

                                                return (
                                                    <div key={iIndex} className="flex items-center gap-3 py-2 px-3 bg-gray-50 rounded-lg">
                                                        <span className={`px-2 py-0.5 text-xs font-medium rounded ${tagBg} ${tagText}`}>
                                                            {item.issueLabel}
                                                        </span>
                                                        <span className="text-sm text-gray-700 flex-1">{displayText}</span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 border-t border-gray-100 flex justify-end flex-shrink-0">
                        <button
                            onClick={() => {
                                setValidationModalOpen(false);
                                setValidationResult(null);
                            }}
                            className="px-6 py-2.5 bg-gray-100 text-gray-700 text-sm font-bold rounded-xl hover:bg-gray-200 transition"
                        >
                            我知道了
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    // 鈹€鈹€ 璺敱 鈹€鈹€
    if (viewMode === 'EDIT' && editingTemplate) {
        return <>{renderEditor()}{renderCalcModal()}{renderValidationModal()}<ConfirmDialog {...dialogProps} /></>;
    }
    return <>{renderList()}{renderCalcModal()}{renderValidationModal()}<ConfirmDialog {...dialogProps} /></>;
};
