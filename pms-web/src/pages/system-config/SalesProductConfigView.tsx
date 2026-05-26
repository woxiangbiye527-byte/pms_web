import React, { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Download, Upload, Save, Trash2, CheckCircle2, Package, AlertCircle } from 'lucide-react'
import * as XLSX from 'xlsx'
import { DepartmentLanding } from '@/components/department/DepartmentLanding'
import { MonthDimensionPicker } from '@/components/month-dimension/MonthDimensionPicker'
import { ExcelImportModal } from '@/components/upload/ExcelImportModal'
import { showRuleEngineConfirm, showRuleEngineNotice } from '@/components/modal/ruleEngineNotice'
import { currentMonthInShanghai, normalizeMonthValue } from '@/services/periodDimension'
import { getDepartments, getStaff, type BackendStaff } from '@/api/staffApi'
import {
  batchDeleteSalesProducts,
  deleteSalesProductsByPeriod,
  clearPendingSalesProducts,
  confirmSalesProducts,
  deleteSalesProduct,
  importSalesProducts,
  importSalesProductsOverride,
  listSalesProducts,
  updateSalesProduct,
  type ExistingDataResponse,
  type ImportSalesProductsResponse,
  type ImportSalesProductRow,
  type SalesProductRow,
  type SalesProductStatus,
} from '@/api/salesProductApi'

const COLUMNS = [
  'year',
  'month',
  'post',
  'name',
  'sku_id',
  'sku_name',
  'qty',
  'pieces_per_box',
  'min_price',
  'tax_price',
  'comm_point',
  'operation_point',
  'task_target',
  'actual_achievement',
  'achievement_rate',
  'is_participating',
  'overrall_gross_rate',
  'sale_date',
  'start_date',
  'end_date',
] as const

const TEMPLATE_COLUMNS = [
  'post',
  'staff_id',
  'name',
  'sku_id',
  'sku_name',
  'qty',
  'pieces_per_box',
  'min_price',
  'tax_price',
  'comm_point',
  'operation_point',
  'task_target',
  'actual_achievement',
  'is_participating',
  'overrall_gross_rate',
  'sale_date',
  'start_date',
  'end_date',
] as const

const COLUMN_LABELS: Record<(typeof COLUMNS)[number], string> = {
  year: '年份',
  month: '月份',
  post: '岗位',
  name: '业务员',
  sku_id: '商品编号',
  sku_name: '商品名称',
  qty: '数量',
  pieces_per_box: '件装',
  min_price: '最低售价',
  tax_price: '含税价',
  comm_point: '开票员加提（原提成点）',
  operation_point: '集团运营管理中心加提',
  task_target: '商品目标',
  actual_achievement: '实际达成',
  achievement_rate: '达成率',
  is_participating: '是否参提',
  overrall_gross_rate: '综合毛利率',
  sale_date: '日期',
  start_date: '活动开始日期',
  end_date: '活动结束日期',
}

const TEMPLATE_HEADERS = [
  '岗位',
  '职员编号',
  '业务员',
  '商品编号',
  '商品名称',
  '数量',
  '件装',
  '最低售价',
  '含税价',
  '开票员加提（原提成点）',
  '集团运营管理中心加提',
  '商品目标',
  '实际达成',
  '是否参提',
  '综合毛利率',
  '日期',
  '活动开始日期',
  '活动结束日期',
]

// 状态标签样式
const STATUS_BADGE: Record<SalesProductStatus, { label: string; cls: string }> = {
  ALL: { label: '全部', cls: 'bg-gray-100 text-gray-500' },
  PENDING: { label: '待处理', cls: 'bg-amber-100 text-amber-700' },
  CONFIRMED: { label: '已完成', cls: 'bg-emerald-100 text-emerald-700' },
}

