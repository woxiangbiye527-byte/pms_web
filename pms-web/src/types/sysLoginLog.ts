// 登录日志类型定义

export interface SysLoginLog {
  id: number;
  username: string;      // 用户账号
  status: string;        // 登录状态（1登录成功 2退出成功 3登录失败）
  ipaddr: string;        // 登录IP地址
  loginLocation: string; // 登录地点
  browser: string;       // 浏览器类型
  os: string;            // 操作系统
  platform: string;      // 平台
  loginTime: string;     // 登录时间
  remark: string;        // 备注（User-Agent）
  msg: string;           // 提示消息
  createdAt: string;
  updatedAt: string;
  createBy: number;
  updateBy: number;
}

export interface SysLoginLogQuery {
  page: number;
  pageSize: number;
  username?: string;
  ipaddr?: string;
  status?: string;
  loginTimeBegin?: string;
  loginTimeEnd?: string;
}

// 登录状态选项
export const LOGIN_STATUS_OPTIONS = [
  { value: '1', label: '登录成功' },
  { value: '2', label: '退出成功' },
  { value: '3', label: '登录失败' },
];