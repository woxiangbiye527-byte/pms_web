# go-admin-ui 迁移到 pms-web 计划文档

> 本文档用于指导将 go-admin-ui (Vue 2 + Element UI) 的管理功能迁移到 pms-web (React 19 + Ant Design 6) 项目

---

## 一、项目对比概览

| 维度 | go-admin-ui (源) | pms-web (目标) |
|------|------------------|----------------|
| **框架** | Vue 2.6.11 | React 19.2.4 |
| **语言** | JavaScript | TypeScript 5.8.2 |
| **构建工具** | Vue CLI 4.5.13 (Webpack) | Vite 6.2.0 |
| **UI 组件库** | Element UI 2.15.6 | Ant Design 6.3.3 |
| **状态管理** | Vuex 3.5.1 | React Context + IndexedDB |
| **路由** | Vue Router 3.4.7 | Hash 路由 (App.tsx) |
| **HTTP 客户端** | Axios 0.21.1 | Axios 1.13.6 |
| **图标** | SVG Sprite + remixicon | Lucide React |
| **代码风格** | ESLint + Prettier | TypeScript + ESLint |

---

## 二、迁移模块清单

### 优先级说明
- **P0**: 核心基础模块，必须首先完成
- **P1**: 重要业务模块，第二批完成
- **P2**: 辅助功能模块，第三批完成
- **P3**: 可选模块，根据需求决定

### 模块迁移清单

| 优先级 | 模块名称 | go-admin-ui 路径 | pms-web 目标路径 | API 端点前缀 | 复杂度 |
|--------|----------|------------------|------------------|--------------|--------|
| **P0** | 用户管理 | `src/views/admin/sys-user/` | `src/pages/sys-user/` | `/api/v1/sys-user` | 高 |
| **P0** | 角色管理 | `src/views/admin/sys-role/` | `src/pages/sys-role/` | `/api/v1/role` | 高 |
| **P0** | 菜单管理 | `src/views/admin/sys-menu/` | `src/pages/sys-menu/` | `/api/v1/menu` | 中 |
| **P0** | 登录认证 | `src/views/login/` | `src/pages/login/` (已有) | `/auth/*` | 中 |
| **P1** | 部门管理 | `src/views/admin/sys-dept/` | `src/pages/sys-dept/` | `/api/v1/dept` | 中 |
| **P1** | 岗位管理 | `src/views/admin/sys-post/` | `src/pages/sys-post/` | `/api/v1/post` | 低 |
| **P1** | 字典管理 | `src/views/admin/dict/` | `src/pages/dict/` | `/api/v1/dict` | 中 |
| **P1** | 系统配置 | `src/views/admin/sys-config/` | `src/pages/sys-config/` | `/api/v1/config` | 低 |
| **P2** | 操作日志 | `src/views/admin/sys-opera-log/` | `src/pages/sys-oper-log/` | `/api/v1/opera-log` | 低 |
| **P2** | 登录日志 | `src/views/admin/sys-login-log/` | `src/pages/sys-login-log/` | `/api/v1/login-log` | 低 |
| **P2** | API 管理 | `src/views/admin/sys-api/` | `src/pages/sys-api/` | `/api/v1/sys-api` | 低 |
| **P3** | 个人主页 | `src/views/profile/` | `src/pages/profile/` | `/api/v1/user/profile` | 低 |

---

## 三、核心架构设计

### 3.1 目录结构规范

```
pms-web/src/
├── api/                      # API 层 (需要新增)
│   ├── client.ts            # 已有 - axios 实例配置
│   ├── authApi.ts           # 已有 - 认证相关 API
│   ├── sysUserApi.ts        # 待创建 - 用户管理 API
│   ├── sysRoleApi.ts        # 待创建 - 角色管理 API
│   ├── sysMenuApi.ts        # 待创建 - 菜单管理 API
│   ├── sysDeptApi.ts        # 待创建 - 部门管理 API
│   ├── sysPostApi.ts        # 待创建 - 岗位管理 API
│   ├── dictApi.ts           # 待创建 - 字典管理 API
│   ├── sysConfigApi.ts      # 待创建 - 系统配置 API
│   └── types.ts             # 待创建 - API 响应类型定义
│
├── pages/                    # 页面层 (需要新增)
│   ├── login/               # 已有 - 需要增强
│   ├── sys-user/            # 待创建
│   ├── sys-role/            # 待创建
│   ├── sys-menu/            # 待创建
│   ├── sys-dept/            # 待创建
│   ├── sys-post/            # 待创建
│   ├── dict/                # 待创建
│   ├── sys-config/          # 待创建
│   └── ...
│
├── components/               # 公共组件 (需要扩展)
│   ├── jdm-editor/          # 已有
│   ├── modal/               # 已有
│   ├── upload/              # 已有
│   ├── department/          # 已有
│   ├── month-dimension/     # 已有
│   ├── data-panel/          # 已有
│   ├── Pagination.tsx       # 待创建 - 统一分页组件
│   ├── TableWrapper.tsx     # 待创建 - 统一表格封装
│   └── FormModal.tsx        # 待创建 - 统一表单弹窗
│
├── store/                    # 状态管理 (需要扩展)
│   ├── appStore.tsx         # 已有 - 需要添加权限相关状态
│   └── permissionStore.tsx  # 待创建 - 权限状态管理
│
├── hooks/                    # 自定义 Hooks (需要新增)
│   ├── useTable.ts          # 待创建 - 表格逻辑封装
│   ├── usePermission.ts     # 待创建 - 权限判断 Hook
│   ├── useDeptTree.ts       # 待创建 - 部门树逻辑
│   └── useDict.ts           # 待创建 - 字典数据 Hook
│
├── layouts/                  # 布局组件
│   ├── BasicLayout.tsx      # 已有 - 需要扩展菜单路由
│   └── AdminLayout.tsx      # 待创建 - 管理后台布局
│
└── types/                    # TypeScript 类型 (需要扩展)
    ├── index.ts             # 已有 - 需要添加新类型
    ├── user.ts              # 待创建 - 用户相关类型
    ├── role.ts              # 待创建 - 角色相关类型
    ├── menu.ts              # 待创建 - 菜单相关类型
    ├── dict.ts              # 待创建 - 字典相关类型
    └── api.ts               # 待创建 - 通用 API 类型
```

### 3.2 权限模型设计

#### 3.2.1 后端权限模型 (go-admin)

```
用户 (User) ←→ 角色 (Role) ←→ 菜单 (Menu) + 操作权限 (Action)
                        ↓
                    数据范围 (DataScope)
```

#### 3.2.2 前端权限实现

**类型定义** (`src/types/permission.ts`):

