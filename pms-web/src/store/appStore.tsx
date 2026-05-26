import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback } from 'react';
import { get, set } from 'idb-keyval';
import { DEMO_USERS, DEMO_PERSON_TARGETS } from '@/constants';
import { Scheme, AssessmentGroup, User, Transaction, ConfigItem, RoleType, Metric, DatabaseConnectionConfig, ActivityDefinition, ProcessDefinition, PerformanceTemplate, CommissionFilterRule, CommissionConfig, TargetDefinition, PersonTarget, ProcessInstance, PersonalTemplate, PerformanceScheme2, RuleEngineGraph, MonthlyReport } from '@/types';
import type { SysMenu } from '@/types/sysMenu';
import { generateDemoReports } from '@/scripts/setup-result-demo-data';
import { createDemoRuleGraph } from '@/scripts/create-demo-rule-graph';
import {
  buildPermissionProfile,
  getStoredUserInfo,
  type FrontendPermissionProfile,
} from '@/services/permissionService';
import type { UserInfo } from '@/api/authApi';

export interface CalculationScope {
  department: string;
  role: string;
}

interface AppContextType {
  schemes: Scheme[];
  setSchemes: React.Dispatch<React.SetStateAction<Scheme[]>>;
  assessmentGroups: AssessmentGroup[];
  setAssessmentGroups: React.Dispatch<React.SetStateAction<AssessmentGroup[]>>;

  users: User[];
  setUsers: React.Dispatch<React.SetStateAction<User[]>>;
  transactions: Transaction[];
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;

  dbConfig: DatabaseConnectionConfig;
  setDbConfig: React.Dispatch<React.SetStateAction<DatabaseConnectionConfig>>;

  systemConfigs: ConfigItem[];
  setSystemConfigs: React.Dispatch<React.SetStateAction<ConfigItem[]>>;

  activityDefs: ActivityDefinition[];
  setActivityDefs: React.Dispatch<React.SetStateAction<ActivityDefinition[]>>;

  metrics: Metric[];
  setMetrics: React.Dispatch<React.SetStateAction<Metric[]>>;
  addMetric: (metric: Metric) => void;
  updateMetric: (metric: Metric, originalId?: string) => void;
  removeMetric: (id: string) => void;

  metricCategories: string[];
  setMetricCategories: React.Dispatch<React.SetStateAction<string[]>>;

  calculationScope: CalculationScope;
  setCalculationScope: React.Dispatch<React.SetStateAction<CalculationScope>>;

  editingRuleId: string | null;
  setEditingRuleId: React.Dispatch<React.SetStateAction<string | null>>;

  processes: ProcessDefinition[];
  setProcesses: React.Dispatch<React.SetStateAction<ProcessDefinition[]>>;

  // 侧边栏折叠状态
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;

  templates: PerformanceTemplate[];
  setTemplates: React.Dispatch<React.SetStateAction<PerformanceTemplate[]>>;

  commissionFilters: CommissionFilterRule[];
  setCommissionFilters: React.Dispatch<React.SetStateAction<CommissionFilterRule[]>>;

  commissionConfigs: CommissionConfig[];
  setCommissionConfigs: React.Dispatch<React.SetStateAction<CommissionConfig[]>>;

  targetDefinitions: TargetDefinition[];
  setTargetDefinitions: React.Dispatch<React.SetStateAction<TargetDefinition[]>>;
  personTargets: PersonTarget[];
  setPersonTargets: React.Dispatch<React.SetStateAction<PersonTarget[]>>;

