/// <reference types="vite/client" />
import axios from 'axios'
import { message } from 'antd'
import { mockAdapter } from './mockBackend'

// 创建统一的 axios 实例
const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8090/api',
  timeout: 30000,
})

// Local demo mode keeps the frontend fully usable without a backend.
// Set VITE_USE_MOCK_API=false when reconnecting the real API.
if (import.meta.env.VITE_USE_MOCK_API !== 'false') {
  apiClient.defaults.adapter = mockAdapter
}

// 请求拦截器
apiClient.interceptors.request.use(
  (config) => {
    config.headers['Content-Type'] = 'application/json'
    // 禁用缓存，确保每次请求都获取最新数据
    config.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate'
    config.headers['Pragma'] = 'no-cache'
    config.headers['Expires'] = '0'

    // 添加 Authorization header
    const token = localStorage.getItem('token')
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`
    }

    // 添加时间戳防止浏览器缓存 GET 请求
    if (config.method === 'get' || config.method === 'GET') {
      config.params = {
        ...config.params,
        _t: Date.now()
      }
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// 响应拦截器
apiClient.interceptors.response.use(
  (response) => {
    return response
  },
  (error) => {
    // 前端演示模式：静默处理所有 API 错误，不弹出提示
    console.warn('API Error (silent):', error?.response?.status, error?.message)
    return Promise.reject(error)
  }
)

export default apiClient