```typescript
// 用户信息
export interface SysUser {
  userId: number;
  username: string;
  nickName: string;
  email: string;
  phone: string;
  sex: string;
  avatar: string;
  status: string;
  delFlag: string;
  deptId: number;
  dept: SysDept;
  roles: SysRole[];
  roleIdList: number[];
  postIds: number[];
  remark: string;
  createdAt: string;
  updatedAt: string;
}

// 角色信息
export interface SysRole {
  roleId: number;
  roleName: string;
  roleKey: string;
  roleSort: number;
  status: string;
  flag: number;
  dataScope: string;
  menuIds: number[];
  deptIds: number[];
  createdAt: string;
  updatedAt: string;
  remark: string;
}

// 菜单信息
export interface SysMenu {
  menuId: number;
  menuName: string;
  title: string;
  path: string;
  component: string;
  parentId: number;
  icon: string;
  noCache: boolean;
  breadcrumb: boolean;
  visible: string;
  status: string;
  perms: string;      // 权限标识，如 "admin:sysUser:list"
  type: string;       // M-目录, C-菜单, F-按钮
  children: SysMenu[];
}

// 权限动作枚举
export enum PermissionAction {
  ADD = 'add',
  EDIT = 'edit',
  DELETE = 'delete',
  VIEW = 'view',
  EXPORT = 'export',
  IMPORT = 'import',
}
```

**权限 Hook** (`src/hooks/usePermission.ts`):

```typescript
import { useContext } from 'react';
// 假设在 AppProvider 中存储了用户权限信息

/**
 * 检查是否有指定权限
 * @param permission 权限标识，如 'admin:sysUser:add'
 * @returns boolean
 */
export function usePermission() {
  const { currentUser, menuList } = useAuthContext(); // 需要从 auth context 获取

  const checkAction = (permission: string): boolean => {
    if (!currentUser) return false;
    // 超级管理员拥有所有权限
    if (currentUser.isAdmin) return true;
    
    // 检查权限标识是否在用户的权限列表中
    return menuList.some(menu => menu.perms === permission);
  };

  const hasRole = (roleKey: string): boolean => {
    if (!currentUser) return false;
    if (currentUser.isAdmin) return true;
    return currentUser.roles.some(r => r.roleKey === roleKey);
  };

  return {
    can: checkAction,      // 检查操作权限
    hasRole,               // 检查角色权限
    isAdmin: currentUser?.isAdmin ?? false,
    menuList,              // 用户可访问的菜单列表
  };
}
```

**权限组件** (`src/components/Permission.tsx`):

```typescript
import React from 'react';
import { usePermission } from '@/hooks/usePermission';

interface PermissionProps {
  permission?: string;
  role?: string;
  children: React.ReactNode;
}

export const Permission: React.FC<PermissionProps> = ({
  permission,
  role,
  children,
}) => {
  const { can, hasRole } = usePermission();

  const hasPermission = React.useMemo(() => {
    if (permission) return can(permission);
    if (role) return hasRole(role);
    return true;
  }, [permission, role, can, hasRole]);

  return hasPermission ? <>{children}</> : null;
};

// 使用示例:
// <Permission permission="admin:sysUser:add">
//   <Button>新增</Button>
// </Permission>
```

### 3.3 API 响应格式统一

#### 3.3.1 go-admin 后端响应格式

```typescript
// src/api/types.ts
export interface BackendResponse<T = any> {
  code: number;      // 200=成功, 400=错误, 401=未授权, 403=禁止, 500=服务器错误
  msg: string;       // 提示信息
  data: T;           // 数据内容
  rows?: T[];        // 列表数据 (某些接口使用 rows)
  total?: number;    // 总数 (分页时使用)
}

// 分页参数
export interface PageQuery {
  pageNum: number;
  pageSize: number;
  orderByColumn?: string;
  isAsc?: 'asc' | 'desc';
}

// 分页响应
export interface PageResponse<T> {
  rows: T[];
  total: number;
  pageNum: number;
  pageSize: number;
}
```

#### 3.3.2 API 层封装规范

```typescript
// src/api/sysUserApi.ts
import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { BackendResponse, PageResponse, PageQuery } from './types';
import type { SysUser, SysUserCreate, SysUserUpdate } from '@/types/user';

const BASE_PATH = '/api/v1/sys-user';

export const sysUserApi = {
  /**
   * 查询用户列表
   */
  list: (query: PageQuery & Partial<SysUser>): Promise<AxiosResponse<BackendResponse<PageResponse<SysUser>>>> => {
    return apiClient.get(BASE_PATH, { params: query });
  },

  /**
   * 查询用户详情
   */
  get: (userId: number): Promise<AxiosResponse<BackendResponse<SysUser>>> => {
    return apiClient.get(`${BASE_PATH}/${userId}`);
  },

  /**
   * 创建用户
   */
  create: (data: SysUserCreate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(BASE_PATH, data);
  },

  /**
   * 更新用户
   */
  update: (userId: number, data: SysUserUpdate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(`${BASE_PATH}/${userId}`, data);
  },

  /**
   * 删除用户
   */
  delete: (userIds: number[]): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(BASE_PATH, { data: { ids: userIds } });
  },

  /**
   * 重置密码
   */
  resetPassword: (userId: number, password: string): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(`${BASE_PATH}/pwd/reset`, { userId, password });
  },

  /**
   * 修改状态
   */
  changeStatus: (userId: number, status: string): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(`${BASE_PATH}/status`, { userId, status });
  },

  /**
   * 下载导入模板
   */
  importTemplate: (): Promise<AxiosResponse<Blob>> => {
    return apiClient.get(`${BASE_PATH}/importTemplate`, { responseType: 'blob' });
  },

  /**
   * 导出用户
   */
  export: (query: PageQuery & Partial<SysUser>): Promise<AxiosResponse<Blob>> => {
    return apiClient.get(`${BASE_PATH}/export`, { params: query, responseType: 'blob' });
  },
};
```

### 3.4 状态管理设计

