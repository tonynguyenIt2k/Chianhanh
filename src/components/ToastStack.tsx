import React from 'react';
import { Bell, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export function ToastStack() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-3 inset-x-3 sm:inset-x-auto sm:top-4 sm:right-4 z-[80] sm:w-96 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto rounded-2xl bg-white/95 dark:bg-[#231C2E]/95 backdrop-blur-md border border-rose-100/90 dark:border-[#3A2E4B] cute-card px-4 py-3 flex items-start gap-3"
        >
          <span
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
              t.tone === 'success'
                ? 'bg-teal-100 dark:bg-teal-500/20 text-teal-600 dark:text-teal-300'
                : t.tone === 'warning'
                ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300'
                : 'bg-rose-100 dark:bg-rose-500/20 text-rose-500 dark:text-rose-300'
            }`}
          >
            {t.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : t.tone === 'warning' ? (
              <Info className="w-4 h-4" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
          </span>
          <div className="flex-1 min-w-0 pt-0.5">
            <div className="text-xs font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
              {t.title}
            </div>
            {t.description && (
              <div className="text-xs text-[#746284] dark:text-[#B9AAC8] mt-0.5 leading-snug">
                {t.description}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Đóng thông báo"
            className="text-[#9E8EAD] hover:text-[#2D2235] dark:hover:text-white p-1 rounded-lg shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
