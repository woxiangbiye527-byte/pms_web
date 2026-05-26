// 用户类型定义 - 匹配后端响应

export interface SysUser {
  userId: number;
  username: string;      // 用户账号
  nickName: string;      // 用户昵称
  phone: string;         // 手机号码
  email: string;         // 用户邮箱
  sex: string;           // 用户性别
  avatar: string;        // 头像地址
  status: string;        // 帐号状态（2正常 1启用）
  roleId: number;        // 角色ID
  deptId: number;        // 部门ID
  postId: number;        // 岗位ID
  remark: string;        // 备注
  createBy: number;
  updateBy: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  deptIds: number[];     // 部门ID列表
  postIds: number[];     // 岗位ID列表
  roleIds: number[];     // 角色ID列表
}

// 部门简要信息
export interface SysDept {
  deptId: number;
  deptName: string;
}

// 角色简要信息
export interface SysRole {
  roleId: number;
  roleName: string;
  roleKey: string;
}

export interface SysUserCreate {
  username: string;
  password: string;
  nickName: string;
  phone?: string;
  email?: string;
  roleId?: number;
  deptId?: number;
  postId?: number;
  status?: string;
  remark?: string;
}

export interface SysUserUpdate {
  userId: number;        // 更新时需要在body中包含userId
  nickName?: string;
  phone?: string;
  email?: string;
  roleId?: number;
  deptId?: number;
  postId?: number;
  status?: string;
  remark?: string;
}

export interface SysUserQuery {
  page?: number;
  page_size?: number;
  username?: string;
  phone?: string;
  status?: string;
  deptId?: number;
  roleId?: number;
}

// 用户个人信息
export interface UserProfile {
  user: SysUser;
  role: SysRole;
  dept: SysDept;
}

// 用户状态选项
export const USER_STATUS_OPTIONS = [
  { value: '2', label: '正常' },
  { value: '1', label: '启用' },
];