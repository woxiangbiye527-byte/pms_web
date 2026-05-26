import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';

let isConfigured = false;

/**
 * 配置 Monaco Editor 使用本地包而非 CDN
 * 修复 Windows 上的加载问题
 * 只在需要时调用一次
 */
export function setupMonaco() {
  if (isConfigured) return;

  // @ts-ignore
  self.MonacoEnvironment = {
    getWorker(_: any, label: string) {
      if (label === 'json') {
        return new jsonWorker();
      }
      return new editorWorker();
    }
  };

  loader.config({ monaco });
  isConfigured = true;
}