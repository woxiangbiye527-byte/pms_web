import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { SysConfig, SysConfigCreate, SysConfigUpdate, SysConfigQuery } from '@/types/sysConfig';

interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

const BASE_PATH = '/sys-config';

export const sysConfigApi = {
  // 获取所有配置列表
  all: (): Promise<AxiosResponse<BackendResponse<SysConfig[]>>> => {
    return apiClient.get(`${BASE_PATH}/all`);
  },

  // 根据ID获取配置详情
  get: (id: number): Promise<AxiosResponse<BackendResponse<SysConfig>>> => {
    return apiClient.get(`${BASE_PATH}/${id}`);
  },

  // 根据Key获取配置
  getByKey: (key: string): Promise<AxiosResponse<BackendResponse<SysConfig>>> => {
    return apiClient.get(`${BASE_PATH}/key/${key}`);
  },

  // 创建配置
  create: (data: SysConfigCreate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(BASE_PATH, data);
  },

  // 更新配置
  update: (data: SysConfigUpdate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(BASE_PATH, data);
  },

  // 删除配置
  delete: (id: number): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${BASE_PATH}/${id}`);
  },
};