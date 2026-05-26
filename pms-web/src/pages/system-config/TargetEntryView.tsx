import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Empty, Input, InputNumber, Segmented, Select, Table, Tag, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  Check,
  CheckCircle2,
  CircleSlash2,
  Clock3,
  Download,
  Search,
  Send,
  Target,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { ExcelImportModal } from '@/components/upload/ExcelImportModal';
import { MonthDimensionPicker } from '@/components/month-dimension/MonthDimensionPicker';
import { getStaff } from '@/api/staffApi';
import { getTargets, type BackendTarget } from '@/api/targetApi';
import { useAppContext } from '@/store/appStore';
import { currentMonthInShanghai, normalizeMonthValue } from '@/services/periodDimension';
import { ensureProcessRuntime, getExecutionGuard, getRuntimeUserId, upsertTaskStatuses } from '@/services/processRuntime';
import type { PersonTarget, TargetDefinition } from '@/types';
import { loadTemplates, FIXED_NAME_FIELD, type FormTemplate } from './DynamicFormTemplateManager';
import * as XLSX from 'xlsx';

export interface TargetEntryViewProps {
  maintenanceMonth: string;
  workspaceDepartment: string;
  initialTargetId?: string | null;
}

type FillStatus = 'pending' | 'filled';
type ViewMode = 'all' | 'pending' | 'filled';

interface FillStaff {
  id: string;
  name: string;
  department: string;
  group: string;
  position: string;
  remark: string;
  zhiyid: string;
  zhiybh: string;
}

const EMPTY_SELECT = '__EMPTY__';

const mapBackendTarget = (item: BackendTarget): TargetDefinition => ({
  id: String(item.id),
  backendId: item.id,
  name: item.name,
  description: item.description || '',
  unit: item.unit,
  period: normalizeMonthValue(item.period_start) || String(item.period_start || '').slice(0, 7),
  periodEnd: normalizeMonthValue(item.period_end) || String(item.period_end || item.period_start || '').slice(0, 7),
  distributionStatus: item.status === 'ACTIVE' ? 'distributed' : item.status === 'CONFIRMED' ? 'confirmed' : 'draft',
  distributedAt: item.status === 'ACTIVE' || item.status === 'CONFIRMED' ? item.updated_at : undefined,
  createdBy: item.created_by || 'system',
  createdAt: item.created_at || new Date().toISOString(),
  variableKey: item.variable_key || '',
  detailTotal: item.detail_total,
  pendingCount: item.pending_count,
});

const buildStaffFallback = (users: { id: string; name: string; departmentId: string; role: string }[]): FillStaff[] =>
  users.map(user => ({
    id: user.id,
    name: user.name,
    department: user.departmentId,
    group: user.role,
    position: user.role,
    remark: '',
    zhiyid: '',
    zhiybh: '',
  }));

const makeEntryId = (targetId: string, userId: string) => `${targetId}_${userId}`;

const parseImportedValue = (row: Record<string, string>) => {
  const rawValue = row['目标值'] ?? row['数值'] ?? row['填写值'] ?? row.value ?? row.Value ?? row['目标'] ?? '';
  const value = Number(String(rawValue).trim());
  return Number.isNaN(value) ? null : value;
};

const pickImportedName = (row: Record<string, string>) =>
  String(row['姓名'] ?? row['人员'] ?? row['员工'] ?? row['名称'] ?? row.name ?? row.Name ?? '').trim();