```typescript
// src/store/permissionStore.tsx
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { sysMenuApi } from '@/api/sysMenuApi';
import { sysRoleApi } from '@/api/sysRoleApi';
import type { SysMenu, SysRole, SysUser } from '@/types';

interface PermissionState {
  // 用户信息
  currentUser: SysUser | null;
  
  // 角色列表
  roles: SysRole[];
  
  // 菜单树
  menus: SysMenu[];
  
  // 扁平化的权限标识列表
  permissions: string[];
  
  // 侧边栏菜单 (用于渲染)
  sidebarMenus: SysMenu[];
  
  // 顶部菜单
  topbarMenus: SysMenu[];
  
  // 是否已加载权限
  isLoaded: boolean;
}

interface PermissionContextType extends PermissionState {
  // 动作
  setCurrentUser: (user: SysUser | null) => void;
  loadPermissions: () => Promise<void>;
  resetPermissions: () => void;
  hasPermission: (perm: string) => boolean;
  hasRole: (roleKey: string) => boolean;
  isAdmin: boolean;
}

const PermissionContext = createContext<PermissionContextType | undefined>(undefined);

export const PermissionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PermissionState>({
    currentUser: null,
    roles: [],
    menus: [],
    permissions: [],
    sidebarMenus: [],
    topbarMenus: [],
    isLoaded: false,
  });

  // 加载权限数据
  const loadPermissions = async () => {
    try {
      // 1. 获取当前用户信息
      const userRes = await authApi.getCurrentUser();
      const currentUser = userRes.data.data;

      // 2. 获取用户角色
      const rolesRes = await sysRoleApi.list({ userId: currentUser.userId });
      const roles = rolesRes.data.data?.rows || [];

      // 3. 获取用户菜单
      const menusRes = await sysMenuApi.getRoleMenus(); // 调用 /api/v1/menurole
      const menus = menusRes.data.data || [];

      // 4. 提取所有权限标识
      const permissions = extractPermissions(menus);

      // 5. 生成侧边栏菜单
      const sidebarMenus = filterVisibleMenus(menus);

      setState({
        currentUser,
        roles,
        menus,
        permissions,
        sidebarMenus,
        topbarMenus: sidebarMenus,
        isLoaded: true,
      });
    } catch (error) {
      console.error('加载权限失败:', error);
      throw error;
    }
  };

  const hasPermission = (perm: string): boolean => {
    if (state.currentUser?.isAdmin) return true;
    return state.permissions.includes(perm);
  };

  const hasRole = (roleKey: string): boolean => {
    if (state.currentUser?.isAdmin) return true;
    return state.roles.some(r => r.roleKey === roleKey);
  };

  const value: PermissionContextType = {
    ...state,
    setCurrentUser: (user) => setState(prev => ({ ...prev, currentUser: user })),
    loadPermissions,
    resetPermissions: () => setState(prev => ({ ...prev, ...INITIAL_STATE })),
    hasPermission,
    hasRole,
    get isAdmin() { return state.currentUser?.isAdmin ?? false; },
  };

  return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>;
};

export const usePermission = () => {
  const context = useContext(PermissionContext);
  if (!context) {
    throw new Error('usePermission must be used within PermissionProvider');
  }
  return context;
};

// 工具函数
function extractPermissions(menus: SysMenu[]): string[] {
  const perms: string[] = [];
  const traverse = (items: SysMenu[]) => {
    items.forEach(item => {
      if (item.perms && item.type === 'F') {
        perms.push(item.perms);
      }
      if (item.children) traverse(item.children);
    });
  };
  traverse(menus);
  return perms;
}

function filterVisibleMenus(menus: SysMenu[]): SysMenu[] {
  return menus
    .filter(m => m.visible === '0' && m.status === '0')
    .map(m => ({
      ...m,
      children: m.children ? filterVisibleMenus(m.children) : [],
    }));
}
```

---

## 四、API 接口详细设计

### 4.1 用户管理 API (`/api/v1/sys-user`)

| 方法 | 路径 | 描述 | 请求参数 | 响应数据 |
|------|------|------|----------|----------|
| GET | `/api/v1/sys-user` | 查询用户列表 | `pageNum, pageSize, username, phone, status, deptId` | `{ rows: User[], total: number }` |
| GET | `/api/v1/sys-user/:userId` | 查询用户详情 | - | `User` |
| POST | `/api/v1/sys-user` | 新增用户 | `SysUserCreate` | - |
| PUT | `/api/v1/sys-user/:userId` | 修改用户 | `SysUserUpdate` | - |
| DELETE | `/api/v1/sys-user` | 删除用户 | `{ ids: number[] }` | - |
| PUT | `/api/v1/user/pwd/reset` | 重置密码 | `{ userId, password }` | - |
| PUT | `/api/v1/user/status` | 修改状态 | `{ userId, status }` | - |
| PUT | `/api/v1/sys-user/profile` | 更新个人信息 | `UserProfile` | - |
| GET | `/api/v1/user/profile` | 获取个人信息 | - | `UserProfile` |
| POST | `/api/v1/user/avatar` | 上传头像 | `FormData` | `{ imgUrl: string }` |
| GET | `/api/v1/sys-user/importTemplate` | 下载导入模板 | - | `Blob (xlsx)` |
| GET | `/api/v1/sys-user/export` | 导出用户 | 同列表参数 | `Blob (xlsx)` |

### 4.2 角色管理 API (`/api/v1/role`)

| 方法 | 路径 | 描述 | 请求参数 | 响应数据 |
|------|------|------|----------|----------|
| GET | `/api/v1/role` | 查询角色列表 | `pageNum, pageSize, roleName, roleKey, status` | `{ rows: Role[], total: number }` |
| GET | `/api/v1/role/:roleId` | 查询角色详情 | - | `Role` |
| POST | `/api/v1/role` | 新增角色 | `RoleCreate` | - |
| PUT | `/api/v1/role/:roleId` | 修改角色 | `RoleUpdate` | - |
| DELETE | `/api/v1/role` | 删除角色 | `{ ids: number[] }` | - |
| PUT | `/api/v1/roledatascope` | 分配数据权限 | `{ roleId, dataScope, deptIds }` | - |
| PUT | `/api/v1/role-status` | 修改状态 | `{ roleId, status }` | - |
| GET | `/api/v1/menurole` | 获取角色菜单 | - | `Menu[]` |
| GET | `/api/v1/roleMenuTreeselect/:roleId` | 角色菜单树 | - | `{ checkedKeys: number[], menus: Menu[] }` |
| GET | `/api/v1/roleDeptTreeselect/:roleId` | 角色部门树 | - | `{ checkedKeys: number[], depts: Dept[] }` |

### 4.3 菜单管理 API (`/api/v1/menu`)

| 方法 | 路径 | 描述 | 请求参数 | 响应数据 |
|------|------|------|----------|----------|
| GET | `/api/v1/menu` | 查询菜单列表 | `menuName, status, visible` | `Menu[]` |
| GET | `/api/v1/menu/:menuId` | 查询菜单详情 | - | `Menu` |
| POST | `/api/v1/menu` | 新增菜单 | `MenuCreate` | - |
| PUT | `/api/v1/menu/:menuId` | 修改菜单 | `MenuUpdate` | - |
| DELETE | `/api/v1/menu` | 删除菜单 | `{ ids: number[] }` | - |

