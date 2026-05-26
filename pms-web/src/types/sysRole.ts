// 角色类型定义 - 匹配后端响应

export interface SysRole {
  roleId: number;
  roleName: string;      // 角色名称
  roleKey: string;       // 角色权限字符串
  roleSort: number;      // 显示顺序
  dataScope: string;     // 数据范围（1全部 2自定义 3本部门 4本部门及以下 5仅本人）
  status: string;        // 角色状态（2=正常, 1=禁用）
  menuIds: number[];     // 菜单ID列表
  deptIds: number[];     // 部门ID列表
  createBy: number;
  updateBy: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  remark: string;        // 备注
}

export interface SysRoleCreate {
  roleName: string;
  roleKey: string;
  roleSort?: number;
  dataScope?: string;
  status?: string;
  remark?: string;
}

export interface SysRoleUpdate {
  roleId: number;        // 更新时需要在body中包含roleId
  roleName?: string;
  roleKey?: string;
  roleSort?: number;
  dataScope?: string;
  status?: string;
  remark?: string;
}

export interface SysRoleQuery {
  page?: number;
  page_size?: number;
  roleName?: string;
  roleKey?: string;
  status?: string;
}

// 分配菜单权限请求
export interface AssignMenusRequest {
  roleId: number;
  menuIds: number[];
}

// 分配部门权限请求
export interface AssignDeptsRequest {
  roleId: number;
  deptIds: number[];
}

// 数据范围选项
export const DATA_SCOPE_OPTIONS = [
  { value: '1', label: '全部数据权限' },
  { value: '2', label: '自定义数据权限' },
  { value: '3', label: '本部门数据权限' },
  { value: '4', label: '本部门及以下数据权限' },
  { value: '5', label: '仅本人数据权限' },
];

// 角色状态选项
export const ROLE_STATUS_OPTIONS = [
  { value: '2', label: '正常' },
  { value: '1', label: '禁用' },
];