const statusMeta: Record<FillStatus, { label: string; color: 'orange' | 'green'; icon: React.ReactNode }> = {
  pending: { label: '已暂存', color: 'orange', icon: <Clock3 className="h-3.5 w-3.5" /> },
  filled: { label: '已提交', color: 'green', icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
};

export const TargetEntryView: React.FC<TargetEntryViewProps> = ({
  maintenanceMonth,
  workspaceDepartment,
  initialTargetId,
}) => {
  const {
    users,
    personTargets,
    setPersonTargets,
    targetDefinitions,
    setTargetDefinitions,
    processes,
    processInstances,
    setProcessInstances,
  } = useAppContext();

  const normalizedMonth = normalizeMonthValue(maintenanceMonth) || currentMonthInShanghai();
  const [selectedMonth, setSelectedMonth] = useState(normalizedMonth);
  const [selectedTargetId, setSelectedTargetId] = useState<string>(initialTargetId || EMPTY_SELECT);
  const [loadingTargets, setLoadingTargets] = useState(false);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffRows, setStaffRows] = useState<FillStaff[]>([]);
  const [staffKeyword, setStaffKeyword] = useState('');
  const [targetKeyword, setTargetKeyword] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [showTplDropdown, setShowTplDropdown] = useState(false);
  const runtimeUserId = getRuntimeUserId();

  // 加载当前部门的动态模板
  const deptTemplates = useMemo(() => loadTemplates().filter(t => t.department === workspaceDepartment), [workspaceDepartment]);

  /** 下载模板 Excel：第一列姓名填充部门全部人员，后续列来自模板字段 */
  const handleDownloadTemplate = (tpl: FormTemplate) => {
    setShowTplDropdown(false);
    // 字段列：跳过固定姓名列（第一列已是姓名）
    const dataFields = tpl.fields.filter(f => f.id !== '__name__');
    const headers = ['姓名', ...dataFields.map(f => f.unit ? `${f.name}(${f.unit})` : f.name)];
    // 每个人员一行，姓名列填充，其余空白
    const rows = staffRows.map(s => {
      const row: Record<string, string> = { '姓名': s.name };
      dataFields.forEach(f => { row[f.unit ? `${f.name}(${f.unit})` : f.name] = ''; });
      return row;
    });
    const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
    // 设置列宽
    ws['!cols'] = headers.map(h => ({ wch: Math.max(h.length * 2, 12) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tpl.name.slice(0, 31));
    XLSX.writeFile(wb, `${tpl.name}_${workspaceDepartment}_模板.xlsx`);
    message.success(`已下载「${tpl.name}」模板，包含 ${staffRows.length} 名人员`);
  };

  useEffect(() => {
    setSelectedMonth(normalizedMonth);
  }, [normalizedMonth]);

  useEffect(() => {
    if (initialTargetId) setSelectedTargetId(initialTargetId);
  }, [initialTargetId]);

  useEffect(() => {
    const loadTargets = async () => {
      setLoadingTargets(true);
      try {
        const res = await getTargets({
          department: workspaceDepartment,
          period_month_start: selectedMonth,
          period_month_end: selectedMonth,
          progress_year: Number(selectedMonth.slice(0, 4)),
          progress_month: Number(selectedMonth.slice(5, 7)),
          page_size: 500,
          page: 1,
        });
        const mapped = (res.data.data?.items ?? []).map(mapBackendTarget);
        setTargetDefinitions(mapped);

        if (mapped.length === 0) {
          setSelectedTargetId(EMPTY_SELECT);
          return;
        }

        const preferred =
          mapped.find(item => item.id === selectedTargetId || String(item.backendId) === selectedTargetId) ||
          (initialTargetId
            ? mapped.find(item => item.id === initialTargetId || String(item.backendId) === initialTargetId)
            : null) ||
          mapped[0];
        setSelectedTargetId(preferred.id);
      } catch (error) {
        console.error(error);
        message.error('加载目标项目失败');
      } finally {
        setLoadingTargets(false);
      }
    };

    void loadTargets();
  }, [workspaceDepartment, selectedMonth, initialTargetId, setTargetDefinitions]);

  useEffect(() => {
    const loadStaff = async () => {
      setLoadingStaff(true);
      try {
        const res = await getStaff({
          department: workspaceDepartment,
          keyword: staffKeyword.trim() || undefined,
        });
        const rows = (res.data.data || []).map(item => ({
          id: String(item.id),
          name: item.name,
          department: item.department || workspaceDepartment,
          group: item.group || '',
          position: item.position || '',
          remark: item.remark || '',
          zhiyid: item.zhiyid || '',
          zhiybh: item.zhiybh || '',
        }));
        setStaffRows(rows);
      } catch (error) {
        console.error(error);
        setStaffRows(
          buildStaffFallback(users).filter(item => !workspaceDepartment || item.department === workspaceDepartment),
        );
      } finally {
        setLoadingStaff(false);
      }
    };

    void loadStaff();
  }, [workspaceDepartment, staffKeyword, users]);

  const targetOptions = useMemo(() => {
    const keyword = targetKeyword.trim().toLowerCase();
    return targetDefinitions.filter(item => {
      if (!keyword) return true;
      return `${item.name} ${item.variableKey}`.toLowerCase().includes(keyword);
    });
  }, [targetDefinitions, targetKeyword]);

  const selectedTarget = useMemo(
    () => targetOptions.find(item => item.id === selectedTargetId) || null,
    [targetOptions, selectedTargetId],
  );

  useEffect(() => {
    if (!workspaceDepartment || !selectedMonth || targetDefinitions.length === 0 || staffRows.length === 0) return;
    setProcessInstances(prev =>
      ensureProcessRuntime({
        processes,
        processInstances: prev,
        scene: 'TARGET',
        department: workspaceDepartment,
        period: selectedMonth,
        projects: targetDefinitions.map(item => ({
          id: item.id,
          name: item.name,
          type: 'TARGET',
          department: workspaceDepartment,
        })),
        staff: staffRows.map(item => ({
          id: Number(item.id),
          name: item.name,
          department: item.department,
        })),
      }),
    );
  }, [workspaceDepartment, selectedMonth, targetDefinitions, staffRows, processes, setProcessInstances]);

  const executionGuard = useMemo(
    () =>
      getExecutionGuard({
        processInstances,
        scene: 'TARGET',
        department: workspaceDepartment,
        period: selectedMonth,
        userId: runtimeUserId,
        projectId: selectedTarget?.id,
      }),
    [processInstances, workspaceDepartment, selectedMonth, runtimeUserId, selectedTarget],
  );

  const activeEntries = useMemo(() => {
    const map = new Map<string, PersonTarget>();
    if (!selectedTarget) return map;
    personTargets
      .filter(item => item.targetDefinitionId === selectedTarget.id)
      .forEach(item => map.set(item.userId, item));
    return map;
  }, [personTargets, selectedTarget]);

  useEffect(() => {
    if (!selectedTarget) {
      setDraftValues({});
      setSelectedRowKeys([]);
      return;
    }

    const nextDrafts: Record<string, string> = {};
    personTargets
      .filter(item => item.targetDefinitionId === selectedTarget.id)
      .forEach(item => {
        nextDrafts[item.userId] = String(item.value);
      });
    setDraftValues(nextDrafts);
    setSelectedRowKeys([]);
  }, [selectedTarget, personTargets]);

  const filteredStaff = useMemo(() => {
    const keyword = staffKeyword.trim().toLowerCase();
    return staffRows
      .filter(item => {
        if (!keyword) return true;
        return [item.name, item.department, item.group, item.position, item.remark, item.zhiyid, item.zhiybh]
          .filter(Boolean)
          .some(field => String(field).toLowerCase().includes(keyword));
      })
      .filter(item => {
        if (viewMode === 'filled') return activeEntries.get(item.id)?.status === 'filled';
        if (viewMode === 'pending') return activeEntries.has(item.id) && activeEntries.get(item.id)?.status !== 'filled';
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  }, [staffRows, staffKeyword, viewMode, activeEntries]);

  const stats = useMemo(() => {
    const total = staffRows.length;
    const filled = staffRows.filter(item => activeEntries.get(item.id)?.status === 'filled').length;
    const pending = staffRows.filter(item => activeEntries.has(item.id) && activeEntries.get(item.id)?.status !== 'filled').length;
    return { total, filled, pending, untouched: Math.max(total - filled - pending, 0) };
  }, [staffRows, activeEntries]);

  const upsertEntry = (staff: FillStaff, value: number, status: FillStatus) => {
    if (!selectedTarget) return;
    setPersonTargets(prev => {
      const index = prev.findIndex(item => item.targetDefinitionId === selectedTarget.id && item.userId === staff.id);
      const next: PersonTarget = {
        id: index >= 0 ? prev[index].id : makeEntryId(selectedTarget.id, staff.id),
        targetDefinitionId: selectedTarget.id,
        userId: staff.id,
        value,
        filledBy: '系统管理员',
        filledAt: new Date().toISOString(),
        status,
      };
      if (index >= 0) {
        const clone = [...prev];
        clone[index] = next;
        return clone;
      }
      return [...prev, next];
    });
  };

  const clearEntry = (staffId: string) => {
    if (!selectedTarget) return;
    setPersonTargets(prev =>
      prev.filter(item => !(item.targetDefinitionId === selectedTarget.id && item.userId === staffId)),
    );
    setDraftValues(prev => {
      const next = { ...prev };
      delete next[staffId];
      return next;
    });
  };

  const commitFromInput = (staff: FillStaff, forceStatus: FillStatus = 'pending') => {
    if (!selectedTarget) return;
    const raw = draftValues[staff.id];
    if (raw === undefined || raw === '') return;
    const value = Number(raw);
    if (Number.isNaN(value)) {
      message.warning(`${staff.name} 的目标值不是有效数字`);
      return;
    }
    const existing = activeEntries.get(staff.id);
    const nextStatus = forceStatus === 'filled' ? 'filled' : existing?.status === 'filled' ? 'filled' : 'pending';
    upsertEntry(staff, value, nextStatus);
  };

  const handleBatchSave = (status: FillStatus) => {
    if (!executionGuard.allowed) {
      message.warning(executionGuard.reason || '???????????');
      return;
    }
    const selected = filteredStaff.filter(item => selectedRowKeys.includes(item.id));
    if (selected.length === 0) {
      message.info('??????');
      return;
    }

    let updated = 0;
    selected.forEach(staff => {
      const raw = draftValues[staff.id];
      if (raw !== undefined && raw !== '') {
        const value = Number(raw);
        if (!Number.isNaN(value)) {
          upsertEntry(staff, value, status);
          updated += 1;
          return;
        }
      }
      const existing = activeEntries.get(staff.id);
      if (existing) {
        upsertEntry(staff, existing.value, status);
        updated += 1;
      }
    });

    if (selectedTarget) {
      const taskIds = executionGuard.tasks.filter(item => item.projectId === selectedTarget.id).map(item => item.id);
      if (taskIds.length > 0) {
        setProcessInstances(prev => upsertTaskStatuses(prev, taskIds, status === 'filled' ? 'SUBMITTED' : 'IN_PROGRESS'));
      }
    }
    message.success(status === 'filled' ? `??? ${updated} ?` : `??? ${updated} ?`);
  };

  const handleBatchClear = () => {
    if (!executionGuard.allowed) {
      message.warning(executionGuard.reason || '???????????');
      return;
    }
    const selected = filteredStaff.filter(item => selectedRowKeys.includes(item.id));
    if (selected.length === 0) {
      message.info('??????');
      return;
    }
    selected.forEach(staff => clearEntry(staff.id));
    message.success(`??? ${selected.length} ??????`);
  };

  const handleBatchImport = (rows: Record<string, string>[]) => {
    if (!executionGuard.allowed) {
      message.warning(executionGuard.reason || '???????????');
      return;
    }
    if (!selectedTarget) {
      message.warning('????????');
      return;
    }

    const staffIndex = new Map<string, FillStaff>();
    staffRows.forEach(item => {
      staffIndex.set(item.name, item);
      if (item.zhiybh) staffIndex.set(item.zhiybh, item);
      if (item.zhiyid) staffIndex.set(item.zhiyid, item);
    });

    let successCount = 0;
    let skippedCount = 0;
    rows.forEach(row => {
      const personKey = pickImportedName(row);
      const value = parseImportedValue(row);
      const staff = personKey ? staffIndex.get(personKey) : undefined;
      if (!staff || value === null) {
        skippedCount += 1;
        return;
      }
      setDraftValues(prev => ({ ...prev, [staff.id]: String(value) }));
      upsertEntry(staff, value, 'filled');
      successCount += 1;
    });

    const taskIds = executionGuard.tasks.filter(item => item.projectId === selectedTarget.id).map(item => item.id);
    if (taskIds.length > 0) {
      setProcessInstances(prev => upsertTaskStatuses(prev, taskIds, 'SUBMITTED'));
    }
    message.success(`?????${successCount} ???? ${skippedCount} ?`);
  };

  const columns: ColumnsType<FillStaff> = [
    {
      title: '人员',
      dataIndex: 'name',
      width: 180,
      fixed: 'left',
      render: (value: string, row) => {
        const entry = activeEntries.get(row.id);
        return (
          <div className="flex flex-col gap-1">
            <div className="font-semibold text-gray-900">{value}</div>
            <div className="text-xs text-gray-400">{row.zhiybh || `ID ${row.id}`}</div>
            {entry ? (
              <Tag color={entry.status === 'filled' ? 'green' : 'orange'} className="mt-1 w-fit">
                {statusMeta[entry.status].label}
              </Tag>
            ) : (
              <Tag className="mt-1 w-fit border-dashed text-gray-500">未填写</Tag>
            )}
          </div>
        );
      },
    },
    {
      title: '部门 / 岗位',
      width: 220,
      render: (_, row) => (
        <div className="space-y-1">
          <div className="text-sm font-medium text-gray-700">{row.department || '-'}</div>
          <div className="text-xs text-gray-400">{row.position || row.group || '-'}</div>
        </div>
      ),
    },
    {
      title: selectedTarget ? `目标值（${selectedTarget.unit || '-'}）` : '目标值',
      width: 240,
      render: (_, row) => {
        const entry = activeEntries.get(row.id);
        return (
          <InputNumber
            min={0}
            precision={2}
            controls={false}
            disabled={!executionGuard.allowed || executionGuard.readonly}
            value={draftValues[row.id] ?? (entry ? entry.value : undefined)}
            onChange={value =>
              setDraftValues(prev => ({
                ...prev,
                [row.id]: value === null ? '' : String(value),
              }))
            }
            onBlur={() => commitFromInput(row, 'pending')}
            onPressEnter={() => commitFromInput(row, 'filled')}
            placeholder="输入后自动暂存"
            className="w-full rounded-xl"
          />
        );
      },
    },
    {
      title: '状态',
      width: 130,
      render: (_, row) => {
        const entry = activeEntries.get(row.id);
        if (!entry) return <Tag className="border-dashed text-gray-500">待录入</Tag>;
        const meta = statusMeta[entry.status];
        return (
          <Tag color={meta.color} icon={meta.icon}>
            {meta.label}
          </Tag>
        );
      },
    },
    {
      title: '操作',
      width: 190,
      fixed: 'right',
      render: (_, row) => {
        const entry = activeEntries.get(row.id);
        return (
          <div className="flex items-center gap-2">
            <Button
              size="small"
              type="default"
              icon={<Check className="h-3.5 w-3.5" />}
              className="inline-flex items-center border-emerald-200 text-emerald-600 hover:border-emerald-300 hover:text-emerald-700"
              disabled={!executionGuard.allowed || executionGuard.readonly}
              onClick={() => {
                const raw = draftValues[row.id];
                if (raw === undefined || raw === '') {
                  if (!entry) {
                    message.warning('请先输入目标值');
                    return;
                  }
                  upsertEntry(row, entry.value, 'filled');
                  return;
                }
                const value = Number(raw);
                if (Number.isNaN(value)) {
                  message.warning(`${row.name} 的目标值不是有效数字`);
                  return;
                }
                upsertEntry(row, value, 'filled');
                if (selectedTarget) {
                  const taskIds = executionGuard.tasks.filter(item => item.projectId === selectedTarget.id).map(item => item.id);
                  if (taskIds.length > 0) {
                    setProcessInstances(prev => upsertTaskStatuses(prev, taskIds, 'SUBMITTED'));
                  }
                }
              }}
            >
              提交
            </Button>
            <Button
              size="small"
              type="default"
              danger
              icon={<CircleSlash2 className="h-3.5 w-3.5" />}
              className="inline-flex items-center border-red-200 text-red-500 hover:border-red-300 hover:text-red-600"
              disabled={!executionGuard.allowed || executionGuard.readonly}
              onClick={() => clearEntry(row.id)}
            >
              清空
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="h-full overflow-auto bg-gray-50 px-6 pb-6">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-5 pt-4">
        {/* 部门信息和维护月份已由父组件 system-config 展示，此处不再重复 */}

        <Card className="rounded-2xl border-gray-100 shadow-sm" bodyStyle={{ padding: 24 }}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <Target className="h-3.5 w-3.5" />
                目标任务录入
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">目标填写工作台</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500">
                  读取当前部门目标设置中的项目，选中目标后直接按人员填写。失焦自动暂存，回车或按钮提交，导入功能仍保留。
                </p>
              </div>
            </div>

            <div className="relative flex flex-wrap items-center gap-3">
              <MonthDimensionPicker value={selectedMonth} onChange={setSelectedMonth} className="w-[160px]" />
              <Input
                allowClear
                prefix={<Search className="h-4 w-4 text-gray-400" />}
                placeholder="搜索目标项目"
                value={targetKeyword}
                onChange={event => setTargetKeyword(event.target.value)}
                className="w-[190px]"
              />
              <Select
                value={selectedTargetId === EMPTY_SELECT ? undefined : selectedTargetId}
                onChange={value => setSelectedTargetId(value)}
                placeholder="选择目标项目"
                className="min-w-[320px]"
                showSearch
                optionFilterProp="label"
                loading={loadingTargets}
                options={targetOptions.map(item => ({
                  label: `${item.name} · ${item.unit} · ${item.period}${item.periodEnd !== item.period ? ` ~ ${item.periodEnd}` : ''}`,
                  value: item.id,
                }))}
                notFoundContent="当前部门和月份下没有目标项目"
              />
              <Button icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen(true)} disabled={!selectedTarget || !executionGuard.allowed || executionGuard.readonly}>
                导入
              </Button>
              <Button
                icon={<Download className="h-4 w-4" />}
                onClick={() => setShowTplDropdown(prev => !prev)}
                disabled={staffRows.length === 0}
              >
                下载模板
              </Button>
              {showTplDropdown && (
                <div className="absolute right-0 top-full mt-1 w-64 bg-white rounded-xl border border-gray-200 shadow-xl z-50 py-1 animate-fade-in">
                  <div className="px-3 py-2 text-xs font-bold text-gray-400 border-b border-gray-100">选择模板下载</div>
                  {deptTemplates.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-gray-400">暂无模板，请先在「模板管理」中创建</div>
                  ) : (
                    deptTemplates.map(tpl => (
                      <button
                        key={tpl.id}
                        onClick={() => handleDownloadTemplate(tpl)}
                        className="w-full text-left px-3 py-2.5 text-sm hover:bg-indigo-50 transition flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-gray-700 truncate">{tpl.name}</span>
                        <span className="text-[10px] text-gray-400 flex-shrink-0">{tpl.fields.length} 列</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[320px_1fr]">
          <Card className="rounded-2xl border-gray-100 shadow-sm" bodyStyle={{ padding: 20 }}>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-indigo-500" />
              <div className="text-base font-bold text-gray-900">人员与进度</div>
            </div>
            <p className="mt-2 text-sm leading-6 text-gray-500">
              默认读取当前部门人员，也支持按姓名、岗位或企微账号筛选。
            </p>

            <div className="mt-4 space-y-3">
              <Input
                allowClear
                prefix={<Search className="h-4 w-4 text-gray-400" />}
                placeholder="搜索姓名 / 岗位 / 企微账号"
                value={staffKeyword}
                onChange={event => setStaffKeyword(event.target.value)}
              />
              <Segmented
                value={viewMode}
                onChange={value => setViewMode(value as ViewMode)}
                options={[
                  { label: '全部', value: 'all' },
                  { label: '暂存', value: 'pending' },
                  { label: '提交', value: 'filled' },
                ]}
                block
              />

              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-2xl bg-indigo-50 px-3 py-3">
                  <div className="text-lg font-bold text-indigo-700">{stats.total}</div>
                  <div className="text-xs text-indigo-500">人员</div>
                </div>
                <div className="rounded-2xl bg-gray-50 px-3 py-3">
                  <div className="text-lg font-bold text-gray-700">{stats.untouched}</div>
                  <div className="text-xs text-gray-500">未填</div>
                </div>
                <div className="rounded-2xl bg-amber-50 px-3 py-3">
                  <div className="text-lg font-bold text-amber-700">{stats.pending}</div>
                  <div className="text-xs text-amber-500">暂存</div>
                </div>
                <div className="rounded-2xl bg-emerald-50 px-3 py-3">
                  <div className="text-lg font-bold text-emerald-700">{stats.filled}</div>
                  <div className="text-xs text-emerald-500">提交</div>
                </div>
              </div>
            </div>
          </Card>

          <Card className="rounded-2xl border-gray-100 shadow-sm" bodyStyle={{ padding: 0 }}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
              <div>
                <div className="text-base font-bold text-gray-900">填写明细</div>
                <div className="mt-1 text-sm text-gray-500">
                  {selectedTarget
                    ? `${selectedTarget.name} · ${selectedTarget.period}${selectedTarget.periodEnd !== selectedTarget.period ? ` ~ ${selectedTarget.periodEnd}` : ''}`
                    : '请先选择目标项目'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  icon={<Clock3 className="h-4 w-4" />}
                  onClick={() => handleBatchSave('pending')}
                  disabled={!selectedTarget || selectedRowKeys.length === 0}
                >
                  批量暂存
                </Button>
                <Button
                  type="primary"
                  icon={<Send className="h-4 w-4" />}
                  onClick={() => handleBatchSave('filled')}
                  disabled={!selectedTarget || selectedRowKeys.length === 0}
                >
                  批量提交
                </Button>
                <Button
                  danger
                  icon={<CircleSlash2 className="h-4 w-4" />}
                  onClick={handleBatchClear}
                  disabled={!selectedTarget || selectedRowKeys.length === 0}
                >
                  批量清空
                </Button>
              </div>
            </div>

            <div className="px-5 py-4">
              {selectedTarget ? (
                <>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-sm text-indigo-700">
                    <span>输入目标值后失焦自动暂存；按回车可直接提交当前人员。</span>
                    <span>当前已选 {selectedRowKeys.length} 人</span>
                  </div>
                  <Table
                    rowKey="id"
                    loading={loadingStaff || loadingTargets}
                    columns={columns}
                    dataSource={filteredStaff}
                    rowSelection={{
                      selectedRowKeys,
                      onChange: keys => setSelectedRowKeys(keys),
                    }}
                    pagination={false}
                    size="middle"
                    scroll={{ x: 980, y: 620 }}
                    locale={{ emptyText: '当前筛选条件下没有人员' }}
                  />
                </>
              ) : (
                <Empty description="请先在上方选择一个目标项目" />
              )}
            </div>
          </Card>
        </div>
      </div>

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="目标值导入"
        expectedColumns={['姓名', '目标值']}
        onImport={handleBatchImport}
      />
    </div>
  );
};

export default TargetEntryView;