const StatusBadge: React.FC<{ status: SalesProductStatus }> = ({ status }) => {
  if (status === 'ALL') return null
  const { label, cls } = STATUS_BADGE[status]
  return <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${cls}`}>{label}</span>
}

const round2 = (v: number) => Math.round((Number.isFinite(v) ? v : 0) * 100) / 100
const round6 = (v: number) => Math.round((Number.isFinite(v) ? v : 0) * 1000000) / 1000000

const parseNum = (v: unknown, precision: 2 | 6 = 2): number => {
  const n = Number(String(v ?? '').trim())
  if (!Number.isFinite(n)) return 0
  return precision === 6 ? round6(n) : round2(n)
}

const formatSixForDisplay = (v: unknown): string => {
  const n = Number(String(v ?? '').trim())
  return Number.isFinite(n) ? n.toFixed(6) : String(v ?? '').trim()
}

const normalizeHeader = (v: string): string =>
  String(v || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\u00a0\u3000_-]+/g, '')

const COLUMN_ALIASES: Record<(typeof COLUMNS)[number], string[]> = {
  year: ['年份', '年'],
  month: ['月份', '月'],
  post: ['岗位', '职位'],
  name: ['业务员', '业务员名称', '姓名', '员工姓名', '销售员', '销售员姓名'],
  sku_id: ['sku_id', 'skuid', '商品编号', 'sku编号', 'sku编码', '商品编码'],
  sku_name: ['sku_name', 'skuname', '商品名称', '商品名', '品名'],
  qty: ['数量', '销售数量'],
  pieces_per_box: ['件装', '每箱件装', '件装数'],
  min_price: ['最低售价', '最低价格', '最低价'],
  tax_price: ['含税价', '含税价格'],
  comm_point: ['开票员加提（原提成点）', '开票员加提', '提成点', '提点', '佣金点'],
  operation_point: ['集团运营管理中心加提', '集团运营中心加提', '运营加提'],
  task_target: ['商品目标', '目标', '任务目标'],
  actual_achievement: ['实际达成', '实际完成', '实际业绩'],
  achievement_rate: ['达成率', '完成率'],
  is_participating: ['是否参提', '是否提参', '参提', '参与提成', '是否参与提成'],
  overrall_gross_rate: ['综合毛利率', '毛利率'],
  sale_date: ['日期', '销售日期'],
  start_date: ['活动开始日期', '开始日期'],
  end_date: ['活动结束日期', '结束日期'],
}

const pickValue = (row: Record<string, string>, key: (typeof COLUMNS)[number]): string => {
  const candidates = [key, COLUMN_LABELS[key], ...(COLUMN_ALIASES[key] || [])]
  for (const c of candidates) {
    const hit = row[c]
    if (hit !== undefined) return hit
  }

  const normalizedRows = Object.entries(row).map(([k, v]) => [normalizeHeader(k), v] as const)
  for (const c of candidates) {
    const nc = normalizeHeader(c)
    const hit = normalizedRows.find(([k]) => k === nc)
    if (hit) return hit[1]
  }
  return ''
}

const pickIsParticipatingValue = (row: Record<string, string>): string => {
  const direct = pickValue(row, 'is_participating')
  if (direct !== '') return direct
  for (const [k, v] of Object.entries(row)) {
    const nk = normalizeHeader(k)
    if (nk.includes('参提') || nk.includes('提参') || nk.includes('participat')) {
      return String(v ?? '')
    }
  }
  return ''
}

const parseParticipatingToYesNo = (raw: string): '是' | '否' => {
  let v = String(raw ?? '').trim()
  v = v.replace(/^[\s"'`\[\]()]+|[\s"'`\[\]()]+$/g, '').trim()
  v = v.replace(/\u3000/g, ' ').trim()
  const lower = v.toLowerCase()
  if (v === '是' || lower === 'yes' || lower === 'y' || v === '1' || lower === 'true' || lower === 't') {
    return '是'
  }
  return '否'
}

