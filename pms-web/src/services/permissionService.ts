import type { UserInfo } from '@/api/authApi';

export type PermissionCode =
  | 'home:view'
  | 'indicator:view'
  | 'config:view'
  | 'rule:view'
  | 'process:view'
  | 'template:view'
  | 'result:view'
  | 'result:confirm'
  | 'result:export'
  | 'system:view';

export type DataScopeType = 'ALL' | 'DEPT_SELF' | 'DEPT_CUSTOM' | 'PERSON_SELF';
export type PermissionModule = 'indicator' | 'config' | 'result';

export interface ModuleDataScope {
  type: DataScopeType;
  deptIds?: Array<number | string>;
  deptNames?: string[];
  userIds?: Array<number | string>;
}

export interface FrontendPermissionProfile {
  permissions: PermissionCode[];
  dataScopes: Partial<Record<PermissionModule, ModuleDataScope>>;
}

export const VIEW_PERMISSION_MAP: Record<string, PermissionCode> = {
  home: 'home:view',
  layer3_indicator: 'indicator:view',
  layer2_config_data: 'config:view',
  layer2_config_target: 'config:view',
  layer2_config_score: 'config:view',
  rule_engine2: 'rule:view',
  process_design: 'process:view',
  template_management: 'template:view',
  layer5_result: 'result:view',
  online_test: 'result:view',
  sys_user_management: 'system:view',
  sys_role_management: 'system:view',
  sys_menu_management: 'system:view',
  sys_dept_management: 'system:view',
  sys_post_management: 'system:view',
  dict_management: 'system:view',
  sys_config_management: 'system:view',
  sys_oper_log_management: 'system:view',
  sys_login_log_management: 'system:view',
  staff_maintenance: 'system:view',
  notification_center: 'system:view',
};

const ADMIN_PERMISSIONS: PermissionCode[] = [
  'home:view',
  'indicator:view',
  'config:view',
  'rule:view',
  'process:view',
  'template:view',
  'result:view',
  'result:confirm',
  'result:export',
  'system:view',
];

const MANAGER_PERMISSIONS: PermissionCode[] = [
  'home:view',
  'indicator:view',
  'config:view',
  'rule:view',
  'process:view',
  'template:view',
  'result:view',
  'result:confirm',
  'result:export',
];

const STAFF_PERMISSIONS: PermissionCode[] = [
  'home:view',
  'indicator:view',
  'config:view',
  'rule:view',
  'process:view',
  'template:view',
  'result:view',
];

const normalizeRole = (userInfo?: UserInfo | null) =>
  `${userInfo?.roleKey || ''} ${userInfo?.roleName || ''}`.toLowerCase();

export const getStoredUserInfo = (): UserInfo | null => {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('userInfo');
  if (!raw) return null;

  try {
    return JSON.parse(raw) as UserInfo;
  } catch (error) {
    console.warn('解析当前用户信息失败:', error);
    return null;
  }
};

export const buildPermissionProfile = (userInfo?: UserInfo | null): FrontendPermissionProfile => {
  const role = normalizeRole(userInfo);
  const deptNames = userInfo?.deptName ? [userInfo.deptName] : [];
  const deptIds = userInfo?.deptId ? [userInfo.deptId] : [];
  const userIds = userInfo?.userId ? [userInfo.userId] : [];

  if (!userInfo) {
    return {
      permissions: STAFF_PERMISSIONS,
      dataScopes: {
        indicator: { type: 'PERSON_SELF', userIds },
        config: { type: 'PERSON_SELF', userIds },
        result: { type: 'PERSON_SELF', userIds },
      },
    };
  }

  if (role.includes('admin')) {
    return {
      permissions: ADMIN_PERMISSIONS,
      dataScopes: {
        indicator: { type: 'ALL' },
        config: { type: 'ALL' },
        result: { type: 'ALL' },
      },
    };
  }

  if (role.includes('manager') || role.includes('leader') || role.includes('head') || role.includes('主管') || role.includes('经理')) {
    return {
      permissions: MANAGER_PERMISSIONS,
      dataScopes: {
        indicator: { type: 'DEPT_SELF', deptIds, deptNames },
        config: { type: 'DEPT_SELF', deptIds, deptNames },
        result: { type: 'DEPT_SELF', deptIds, deptNames },
      },
    };
  }

  return {
    permissions: STAFF_PERMISSIONS,
    dataScopes: {
      indicator: { type: 'PERSON_SELF', userIds },
      config: { type: 'PERSON_SELF', userIds },
      result: { type: 'PERSON_SELF', userIds },
    },
  };
};

export const hasPermission = (
  profile: FrontendPermissionProfile | null | undefined,
  code: PermissionCode,
) => Boolean(profile?.permissions.includes(code));

export const canAccessView = (
  profile: FrontendPermissionProfile | null | undefined,
  view: string,
) => {
  const permission = VIEW_PERMISSION_MAP[view];
  return permission ? hasPermission(profile, permission) : true;
};

export const getModuleScope = (
  profile: FrontendPermissionProfile | null | undefined,
  module: PermissionModule,
) => profile?.dataScopes[module] || { type: 'ALL' as const };

