import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { SysMenu, SysMenuCreate, SysMenuUpdate, SysMenuQuery } from '@/types/sysMenu';

interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

const BASE_PATH = '/sys-menu';

export const sysMenuApi = {
  // 获取菜单列表（平铺）
  list: (query?: SysMenuQuery): Promise<AxiosResponse<BackendResponse<SysMenu[]>>> => {
    return apiClient.get(`${BASE_PATH}/list`, { params: query });
  },

  // 获取菜单树（树形结构，含children）
  tree: (): Promise<AxiosResponse<BackendResponse<SysMenu[]>>> => {
    return apiClient.get(`${BASE_PATH}/tree`);
  },

  // 获取当前用户的菜单树
  userMenus: (): Promise<AxiosResponse<BackendResponse<SysMenu[]>>> => {
    return apiClient.get(`${BASE_PATH}/user-menus`);
  },

  // 获取当前用户的权限标识列表
  userPermissions: (): Promise<AxiosResponse<BackendResponse<string[]>>> => {
    return apiClient.get(`${BASE_PATH}/user-permissions`);
  },

  // 根据ID获取菜单详情
  get: (id: number): Promise<AxiosResponse<BackendResponse<SysMenu>>> => {
    return apiClient.get(`${BASE_PATH}/${id}`);
  },

  // 创建菜单
  create: (data: SysMenuCreate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(BASE_PATH, data);
  },

  // 更新菜单 - body 包含 menuId
  update: (data: SysMenuUpdate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(BASE_PATH, data);
  },

  // 删除菜单
  delete: (id: number): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${BASE_PATH}/${id}`);
  },
};