### 4.4 部门管理 API (`/api/v1/dept`)

| 方法 | 路径 | 描述 | 请求参数 | 响应数据 |
|------|------|------|----------|----------|
| GET | `/api/v1/dept` | 查询部门列表 | `deptName, status` | `Dept[]` |
| GET | `/api/v1/dept/:deptId` | 查询部门详情 | - | `Dept` |
| POST | `/api/v1/dept` | 新增部门 | `DeptCreate` | - |
| PUT | `/api/v1/dept/:deptId` | 修改部门 | `DeptUpdate` | - |
| DELETE | `/api/v1/dept` | 删除部门 | `{ ids: number[] }` | - |
| GET | `/api/v1/deptTree` | 部门树结构 | - | `Dept[]` (树形) |

### 4.5 字典管理 API (`/api/v1/dict`)

| 方法 | 路径 | 描述 | 请求参数 | 响应数据 |
|------|------|------|----------|----------|
| GET | `/api/v1/dict/data` | 查询字典数据 | `dictType, pageNum, pageSize` | `{ rows: DictData[], total }` |
| GET | `/api/v1/dict-data/option-select` | 字典下拉选项 | `dictType` | `DictOption[]` |
| POST | `/api/v1/dict/data` | 新增字典数据 | `DictDataCreate` | - |
| PUT | `/api/v1/dict/data/:dictCode` | 修改字典数据 | `DictDataUpdate` | - |
| DELETE | `/api/v1/dict/data` | 删除字典数据 | `{ dictCodes: number[] }` | - |

### 4.6 系统配置 API (`/api/v1/config`)

| 方法 | 路径 | 描述 | 请求参数 | 响应数据 |
|------|------|------|----------|----------|
| GET | `/api/v1/config` | 查询参数列表 | `configName, configKey, pageNum, pageSize` | `{ rows: Config[], total }` |
| GET | `/api/v1/config/:configId` | 查询参数详情 | - | `Config` |
| POST | `/api/v1/config` | 新增参数 | `ConfigCreate` | - |
| PUT | `/api/v1/config/:configId` | 修改参数 | `ConfigUpdate` | - |
| DELETE | `/api/v1/config` | 删除参数 | `{ ids: number[] }` | - |
| GET | `/api/v1/configKey/:configKey` | 根据键名查询 | - | `Config` |

---

## 五、组件迁移映射

### 5.1 Element UI → Ant Design 组件映射

| Element UI | Ant Design | 说明 |
|------------|------------|------|
| `<el-button>` | `<Button>` | 注意 type 映射 (primary/ success/ warning/ danger) |
| `<el-input>` | `<Input>` | 基本一致 |
| `<el-input-number>` | `<InputNumber>` | 基本一致 |
| `<el-select>` | `<Select>` | Option 用法类似 |
| `<el-option>` | `<Select.Option>` | - |
| `<el-checkbox>` | `<Checkbox>` | Group 用法类似 |
| `<el-radio>` | `<Radio>` | Group 用法类似 |
| `<el-switch>` | `<Switch>` | 基本一致 |
| `<el-date-picker>` | `<DatePicker>` | API 有差异，需注意 |
| `<el-time-picker>` | `<TimePicker>` | - |
| `<el-dialog>` | `<Modal>` | visible/onOk/onCancel 模式 |
| `<el-form>` | `<Form>` | 表单验证 API 不同 |
| `<el-form-item>` | `<Form.Item>` | rules 定义方式不同 |
| `<el-table>` | `<Table>` | columns 定义方式不同 |
| `<el-pagination>` | `<Pagination>` | 或使用 Table 内置分页 |
| `<el-tree>` | `<Tree>` | 基本一致 |
| `<el-tree-select>` | `<TreeSelect>` | - |
| `<el-upload>` | `<Upload>` | API 差异较大 |
| `<el-tag>` | `<Tag>` | 基本一致 |
| `<el-badge>` | `<Badge>` | 基本一致 |
| `<el-card>` | `<Card>` | 基本一致 |
| `<el-collapse>` | `<Collapse>` | 基本一致 |
| `<el-tabs>` | `<Tabs>` | 基本一致 |
| `<el-steps>` | `<Steps>` | 基本一致 |
| `<el-timeline>` | `<Timeline>` | 基本一致 |
| `<el-tooltip>` | `<Tooltip>` | 基本一致 |
| `<el-popover>` | `<Popover>` | 基本一致 |
| `<el-dropdown>` | `<Dropdown>` | 基本一致 |
| `<el-menu>` | `<Menu>` | 侧边栏菜单 |
| `<el-breadcrumb>` | `<Breadcrumb>` | 基本一致 |
| `<el-message>` | `message.info()` | 全局提示 |
| `<el-notification>` | `notification.open()` | 通知 |
| `<elMessageBox>` | `Modal.confirm()` | 确认框 |

### 5.2 公共组件封装

#### 5.2.1 分页组件 (`src/components/Pagination.tsx`)

```typescript
import React from 'react';
import { Pagination as AntPagination } from 'antd';

interface PaginationProps {
  total: number;
  current: number;
  pageSize: number;
  onChange: (page: number, pageSize: number) => void;
  showSizeChanger?: boolean;
  showQuickJumper?: boolean;
  showTotal?: boolean;
}

export const Pagination: React.FC<PaginationProps> = ({
  total,
  current,
  pageSize,
  onChange,
  showSizeChanger = true,
  showQuickJumper = true,
  showTotal = true,
}) => {
  return (
    <div className="flex justify-end mt-4">
      <AntPagination
        total={total}
        current={current}
        pageSize={pageSize}
        onChange={onChange}
        showSizeChanger={showSizeChanger}
        showQuickJumper={showQuickJumper}
        showTotal={showTotal ? (t) => `共 ${t} 条` : undefined}
        pageSizeOptions={['10', '20', '50', '100']}
      />
    </div>
  );
};
```

#### 5.2.2 表格封装 (`src/components/TableWrapper.tsx`)

