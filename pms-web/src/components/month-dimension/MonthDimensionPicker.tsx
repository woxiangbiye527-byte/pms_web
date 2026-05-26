import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { normalizeMonthValue } from '@/services/periodDimension';

type PickerTone = 'indigo' | 'amber' | 'emerald';
type PickerPlacement = 'bottom-start' | 'right-start';

export interface MonthDimensionPickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  className?: string;
  tone?: PickerTone;
  placement?: PickerPlacement;
  /** 最小可选月份，格式 YYYY-MM，如 "2026-01" */
  minMonth?: string;
  /** 最大可选月份，格式 YYYY-MM，如 "2026-12" */
  maxMonth?: string;
}

const TONE_STYLES: Record<
  PickerTone,
  {
    buttonHover: string;
    buttonBorder: string;
    icon: string;
    panelRing: string;
    cellSelected: string;
    cellOutline: string;
    cellHover: string;
    subtleText: string;
  }
> = {
  indigo: {
    buttonHover: 'hover:border-indigo-300 hover:bg-indigo-50',
    buttonBorder: 'focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100',
    icon: 'text-indigo-500',
    panelRing: 'shadow-indigo-100/80',
    cellSelected: 'bg-indigo-500 text-white shadow-lg shadow-indigo-100',
    cellOutline: 'border-indigo-200 text-indigo-600',
    cellHover: 'hover:bg-indigo-50 hover:text-indigo-600',
    subtleText: 'text-indigo-500',
  },
  amber: {
    buttonHover: 'hover:border-amber-300 hover:bg-amber-50',
    buttonBorder: 'focus:border-amber-300 focus:ring-4 focus:ring-amber-100',
    icon: 'text-amber-500',
    panelRing: 'shadow-amber-100/80',
    cellSelected: 'bg-amber-500 text-white shadow-lg shadow-amber-100',
    cellOutline: 'border-amber-200 text-amber-600',
    cellHover: 'hover:bg-amber-50 hover:text-amber-600',
    subtleText: 'text-amber-600',
  },
  emerald: {
    buttonHover: 'hover:border-emerald-300 hover:bg-emerald-50',
    buttonBorder: 'focus:border-emerald-300 focus:ring-4 focus:ring-emerald-100',
    icon: 'text-emerald-500',
    panelRing: 'shadow-emerald-100/80',
    cellSelected: 'bg-emerald-500 text-white shadow-lg shadow-emerald-100',
    cellOutline: 'border-emerald-200 text-emerald-600',
    cellHover: 'hover:bg-emerald-50 hover:text-emerald-600',
    subtleText: 'text-emerald-600',
  },
};

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, '0'),
  label: `${index + 1}月`,
}));

const formatMonthLabel = (normalizedValue: string, placeholder: string) => {
  if (!normalizedValue) {
    return placeholder;
  }

  const [year, month] = normalizedValue.split('-');
  return `${year}-${month}`;
};

