import path from 'path';
import fs from 'fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const dataPath = path.resolve(__dirname, 'pms_data.json');

  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
      // 配置代理解决 CORS 问题
      proxy: {
        '/api': {
          target: 'http://localhost:8090',
          changeOrigin: true,
          secure: false,
          // 排除 /api/data 路径，该路径由本地中间件处理
          bypass: (req) => {
            if (req.url === '/api/data' || req.url?.startsWith('/api/data?')) {
              return req.url;
            }
            return null;
          },
        },
      },
      configureServer: (server) => {
        // 为 .wasm 文件设置正确的 MIME 类型
        server.middlewares.use((req, res, next) => {
          if (req.url?.endsWith('.wasm')) {
            res.setHeader('Content-Type', 'application/wasm');
          }
          next();
        });

        // 本地数据管理接口
        server.middlewares.use('/api/data', async (req, res, next) => {
          if (req.method === 'GET') {
            try {
              const data = fs.readFileSync(dataPath, 'utf-8');
              res.setHeader('Content-Type', 'application/json');
              res.end(data);
            } catch (e) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: 'Failed to read data' }));
            }
          } else if (req.method === 'POST') {
            let body = '';
            req.on('data', chunk => { body += chunk; });
            req.on('end', () => {
              try {
                fs.writeFileSync(dataPath, body, 'utf-8');
                res.statusCode = 200;
                res.end(JSON.stringify({ success: true }));
              } catch (e) {
                res.statusCode = 500;
                res.end(JSON.stringify({ error: 'Failed to save data' }));
              }
            });
          } else {
            next();
          }
        });
      }
    },
    // 依赖预优化配置
    optimizeDeps: {
      include: ['node-forge'],
    },
    plugins: [react()],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      }
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            // React 生态
            'react-vendor': ['react', 'react-dom'],
            // Ant Design UI 库
            'antd': ['antd', '@ant-design/icons'],
            // 图表库
            'recharts': ['recharts', 'd3-shape', 'd3-scale', 'd3-array'],
            // 图标库
            'lucide': ['lucide-react'],
            // 工具库
            'utils': ['axios', 'idb-keyval', 'xlsx'],
            // Monaco Editor (按需加载，但单独分包)
            'monaco-editor': ['monaco-editor', '@monaco-editor/react'],
            // JDM 规则引擎编辑器
            'jdm-editor': ['@gorules/jdm-editor'],
          }
        }
      },
      chunkSizeWarningLimit: 1000,
    },
    // 禁用模块预加载，实现真正的懒加载
    // 大型库（Monaco、JDM Editor）只在访问相关页面时才加载
    modulePreload: false,
  };
});
