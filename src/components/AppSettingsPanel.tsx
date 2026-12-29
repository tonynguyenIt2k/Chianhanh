import React from 'react';
import {
  Bell,
  BellOff,
  ChevronRight,
  Download,
  Landmark,
  LogOut,
  Moon,
  Smartphone,
  Sun,
} from 'lucide-react';
import type { UserProfile } from '../types/models';
import { getAvatarInitials, getPastelAvatarClass } from './CuteBrandMark';
import { PWAInstallButton } from './PWAControls';
import { useApkRelease } from '../hooks/useApkRelease';

interface AppSettingsPanelProps {
  profile: UserProfile | null;
  userEmail: string | null | undefined;
  userDisplayName: string | null | undefined;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  browserAlertsEnabled: boolean;
  onToggleBrowserAlerts: () => void;
  onOpenBankSettings: () => void;
  onLogout: () => void;
}

export function AppSettingsPanel({
  profile,
  userEmail,
  userDisplayName,
  theme,
  onToggleTheme,
  browserAlertsEnabled,
  onToggleBrowserAlerts,
  onOpenBankSettings,
  onLogout,
}: AppSettingsPanelProps) {
  const { apkUrl, latestVersion, releaseUrl } = useApkRelease();
  const displayName = profile?.displayName || userDisplayName || 'Tài khoản ChiaNhanh';
  const avatarSeed = displayName || userEmail || 'U';
  const bankConfigured = Boolean(profile?.bankCode && profile?.bankAccount);

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* 1. Account & VietQR Bank Card */}
      <section className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-12 h-12 rounded-2xl text-sm font-display font-extrabold flex items-center justify-center shrink-0 ring-2 ring-rose-100 dark:ring-[#332842] ${getPastelAvatarClass(
              avatarSeed
            )}`}
          >
            {getAvatarInitials(avatarSeed)}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
              {displayName}
            </h2>
            {userEmail && (
              <p className="text-xs text-[#7D6B8B] dark:text-[#B4A3C8] truncate">{userEmail}</p>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-rose-100/80 dark:border-[#2F253D]">
          <button
            type="button"
            onClick={onOpenBankSettings}
            className="w-full p-3 -mx-1 rounded-2xl hover:bg-rose-50/75 dark:hover:bg-[#2A2236] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-2xl bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Landmark className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                  Tài khoản ngân hàng VietQR
                </div>
                <div className="text-xs text-[#7D6B8B] dark:text-[#B4A3C8] truncate font-mono">
                  {bankConfigured
                    ? `${profile?.bankCode} · ${profile?.bankAccount}`
                    : 'Chưa cấu hình — chạm để thêm mã nhận tiền'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#9A89A8] shrink-0" />
          </button>
        </div>
      </section>

      {/* 2. Appearance & Instant Notifications */}
      <section className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-5 space-y-2">
        <h3 className="text-xs font-display font-bold uppercase tracking-wider text-[#8C7B9B] dark:text-[#9A8AAC] px-1 mb-1">
          Hiển thị &amp; Thông báo
        </h3>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full p-3 rounded-2xl hover:bg-rose-50/75 dark:hover:bg-[#2A2236] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
              {theme === 'dark' ? (
                <Sun className="w-4.5 h-4.5 text-amber-400" />
              ) : (
                <Moon className="w-4.5 h-4.5" />
              )}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                Giao diện hiển thị
              </div>
              <div className="text-xs text-[#7D6B8B] dark:text-[#B4A3C8] truncate">
                {theme === 'dark' ? 'Đang dùng chế độ Tối' : 'Đang dùng chế độ Sáng'}
              </div>
            </div>
          </div>
          <span
            role="switch"
            aria-checked={theme === 'dark'}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              theme === 'dark' ? 'bg-rose-500' : 'bg-rose-200 dark:bg-[#3A2E4D]'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                theme === 'dark' ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleBrowserAlerts}
          className="w-full p-3 rounded-2xl hover:bg-rose-50/75 dark:hover:bg-[#2A2236] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-500 dark:text-rose-300 flex items-center justify-center shrink-0">
              {browserAlertsEnabled ? (
                <Bell className="w-4.5 h-4.5" />
              ) : (
                <BellOff className="w-4.5 h-4.5 text-[#8C7B9B]" />
              )}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                Thông báo thay đổi tức thì
              </div>
              <div className="text-xs text-[#7D6B8B] dark:text-[#B4A3C8] truncate">
                Báo ngay khi có khoản chi, thanh toán hoặc yêu cầu duyệt
              </div>
            </div>
          </div>
          <span
            role="switch"
            aria-checked={browserAlertsEnabled}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              browserAlertsEnabled ? 'bg-teal-500' : 'bg-rose-200 dark:bg-[#3A2E4D]'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                browserAlertsEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </span>
        </button>
      </section>

      {/* 3. Android APK Download & App Install */}
      <section className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-xs font-display font-bold uppercase tracking-wider text-[#8C7B9B] dark:text-[#9A8AAC]">
            Ứng dụng Android &amp; Tải xuống
          </h3>
          {latestVersion && (
            <span className="text-[11px] font-mono font-bold text-rose-500 dark:text-rose-300">
              v{latestVersion}
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-rose-50/60 dark:bg-[#191423] border border-rose-100/80 dark:border-[#2F253D]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-500 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                ChiaNhanh Android Native (.APK)
              </div>
              <p className="text-xs text-[#6B5A7A] dark:text-[#B4A3C8]">
                Tải file APK trực tiếp — hỗ trợ Widget, tự khớp ngân hàng &amp; thông báo gốc.
              </p>
            </div>
          </div>

          {apkUrl ? (
            <a
              href={apkUrl}
              download="ChiaNhanh-latest.apk"
              className="h-10 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.98] text-white text-xs font-display font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all"
            >
              <Download className="w-4 h-4" />
              Tải APK
            </a>
          ) : (
            <PWAInstallButton variant="compact" className="h-10 px-4 rounded-2xl" />
          )}
        </div>

        {releaseUrl && (
          <a
            href={releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#7D6B8B] dark:text-[#B4A3C8] hover:text-rose-500 dark:hover:text-rose-300 px-1 transition-colors"
          >
            Xem danh sách phiên bản trên GitHub Releases
            <ChevronRight className="w-3.5 h-3.5" />
          </a>
        )}
      </section>

      {/* 4. Sign Out */}
      <section className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-200/80 dark:border-rose-900/50 p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-bold text-rose-600 dark:text-rose-400">Đăng xuất</div>
          <p className="text-xs text-[#6B5A7A] dark:text-[#A495B5] truncate">
            Đăng xuất tài khoản khỏi thiết bị này.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="h-10 px-4 rounded-2xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Đăng xuất
        </button>
      </section>
    </div>
  );
}
