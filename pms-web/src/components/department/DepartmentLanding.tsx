import React, { useEffect, useMemo, useRef, useState } from 'react';
import { message } from 'antd';
import * as XLSX from 'xlsx';
import {
  ArrowRight,
  Building2,
  Check,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import {
  getDepartmentProfile,
  getStaff,
  saveDepartmentProfile,
  type PositionRelation,
  type StaffPayload,
} from '@/api/staffApi';

export interface SyncSourceItem {
  id: number | string;
  name: string;
  description?: string;
}

export interface DepartmentLandingProps {
  title: string;
  description: string;
  itemLabel: string;
  departments: string[];
  counts: Record<string, number>;
  onSelect: (department: string) => void;
  allowOrgEditing?: boolean;
  onOpenOrgManager?: () => void;
  orgManagerLabel?: string;
  cardActionMode?: 'select' | 'edit';
  loading?: boolean;
  error?: string | null;
  syncConfig?: {
    itemLabel: string;
    sourceItems: SyncSourceItem[];
    loadingItems?: boolean;
    onConfirm: (targetDepartments: string[], selectedItemIds: (number | string)[]) => Promise<void>;
  };
  onDepartmentsChanged?: () => Promise<void> | void;
}

type EditableDepartmentStaff = StaffPayload & {
  tempId: string;
};

type ResolvedDepartmentStaff = StaffPayload & {
  tempId: string;
};

type StaffDirectoryItem = {
  id: string;
  name: string;
  department: string;
  position: string;
};

type PositionRelationDraft = {
  managerType: 'LOCAL_POSITION' | 'GLOBAL_POSITION' | 'SPECIFIC_STAFF';
  managerPosition: string;
  managerStaffId: string;
  managerStaffName: string;
  aggregationLevel: 1 | 2 | 3;
};

const AGGREGATION_LEVEL_OPTIONS: Array<{
  value: 1 | 2 | 3;
  label: string;
  description: string;
}> = [
  { value: 1, label: '1级', description: '聚合整个部门' },
  { value: 2, label: '2级', description: '聚合到组' },
  { value: 3, label: '3级', description: '聚合到个人' },
];

type UnresolvedIdRow = {
  tempId: string;
  name: string;
  position: string;
  group: string;
  zhiybh: string;
  reason: string;
  zhiyid: string;
};

interface SyncModalProps {
  departments: string[];
  syncConfig: NonNullable<DepartmentLandingProps['syncConfig']>;
  onClose: () => void;
}

const createEmptyDepartmentStaff = (position = ''): EditableDepartmentStaff => ({
  tempId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  name: '',
  department: '',
  group: '',
  position,
  remark: '',
  zhiyid: '',
  zhiybh: '',
});

const createTempId = (prefix: string) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const tokenInputClassName =
  'h-9 w-full border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500';

export const DepartmentLanding: React.FC<DepartmentLandingProps> = ({
  title,
  description,
  itemLabel,
  departments,
  counts,
  onSelect,
  allowOrgEditing = true,
  onOpenOrgManager,
  orgManagerLabel = '去组织架构维护',
  cardActionMode = 'select',
  loading = false,
  error = null,
  syncConfig,
  onDepartmentsChanged,
}) => {
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<string | null>(null);
  const handleCardClick = (department: string) => {
    if (cardActionMode === 'edit') {
      setEditingDepartment(department);
      return;
    }
    onSelect(department);
  };

  return (
    <div className="animate-fade-in space-y-5">
      <section className="overflow-hidden rounded-[20px] border border-slate-200 bg-white shadow-sm">
        <div className="bg-[radial-gradient(circle_at_top_left,rgba(99,102,241,0.12),transparent_30%),linear-gradient(90deg,#f8fafc_0%,#ffffff_45%,#eef2ff_100%)] px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/80 px-3 py-1 text-xs font-semibold text-indigo-700">
                <FolderOpen className="h-3.5 w-3.5" />
                部门首页
              </div>
              <h2 className="mt-2 text-[16px] font-bold tracking-tight text-slate-950">{title}</h2>
              <p className="mt-1 text-xs leading-5 text-slate-500 line-clamp-2">{description}</p>
              {error && <p className="mt-3 text-sm font-medium text-red-600">{error}</p>}
            </div>

            <div className="flex items-center gap-3">
              {allowOrgEditing ? (
                <button
                  type="button"
                  onClick={() => setEditingDepartment('')}
                  className="inline-flex h-9 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  新增部门
                </button>
              ) : onOpenOrgManager ? (
                <button
                  type="button"
                  onClick={onOpenOrgManager}
                  className="inline-flex h-9 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Building2 className="h-4 w-4" />
                  {orgManagerLabel}
                </button>
              ) : null}
              {syncConfig && (
                <button
                  type="button"
                  onClick={() => setShowSyncModal(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-2xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
                >
                  <RefreshCw className="h-4 w-4" />
                  同步复用
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 text-slate-500">
          <Loader2 className="mb-3 h-10 w-10 animate-spin text-indigo-500" />
          <p className="text-sm">正在加载部门列表...</p>
        </div>
      ) : departments.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
          暂无可用部门，请先维护部门与人员数据。</div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {departments.map(department => (
            <button
              key={department}
              type="button"
              onClick={() => handleCardClick(department)}
              className="group min-h-[72px] w-full rounded-[16px] border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-indigo-300 hover:shadow-md sm:w-[220px]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Building2 className="h-3.5 w-3.5" />
                </div>
                <div className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-500">
                  {counts[department] ?? 0} 个{itemLabel}
                </div>
              </div>

              <div className="mt-2">
                <h3 className="text-sm font-semibold text-slate-900">{department}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500 line-clamp-2">
                  在该部门下维护{itemLabel}内容，进入后默认带入当前部门上下文。</p>
              </div>

              <div className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-indigo-600 transition group-hover:text-indigo-700">
                {cardActionMode === 'edit' ? '维护组织' : '进入配置'}
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>

              {allowOrgEditing && (
                cardActionMode !== 'edit' && (
                <button
                  type="button"
                  onClick={event => {
                    event.stopPropagation();
                    setEditingDepartment(department);
                  }}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition hover:text-indigo-700"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  编辑部门
                </button>
                )
              )}
            </button>
          ))}
        </div>
      )}

      {syncConfig && showSyncModal && (
        <SyncModal
          departments={departments}
          syncConfig={syncConfig}
          onClose={() => setShowSyncModal(false)}
        />
      )}

      {editingDepartment !== null && (
        <DepartmentEditorModal
          departmentName={editingDepartment}
          onClose={() => setEditingDepartment(null)}
          onSaved={async () => {
            setEditingDepartment(null);
            await onDepartmentsChanged?.();
          }}
        />
      )}
    </div>
  );
};

const DepartmentEditorModal: React.FC<{
  departmentName: string;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}> = ({ departmentName, onClose, onSaved }) => {
  const [department, setDepartment] = useState(departmentName);
  const [positions, setPositions] = useState<string[]>([]);
  const [positionRelations, setPositionRelations] = useState<Record<string, PositionRelationDraft>>({});
  const [groups, setGroups] = useState<string[]>([]);
  const [positionInput, setPositionInput] = useState('');
  const [groupInput, setGroupInput] = useState('');
  const [staffs, setStaffs] = useState<EditableDepartmentStaff[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryItem[]>([]);
  const [pendingSave, setPendingSave] = useState<{
    department: string;
    positions: string[];
    positionRelations: PositionRelation[];
    staffs: ResolvedDepartmentStaff[];
  } | null>(null);
  const [unresolvedRows, setUnresolvedRows] = useState<UnresolvedIdRow[]>([]);

  useEffect(() => {
    const loadDepartment = async () => {
      if (!departmentName) {
        setDepartment('');
        setPositions([]);
        setPositionRelations({});
        setGroups([]);
        setStaffDirectory([]);
        setStaffs([createEmptyDepartmentStaff()]);
        return;
      }

      setLoading(true);
      try {
        const [response, profileResponse, allStaffResponse] = await Promise.all([
          getStaff({ department: departmentName }),
          getDepartmentProfile(departmentName),
          getStaff(),
        ]);
        const rows = response.data.data || [];
        const profile = profileResponse.data.data;
        const allStaffRows = allStaffResponse.data.data || [];
        const existingPositions = Array.from(
          new Set([
            ...rows.map(item => String(item.position || '').trim()).filter(Boolean),
            ...((profile?.positions || []).map(item => String(item || '').trim()).filter(Boolean)),
          ]),
        );
        const existingGroups = Array.from(
          new Set(rows.map(item => String(item.group || '').trim()).filter(Boolean)),
        );

        setDepartment(departmentName);
        setPositions(existingPositions);
        setPositionRelations(
          Object.fromEntries(
            ((profile?.positionRelations || []) as PositionRelation[])
              .filter(item => item.position)
              .map(item => [
                item.position,
                {
                  managerType: item.managerType || 'LOCAL_POSITION',
                  managerPosition: item.managerPosition || '',
                  managerStaffId: item.managerStaffId || '',
                  managerStaffName: item.managerStaffName || '',
                  aggregationLevel: item.aggregationLevel || 3,
                } satisfies PositionRelationDraft,
              ]),
          ),
        );
        setGroups(existingGroups);
        setStaffDirectory(
          allStaffRows.map(item => ({
            id: String(item.zhiyid || item.id || ''),
            name: String(item.name || '').trim(),
            department: String(item.department || '').trim(),
            position: String(item.position || '').trim(),
          })),
        );
        setStaffs(
          rows.length
            ? rows.map(item => ({ ...item, tempId: `staff_${item.id}` }))
            : [createEmptyDepartmentStaff(existingPositions[0] || '')],
        );
      } catch {
        message.error('加载部门信息失败');
      } finally {
        setLoading(false);
      }
    };

    void loadDepartment();
  }, [departmentName]);

  const addPosition = () => {
    const nextPosition = positionInput.trim();
    if (!nextPosition || positions.includes(nextPosition)) return;
    setPositions(prev => [...prev, nextPosition]);
    setPositionRelations(prev => ({
      ...prev,
      [nextPosition]: {
        managerType: 'LOCAL_POSITION',
        managerPosition: '',
        managerStaffId: '',
        managerStaffName: '',
        aggregationLevel: 3,
      },
    }));
    setPositionInput('');
    setStaffs(prev => {
      if (prev.length === 0) return [createEmptyDepartmentStaff(nextPosition)];
      if (prev[0]?.position) return prev;
      return prev.map((item, index) => (index === 0 ? { ...item, position: nextPosition } : item));
    });
  };

  const addGroup = () => {
    const nextGroup = groupInput.trim();
    if (!nextGroup || groups.includes(nextGroup)) return;
    setGroups(prev => [...prev, nextGroup]);
    setGroupInput('');
    setStaffs(prev => {
      if (prev.length === 0) return [createEmptyDepartmentStaff(positions[0] || '')];
      if (prev[0]?.group) return prev;
      return prev.map((item, index) => (index === 0 ? { ...item, group: nextGroup } : item));
    });
  };

  const removePosition = (positionName: string) => {
    setPositions(prev => prev.filter(position => position !== positionName));
    setPositionRelations(prev => {
      const next = { ...prev };
      delete next[positionName];
      Object.keys(next).forEach(key => {
        if (next[key]?.managerPosition === positionName) {
          next[key] = {
            ...next[key],
            managerPosition: '',
          };
        }
      });
      return next;
    });
    setStaffs(prev =>
      prev.map(item => (item.position === positionName ? { ...item, position: '' } : item)),
    );
  };

  const updatePositionManagerType = (
    positionName: string,
    managerType: 'LOCAL_POSITION' | 'GLOBAL_POSITION' | 'SPECIFIC_STAFF',
  ) => {
    setPositionRelations(prev => ({
      ...prev,
        [positionName]: {
          managerType,
          managerPosition: '',
          managerStaffId: '',
          managerStaffName: '',
          aggregationLevel: prev[positionName]?.aggregationLevel || 3,
        },
      }));
  };

  const updatePositionManagerPosition = (positionName: string, managerPosition: string) => {
    setPositionRelations(prev => ({
      ...prev,
      [positionName]: {
          ...(prev[positionName] || {
            managerType: 'LOCAL_POSITION',
            managerPosition: '',
            managerStaffId: '',
            managerStaffName: '',
            aggregationLevel: 3,
          }),
        managerPosition: managerPosition === positionName ? '' : managerPosition,
      },
    }));
  };

  const updatePositionManagerStaff = (positionName: string, staffId: string) => {
    const selectedStaff = staffDirectory.find(item => item.id === staffId);
    setPositionRelations(prev => ({
      ...prev,
      [positionName]: {
          ...(prev[positionName] || {
            managerType: 'SPECIFIC_STAFF',
            managerPosition: '',
            managerStaffId: '',
            managerStaffName: '',
            aggregationLevel: 3,
          }),
        managerStaffId: staffId,
        managerStaffName: selectedStaff?.name || '',
        managerPosition: selectedStaff?.position || '',
      },
    }));
  };

  const updatePositionAggregationLevel = (positionName: string, aggregationLevel: 1 | 2 | 3) => {
    setPositionRelations(prev => ({
      ...prev,
      [positionName]: {
        ...(prev[positionName] || {
          managerType: 'LOCAL_POSITION',
          managerPosition: '',
          managerStaffId: '',
          managerStaffName: '',
          aggregationLevel: 3,
        }),
        aggregationLevel,
      },
    }));
  };

  const updateStaffField = (index: number, field: keyof StaffPayload, value: string) => {
    setStaffs(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };

      if (field === 'position') {
        for (let i = index + 1; i < next.length; i += 1) {
          next[i] = { ...next[i], position: value };
        }
      }

      return next;
    });
  };

  const addStaffRow = () => {
    const inheritedPosition = staffs[staffs.length - 1]?.position || positions[0] || '';
    setStaffs(prev => [...prev, createEmptyDepartmentStaff(inheritedPosition)]);
  };

  const removeStaffRow = (tempId: string) => {
    setStaffs(prev => prev.filter(row => row.tempId !== tempId));
  };

  const importStaffFile = async (file?: File) => {
    if (!file) return;

    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });

    if (!rows.length) {
      message.warning('导入文件没有有效数据');
      return;
    }

    const importedRows = rows.map((row, index) => {
      const position = String(
        row['宀椾綅'] ||
          row.position ||
          row['鑱屼綅'] ||
          staffs[staffs.length - 1]?.position ||
          positions[0] ||
          '',
      ).trim();

      return {
        ...createEmptyDepartmentStaff(position),
        tempId: `import_${Date.now()}_${index}`,
        name: String(row['濮撳悕'] || row.name || row['人员'] || '').trim(),
        position,
        group: String(row['小组'] || row.group || '').trim(),
        zhiybh: String(row['企微账号'] || row.zhiybh || row['璐﹀彿'] || '').trim(),
        zhiyid: String(row['浼佸井鐢ㄦ埛ID'] || row.zhiyid || row['鐢ㄦ埛ID'] || '').trim(),
      } satisfies EditableDepartmentStaff;
    });

    const importedPositions = Array.from(new Set(importedRows.map(item => item.position).filter(Boolean)));
    const importedGroups = Array.from(new Set(importedRows.map(item => item.group).filter(Boolean)));
    setPositions(prev => Array.from(new Set([...prev, ...importedPositions])));
    setGroups(prev => Array.from(new Set([...prev, ...importedGroups])));
    setStaffs(prev => [...prev, ...importedRows]);
    message.success(`已导入 ${importedRows.length} 名人员`);
  };

  const validateForSave = () => {
    const nextDepartment = department.trim();
    if (!nextDepartment) {
      message.warning('请先填写部门名称');
      return null;
    }

    const validStaffs = staffs
      .map(item => ({
        id: item.id,
        tempId: item.tempId,
        name: String(item.name || '').trim(),
        department: nextDepartment,
        group: String(item.group || '').trim(),
        position: String(item.position || '').trim(),
        zhiyid: String(item.zhiyid || '').trim(),
        zhiybh: String(item.zhiybh || '').trim(),
      }))
      .filter(item => item.name);

    if (!validStaffs.length) {
      message.warning('请至少维护一名人员');
      return null;
    }

    if (validStaffs.some(item => !item.position)) {
      message.warning('人员岗位不能为空');
      return null;
    }

    return {
      department: nextDepartment,
      positions: Array.from(new Set([...positions, ...validStaffs.map(item => item.position)])).filter(Boolean),
      positionRelations: Array.from(
        new Set([...positions, ...validStaffs.map(item => item.position)]),
      )
        .filter(Boolean)
          .map(position => ({
            position,
            managerType: positionRelations[position]?.managerType || 'LOCAL_POSITION',
            managerPosition: String(positionRelations[position]?.managerPosition || '').trim(),
            managerStaffId: String(positionRelations[position]?.managerStaffId || '').trim(),
            managerStaffName: String(positionRelations[position]?.managerStaffName || '').trim(),
            aggregationLevel: positionRelations[position]?.aggregationLevel || 3,
          })),
      staffs: validStaffs,
    };
  };

  const resolveUserIds = async (payload: ReturnType<typeof validateForSave>) => {
    if (!payload) return null;

    const allStaffResponse = await getStaff();
    const allStaff = allStaffResponse.data.data || [];

    const unresolved: UnresolvedIdRow[] = [];
    const resolvedStaffs: ResolvedDepartmentStaff[] = payload.staffs.map(item => {
      if (item.zhiyid) return item;

      const nameMatches = allStaff.filter(candidate => candidate.name === item.name);
      const accountMatches = item.zhiybh
        ? nameMatches.filter(candidate => String(candidate.zhiybh || '').trim() === item.zhiybh)
        : [];
      const candidates = accountMatches.length > 0 ? accountMatches : nameMatches;

      if (candidates.length === 1 && candidates[0]?.zhiyid) {
        return { ...item, zhiyid: String(candidates[0].zhiyid || '').trim() };
      }

      let reason = '系统中未找到该人员，请补充企业微信用户 ID';
      if (candidates.length > 1) {
        reason = '存在重名人员，请补充企业微信用户 ID';
      } else if (candidates.length === 1 && !candidates[0]?.zhiyid) {
        reason = '系统内该人员缺少企业微信用户 ID，请补充';
      }

      unresolved.push({
        tempId: item.tempId,
        name: item.name,
        position: item.position,
        group: item.group,
        zhiybh: item.zhiybh,
        reason,
        zhiyid: '',
      });

      return item;
    });

    return { unresolved, resolvedStaffs };
  };

  const doSave = async (payload: {
    department: string;
    positions: string[];
    positionRelations: PositionRelation[];
    staffs: ResolvedDepartmentStaff[];
  }) => {
    setSaving(true);
    try {
      await saveDepartmentProfile({
        originalName: departmentName || undefined,
        department: payload.department,
        positions: payload.positions,
        positionRelations: payload.positionRelations,
        staffs: payload.staffs.map(item => ({
          id: item.id,
          name: item.name,
          department: item.department,
          group: item.group,
          position: item.position,
          remark: '',
          zhiyid: item.zhiyid,
          zhiybh: item.zhiybh,
        })),
      });
      message.success('部门已保存');
      setPendingSave(null);
      setUnresolvedRows([]);
      await onSaved();
    } catch {
      message.error('保存部门失败');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    const payload = validateForSave();
    if (!payload) return;

    setSaving(true);
    try {
      const resolvedResult = await resolveUserIds(payload);
      if (!resolvedResult) return;

      if (resolvedResult.unresolved.length > 0) {
        setPendingSave({
          department: payload.department,
          positions: payload.positions,
          positionRelations: payload.positionRelations,
          staffs: resolvedResult.resolvedStaffs,
        });
        setUnresolvedRows(resolvedResult.unresolved);
        setSaving(false);
        return;
      }

      await doSave({
        department: payload.department,
        positions: payload.positions,
        positionRelations: payload.positionRelations,
        staffs: resolvedResult.resolvedStaffs,
      });
    } catch {
      message.error('校验人员用户 ID 失败');
      setSaving(false);
    }
  };

  const confirmResolvedIds = async () => {
    if (!pendingSave) return;
    if (unresolvedRows.some(row => !row.zhiyid.trim())) {
      message.warning('请先补全所有待确认的企业微信用户 ID');
      return;
    }

    const staffMap = new Map(pendingSave.staffs.map(item => [item.tempId, item]));
    unresolvedRows.forEach(row => {
      const existing = staffMap.get(row.tempId);
      if (existing) staffMap.set(row.tempId, { ...existing, zhiyid: row.zhiyid.trim() });
    });

    await doSave({
      ...pendingSave,
      staffs: Array.from(staffMap.values()),
    });
  };

  return (
    <>
      <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/45 p-5 backdrop-blur-sm">
        <div className="flex max-h-[96vh] h-[92vh] w-[min(86vw,1520px)] flex-col overflow-hidden rounded-[20px] bg-white shadow-2xl">
          <div className="flex items-start justify-between border-b border-slate-200 px-8 py-6">
            <div>
              <h3 className="text-[30px] font-bold tracking-tight text-slate-950">
                {departmentName ? '编辑部门' : '新增部门'}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                维护部门名称、岗位上下级、小组和人员列表。直属关系按岗位上下级自动推导，企业微信用户 ID 默认自动识别，只有匹配失败时才需要补录。
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          <div className="grid flex-1 grid-cols-1 overflow-hidden xl:grid-cols-[380px_1fr]">
            <aside className="overflow-y-auto border-b border-slate-200 bg-slate-50/70 px-8 py-7 xl:border-b-0 xl:border-r">
              <div className="space-y-8">
                <section className="space-y-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">部门名称</div>
                    <div className="mt-1 text-xs leading-5 text-slate-500">用于所有模块的部门上下文绑定。</div>
                  </div>
                  <input
                    value={department}
                    onChange={event => setDepartment(event.target.value)}
                    className={tokenInputClassName}
                    placeholder="例如：人力资源部"
                  />
                </section>

                <section className="space-y-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">岗位</div>
                    <div className="mt-1 text-xs leading-5 text-slate-500">
                      先定义岗位，再维护岗位上下级关系。新增人员时默认继承上一行岗位。
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      value={positionInput}
                      onChange={event => setPositionInput(event.target.value)}
                      className={tokenInputClassName}
                      placeholder="输入岗位名称"
                    />
                    <button
                      type="button"
                      onClick={addPosition}
                      className="inline-flex h-9 min-w-[88px] items-center justify-center border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
                    >
                      添加
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {positions.length > 0 ? (
                      positions.map(item => (
                        <span
                          key={item}
                          className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          {item}
                          <button
                            type="button"
                            onClick={() => removePosition(item)}
                            className="text-slate-400 transition hover:text-slate-700"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      ))
                    ) : (
                      <div className="text-xs text-slate-400">尚未添加岗位</div>
                    )}
                  </div>
                </section>

                <section className="space-y-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">岗位上下级</div>
                    <div className="mt-1 text-xs leading-5 text-slate-500">
                      每个岗位都需要配置聚合等级，并可维护直属上级。流程中的直属上级会优先按这里的配置解析。
                    </div>
                  </div>
                  <div className="space-y-2">
                    {positions.length > 0 ? (
                      positions.map(position => (
                        <div
                          key={`${position}_manager`}
                          className="space-y-2 border border-slate-200 bg-white px-3 py-3"
                        >
                          <div className="text-sm font-medium text-slate-700">{position}</div>
                          <div className="grid grid-cols-[140px_1fr] items-center gap-3">
                            <div className="text-xs font-medium text-slate-500">聚合等级</div>
                            <select
                              value={positionRelations[position]?.aggregationLevel || 3}
                              onChange={event =>
                                updatePositionAggregationLevel(position, Number(event.target.value) as 1 | 2 | 3)
                              }
                              className="h-9 w-full appearance-none border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500"
                            >
                              {AGGREGATION_LEVEL_OPTIONS.map(option => (
                                <option key={`${position}_level_${option.value}`} value={option.value}>
                                  {option.label} - {option.description}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-[140px_1fr] items-center gap-3">
                            <select
                              value={positionRelations[position]?.managerType || 'LOCAL_POSITION'}
                              onChange={event =>
                                updatePositionManagerType(
                                  position,
                                  event.target.value as 'LOCAL_POSITION' | 'GLOBAL_POSITION' | 'SPECIFIC_STAFF',
                                )
                              }
                              className="h-9 w-full appearance-none border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500"
                            >
                              <option value="LOCAL_POSITION">本部门岗位</option>
                              <option value="GLOBAL_POSITION">全局岗位</option>
                              <option value="SPECIFIC_STAFF">指定人员</option>
                            </select>

                            {(positionRelations[position]?.managerType || 'LOCAL_POSITION') === 'SPECIFIC_STAFF' ? (
                              <select
                                value={positionRelations[position]?.managerStaffId || ''}
                                onChange={event => updatePositionManagerStaff(position, event.target.value)}
                                className="h-9 w-full appearance-none border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500"
                              >
                                <option value="">/</option>
                                {staffDirectory.map(item => (
                                  <option key={`${position}_${item.id}`} value={item.id}>
                                    {item.name} / {item.department || '-'} / {item.position || '-'}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <select
                                value={positionRelations[position]?.managerPosition || ''}
                                onChange={event => updatePositionManagerPosition(position, event.target.value)}
                                className="h-9 w-full appearance-none border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500"
                              >
                                <option value="">/</option>
                                {((positionRelations[position]?.managerType || 'LOCAL_POSITION') === 'LOCAL_POSITION'
                                  ? positions.filter(item => item !== position)
                                  : Array.from(
                                      new Set(
                                        staffDirectory
                                          .map(item => item.position)
                                          .filter(item => item && item !== position),
                                      ),
                                    )
                                  ).map(item => (
                                  <option key={`${position}_${item}`} value={item}>
                                    {item}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-slate-400">请先添加岗位后再维护上下级关系</div>
                    )}
                  </div>
                </section>

                <section className="space-y-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">小组</div>
                    <div className="mt-1 text-xs leading-5 text-slate-500">
                      维护部门下的小组名称，人员可直接选择或继承已有小组。
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      value={groupInput}
                      onChange={event => setGroupInput(event.target.value)}
                      className={tokenInputClassName}
                      placeholder="输入小组名称"
                    />
                    <button
                      type="button"
                      onClick={addGroup}
                      className="inline-flex h-9 min-w-[88px] items-center justify-center border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
                    >
                      添加
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {groups.length > 0 ? (
                      groups.map(item => (
                        <span
                          key={item}
                          className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          {item}
                          <button
                            type="button"
                            onClick={() => setGroups(prev => prev.filter(group => group !== item))}
                            className="text-slate-400 transition hover:text-slate-700"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      ))
                    ) : (
                      <div className="text-xs text-slate-400">尚未添加小组</div>
                    )}
                  </div>
                </section>
              </div>
            </aside>

            <main className="flex min-h-0 flex-col overflow-hidden px-8 py-7">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xl font-semibold text-slate-950">人员列表</div>
                  <div className="mt-1 text-sm leading-6 text-slate-500">
                    用户 ID 不在这里直接维护。保存时系统会按姓名和账号自动匹配，只有失败时才弹窗补录。
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex h-9 cursor-pointer items-center border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700">
                    导入人员
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={event => void importStaffFile(event.target.files?.[0])}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={addStaffRow}
                    className="inline-flex h-9 items-center gap-2 border border-indigo-600 bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    新增人员
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden border border-slate-300 bg-white">
                <div className="grid grid-cols-[1.5fr_1fr_1fr_56px] border-b border-slate-300 bg-slate-100 text-xs font-semibold text-slate-600">
                  <div className="border-r border-slate-300 px-3 py-2">姓名</div>
                  <div className="border-r border-slate-300 px-3 py-2">岗位</div>
                  <div className="border-r border-slate-300 px-3 py-2">小组</div>
                  <div className="px-3 py-2 text-center">操作</div>
                </div>

                <div className="h-full max-h-[62vh] overflow-auto">
                  <div>
                    {staffs.map((item, index) => (
                      <div
                        key={item.tempId}
                        className="grid grid-cols-[1.5fr_1fr_1fr_56px] items-stretch border-b border-slate-300"
                      >
                        <div className="border-r border-slate-300">
                          <input
                            value={item.name}
                            onChange={event => updateStaffField(index, 'name', event.target.value)}
                            className="h-9 w-full border-0 bg-white px-3 text-sm text-slate-900 outline-none"
                            placeholder="姓名"
                          />
                        </div>
                        <div className="border-r border-slate-300">
                          <select
                            value={item.position}
                            onChange={event => updateStaffField(index, 'position', event.target.value)}
                            className="h-9 w-full appearance-none border-0 bg-white px-3 text-sm text-slate-900 outline-none"
                          >
                            <option value="">选择岗位</option>
                            {positions.map(position => (
                              <option key={position} value={position}>
                                {position}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="border-r border-slate-300">
                          <select
                            value={item.group}
                            onChange={event => updateStaffField(index, 'group', event.target.value)}
                            className="h-9 w-full appearance-none border-0 bg-white px-3 text-sm text-slate-900 outline-none"
                          >
                            <option value="">/</option>
                            {groups.map(group => (
                              <option key={group} value={group}>
                                {group}
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeStaffRow(item.tempId)}
                          className="flex h-9 items-center justify-center text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </main>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 bg-white px-8 py-5">
            <div className="text-sm text-slate-500">
              {loading ? '正在加载...' : `当前共 ${staffs.length} 行人员`}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-11 items-center rounded-2xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex h-11 items-center rounded-2xl bg-indigo-600 px-5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? '保存中...' : '保存部门'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {unresolvedRows.length > 0 && pendingSave && (
        <IdResolutionModal
          rows={unresolvedRows}
          saving={saving}
          onChange={(tempId, value) =>
            setUnresolvedRows(prev =>
              prev.map(row => (row.tempId === tempId ? { ...row, zhiyid: value } : row)),
            )
          }
          onClose={() => {
            if (saving) return;
            setPendingSave(null);
            setUnresolvedRows([]);
          }}
          onConfirm={() => void confirmResolvedIds()}
        />
      )}
    </>
  );
};

const IdResolutionModal: React.FC<{
  rows: UnresolvedIdRow[];
  saving: boolean;
  onChange: (tempId: string, value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}> = ({ rows, saving, onChange, onClose, onConfirm }) => {
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-5 backdrop-blur-sm">
      <div className="w-[min(64vw,980px)] overflow-hidden rounded-[26px] bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-7 py-5">
          <div>
            <div className="text-2xl font-semibold text-slate-950">补充企业微信用户 ID</div>
            <div className="mt-2 text-sm leading-6 text-slate-500">
              以下人员无法通过姓名或账号自动匹配，请补充企业微信用户 ID 后继续保存。            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-auto px-7 py-6">
          <div className="space-y-4">
            {rows.map(row => (
              <div key={row.tempId} className="rounded-[22px] bg-slate-50 p-5 ring-1 ring-slate-200">
                <div className="grid grid-cols-[1.2fr_1fr_1fr] gap-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">人员</div>
                    <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <UserRound className="h-4 w-4 text-slate-400" />
                      {row.name}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {row.position || '未设置岗位'} / {row.group || '/'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">企微账号</div>
                    <div className="mt-1 text-sm text-slate-800">{row.zhiybh || '未填写'}</div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">原因</div>
                    <div className="mt-1 text-sm text-amber-700">{row.reason}</div>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">
                    企业微信用户 ID
                  </div>
                  <input
                    value={row.zhiyid}
                    onChange={event => onChange(row.tempId, event.target.value)}
                    className={tokenInputClassName}
                    placeholder="请输入该人员的企业微信用户 ID"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-7 py-5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center rounded-2xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            暂不保存
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={saving}
            className="inline-flex h-11 items-center rounded-2xl bg-indigo-600 px-5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? '保存中...' : '确认并保存'}
          </button>
        </div>
      </div>
    </div>
  );
};

const SyncModal: React.FC<SyncModalProps> = ({ departments, syncConfig, onClose }) => {
  const [selectedDepts, setSelectedDepts] = useState<string[]>([]);
  const [deptSearch, setDeptSearch] = useState('');
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);
  const deptDropdownRef = useRef<HTMLDivElement>(null);

  const [selectedItemIds, setSelectedItemIds] = useState<(number | string)[]>([]);
  const [itemSearch, setItemSearch] = useState('');
  const [itemDropdownOpen, setItemDropdownOpen] = useState(false);
  const itemDropdownRef = useRef<HTMLDivElement>(null);

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (deptDropdownRef.current && !deptDropdownRef.current.contains(event.target as Node)) {
        setDeptDropdownOpen(false);
      }
      if (itemDropdownRef.current && !itemDropdownRef.current.contains(event.target as Node)) {
        setItemDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filteredDepts = useMemo(() => {
    const keyword = deptSearch.trim().toLowerCase();
    if (!keyword) return departments;
    return departments.filter(item => item.toLowerCase().includes(keyword));
  }, [departments, deptSearch]);

  const filteredItems = useMemo(() => {
    const keyword = itemSearch.trim().toLowerCase();
    if (!keyword) return syncConfig.sourceItems;
    return syncConfig.sourceItems.filter(
      item =>
        item.name.toLowerCase().includes(keyword) ||
        (item.description ?? '').toLowerCase().includes(keyword),
    );
  }, [itemSearch, syncConfig.sourceItems]);

  const toggleDept = (department: string) => {
    setSelectedDepts(prev =>
      prev.includes(department) ? prev.filter(item => item !== department) : [...prev, department],
    );
  };

  const toggleItem = (id: number | string) => {
    setSelectedItemIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const handleConfirm = async () => {
    if (selectedDepts.length === 0) {
      message.warning('请至少选择一个目标部门');
      return;
    }
    if (selectedItemIds.length === 0) {
      message.warning('请至少选择一个' + syncConfig.itemLabel);
      return;
    }

    setSubmitting(true);
    try {
      await syncConfig.onConfirm(selectedDepts, selectedItemIds);
      onClose();
    } catch (error: any) {
      message.error(error?.message || '同步失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
      <div className="flex min-h-[70vh] w-full max-w-[760px] flex-col rounded-[26px] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white">
              <RefreshCw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-950">同步复用</h3>
              <p className="text-sm text-slate-500">将已有{syncConfig.itemLabel}同步到其他部门</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-7 overflow-y-auto px-7 py-6">
          <SelectionField
            label="选择目标部门"
            icon={<Building2 className="h-4 w-4 text-indigo-500" />}
            value={deptSearch}
            setValue={setDeptSearch}
            open={deptDropdownOpen}
            setOpen={setDeptDropdownOpen}
            selectedValues={selectedDepts}
            onRemove={value => setSelectedDepts(prev => prev.filter(item => item !== value))}
            placeholder="搜索并选择部门"
            dropdownRef={deptDropdownRef}
            emptyText="无匹配部门"
            options={filteredDepts.map(item => ({
              value: item,
              label: item,
              selected: selectedDepts.includes(item),
              onSelect: () => {
                toggleDept(item);
                setDeptSearch('');
              },
            }))}
          />

          <SelectionField
            label={"选择" + syncConfig.itemLabel}
            icon={<FolderOpen className="h-4 w-4 text-violet-500" />}
            value={itemSearch}
            setValue={setItemSearch}
            open={itemDropdownOpen}
            setOpen={setItemDropdownOpen}
            selectedValues={selectedItemIds.map(String)}
            onRemove={value => setSelectedItemIds(prev => prev.filter(item => String(item) !== value))}
            placeholder={"搜索并选择" + syncConfig.itemLabel}
            dropdownRef={itemDropdownRef}
            emptyText={"无匹配" + syncConfig.itemLabel}
            options={filteredItems.map(item => ({
              value: String(item.id),
              label: item.name,
              description: item.description,
              selected: selectedItemIds.includes(item.id),
              onSelect: () => {
                toggleItem(item.id);
                setItemSearch('');
              },
            }))}
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-7 py-5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center rounded-2xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={submitting}
            className="inline-flex h-11 items-center rounded-2xl bg-indigo-600 px-5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? '同步中...' : '确认同步'}
          </button>
        </div>
      </div>
    </div>
  );
};

const SelectionField: React.FC<{
  label: string;
  icon: React.ReactNode;
  value: string;
  setValue: (value: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  selectedValues: string[];
  onRemove: (value: string) => void;
  placeholder: string;
  dropdownRef: React.RefObject<HTMLDivElement>;
  emptyText: string;
  options: Array<{
    value: string;
    label: string;
    description?: string;
    selected: boolean;
    onSelect: () => void;
  }>;
}> = ({
  label,
  icon,
  value,
  setValue,
  open,
  setOpen,
  selectedValues,
  onRemove,
  placeholder,
  dropdownRef,
  emptyText,
  options,
}) => {
  const optionLabelMap = useMemo(
    () =>
      options.reduce<Record<string, string>>((accumulator, item) => {
        accumulator[item.value] = item.label;
        return accumulator;
      }, {}),
    [options],
  );

  return (
    <div>
      <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
        {icon}
        {label}
      </label>
      <div ref={dropdownRef} className="relative">
        <div
          className="flex min-h-[46px] cursor-text flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 transition focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-100"
          onClick={() => setOpen(true)}
        >
          {selectedValues.map(item => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              {optionLabelMap[item] || item}
              <button
                type="button"
                onClick={event => {
                  event.stopPropagation();
                  onRemove(item);
                }}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <input
            value={value}
            onChange={event => {
              setValue(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder={selectedValues.length === 0 ? placeholder : ''}
            className="min-w-[140px] flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
          />
          <Search className="h-4 w-4 flex-shrink-0 text-slate-400" />
        </div>

        {open && (
          <div className="absolute z-20 mt-2 max-h-[300px] w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            {options.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">{emptyText}</div>
            ) : (
              options.map(item => (
                <button
                  key={item.value}
                  type="button"
                  onClick={item.onSelect}
                  className={"flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm transition hover:bg-indigo-50 " + (item.selected ? "bg-indigo-50 text-indigo-700" : "text-slate-700")}
                >
                  <div>
                    <div className="font-medium">{item.label}</div>
                    {item.description && <div className="mt-1 text-xs text-slate-400">{item.description}</div>}
                  </div>
                  {item.selected && <Check className="h-4 w-4 flex-shrink-0 text-indigo-600" />}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default DepartmentLanding;


