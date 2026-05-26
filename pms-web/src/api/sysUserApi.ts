import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { SysUser, SysUserCreate, SysUserUpdate, SysUserQuery } from '@/types/sysUser';

interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

interface UserListResponse {
  items: SysUser[];
  total: number;
  page: number;
  pageSize: number;
}

interface UserProfileResponse {
  user: SysUser;
  role: { roleId: number; roleName: string; roleKey: string };
  dept: { deptId: number; deptName: string };
}

const BASE_PATH = '/sys-user';

export const sysUserApi = {
  // 分页获取用户列表
  list: (query: SysUserQuery): Promise<AxiosResponse<BackendResponse<UserListResponse>>> => {
    return apiClient.get(`${BASE_PATH}/list`, { params: query });
  },

  // 根据ID获取用户详情
  get: (id: number): Promise<AxiosResponse<BackendResponse<SysUser>>> => {
    return apiClient.get(`${BASE_PATH}/${id}`);
  },

  // 获取当前用户个人资料
  profile: (): Promise<AxiosResponse<BackendResponse<UserProfileResponse>>> => {
    return apiClient.get(`${BASE_PATH}/profile`);
  },

  // 创建用户
  create: (data: SysUserCreate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(BASE_PATH, data);
  },

  // 更新用户 - body 包含 userId
  update: (data: SysUserUpdate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(BASE_PATH, data);
  },

  // 更新用户状态
  updateStatus: (userId: number, status: string): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(`${BASE_PATH}/status`, { userId, status });
  },

  // 重置密码
  resetPassword: (userId: number, newPassword: string): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(`${BASE_PATH}/reset-password`, { userId, newPassword });
  },

  // 删除用户 - 单个 id 在 URL 中
  delete: (id: number): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${BASE_PATH}/${id}`);
  },
};