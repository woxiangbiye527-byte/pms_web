import type {
  ProcessDefinition,
  ProcessInstance,
  ProcessNoticeProject,
  ProcessRuntimeScene,
  ProcessStep,
  ProcessStepInstance,
  ProcessTask,
  ProcessTodoItem,
} from '@/types';

type RuntimeProject = {
  id: string;
  name: string;
  type: 'METRIC' | 'TARGET' | 'SCORE' | 'RESULT';
  department?: string;
  ownerUserId?: number;
};

type RuntimeStaff = {
  id: number;
  name: string;
  department?: string;
};

type EnsureRuntimeParams = {
  processes: ProcessDefinition[];
  processInstances: ProcessInstance[];
  scene: ProcessRuntimeScene;
  department: string;
  period: string;
  projects: RuntimeProject[];
  staff: RuntimeStaff[];
};

type StartSceneRuntimeParams = {
  process: ProcessDefinition;
  processInstances: ProcessInstance[];
  scene: ProcessRuntimeScene;
  department: string;
  period: string;
  projects: RuntimeProject[];
  staff: RuntimeStaff[];
};

type GuardQuery = {
  processInstances: ProcessInstance[];
  scene: ProcessRuntimeScene;
  department: string;
  period: string;
  userId: number;
  projectId?: string;
};

export type RuntimeGuardResult = {
  allowed: boolean;
  readonly: boolean;
  reason?: string;
  processInstance?: ProcessInstance;
  stepInstance?: ProcessStepInstance;
  tasks: ProcessTask[];
};

// Current product decision: process design is configuration-only and should not block other modules.
const DISABLE_PROCESS_RUNTIME_BINDING = true;
const TEMP_BYPASS_PROCESS_GUARD = true;

const STEP_SCENE_MAP: Record<string, ProcessRuntimeScene> = {
  TARGET_SETTING: 'TARGET',
  EVALUATION: 'SCORE',
  MULTI_EVALUATION: 'SCORE',
  RESULT_REVIEW: 'RESULT',
  CONFIRM: 'RESULT',
  RESULT_NOTICE: 'RESULT',
  APPROVAL: 'RESULT',
  HR_REVIEW: 'RESULT',
};

const now = () => new Date().toISOString();

