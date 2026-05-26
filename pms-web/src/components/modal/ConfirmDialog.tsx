import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  saveText?: string;
  confirmVariant?: 'danger' | 'primary';
  showSaveButton?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onSave?: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmText = '确认',
  cancelText = '取消',
  saveText = '保存',
  confirmVariant = 'danger',
  showSaveButton = false,
  onConfirm,
  onCancel,
  onSave,
}) => {
  if (!isOpen) return null;

  const dialogContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center">
      {/* 背景遮罩 */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onCancel}
      />

      {/* 弹框内容 */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden animate-fade-in">
        {/* 头部 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            {confirmVariant === 'danger' && (
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
            )}
            <h3 className="text-lg font-bold text-gray-900">{title}</h3>
          </div>
          <button
            onClick={onCancel}
            className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        {/* 内容 */}
        <div className="px-6 py-5">
          <p className="text-gray-600 leading-relaxed">{message}</p>
        </div>

        {/* 按钮 */}
        <div className="flex items-center justify-between px-6 py-4 bg-gray-50 border-t border-gray-100">
          {showSaveButton ? (
            <>
              {/* 最左边：不保存（红色） */}
              <button
                onClick={onConfirm}
                className="px-8 py-2.5 text-sm font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors"
              >
                {confirmText}
              </button>
              {/* 最右边：保存 */}
              <button
                onClick={() => { onSave?.(); }}
                className="px-8 py-2.5 text-sm font-bold text-white rounded-xl transition-colors"
                style={{ backgroundColor: 'rgb(78, 71, 221)' }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgb(67, 57, 196)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'rgb(78, 71, 221)')}
              >
                {saveText}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={onCancel}
                className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
              >
                {cancelText}
              </button>
              <button
                onClick={onConfirm}
                className={`px-5 py-2.5 text-sm font-bold text-white rounded-xl transition-colors ${
                  confirmVariant === 'danger'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {confirmText}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(dialogContent, document.body);
};

// Hook for easier usage
export const useConfirmDialog = () => {
  const [state, setState] = React.useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText: string;
    cancelText: string;
    saveText: string;
    confirmVariant: 'danger' | 'primary';
    showSaveButton: boolean;
    onConfirm: () => void;
    onSave: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: '确认',
    cancelText: '取消',
    saveText: '保存',
    confirmVariant: 'danger',
    showSaveButton: false,
    onConfirm: () => {},
    onSave: () => {},
  });

  const showConfirm = (options: {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    saveText?: string;
    confirmVariant?: 'danger' | 'primary';
    showSaveButton?: boolean;
    onConfirm: () => void;
    onSave?: () => void;
  }) => {
    setState({
      isOpen: true,
      title: options.title,
      message: options.message,
      confirmText: options.confirmText || '确认',
      cancelText: options.cancelText || '取消',
      saveText: options.saveText || '保存',
      confirmVariant: options.confirmVariant || 'danger',
      showSaveButton: options.showSaveButton || false,
      onConfirm: options.onConfirm,
      onSave: options.onSave || (() => {}),
    });
  };

  const handleClose = () => {
    setState((prev) => ({ ...prev, isOpen: false }));
  };

  const handleConfirm = () => {
    state.onConfirm();
    handleClose();
  };

  const handleSave = () => {
    state.onSave();
    handleClose();
  };

  const dialogProps = {
    isOpen: state.isOpen,
    title: state.title,
    message: state.message,
    confirmText: state.confirmText,
    cancelText: state.cancelText,
    saveText: state.saveText,
    confirmVariant: state.confirmVariant,
    showSaveButton: state.showSaveButton,
    onConfirm: handleConfirm,
    onCancel: handleClose,
    onSave: handleSave,
  };

  return { showConfirm, dialogProps };
};