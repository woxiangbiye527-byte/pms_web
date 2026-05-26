import React, { useEffect, useMemo, useState } from 'react';
import { X, Copy, CheckCircle2, AlertCircle } from 'lucide-react';
import type { CopyMetricsToPeriodRequest, CopyMetricsToPeriodResponse } from '@/api/metricApi';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  targetMonth: string; // YYYY-MM（页面当前指标月份作为目标）
  sourceDepartment: string; // A：源部门固定为当前页面部门
  departments: string[]; // staff 中存在的部门（用于目标部门多选）
  categories: string[]; // metricCategories
  onCopy: (req: CopyMetricsToPeriodRequest) => Promise<CopyMetricsToPeriodResponse>;
};

const parseYearMonth = (ym: string): { year: number; month: number } | null => {
  const v = ym?.trim();
  if (!v) return null;
  const parts = v.split('-');
  if (parts.length < 2) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return null;
  return { year: y, month: m };
};

const shiftMonth = (year: number, month: number, delta: number) => {
  const total = year * 12 + (month - 1) + delta;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return { year: y, month: m };
};

export const CrossPeriodCopySqlMetricsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  targetMonth,
  sourceDepartment,
  departments,
  categories,
  onCopy,
}) => {
  const targetYM = useMemo(() => parseYearMonth(targetMonth), [targetMonth]);
  const targetYear = targetYM?.year ?? 0;
  const targetMonthNum = targetYM?.month ?? 0;

  const defaultSource = useMemo(() => {
    if (!targetYM) return { year: new Date().getFullYear(), month: 1 };
    return shiftMonth(targetYM.year, targetYM.month, -1);
  }, [targetYM]);

  const yearOptions = useMemo(() => {
    if (!targetYM) return [];
    const start = targetYM.year - 3;
    const end = targetYM.year + 3;
    const out: number[] = [];
    for (let y = start; y <= end; y++) out.push(y);
    return out;
  }, [targetYM]);

  const categoryOptions = useMemo(() => ['ALL', ...categories], [categories]);

  const [sourceYear, setSourceYear] = useState<number>(defaultSource.year);
  const [sourceMonth, setSourceMonth] = useState<number>(defaultSource.month);
  const [type, setType] = useState<'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME' | 'ALL'>('ALL');
  const [category, setCategory] = useState<string>('ALL');
  const [selectedDepts, setSelectedDepts] = useState<string[]>(() => (sourceDepartment ? [sourceDepartment] : []));

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<CopyMetricsToPeriodResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasSuccess = !!result;

  useEffect(() => {
    if (!isOpen) return;
    setResult(null);
    setError(null);
    setIsSubmitting(false);
    setSourceYear(defaultSource.year);
    setSourceMonth(defaultSource.month);
    setType('ALL');
    setCategory('ALL');
    setSelectedDepts(sourceDepartment ? [sourceDepartment] : []);
  }, [isOpen, defaultSource.year, defaultSource.month, sourceDepartment]);

  const toggleAll = () => {
    const all = departments ?? [];
    if (selectedDepts.length === all.length) setSelectedDepts([]);
    else setSelectedDepts(all);
  };

  const canSubmit = useMemo(() => {
    if (!targetYM) return false;
    if (!sourceYear || !sourceMonth) return false;
    if (!selectedDepts || selectedDepts.length === 0) return false;
    return true;
  }, [targetYM, sourceYear, sourceMonth, selectedDepts]);

  const handleSubmit = async () => {
    setError(null);
    setResult(null);
    setIsSubmitting(true);
    try {
      if (!targetYM) throw new Error('目标年月不合法');
      const baseReq: CopyMetricsToPeriodRequest = {
        source_year: sourceYear,
        source_month: sourceMonth,
        target_year: targetYM.year,
        target_month: targetYM.month,
        category,
        source_department: sourceDepartment,
        target_departments: selectedDepts,
      };
      const req: CopyMetricsToPeriodRequest =
        type === 'ALL'
          ? { ...baseReq }
          : { ...baseReq, type };
      const resp = await onCopy(req);
      setResult(resp);
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || '复制失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
          <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
            <Copy className="w-5 h-5 text-indigo-600" /> 跨期复制 SQL 指标
          </h3>
          <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full text-gray-400 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-100 rounded-lg p-3 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {/* 数据来源 */}
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 text-xs space-y-2">
            <div className="font-bold text-emerald-900 mb-2">📂 数据来源</div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-700">来源部门</span>
              <span className="font-mono text-emerald-900 font-bold">{sourceDepartment || '-'}</span>
            </div>
          </div>

          {/* 数据来源年月选择 */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-emerald-700 mb-1.5 block">📅 来源年份</label>
              <select className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none" value={sourceYear} onChange={(e) => setSourceYear(Number(e.target.value))}>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-emerald-700 mb-1.5 block">📅 来源月份</label>
              <select className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none" value={sourceMonth} onChange={(e) => setSourceMonth(Number(e.target.value))}>
                {Array.from({ length: 12 }).map((_, i) => {
                  const m = i + 1;
                  return (
                    <option key={m} value={m}>{m}</option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* 箭头指示 */}
          <div className="flex justify-center">
            <span className="text-gray-400 text-2xl">↓</span>
          </div>

          {/* 复制目标 */}
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 text-xs space-y-2">
            <div className="font-bold text-indigo-900 mb-2">📁 复制到</div>
            <div className="flex items-center justify-between">
              <span className="text-indigo-700">目标年月</span>
              <span className="font-mono text-indigo-900 font-bold">{targetYM ? `${targetYM.year}-${String(targetYM.month).padStart(2, '0')}` : '-'}</span>
            </div>
          </div>

          {/* 其他选项 */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-gray-500 mb-1.5 block">指标类型</label>
              <select
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none"
                value={type}
                onChange={(e) => setType(e.target.value as 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME' | 'ALL')}
              >
                <option value="ALL">ALL（全部类型）</option>
                <option value="SOURCE_DATA">SOURCE_DATA（源数据）</option>
                <option value="CALCULATED">CALCULATED（计算）</option>
                <option value="RUNTIME">RUNTIME（运行时）</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-500 mb-1.5 block">分类（ALL = 所有分类）</label>
              <select className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none" value={category} onChange={(e) => setCategory(e.target.value)}>
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>{c === 'ALL' ? 'ALL（所有分类）' : c}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 目标部门 */}
          <div className="border border-gray-100 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-bold text-gray-700">🏢 复制到哪些部门</div>
              <button type="button" onClick={toggleAll} className="text-xs font-bold text-indigo-700 hover:underline">
                {selectedDepts.length === departments.length ? '取消全选' : '全选'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(departments ?? []).map((d) => {
                const checked = selectedDepts.includes(d);
                return (
                  <label key={d} className="flex items-center gap-2 text-xs text-gray-700 bg-white border border-gray-100 rounded-lg px-2 py-1.5 cursor-pointer hover:bg-indigo-50/30">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? Array.from(new Set([...selectedDepts, d]))
                          : selectedDepts.filter(x => x !== d);
                        setSelectedDepts(next);
                      }}
                    />
                    <span className="truncate">{d}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="text-xs text-amber-600 bg-amber-50 border border-amber-100 rounded-lg p-3">
            ⚠️ 不覆盖规则：如果目标年月已存在相同的指标定义，将跳过该指标，不会覆盖已有数据。
          </div>

          {result && (
            <div className="border border-gray-100 rounded-xl p-4 bg-gray-50">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <div className="font-bold text-gray-800 text-xs">复制结果</div>
              </div>
              <div className="text-xs text-gray-700 space-y-1">
                <div>源匹配：{result.source_count} 条</div>
                <div>目标部门：{result.target_count} 个</div>
                <div>创建：{result.created}，跳过：{result.skipped}</div>
                {result.failed.length > 0 && (
                  <div className="mt-2">
                    <div className="font-bold text-red-700 mb-1">失败项（前 20 条）</div>
                    <div className="max-h-48 overflow-y-auto space-y-2">
                      {result.failed.slice(0, 20).map((f, idx) => (
                        <div key={idx} className="text-[11px] bg-white border border-red-100 rounded-lg p-2">
                          <div className="font-mono text-gray-900">[{f.target_dept}] {f.variable_name}</div>
                          <div className="text-gray-700 mt-1">name: {f.name}</div>
                          <div className="text-red-700 mt-1">reason: {f.reason}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-between items-center">
          <button onClick={onClose} className="text-gray-600 text-sm font-bold hover:underline" disabled={isSubmitting}>
            关闭
          </button>
          <button
            type="button"
            onClick={hasSuccess ? onClose : handleSubmit}
            disabled={(hasSuccess ? false : !canSubmit) || isSubmitting}
            className={`px-5 py-2 rounded-xl text-sm font-bold shadow-sm transition flex items-center gap-2 ${
              (!canSubmit && !hasSuccess) || isSubmitting
                ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {isSubmitting ? '复制中...' : hasSuccess ? '确认' : '确认复制并开始同步'}
          </button>
        </div>
      </div>
    </div>
  );
};