  processInstances: ProcessInstance[];
  setProcessInstances: React.Dispatch<React.SetStateAction<ProcessInstance[]>>;
  personalTemplates: PersonalTemplate[];
  setPersonalTemplates: React.Dispatch<React.SetStateAction<PersonalTemplate[]>>;
  performanceSchemes: PerformanceScheme2[];
  setPerformanceSchemes: React.Dispatch<React.SetStateAction<PerformanceScheme2[]>>;
  ruleEngineGraphs: RuleEngineGraph[];
  setRuleEngineGraphs: React.Dispatch<React.SetStateAction<RuleEngineGraph[]>>;
  monthlyReports: MonthlyReport[];
  setMonthlyReports: React.Dispatch<React.SetStateAction<MonthlyReport[]>>;
  // 动态菜单
  userMenus: SysMenu[];
  setUserMenus: React.Dispatch<React.SetStateAction<SysMenu[]>>;
  userPermissions: string[];
  setUserPermissions: React.Dispatch<React.SetStateAction<string[]>>;
  menuLoading: boolean;
  setMenuLoading: React.Dispatch<React.SetStateAction<boolean>>;
  currentUser: UserInfo | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserInfo | null>>;
  permissionProfile: FrontendPermissionProfile;
  setPermissionProfile: React.Dispatch<React.SetStateAction<FrontendPermissionProfile>>;
  // 页面标签
  openedTabs: { view: string; title: string }[];
  setOpenedTabs: React.Dispatch<React.SetStateAction<{ view: string; title: string }[]>>;
  activeTab: string;
  setActiveTab: React.Dispatch<React.SetStateAction<string>>;
}

// --- IDB + localStorage Migration Helper ---
const STORAGE_PREFIX = 'pms_';

async function loadFromStorage<T>(key: string, fallback: T): Promise<T> {
  const idbKey = STORAGE_PREFIX + key;
  try {
    const idbVal = await get(idbKey);
    if (idbVal !== undefined) {
      return idbVal as T;
    }
  } catch (e) {
    console.warn(`Failed to load ${key} from IDB`, e);
  }

  // Migration from localStorage
  try {
    const stored = localStorage.getItem(idbKey);
    if (stored !== null) {
      const parsed = JSON.parse(stored);
      await set(idbKey, parsed); // Migrate to IDB
      localStorage.removeItem(idbKey); // Clean up to save space
      return parsed;
    }
  } catch (e) {
    console.warn(`Failed to load ${key} from localStorage`, e);
  }

  return fallback;
}

async function saveToStorage(key: string, value: any): Promise<void> {
  try {
    await set(STORAGE_PREFIX + key, value);
  } catch (e) {
    console.warn(`Failed to save ${key} to IDB`, e);
  }
}

const DEFAULT_DB_CONFIG: DatabaseConnectionConfig = {
  host: '',
  port: 3306,
  username: '',
  password: '',
  database: '',
  type: 'MySQL',
  isConnected: false
};