const parseDateInput = (raw: string): string => {
  const v = String(raw || '').trim()
  if (!v) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const toDateInputValue = (raw: unknown): string => {
  const v = String(raw ?? '').trim()
  if (!v) return ''
  return v.length >= 10 ? v.slice(0, 10) : v
}
type GroupKey = string
const groupKeyOf = (r: Pick<ImportSalesProductRow, 'year' | 'month' | 'name' | 'sku_id' | 'sku_name'>): GroupKey =>
  `${r.year}|${r.month}|${String(r.name || '').trim()}|${String(r.sku_id || '').trim() || String(r.sku_name || '').trim()}`

function recalcAchievement(rows: ImportSalesProductRow[]): ImportSalesProductRow[] {
  const targetByGroup = new Map<GroupKey, number>()
  const actualByGroup = new Map<GroupKey, number>()
  for (const row of rows) {
    const k = groupKeyOf(row)
    const t = round2(row.task_target)
    if (targetByGroup.has(k) && targetByGroup.get(k) !== t) {
      throw new Error(`同组 task_target 不一致：${row.name} / ${row.sku_id || row.sku_name}`)
    }
    targetByGroup.set(k, t)
    actualByGroup.set(k, round6((actualByGroup.get(k) || 0) + round6(row.actual_achievement)))
  }
  return rows.map((row) => {
    const k = groupKeyOf(row)
    const task = targetByGroup.get(k) || 0
    const actualSum = actualByGroup.get(k) || 0
    const rate = task === 0 ? 0 : round6(actualSum / task)
    return { ...row, achievement_rate: rate }
  })
}

export const SalesProductConfigView: React.FC<{ embeddedDepartment?: string | null }> = ({ embeddedDepartment }) => {
  const isEmbedded = !!embeddedDepartment
  const [workspaceDept, setWorkspaceDept] = useState<string | null>(embeddedDepartment ?? null)
  const [departments, setDepartments] = useState<string[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [landingLoading, setLandingLoading] = useState(false)
  const [landingError, setLandingError] = useState<string | null>(null)

  // 默认当月，否则未选年月时列表不按 year/month 过滤，会混入该部门所有月份数据，与按单月查库不一致
  const [period, setPeriod] = useState(() => currentMonthInShanghai())
  const [staff, setStaff] = useState<BackendStaff[]>([])
  const [status, setStatus] = useState<SalesProductStatus>('ALL')
  const [rows, setRows] = useState<SalesProductRow[]>([])
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())

  // 分页状态
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [total, setTotal] = useState(0)
  const pageSizeOptions = [10, 20, 50, 100]
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.max(1, Math.min(page, totalPages))

  const ym = useMemo(() => normalizeMonthValue(period) || '', [period])
  const year = ym ? Number(ym.slice(0, 4)) : 0
  const month = ym ? Number(ym.slice(5, 7)) : 0

  const loadLanding = async () => {
    setLandingLoading(true)
    setLandingError(null)
    try {
      const depRes = await getDepartments()
      const deps = (depRes.data.data ?? []).map((d) => String(d).trim()).filter(Boolean)
      setDepartments(deps)

      const nextCounts: Record<string, number> = {}
      await Promise.all(
        deps.map(async (d) => {
          try {
            const res = await listSalesProducts({ department: d, page: 1, page_size: 1 })
            nextCounts[d] = Number(res.data.data?.total ?? 0)
          } catch {
            nextCounts[d] = 0
          }
        }),
      )
      setCounts(nextCounts)
    } catch (e: any) {
      setLandingError(e?.response?.data?.message || e?.message || '加载部门失败')
    } finally {
      setLandingLoading(false)
    }
  }

  useEffect(() => {
    if (isEmbedded) {
      setWorkspaceDept(embeddedDepartment ?? null)
    } else {
      void loadLanding()
    }
  }, [embeddedDepartment])

  const loadData = async (currentPage?: number) => {
    if (!workspaceDept) return
    setIsBusy(true)
    setError(null)
    try {
      const listParams: {
        department: string
        year?: number
        month?: number
        status?: SalesProductStatus
        page: number
        page_size: number
      } = {
        department: workspaceDept,
        page: currentPage ?? safePage,
        page_size: pageSize,
      }
      if (status !== 'ALL') {
        listParams.status = status
      }
      if (year && month) {
        listParams.year = year
        listParams.month = month
      }
      const [staffRes, listRes] = await Promise.all([
        getStaff({ department: workspaceDept }),
        listSalesProducts(listParams),
      ])
      setStaff(staffRes.data.data || [])
      setRows(listRes.data.data?.items || [])
      setTotal(Number(listRes.data.data?.total ?? 0))
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || '加载数据失败')
      setRows([])
      setTotal(0)
    } finally {
      setIsBusy(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [workspaceDept, year, month, status, safePage, pageSize])

  const downloadTemplate = () => {
    if (!workspaceDept) return
    if (!year || !month) {
      alert('请先选择年份与月份')
      return
    }
    // 构建 Excel 数据
    const data = [TEMPLATE_HEADERS]
    const rows = (staff.length > 0 ? staff : [{ name: '', department: workspaceDept, position: '' } as BackendStaff])
      .map((s) => [
        s.position || '',
        '',
        s.name || '',
        '',
        '',
        '0',
        '0',
        '0',
        '0',
        '0',
        '0',
        '0',
        '0',
        '否',
        '0',
        '',
        '',
        '',
      ])
    data.push(...rows)

    // 创建工作簿和工作表
    const worksheet = XLSX.utils.aoa_to_sheet(data)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, '销售商品导入模板')

    // 导出文件
    XLSX.writeFile(workbook, `销售商品导入模板_${workspaceDept}_${year}-${String(month).padStart(2, '0')}.xlsx`)
  }

  const handleImportRows = async (inputRows: Record<string, string>[]) => {
    if (!workspaceDept) {
      showRuleEngineNotice('warning', { title: '导入提示', message: '请先选择部门' })
      return
    }
    try {
      const rowsToImport: ImportSalesProductRow[] = inputRows.map((r, rowIdx) => ({
        year: Number(pickValue(r, 'year')) || year,
        month: Number(pickValue(r, 'month')) || month,
        dept: workspaceDept,
        post: String(pickValue(r, 'post') || '').trim(),
        staff_id: String(r['职员编号'] || r['人员编号'] || r['工号'] || r['zhiybh'] || r['staff_id'] || '').trim(),
        source_row: rowIdx + 2,
        name: String(pickValue(r, 'name') || '').trim(),
        sku_id: String(pickValue(r, 'sku_id') || '').trim(),
        sku_name: String(pickValue(r, 'sku_name') || '').trim(),
        qty: parseNum(pickValue(r, 'qty')),
        pieces_per_box: parseNum(pickValue(r, 'pieces_per_box')),
        min_price: parseNum(pickValue(r, 'min_price')),
        tax_price: parseNum(pickValue(r, 'tax_price')),
        comm_point: parseNum(pickValue(r, 'comm_point')),
        operation_point: parseNum(pickValue(r, 'operation_point')),
        task_target: parseNum(pickValue(r, 'task_target')),
        actual_achievement: parseNum(pickValue(r, 'actual_achievement'), 6),
        achievement_rate: parseNum(pickValue(r, 'achievement_rate'), 6),
        is_participating: parseParticipatingToYesNo(pickIsParticipatingValue(r)),
        overrall_gross_rate: parseNum(pickValue(r, 'overrall_gross_rate')),
        sale_date: parseDateInput(pickValue(r, 'sale_date')),
        start_date: parseDateInput(pickValue(r, 'start_date')),
        end_date: parseDateInput(pickValue(r, 'end_date')),
      }))
      const valid = rowsToImport.filter((r) => r.name && (r.sku_id || r.sku_name))
      if (valid.length === 0) {
        showRuleEngineNotice('warning', { title: '导入提示', message: '未解析到有效导入行（至少需要 name 与 sku_id/sku_name）' })
        return
      }
      const importYear = Number(valid[0].year)
      const importMonth = Number(valid[0].month)
      if (!Number.isInteger(importYear) || importYear < 1900 || importYear > 3000) {
        showRuleEngineNotice('error', { title: '导入失败', message: 'Excel 中年份不合法' })
        return
      }
      if (!Number.isInteger(importMonth) || importMonth < 1 || importMonth > 12) {
        showRuleEngineNotice('error', { title: '导入失败', message: 'Excel 中月份不合法' })
        return
      }
      const mixedYm = valid.some((r) => Number(r.year) !== importYear || Number(r.month) !== importMonth)
      if (mixedYm) {
        showRuleEngineNotice('error', { title: '导入失败', message: '同一批导入数据的 year/month 必须一致' })
        return
      }
      const withRate = recalcAchievement(valid).map((r) => ({ ...r, year: importYear, month: importMonth, dept: workspaceDept }))

      setIsBusy(true)
      try {
        const importRes = await importSalesProducts({
          department: workspaceDept,
          year: importYear,
          month: importMonth,
          items: withRate,
        })
        setPeriod(`${importYear}-${String(importMonth).padStart(2, '0')}`)
        setIsImportOpen(false)
        setPage(1)
        await loadData(1)
        await loadLanding()
        const data = importRes.data.data as ImportSalesProductsResponse | undefined
        if (data) {
          const lines = (data.filtered_details || []).map(fd => {
            const rows = (fd.source_rows || []).length > 0 ? (fd.source_rows || []).join('、') : '-'
            const reasonText = fd.reason === 'NOT_IN_STAFF' ? '不在系统统计的业务员范围中' : (fd.reason || '-')
            return `失败人：${fd.person_key || '-'}；失败行号：${rows}；失败原因：${reasonText}`
          })
          const filteredMsg = data.filtered_count > 0
            ? `；过滤（人员不存在）${data.filtered_count} 条`
            : ''
          showRuleEngineNotice('success', {
            title: '销售商品导入结果',
            message: `导入成功：请求 ${data.requested_count} 条；导入 ${data.imported_count} 条${filteredMsg}`,
            details: lines.slice(0, 30).concat((data.filtered_truncated || lines.length > 30) ? ['因长度问题已截断显示'] : []),
          })
        } else {
          showRuleEngineNotice('success', {
            title: '销售商品导入结果',
            message: `导入成功：${withRate.length} 条`,
          })
        }
      } catch (importError: any) {
        if (importError?.response?.data?.code === 10001 && importError?.response?.data?.data) {
          const existingData = importError.response.data.data as ExistingDataResponse
          showRuleEngineConfirm({
            title: '检测到重复待确认数据',
            message: `当前部门该月份存在 ${existingData.old_count} 条待确认数据。是否覆盖旧数据并导入新的 ${existingData.new_count} 条数据？`,
            okText: '覆盖导入',
            cancelText: '取消',
            onOk: async () => {
              const overrideRes = await importSalesProductsOverride({
                department: workspaceDept,
                year: importYear,
                month: importMonth,
                items: withRate,
              })
              setPeriod(`${importYear}-${String(importMonth).padStart(2, '0')}`)
              setIsImportOpen(false)
              setPage(1)
              await loadData(1)
              await loadLanding()
              const d = overrideRes.data.data
              const lines = (d?.filtered_details || []).map(fd => {
                const rows = (fd.source_rows || []).length > 0 ? (fd.source_rows || []).join('、') : '-'
                const reasonText = fd.reason === 'NOT_IN_STAFF' ? '不在系统统计的业务员范围中' : (fd.reason || '-')
                return `失败人：${fd.person_key || '-'}；失败行号：${rows}；失败原因：${reasonText}`
              })
              const filteredMsg = (d?.filtered_count || 0) > 0
                ? `；过滤（人员不存在）${d?.filtered_count} 条`
                : ''
              showRuleEngineNotice('success', {
                title: '覆盖导入结果',
                message: `覆盖导入成功：删除 ${existingData.old_count} 条旧数据，导入 ${d?.imported_count ?? withRate.length} 条新数据${filteredMsg}`,
                details: lines.slice(0, 30).concat((d?.filtered_truncated || lines.length > 30) ? ['因长度问题已截断显示'] : []),
              })
            },
          })
        } else {
          throw importError
        }
      }
    } catch (e: any) {
      showRuleEngineNotice('error', {
        title: '导入失败',
        message: e?.response?.data?.message || e?.message || '导入失败',
      })
    } finally {
      setIsBusy(false)
    }
  }

  const updateField = async (row: SalesProductRow, key: keyof SalesProductRow, value: string) => {
    const payload: Record<string, any> = {}
    const numKeys = new Set<keyof SalesProductRow>([
      'qty', 'pieces_per_box', 'min_price', 'tax_price', 'comm_point', 'operation_point', 'task_target', 'actual_achievement', 'overrall_gross_rate',
    ])
    const dateKeys = new Set<keyof SalesProductRow>(['sale_date', 'start_date', 'end_date'])
    if (numKeys.has(key)) {
      const n = Number(value || 0)
      payload[key] = key === 'actual_achievement' ? round6(n) : round2(n)
    } else if (dateKeys.has(key)) {
      payload[key] = parseDateInput(value)
    } else {
      payload[key] = String(value ?? '')
    }
    try {
      await updateSalesProduct(row.id, payload)
      await loadData()
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || '更新失败')
    }
  }

  const handleConfirm = async () => {
    if (!workspaceDept || !year || !month) return
    try {
      setIsBusy(true)
      const res = await confirmSalesProducts({ department: workspaceDept, year, month })
      setPage(1)
      await loadData(1)
      await loadLanding()
      alert(`确认成功：${res.data.data?.count || 0} 条`)
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || '确认失败')
    } finally {
      setIsBusy(false)
    }
  }

  const handleClearPending = async () => {
    if (!workspaceDept || !year || !month) return
    if (!confirm('确认清空当前部门该月份所有 PENDING 数据？')) return
    try {
      setIsBusy(true)
      const res = await clearPendingSalesProducts({ department: workspaceDept, year, month })
      setPage(1)
      await loadData(1)
      await loadLanding()
      alert(`已清空：${res.data.data?.count || 0} 条`)
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || '清除失败')
    } finally {
      setIsBusy(false)
    }
  }

  const handleDeletePeriodData = async () => {
    if (!workspaceDept || !year || !month) return
    if (!confirm(`确认删除 ${workspaceDept} 在 ${year}-${String(month).padStart(2, '0')} 的全部销售商品配置数据吗？`)) return
    try {
      setIsBusy(true)
      const res = await deleteSalesProductsByPeriod({ department: workspaceDept, year, month })
      setSelectedIds(new Set())
      setPage(1)
      await loadData(1)
      await loadLanding()
      alert(`删除成功：${res.data.data?.count || 0} 条`)
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || '删除失败')
    } finally {
      setIsBusy(false)
    }
  }

  const handleDeleteRow = async (id: number) => {
    if (!confirm('确认删除这条记录？')) return
    try {
      setIsBusy(true)
      await deleteSalesProduct(id)
      setSelectedIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      // 如果当前页只有一条数据且不是第一页，则跳转到上一页
      if (rows.length === 1 && safePage > 1) {
        setPage(safePage - 1)
      }
      await loadData()
      await loadLanding()
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || '删除失败')
    } finally {
      setIsBusy(false)
    }
  }

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) {
      alert('请先选择要删除的记录')
      return
    }
    if (!confirm(`确认删除选中的 ${selectedIds.size} 条记录？`)) return
    try {
      setIsBusy(true)
      await batchDeleteSalesProducts({ ids: Array.from(selectedIds) })
      const deletedCount = selectedIds.size
      setSelectedIds(new Set())
      // 如果删除后当前页可能变空，且不是第一页，则跳转到上一页
      if (rows.length === deletedCount && safePage > 1) {
        setPage(safePage - 1)
      }
      await loadData()
      await loadLanding()
      alert(`删除成功：${deletedCount} 条`)
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || '批量删除失败')
    } finally {
      setIsBusy(false)
    }
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === rows.length && rows.length > 0) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(rows.map((r) => r.id)))
    }
  }

  const toggleSelectRow = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleStatusChange = (newStatus: SalesProductStatus) => {
    setStatus(newStatus)
    setPage(1)
  }

  const handlePeriodChange = (newPeriod: string) => {
    setPeriod(normalizeMonthValue(newPeriod) || newPeriod)
    setPage(1)
  }

  if (!workspaceDept) {
    return (
      <DepartmentLanding
        title="销售商品配置部门首页"
        description="请先选择要维护的部门，再进入销售商品模板下载、导入、编辑和确认。"
        itemLabel="商品导入数据"
        departments={departments}
        counts={counts}
        onSelect={(d) => setWorkspaceDept(d)}
        allowOrgEditing={false}
        onOpenOrgManager={() => {
          window.location.hash = '#staff_maintenance'
        }}
        orgManagerLabel={'\u53bb\u7ec4\u7ec7\u67b6\u6784\u7ef4\u62a4'}
        loading={landingLoading}
        error={landingError}
      />
    )
  }

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
      {!isEmbedded && (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-xl flex items-center justify-center shadow-md">
            <Package className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-black text-gray-900">销售商品配置</h2>
            <p className="text-xs text-gray-400">导入、编辑并确认销售商品数据</p>
          </div>
        </div>
      )}
      {!isEmbedded && (
        <button onClick={() => setWorkspaceDept(null)} className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium hover:bg-gray-50 transition">
          <ArrowLeft className="w-4 h-4 inline mr-1" /> 返回部门首页
        </button>
      )}
      </div>

      {/* 部门标签 */}
      {!isEmbedded && (
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-400">当前部门：</span>
        <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-full px-3 py-1">
          {workspaceDept}
        </span>
      </div>
      )}

      {/* 操作栏 */}
      <div className="bg-white rounded-2xl border border-gray-200 py-3 px-4 flex flex-wrap items-end gap-3 shadow-sm">
        <div className="flex-1 min-w-[200px]">
          <div className="text-xs font-bold text-gray-500 mb-1">维护月份</div>
          <MonthDimensionPicker value={period} onChange={handlePeriodChange} tone="indigo" />
        </div>
        <div className="flex items-center gap-2">
          <button
            disabled={isBusy}
            onClick={handleDeletePeriodData}
            className="px-4 py-2 rounded-xl border border-red-200 text-red-600 bg-white text-sm font-bold hover:bg-red-50 transition"
          >
            <Trash2 className="w-4 h-4 inline mr-1" /> 删除当月数据
          </button>
          <button onClick={downloadTemplate} className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-sm font-bold hover:bg-gray-50 transition">
            <Download className="w-4 h-4 inline mr-1" /> 下载模板
          </button>
          <button onClick={() => setIsImportOpen(true)} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 transition shadow-sm">
            <Upload className="w-4 h-4 inline mr-1" /> 导入
          </button>
          <button disabled={isBusy} onClick={handleClearPending} className="px-4 py-2 rounded-xl border border-red-200 text-red-600 bg-white text-sm font-bold hover:bg-red-50 transition">
            <Trash2 className="w-4 h-4 inline mr-1" /> 清除待确认
          </button>
          <button disabled={isBusy} onClick={handleConfirm} className="px-4 py-2 rounded-xl border border-emerald-200 text-emerald-700 bg-white text-sm font-bold hover:bg-emerald-50 transition">
            <CheckCircle2 className="w-4 h-4 inline mr-1" /> 确认
          </button>
        </div>
      </div>

      {/* 错误提示 */}
      {error && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-xs font-bold rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {/* 筛选栏 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">状态：</span>
          <select value={status} onChange={(e) => handleStatusChange(e.target.value as SalesProductStatus)} className="border border-gray-200 rounded-lg px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition bg-white">
            <option value="ALL">全部</option>
            <option value="PENDING">待处理</option>
            <option value="CONFIRMED">已完成</option>
          </select>
        </div>
        {selectedIds.size > 0 && (
          <button
            disabled={isBusy}
            onClick={handleBatchDelete}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-red-200 text-red-600 bg-white text-sm font-bold hover:bg-red-50 transition"
          >
            <Trash2 className="w-4 h-4" /> 删除选中 ({selectedIds.size})
          </button>
        )}
      </div>

      {/* 数据表格 */}
      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 bg-white rounded-2xl border-2 border-dashed border-gray-200 gap-3">
          <Package className="w-12 h-12 text-gray-200" />
          <p className="font-bold text-gray-400">暂无数据</p>
          <p className="text-xs text-gray-300">请点击"导入"按钮上传数据</p>
        </div>
      ) : (
        <>
          {/* 表格容器 - 支持横向和竖向滚动 */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            {/* 横向滚动容器 - 数据始终一行展示 */}
            <div className="w-full overflow-x-auto overflow-y-auto max-h-[500px] custom-scrollbar">
              <table className="min-w-max text-sm text-left whitespace-nowrap border-collapse">
                <thead className="bg-gray-50 border-b border-gray-100 sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3.5 text-center w-12 shrink-0 bg-gray-50">
                      <input
                        type="checkbox"
                        checked={rows.length > 0 && selectedIds.size === rows.length}
                        onChange={toggleSelectAll}
                        className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </th>
                    {COLUMNS.map((c) => (
                      <th
                        key={c}
                        className={`px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wide bg-gray-50 ${c === 'is_participating' ? 'min-w-[6.5rem]' : ''}`}
                      >
                        {COLUMN_LABELS[c]}
                      </th>
                    ))}
                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wide bg-gray-50 whitespace-nowrap">状态</th>
                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wide min-w-[5rem] bg-gray-50">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {rows.map((r) => (
                    <tr key={r.id} className={`hover:bg-gray-50/60 transition-colors ${selectedIds.has(r.id) ? 'bg-indigo-50/30' : ''}`}>
                      <td className="px-4 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(r.id)}
                          onChange={() => toggleSelectRow(r.id)}
                          className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        />
                      </td>
                      {COLUMNS.map((c) => {
                        const editable = r.status === 'PENDING' && !['year', 'month', 'achievement_rate'].includes(c)
                        const value = c === 'sale_date' || c === 'start_date' || c === 'end_date'
                          ? toDateInputValue((r as any)[c])
                          : (c === 'actual_achievement' || c === 'achievement_rate')
                            ? formatSixForDisplay((r as any)[c])
                            : String((r as any)[c] ?? '').trim()
                        return (
                          <td
                            key={c}
                            className={`px-5 py-4 ${c === 'is_participating' ? 'min-w-[6.5rem]' : ''}`}
                          >
                            {editable && c === 'is_participating' ? (
                              <select
                                value={value === '是' || value === '否' ? value : parseParticipatingToYesNo(value)}
                                onChange={(e) => { void updateField(r, c as keyof SalesProductRow, e.target.value) }}
                                className="min-w-[5.5rem] w-full max-w-[8rem] border border-gray-200 rounded-lg px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition"
                              >
                                <option value="是">是</option>
                                <option value="否">否</option>
                              </select>
                            ) : editable && (c === 'sale_date' || c === 'start_date' || c === 'end_date') ? (
                              <input
                                type="date"
                                defaultValue={value}
                                onBlur={(e) => { void updateField(r, c as keyof SalesProductRow, e.target.value) }}
                                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition"
                              />
                            ) : editable ? (
                              <input
                                defaultValue={value}
                                onBlur={(e) => { void updateField(r, c as keyof SalesProductRow, e.target.value) }}
                                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition"
                              />
                            ) : (
                              <span className="text-gray-700">{value}</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="px-5 py-4">
                        <StatusBadge status={r.status as SalesProductStatus} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1">
                          <button
                            disabled={isBusy}
                            onClick={() => void handleDeleteRow(r.id)}
                            className="p-1.5 hover:bg-red-50 rounded-lg text-gray-300 hover:text-red-500 transition disabled:opacity-50"
                            title="删除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          {r.status === 'PENDING' && (
                            <span className="text-gray-300" title="编辑后自动保存">
                              <Save className="w-4 h-4" />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 分页控件 */}
          <div className="flex items-center justify-between px-4 py-3 bg-white rounded-2xl border border-gray-200 shadow-sm mt-4">
            <div className="text-xs text-gray-500">
              共 {total} 条 · 第 {safePage} / {totalPages} 页
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400 whitespace-nowrap">每页</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    const next = Number(e.target.value)
                    setPageSize(next)
                    setPage(1)
                  }}
                  className="border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none bg-white"
                >
                  {pageSizeOptions.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <button
                disabled={safePage <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className={`px-3 py-1.5 text-xs rounded-lg border transition ${safePage <= 1 ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100'}`}
              >
                上一页
              </button>
              <button
                disabled={safePage >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className={`px-3 py-1.5 text-xs rounded-lg border transition ${safePage >= totalPages ? 'text-gray-300 bg-gray-50 cursor-not-allowed' : 'hover:bg-gray-100'}`}
              >
                下一页
              </button>
            </div>
          </div>
        </>
      )}

      <ExcelImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        title="销售商品导入"
        expectedColumns={[...TEMPLATE_HEADERS]}
        onImport={handleImportRows}
      />
    </div>
  )
}
