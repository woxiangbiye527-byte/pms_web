import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { SysDept, SysDeptCreate, SysDeptUpdate, SysDeptQuery } from '@/types/sysDept';

interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

const BASE_PATH = '/sys-dept';

export const sysDeptApi = {
  // 获取部门列表（平铺）
  list: (query?: SysDeptQuery): Promise<AxiosResponse<BackendResponse<SysDept[]>>> => {
    return apiClient.get(`${BASE_PATH}/list`, { params: query });
  },

  // 获取部门树（树形结构，含children）
  tree: (): Promise<AxiosResponse<BackendResponse<SysDept[]>>> => {
    return apiClient.get(`${BASE_PATH}/tree`);
  },

  // 根据ID获取部门详情
  get: (id: number): Promise<AxiosResponse<BackendResponse<SysDept>>> => {
    return apiClient.get(`${BASE_PATH}/${id}`);
  },

  // 创建部门
  create: (data: SysDeptCreate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(BASE_PATH, data);
  },

  // 更新部门 - body 包含 deptId
  update: (data: SysDeptUpdate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(BASE_PATH, data);
  },

  // 删除部门
  delete: (id: number): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${BASE_PATH}/${id}`);
  },
};