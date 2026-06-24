import * as LucideIcons from 'lucide-react';
import {
  Target, Settings, PieChart, FileText, LayoutTemplate, Workflow, Cpu,
  BarChart3, ClipboardCheck, ShoppingCart, Users, Shield, Menu, Building2,
  Briefcase, BookOpen, Settings2, Activity, Key, User, Database, FolderPlus,
  Calendar, FileText as FileTextIcon, DollarSign, Cog, LayoutDashboard, Home
} from 'lucide-react';

/**
 * 菜单名称到视图名称的映射（API menuName -> 前端 ViewState）
 */
export const MENU_NAME_TO_VIEW: Record<string, string> = {
  // 首页
  'Home': 'home',
  // 业务模块
  'Indicator': 'layer3_indicator',
  'DataConfig': 'layer2_config_data',
  'TargetConfig': 'layer2_config_data',
  'ScoringView': 'layer2_config_score',
  'PerformanceBaseMaintain': 'performance_base_maintenance',
  'VariableMapping': 'variable_mapping_management',
  'SalesProductConfig': 'layer2_config_data',
  'RuleEngine': 'rule_engine2',
  'Template': 'template_management',
  'Result': 'layer5_result',
  // 系统管理模块
  'SysUserManage': 'sys_user_management',
  'SysRoleManage': 'sys_role_management',
  'SysMenuManage': 'sys_menu_management',
  'SysDeptManage': 'sys_dept_management',
  'SysPostManage': 'sys_post_management',
  'Dict': 'dict_management',
  'SysConfigManage': 'sys_config_management',
  'AiConfigManage': 'layer2_config_constant',
  'OperLog': 'sys_oper_log_management',
  'SysLoginLogManage': 'sys_login_log_management',
  'StaffMaintenance': 'staff_maintenance',
  'NotificationCenter': 'notification_center',
};

/**
 * 将菜单名称转换为视图名称
 */
export const menuNameToViewName = (menuName: string): string => {
  return MENU_NAME_TO_VIEW[menuName] || menuName;
};

/**
 * 图标名称到组件的映射表
 * 用于动态菜单渲染时根据菜单的 icon 字段获取对应的图标组件
 */
export const ICON_MAP: Record<string, React.ElementType> = {
  // 首页图标
  Home: Home,
  LayoutDashboard: LayoutDashboard,
  // 业务菜单图标
  BarChart3: BarChart3,
  Target: Target,
  Settings: Settings,
  Cpu: Cpu,
  LayoutTemplate: LayoutTemplate,
  PieChart: PieChart,
  ClipboardCheck: ClipboardCheck,
  ShoppingCart: ShoppingCart,
  DollarSign: DollarSign,
  Cog: Cog,
  Workflow: Workflow,

  // 系统管理图标
  Users: Users,
  Shield: Shield,
  Menu: Menu,
  Building2: Building2,
  Briefcase: Briefcase,
  BookOpen: BookOpen,
  Settings2: Settings2,
  Activity: Activity,
  Key: Key,
  User: User,
  Database: Database,
  FolderPlus: FolderPlus,
  Calendar: Calendar,
  FileText: FileText,

  // 常用图标别名
  'home': Home,
  'layout-dashboard': LayoutDashboard,
  'bar-chart-3': BarChart3,
  'target': Target,
  'settings': Settings,
  'cpu': Cpu,
  'pie-chart': PieChart,
  'users': Users,
  'shield': Shield,
  'menu': Menu,
  'building-2': Building2,
  'briefcase': Briefcase,
  'book-open': BookOpen,
  'activity': Activity,
  'key': Key,
  'user': User,
  'database': Database,
  'folder-plus': FolderPlus,
  'calendar': Calendar,
  'file-text': FileText,
};

/**
 * 根据图标名称获取图标组件
 * @param iconName 图标名称
 * @param fallback 后备图标组件（默认使用 Settings）
 * @returns 图标组件
 */
export const getIconComponent = (iconName: string | undefined, fallback: React.ElementType = Settings): React.ElementType => {
  if (!iconName) return fallback;

  // 先从自定义映射表查找
  if (ICON_MAP[iconName]) {
    return ICON_MAP[iconName];
  }

  // 再从 lucide-react 直接查找
  const IconFromLucide = (LucideIcons as any)[iconName];
  if (IconFromLucide) {
    return IconFromLucide;
  }

  return fallback;
};

export default ICON_MAP;
