import React from 'react'
import { Modal, Button } from 'antd'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'

type NoticeType = 'info' | 'success' | 'warning' | 'error'

interface NoticeOptions {
  title: string
  message: string
  details?: string[]
  okText?: string
  width?: number
}

interface ConfirmOptions {
  title: string
  message: string
  details?: string[]
  okText?: string
  cancelText?: string
  width?: number
  onOk: () => void | Promise<void>
  onCancel?: () => void
}

const iconByType: Record<NoticeType, React.ReactNode> = {
  info: <Info className="w-5 h-5 text-indigo-500" />,
  success: <CheckCircle2 className="w-5 h-5 text-emerald-500" />,
  warning: <AlertTriangle className="w-5 h-5 text-amber-500" />,
  error: <XCircle className="w-5 h-5 text-red-500" />,
}

const renderContent = (message: string, details?: string[]) => (
  <div className="py-2">
    <p className="text-gray-600 mb-4 whitespace-pre-wrap">{message}</p>
    {!!details?.length && (
      <div className="bg-gray-50 rounded-lg p-3 space-y-2 max-h-56 overflow-y-auto">
        {details.map((line, idx) => (
          <div key={`${line}-${idx}`} className="bg-white px-3 py-2 rounded-lg border border-gray-100 text-sm text-gray-700">
            {line}
          </div>
        ))}
      </div>
    )}
  </div>
)

export function showRuleEngineNotice(type: NoticeType, options: NoticeOptions) {
  const { title, message, details, okText = '我知道了', width = 520 } = options
  Modal.info({
    icon: null,
    centered: true,
    width,
    title: (
      <div className="flex items-center gap-2">
        {iconByType[type]}
        <span>{title}</span>
      </div>
    ),
    content: renderContent(message, details),
    okText,
  })
}

export function showRuleEngineConfirm(options: ConfirmOptions) {
  const {
    title,
    message,
    details,
    okText = '确认',
    cancelText = '取消',
    width = 520,
    onOk,
    onCancel,
  } = options

  Modal.confirm({
    icon: null,
    centered: true,
    width,
    title: (
      <div className="flex items-center gap-2">
        <AlertTriangle className="w-5 h-5 text-amber-500" />
        <span>{title}</span>
      </div>
    ),
    content: renderContent(message, details),
    okText,
    cancelText,
    okButtonProps: { className: '!bg-indigo-600 !border-indigo-600 hover:!bg-indigo-700 hover:!border-indigo-700' },
    cancelButtonProps: { className: 'hover:!border-gray-300' },
    onOk,
    onCancel,
    footer: (_, { OkBtn, CancelBtn }) => (
      <div className="flex items-center justify-end gap-2">
        <CancelBtn />
        <OkBtn />
      </div>
    ),
  })
}

