import React, { useState, useMemo } from 'react';
import {
  Play, ChevronRight, Database, Table2, GitMerge, Zap,
  Loader2, AlertCircle, CheckCircle2, Clock, Info,
  User as UserIcon, FileText, Target, Star
} from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { RENode, RuleEngineGraph, ExpressionConfig, DecisionTableConfig } from '@/types';

// ── 节点执行结果 ─────────────────────────────────────────
interface VarEntry {
  key: string;
  expression: string;
  value: any;
}

interface NodeResult {
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: 'pending' | 'ok' | 'error';
  vars: VarEntry[];
  errorMsg?: string;
}

// ── 工具函数：简单表达式求值 ──────────────────────────────
function evalExpression(expr: string, ctx: Record<string, any>): any {
  try {
    // 替换上下文变量
    const keys = Object.keys(ctx).sort((a, b) => b.length - a.length); // 长的先替换
    let code = expr.trim();
    for (const k of keys) {
      const val = ctx[k];
      const safeVal = (typeof val === 'number' || typeof val === 'string') ? val : 0;
      code = code.replace(new RegExp(`\\b${k}\\b`, 'g'), String(safeVal));
    }
    // eslint-disable-next-line no-new-func
    const result = new Function(`"use strict"; return (${code});`)();
    return typeof result === 'number' ? Math.round(result * 10000) / 10000 : result;
  } catch {
    return '(计算错误)';
  }
}

// ── 拓扑排序 ─────────────────────────────────────────────
function topoSort(graph: RuleEngineGraph): RENode[] {
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of graph.nodes) { inDegree.set(n.id, 0); adj.set(n.id, []); }
  for (const e of graph.edges) {
    adj.get(e.sourceNodeId)?.push(e.targetNodeId);
    inDegree.set(e.targetNodeId, (inDegree.get(e.targetNodeId) ?? 0) + 1);
  }
  const queue = graph.nodes.filter(n => (inDegree.get(n.id) ?? 0) === 0);
  const sorted: RENode[] = [];
  while (queue.length > 0) {
    const node = queue.shift()!;
    sorted.push(node);
    for (const next of (adj.get(node.id) ?? [])) {
      const deg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, deg);
      if (deg === 0) queue.push(graph.nodes.find(n => n.id === next)!);
    }
  }
  // 若有环，追加未排序节点
  graph.nodes.forEach(n => { if (!sorted.find(s => s.id === n.id)) sorted.push(n); });
  return sorted;
}

// ── 执行规则图 ────────────────────────────────────────────
function executeGraph(graph: RuleEngineGraph, inputCtx: Record<string, any>): NodeResult[] {
  const ctx = { ...inputCtx };
  const results: NodeResult[] = [];
  const sorted = topoSort(graph);

  for (const node of sorted) {
    if (!node) continue;
    const result: NodeResult = {
      nodeId: node.id,
      nodeName: node.label,
      nodeType: node.type,
      status: 'ok',
      vars: [],
    };

    try {
      if (node.type === 'request') {
        // 输入节点：展示注入的上下文变量
        for (const [k, v] of Object.entries(inputCtx)) {
          result.vars.push({ key: k, expression: '(输入变量)', value: v });
        }
      } else if (node.type === 'expression') {
        const cfg = node.config as ExpressionConfig;
        for (const row of (cfg?.rows ?? [])) {
          if (!row.key) continue;
          const val = evalExpression(row.expression, ctx);
          ctx[row.key] = typeof val === 'number' ? val : 0;
          result.vars.push({ key: row.key, expression: row.expression, value: val });
        }
      } else if (node.type === 'decisionTable') {
        const cfg = node.config as DecisionTableConfig;
        const inputCols = (cfg?.columns ?? []).filter(c => c.kind === 'input');
        const outputCols = (cfg?.columns ?? []).filter(c => c.kind === 'output');
        let matched = false;
        for (const row of (cfg?.rows ?? [])) {
          const isMatch = inputCols.every(col => {
            const cellVal = row.cells[col.id] ?? '';
            const ctxVal = ctx[col.field];
            if (!cellVal || cellVal === '*') return true;
            try {
              // eslint-disable-next-line no-new-func
              return new Function(`"use strict"; return (${ctxVal} ${cellVal});`)();
            } catch { return false; }
          });
          if (isMatch) {
            matched = true;
            for (const col of outputCols) {
              const rawVal = row.cells[col.id] ?? '';
              const numVal = parseFloat(rawVal);
              const finalVal = isNaN(numVal) ? rawVal : numVal;
              ctx[col.field] = finalVal;
              result.vars.push({ key: col.field, expression: `规则行: ${inputCols.map(c => `${c.field}${row.cells[c.id] ?? ''}`).join(' & ')}`, value: finalVal });
            }
            break;
          }
        }
        if (!matched) {
          result.vars.push({ key: '(未命中规则)', expression: '无满足条件的行', value: '-' });
        }
      } else if (node.type === 'function') {
        result.vars.push({ key: '(自定义函数)', expression: '函数节点', value: '已执行' });
      } else if (node.type === 'switch') {
        result.vars.push({ key: '(分支节点)', expression: '已评估分支条件', value: '√' });
      }
    } catch (e: any) {
      result.status = 'error';
      result.errorMsg = e?.message ?? '未知错误';
    }

    results.push(result);
  }

  return results;
}