```typescript
import React, { useMemo } from 'react';
import { Table, Space, Button, Popconfirm, message } from 'antd';
import type { TableProps } from 'antd';
import { Permission } from './Permission';

interface ActionButton {
  label: string;
  permission?: string;
  onClick: () => void;
  type?: 'primary' | 'link' | 'text' | 'dashed' | 'default';
  danger?: boolean;
}

interface TableWrapperProps<T extends object> extends TableProps<T> {
  actions?: {
    view?: boolean | string;      // true 或权限字符串
    edit?: boolean | string;
    delete?: boolean | string;
    custom?: ActionButton[];
  };
  onView?: (record: T) => void;
  onEdit?: (record: T) => void;
  onDelete?: (record: T) => void;
  loading?: boolean;
}

export function TableWrapper<T extends object>({
  actions,
  onView,
  onEdit,
  onDelete,
  loading = false,
  ...tableProps
}: TableWrapperProps<T>) {
  // 合并操作列
  const columns = useMemo(() => {
    if (!actions) return tableProps.columns;

    const actionColumn = {
      title: '操作',
      key: 'action',
      fixed: 'right' as const,
      width: 200,
      render: (_: any, record: T) => (
        <Space size="small">
          {actions.view && (
            <Permission permission={typeof actions.view === 'string' ? actions.view : undefined}>
              <Button
                type="link"
                size="small"
                onClick={() => onView?.(record)}
              >
                查看
              </Button>
            </Permission>
          )}
          {actions.edit && (
            <Permission permission={typeof actions.edit === 'string' ? actions.edit : undefined}>
              <Button
                type="link"
                size="small"
                onClick={() => onEdit?.(record)}
              >
                编辑
              </Button>
            </Permission>
          )}
          {actions.delete && (
            <Permission permission={typeof actions.delete === 'string' ? actions.delete : undefined}>
              <Popconfirm
                title="确定要删除吗？"
                onConfirm={() => onDelete?.(record)}
                okText="确定"
                cancelText="取消"
              >
                <Button type="link" size="small" danger>
                  删除
                </Button>
              </Popconfirm>
            </Permission>
          )}
          {actions.custom?.map((btn, idx) => (
            <Permission key={idx} permission={btn.permission}>
              <Button
                type={btn.type || 'link'}
                size="small"
                danger={btn.danger}
                onClick={btn.onClick}
              >
                {btn.label}
              </Button>
            </Permission>
          ))}
        </Space>
      ),
    };

    return [...(tableProps.columns || []), actionColumn];
  }, [actions, onView, onEdit, onDelete]);

  return (
    <Table
      {...tableProps}
      columns={columns}
      loading={loading}
      scroll={{ x: 'max-content' }}
    />
  );
}
```

#### 5.2.3 表单弹窗封装 (`src/components/FormModal.tsx`)

```typescript
import React from 'react';
import { Modal, Form } from 'antd';
import type { ModalProps, FormProps } from 'antd';

interface FormModalProps extends Omit<ModalProps, 'children'> {
  formProps?: FormProps;
  children: React.ReactNode;
  okText?: string;
  cancelText?: string;
  okButtonProps?: ModalProps['okButtonProps'];
}

export const FormModal: React.FC<FormModalProps> = ({
  formProps,
  children,
  okText = '确定',
  cancelText = '取消',
  okButtonProps,
  ...modalProps
}) => {
  return (
    <Modal
      {...modalProps}
      okText={okText}
      cancelText={cancelText}
      okButtonProps={{ ...okButtonProps }}
    >
      <Form layout="vertical" {...formProps}>
        {children}
      </Form>
    </Modal>
  );
};
```

---

## 六、页面迁移详细设计

### 6.1 用户管理页面 (`src/pages/sys-user/index.tsx`)