const DEFAULT_METRIC_CATEGORIES = ['商品类别', '数额类别'];

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isHydrated, setIsHydrated] = useState(false);

  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [assessmentGroups, setAssessmentGroups] = useState<AssessmentGroup[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [systemConfigs, setSystemConfigs] = useState<ConfigItem[]>([]);
  const [activityDefs, setActivityDefs] = useState<ActivityDefinition[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [dbConfig, setDbConfig] = useState<DatabaseConnectionConfig>(DEFAULT_DB_CONFIG);
  const [processes, setProcesses] = useState<ProcessDefinition[]>([]);
  const [templates, setTemplates] = useState<PerformanceTemplate[]>([]);
  const [commissionFilters, setCommissionFilters] = useState<CommissionFilterRule[]>([]);
  const [commissionConfigs, setCommissionConfigs] = useState<CommissionConfig[]>([]);
  const [targetDefinitions, setTargetDefinitions] = useState<TargetDefinition[]>([]);
  const [personTargets, setPersonTargets] = useState<PersonTarget[]>([]);
  const [processInstances, setProcessInstances] = useState<ProcessInstance[]>([]);
  const [personalTemplates, setPersonalTemplates] = useState<PersonalTemplate[]>([]);
  const [performanceSchemes, setPerformanceSchemes] = useState<PerformanceScheme2[]>([]);
  const [metricCategories, setMetricCategories] = useState<string[]>(DEFAULT_METRIC_CATEGORIES);
  const [ruleEngineGraphs, setRuleEngineGraphs] = useState<RuleEngineGraph[]>([]);
  const [monthlyReports, setMonthlyReports] = useState<MonthlyReport[]>([]);
  // 动态菜单状态
  const [userMenus, setUserMenus] = useState<SysMenu[]>([]);
  const [userPermissions, setUserPermissions] = useState<string[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserInfo | null>(getStoredUserInfo());
  const [permissionProfile, setPermissionProfile] = useState<FrontendPermissionProfile>(
    buildPermissionProfile(getStoredUserInfo()),
  );
  // 页面标签状态
  const [openedTabs, setOpenedTabs] = useState<{ view: string; title: string }[]>([]);
  const [activeTab, setActiveTab] = useState<string>('');

  const [calculationScope, setCalculationScope] = useState<CalculationScope>({
    department: '商业业务部',
    role: RoleType.DEPT_HEAD
  });
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    const syncAuthState = () => {
      const nextUser = getStoredUserInfo();
      setCurrentUser(nextUser);
      setPermissionProfile(buildPermissionProfile(nextUser));
    };

    syncAuthState();
    window.addEventListener('storage', syncAuthState);
    window.addEventListener('focus', syncAuthState);

    return () => {
      window.removeEventListener('storage', syncAuthState);
      window.removeEventListener('focus', syncAuthState);
    };
  }, []);

  useEffect(() => {
    const hydrate = async () => {
      setSchemes(await loadFromStorage('schemes', []));
      setAssessmentGroups(await loadFromStorage('assessmentGroups', []));

      const storedUsers = await loadFromStorage<User[]>('users', []);
      const oldDemoIds = ['u1', 'u2', 'u3', 'u4'];
      let filtered = storedUsers.filter(u => !oldDemoIds.includes(u.id));

      // Force inject Huang Xingyue if missing from existing storage
      const hxy = DEMO_USERS.find(u => u.id === 'u_hxy');
      if (hxy && !filtered.some(u => u.id === 'u_hxy')) {
          filtered.push(hxy);
      }

      setUsers(filtered.length > 0 ? filtered : DEMO_USERS);

      setTransactions(await loadFromStorage('transactions', []));
      // score_project / score 由后端 score_base 与业务接口驱动，禁止从本地缓存恢复，避免已删数据“复活”
      {
        const rawConfigs = await loadFromStorage<ConfigItem[]>('systemConfigs', []);
        setSystemConfigs(
          rawConfigs.filter(c => c.type !== 'score_project' && c.type !== 'score'),
        );
      }
      setActivityDefs(await loadFromStorage('activityDefs', []));
      // 指标定义以数据库为准，不从 IDB 恢复（避免与后端列表不一致）
      setMetrics([]);
      setDbConfig(await loadFromStorage('dbConfig', DEFAULT_DB_CONFIG));
      setProcesses(await loadFromStorage('processes', []));
      setTemplates(await loadFromStorage('templates', []));
      setCommissionFilters(await loadFromStorage('commissionFilters', []));
      setCommissionConfigs(await loadFromStorage('commissionConfigs', []));
      // 目标配置以数据库为准，不从 IDB 恢复；由各页面 getTargets 拉取
      setTargetDefinitions([]);
      setPersonTargets(await loadFromStorage('personTargets', DEMO_PERSON_TARGETS));
      setProcessInstances(await loadFromStorage('processInstances', []));
      setPersonalTemplates(await loadFromStorage('personalTemplates', []));
      setPerformanceSchemes(await loadFromStorage('performanceSchemes', []));
      setMetricCategories(await loadFromStorage('metricCategories', DEFAULT_METRIC_CATEGORIES));

      let loadedTemplates = await loadFromStorage('templates', []);
      let loadedGraphs = await loadFromStorage('ruleEngineGraphs', []);
      // 如果没有规则图，创建一个演示规则图
      if (loadedGraphs.length === 0) {
        loadedGraphs = [createDemoRuleGraph()];
      }
      setRuleEngineGraphs(loadedGraphs);

      // 如果没有模板或模板没有关联规则图，创建一个带有关联的演示模板
      if (loadedTemplates.length === 0 || !loadedTemplates.some(t => t.linkedRuleGraphId)) {
        if (loadedTemplates.length === 0) {
          loadedTemplates = [{
            id: 'demo-template-1',
            name: '绩效计算演示模板',
            description: '用于演示绩效计算的模板',
            linkedRuleGraphId: 'demo-perf-graph',
            targets: [],
            kpiWeights: {},
            status: 'ACTIVE',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }];
        } else {
          // 如果已有模板但没有关联规则图，给它加上关联
          loadedTemplates = loadedTemplates.map(template => {
            if (!template.linkedRuleGraphId) {
              return { ...template, linkedRuleGraphId: 'demo-perf-graph' };
            }
            return template;
          });
        }
      }
      setTemplates(loadedTemplates);

      let loadedReports = await loadFromStorage('monthlyReports', []);
      // 如果没有报告数据，生成一些演示数据
      if (loadedReports.length === 0) {
        loadedReports = generateDemoReports();
      }
      setMonthlyReports(loadedReports);

      setIsHydrated(true);
    };
    hydrate();
  }, []);

  // --- Auto-persist to IDB on every state change ---
  useEffect(() => { if (isHydrated) saveToStorage('schemes', schemes); }, [schemes, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('assessmentGroups', assessmentGroups); }, [assessmentGroups, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('users', users); }, [users, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('transactions', transactions); }, [transactions, isHydrated]);
  useEffect(() => {
    if (!isHydrated) return;
    saveToStorage(
      'systemConfigs',
      systemConfigs.filter(c => c.type !== 'score_project' && c.type !== 'score'),
    );
  }, [systemConfigs, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('activityDefs', activityDefs); }, [activityDefs, isHydrated]);
  // 指标列表不写入 IDB，仅内存 + 后端
  useEffect(() => { if (isHydrated) saveToStorage('dbConfig', dbConfig); }, [dbConfig, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('processes', processes); }, [processes, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('templates', templates); }, [templates, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('commissionFilters', commissionFilters); }, [commissionFilters, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('commissionConfigs', commissionConfigs); }, [commissionConfigs, isHydrated]);
  // 目标配置不写入 IDB，仅内存 + 后端
  useEffect(() => { if (isHydrated) saveToStorage('personTargets', personTargets); }, [personTargets, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('processInstances', processInstances); }, [processInstances, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('personalTemplates', personalTemplates); }, [personalTemplates, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('performanceSchemes', performanceSchemes); }, [performanceSchemes, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('metricCategories', metricCategories); }, [metricCategories, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('ruleEngineGraphs', ruleEngineGraphs); }, [ruleEngineGraphs, isHydrated]);
  useEffect(() => { if (isHydrated) saveToStorage('monthlyReports', monthlyReports); }, [monthlyReports, isHydrated]);

  const addMetric = useCallback((metric: Metric) => {
    setMetrics(prev => [...prev, metric]);
  }, []);

  const updateMetric = useCallback((metric: Metric, originalId?: string) => {
    setMetrics(prev => prev.map(m => m.id === (originalId || metric.id) ? metric : m));
  }, []);

  const removeMetric = useCallback((id: string) => {
    setMetrics(prev => prev.filter(m => m.id !== id));
  }, []);

  if (!isHydrated) {
    return (
      <div className="flex bg-gray-50 h-screen w-screen items-center justify-center text-indigo-600 font-sans">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-8 w-8" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span className="font-bold text-sm tracking-widest text-gray-500">加载应用数据中...</span>
        </div>
      </div>
    );
  }

  return (
    <AppContext.Provider value={{
      schemes, setSchemes,
      assessmentGroups, setAssessmentGroups,
      users, setUsers,
      transactions, setTransactions,
      systemConfigs, setSystemConfigs,
      activityDefs, setActivityDefs,
      metrics, setMetrics, addMetric, updateMetric, removeMetric,
      metricCategories, setMetricCategories,
      dbConfig, setDbConfig,
      calculationScope, setCalculationScope,
      editingRuleId, setEditingRuleId,
      processes, setProcesses,
      templates, setTemplates,
      commissionFilters, setCommissionFilters,
      commissionConfigs, setCommissionConfigs,
      targetDefinitions, setTargetDefinitions,
      personTargets, setPersonTargets,
      processInstances, setProcessInstances,
      personalTemplates, setPersonalTemplates,
      performanceSchemes, setPerformanceSchemes,
      ruleEngineGraphs, setRuleEngineGraphs,
      monthlyReports, setMonthlyReports,
      sidebarCollapsed, setSidebarCollapsed,
      // 动态菜单
      userMenus, setUserMenus,
      userPermissions, setUserPermissions,
      menuLoading, setMenuLoading,
      currentUser, setCurrentUser,
      permissionProfile, setPermissionProfile,
      // 页面标签
      openedTabs, setOpenedTabs,
      activeTab, setActiveTab,
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};