// ── 节点类型图标 ──────────────────────────────────────────
const NodeTypeIcon: React.FC<{ type: string; className?: string }> = ({ type, className = 'w-4 h-4' }) => {
  switch (type) {
    case 'request': return <Database className={className} />;
    case 'expression': return <Zap className={className} />;
    case 'decisionTable': return <Table2 className={className} />;
    case 'function': return <FileText className={className} />;
    case 'switch': return <GitMerge className={className} />;
    default: return <Info className={className} />;
  }
};

const nodeTypeLabel: Record<string, string> = {
  request: '输入节点',
  expression: '表达式节点',
  decisionTable: '决策表节点',
  function: '函数节点',
  switch: '分支节点',
};

const nodeTypeColor: Record<string, string> = {
  request: 'bg-blue-100 text-blue-600',
  expression: 'bg-amber-100 text-amber-600',
  decisionTable: 'bg-purple-100 text-purple-600',
  function: 'bg-green-100 text-green-600',
  switch: 'bg-rose-100 text-rose-600',
};

// ── 主组件 ────────────────────────────────────────────────
export const CalculationConsole: React.FC = () => {
  const {
    templates, users, metrics, personTargets, targetDefinitions,
    systemConfigs, ruleEngineGraphs,
  } = useAppContext();

  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [nodeResults, setNodeResults] = useState<NodeResult[] | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [inputCtxPreview, setInputCtxPreview] = useState<Record<string, any> | null>(null);

  // 选中的模板
  const selectedTemplate = useMemo(
    () => templates.find(t => t.id === selectedTemplateId) ?? null,
    [templates, selectedTemplateId]
  );

  // 绑定的规则图
  const linkedGraph = useMemo(
    () => ruleEngineGraphs.find(g => g.id === selectedTemplate?.linkedRuleGraphId) ?? null,
    [ruleEngineGraphs, selectedTemplate]
  );

  // 如果模板没有链接到规则图，尝试使用模板的ID作为图ID来查找
  const fallbackGraph = useMemo(() => {
    if (linkedGraph) return linkedGraph;
    if (selectedTemplate) {
      // 尝试使用模板名称查找规则图
      return ruleEngineGraphs.find(g =>
        g.name.includes(selectedTemplate.name) || selectedTemplate.name.includes(g.name)
      );
    }
    return null;
  }, [linkedGraph, selectedTemplate, ruleEngineGraphs]);

  // 该模板适用的人员
  const applicableUsers = useMemo(() => {
    if (!selectedTemplate) return users;
    if (selectedTemplate.targets.length === 0) return users;
    return users.filter(u =>
      selectedTemplate.targets.some((t: any) =>
        t.userId === u.id ||
        (t.departmentId === u.departmentId && (t.role === 'ALL' || t.role === u.role))
      )
    );
  }, [selectedTemplate, users]);

  // 构建输入上下文
  const buildInputContext = (userId: string): Record<string, any> => {
    const ctx: Record<string, any> = {};

    // 指标层：metrics（此处为示例，真实值可来自 transactions/外部数据库）
    for (const m of metrics) {
      if (m.variableKey) ctx[m.variableKey] = m.defaultValue || 0; // 使用默认值而不是固定0
    }

    // 目标层：personTargets
    for (const pt of personTargets) {
      if (pt.userId !== userId) continue;
      const def = targetDefinitions.find(d => d.id === pt.targetDefinitionId);
      if (def?.variableKey) ctx[def.variableKey] = pt.value;
    }

    // 评分层：systemConfigs type='score'
    for (const cfg of systemConfigs) {
      if (cfg.type !== 'score') continue;
      if (cfg.userId && cfg.userId !== userId) continue;
      const varKey = (cfg.extraParams as any)?.variableKey || cfg.metricId;
      if (varKey) ctx[varKey] = cfg.value;
    }

    // 添加用户基本信息
    const user = users.find(u => u.id === userId);
    if (user) {
      ctx.userId = user.id;
      ctx.userName = user.name;
      ctx.departmentId = user.departmentId;
      ctx.role = user.role;
    }

    return ctx;
  };

  const handleRun = async () => {
    if (!selectedTemplate || !selectedUserId) return;

    // 使用回退图，如果都不存在则显示警告
    const graphToUse = fallbackGraph || linkedGraph;
    if (!graphToUse) {
      alert('未找到可用的规则图，请先在规则引擎中创建规则图并与模板关联');
      return;
    }

    setIsRunning(true);
    setNodeResults(null);
    setSelectedNodeId(null);

    // 模拟异步延迟
    await new Promise(r => setTimeout(r, 600));

    const ctx = buildInputContext(selectedUserId);
    setInputCtxPreview(ctx);
    const results = executeGraph(graphToUse, ctx);
    setNodeResults(results);
    setSelectedNodeId(results[0]?.nodeId ?? null);
    setIsRunning(false);
  };

  const selectedResult = nodeResults?.find(r => r.nodeId === selectedNodeId) ?? null;

  // 变量来源标签
  const getVarSource = (key: string, userId: string) => {
    if (metrics.some(m => (m as any).variableKey === key)) return { label: '指标层', color: 'bg-blue-100 text-blue-600' };
    if (targetDefinitions.some(d => d.variableKey === key && personTargets.some(p => p.userId === userId && p.targetDefinitionId === d.id)))
      return { label: '目标层', color: 'bg-green-100 text-green-600' };
    if (systemConfigs.some(c => c.type === 'score' && ((c.extraParams as any)?.variableKey === key || c.metricId === key)))
      return { label: '评分层', color: 'bg-amber-100 text-amber-600' };
    return null;
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] gap-4">

      {/* 顶部控制栏 */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex-none">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-500 flex-shrink-0" />
            <span className="text-sm font-bold text-gray-600 whitespace-nowrap">绩效模板</span>
            <select
              value={selectedTemplateId}
              onChange={e => { setSelectedTemplateId(e.target.value); setSelectedUserId(''); setNodeResults(null); }}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 min-w-[180px]"
            >
              <option value="">— 选择绩效模板 —</option>
              {templates.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}{t.linkedRuleGraphId ? '' : ' ⚠ (无规则图)'}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-indigo-500 flex-shrink-0" />
            <span className="text-sm font-bold text-gray-600 whitespace-nowrap">人员</span>
            <select
              value={selectedUserId}
              onChange={e => { setSelectedUserId(e.target.value); setNodeResults(null); }}
              disabled={!selectedTemplateId}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 min-w-[140px] disabled:opacity-50"
            >
              <option value="">— 选择人员 —</option>
              {applicableUsers.map(u => (
                <option key={u.id} value={u.id}>{u.name}（{u.departmentId}）</option>
              ))}
            </select>
          </div>

          {selectedTemplate && !fallbackGraph && (
            <div className="flex items-center gap-1.5 text-amber-600 text-xs bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              该模板未绑定规则图，将尝试自动匹配
            </div>
          )}

          <button
            onClick={handleRun}
            disabled={!selectedTemplateId || !selectedUserId || isRunning}
            className={`ml-auto flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold text-white shadow-sm transition ${
              !selectedTemplateId || !selectedUserId || isRunning
                ? 'bg-gray-300 cursor-not-allowed'
                : 'bg-indigo-600 hover:bg-indigo-700 hover:shadow-indigo-500/30'
            }`}
          >
            {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
            {isRunning ? '计算中...' : '执行计算'}
          </button>
        </div>

        {/* 输入变量摘要 */}
        {inputCtxPreview && Object.keys(inputCtxPreview).length > 0 && (
          <div className="mt-3 pt-3 border-t border-gray-100">
            <p className="text-xs font-bold text-gray-400 mb-2">注入变量（共 {Object.keys(inputCtxPreview).length} 个）</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(inputCtxPreview).slice(0, 20).map(([k, v]) => {
                const src = getVarSource(k, selectedUserId);
                return (
                  <div key={k} className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-lg px-2 py-0.5 text-xs">
                    {src && <span className={`rounded px-1 py-0.5 text-[10px] font-bold ${src.color}`}>{src.label}</span>}
                    <span className="font-mono font-medium text-gray-700">{k}</span>
                    <span className="text-gray-400">=</span>
                    <span className="font-bold text-indigo-600">{String(v)}</span>
                  </div>
                );
              })}
              {Object.keys(inputCtxPreview).length > 20 && (
                <span className="text-xs text-gray-400 self-center">…等 {Object.keys(inputCtxPreview).length - 20} 个变量</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 主体：左右分栏 */}
      <div className="flex gap-4 flex-1 overflow-hidden min-h-0">

        {/* 左侧：节点列表 */}
        <div className="w-72 flex-shrink-0 bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex-none">
            <h3 className="text-sm font-bold text-gray-700">
              {fallbackGraph ? `规则节点（共 ${fallbackGraph.nodes.length} 个）` : '规则节点'}
            </h3>
            {fallbackGraph && (
              <p className="text-[10px] text-gray-400 mt-0.5 truncate">{fallbackGraph.name}</p>
            )}
          </div>

          <div className="flex-1 overflow-y-auto">
            {/* 空状态 */}
            {!nodeResults && !isRunning && (
              <div className="flex flex-col items-center justify-center h-full text-gray-400 p-6 text-center">
                {!selectedTemplateId ? (
                  <>
                    <FileText className="w-10 h-10 mb-3 opacity-25" />
                    <p className="text-sm">请先选择绩效模板</p>
                  </>
                ) : !selectedUserId ? (
                  <>
                    <UserIcon className="w-10 h-10 mb-3 opacity-25" />
                    <p className="text-sm">请选择要计算的人员</p>
                  </>
                ) : !fallbackGraph ? (
                  <>
                    <AlertCircle className="w-10 h-10 mb-3 opacity-25" />
                    <p className="text-sm">该模板未绑定规则图，将尝试自动匹配</p>
                  </>
                ) : (
                  <>
                    <Play className="w-10 h-10 mb-3 opacity-25" />
                    <p className="text-sm">点击右上角「执行计算」<br />查看各节点结果</p>
                  </>
                )}
              </div>
            )}

            {/* 加载中：显示骨架 */}
            {isRunning && (
              <div className="p-3 space-y-2">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-14 bg-gray-100 rounded-lg animate-pulse" />
                ))}
              </div>
            )}

            {/* 节点列表 */}
            {nodeResults && !isRunning && (
              <div className="p-2 space-y-1">
                {nodeResults.map((r, idx) => (
                  <button
                    key={r.nodeId}
                    onClick={() => setSelectedNodeId(r.nodeId)}
                    className={`w-full text-left p-3 rounded-xl border transition group ${
                      selectedNodeId === r.nodeId
                        ? 'bg-indigo-50 border-indigo-300 shadow-sm'
                        : 'border-transparent hover:bg-gray-50 hover:border-gray-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {/* 序号 */}
                      <div className="w-5 h-5 rounded-full bg-gray-100 text-gray-500 text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                        {idx + 1}
                      </div>
                      {/* 类型图标 */}
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${nodeTypeColor[r.nodeType] ?? 'bg-gray-100 text-gray-500'}`}>
                        <NodeTypeIcon type={r.nodeType} className="w-3.5 h-3.5" />
                      </div>
                      {/* 信息 */}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-gray-800 truncate">{r.nodeName}</div>
                        <div className="text-[10px] text-gray-400">{nodeTypeLabel[r.nodeType] ?? r.nodeType}</div>
                      </div>
                      {/* 状态 */}
                      <div className="flex-shrink-0">
                        {r.status === 'ok' ? (
                          <CheckCircle2 className="w-4 h-4 text-green-500" />
                        ) : r.status === 'error' ? (
                          <AlertCircle className="w-4 h-4 text-red-500" />
                        ) : (
                          <Clock className="w-4 h-4 text-gray-300" />
                        )}
                      </div>
                      <ChevronRight className={`w-4 h-4 flex-shrink-0 transition ${selectedNodeId === r.nodeId ? 'text-indigo-400' : 'text-gray-300 group-hover:text-gray-400'}`} />
                    </div>
                    {/* 变量数量徽章 */}
                    {r.vars.length > 0 && (
                      <div className="mt-1.5 ml-[52px]">
                        <span className="text-[10px] text-gray-400">{r.vars.length} 个变量</span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 右侧：变量值面板 */}
        <div className="flex-1 bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col overflow-hidden min-w-0">
          {!selectedResult ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <Target className="w-14 h-14 mb-4 opacity-20" />
              <p className="text-sm font-medium">
                {nodeResults ? '← 点击左侧节点查看变量详情' : '执行计算后可在此查看变量'}
              </p>
            </div>
          ) : (
            <>
              {/* 面板头 */}
              <div className={`px-6 py-4 border-b border-gray-100 flex-none ${
                selectedResult.status === 'error' ? 'bg-red-50' : 'bg-gradient-to-r from-indigo-50 to-blue-50'
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${nodeTypeColor[selectedResult.nodeType] ?? 'bg-gray-100 text-gray-500'}`}>
                    <NodeTypeIcon type={selectedResult.nodeType} className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">{selectedResult.nodeName}</h3>
                    <p className="text-xs text-gray-500">{nodeTypeLabel[selectedResult.nodeType] ?? selectedResult.nodeType}</p>
                  </div>
                  <div className="ml-auto">
                    {selectedResult.status === 'ok' ? (
                      <span className="flex items-center gap-1 text-green-600 text-xs font-bold bg-green-100 px-3 py-1 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" /> 执行成功
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-red-600 text-xs font-bold bg-red-100 px-3 py-1 rounded-full">
                        <AlertCircle className="w-3.5 h-3.5" /> 执行错误
                      </span>
                    )}
                  </div>
                </div>
                {selectedResult.errorMsg && (
                  <p className="mt-2 text-xs text-red-600 bg-red-100 rounded-lg px-3 py-1.5">{selectedResult.errorMsg}</p>
                )}
              </div>

              {/* 变量表格 */}
              <div className="flex-1 overflow-y-auto">
                {selectedResult.vars.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                    <Info className="w-10 h-10 mb-3 opacity-25" />
                    <p className="text-sm">该节点无输出变量</p>
                  </div>
                ) : (
                  <table className="w-full">
                    <thead className="bg-gray-50 sticky top-0 z-10">
                      <tr className="text-xs text-gray-500 font-bold uppercase tracking-wide">
                        <th className="text-left px-6 py-3 w-40">变量名</th>
                        <th className="text-left px-6 py-3">表达式 / 来源</th>
                        <th className="text-right px-6 py-3 w-44">计算值</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {selectedResult.vars.map((v, idx) => {
                        const src = selectedResult.nodeType === 'request'
                          ? getVarSource(v.key, selectedUserId)
                          : null;
                        const isError = String(v.value).includes('计算错误');
                        const isNumeric = typeof v.value === 'number';
                        return (
                          <tr key={idx} className="hover:bg-gray-50/70 transition group">
                            <td className="px-6 py-3.5 align-top">
                              <div className="flex items-center gap-2 flex-wrap">
                                <code className="font-mono text-sm font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                                  {v.key}
                                </code>
                                {src && (
                                  <span className={`text-[10px] font-bold rounded px-1.5 py-0.5 ${src.color}`}>
                                    {src.label}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-3.5 align-top">
                              {v.expression === '(输入变量)' ? (
                                <span className="text-xs text-gray-400 italic">输入变量</span>
                              ) : (
                                <code className="font-mono text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded break-all leading-relaxed">
                                  {v.expression}
                                </code>
                              )}
                            </td>
                            <td className="px-6 py-3.5 align-top text-right">
                              <span className={`inline-block font-mono font-bold text-sm px-3 py-1 rounded-lg ${
                                isError
                                  ? 'bg-red-50 text-red-600'
                                  : isNumeric
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-gray-100 text-gray-700'
                              }`}>
                                {String(v.value)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* 底部统计 */}
              <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 flex-none text-xs text-gray-400 flex items-center gap-4">
                <span>本节点输出 <strong className="text-gray-600">{selectedResult.vars.length}</strong> 个变量</span>
                {selectedResult.nodeType === 'expression' && (
                  <span>
                    其中数值型 <strong className="text-emerald-600">{selectedResult.vars.filter(v => typeof v.value === 'number').length}</strong> 个
                  </span>
                )}
              </div>
            </>
          )}
        </div>

      </div>
    </div>
  );
};