/**
 * RSA 加密工具
 * 使用 node-forge 库，支持 HTTP/HTTPS 环境
 * 填充方式：RSA-OAEP with SHA-256
 */

import * as forge from 'node-forge';
import { getPublicKey } from '@/api/authApi';

const { pki, md, util } = forge;

// RSA公钥缓存（内存中）
let cachedPublicKey: string | null = null;

/**
 * 将 PEM 格式公钥转换为 Forge 公钥对象
 */
const parsePEMPublicKey = (pem: string): pki.PublicKey => {
  // 清理 PEM 格式
  const pemContent = pem
    .replace(/-----BEGIN PUBLIC KEY-----/, '')
    .replace(/-----END PUBLIC KEY-----/, '')
    .replace(/\s/g, '');

  // Forge 需要完整的 PEM 格式
  const formattedPem = `-----BEGIN PUBLIC KEY-----\n${pemContent}\n-----END PUBLIC KEY-----`;

  return pki.publicKeyFromPem(formattedPem);
};

/**
 * 获取 RSA 公钥（带缓存）
 */
export const fetchRSAPublicKey = async (): Promise<string> => {
  if (cachedPublicKey) {
    return cachedPublicKey;
  }
  try {
    const response = await getPublicKey();
    if (response.data.code === 0) {
      cachedPublicKey = response.data.data.publicKey;
      return cachedPublicKey!;
    }
    throw new Error('获取公钥失败');
  } catch (error) {
    console.error('获取RSA公钥失败:', error);
    throw error;
  }
};

/**
 * 使用 RSA-OAEP SHA256 加密字符串
 * @param data 待加密的字符串
 * @returns Base64 编码的加密结果
 */
export const encryptWithRSA = async (data: string): Promise<string> => {
  const publicKeyPem = await fetchRSAPublicKey();

  if (!publicKeyPem.trim()) {
    return data;
  }

  try {
    // 解析公钥
    const publicKey = parsePEMPublicKey(publicKeyPem);

    // 使用 RSA-OAEP 加密
    const encrypted = publicKey.encrypt(data, 'RSA-OAEP', {
      md: md.sha256.create(),
      mgf1: {
        md: md.sha256.create(),
      },
    });

    // 转换为 Base64
    return util.encode64(encrypted);
  } catch (error) {
    console.error('RSA加密失败:', error);
    throw new Error('密码加密失败，请重试');
  }
};

/**
 * 清除公钥缓存（用于强制刷新公钥）
 */
export const clearPublicKeyCache = () => {
  cachedPublicKey = null;
};

export default {
  encryptWithRSA,
  fetchRSAPublicKey,
  clearPublicKeyCache,
};