```typescript
import React, { useEffect, useState, useRef } from 'react';
import { Form, Input, Select, Button, Space, message, Upload } from 'antd';
import { SearchOutlined, ReloadOutlined, PlusOutlined, EditOutlined, DeleteOutlined, UploadOutlined } from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import { sysUserApi } from '@/api/sysUserApi';
import { sysDeptApi } from '@/api/sysDeptApi';
import { usePermission } from '@/hooks/usePermission';
import { TableWrapper } from '@/components/TableWrapper';
import { Pagination } from '@/components/Pagination';
import { FormModal } from '@/components/FormModal';
import type { SysUser, SysUserCreate, SysUserUpdate } from '@/types/user';
import type { SysDept } from '@/types/dept';

// 表单类型
interface QueryForm {
  username?: string;
  phone?: string;
  status?: string;
  deptId?: number;
}

const SysUserPage: React.FC = () => {
  const { can } = usePermission();
  const [queryForm] = Form.useForm<QueryForm>();
  const [modalForm] = Form.useForm<SysUserCreate | SysUserUpdate>();
  
  // 状态
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SysUser[]>([]);
  const [total, setTotal] = useState(0);
  const [current, setCurrent] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [deptTree, setDeptTree] = useState<SysDept[]>([]);
  const [statusOptions, setStatusOptions] = useState<{ label: string; value: string }[]>([]);
  
  // 弹窗状态
  const [modalVisible, setModalVisible] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [editingUser, setEditingUser] = useState<SysUser | null>(null);
  const [selectedRows, setSelectedRows] = useState<SysUser[]>([]);

  // 加载部门树
  useEffect(() => {
    loadDeptTree();
    // 加载字典数据 (状态选项)
    // loadDictData('sys_user_status').then(setStatusOptions);
  }, []);

  // 加载用户列表
  useEffect(() => {
    loadData();
  }, [current, pageSize]);

  const loadDeptTree = async () => {
    try {
      const res = await sysDeptApi.treeselect();
      setDeptTree(res.data.data || []);
    } catch (error) {
      message.error('加载部门树失败');
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const values = queryForm.getFieldsValue();
      const res = await sysUserApi.list({
        pageNum: current,
        pageSize,
        ...values,
      });
      setData(res.data.data?.rows || []);
      setTotal(res.data.data?.total || 0);
    } catch (error) {
      message.error('加载用户列表失败');
    } finally {
      setLoading(false);
    }
  };

  const handleQuery = () => {
    setCurrent(1);
    loadData();
  };

  const resetQuery = () => {
    queryForm.resetFields();
    handleQuery();
  };

  const handleAdd = () => {
    setEditingUser(null);
    modalForm.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (record: SysUser) => {
    setEditingUser(record);
    modalForm.setFieldsValue(record);
    setModalVisible(true);
  };

  const handleDelete = async (record: SysUser) => {
    try {
      await sysUserApi.delete([record.userId]);
      message.success('删除成功');
      loadData();
    } catch (error) {
      message.error('删除失败');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await modalForm.validateFields();
      setModalLoading(true);
      
      if (editingUser) {
        await sysUserApi.update(editingUser.userId, values as SysUserUpdate);
      } else {
        await sysUserApi.create(values as SysUserCreate);
      }
      
      message.success(editingUser ? '修改成功' : '新增成功');
      setModalVisible(false);
      loadData();
    } catch (error) {
      // 验证失败或请求失败已在内部处理
    } finally {
      setModalLoading(false);
    }
  };

  const columns: TableColumnsType<SysUser> = [
    { title: '用户 ID', dataIndex: 'userId', width: 80 },
    { title: '用户名称', dataIndex: 'username', width: 120 },
    { title: '用户昵称', dataIndex: 'nickName', width: 120 },
    { title: '部门', dataIndex: ['dept', 'deptName'], width: 120 },
    { title: '手机号码', dataIndex: 'phone', width: 120 },
    { title: '状态', dataIndex: 'status', width: 80, render: (status: string) => (
      <span className={status === '0' ? 'text-green-600' : 'text-red-600'}>
        {status === '0' ? '正常' : '停用'}
      </span>
    )},
    { title: '创建时间', dataIndex: 'createdAt', width: 160 },
  ];

  return (
    <div className="p-4 bg-white">
      {/* 搜索表单 */}
      <Form form={queryForm} layout="inline" className="mb-4">
        <Form.Item label="用户名称" name="username">
          <Input placeholder="请输入用户名称" onPressEnter={handleQuery} />
        </Form.Item>
        <Form.Item label="手机号码" name="phone">
          <Input placeholder="请输入手机号码" onPressEnter={handleQuery} />
        </Form.Item>
        <Form.Item label="状态" name="status">
          <Select placeholder="请选择状态" allowClear style={{ width: 120 }}>
            {statusOptions.map(opt => (
              <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" icon={<SearchOutlined />} onClick={handleQuery}>搜索</Button>
            <Button icon={<ReloadOutlined />} onClick={resetQuery}>重置</Button>
          </Space>
        </Form.Item>
      </Form>

      {/* 操作按钮 */}
      <Space className="mb-4">
        <Permission permission="admin:sysUser:add">
          <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>新增</Button>
        </Permission>
        <Permission permission="admin:sysUser:edit">
          <Button 
            icon={<EditOutlined />} 
            onClick={() => selectedRows.length === 1 && handleEdit(selectedRows[0])}
            disabled={selectedRows.length !== 1}
          >
            修改
          </Button>
        </Permission>
        <Permission permission="admin:sysUser:remove">
          <Button 
            danger 
            icon={<DeleteOutlined />} 
            onClick={() => sysUserApi.delete(selectedRows.map(r => r.userId))}
            disabled={selectedRows.length === 0}
          >
            删除
          </Button>
        </Permission>
        <Permission permission="admin:sysUser:export">
          <Button icon={<UploadOutlined />}>导出</Button>
        </Permission>
        <Permission permission="admin:sysUser:import">
          <Button icon={<UploadOutlined />}>导入</Button>
        </Permission>
      </Space>

      {/* 数据表格 */}
      <TableWrapper
        columns={columns}
        dataSource={data}
        rowKey="userId"
        loading={loading}
        rowSelection={{
          selectedRowKeys: selectedRows.map(r => r.userId),
          onChange: (_, selectedRows) => setSelectedRows(selectedRows),
        }}
        actions={{
          view: 'admin:sysUser:query',
          edit: 'admin:sysUser:edit',
          delete: 'admin:sysUser:remove',
        }}
        onEdit={handleEdit}
        onDelete={handleDelete}
        pagination={false}
      />

      {/* 分页 */}
      <Pagination
        total={total}
        current={current}
        pageSize={pageSize}
        onChange={(page, size) => {
          setCurrent(page);
          setPageSize(size);
        }}
      />

      {/* 新增/编辑弹窗 */}
      <FormModal
        title={editingUser ? '编辑用户' : '新增用户'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        confirmLoading={modalLoading}
        formProps={{ form: modalForm, layout: 'vertical' }}
        width={600}
      >
        <Form.Item label="用户昵称" name="nickName" rules={[{ required: true, message: '请输入用户昵称' }]}>
          <Input />
        </Form.Item>
        <Form.Item label="用户名" name="username" rules={[{ required: true, message: '请输入用户名' }]}>
          <Input disabled={!!editingUser} />
        </Form.Item>
        {!editingUser && (
          <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password />
          </Form.Item>
        )}
        <Form.Item label="部门" name="deptId" rules={[{ required: true, message: '请选择部门' }]}>
          <Select.TreeSelect treeData={deptTree} treeFieldNames={{ label: 'deptName', value: 'deptId', children: 'children' }} />
        </Form.Item>
        <Form.Item label="邮箱" name="email" rules={[{ type: 'email' }]}>
          <Input />
        </Form.Item>
        <Form.Item label="手机号码" name="phone">
          <Input />
        </Form.Item>
        <Form.Item label="性别" name="sex">
          <Select>
            <Select.Option value="0">男</Select.Option>
            <Select.Option value="1">女</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item label="状态" name="status" initialValue="0">
          <Select>
            <Select.Option value="0">正常</Select.Option>
            <Select.Option value="1">停用</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item label="备注" name="remark">
          <Input.TextArea rows={3} />
        </Form.Item>
      </FormModal>
    </div>
  );
};

export default SysUserPage;
```

### 6.2 角色管理页面要点

- 需要处理数据权限分配（DataScope）
- 菜单权限勾选（树形结构）
- 部门权限勾选（树形结构）

### 6.3 菜单管理页面要点

- 树形表格展示
- 目录/菜单/按钮三种类型
- 图标选择器
- 父子级联关系

### 6.4 部门管理页面要点

- 树形结构展示
- 展开/收起功能
- 部门排序

---

## 七、Hooks 封装设计

### 7.1 useTable Hook

```typescript
// src/hooks/useTable.ts
import { useState, useCallback, useRef } from 'react';
import type { TablePaginationConfig } from 'antd';

interface UseTableOptions<T> {
  api: (params: any) => Promise<any>;
  initialPageSize?: number;
  pageSizeOptions?: number[];
}

interface UseTableResult<T> {
  data: T[];
  loading: boolean;
  pagination: TablePaginationConfig;
  refresh: () => void;
  setSearchParams: (params: Record<string, any>) => void;
}

export function useTable<T>({
  api,
  initialPageSize = 10,
  pageSizeOptions = [10, 20, 50, 100],
}: UseTableOptions<T>): UseTableResult<T> {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [current, setCurrent] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [total, setTotal] = useState(0);
  const searchParamsRef = useRef<Record<string, any>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api({
        pageNum: current,
        pageSize,
        ...searchParamsRef.current,
      });
      setData(res.data.data?.rows || []);
      setTotal(res.data.data?.total || 0);
    } finally {
      setLoading(false);
    }
  }, [api, current, pageSize]);

  const handleTableChange = (pagination: TablePaginationConfig) => {
    if (pagination.current) setCurrent(pagination.current);
    if (pagination.pageSize) setPageSize(pagination.pageSize);
  };

  const setSearchParams = useCallback((params: Record<string, any>) => {
    searchParamsRef.current = params;
    setCurrent(1);
    loadData();
  }, [loadData]);

  return {
    data,
    loading,
    pagination: {
      current,
      pageSize,
      total,
      onChange: (page, size) => {
        setCurrent(page);
        if (size) setPageSize(size);
      },
      pageSizeOptions,
      showSizeChanger: true,
      showQuickJumper: true,
      showTotal: (t) => `共 ${t} 条`,
    },
    refresh: loadData,
    setSearchParams,
  };
}
```

