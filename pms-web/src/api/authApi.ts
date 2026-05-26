import apiClient from './client';
import type { AxiosResponse } from 'axios';

// 后端统一响应格式
interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

// 登录请求参数
export interface LoginRequest {
  username: string;
  password: string;
  captcha_id?: string;
  captcha?: string;
}

// 用户信息
export interface UserInfo {
  userId: number;
  username: string;
  nickName: string;
  avatar: string;
  phone: string;
  email: string;
  roleId: number;
  roleName: string;
  roleKey: string;
  deptId: number;
  deptName: string;
  postId: number;
  postName: string;
}

// 登录响应数据
export interface LoginResponse {
  token: string;
  user: UserInfo;
}

// 验证码响应数据
export interface CaptchaResponse {
  captcha_id: string;
  image: string;  // Base64 编码的图片
}

// RSA公钥响应数据
export interface PublicKeyResponse {
  publicKey: string;  // PEM格式的RSA公钥
}

/**
 * 获取RSA公钥
 */
export const getPublicKey = async (): Promise<AxiosResponse<BackendResponse<PublicKeyResponse>>> => {
  return apiClient.get('/auth/public-key');
};

/**
 * 获取图形验证码
 */
export const getCaptcha = async (): Promise<AxiosResponse<BackendResponse<CaptchaResponse>>> => {
  return apiClient.get('/auth/captcha');
};

/**
 * 验证验证码
 */
export const verifyCaptcha = async (
  captchaId: string,
  captcha: string
): Promise<AxiosResponse<BackendResponse<boolean>>> => {
  return apiClient.post('/auth/captcha/verify', {
    captcha_id: captchaId,
    captcha: captcha,
  });
};

/**
 * 用户登录
 */
export const login = async (
  data: LoginRequest
): Promise<AxiosResponse<BackendResponse<LoginResponse>>> => {
  return apiClient.post('/auth/login', data);
};

/**
 * 获取当前用户信息
 */
export const getCurrentUser = async (): Promise<AxiosResponse<BackendResponse<UserInfo>>> => {
  return apiClient.get('/auth/me');
};

/**
 * 退出登录
 */
export const logout = async (): Promise<AxiosResponse<BackendResponse<null>>> => {
  return apiClient.post('/auth/logout');
};

/**
 * 修改当前用户密码
 */
export const changePassword = async (
  oldPassword: string,
  newPassword: string
): Promise<AxiosResponse<BackendResponse<null>>> => {
  return apiClient.put('/auth/password', {
    oldPassword,
    newPassword,
  });
};