import apiClient from './client';
import type { AxiosResponse } from 'axios';

// 后端统一响应格式
interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

// 企微用户信息
export interface QywxUser {
  id: number;              // 记录ID
  name: string;            // 姓名
  account: string;         // 账号
  deptId: number;          // 部门ID
  deptName: string;        // 部门名称
  postId: number;          // 岗位ID
  postName: string;        // 岗位名称
  mobile: string;          // 手机号
  gender: string;          // 性别
  corpEmail: string;       // 企业邮箱
}

// 企微用户列表查询参数
export interface QywxUserQuery {
  name?: string;           // 姓名模糊匹配
  deptId?: number;         // 部门ID
  postId?: number;         // 岗位ID
  page?: number;           // 页码，默认1
  pageSize?: number;       // 每页数量，默认20，最大100
}

// 企微用户列表响应
export interface QywxUserListResponse {
  items: QywxUser[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * 查询企微用户列表
 */
export const getQywxUsers = async (
  params: QywxUserQuery = {}
): Promise<AxiosResponse<BackendResponse<QywxUserListResponse>>> => {
  return apiClient.get('/staff-wechat/list', { params });
};