### 7.2 useDict Hook

```typescript
// src/hooks/useDict.ts
import { useEffect, useState } from 'react';
import { dictApi } from '@/api/dictApi';

interface DictOption {
  label: string;
  value: string | number;
}

/**
 * 加载字典数据
 * @param dictTypes 字典类型数组，如 ['sys_user_status', 'sys_yes_no']
 */
export function useDict(...dictTypes: string[]) {
  const [dictData, setDictData] = useState<Record<string, DictOption[]>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadDicts = async () => {
      try {
        const promises = dictTypes.map(type => 
          dictApi.getOptionSelect(type).then(res => ({
            type,
            data: res.data.data || [],
          }))
        );
        const results = await Promise.all(promises);
        const dictMap: Record<string, DictOption[]> = {};
        results.forEach(({ type, data }) => {
          dictMap[type] = data.map((item: any) => ({
            label: item.dictLabel,
            value: item.dictValue,
          }));
        });
        setDictData(dictMap);
      } catch (error) {
        console.error('加载字典失败:', error);
      } finally {
        setLoading(false);
      }
    };

    if (dictTypes.length > 0) {
      loadDicts();
    }
  }, dictTypes);

  return { dictData, loading };
}

// 使用示例
// const { dictData } = useDict('sys_user_status', 'sys_yes_no');
// <Select options={dictData.sys_user_status} />
```

### 7.3 useDeptTree Hook

```typescript
// src/hooks/useDeptTree.ts
import { useEffect, useState } from 'react';
import { sysDeptApi } from '@/api/sysDeptApi';
import type { SysDept } from '@/types/dept';

export function useDeptTree() {
  const [deptTree, setDeptTree] = useState<SysDept[]>([]);
  const [loading, setLoading] = useState(false);

  const loadDeptTree = async () => {
    setLoading(true);
    try {
      const res = await sysDeptApi.treeselect();
      setDeptTree(res.data.data || []);
    } catch (error) {
      console.error('加载部门树失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDeptTree();
  }, []);

  return { deptTree, loading, refresh: loadDeptTree };
}
```

---

## 八、路由配置

### 8.1 路由添加到 BasicLayout

在 `src/layouts/BasicLayout.tsx` 中添加新的视图类型：

```typescript
export type ViewState =
  | 'layer2_config_target'
  | 'layer2_config_score'
  | 'layer2_config_sales_product'
  | 'layer3_indicator'
  | 'rule_engine2'
  | 'rule_list'
  | 'rule_editor'
  | 'template_management'
  | 'process_design'
  | 'layer5_result'
  | 'online_test'
  // 新增管理后台路由
  | 'sys_user'
  | 'sys_role'
  | 'sys_menu'
  | 'sys_dept'
  | 'sys_post'
  | 'dict'
  | 'sys_config'
  | 'sys_oper_log'
  | 'sys_login_log'
  | 'sys_api'
  | 'profile';
```

### 8.2 视图标签映射

```typescript
const viewLabels: Record<ViewState, string> = {
  // ... 现有映射
  sys_user: '用户管理',
  sys_role: '角色管理',
  sys_menu: '菜单管理',
  sys_dept: '部门管理',
  sys_post: '岗位管理',
  dict: '字典管理',
  sys_config: '系统配置',
  sys_oper_log: '操作日志',
  sys_login_log: '登录日志',
  sys_api: 'API 管理',
  profile: '个人中心',
};
```

### 8.3 App.tsx 路由处理

在 `src/App.tsx` 中添加对应的路由处理：

```typescript
// 导入新页面
import SysUserPage from './pages/sys-user';
import SysRolePage from './pages/sys-role';
import SysMenuPage from './pages/sys-menu';
// ...

const renderView = (view: ViewState) => {
  switch (view) {
    // ... 现有 case
    case 'sys_user':
      return <SysUserPage />;
    case 'sys_role':
      return <SysRolePage />;
    case 'sys_menu':
      return <SysMenuPage />;
    // ...
    default:
      return null;
  }
};
```

---

## 九、环境配置

### 9.1 环境变量文件

创建 `.env` 或 `.env.local`:

```bash
# API 基础地址
VITE_API_BASE_URL=http://localhost:8090

# 是否启用 Mock
VITE_USE_MOCK=false
```

### 9.2 后端接口适配

如果 go-admin 后端响应格式与 pms-web 现有格式不一致，需要在 API 拦截器中进行适配：

```typescript
// src/api/client.ts
apiClient.interceptors.response.use(
  (response) => {
    // go-admin 响应格式：{ code: 200, msg: 'xxx', data: {} }
    // pms-web 期望格式：{ code: number, message: string, data: any }
    const originalData = response.data;
    
    if (originalData.code !== undefined) {
      // 统一错误处理
      if (originalData.code !== 200) {
        message.error(originalData.msg || '请求失败');
        return Promise.reject(new Error(originalData.msg));
      }
      
      // 转换响应格式
      response.data = {
        code: originalData.code,
        message: originalData.msg || 'success',
        data: originalData.data,
      };
    }
    
    return response;
  },
  // ... 错误处理
);
```

---

## 十、迁移检查清单

### 10.1 通用检查项

- [ ] API 接口调用是否正确
- [ ] 响应数据格式是否统一
- [ ] 错误处理是否完善
- [ ] 权限判断是否生效
- [ ] 表单验证规则是否完整
- [ ] 列表分页功能是否正常
- [ ] 新增/编辑/删除功能是否正常
- [ ] 搜索/重置功能是否正常
- [ ] 数据导出/导入功能是否正常

### 10.2 页面特定检查项

#### 用户管理
- [ ] 部门树选择是否正常
- [ ] 用户状态切换是否正常
- [ ] 密码重置功能是否正常
- [ ] 头像上传功能是否正常
- [ ] 角色分配功能是否正常

#### 角色管理
- [ ] 菜单权限树是否正常
- [ ] 部门权限树是否正常
- [ ] 数据权限配置是否正常
- [ ] 角色状态切换是否正常

#### 菜单管理
- [ ] 菜单树展示是否正常
- [ ] 图标选择器是否正常
- [ ] 菜单类型切换是否正常
- [ ] 父子级联关系是否正确

#### 部门管理
- [ ] 部门树展开/收起是否正常
- [ ] 部门排序是否正确
- [ ] 上级部门选择是否正常

