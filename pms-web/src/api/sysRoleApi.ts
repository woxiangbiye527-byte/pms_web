import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { SysRole, SysRoleCreate, SysRoleUpdate, SysRoleQuery } from '@/types/sysRole';
import type { SysMenu } from '@/types/sysMenu';
import type { SysDept } from '@/types/sysDept';

interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

interface RoleListResponse {
  items: SysRole[];
  total: number;
  page: number;
  pageSize: number;
}

const BASE_PATH = '/sys-role';

export const sysRoleApi = {
  // 分页获取角色列表
  list: (query: SysRoleQuery): Promise<AxiosResponse<BackendResponse<RoleListResponse>>> => {
    return apiClient.get(`${BASE_PATH}/list`, { params: query });
  },

  // 获取所有角色（不分页）
  all: (): Promise<AxiosResponse<BackendResponse<SysRole[]>>> => {
    return apiClient.get(`${BASE_PATH}/all`);
  },

  // 获取角色详情（含menuIds）
  get: (id: number): Promise<AxiosResponse<BackendResponse<SysRole>>> => {
    return apiClient.get(`${BASE_PATH}/${id}`);
  },

  // 创建角色
  create: (data: SysRoleCreate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(BASE_PATH, data);
  },

  // 更新角色 - body 包含 roleId
  update: (data: SysRoleUpdate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(BASE_PATH, data);
  },

  // 删除角色
  delete: (id: number): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${BASE_PATH}/${id}`);
  },

  // 分配菜单权限
  assignMenus: (roleId: number, menuIds: number[]): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(`${BASE_PATH}/assign-menus`, { roleId, menuIds });
  },

  // 分配部门权限
  assignDepts: (roleId: number, deptIds: number[]): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(`${BASE_PATH}/assign-depts`, { roleId, deptIds });
  },

  // 获取菜单树（用于分配权限）
  menuTree: (): Promise<AxiosResponse<BackendResponse<SysMenu[]>>> => {
    return apiClient.get('/sys-menu/tree');
  },

  // 获取部门树（用于分配权限）
  deptTree: (): Promise<AxiosResponse<BackendResponse<SysDept[]>>> => {
    return apiClient.get('/sys-dept/tree');
  },
};