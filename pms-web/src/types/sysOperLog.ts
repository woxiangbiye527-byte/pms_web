// 操作日志类型定义

export interface SysOperLog {
  id: number;
  title: string;         // 模块标题
  businessType: string;  // 业务类型（API返回文本如"其他"、"新增"等，或空字符串）
  method: string;        // 方法名称
  requestMethod: string; // 请求方式
  operatorType: number;  // 操作类别
  operName: string;      // 操作人员
  deptName: string;      // 部门名称
  operUrl: string;       // 请求URL
  operIp: string;        // 主机地址
  operLocation: string;  // 操作地点
  operParam: string;     // 请求参数
  jsonResult: string;    // 返回参数
  status: string;        // 操作状态（"2"=成功, "1"=失败）
  errorMsg: string;      // 错误消息
  operTime: string;      // 操作时间
  latencyTime: string;   // 消耗时间（格式如 "44.368709ms")
  createdAt: string;
  updatedAt: string;
}

export interface SysOperLogQuery {
  page: number;
  page_size: number;  // API使用page_size
  title?: string;
  operName?: string;
  businessType?: number;
  status?: string;  // "2"=成功, "1"=失败
  operTimeBegin?: string;
  operTimeEnd?: string;
}

// 业务类型选项
export const BUSINESS_TYPE_OPTIONS = [
  { value: 0, label: '其它' },
  { value: 1, label: '新增' },
  { value: 2, label: '修改' },
  { value: 3, label: '删除' },
];