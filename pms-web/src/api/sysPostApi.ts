import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { SysPost, SysPostCreate, SysPostUpdate } from '@/types/sysPost';

interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

const BASE_PATH = '/sys-post';

export const sysPostApi = {
  // 获取所有岗位列表
  all: (): Promise<AxiosResponse<BackendResponse<SysPost[]>>> => {
    return apiClient.get(`${BASE_PATH}/all`);
  },

  // 根据ID获取岗位详情
  get: (id: number): Promise<AxiosResponse<BackendResponse<SysPost>>> => {
    return apiClient.get(`${BASE_PATH}/${id}`);
  },

  // 创建岗位
  create: (data: SysPostCreate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(BASE_PATH, data);
  },

  // 更新岗位 - body 包含 postId
  update: (data: SysPostUpdate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(BASE_PATH, data);
  },

  // 删除岗位 - 单个 id 在 URL 中
  delete: (id: number): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${BASE_PATH}/${id}`);
  },
};