const currentUserInfo = () => {
  try {
    const raw = localStorage.getItem('userInfo');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const getRuntimeUserId = (): number => {
  const userInfo = currentUserInfo();
  const fromUser = Number(userInfo?.userId);
  if (Number.isFinite(fromUser) && fromUser > 0) return fromUser;
  return 1;
};

export const getRuntimeUserName = (): string => {
  const userInfo = currentUserInfo();
  return userInfo?.nickName || userInfo?.username || '系统管理员';
};

const buildActionUrl = (scene: ProcessRuntimeScene, department: string, period: string, projectId: string) => {
  if (scene === 'TARGET') {
    return `#layer2_config_target?tab=entry&projectId=${projectId}&department=${encodeURIComponent(department)}&period=${period}&scene=TARGET_FILL`;
  }
  if (scene === 'SCORE') {
    return `#layer2_config_score?department=${encodeURIComponent(department)}&period=${period}&projectId=${projectId}&scene=SCORE_FILL`;
  }
  return `#layer5_result?department=${encodeURIComponent(department)}&period=${period}&projectId=${projectId}&scene=RESULT_CONFIRM`;
};

const projectTypeFromScene = (scene: ProcessRuntimeScene): ProcessNoticeProject['projectType'] =>
  scene === 'TARGET' ? 'TARGET' : scene === 'SCORE' ? 'SCORE' : 'RESULT';

const sceneMatchesStep = (step: ProcessStep, scene: ProcessRuntimeScene) => STEP_SCENE_MAP[step.type] === scene;
const isParallelStep = (step?: ProcessStep) => step?.executionMode === 'PARALLEL';

const getBatchEndIndex = (steps: ProcessStep[], startIndex: number) => {
  let end = startIndex;
  while (end + 1 < steps.length && isParallelStep(steps[end + 1])) end += 1;
  return end;
};

const createSceneInstance = ({
  process,
  scene,
  department,
  period,
  projects,
  staff,
}: Omit<StartSceneRuntimeParams, 'processInstances'>): ProcessInstance | null => {
  const sceneSteps = process.steps.filter(step => sceneMatchesStep(step, scene));
  if (sceneSteps.length === 0) return null;

  const firstStep = sceneSteps[0];
  const processInstanceId = `pi_${process.id}_${period}_${scene}`;
  const firstBatchEnd = getBatchEndIndex(sceneSteps, 0);
  const stepInstances: ProcessStepInstance[] = sceneSteps.map((step, index) => ({
    id: `psi_${process.id}_${period}_${scene}_${index}`,
    processInstanceId,
    stepId: step.id,
    stepName: step.name,
    stepType: step.type,
    department,
    period,
    status: index <= firstBatchEnd ? 'PROCESSING' : 'PENDING',
    executorIds: [],
    startAt: index <= firstBatchEnd ? now() : undefined,
  }));
  const tasks: ProcessTask[] = [];
  const todos: ProcessTodoItem[] = [];
  for (let i = 0; i <= firstBatchEnd; i += 1) {
    const stepInstance = stepInstances[i];
    const step = sceneSteps[i];
    const created = createTasksForStep(
      processInstanceId,
      stepInstance,
      step,
      scene,
      department,
      period,
      projects,
      staff,
    );
    stepInstance.executorIds = Array.from(new Set(created.tasks.map(item => item.assigneeId)));
    tasks.push(...created.tasks);
    todos.push(...created.todos);
  }

  return {
    id: processInstanceId,
    processId: process.id,
    processName: process.name,
    department,
    period,
    scene,
    currentStepIndex: 0,
    currentStepId: firstStep.id,
    status: 'RUNNING',
    notifiedSteps: [0],
    createdAt: now(),
    startedAt: now(),
    stepInstances,
    tasks,
    todos,
    processSteps: sceneSteps,
    runtimeProjects: projects,
    runtimeStaff: staff,
    refType: scene === 'TARGET' ? 'TARGET' : scene === 'SCORE' ? 'SCORE' : undefined,
    refId: '',
  };
};

const buildProjectsForStep = (
  scene: ProcessRuntimeScene,
  step: ProcessStep,
  department: string,
  allProjects: RuntimeProject[],
): Array<{ id: string; name: string; recipients: number[]; recipientMode?: 'MANUAL' | 'RESULT_OBJECT'; ownerUserId?: number }> => {
  const stepAny = step as any;
  const configured = Array.isArray(stepAny.noticeProjects) ? stepAny.noticeProjects : [];
  const expectedType = projectTypeFromScene(scene);
  const matched = configured.filter((item: any) => item.projectType === expectedType);
  const flattened = matched.flatMap((item: any) => {
    const ids = Array.isArray(item.projectIds) && item.projectIds.length ? item.projectIds : item.projectId ? [item.projectId] : [];
    return ids.map((id: string) => ({
      id: String(id),
      name: allProjects.find(project => String(project.id) === String(id))?.name || item.projectName || String(id),
      recipients: Array.isArray(item.recipientIds) ? item.recipientIds.map(Number).filter(Number.isFinite) : [],
      recipientMode: item.recipientMode || 'MANUAL',
      ownerUserId: allProjects.find(project => String(project.id) === String(id))?.ownerUserId,
    }));
  });
  if (flattened.length > 0) return flattened;
  return allProjects
    .filter(project => project.type === expectedType && (!project.department || project.department === department))
    .map(project => ({
      id: String(project.id),
      name: project.name,
      recipients: [],
      recipientMode: 'MANUAL' as const,
      ownerUserId: project.ownerUserId,
    }));
};

const defaultRecipients = (department: string, staff: RuntimeStaff[]) =>
  staff
    .filter(item => !department || item.department === department)
    .map(item => Number(item.id))
    .filter(Number.isFinite);

const deriveExecutorIds = (
  step: ProcessStep,
  scene: ProcessRuntimeScene,
  department: string,
  projects: Array<{ id: string; name: string; recipients: number[] }>,
  staff: RuntimeStaff[],
) => {
  const explicit = Array.from(new Set(projects.flatMap(item => item.recipients || []).map(Number).filter(Number.isFinite)));
  if (explicit.length > 0) return explicit;
  const stepAny = step as any;
  const noticeDepartment = stepAny.noticeDepartment || department;
  const fallback = defaultRecipients(noticeDepartment, staff);
  if (fallback.length > 0) return fallback;
  return [getRuntimeUserId()];
};

const createTasksForStep = (
  processInstanceId: string,
  stepInstance: ProcessStepInstance,
  step: ProcessStep,
  scene: ProcessRuntimeScene,
  department: string,
  period: string,
  projects: RuntimeProject[],
  staff: RuntimeStaff[],
): { tasks: ProcessTask[]; todos: ProcessTodoItem[] } => {
  const stepAny = step as any;
  const projectItems = buildProjectsForStep(scene, step, department, projects);
  const executorIds = deriveExecutorIds(step, scene, department, projectItems, staff);
  const title = stepAny.noticeTitle || step.name;
  const content = stepAny.noticeContent || `${step.name}待处理`;
  const tasks: ProcessTask[] = [];
  const todos: ProcessTodoItem[] = [];

  projectItems.forEach(project => {
    const recipients = project.recipientMode === 'RESULT_OBJECT' && project.ownerUserId
      ? [project.ownerUserId]
      : project.recipients.length ? project.recipients : executorIds;
    recipients.forEach(recipientId => {
      const staffItem = staff.find(item => Number(item.id) === Number(recipientId));
      const taskId = `${stepInstance.id}_${project.id}_${recipientId}`;
      const actionUrl = buildActionUrl(scene, department, period, project.id);
      tasks.push({
        id: taskId,
        processInstanceId,
        stepInstanceId: stepInstance.id,
        stepId: step.id,
        stepType: step.type,
        department,
        period,
        projectType: projectTypeFromScene(scene),
        projectId: project.id,
        projectName: project.name,
        assigneeId: Number(recipientId),
        assigneeName: staffItem?.name || String(recipientId),
        status: 'TODO',
        title,
        content,
        actionUrl,
        startedAt: now(),
      });
      todos.push({
        id: `todo_${taskId}`,
        taskId,
        userId: Number(recipientId),
        title,
        content: `${content}：${project.name}`,
        actionUrl,
        status: 'PENDING',
        createdAt: now(),
        updatedAt: now(),
      });
    });
  });

  return { tasks, todos };
};

export const ensureProcessRuntime = ({
  processes,
  processInstances,
  scene,
  department,
  period,
  projects,
  staff,
}: EnsureRuntimeParams): ProcessInstance[] => {
  if (DISABLE_PROCESS_RUNTIME_BINDING) return processInstances;
  const existing = processInstances.find(
    item => item.scene === scene && item.department === department && item.period === period && item.status === 'RUNNING',
  );
  if (existing) return processInstances;

  const process = processes.find(item => item.department === department && item.steps.some(step => sceneMatchesStep(step, scene)));
  if (!process) return processInstances;

  const instance = createSceneInstance({
    process,
    scene,
    department,
    period,
    projects,
    staff,
  });
  if (!instance) return processInstances;

  return [...processInstances, instance];
};

export const startSceneRuntime = ({
  process,
  processInstances,
  scene,
  department,
  period,
  projects,
  staff,
}: StartSceneRuntimeParams): ProcessInstance[] => {
  if (DISABLE_PROCESS_RUNTIME_BINDING) return processInstances;
  const nextInstances = processInstances.filter(
    item => !(item.processId === process.id && item.scene === scene && item.department === department && item.period === period),
  );
  const instance = createSceneInstance({
    process,
    scene,
    department,
    period,
    projects,
    staff,
  });
  return instance ? [...nextInstances, instance] : nextInstances;
};

export const getExecutionGuard = ({
  processInstances,
  scene,
  department,
  period,
  userId,
  projectId,
}: GuardQuery): RuntimeGuardResult => {
  if (DISABLE_PROCESS_RUNTIME_BINDING) {
    return {
      allowed: true,
      readonly: false,
      reason: '流程设计当前仅作配置展示，不限制业务模块操作',
      tasks: [],
    };
  }
  if (TEMP_BYPASS_PROCESS_GUARD) {
    const processInstance = processInstances.find(
      item => item.scene === scene && item.department === department && item.period === period,
    );
    const processingStep = (processInstance?.stepInstances || []).find(item => item.status === 'PROCESSING');
    const matchedTasks = (processInstance?.tasks || []).filter(
      item =>
        item.department === department &&
        item.period === period &&
        item.assigneeId === userId &&
        (!projectId || item.projectId === projectId),
    );
    return {
      allowed: true,
      readonly: false,
      reason: '流程权限已临时放开',
      processInstance,
      stepInstance: processingStep,
      tasks: matchedTasks,
    };
  }

  const processInstance = processInstances.find(
    item => item.scene === scene && item.department === department && item.period === period && item.status === 'RUNNING',
  );
  if (!processInstance) {
    return { allowed: false, readonly: true, reason: '当前周期未发起流程', tasks: [] };
  }

  const stepInstance = (processInstance.stepInstances || []).find(item => item.status === 'PROCESSING');
  const allTasks = (processInstance.tasks || []).filter(
    item =>
      item.department === department &&
      item.period === period &&
      item.assigneeId === userId &&
      (item.status === 'TODO' || item.status === 'IN_PROGRESS' || item.status === 'SUBMITTED') &&
      (!projectId || item.projectId === projectId),
  );

  if (!stepInstance) {
    return { allowed: false, readonly: true, reason: '当前流程没有可执行节点', processInstance, tasks: [] };
  }
  if (allTasks.length === 0) {
    return { allowed: false, readonly: true, reason: '当前用户没有待处理任务', processInstance, stepInstance, tasks: [] };
  }

  return {
    allowed: true,
    readonly: allTasks.every(item => item.status === 'SUBMITTED'),
    processInstance,
    stepInstance,
    tasks: allTasks,
  };
};

export const upsertTaskStatuses = (
  processInstances: ProcessInstance[],
  taskIds: string[],
  nextStatus: ProcessTask['status'],
) => processInstances.map(instance => {
  const tasks = (instance.tasks || []).map(task =>
    taskIds.includes(task.id)
      ? {
          ...task,
          status: nextStatus,
          submittedAt: nextStatus === 'SUBMITTED' ? now() : task.submittedAt,
        }
      : task,
  );
  const todos = (instance.todos || []).map(todo =>
    taskIds.includes(todo.taskId)
      ? { ...todo, status: nextStatus === 'SUBMITTED' ? 'DONE' : 'PENDING', updatedAt: now() }
      : todo,
  );
  return advanceProcessIfNeeded({ ...instance, tasks, todos });
});

const advanceProcessIfNeeded = (instance: ProcessInstance): ProcessInstance => {
  const stepInstances = [...(instance.stepInstances || [])];
  const processingIndexes = stepInstances
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.status === 'PROCESSING')
    .map(({ index }) => index);
  if (processingIndexes.length === 0) return instance;
  const allProcessingDone = processingIndexes.every(index => {
    const currentTasks = (instance.tasks || []).filter(task => task.stepInstanceId === stepInstances[index].id);
    return currentTasks.length > 0 && currentTasks.every(task => task.status === 'SUBMITTED' || task.status === 'APPROVED');
  });
  if (!allProcessingDone) return instance;

  processingIndexes.forEach(index => {
    stepInstances[index] = { ...stepInstances[index], status: 'COMPLETED', completedAt: now() };
  });

  const currentBatchEnd = Math.max(...processingIndexes);
  const nextStart = currentBatchEnd + 1;
  if (nextStart >= stepInstances.length) {
    return {
      ...instance,
      status: 'COMPLETED',
      currentStepIndex: currentBatchEnd,
      stepInstances,
      finishedAt: now(),
    };
  }
  const processSteps = instance.processSteps || [];
  const nextBatchEnd = getBatchEndIndex(processSteps, nextStart);
  const tasks = [...(instance.tasks || [])];
  const todos = [...(instance.todos || [])];
  for (let i = nextStart; i <= nextBatchEnd; i += 1) {
    stepInstances[i] = { ...stepInstances[i], status: 'PROCESSING', startAt: now() };
    const stepDef = processSteps[i];
    if (!stepDef) continue;
    const created = createTasksForStep(
      instance.id,
      stepInstances[i],
      stepDef,
      instance.scene,
      instance.department,
      instance.period,
      instance.runtimeProjects || [],
      instance.runtimeStaff || [],
    );
    stepInstances[i].executorIds = Array.from(new Set(created.tasks.map(item => item.assigneeId)));
    tasks.push(...created.tasks);
    todos.push(...created.todos);
  }
  return {
    ...instance,
    currentStepIndex: nextStart,
    currentStepId: stepInstances[nextStart].stepId,
    stepInstances,
    tasks,
    todos,
  };
};

export const listRuntimeTodos = (processInstances: ProcessInstance[], userId: number) =>
  processInstances
    .flatMap(instance => instance.todos || [])
    .filter(item => item.userId === userId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

export const markRuntimeTodoDone = (processInstances: ProcessInstance[], todoId: string) =>
  processInstances.map(instance => ({
    ...instance,
    todos: (instance.todos || []).map(todo =>
      todo.id === todoId ? { ...todo, status: 'DONE', updatedAt: now() } : todo,
    ),
  }));
