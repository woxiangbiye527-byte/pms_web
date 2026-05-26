import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { message } from 'antd'
import { DepartmentLanding } from '@/components/department/DepartmentLanding'
import { getDepartments, getStaff, type BackendStaff } from '@/api/staffApi'

const StaffMaintenancePage: React.FC = () => {
  const [departments, setDepartments] = useState<string[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const loadOrgData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [deptRes, staffRes] = await Promise.all([getDepartments(), getStaff()])
      const deptList = deptRes.data.data || []
      const staffRows = (staffRes.data.data || []) as BackendStaff[]
      const nextCounts = staffRows.reduce<Record<string, number>>((acc, row) => {
        const department = String(row.department || '').trim()
        if (!department) return acc
        acc[department] = (acc[department] || 0) + 1
        return acc
      }, {})

      setDepartments(deptList)
      setCounts(nextCounts)
    } catch (loadError) {
      console.error(loadError)
      setError('\u7ec4\u7ec7\u67b6\u6784\u6570\u636e\u52a0\u8f7d\u5931\u8d25\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002')
      message.error('\u7ec4\u7ec7\u67b6\u6784\u6570\u636e\u52a0\u8f7d\u5931\u8d25')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadOrgData()
  }, [loadOrgData, refreshKey])

  const normalizedCounts = useMemo(
    () =>
      departments.reduce<Record<string, number>>((acc, department) => {
        acc[department] = counts[department] || 0
        return acc
      }, {}),
    [counts, departments],
  )

  return (
    <div className="h-full overflow-auto bg-gray-50 p-6">
      <div className="mx-auto max-w-[1500px]">
        <DepartmentLanding
          title={'\u7ec4\u7ec7\u67b6\u6784'}
          description={
            '\u7edf\u4e00\u7ef4\u62a4\u90e8\u95e8\u3001\u5c0f\u7ec4\u3001\u5c97\u4f4d\u3001\u4eba\u5458\u4e0e\u76f4\u5c5e\u4e0a\u7ea7\u7b49\u7ec4\u7ec7\u4e3b\u6570\u636e\u3002\u4e1a\u52a1\u6a21\u5757\u4ec5\u5f15\u7528\u8fd9\u91cc\u7684\u7ec4\u7ec7\u4fe1\u606f\uff0c\u4e0d\u518d\u5206\u6563\u65b0\u589e\u6216\u7f16\u8f91\u90e8\u95e8\u3002'
          }
          itemLabel={'\u4eba\u5458'}
          departments={departments}
          counts={normalizedCounts}
          onSelect={() => {}}
          loading={loading}
          error={error}
          cardActionMode="edit"
          onDepartmentsChanged={() => setRefreshKey(value => value + 1)}
        />
      </div>
    </div>
  )
}

export default StaffMaintenancePage
