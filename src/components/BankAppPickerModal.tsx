import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Search, Smartphone, X } from 'lucide-react';
import {
  buildVietQrDeeplinkUrl,
  FALLBACK_BANK_DEEPLINK_APPS,
  fetchVietQrBankApps,
  findBankByCode,
  getRecentBankAppId,
  setRecentBankAppId,
  stripVietnameseAccents,
  type BankDeeplinkApp,
} from '../lib/vietqr';
import { formatVND } from '../lib/splitting';

interface Props {
  open: boolean;
  bankCode: string;
  accountNumber: string;
  accountName?: string;
  amount: number;
  description: string;
  onClose: () => void;
  onLaunched?: (appName: string) => void;
}

function BankAppAvatar({ app }: { app: BankDeeplinkApp }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (app.appLogo && !imgFailed) {
    return (
      <div className="w-11 h-11 rounded-2xl bg-white border border-rose-100/80 dark:border-[#3A2E4D] overflow-hidden flex items-center justify-center shrink-0 p-1">
        <img
          src={app.appLogo}
          alt={app.appName}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain rounded-xl"
        />
      </div>
    );
  }

  return (
    <div
      className="w-11 h-11 rounded-2xl flex items-center justify-center text-white font-display font-extrabold text-[11px] tracking-tight shrink-0 shadow-xs"
      style={{ backgroundColor: app.brandColor || '#F43F5E' }}
    >
      {(app.shortBadge || app.appId.toUpperCase()).slice(0, 4)}
    </div>
  );
}

export function BankAppPickerModal({
  open,
  bankCode,
  accountNumber,
  accountName,
  amount,
  description,
  onClose,
  onLaunched,
}: Props) {
  const [apps, setApps] = useState<BankDeeplinkApp[]>(FALLBACK_BANK_DEEPLINK_APPS);
  const [query, setQuery] = useState('');
  const [recentAppId, setRecentAppId] = useState<string>(() => getRecentBankAppId());

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setRecentAppId(getRecentBankAppId());
    let active = true;
    fetchVietQrBankApps().then((list) => {
      if (active && list.length > 0) {
        setApps(list);
      }
    });
    return () => {
      active = false;
    };
  }, [open]);

  const recipientBank = useMemo(() => findBankByCode(bankCode), [bankCode]);

  const filteredApps = useMemo(() => {
    const q = stripVietnameseAccents(query).toLowerCase();
    const matched = !q
      ? apps
      : apps.filter((app) => {
          const hay = stripVietnameseAccents(
            `${app.appName} ${app.bankName} ${app.appId} ${app.shortBadge || ''}`
          ).toLowerCase();
          return hay.includes(q);
        });

    if (!recentAppId) return matched;
    const recent = matched.find((a) => a.appId.toLowerCase() === recentAppId.toLowerCase());
    if (!recent) return matched;
    return [recent, ...matched.filter((a) => a.appId.toLowerCase() !== recentAppId.toLowerCase())];
  }, [apps, query, recentAppId]);

  if (!open) return null;

  const handleSelectApp = (app: BankDeeplinkApp) => {
    setRecentBankAppId(app.appId);
    setRecentAppId(app.appId);

    const deeplinkUrl = buildVietQrDeeplinkUrl({
      appId: app.appId,
      deeplinkBase: app.deeplink,
      bankCode,
      accountNumber,
      accountName,
      amount,
      description,
    });

    // Best-effort copy account number so user has instant fallback if bank app isn't installed
    try {
      if (navigator.clipboard && accountNumber) {
        void navigator.clipboard.writeText(accountNumber);
      }
    } catch {
      // ignore clipboard error
    }

    onLaunched?.(app.appName);
    window.location.assign(deeplinkUrl);
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-2xl flex flex-col max-h-[86dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle on mobile */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="w-10 h-1 rounded-full bg-rose-200 dark:bg-[#3A2E4D]" />
        </div>

        {/* Header */}
        <div className="px-5 pt-3.5 pb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
              Chọn ứng dụng ngân hàng
            </h3>
            <p className="text-[11px] text-[#564664] dark:text-[#A495B5] truncate mt-0.5">
              Tự điền sẵn STK, số tiền & nội dung chuyển khoản
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-full bg-rose-50 dark:bg-[#2A2236] hover:bg-rose-100 dark:hover:bg-[#352B45] flex items-center justify-center text-[#564664] dark:text-[#C5B7D6] shrink-0 transition-colors"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Pre-filled Transfer Summary Pill */}
        <div className="px-5 pb-3">
          <div className="rounded-2xl bg-[#FFF7F3] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                {recipientBank?.shortName || bankCode} ·{' '}
                <span className="font-mono">{accountNumber}</span>
              </div>
              <div className="text-[11px] text-[#564664] dark:text-[#A495B5] truncate">
                {description || 'Chuyển khoản ChiaNhanh'}
              </div>
            </div>
            {amount > 0 && (
              <div className="font-mono text-sm font-extrabold text-rose-600 dark:text-rose-400 whitespace-nowrap shrink-0 tabular-nums">
                {formatVND(amount)}
              </div>
            )}
          </div>
        </div>

        {/* Search bar */}
        <div className="px-5 pb-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8C7B9B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm ứng dụng Ngân hàng"
              className="w-full h-11 pl-10 pr-9 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-200/80 dark:border-[#382C4A] text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#8C7B9B]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Bank App List */}
        <div className="flex-1 overflow-y-auto px-3 pb-5 space-y-1 pb-safe">
          {filteredApps.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Smartphone className="w-7 h-7 mx-auto text-[#8C7B9B]" />
              <p className="text-xs text-[#564664] dark:text-[#A495B5]">
                Không tìm thấy ứng dụng ngân hàng phù hợp.
              </p>
            </div>
          ) : (
            filteredApps.map((app) => {
              const isRecent = recentAppId.toLowerCase() === app.appId.toLowerCase();
              return (
                <button
                  key={app.appId}
                  type="button"
                  onClick={() => handleSelectApp(app)}
                  className="w-full px-3 py-2.5 rounded-2xl hover:bg-[#FFF7F3] dark:hover:bg-[#2A2236] active:scale-[0.99] transition-all flex items-center gap-3.5 text-left"
                >
                  <BankAppAvatar app={app} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                        {app.appName}
                      </span>
                      {isRecent && (
                        <span className="text-[10px] font-bold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 px-1.5 py-0.5 rounded-md whitespace-nowrap shrink-0">
                          Gần đây
                        </span>
                      )}
                    </div>
                    {app.bankName && (
                      <div className="text-xs text-[#564664] dark:text-[#A495B5] truncate mt-0.5">
                        {app.bankName}
                      </div>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#8C7B9B] shrink-0" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
