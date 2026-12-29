import React, { useState } from 'react';
import {
  Download,
  LayoutGrid,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useApkRelease } from '../hooks/useApkRelease';
import { CuteBrandMark } from './CuteBrandMark';

interface PWAInstallButtonProps {
  variant?: 'button' | 'menu-item' | 'compact';
  className?: string;
  onActionDone?: () => void;
}

function triggerDirectApkDownload(url: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ChiaNhanh-latest.apk';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function PWAInstallButton({
  variant = 'button',
  className = '',
  onActionDone,
}: PWAInstallButtonProps) {
  const { isInstallable, isIOS, install } = usePWAInstall();
  const { apkUrl, latestVersion } = useApkRelease();
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  const isNativeAndroidApk =
    typeof window !== 'undefined' && Boolean(window.ChiaNhanhAndroid?.isNativeApp?.());

  if (isNativeAndroidApk) {
    return null;
  }

  const canDownloadApkDirect = Boolean(apkUrl && !isIOS);

  const handleClick = async () => {
    if (canDownloadApkDirect && apkUrl) {
      triggerDirectApkDownload(apkUrl);
      onActionDone?.();
      return;
    }

    if (isIOS) {
      setShowGuide(true);
      return;
    }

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

  const handlePwaDirectInstall = async () => {
    if (!isInstallable) return;
    setInstalling(true);
    try {
      await install();
    } finally {
      setInstalling(false);
      setShowGuide(false);
      onActionDone?.();
    }
  };

  const primaryLabel = isIOS
    ? 'Cài ứng dụng về máy'
    : latestVersion
    ? `Tải xuống APK (v${latestVersion})`
    : 'Tải xuống APK';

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
          {installing ? 'Đang mở cài đặt...' : primaryLabel}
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
        <span>{installing ? 'Đang cài...' : isIOS ? 'Tải app' : 'Tải APK'}</span>
      </button>
    ) : (
      <button
        type="button"
        disabled={installing}
        onClick={handleClick}
        className={`h-12 px-5 rounded-2xl border border-rose-200/85 dark:border-[#342942] bg-white/90 dark:bg-[#211A2B] text-[#4C3D58] dark:text-[#E5DAF0] hover:bg-rose-50/75 dark:hover:bg-[#2A2237] active:scale-[0.98] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${className}`}
      >
        <Download className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
        <span>{installing ? 'Đang mở cài đặt...' : primaryLabel}</span>
      </button>
    );

  return (
    <>
      {trigger}

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#16121C]/55 backdrop-blur-xs p-4"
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
                  <h3 className="text-base font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                    Cài ChiaNhanh về máy
                  </h3>
                  <p className="text-xs text-[#847292] dark:text-[#A495B5]">
                    Mở toàn màn hình &amp; hỗ trợ Widget nhanh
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

            {apkUrl && !isIOS && (
              <div className="rounded-2xl bg-rose-50/75 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/25 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] inline-flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-rose-500" />
                    Bản cài Android (.APK)
                  </span>
                  {latestVersion && (
                    <span className="text-[11px] font-mono font-semibold text-rose-600 dark:text-rose-300">
                      v{latestVersion}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6B5A7A] dark:text-[#C4B6D4] leading-relaxed">
                  Tích hợp sẵn <strong>Widget màn hình chính</strong> để thêm khoản chi hoặc mở Sổ nợ chỉ với 1 chạm.
                </p>
                <a
                  href={apkUrl}
                  download="ChiaNhanh-latest.apk"
                  onClick={() => {
                    setShowGuide(false);
                    onActionDone?.();
                  }}
                  className="w-full h-10 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white text-xs font-display font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải file APK mới nhất
                </a>
              </div>
            )}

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
                    Mở trên <strong>Chrome / Edge</strong> rồi chọn <strong>Cài đặt ứng dụng</strong>, hoặc deploy repo qua GitHub để nút này tải trực tiếp file <strong>.APK</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                    <LayoutGrid className="w-4 h-4" />
                  </span>
                  <span>
                    Sau khi cài APK trên Android, chạm giữ màn hình chính → <strong>Widget</strong> → chọn <strong>ChiaNhanh</strong>.
                  </span>
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2">
              {isInstallable && (
                <button
                  type="button"
                  disabled={installing}
                  onClick={handlePwaDirectInstall}
                  className="flex-1 h-11 rounded-2xl border border-rose-200 dark:border-[#342942] bg-rose-50/70 dark:bg-[#2A2236] hover:bg-rose-100/70 text-[#4C3D58] dark:text-[#F2EBF8] text-sm font-display font-bold transition-colors cursor-pointer"
                >
                  Cài nhanh PWA
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowGuide(false);
                  onActionDone?.();
                }}
                className="flex-1 h-11 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white text-sm font-display font-bold transition-colors cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function ApkUpdateBanner() {
  const { hasUpdate, isAndroid, latestVersion, apkUrl, dismissUpdate } = useApkRelease();

  if (!hasUpdate || !isAndroid || !apkUrl) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[64] w-[calc(100vw-2rem)] max-w-md rounded-2xl bg-white/95 dark:bg-[#221B2D]/95 backdrop-blur-md border border-rose-200/80 dark:border-rose-500/30 shadow-2xl px-4 py-3 flex items-center gap-3 list-item-enter"
    >
      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-pink-500 text-white flex items-center justify-center shrink-0">
        <Sparkles className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
          Có bản APK mới v{latestVersion}
        </p>
        <p className="text-[11px] text-[#7D6B8B] dark:text-[#B4A3C8] truncate">
          Cập nhật tự động từ GitHub Releases
        </p>
      </div>
      <a
        href={apkUrl}
        download="ChiaNhanh-latest.apk"
        className="h-8 px-3 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white text-xs font-display font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        Tải ngay
      </a>
      <button
        type="button"
        aria-label="Ẩn thông báo cập nhật"
        onClick={dismissUpdate}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-[#8C7B9B] hover:bg-rose-50 dark:hover:bg-[#2E253C] shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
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
