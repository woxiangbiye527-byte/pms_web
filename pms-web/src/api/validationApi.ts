import apiClient from './client';
import { AxiosResponse } from 'axios';

// ── 请求参数 ──
export interface ValidationRequest {
    year: number;
    month: number;
    templateId: number;
}

// ── 问题项类型 ──
export interface ValidationIssueItem {
    issueType: 'PENDING' | 'NOT_IMPORTED';
    issueLabel: string;
    // 评分申请模块
    scoreName?: string;
    // 目标配置模块
    targetName?: string;
    // 销售商品配置模块
    salesmanName?: string;
    productCode?: string;
    productName?: string;
}

// ── 模块警告 ──
export interface ValidationWarning {
    module: 'scoreConfig' | 'targetConfig' | 'salesProductConfig';
    title: string;
    items: ValidationIssueItem[];
}

// ── 响应数据 ──
export interface ValidationResponse {
    warnings: ValidationWarning[];
}

// ── 后端通用响应格式 ──
interface BackendResponse<T> {
    code: number;
    message: string;
    data: T;
}

/**
 * 校验数据是否可以进行绩效计算
 * @param params 校验参数
 * @returns 校验结果
 */
export const validateData = async (params: ValidationRequest): Promise<AxiosResponse<BackendResponse<ValidationResponse>>> => {
    return apiClient.post('/validation/data', params);
};

// ── 工具函数 ──

/**
 * 获取问题项的显示文本
 */
export const getIssueDisplayText = (item: ValidationIssueItem, module: string): string => {
    switch (module) {
        case 'scoreConfig':
            return item.scoreName || '';
        case 'targetConfig':
            return item.targetName || '';
        case 'salesProductConfig':
            return `${item.salesmanName || ''} - ${item.productName || ''} (${item.productCode || ''})`;
        default:
            return '';
    }
};

/**
 * 获取问题类型的标签样式
 */
export const getIssueTypeStyle = (issueType: string): { bg: string; text: string } => {
    switch (issueType) {
        case 'PENDING':
            return { bg: 'bg-amber-100', text: 'text-amber-700' };
        case 'NOT_IMPORTED':
            return { bg: 'bg-red-100', text: 'text-red-700' };
        default:
            return { bg: 'bg-gray-100', text: 'text-gray-700' };
    }
};