### 10.3 代码质量检查

- [ ] TypeScript 类型定义是否完整
- [ ] ESLint 检查是否通过
- [ ] 组件是否合理拆分
- [ ] 公共逻辑是否抽取到 Hooks
- [ ] 代码注释是否清晰

---

## 十一、开发顺序建议

### 第一阶段：基础设施 (1-2 天)

1. 创建 API 类型定义 (`src/types/user.ts`, `role.ts`, `menu.ts` 等)
2. 创建权限 Hook 和组件 (`usePermission`, `Permission`)
3. 创建公共组件 (`Pagination`, `TableWrapper`, `FormModal`)
4. 创建通用 Hooks (`useTable`, `useDict`, `useDeptTree`)

### 第二阶段：核心模块 (3-4 天)

1. 用户管理页面 (最复杂，包含部门树、角色选择等)
2. 角色管理页面 (包含菜单权限、数据权限)
3. 菜单管理页面 (树形表格)

### 第三阶段：辅助模块 (2-3 天)

1. 部门管理页面
2. 岗位管理页面
3. 字典管理页面
4. 系统配置页面

### 第四阶段：日志模块 (1-2 天)

1. 操作日志页面
2. 登录日志页面
3. API 管理页面

### 第五阶段：优化和测试 (1-2 天)

1. 权限联调测试
2. 性能优化
3. 样式统一
4. 边界情况处理

---

## 十二、常见问题及解决方案

### Q1: Element UI 的 tree 组件如何迁移到 Ant Design？

**A:** Ant Design 的 `Tree` 组件 API 与 Element UI 类似，主要区别：
- `props` 改为 `fieldNames`
- `node-click` 改为 `onSelect`
- `expand-on-click-node` 改为 `blockNode`

### Q2: 如何处理 Element UI 的消息提示？

**A:** 替换映射：
- `this.$message.success()` → `message.success()`
- `this.$message.error()` → `message.error()`
- `this.$notify()` → `notification.open()`
- `this.$confirm()` → `Modal.confirm()`

### Q3: Vuex 状态如何迁移到 React Context？

**A:** 
- `this.$store.state.xxx` → `const { xxx } = useAppContext()`
- `this.$store.dispatch('xxx')` → `await dispatchXxx()`

### Q4: 如何处理 Vue 的计算属性？

**A:** 使用 `useMemo`:
```typescript
// Vue: computed
const computedValue = computed(() => someValue * 2);

// React: useMemo
const computedValue = useMemo(() => someValue * 2, [someValue]);
```

### Q5: 如何处理 Vue 的监听器？

**A:** 使用 `useEffect`:
```typescript
// Vue: watch
watch(someValue, (newVal) => { doSomething(newVal); });

// React: useEffect
useEffect(() => {
  doSomething(someValue);
}, [someValue]);
```

---

## 十三、API 接口完整列表

### 认证相关
```
POST   /auth/captcha          获取验证码
POST   /auth/captcha/verify   验证验证码
POST   /auth/login            登录
POST   /auth/logout           登出
GET    /auth/me               获取当前用户
```

### 用户管理
```
GET    /api/v1/sys-user              用户列表
GET    /api/v1/sys-user/:id          用户详情
POST   /api/v1/sys-user              创建用户
PUT    /api/v1/sys-user/:id          更新用户
DELETE /api/v1/sys-user              删除用户
PUT    /api/v1/user/pwd/reset        重置密码
PUT    /api/v1/user/status           修改状态
GET    /api/v1/user/profile          获取个人信息
PUT    /api/v1/sys-user/profile      更新个人信息
POST   /api/v1/user/avatar          上传头像
GET    /api/v1/sys-user/importTemplate 下载模板
GET    /api/v1/sys-user/export       导出用户
```

### 角色管理
```
GET    /api/v1/role                  角色列表
GET    /api/v1/role/:id              角色详情
POST   /api/v1/role                  创建角色
PUT    /api/v1/role/:id              更新角色
DELETE /api/v1/role                  删除角色
PUT    /api/v1/roledatascope         分配数据权限
PUT    /api/v1/role-status           修改状态
GET    /api/v1/menurole              获取角色菜单
GET    /api/v1/roleMenuTreeselect/:id 角色菜单树
GET    /api/v1/roleDeptTreeselect/:id 角色部门树
```

### 菜单管理
```
GET    /api/v1/menu                  菜单列表
GET    /api/v1/menu/:id              菜单详情
POST   /api/v1/menu                  创建菜单
PUT    /api/v1/menu/:id              更新菜单
DELETE /api/v1/menu                  删除菜单
GET    /api/v1/menuTreeselect        菜单下拉树
GET    /api/v1/menu/:id/role         角色菜单树
```

### 部门管理
```
GET    /api/v1/dept                  部门列表
GET    /api/v1/dept/:id              部门详情
POST   /api/v1/dept                  创建部门
PUT    /api/v1/dept/:id              更新部门
DELETE /api/v1/dept                  删除部门
GET    /api/v1/deptTree              部门树
```

### 字典管理
```
GET    /api/v1/dict/data             字典数据列表
GET    /api/v1/dict/data/:id         字典数据详情
POST   /api/v1/dict/data             创建字典数据
PUT    /api/v1/dict/data/:id         更新字典数据
DELETE /api/v1/dict/data             删除字典数据
GET    /api/v1/dict-data/option-select 字典下拉选项
GET    /api/v1/dict/data/export      导出字典
```

### 系统配置
```
GET    /api/v1/config                参数列表
GET    /api/v1/config/:id            参数详情
POST   /api/v1/config                创建参数
PUT    /api/v1/config/:id            更新参数
DELETE /api/v1/config                删除参数
GET    /api/v1/configKey/:key        根据键名查询
```

---

## 十四、总结

本文档详细规划了从 go-admin-ui 迁移到 pms-web 的完整方案，包括：

1. **项目对比** - 明确技术栈差异
2. **模块清单** - 优先级和复杂度评估
3. **架构设计** - 目录结构、权限模型、状态管理
4. **API 设计** - 完整的接口定义和类型
5. **组件映射** - Element UI 到 Ant Design 的转换
6. **页面实现** - 详细的代码示例
7. **Hooks 封装** - 通用逻辑抽取
8. **路由配置** - 视图添加方法
9. **检查清单** - 质量保证
10. **开发顺序** - 分阶段建议

按照此方案执行，可以确保迁移工作的系统性、完整性和可维护性。

**预计总工作量**: 7-10 个工作日

**关键风险**:
- 后端 API 响应格式差异需要适配
- 权限模型需要与后端联调验证
- 部分复杂组件（树形表格、上传等）需要额外测试
