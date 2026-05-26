/**
 * 节流工具函数
 * 用于限制函数调用频率，防止按钮重复点击
 */

// 存储每个 key 的上次调用时间
const lastCallTimes: Record<string, number> = {};

/**
 * 节流调用函数
 * @param key 唯一标识符，用于区分不同的节流
 * @param fn 要执行的函数
 * @param interval 间隔时间（毫秒），默认 1000ms
 * @returns 是否执行成功（false 表示被节流）
 */
export function throttleCall<T extends (...args: any[]) => any>(
  key: string,
  fn: T,
  interval: number = 1000
): boolean {
  const now = Date.now();
  const lastCall = lastCallTimes[key] || 0;

  if (now - lastCall >= interval) {
    lastCallTimes[key] = now;
    fn();
    return true;
  }

  return false;
}

/**
 * 创建节流包装函数
 * @param fn 要包装的函数
 * @param interval 间隔时间（毫秒），默认 1000ms
 * @returns 节流后的函数
 */
export function createThrottle<T extends (...args: any[]) => any>(
  fn: T,
  interval: number = 1000
): T {
  let lastCall = 0;

  return ((...args: Parameters<T>) => {
    const now = Date.now();

    if (now - lastCall >= interval) {
      lastCall = now;
      return fn(...args);
    }

    return undefined;
  }) as T;
}

/**
 * React Hook: 使用节流函数
 * @param fn 要节流的函数
 * @param interval 间隔时间（毫秒），默认 1000ms
 * @returns 节流后的函数
 */
export function useThrottle<T extends (...args: any[]) => any>(
  fn: T,
  interval: number = 1000
): T {
  const lastCallRef = React.useRef(0);

  return React.useCallback((...args: Parameters<T>) => {
    const now = Date.now();

    if (now - lastCallRef.current >= interval) {
      lastCallRef.current = now;
      return fn(...args);
    }

    return undefined;
  }, [fn, interval]) as T;
}

import React from 'react';