import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Checkbox, Empty, Input, InputNumber, Modal, Select, Segmented, Tag, message } from 'antd';
import {
  ArrowLeft,
  BellRing,
  CalendarClock,
  GitBranch,
  GripVertical,
  Plus,
  Save,
  Settings2,
  Sigma,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import { getDepartments, getStaff, type BackendStaff } from '@/api/staffApi';
import { getMetrics } from '@/api/metricApi';
import { getTargets } from '@/api/targetApi';
import { getScoreBases } from '@/api/scoreBaseApi';
import { DepartmentLanding } from '@/components/department/DepartmentLanding';
import { MonthDimensionPicker } from '@/components/month-dimension/MonthDimensionPicker';
import { currentMonthInShanghai, normalizeMonthValue } from '@/services/periodDimension';
import { useAppContext } from '@/store/appStore';
import type { ProcessDefinition, ProcessNoticeProject, ProcessStep, ProcessStepType } from '@/types';

type ConfigTab = 'node' | 'handler' | 'deadline' | 'notice';
type NoticeChannel = 'TODO' | 'WECOM';

type ProjectOption = {
  label: string;
  value: string;
  type: ProcessNoticeProject['projectType'];
  department?: string;
};

type EditableNoticeProject = ProcessNoticeProject & {
  projectIds?: string[];
};

type EditableStep = ProcessStep & {
  deadlineDays?: number;
  deadlineDay?: number;
  deadlineTime?: string;
  reminderBeforeHours?: number;
  allowTransfer?: boolean;
  noticeDepartment?: string;
  noticeChannels?: NoticeChannel[];
  noticeTitle?: string;
  noticeContent?: string;
  noticeEffectiveStartMonth?: string;
  noticeEffectiveEndMonth?: string;
  noticeMonthlyPushDay?: number;
  noticeMonthlyPushTime?: string;
  noticeProjects?: EditableNoticeProject[];
};

type TargetBindingOption = {
  label: string;
  value: string;
  source: 'METRIC' | 'TARGET';
  department?: string;
};

const STEP_TYPES: Array<{ label: string; value: ProcessStepType; color: string }> = [
  { label: '目标下放', value: 'TARGET_SETTING', color: 'blue' },
  { label: '流程审批', value: 'APPROVAL', color: 'purple' },
  { label: '评分填写', value: 'EVALUATION', color: 'gold' },
  { label: '结果复核', value: 'RESULT_REVIEW', color: 'cyan' },
  { label: '结果确认', value: 'CONFIRM', color: 'green' },
  { label: '结果通知', value: 'RESULT_NOTICE', color: 'magenta' },
  { label: '规则计算', value: 'RULE_CALC', color: 'volcano' },
];

const executorOptions = [
  { label: '直属上级', value: 'MANAGER' },
  { label: '员工本人', value: 'SELF' },
  { label: '部门负责人', value: 'DEPT_OWNER' },
  { label: '绩效 HR', value: 'HR' },
];

const sceneByStepType: Record<ProcessStepType, string[]> = {
  TARGET_SETTING: ['TARGET_FILL'],
  APPROVAL: ['PROCESS_APPROVAL'],
  EVALUATION: ['SCORE_FILL'],
  MULTI_EVALUATION: ['SCORE_FILL'],
  RESULT_REVIEW: ['PROCESS_APPROVAL'],
  CONFIRM: ['RESULT_CONFIRM'],
  HR_REVIEW: ['PROCESS_APPROVAL'],
  RESULT_NOTICE: ['RESULT_CONFIRM'],
  RULE_CALC: ['PROCESS_APPROVAL'],
};

const projectTypeByStepType: Record<ProcessStepType, ProcessNoticeProject['projectType']> = {
  TARGET_SETTING: 'TARGET',
  APPROVAL: 'RESULT',
  EVALUATION: 'SCORE',
  MULTI_EVALUATION: 'SCORE',
  RESULT_REVIEW: 'RESULT',
  CONFIRM: 'RESULT',
  HR_REVIEW: 'RESULT',
  RESULT_NOTICE: 'RESULT',
  RULE_CALC: 'METRIC',
};

const defaultNoticeProject = (stepType: ProcessStepType = 'TARGET_SETTING'): EditableNoticeProject => ({
  id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  projectType: projectTypeByStepType[stepType],
  projectId: '',
  projectIds: [],
  projectName: '',
  recipientIds: [],
  recipientMode: stepType === 'CONFIRM' || stepType === 'RESULT_NOTICE' || stepType === 'RESULT_REVIEW' ? 'RESULT_OBJECT' : 'MANUAL',
  scenes: sceneByStepType[stepType],
  staffScope: 'DEPARTMENT',
});

const createStep = (index: number, department: string, type: ProcessStepType = 'APPROVAL'): EditableStep => ({
  id: `step_${Date.now()}_${index}`,
  name: STEP_TYPES.find(item => item.value === type)?.label || `流程节点 ${index + 1}`,
  type,
  executionMode: 'SEQUENTIAL',
  executor: type === 'RESULT_NOTICE' ? 'MANAGER' : type === 'RULE_CALC' ? 'HR' : 'DEPT_OWNER',
  description: '',
  weight: 100,
  fillMethod: 'MANUAL',
  bindingSource: type === 'TARGET_SETTING' ? 'METRIC' : undefined,
  bindingIds: [],
  deadlineDays: 5,
  deadlineDay: 5,
  deadlineTime: '18:00',
  reminderBeforeHours: 24,
  allowTransfer: false,
  noticeDepartment: department,
  noticeChannels: ['TODO', 'WECOM'],
  noticeTitle: '',
  noticeContent: '',
  noticeEffectiveStartMonth: currentMonthInShanghai(),
  noticeEffectiveEndMonth: currentMonthInShanghai(),
  noticeMonthlyPushDay: 1,
  noticeMonthlyPushTime: '09:00',
  noticeProjects: [defaultNoticeProject(type)],
});

const defaultSteps = (department: string): EditableStep[] => [
  {
    ...createStep(0, department, 'TARGET_SETTING'),
    name: '目标下放',
    executor: 'DEPT_OWNER',
    description: '将本期目标分配给具体填写人员，支持按项目拆分通知与待办。',
    noticeTitle: '目标填写待处理',
    noticeContent: '你有新的目标填写任务，请进入系统完成录入。',
  },
  {
    ...createStep(1, department, 'EVALUATION'),
    name: '评分填写',
    executor: 'MANAGER',
    description: '按评分项目发起打分任务，可对不同项目分配不同处理人。',
    noticeTitle: '评分填写待处理',
    noticeContent: '你有新的评分填写任务，请在截止前完成。',
  },
  {
    ...createStep(2, department, 'RULE_CALC'),
    name: '规则计算',
    executor: 'HR',
    description: '根据已配置的规则引擎自动执行指标计算，并生成绩效结果数据。',
    noticeTitle: '规则计算已完成',
    noticeContent: '本期规则计算已执行完毕，请查看计算结果。',
  },
  {
    ...createStep(3, department, 'CONFIRM'),
    name: '结果确认',
    executor: 'MANAGER',
    description: '结果生成后由业务负责人进行最终确认，不阻挡结果核验和查看。',
    noticeTitle: '绩效结果待确认',
    noticeContent: '本期绩效结果已生成，请查看核验后完成确认。',
  },
];

const createDefaultProcess = (department: string): ProcessDefinition => ({
  id: `proc_${Date.now()}`,
  name: `${department}绩效流程`,
  description: '覆盖目标下放、评分填写、结果确认的标准流程。',
  department,
  steps: defaultSteps(department),
});

const getStepTypeMeta = (type: ProcessStepType) => STEP_TYPES.find(item => item.value === type) || STEP_TYPES[0];

const getExecutionModeLabel = (mode?: ProcessStep['executionMode']) =>
  mode === 'PARALLEL' ? '并行执行' : '顺序执行';

const getExecutionModeBadgeClass = (mode?: ProcessStep['executionMode']) =>
  mode === 'PARALLEL'
    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-100'
    : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200';

type StepRenderGroup = {
  mode: 'SEQUENTIAL' | 'PARALLEL';
  steps: EditableStep[];
  parallelGroupId?: string;
};

type PositionedStepRenderGroup = {
  group: StepRenderGroup;
  rowIndex: number;
  columnIndex: number;
  left: number;
  top: number;
  width: number;
  height: number;
  inputX: number;
  outputX: number;
  centerY: number;
};

const STEP_CARD_HEIGHT = 92;
const STEP_CARD_WIDTH = 184;
const PARALLEL_STEP_GAP = 10;
const STEP_GROUPS_PER_ROW = 3;
const CANVAS_COLUMN_WIDTH = 252;
const CANVAS_ROW_HEIGHT = 220;
const CANVAS_PADDING_X = 20;
const CANVAS_PADDING_Y = 40;
const PARALLEL_SIDE_WIDTH = 48;
const PARALLEL_INNER_GAP = 12;
const PARALLEL_SPINE_OFFSET = 12;
const createParallelGroupId = () => `parallel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const buildStepRenderGroups = (steps: EditableStep[]): StepRenderGroup[] => {
  const groups: StepRenderGroup[] = [];

  steps.forEach((step) => {
    const mode = step.executionMode === 'PARALLEL' ? 'PARALLEL' : 'SEQUENTIAL';
    const parallelGroupId = mode === 'PARALLEL' ? String(step.parallelGroupId || '').trim() : '';
    const lastGroup = groups[groups.length - 1];

    if (
      mode === 'PARALLEL' &&
      parallelGroupId &&
      lastGroup?.mode === 'PARALLEL' &&
      lastGroup.parallelGroupId === parallelGroupId
    ) {
      lastGroup.steps.push(step);
      return;
    }

    groups.push({ mode, steps: [step], parallelGroupId: parallelGroupId || undefined });
  });

  return groups;
};

const FLOW_LINE_CLASS = 'bg-slate-300';

const getExecutorLabel = (value?: string, staff?: BackendStaff[]) => {
  const builtin = executorOptions.find(item => item.value === value)?.label;
  if (builtin) return builtin;
  const matchedStaff = staff?.find(item => String(item.id) === String(value));
  return matchedStaff?.name || value || '-';
};

const getStepExecutionMode = (step?: EditableStep | ProcessStep) =>
  step?.executionMode === 'PARALLEL' ? 'PARALLEL' : 'SEQUENTIAL';

const normalizeParallelGroups = (steps: EditableStep[]): EditableStep[] => {
  const counts = new Map<string, number>();

  steps.forEach(step => {
    const groupId =
      step.executionMode === 'PARALLEL' ? String(step.parallelGroupId || '').trim() : '';
    if (!groupId) return;
    counts.set(groupId, (counts.get(groupId) || 0) + 1);
  });

  return steps.map(step => {
    if (step.executionMode !== 'PARALLEL') {
      if (!step.parallelGroupId) return step;
      return { ...step, parallelGroupId: undefined };
    }

    const groupId = String(step.parallelGroupId || '').trim();
    if (!groupId) return { ...step, parallelGroupId: undefined };
    if ((counts.get(groupId) || 0) < 2) return { ...step, parallelGroupId: undefined };
    return step;
  });
};

const getUngroupedParallelSteps = (steps: EditableStep[]) =>
  steps.filter(step => step.executionMode === 'PARALLEL' && !String(step.parallelGroupId || '').trim());

const getGroupDimensions = (group: StepRenderGroup) => {
  const isParallelGroup = group.mode === 'PARALLEL' && group.steps.length > 1;
  const height = isParallelGroup
    ? STEP_CARD_HEIGHT * group.steps.length + PARALLEL_STEP_GAP * (group.steps.length - 1)
    : STEP_CARD_HEIGHT;
  const width = isParallelGroup
    ? PARALLEL_SIDE_WIDTH * 2 + PARALLEL_INNER_GAP * 2 + STEP_CARD_WIDTH
    : STEP_CARD_WIDTH;

  return { width, height, isParallelGroup };
};

const getRowColumns = (count: number, leftToRight: boolean) => {
  if (count <= 1) return [1];
  if (count === 2) return leftToRight ? [0, 2] : [2, 0];
  return leftToRight ? [0, 1, 2] : [2, 1, 0];
};

const buildPositionedGroups = (rows: StepRenderGroup[][]) => {
  const positioned: PositionedStepRenderGroup[] = [];

  rows.forEach((row, rowIndex) => {
    const rowFlowsLeftToRight = rowIndex % 2 === 0;
    const columns = getRowColumns(row.length, rowFlowsLeftToRight);

    row.forEach((group, index) => {
      const columnIndex = columns[index];
      const { width, height, isParallelGroup } = getGroupDimensions(group);
      const slotLeft = CANVAS_PADDING_X + columnIndex * CANVAS_COLUMN_WIDTH;
      const slotTop = CANVAS_PADDING_Y + rowIndex * CANVAS_ROW_HEIGHT;
      const left = slotLeft + (CANVAS_COLUMN_WIDTH - width) / 2;
      const top = slotTop + (CANVAS_ROW_HEIGHT - height) / 2;
      const centerY = top + height / 2;
      const inputX = isParallelGroup ? left + PARALLEL_SPINE_OFFSET : left;
      const outputX = isParallelGroup ? left + width - PARALLEL_SPINE_OFFSET : left + width;

      positioned.push({
        group,
        rowIndex,
        columnIndex,
        left,
        top,
        width,
        height,
        inputX,
        outputX,
        centerY,
      });
    });
  });

  return positioned;
};

export const ProcessDesignView: React.FC = () => {
  const { processes, setProcesses } = useAppContext();
  const [selectedProcessId, setSelectedProcessId] = useState('');
  const [selectedStepId, setSelectedStepId] = useState('');
  const [activeTab, setActiveTab] = useState<ConfigTab>('node');
  const [workspaceDepartment, setWorkspaceDepartment] = useState<string | null>(null);
  const [departments, setDepartments] = useState<string[]>([]);
  const [staff, setStaff] = useState<BackendStaff[]>([]);
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [targetBindingOptions, setTargetBindingOptions] = useState<TargetBindingOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [deptLoading, setDeptLoading] = useState(true);
  const [deptLoadError, setDeptLoadError] = useState<string | null>(null);
  const [departmentRefreshVersion, setDepartmentRefreshVersion] = useState(0);
  const [draggingStepId, setDraggingStepId] = useState<string | null>(null);
  const [dragOverStepId, setDragOverStepId] = useState<string | null>(null);

  useEffect(() => {
    const loadOptions = async () => {
      setLoadingOptions(true);
      setDeptLoading(true);
      setDeptLoadError(null);
      try {
        const [deptRes, staffRes, metricRes, targetRes, scoreRes] = await Promise.all([
          getDepartments(),
          getStaff(),
          getMetrics({ page: 1, page_size: 500 }),
          getTargets({ page: 1, page_size: 500 }),
          getScoreBases({ page: 1, page_size: 500 }),
        ]);
        const departmentList = deptRes.data.data || [];
        setDepartments(departmentList);
        setStaff(staffRes.data.data || []);

        const metrics = (metricRes.data.data?.items || []).map((item: any) => ({
          label: item.name,
          value: String(item.id),
          type: 'METRIC' as const,
          department: item.department,
        }));
        const targets = (targetRes.data.data?.items || []).map((item: any) => ({
          label: item.name,
          value: String(item.id),
          type: 'TARGET' as const,
          department: item.department,
        }));
        const scores = (scoreRes.data.data?.items || []).map((item: any) => ({
          label: item.name,
          value: String(item.id),
          type: 'SCORE' as const,
          department: item.department,
        }));
        const results = departmentList.map((dept: string) => ({
          label: `${dept}结果确认`,
          value: `RESULT_${dept}`,
          type: 'RESULT' as const,
          department: dept,
        }));
        setProjectOptions([...metrics, ...targets, ...scores, ...results]);
        setTargetBindingOptions([
          ...metrics.map((item: any) => ({
            label: `[指标] ${item.label}`,
            value: item.value,
            source: 'METRIC' as const,
            department: item.department,
          })),
          ...targets.map((item: any) => ({
            label: `[配置] ${item.label}`,
            value: item.value,
            source: 'TARGET' as const,
            department: item.department,
          })),
        ]);
      } catch {
        setDeptLoadError('加载流程设计基础数据失败');
        message.error('加载流程设计基础数据失败');
      } finally {
        setLoadingOptions(false);
        setDeptLoading(false);
      }
    };

    void loadOptions();
  }, [departmentRefreshVersion]);

  const departmentProcesses = useMemo(
    () => processes.filter(item => item.department === workspaceDepartment),
    [processes, workspaceDepartment],
  );

  useEffect(() => {
    if (!workspaceDepartment) return;
    if (departmentProcesses.length === 0) {
      const first = createDefaultProcess(workspaceDepartment);
      setProcesses(prev => [...prev, first]);
      setSelectedProcessId(first.id);
      setSelectedStepId(first.steps[0]?.id || '');
      return;
    }
    setSelectedProcessId(prev => (departmentProcesses.some(item => item.id === prev) ? prev : departmentProcesses[0].id));
  }, [workspaceDepartment, departmentProcesses, setProcesses]);

  const activeProcess = useMemo(
    () => departmentProcesses.find(item => item.id === selectedProcessId),
    [departmentProcesses, selectedProcessId],
  );

  const selectedStep = useMemo(
    () => activeProcess?.steps.find(item => item.id === selectedStepId) as EditableStep | undefined,
    [activeProcess, selectedStepId],
  );

  useEffect(() => {
    if (!activeProcess) return;
    if (!selectedStepId || !activeProcess.steps.some(item => item.id === selectedStepId)) {
      setSelectedStepId(activeProcess.steps[0]?.id || '');
    }
  }, [activeProcess, selectedStepId]);

  const departmentOptions = useMemo(
    () => departments.map(item => ({ label: item, value: item })),
    [departments],
  );

  const userExecutorOptions = useMemo(
    () =>
      staff.map(user => ({
        label: `${user.name} / ${user.department || '-'}`,
        value: String(user.id),
      })),
    [staff],
  );

  const deptCounts = useMemo(
    () =>
      departments.reduce<Record<string, number>>((acc, item) => {
        acc[item] = processes.filter(process => process.department === item).length;
        return acc;
      }, {}),
    [departments, processes],
  );

  const stepRenderGroups = useMemo(
    () => buildStepRenderGroups((activeProcess?.steps || []) as EditableStep[]),
    [activeProcess?.steps],
  );
  const stepRenderRows = useMemo(() => {
    const rows: StepRenderGroup[][] = [];
    for (let index = 0; index < stepRenderGroups.length; index += STEP_GROUPS_PER_ROW) {
      rows.push(stepRenderGroups.slice(index, index + STEP_GROUPS_PER_ROW));
    }
    return rows;
  }, [stepRenderGroups]);
  const positionedGroups = useMemo(() => buildPositionedGroups(stepRenderRows), [stepRenderRows]);
  const canvasWidth = CANVAS_PADDING_X * 2 + CANVAS_COLUMN_WIDTH * STEP_GROUPS_PER_ROW;
  const canvasHeight = Math.max(
    CANVAS_PADDING_Y * 2 + Math.max(stepRenderRows.length, 1) * CANVAS_ROW_HEIGHT,
    CANVAS_PADDING_Y * 2 + 2 * CANVAS_ROW_HEIGHT,
  );

  const updateProcess = (patch: Partial<ProcessDefinition>) => {
    if (!activeProcess) return;
    setProcesses(prev =>
      prev.map(item => (item.id === activeProcess.id ? { ...item, ...patch, department: workspaceDepartment || item.department } : item)),
    );
  };

  const saveProcess = () => {
    if (!activeProcess) return;

    const normalizedSteps = normalizeParallelGroups(activeProcess.steps as EditableStep[]);
    const ungroupedParallelSteps = getUngroupedParallelSteps(normalizedSteps);

    const finishSave = (stepsToSave: EditableStep[]) => {
      updateProcess({ steps: stepsToSave });
      message.success('流程配置已保存');
    };

    if (ungroupedParallelSteps.length === 0) {
      finishSave(normalizedSteps);
      return;
    }

    const stepNames = ungroupedParallelSteps.map(step => step.name).join('、');

    Modal.confirm({
      title: '检测到未编组的并行节点',
      content: `以下节点当前为并行执行，但还没有组成并联：${stepNames}。确认后系统会自动将这些节点改为顺序执行；取消则保持现状，由你继续手动编组。`,
      okText: '确认并自动调整',
      cancelText: '取消并继续编辑',
      onOk: () => {
        const adjustedSteps = normalizedSteps.map(step =>
          ungroupedParallelSteps.some(item => item.id === step.id)
            ? { ...step, executionMode: 'SEQUENTIAL' as const, parallelGroupId: undefined }
            : step,
        );
        finishSave(adjustedSteps);
      },
    });
  };

  const updateStep = (stepId: string, patch: Partial<EditableStep>) => {
    if (!activeProcess) return;
    const normalizedPatch =
      patch.executionMode === 'SEQUENTIAL'
        ? { ...patch, parallelGroupId: undefined }
        : patch.executionMode === 'PARALLEL' && Object.prototype.hasOwnProperty.call(patch, 'parallelGroupId')
          ? patch
          : patch;
    setProcesses(prev =>
      prev.map(process =>
        process.id !== activeProcess.id
          ? process
          : {
              ...process,
              steps: normalizeParallelGroups(
                process.steps.map(step => (step.id === stepId ? ({ ...step, ...normalizedPatch } as ProcessStep) : step)) as EditableStep[],
              ),
            },
      ),
    );
  };

  const addProcess = () => {
    if (!workspaceDepartment) return;
    const next = createDefaultProcess(workspaceDepartment);
    next.name = `${workspaceDepartment}绩效流程 ${departmentProcesses.length + 1}`;
    setProcesses(prev => [...prev, next]);
    setSelectedProcessId(next.id);
    setSelectedStepId(next.steps[0]?.id || '');
  };

  const removeProcess = (processId: string) => {
    const targetProcess = departmentProcesses.find(item => item.id === processId);
    if (!targetProcess) return;

    Modal.confirm({
      title: '删除流程',
      content: `确定删除“${targetProcess.name}”吗？删除后该流程下的节点配置将一并移除。`,
      okText: '确认删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: () => {
        const nextProcesses = departmentProcesses.filter(item => item.id !== processId);
        setProcesses(prev => prev.filter(item => item.id !== processId));

        if (selectedProcessId === processId) {
          const fallbackProcess = nextProcesses[0];
          setSelectedProcessId(fallbackProcess?.id || '');
          setSelectedStepId(fallbackProcess?.steps[0]?.id || '');
        }

        message.success('流程已删除');
      },
    });
  };

  const addStep = () => {
    if (!activeProcess) return;
    const next = createStep(activeProcess.steps.length, workspaceDepartment || activeProcess.department || '', 'APPROVAL');
    updateProcess({ steps: normalizeParallelGroups([...(activeProcess.steps as EditableStep[]), next]) });
    setSelectedStepId(next.id);
    setActiveTab('node');
  };

  const removeStep = (stepId: string) => {
    if (!activeProcess) return;
    if (activeProcess.steps.length <= 1) {
      message.warning('至少保留一个流程节点');
      return;
    }
    updateProcess({ steps: normalizeParallelGroups(activeProcess.steps.filter(step => step.id !== stepId) as EditableStep[]) });
    if (selectedStepId === stepId) {
      const next = activeProcess.steps.find(step => step.id !== stepId);
      setSelectedStepId(next?.id || '');
    }
  };

  const moveStepToIndex = (sourceStepId: string, targetIndex: number, detachParallelGroup = false) => {
    if (!activeProcess) return;
    const steps = [...(activeProcess.steps as EditableStep[])];
    const sourceIndex = steps.findIndex(step => step.id === sourceStepId);
    if (sourceIndex === -1) return;

    const [movedStep] = steps.splice(sourceIndex, 1);
    const normalizedTargetIndex = Math.max(0, Math.min(targetIndex, steps.length));
    const nextStep = {
      ...movedStep,
      parallelGroupId:
        detachParallelGroup && getStepExecutionMode(movedStep) === 'PARALLEL'
          ? undefined
          : movedStep.parallelGroupId,
    };

    steps.splice(normalizedTargetIndex, 0, nextStep);
    updateProcess({ steps: normalizeParallelGroups(steps) });
  };

  const reorderStepWithinExecutionGroup = (sourceStepId: string, targetStepId: string) => {
    if (!activeProcess || sourceStepId === targetStepId) return;
    const steps = [...(activeProcess.steps as EditableStep[])];
    const sourceIndex = steps.findIndex(step => step.id === sourceStepId);
    const targetIndex = steps.findIndex(step => step.id === targetStepId);
    if (sourceIndex === -1 || targetIndex === -1) return;

    const sourceMode = getStepExecutionMode(steps[sourceIndex]);
    const targetMode = getStepExecutionMode(steps[targetIndex]);
    if (sourceMode !== targetMode) return;

    const [movedStep] = steps.splice(sourceIndex, 1);
    const insertIndex = sourceIndex < targetIndex ? targetIndex : targetIndex;
    steps.splice(insertIndex, 0, movedStep);

    if (sourceMode === 'PARALLEL') {
      const targetStep = steps.find(step => step.id === targetStepId);
      const targetGroupId = String(targetStep?.parallelGroupId || '').trim();
      const sourceGroupId = String(movedStep.parallelGroupId || '').trim();
      const nextGroupId = targetGroupId || sourceGroupId || createParallelGroupId();

      updateProcess({
        steps: normalizeParallelGroups(
          steps.map(step => {
            if (step.id === sourceStepId || step.id === targetStepId) {
              return { ...step, parallelGroupId: nextGroupId };
            }
            return step;
          }),
        ),
      });
      return;
    }

    updateProcess({ steps: normalizeParallelGroups(steps) });
  };

  const getDropZoneClassName = (active: boolean) =>
    `absolute left-1/2 top-1/2 h-40 w-16 -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-dashed transition ${
      active
        ? 'border-indigo-400 bg-indigo-100/80'
        : 'border-transparent bg-transparent hover:border-slate-200 hover:bg-slate-50/70'
    }`;

  const updateNoticeProject = (projectId: string, patch: Partial<EditableNoticeProject>) => {
    if (!selectedStep) return;
    const projects = (selectedStep.noticeProjects || []).map(project =>
      project.id === projectId ? { ...project, ...patch } : project,
    );
    updateStep(selectedStep.id, { noticeProjects: projects });
  };

  const recipientModeOptions = (stepType: ProcessStepType) => {
    if (stepType === 'CONFIRM' || stepType === 'RESULT_NOTICE' || stepType === 'RESULT_REVIEW') {
      return [
        { label: '结果对象（本人）', value: 'RESULT_OBJECT' },
        { label: '手动指定人员', value: 'MANUAL' },
      ];
    }
    return [{ label: '手动指定人员', value: 'MANUAL' }];
  };

  const addNoticeProject = () => {
    if (!selectedStep) return;
    updateStep(selectedStep.id, {
      noticeProjects: [...(selectedStep.noticeProjects || []), defaultNoticeProject(selectedStep.type)],
    });
  };

  const removeNoticeProject = (projectId: string) => {
    if (!selectedStep) return;
    const next = (selectedStep.noticeProjects || []).filter(project => project.id !== projectId);
    updateStep(selectedStep.id, { noticeProjects: next.length ? next : [defaultNoticeProject(selectedStep.type)] });
  };

  const filteredProjectOptions = (projectType: ProcessNoticeProject['projectType'], department?: string) =>
    projectOptions.filter(item => item.type === projectType && (!department || !item.department || item.department === department));

  const filteredTargetBindings = (source: 'METRIC' | 'TARGET', department?: string) =>
    targetBindingOptions.filter(item => item.source === source && (!department || !item.department || item.department === department));

  const fixedProjectType = (stepType: ProcessStepType): ProcessNoticeProject['projectType'] => projectTypeByStepType[stepType];

  const staffOptionsForProject = (project: EditableNoticeProject) => {
    const scope = project.staffScope || 'DEPARTMENT';
    const currentDepartment = selectedStep?.noticeDepartment || workspaceDepartment;
    const source = scope === 'DEPARTMENT' && currentDepartment
      ? staff.filter(item => item.department === currentDepartment)
      : staff;
    return source.map(item => ({
      label: `${item.name} (${item.department || '-'})`,
      value: Number(item.id),
    }));
  };

  const selectDepartmentStaff = (project: EditableNoticeProject) => {
    const currentDepartment = selectedStep?.noticeDepartment || workspaceDepartment;
    const recipientIds = (currentDepartment
      ? staff.filter(item => item.department === currentDepartment)
      : staff
    ).map(item => Number(item.id));
    updateNoticeProject(project.id || '', { recipientIds });
  };

  const renderNodeTab = () => {
    if (!selectedStep) return null;
    const currentBindingSource = selectedStep.bindingSource || 'METRIC';
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-bold text-gray-500">节点类型</label>
          <Select
            value={selectedStep.type}
            onChange={value =>
              updateStep(selectedStep.id, {
                type: value,
                noticeProjects: (selectedStep.noticeProjects || []).map(project => ({
                  ...project,
                  projectType: projectTypeByStepType[value],
                  recipientMode:
                    value === 'CONFIRM' || value === 'RESULT_NOTICE' || value === 'RESULT_REVIEW'
                      ? project.recipientMode === 'MANUAL'
                        ? 'MANUAL'
                        : 'RESULT_OBJECT'
                      : 'MANUAL',
                  scenes: sceneByStepType[value],
                })),
              })
            }
            options={STEP_TYPES.map(item => ({ label: item.label, value: item.value }))}
            className="w-full"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-bold text-gray-500">执行方式</label>
          <Select
            value={selectedStep.executionMode || 'SEQUENTIAL'}
            onChange={value => updateStep(selectedStep.id, { executionMode: value })}
            options={[
              { label: '顺序执行', value: 'SEQUENTIAL' },
              { label: '并行执行', value: 'PARALLEL' },
            ]}
            className="w-full"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-gray-500">所属部门</label>
          <Input value={workspaceDepartment || ''} disabled />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-bold text-gray-500">节点权重</label>
          <div className="flex h-10 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-colors focus-within:border-indigo-400">
            <InputNumber
              min={0}
              max={100}
              controls={false}
              value={selectedStep.weight ?? 100}
              onChange={value => updateStep(selectedStep.id, { weight: Number(value ?? 0) })}
              className="!h-10 !w-full !border-0"
            />
            <div className="flex min-w-[56px] items-center justify-center border-l border-gray-200 bg-gray-50 px-3 text-sm font-medium text-gray-600">
              %
            </div>
          </div>
        </div>
        <div className="lg:col-span-2">
          <label className="mb-1.5 block text-xs font-bold text-gray-500">节点说明</label>
          <Input.TextArea
            rows={3}
            value={selectedStep.description}
            onChange={event => updateStep(selectedStep.id, { description: event.target.value })}
            placeholder="说明当前节点的业务目标和处理动作"
          />
        </div>

        {selectedStep.type === 'TARGET_SETTING' && (
          <>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-gray-500">指标来源</label>
              <Select
                value={currentBindingSource}
                onChange={value => updateStep(selectedStep.id, {
                  bindingSource: value,
                  bindingIds: [],
                  targetId: '',
                })}
                options={[
                  { label: '指标定义', value: 'METRIC' },
                  { label: '配置管理', value: 'TARGET' },
                ]}
                className="w-full"
              />
            </div>
            <div className="lg:col-span-1">
              <label className="mb-1.5 block text-xs font-bold text-gray-500">下放指标</label>
              <Select
                mode="multiple"
                value={selectedStep.bindingIds || []}
                onChange={value => updateStep(selectedStep.id, {
                  bindingSource: currentBindingSource,
                  bindingIds: value,
                  targetId: value[0] || '',
                })}
                options={filteredTargetBindings(currentBindingSource, workspaceDepartment || undefined).map(option => ({
                  label: option.label,
                  value: option.value,
                }))}
                className="w-full"
                placeholder="支持搜索指标层或配置层项目"
                showSearch
                optionFilterProp="label"
                filterOption={(input, option) => String(option?.label || '').toLowerCase().includes(input.toLowerCase())}
              />
            </div>
            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-2 text-sm font-semibold text-gray-900">已选下放对象</div>
              {(selectedStep.bindingIds || []).length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {(selectedStep.bindingIds || []).map(id => {
                    const matched = filteredTargetBindings(currentBindingSource, workspaceDepartment || undefined)
                      .find(option => option.value === id);
                    return (
                      <Tag key={id} color={currentBindingSource === 'METRIC' ? 'blue' : 'gold'}>
                        {matched?.label || id}
                      </Tag>
                    );
                  })}
                </div>
              ) : (
                <div className="text-sm text-gray-500">当前还没有选中任何下放指标，可以按名称搜索后多选。</div>
              )}
            </div>
            <div className="lg:col-span-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
              指标下放节点已支持从指标定义或配置管理中搜索选择来源项，所选对象将作为当前节点的下放范围。
            </div>
          </>
        )}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          节点权重用于配置当前流程节点在本流程中的占比，可按实际业务填写。
        </div>
      </div>
    );
  };

  const renderHandlerTab = () => {
    if (!selectedStep) return null;
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-bold text-gray-500">处理人规则</label>
          <Select
            value={selectedStep.executor}
            onChange={value => updateStep(selectedStep.id, { executor: value })}
            options={[...executorOptions, ...userExecutorOptions]}
            showSearch
            optionFilterProp="label"
            className="w-full"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-bold text-gray-500">处理方式</label>
          <Select
            value={selectedStep.allowTransfer ? 'TRANSFER' : 'FIXED'}
            onChange={value => updateStep(selectedStep.id, { allowTransfer: value === 'TRANSFER' })}
            options={[
              { label: '固定处理人', value: 'FIXED' },
              { label: '允许转交', value: 'TRANSFER' },
            ]}
            className="w-full"
          />
        </div>
        <div className="lg:col-span-2 rounded-2xl border border-gray-100 bg-gray-50 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-900">
            <Users className="h-4 w-4 text-indigo-600" />
            处理对象预览
          </div>
          <Tag color="blue">{getExecutorLabel(selectedStep.executor, staff)}</Tag>
        </div>
      </div>
    );
  };

  const renderDeadlineTab = () => {
    if (!selectedStep) return null;
    // 获取当前月份用于展示
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const deadlineDay = selectedStep.deadlineDay ?? selectedStep.deadlineDays ?? 5;
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-gray-500">截止日期（每月）</label>
            <div className="flex h-10 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-colors focus-within:border-indigo-400">
              <div className="flex min-w-[58px] items-center justify-center border-r border-gray-200 bg-gray-50 px-3 text-sm font-medium text-gray-600">
                每月
              </div>
              <InputNumber
                min={1}
                max={31}
                controls={false}
                value={deadlineDay}
                onChange={value => {
                  const day = Number(value || 1);
                  updateStep(selectedStep.id, { deadlineDay: day, deadlineDays: day });
                }}
                className="!h-10 !w-full !border-0"
              />
              <div className="flex min-w-[40px] items-center justify-center border-l border-gray-200 bg-gray-50 px-3 text-sm font-medium text-gray-600">
                日
              </div>
            </div>
          </div>
          <div>
            <div className="mb-1.5 flex h-5 items-center">
              <label className="text-xs font-bold text-gray-500">截止时间</label>
            </div>
            <Input
              type="time"
              value={selectedStep.deadlineTime ?? '18:00'}
              onChange={event => updateStep(selectedStep.id, { deadlineTime: event.target.value })}
              className="h-10"
            />
          </div>
          <div>
            <div className="mb-1.5 flex h-5 items-center gap-3">
              <label className="text-xs font-bold text-gray-500">提前提醒</label>
              <p className="truncate text-[11px] leading-4 text-gray-400">截止日期前 X 小时发送催办提醒</p>
            </div>
            <div className="flex h-10 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-colors focus-within:border-indigo-400">
              <InputNumber
                min={0}
                max={168}
                controls={false}
                value={selectedStep.reminderBeforeHours ?? 24}
                onChange={value => updateStep(selectedStep.id, { reminderBeforeHours: Number(value || 0) })}
                className="!h-10 !w-full !border-0"
              />
              <div className="flex min-w-[60px] items-center justify-center border-l border-gray-200 bg-gray-50 px-3 text-sm font-medium text-gray-600">
                小时
              </div>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-2.5 text-sm text-indigo-700">
          当前周期：{currentYear}年{currentMonth}月，截止时间为每月 <span className="font-bold">{deadlineDay}</span> 日 {selectedStep.deadlineTime ?? '18:00'}
        </div>
      </div>
    );
  };

  const renderNoticeTab = () => {
    if (!selectedStep) return null;
    const fixedType = fixedProjectType(selectedStep.type);

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-gray-500">默认所属部门</label>
            <Select
              value={selectedStep.noticeDepartment || workspaceDepartment || undefined}
              onChange={value => updateStep(selectedStep.id, { noticeDepartment: value })}
              options={departmentOptions}
              className="w-full"
              placeholder="选择默认部门"
              loading={loadingOptions}
            />
          </div>
          <div>
            <label className="mb-2 block text-xs font-bold text-gray-500">通知方式</label>
            <Checkbox.Group
              value={selectedStep.noticeChannels || ['TODO', 'WECOM']}
              onChange={value => updateStep(selectedStep.id, { noticeChannels: value as NoticeChannel[] })}
              options={[
                { label: '平台待办', value: 'TODO' },
                { label: '企业微信通知', value: 'WECOM' },
              ]}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-gray-900">
            <BellRing className="h-4 w-4 text-indigo-600" />
            生效周期与推送时间
          </div>
          <p className="mb-4 ml-6 text-[11px] text-gray-400">按此时间主动推送通知消息，与截止提醒相互独立</p>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-gray-500">开始月份</label>
              <MonthDimensionPicker
                value={selectedStep.noticeEffectiveStartMonth || currentMonthInShanghai()}
                onChange={value => updateStep(selectedStep.id, { noticeEffectiveStartMonth: normalizeMonthValue(value) || value })}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-gray-500">结束月份</label>
              <MonthDimensionPicker
                value={selectedStep.noticeEffectiveEndMonth || currentMonthInShanghai()}
                onChange={value => updateStep(selectedStep.id, { noticeEffectiveEndMonth: normalizeMonthValue(value) || value })}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-gray-500">每月推送日期</label>
              <div className="flex h-10 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                <div className="flex min-w-[58px] items-center justify-center border-r border-gray-200 bg-gray-50 text-sm font-medium text-gray-600">
                  每月
                </div>
                <InputNumber
                  min={1}
                  max={31}
                  controls={false}
                  value={selectedStep.noticeMonthlyPushDay ?? 1}
                  onChange={value => updateStep(selectedStep.id, { noticeMonthlyPushDay: Number(value || 1) })}
                  className="!h-10 !w-full !border-0"
                />
                <div className="flex min-w-[54px] items-center justify-center border-l border-gray-200 bg-gray-50 text-sm font-medium text-gray-600">
                  日
                </div>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-gray-500">推送时间点</label>
              <Input
                type="time"
                value={selectedStep.noticeMonthlyPushTime || '09:00'}
                onChange={event => updateStep(selectedStep.id, { noticeMonthlyPushTime: event.target.value })}
                className="h-10"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-gray-500">通知标题</label>
            <Input
              value={selectedStep.noticeTitle || ''}
              onChange={event => updateStep(selectedStep.id, { noticeTitle: event.target.value })}
              placeholder="例如：月度绩效任务待处理"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-gray-500">通知内容</label>
            <Input.TextArea
              rows={4}
              value={selectedStep.noticeContent || ''}
              onChange={event => updateStep(selectedStep.id, { noticeContent: event.target.value })}
              placeholder="填写通知正文，系统会按节点类型自动生成处理入口链接。"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="text-sm font-semibold text-gray-900">项目与通知人员</div>
            <Button icon={<Plus className="h-4 w-4" />} onClick={addNoticeProject}>
              新增项目
            </Button>
          </div>
          <div className="space-y-4">
            {(selectedStep.noticeProjects || []).map((project, index) => (
              <div key={project.id || index} className="rounded-2xl border border-white bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-gray-900">项目 {index + 1}</div>
                    <div className="mt-1 text-xs text-gray-500">当前节点固定为 {fixedType} 类型项目</div>
                  </div>
                  <Button
                    type="text"
                    danger
                    icon={<Trash2 className="h-4 w-4" />}
                    onClick={() => removeNoticeProject(project.id || '')}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-gray-500">项目名称</label>
                    <Select
                      mode="multiple"
                      value={Array.from(new Set([...(project.projectId ? [project.projectId] : []), ...(project.projectIds || [])]))}
                      onChange={value => {
                        const selectedValues = Array.isArray(value) ? value : [];
                        const selectedOptions = filteredProjectOptions(fixedType, selectedStep.noticeDepartment || workspaceDepartment || undefined)
                          .filter(item => selectedValues.includes(item.value));
                        updateNoticeProject(project.id || '', {
                          projectType: fixedType,
                          projectId: selectedValues[0] || '',
                          projectIds: selectedValues,
                          projectName: selectedOptions.map(item => item.label).join('、'),
                          scenes: sceneByStepType[selectedStep.type],
                        });
                      }}
                      options={filteredProjectOptions(fixedType, selectedStep.noticeDepartment || workspaceDepartment || undefined).map(option => ({
                        label: option.label,
                        value: option.value,
                      }))}
                      placeholder="可在一个项目框中选择多个项目"
                      className="w-full"
                      showSearch
                      optionFilterProp="label"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-gray-500">通知对象</label>
                    <Select
                      value={project.recipientMode || 'MANUAL'}
                      onChange={value => updateNoticeProject(project.id || '', {
                        recipientMode: value,
                        recipientIds: value === 'RESULT_OBJECT' ? [] : project.recipientIds || [],
                      })}
                      options={recipientModeOptions(selectedStep.type)}
                      className="w-full"
                    />
                    {(project.recipientMode || 'MANUAL') === 'RESULT_OBJECT' && (
                      <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-700">
                        选择“结果对象（本人）”后，系统会按每条结果的所属人员自动推送。谁的结果生成出来，就只给谁推送，并且该人员在结果展示中只能看到自己的数据。
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-gray-500">通知人员</label>
                    <Select
                      mode="multiple"
                      value={project.recipientIds || []}
                      onChange={value => updateNoticeProject(project.id || '', { recipientIds: value })}
                      options={staffOptionsForProject(project)}
                      className="w-full"
                      optionFilterProp="label"
                      placeholder={(project.recipientMode || 'MANUAL') === 'RESULT_OBJECT' ? '结果对象模式下自动带出本人，无需手动选择' : '默认展示当前部门人员，也允许跨部门选择'}
                      showSearch
                      disabled={(project.recipientMode || 'MANUAL') === 'RESULT_OBJECT'}
                    />
                    {(project.recipientMode || 'MANUAL') !== 'RESULT_OBJECT' && (
                      <div className="mt-2 flex gap-2">
                        <Button size="small" onClick={() => selectDepartmentStaff(project)}>批量选择当前范围</Button>
                        <Button size="small" onClick={() => updateNoticeProject(project.id || '', { recipientIds: [] })}>批量取消</Button>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-gray-500">默认人员范围</label>
                    <Select
                      value={project.staffScope || 'DEPARTMENT'}
                      onChange={value => updateNoticeProject(project.id || '', { staffScope: value })}
                      options={[
                        { label: '当前部门人员', value: 'DEPARTMENT' },
                        { label: '全员可选', value: 'ALL' },
                      ]}
                      className="w-full"
                    />
                  </div>
                </div>
                <div className="mt-3 rounded-xl border border-dashed border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
                  处理入口无需单独配置。系统会根据节点类型自动生成链接，并将当前项目与人员范围一并带入。
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderConfigPanel = () => {
    if (!selectedStep) return <Empty description="请选择一个流程节点" />;
    if (activeTab === 'node') return renderNodeTab();
    if (activeTab === 'handler') return renderHandlerTab();
    if (activeTab === 'deadline') return renderDeadlineTab();
    return renderNoticeTab();
  };

  if (!workspaceDepartment) {
    return (
      <DepartmentLanding
        title="流程设计部门首页"
        description="请先选择要维护的部门，再进入该部门下的绩效流程设计。进入后，流程和节点配置会默认带入当前部门。"
        itemLabel="流程"
        departments={departments}
        counts={deptCounts}
        onSelect={setWorkspaceDepartment}
        allowOrgEditing={false}
        onOpenOrgManager={() => {
          window.location.hash = '#staff_maintenance';
        }}
        orgManagerLabel={'\u53bb\u7ec4\u7ec7\u67b6\u6784\u7ef4\u62a4'}
        loading={deptLoading}
        error={deptLoadError}
        onDepartmentsChanged={() => setDepartmentRefreshVersion(value => value + 1)}
      />
    );
  }

  return (
    <div className="bg-gray-50 p-6">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-5">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setWorkspaceDepartment(null);
              setSelectedProcessId('');
              setSelectedStepId('');
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
          >
            <ArrowLeft className="h-4 w-4" />
            返回部门首页
          </button>
          <span className="rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
            当前部门：{workspaceDepartment}
          </span>
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-3.5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <GitBranch className="h-3.5 w-3.5" />
                流程设计
              </div>
              <h1 className="text-lg font-bold text-gray-900">绩效流程设计</h1>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-gray-500">
                当前页面按部门管理流程。新建流程、节点通知部门、项目筛选和处理入口都会默认继承当前部门。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button icon={<Plus className="h-4 w-4" />} onClick={addProcess}>新建流程</Button>
              <Button type="primary" icon={<Save className="h-4 w-4" />} onClick={saveProcess}>
                保存
              </Button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[220px_1fr]">
          <Card className="shadow-sm" styles={{ body: { padding: 14 } }}>
            <div className="mb-3 flex items-center justify-between">
              <div className="font-bold text-gray-900">流程列表</div>
              <Button size="small" type="text" icon={<Plus className="h-4 w-4" />} onClick={addProcess} />
            </div>
            <div className="space-y-2">
              {departmentProcesses.map(process => (
                <button
                  key={process.id}
                  type="button"
                  onClick={() => {
                    setSelectedProcessId(process.id);
                    setSelectedStepId(process.steps[0]?.id || '');
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    process.id === selectedProcessId
                      ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                      : 'border-gray-100 bg-white text-gray-700 hover:border-indigo-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{process.name}</div>
                      <div className="mt-1 text-xs text-gray-400">{process.steps.length} 个节点</div>
                    </div>
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={event => {
                        event.stopPropagation();
                        removeProcess(process.id);
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <div className="space-y-5">
            <Card className="shadow-sm" styles={{ body: { padding: 0 } }}>
              <div className="border-b border-gray-100 p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-bold text-gray-900">流程节点画布</div>
                    <Input
                      value={activeProcess?.name}
                      onChange={event => updateProcess({ name: event.target.value })}
                      className="mt-2 max-w-md"
                      placeholder="流程名称"
                    />
                  </div>
                  <Button icon={<Plus className="h-4 w-4" />} onClick={addStep}>
                    新增节点
                  </Button>
                </div>
              </div>

              <div className="p-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="h-[720px] overflow-y-auto overflow-x-hidden rounded-xl border border-slate-100 bg-white/70 p-3">
                    <div className="relative mx-auto" style={{ width: canvasWidth, minHeight: canvasHeight }}>
                      {positionedGroups.length > 1 && (
                        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${canvasWidth} ${canvasHeight}`} fill="none">
                          {positionedGroups.slice(0, -1).map((item, index) => {
                            const next = positionedGroups[index + 1];
                            if (!next) return null;

                            if (item.rowIndex === next.rowIndex) {
                              return (
                                <path
                                  key={`line_${item.group.steps[0]?.id}_${next.group.steps[0]?.id}`}
                                  d={`M ${item.outputX} ${item.centerY} L ${next.inputX} ${next.centerY}`}
                                  stroke="#cbd5e1"
                                  strokeWidth="2"
                                  strokeLinecap="square"
                                />
                              );
                            }

                            const edgeX = item.rowIndex % 2 === 0 ? canvasWidth - CANVAS_PADDING_X / 2 : CANVAS_PADDING_X / 2;
                            return (
                              <path
                                key={`line_${item.group.steps[0]?.id}_${next.group.steps[0]?.id}`}
                                d={`M ${item.outputX} ${item.centerY} L ${edgeX} ${item.centerY} L ${edgeX} ${next.centerY} L ${next.inputX} ${next.centerY}`}
                                stroke="#cbd5e1"
                                strokeWidth="2"
                                strokeLinecap="square"
                                strokeLinejoin="round"
                              />
                            );
                          })}
                        </svg>
                      )}

                      {positionedGroups.map(positioned => {
                        const { group, left, top, width, height } = positioned;
                        const isParallelGroup = group.mode === 'PARALLEL' && group.steps.length > 1;
                        const firstStepIndex = (activeProcess?.steps || []).findIndex(item => item.id === group.steps[0]?.id);
                        const lastStepIndex = (activeProcess?.steps || []).findIndex(item => item.id === group.steps[group.steps.length - 1]?.id);
                        const dropBeforeId = `before_${group.steps[0]?.id}`;
                        const dropAfterId = `after_${group.steps[group.steps.length - 1]?.id}`;
                        const firstCenter = STEP_CARD_HEIGHT / 2;
                        const lastCenter = height - STEP_CARD_HEIGHT / 2;
                        const spineHeight = Math.max(lastCenter - firstCenter, 0);

                        const renderNodeCard = (step: EditableStep) => {
                          const meta = getStepTypeMeta(step.type);
                          const active = step.id === selectedStepId;
                          const displayIndex = (activeProcess?.steps || []).findIndex(item => item.id === step.id) + 1;
                          const isDragging = draggingStepId === step.id;
                          const isDropTarget = dragOverStepId === step.id && draggingStepId !== step.id;
                          const mode = getStepExecutionMode(step);
                          const dragHint = mode === 'PARALLEL' ? '并行组内拖拽排序' : '顺序组内拖拽排序';

                          return (
                            <button
                              key={step.id}
                              type="button"
                              onClick={() => setSelectedStepId(step.id)}
                              draggable
                              onDragStart={event => {
                                event.dataTransfer.effectAllowed = 'move';
                                event.dataTransfer.setData('text/plain', step.id);
                                setDraggingStepId(step.id);
                                setDragOverStepId(step.id);
                              }}
                              onDragEnd={() => {
                                setDraggingStepId(null);
                                setDragOverStepId(null);
                              }}
                              onDragEnter={event => {
                                const sourceStepId = event.dataTransfer.getData('text/plain') || draggingStepId;
                                if (!sourceStepId || sourceStepId === step.id || !activeProcess) return;
                                const sourceStep = (activeProcess.steps as EditableStep[]).find(item => item.id === sourceStepId);
                                if (!sourceStep || getStepExecutionMode(sourceStep) !== mode) return;
                                setDragOverStepId(step.id);
                              }}
                              onDragOver={event => {
                                const sourceStepId = event.dataTransfer.getData('text/plain') || draggingStepId;
                                if (!sourceStepId || sourceStepId === step.id || !activeProcess) return;
                                const sourceStep = (activeProcess.steps as EditableStep[]).find(item => item.id === sourceStepId);
                                if (!sourceStep || getStepExecutionMode(sourceStep) !== mode) return;
                                event.preventDefault();
                                event.dataTransfer.dropEffect = 'move';
                                if (dragOverStepId !== step.id) setDragOverStepId(step.id);
                              }}
                              onDrop={event => {
                                event.preventDefault();
                                const sourceStepId = event.dataTransfer.getData('text/plain') || draggingStepId;
                                if (!sourceStepId) return;
                                reorderStepWithinExecutionGroup(sourceStepId, step.id);
                                setDraggingStepId(null);
                                setDragOverStepId(null);
                              }}
                              className={`group relative min-h-[92px] w-[184px] min-w-[184px] cursor-grab rounded-xl border px-3 py-2 text-left transition ${
                                active
                                  ? mode === 'PARALLEL'
                                    ? 'border-blue-300 bg-blue-50/70 shadow-sm'
                                    : 'border-indigo-300 bg-indigo-50 shadow-sm'
                                  : mode === 'PARALLEL'
                                    ? 'border-blue-200 bg-white hover:border-blue-300'
                                    : 'border-gray-200 bg-white hover:border-indigo-200'
                              } ${isDragging ? 'scale-[0.98] opacity-55 shadow-lg ring-2 ring-indigo-300 cursor-grabbing' : ''} ${isDropTarget ? 'border-indigo-400 bg-indigo-50/80 shadow-md ring-2 ring-indigo-200' : ''}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[10px] font-semibold text-gray-400">节点 {displayIndex}</div>
                                  <div className="mt-0.5 truncate text-[13px] font-bold leading-5 text-gray-900">{step.name}</div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1">
                                    <Tag color={meta.color} className="m-0 text-[10px]">{meta.label}</Tag>
                                    <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium ${getExecutionModeBadgeClass(step.executionMode)}`}>
                                      {getExecutionModeLabel(step.executionMode)}
                                    </span>
                                  </div>
                                </div>
                                <Button
                                  size="small"
                                  type="text"
                                  danger
                                  icon={<Trash2 className="h-3.5 w-3.5" />}
                                  onClick={event => {
                                    event.stopPropagation();
                                    removeStep(step.id);
                                  }}
                                />
                              </div>
                              <div className="mt-1 text-[11px] leading-4 text-gray-500 break-words">
                                {getExecutorLabel(step.executor, staff)}
                              </div>
                            </button>
                          );
                        };

                        return (
                          <div key={`${group.mode}_${group.steps.map(step => step.id).join('_')}`} className="absolute" style={{ left, top, width, height }}>
                            <div
                              onDragEnter={event => {
                                const sourceStepId = event.dataTransfer.getData('text/plain') || draggingStepId;
                                if (!sourceStepId || !activeProcess) return;
                                const sourceStep = (activeProcess.steps as EditableStep[]).find(item => item.id === sourceStepId);
                                if (!sourceStep) return;
                                event.preventDefault();
                                setDragOverStepId(dropBeforeId);
                              }}
                              onDragOver={event => {
                                const sourceStepId = event.dataTransfer.getData('text/plain') || draggingStepId;
                                if (!sourceStepId || !activeProcess) return;
                                const sourceStep = (activeProcess.steps as EditableStep[]).find(item => item.id === sourceStepId);
                                if (!sourceStep) return;
                                event.preventDefault();
                                event.dataTransfer.dropEffect = 'move';
                                if (dragOverStepId !== dropBeforeId) setDragOverStepId(dropBeforeId);
                              }}
                              onDrop={event => {
                                event.preventDefault();
                                const sourceStepId = event.dataTransfer.getData('text/plain') || draggingStepId;
                                if (!sourceStepId || firstStepIndex === -1) return;
                                moveStepToIndex(sourceStepId, firstStepIndex, true);
                                setDraggingStepId(null);
                                setDragOverStepId(null);
                              }}
                              className="absolute left-[-24px] top-1/2 z-10 h-24 w-10 -translate-y-1/2"
                            >
                              <div className={getDropZoneClassName(dragOverStepId === dropBeforeId && draggingStepId !== null)} />
                            </div>

                            {isParallelGroup ? (
                              <div className="relative flex items-center gap-3">
                                <div className="relative w-12 min-w-[48px]" style={{ height }}>
                                  <div className={`absolute left-3 w-[2px] rounded-full ${FLOW_LINE_CLASS}`} style={{ top: firstCenter, height: spineHeight }} />
                                  {group.steps.map((step, stepIndex) => {
                                    const topOffset = stepIndex * (STEP_CARD_HEIGHT + PARALLEL_STEP_GAP) + STEP_CARD_HEIGHT / 2;
                                    return <div key={`left_arm_${step.id}`} className={`absolute left-3 h-[2px] w-9 -translate-y-1/2 rounded-full ${FLOW_LINE_CLASS}`} style={{ top: topOffset }} />;
                                  })}
                                </div>
                                <div className="flex flex-col gap-3">
                                  {group.steps.map(step => renderNodeCard(step))}
                                </div>
                                <div className="relative w-12 min-w-[48px]" style={{ height }}>
                                  <div className={`absolute right-3 w-[2px] rounded-full ${FLOW_LINE_CLASS}`} style={{ top: firstCenter, height: spineHeight }} />
                                  {group.steps.map((step, stepIndex) => {
                                    const topOffset = stepIndex * (STEP_CARD_HEIGHT + PARALLEL_STEP_GAP) + STEP_CARD_HEIGHT / 2;
                                    return <div key={`right_arm_${step.id}`} className={`absolute right-3 h-[2px] w-9 -translate-y-1/2 rounded-full ${FLOW_LINE_CLASS}`} style={{ top: topOffset }} />;
                                  })}
                                </div>
                              </div>
                            ) : (
                              renderNodeCard(group.steps[0])
                            )}

                            <div
                              onDragEnter={event => {
                                const sourceStepId = event.dataTransfer.getData('text/plain') || draggingStepId;
                                if (!sourceStepId || !activeProcess) return;
                                const sourceStep = (activeProcess.steps as EditableStep[]).find(item => item.id === sourceStepId);
                                if (!sourceStep) return;
                                event.preventDefault();
                                setDragOverStepId(dropAfterId);
                              }}
                              onDragOver={event => {
                                const sourceStepId = event.dataTransfer.getData('text/plain') || draggingStepId;
                                if (!sourceStepId || !activeProcess) return;
                                const sourceStep = (activeProcess.steps as EditableStep[]).find(item => item.id === sourceStepId);
                                if (!sourceStep) return;
                                event.preventDefault();
                                event.dataTransfer.dropEffect = 'move';
                                if (dragOverStepId !== dropAfterId) setDragOverStepId(dropAfterId);
                              }}
                              onDrop={event => {
                                event.preventDefault();
                                const sourceStepId = event.dataTransfer.getData('text/plain') || draggingStepId;
                                if (!sourceStepId || lastStepIndex === -1) return;
                                moveStepToIndex(sourceStepId, lastStepIndex + 1, true);
                                setDraggingStepId(null);
                                setDragOverStepId(null);
                              }}
                              className="absolute right-[-24px] top-1/2 z-10 h-24 w-10 -translate-y-1/2"
                            >
                              <div className={getDropZoneClassName(dragOverStepId === dropAfterId && draggingStepId !== null)} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="shadow-sm" styles={{ body: { padding: 14 } }}>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(260px,360px)_1fr] lg:items-end">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-gray-500">当前节点</label>
                  <Select
                    value={selectedStep?.id}
                    onChange={value => setSelectedStepId(value)}
                    options={(activeProcess?.steps || []).map(step => ({
                      label: step.name,
                      value: step.id,
                    }))}
                    className="w-full"
                    placeholder="选择当前要配置的节点"
                  />
                </div>
                <div className="text-sm text-gray-500">
                  下方所有配置项都将作用于当前选中的节点，包括节点规则、处理人、截止时间和通知策略。
                </div>
              </div>

              <Segmented
                value={activeTab}
                onChange={value => setActiveTab(value as ConfigTab)}
                className="mt-4"
                  options={[
                    { label: <span className="inline-flex items-center gap-1"><Settings2 className="h-3.5 w-3.5" />节点配置</span>, value: 'node' },
                    { label: <span className="inline-flex items-center gap-1"><UserRound className="h-3.5 w-3.5" />处理人配置</span>, value: 'handler' },
                    { label: <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />截止时间配置</span>, value: 'deadline' },
                    { label: <span className="inline-flex items-center gap-1"><BellRing className="h-3.5 w-3.5" />通知策略配置</span>, value: 'notice' },
                  ]}
              />

              <div className="mt-6">{renderConfigPanel()}</div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProcessDesignView;

