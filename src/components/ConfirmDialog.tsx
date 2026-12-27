import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận xóa',
  cancelLabel = 'Hủy',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setBusy(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  const isWarning = tone === 'warning';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#16121C]/60 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full sm:max-w-sm rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-2xl overflow-hidden p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              isWarning
                ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
            }`}
          >
            {isWarning ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <Trash2 className="w-5 h-5" />
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Đóng"
            className="w-9 h-9 -mr-1 -mt-1 flex items-center justify-center rounded-xl text-[#8C7B9B] hover:text-[#2D2235] dark:hover:text-[#FFF8FB] hover:bg-rose-50 dark:hover:bg-[#282035] transition-colors disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3
            id="confirm-dialog-title"
            className="text-base font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB]"
          >
            {title}
          </h3>
          <p
            id="confirm-dialog-desc"
            className="text-sm text-[#564664] dark:text-[#C5B7D6] leading-relaxed"
          >
            {description}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-11 px-4 rounded-2xl border border-rose-200/80 dark:border-[#3A2F4B] bg-white dark:bg-[#282035] hover:bg-rose-50 dark:hover:bg-[#322742] text-sm font-display font-bold text-[#564664] dark:text-[#E5DBF0] transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirm}
            className={`h-11 px-4 rounded-2xl text-sm font-display font-bold text-white transition-all active:scale-[0.98] disabled:opacity-60 ${
              isWarning
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 shadow-md shadow-amber-500/25'
                : 'bg-gradient-to-r from-rose-500 to-pink-600 hover:brightness-105 shadow-md shadow-rose-500/25'
            }`}
          >
            {busy ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
