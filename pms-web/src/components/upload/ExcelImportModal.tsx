import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Table2, Upload, X } from 'lucide-react';
import * as XLSX from 'xlsx';

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  expectedColumns?: string[];
  onImport: (rows: Record<string, string>[]) => void;
}

const parseCSV = (text: string): { headers: string[]; rows: Record<string, string>[] } => {
  const lines = text.split(/\r?\n/).filter(line => line.trim());
  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = lines[0].split(',').map(item => item.trim().replace(/^"|"$/g, ''));
  const rows = lines.slice(1).map(line => {
    const cells = line.split(',').map(item => item.trim().replace(/^"|"$/g, ''));
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = cells[index] || '';
    });
    return record;
  });

  return { headers, rows };
};

const shouldFormatDate = (header: string) => /日期|时间|date|time/i.test(header);

const formatExcelDate = (value: unknown) => {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  const serial = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(serial) || serial < 20000 || serial > 60000) return value === undefined ? '' : String(value);
  const parsed = XLSX.SSF.parse_date_code(serial);
  if (!parsed) return String(value);
  return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
};

export const parseExcelAndSave = (
  file: File,
  onParsed: (data: { headers: string[]; rows: Record<string, string>[] }) => void,
  onError?: (err: string) => void,
) => {
  const reader = new FileReader();
  reader.onload = event => {
    try {
      const result = event.target?.result;
      if (!result) {
        throw new Error('文件内容为空');
      }

      if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
        const parsed = parseCSV(result as string);
        if (parsed.headers.length === 0) {
          throw new Error('未检测到有效列');
        }
        onParsed(parsed);
        return;
      }

      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        const data = new Uint8Array(result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

        if (json.length === 0) {
          throw new Error('未检测到数据行');
        }

        const headers = Object.keys(json[0]);
        const rows = json.map(row => {
          const record: Record<string, string> = {};
          headers.forEach(header => {
            record[header] = shouldFormatDate(header) ? formatExcelDate(row[header]) : row[header] === undefined ? '' : String(row[header]);
          });
          return record;
        });
        onParsed({ headers, rows });
        return;
      }

      throw new Error('仅支持 CSV、XLSX、XLS 文件');
    } catch (error) {
      onError?.(error instanceof Error ? error.message : '解析失败');
    }
  };

  if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
    reader.readAsText(file);
  } else {
    reader.readAsArrayBuffer(file);
  }
};

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  isOpen,
  onClose,
  title = 'Excel 数据导入',
  expectedColumns,
  onImport,
}) => {
  const [parsedData, setParsedData] = useState<{ headers: string[]; rows: Record<string, string>[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setParsedData(null);
    setError(null);
    setFileName('');
    setIsDragging(false);
    if (fileRef.current) fileRef.current.value = '';
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFile = (file: File) => {
    setError(null);
    setFileName(file.name);
    parseExcelAndSave(
      file,
      data => setParsedData(data),
      err => {
        setError(err);
        setParsedData(null);
      },
    );
  };

  const handleImportClick = () => {
    if (!parsedData) return;
    onImport(parsedData.rows);
    setParsedData(null);
    setFileName('');
    setError(null);
    if (fileRef.current) fileRef.current.value = '';
    onClose();
  };

  const handleClose = () => {
    setParsedData(null);
    setError(null);
    setFileName('');
    setIsDragging(false);
    if (fileRef.current) fileRef.current.value = '';
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-6 py-4">
          <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            {title}
          </h3>
          <button onClick={handleClose} className="rounded-full p-2 text-gray-400 transition hover:bg-gray-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <div
            onDragOver={event => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={event => {
              event.preventDefault();
              setIsDragging(false);
              const file = event.dataTransfer.files[0];
              if (file) handleFile(file);
            }}
            onClick={() => fileRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50'
                : 'border-gray-300 hover:border-emerald-400 hover:bg-emerald-50/30'
            }`}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls,.txt"
              onChange={event => {
                const file = event.target.files?.[0];
                if (file) handleFile(file);
              }}
              className="hidden"
            />
            <Upload className={`mx-auto mb-3 h-10 w-10 ${isDragging ? 'text-emerald-500' : 'text-gray-300'}`} />
            <p className="mb-1 font-bold text-gray-600">拖拽文件到此处，或点击选择</p>
            <p className="text-xs text-gray-400">支持 CSV / Excel (.xlsx, .xls) 格式</p>
            {fileName && (
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                {fileName}
              </div>
            )}
          </div>

          {expectedColumns && expectedColumns.length > 0 && (
            <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-700">
              <span className="font-bold">期望列：</span>
              {expectedColumns.join(', ')}
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-red-100 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {parsedData && parsedData.rows.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-gray-200">
              <div className="flex items-center gap-2 border-b border-gray-200 bg-gray-50 px-4 py-2 text-sm font-bold text-gray-700">
                <Table2 className="h-4 w-4 text-emerald-500" />
                预览（前 {Math.min(parsedData.rows.length, 10)} / {parsedData.rows.length} 条）
              </div>
              <div className="max-h-60 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-bold text-gray-500">#</th>
                      {parsedData.headers.map(header => (
                        <th key={header} className="px-3 py-2 text-left font-bold text-gray-500">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {parsedData.rows.slice(0, 10).map((row, index) => (
                      <tr key={index} className="hover:bg-emerald-50/30">
                        <td className="px-3 py-1.5 font-mono text-gray-400">{index + 1}</td>
                        {parsedData.headers.map(header => (
                          <td key={header} className="px-3 py-1.5 font-mono text-gray-700">
                            {row[header] || ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50 px-6 py-4">
          <div className="text-xs text-gray-400">
            {parsedData ? (
              <span className="flex items-center gap-1 text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" />
                已解析 {parsedData.rows.length} 条数据
              </span>
            ) : (
              '请选择文件'
            )}
          </div>
          <div className="flex gap-3">
            <button
              onClick={handleClose}
              className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-200"
            >
              取消
            </button>
            <button
              onClick={handleImportClick}
              disabled={!parsedData}
              className={`flex items-center gap-2 rounded-lg px-5 py-2 text-sm font-bold shadow-sm transition ${
                parsedData
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'cursor-not-allowed bg-gray-200 text-gray-400'
              }`}
            >
              <Upload className="h-4 w-4" />
              确认导入
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
