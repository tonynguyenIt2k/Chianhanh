import React, { useState } from 'react';
import { Download, MoreVertical, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { CuteBrandMark } from './CuteBrandMark';

interface PWAInstallButtonProps {
  variant?: 'button' | 'menu-item' | 'compact';
  className?: string;
  onActionDone?: () => void;
}

export function PWAInstallButton({
  variant = 'button',
  className = '',
  onActionDone,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  // Already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
        onActionDone?.();
      }
      return;
    }
    setShowGuide(true);
  };

  const trigger =
    variant === 'menu-item' ? (
      <button
        type="button"
        disabled={installing}
        onClick={handleClick}
        className={`w-full px-3 py-2.5 rounded-2xl text-xs font-semibold text-[#564664] dark:text-[#D9CCE6] hover:bg-rose-50/70 dark:hover:bg-[#2A2236] flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50 ${className}`}
      >
        <Download className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
        <span className="truncate">
          {installing ? 'Đang mở cài đặt...' : 'Cài ứng dụng về máy'}
        </span>
      </button>
    ) : variant === 'compact' ? (
      <button
        type="button"
        disabled={installing}
        onClick={handleClick}
        className={`h-9 px-3 rounded-xl border border-rose-200/80 dark:border-[#342942] bg-white/90 dark:bg-[#221B2D] text-xs font-semibold text-[#564664] dark:text-[#E5DAF0] hover:bg-rose-50/80 dark:hover:bg-[#2B2238] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${className}`}
      >
        <Download className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 shrink-0" />
        <span>{installing ? 'Đang cài...' : 'Tải app'}</span>
      </button>
    ) : (
      <button
        type="button"
        disabled={installing}
        onClick={handleClick}
        className={`h-12 px-5 rounded-2xl border border-rose-200/85 dark:border-[#342942] bg-white/90 dark:bg-[#211A2B] text-[#4C3D58] dark:text-[#E5DAF0] hover:bg-rose-50/70 dark:hover:bg-[#2A2237] active:scale-[0.98] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${className}`}
      >
        <Download className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
        <span>{installing ? 'Đang mở cài đặt...' : 'Tải xuống như app'}</span>
      </button>
    );

  return (
    <>
      {trigger}

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => {
            setShowGuide(false);
            onActionDone?.();
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100 dark:border-[#342942] shadow-2xl p-6 space-y-5 list-item-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <CuteBrandMark size="md" />
                <div className="min-w-0">
                  <h3 className="text-base font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                    Cài ChiaNhanh về máy
                  </h3>
                  <p className="text-xs text-[#847292] dark:text-[#A495B5]">
                    Mở toàn màn hình như ứng dụng thật
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng hướng dẫn"
                onClick={() => {
                  setShowGuide(false);
                  onActionDone?.();
                }}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[#8C7B9B] hover:bg-rose-50 dark:hover:bg-[#2A2236] transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-sm text-[#4C3D58] dark:text-[#E5DAF0]">
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Share className="w-4 h-4" />
                  </span>
                  <span>
                    Nhấn biểu tượng <strong>Chia sẻ</strong> ở thanh dưới cùng của trình duyệt Safari.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                    <PlusSquare className="w-4 h-4" />
                  </span>
                  <span>
                    Cuộn xuống và chọn <strong>Thêm vào Màn hình chính</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Smartphone className="w-4 h-4" />
                  </span>
                  <span>
                    Nhấn <strong>Thêm</strong> để mở ChiaNhanh trực tiếp từ màn hình chính.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm text-[#4C3D58] dark:text-[#E5DAF0]">
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                    <MoreVertical className="w-4 h-4" />
                  </span>
                  <span>
                    Mở trực tiếp đường link trang web trên <strong>Chrome / Edge</strong> rồi nhấn biểu tượng <strong>⋮</strong> (hoặc icon cài đặt trên thanh địa chỉ).
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Download className="w-4 h-4" />
                  </span>
                  <span>
                    Chọn <strong>Cài đặt ứng dụng</strong> hoặc <strong>Thêm vào màn hình chính</strong> để dùng mượt toàn màn hình.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => {
                setShowGuide(false);
                onActionDone?.();
              }}
              className="w-full h-11 rounded-2xl bg-[#2D2235] dark:bg-rose-500 hover:bg-[#1E1624] dark:hover:bg-rose-600 text-white text-sm font-display font-bold transition-colors cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[65] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#2D2235] dark:bg-[#2A2236] border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-200 shadow-xl inline-flex items-center gap-2 whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span className="truncate">Đang ngoại tuyến · Đang dùng dữ liệu đã lưu</span>
    </div>
  );
}
