import React from 'react';
import { PRODUCTS } from '@/constants';
const SCHEME_RULES: any[] = [];
import { Save, Plus } from 'lucide-react';

export const SettingsView: React.FC = () => {
  return (
    <div className="space-y-8">

      {/* Rule Configuration (L2) */}
      <section>
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">考核方案 (L2规则)</h2>
            <p className="text-sm text-gray-500">定义指标如何映射到角色以及具体的计算公式。</p>
          </div>
          <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition">
            <Plus className="w-4 h-4" /> 添加规则
          </button>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 border-b border-gray-200 font-medium text-gray-500">
              <tr>
                <th className="px-6 py-3">角色</th>
                <th className="px-6 py-3">指标</th>
                <th className="px-6 py-3 text-center">权重</th>
                <th className="px-6 py-3">计算公式</th>
                <th className="px-6 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {SCHEME_RULES.map((rule) => (
                <tr key={rule.id} className="hover:bg-gray-50 transition">
                  <td className="px-6 py-4 font-medium text-gray-900">{rule.roleId}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                      {rule.metricName}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center text-gray-600">{rule.weight}%</td>
                  <td className="px-6 py-4">
                    <code className="bg-gray-100 text-gray-800 px-2 py-1 rounded text-xs font-mono border border-gray-200 block w-max max-w-xs truncate" title={rule.formula}>
                      {rule.formula}
                    </code>
                    {rule.isComplex && (
                      <span className="text-[10px] text-amber-600 font-semibold mt-1 block">⚠️ 多阶段计算</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button className="text-indigo-600 hover:text-indigo-900 font-medium text-xs">编辑</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Product Configuration */}
      <section>
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">单品与提成配置</h2>
            <p className="text-sm text-gray-500">管理SKU类型(A/B)、底价及件装量。</p>
          </div>
          <button className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition">
            <Save className="w-4 h-4" /> 保存更改
          </button>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 border-b border-gray-200 font-medium text-gray-500">
              <tr>
                <th className="px-6 py-3">SKU</th>
                <th className="px-6 py-3">商品名称</th>
                <th className="px-6 py-3">类型</th>
                <th className="px-6 py-3 text-right">底价 (元)</th>
                <th className="px-6 py-3 text-right">件装量</th>
                <th className="px-6 py-3 text-right">提成点 (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {PRODUCTS.map((prod) => (
                <tr key={prod.sku} className="hover:bg-gray-50 transition">
                  <td className="px-6 py-4 font-mono text-gray-500">{prod.sku}</td>
                  <td className="px-6 py-4 font-medium text-gray-900">{prod.name}</td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${prod.type === 'A' ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-800'
                      }`}>
                      {prod.type} 类
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">¥{prod.minPrice.toFixed(2)}</td>
                  <td className="px-6 py-4 text-right">{prod.packSize}</td>
                  <td className="px-6 py-4 text-right">{prod.commissionRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};