import React from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronLeft,
  ClipboardCheck,
  Cpu,
  Home,
  Key,
  LayoutTemplate,
  LogOut,
  Menu as MenuIcon,
  PieChart,
  Settings,
  Settings2,
  Shield,
  Users,
} from 'lucide-react';
import { Tooltip } from 'antd';
import { useAppContext } from '@/store/appStore';
import { canAccessView } from '@/services/permissionService';

export type ViewState = string;

interface LayoutProps {
  currentView: ViewState;
  onChangeView: (view: ViewState) => void;
  onLogout?: () => void;
  children: React.ReactNode;
}

type NavItem = {
  view: ViewState;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

type NavGroup = {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItem[];
};

const STANDALONE_ITEMS: NavItem[] = [
  { view: 'home', label: '首页', icon: Home },
  { view: 'layer3_indicator', label: '指标管理', icon: BarChart3 },
  { view: 'rule_engine2', label: '规则引擎', icon: Cpu },
  { view: 'template_management', label: '模板管理', icon: LayoutTemplate },
  { view: 'layer5_result', label: '结果查看', icon: PieChart },
];

const GROUPS: NavGroup[] = [
  {
    key: 'config_management',
    label: '配置管理',
    icon: Settings,
    items: [
      { view: 'layer2_config_data', label: '数据配置', icon: Settings },
      { view: 'layer2_config_score', label: '职能数据配置', icon: ClipboardCheck },
      { view: 'performance_base_maintenance', label: '绩效基础维护', icon: Settings },
    ],
  },
  {
    key: 'system',
    label: '系统管理',
    icon: Settings2,
    items: [
      { view: 'layer2_config_constant', label: 'AI 配置', icon: Settings2 },
      { view: 'variable_mapping_management', label: '变量映射表', icon: BookOpen },
      { view: 'sys_user_management', label: '用户管理', icon: Users },
      { view: 'sys_role_management', label: '角色管理', icon: Shield },
      { view: 'sys_menu_management', label: '菜单管理', icon: MenuIcon },
      { view: 'sys_dept_management', label: '部门管理', icon: Building2 },
      { view: 'sys_post_management', label: '岗位管理', icon: Briefcase },
      { view: 'dict_management', label: '字典管理', icon: BookOpen },
      { view: 'sys_config_management', label: '参数设置', icon: Settings2 },
      { view: 'sys_oper_log_management', label: '操作日志', icon: Activity },
      { view: 'sys_login_log_management', label: '登录日志', icon: Key },
      { view: 'staff_maintenance', label: '员工维护', icon: Users },
    ],
  },
];

const VIEW_LABELS = new Map<string, string>([
  ...STANDALONE_ITEMS.map(item => [item.view, item.label] as const),
  ...GROUPS.flatMap(group => group.items.map(item => [item.view, item.label] as const)),
]);

const buttonClassName = (active: boolean, disabled: boolean, nested: boolean) => {
  if (disabled) {
    return `flex w-full items-center gap-3 rounded-lg text-left ${
      nested ? 'px-3 py-2 text-sm' : 'px-3 py-2.5 text-sm'
    } text-gray-400 bg-gray-50 cursor-not-allowed`;
  }

  return `flex w-full items-center gap-3 rounded-lg text-left transition ${
    nested ? 'px-3 py-2 text-sm' : 'px-3 py-2.5 text-sm'
  } ${
    active ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
  }`;
};

export const Layout: React.FC<LayoutProps> = ({
  currentView,
  onChangeView,
  onLogout,
  children,
}) => {
  const { sidebarCollapsed, setSidebarCollapsed, permissionProfile } = useAppContext();

  const initialExpanded = new Set(
    GROUPS.filter(group => group.items.some(item => item.view === currentView)).map(group => group.key),
  );
  const [expandedGroups, setExpandedGroups] = React.useState<Set<string>>(initialExpanded);

  React.useEffect(() => {
    const next = GROUPS.find(group => group.items.some(item => item.view === currentView));
    if (!next) return;
    setExpandedGroups(prev => new Set([...prev, next.key]));
  }, [currentView]);

  const toggleGroup = (key: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const renderNavButton = (item: NavItem, nested = false) => {
    const Icon = item.icon;
    const active = currentView === item.view;
    const disabled = !canAccessView(permissionProfile, item.view);

    return (
      <Tooltip key={item.view} title={disabled ? '你当前暂无该菜单访问权限' : ''} placement="right">
        <button
          type="button"
          onClick={() => {
            if (disabled) return;
            onChangeView(item.view);
          }}
          disabled={disabled}
          className={buttonClassName(active, disabled, nested)}
        >
          <Icon className="h-4 w-4 flex-shrink-0" />
          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
        </button>
      </Tooltip>
    );
  };

  const renderGroup = (group: NavGroup) => {
    const Icon = group.icon;
    const expanded = expandedGroups.has(group.key);
    const groupActive = group.items.some(item => item.view === currentView);

    return (
      <div key={group.key} className="space-y-1">
        <button
          type="button"
          onClick={() => toggleGroup(group.key)}
          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${
            groupActive ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <Icon className="h-4 w-4 flex-shrink-0" />
          {!sidebarCollapsed && (
            <>
              <span className="flex-1 truncate">{group.label}</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? '' : '-rotate-90'}`} />
            </>
          )}
        </button>

        {!sidebarCollapsed && expanded && (
          <div className="space-y-1 pl-3">
            {group.items.map(item => renderNavButton(item, true))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-gray-50 text-gray-900">
      <aside className={`flex flex-col border-r border-gray-200 bg-white transition-all ${sidebarCollapsed ? 'w-16' : 'w-64'}`}>
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-4">
          {!sidebarCollapsed && (
            <div>
              <div className="text-lg font-semibold">绩效系统</div>
              <div className="mt-1 text-xs text-gray-500">
                当前页面：{VIEW_LABELS.get(currentView) || currentView}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(prev => !prev)}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
            title={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'}
          >
            <ChevronLeft className={`h-4 w-4 transition-transform ${sidebarCollapsed ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <nav className="flex-1 space-y-2 overflow-y-auto p-3">
          <div className="space-y-1">
            {STANDALONE_ITEMS.slice(0, 2).map(item => renderNavButton(item))}
          </div>

          {renderGroup(GROUPS[0])}

          <div className="space-y-1">
            {STANDALONE_ITEMS.slice(2).map(item => renderNavButton(item))}
          </div>

          {renderGroup(GROUPS[1])}
        </nav>

        {onLogout && (
          <div className="border-t border-gray-100 p-3">
            <button
              type="button"
              onClick={onLogout}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-red-600 transition hover:bg-red-50"
            >
              <LogOut className="h-4 w-4 flex-shrink-0" />
              {!sidebarCollapsed && <span>退出登录</span>}
            </button>
          </div>
        )}
      </aside>

      <main className="min-w-0 flex-1 overflow-auto p-4">
        {children}
      </main>
    </div>
  );
};