export const MonthDimensionPicker: React.FC<MonthDimensionPickerProps> = ({
  value,
  onChange,
  placeholder = '选择年月',
  allowClear = false,
  className = '',
  tone = 'indigo',
  placement = 'bottom-start',
  minMonth,
  maxMonth,
}) => {
  const styles = TONE_STYLES[tone];
  const rootRef = useRef<HTMLDivElement | null>(null);
  const normalizedValue = normalizeMonthValue(value);
  const selectedDate = useMemo(
    () =>
      normalizedValue
        ? new Date(`${normalizedValue}-01T12:00:00`)
        : new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12, 0, 0, 0),
    [normalizedValue],
  );

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const [displayDate, setDisplayDate] = useState(selectedDate);

  useEffect(() => {
    if (!open) {
      setDisplayDate(
        normalizedValue
          ? new Date(`${normalizedValue}-01T12:00:00`)
          : new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12, 0, 0, 0),
      );
      setMode('month');
    }
  }, [open, normalizedValue]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setMode('month');
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedMonthLabel = formatMonthLabel(normalizedValue, placeholder);
  const selectedYear = normalizedValue ? Number(normalizedValue.slice(0, 4)) : 0;
  const selectedMonth = normalizedValue ? normalizedValue.slice(5, 7) : '';
  const decadeStart = Math.floor(displayDate.getFullYear() / 10) * 10;
  const years = useMemo(
    () => Array.from({ length: 12 }, (_, index) => decadeStart - 1 + index),
    [decadeStart],
  );
  const panelPositionClass =
    placement === 'right-start' ? 'left-full top-0 ml-3' : 'left-0 top-full mt-2';

  const handleSelectMonth = (month: string) => {
    onChange(`${displayDate.getFullYear()}-${month}`);
    setOpen(false);
    setMode('month');
  };

  const handleClear = () => {
    onChange('');
    setOpen(false);
    setMode('month');
  };

  // 判断某个年月是否在 minMonth~maxMonth 范围内
  const isMonthDisabled = (year: number, month: string) => {
    const ym = `${year}-${month}`;
    if (minMonth && ym < minMonth) return true;
    if (maxMonth && ym > maxMonth) return true;
    return false;
  };

  // 判断某年是否有任何月份可选
  const isYearDisabled = (year: number) => {
    if (!minMonth && !maxMonth) return false;
    const minY = minMonth ? Number(minMonth.slice(0, 4)) : -Infinity;
    const maxY = maxMonth ? Number(maxMonth.slice(0, 4)) : Infinity;
    return year < minY || year > maxY;
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full min-w-[144px] rounded-full border border-gray-200 bg-white px-3 py-2 text-left text-sm font-semibold text-gray-700 shadow-sm transition ${styles.buttonHover} ${styles.buttonBorder}`}
      >
        <span className="flex items-center gap-2">
          <Calendar className={`h-4 w-4 flex-shrink-0 ${styles.icon}`} />
          <span className="flex-1 truncate">{selectedMonthLabel}</span>
          <ChevronDown
            className={`h-4 w-4 flex-shrink-0 text-gray-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <div
          className={`absolute z-50 w-[280px] rounded-[20px] border border-gray-100 bg-white p-3 shadow-2xl ${styles.panelRing} ${panelPositionClass}`}
        >
          <div className="flex items-center justify-between px-0.5 pb-2.5">
            <button
              type="button"
              onClick={() =>
                setDisplayDate((prev) =>
                  new Date(prev.getFullYear() + (mode === 'month' ? -1 : -10), prev.getMonth(), 1),
                )
              }
              className={`flex h-7 w-7 items-center justify-center rounded-full text-gray-400 transition ${styles.cellHover}`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {mode === 'month' ? (
              <button
                type="button"
                onClick={() => setMode('year')}
                className={`rounded-full border border-gray-200 px-3 py-1 text-sm font-black text-gray-800 transition ${styles.cellHover}`}
              >
                {displayDate.getFullYear()}年
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMode('month')}
                className="rounded-full px-3 py-1 text-sm font-black text-gray-800 transition hover:bg-gray-50"
              >
                {decadeStart} - {decadeStart + 9}
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setDisplayDate((prev) =>
                  new Date(prev.getFullYear() + (mode === 'month' ? 1 : 10), prev.getMonth(), 1),
                )
              }
              className={`flex h-7 w-7 items-center justify-center rounded-full text-gray-400 transition ${styles.cellHover}`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="border-t border-gray-100 pt-2.5">
            {mode === 'month' ? (
              <div className="grid grid-cols-3 gap-2">
                {MONTH_OPTIONS.map((month) => {
                  const isSelected =
                    displayDate.getFullYear() === selectedYear && month.value === selectedMonth;
                  const disabled = isMonthDisabled(displayDate.getFullYear(), month.value);

                  return (
                    <button
                      key={month.value}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleSelectMonth(month.value)}
                      className={`rounded-2xl border px-3 py-3 text-sm font-bold transition ${
                        disabled
                          ? 'border-transparent text-gray-300 cursor-not-allowed'
                          : isSelected
                            ? `${styles.cellSelected} border-transparent`
                            : `border-transparent text-gray-700 ${styles.cellHover}`
                      }`}
                    >
                      {month.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {years.map((year) => {
                  const isSelectedYear = year === selectedYear;
                  const isDisplayYear = year === displayDate.getFullYear();
                  const disabled = isYearDisabled(year);

                  return (
                    <button
                      key={year}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setDisplayDate((prev) => new Date(year, prev.getMonth(), 1));
                        setMode('month');
                      }}
                      className={`rounded-2xl border px-3 py-3 text-sm font-bold transition ${
                        disabled
                          ? 'border-transparent text-gray-300 cursor-not-allowed'
                          : isSelectedYear
                            ? `${styles.cellSelected} border-transparent`
                            : isDisplayYear
                              ? `${styles.cellOutline} border bg-white`
                              : `border-transparent text-gray-700 ${styles.cellHover}`
                      }`}
                    >
                      {year}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {allowClear && (
            <div className="mt-3 border-t border-gray-100 pt-2 text-right">
              <button
                type="button"
                onClick={handleClear}
                className={`text-sm font-semibold transition ${styles.subtleText} hover:text-gray-700`}
              >
                清空时间
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
