import React, { useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Link2,
  Link2Off,
  QrCode,
  Settings2,
  Smartphone,
  X,
} from 'lucide-react';
import {
  buildVietQRPayload,
  findBankByCode,
  stripVietnameseAccents,
  VIETNAM_BANKS,
} from '../lib/vietqr';
import { formatVND } from '../lib/splitting';
import {
  buildPersonalDebtNoteText,
  buildPersonalDebtShareUrl,
  formatShortDate,
  formatShortK,
  publishOrSyncPersonalDebtSlip,
  revokePersonalDebtSlip,
  updatePersonalDebtAllowDebtorAdd,
} from '../lib/personalDebtService';
import { updateUserProfileBank } from '../lib/firestoreService';
import { useApp } from '../contexts/AppContext';
import { ConfirmDialog } from './ConfirmDialog';
import { BankAppPickerModal } from './BankAppPickerModal';
import type { PersonalDebtEntry, PersonalDebtLedger } from '../types/models';

interface Props {
  ledger: PersonalDebtLedger;
  entries: PersonalDebtEntry[];
  onClose: () => void;
}

export function PersonalDebtSlipModal({ ledger, entries, onClose }: Props) {
  const { user, profile, refreshProfile, pushToast } = useApp();
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  const isTheyOweMe = ledger.direction === 'they_owe_me';
  const remaining = ledger.currentBalance;
  const isSettled = remaining <= 0;

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [allowDebtorAdd, setAllowDebtorAdd] = useState(Boolean(ledger.allowDebtorAdd));
  const [togglingPerm, setTogglingPerm] = useState(false);
  const [editingBank, setEditingBank] = useState(
    Boolean(isTheyOweMe && !isSettled && (!profile?.bankCode || !profile?.bankAccount))
  );
  const [bankCode, setBankCode] = useState(profile?.bankCode || 'MB');
  const [bankAccount, setBankAccount] = useState(profile?.bankAccount || '');
  const [bankAccountName, setBankAccountName] = useState(
    profile?.bankAccountName ||
      stripVietnameseAccents(profile?.displayName || user?.displayName || '').toUpperCase()
  );
  const [savingBank, setSavingBank] = useState(false);

  const shareUrl = ledger.shareToken ? buildPersonalDebtShareUrl(ledger.shareToken) : null;

  const memoText = useMemo(() => {
    const cleanPerson = stripVietnameseAccents(ledger.personName).slice(0, 22);
    return `CHIANHANH ${cleanPerson} TRA NO`.trim().slice(0, 48);
  }, [ledger.personName]);

  const activeBankCode = profile?.bankCode || '';
  const activeBankAccount = profile?.bankAccount || '';
  const activeBankName = profile?.bankAccountName || '';
  const activeBank = findBankByCode(activeBankCode);

  const qrPayload = useMemo(() => {
    if (!isTheyOweMe || isSettled || !activeBankCode || !activeBankAccount) return null;
    return buildVietQRPayload({
      bankCode: activeBankCode,
      accountNumber: activeBankAccount,
      amount: remaining,
      description: memoText,
    });
  }, [isTheyOweMe, isSettled, activeBankCode, activeBankAccount, remaining, memoText]);

  const copyValue = async (key: string, value: string, toastTitle: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      pushToast({ title: toastTitle, tone: 'success' });
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      pushToast({ title: 'Không thể sao chép tự động', tone: 'warning' });
    }
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !bankCode || !bankAccount.trim()) return;
    setSavingBank(true);
    try {
      const cleanAccount = bankAccount.replace(/\s+/g, '');
      const cleanHolder = stripVietnameseAccents(bankAccountName).toUpperCase();
      const displayName = profile?.displayName || user.displayName || 'Người dùng';
      await updateUserProfileBank(user.uid, {
        displayName,
        bankCode,
        bankAccount: cleanAccount,
        bankAccountName: cleanHolder,
      });
      const nextProfile = {
        uid: user.uid,
        displayName,
        email: profile?.email || user.email || '',
        bankCode,
        bankAccount: cleanAccount,
        bankAccountName: cleanHolder,
      };
      refreshProfile(nextProfile);
      // If public link is active, sync updated bank info to slip too
      if (ledger.shareToken) {
        await publishOrSyncPersonalDebtSlip(
          user.uid,
          ledger,
          entries,
          nextProfile,
          user.displayName || 'Chủ sổ'
        );
      }
      setEditingBank(false);
      pushToast({ title: 'Đã lưu tài khoản nhận tiền VietQR', tone: 'success' });
    } catch {
      pushToast({ title: 'Không thể lưu tài khoản ngân hàng', tone: 'warning' });
    } finally {
      setSavingBank(false);
    }
  };

  const handleCreateOrCopyLink = async () => {
    if (!user) return;
    setPublishing(true);
    try {
      const tokenId = await publishOrSyncPersonalDebtSlip(
        user.uid,
        ledger,
        entries,
        profile,
        user.displayName || 'Chủ sổ',
        allowDebtorAdd
      );
      const url = buildPersonalDebtShareUrl(tokenId);
      await copyValue(
        'link',
        url,
        'Đã chép link sổ nợ'
      );
    } catch {
      pushToast({ title: 'Không thể tạo link chia sẻ', tone: 'warning' });
    } finally {
      setPublishing(false);
    }
  };

  const handleToggleDebtorAdd = async () => {
    const nextVal = !allowDebtorAdd;
    setAllowDebtorAdd(nextVal);
    if (!user || !ledger.shareToken) return;
    setTogglingPerm(true);
    try {
      await updatePersonalDebtAllowDebtorAdd(user.uid, ledger, nextVal);
      pushToast({
        title: nextVal ? 'Đã bật quyền tự ghi thêm nợ' : 'Đã tắt quyền tự ghi thêm nợ',
        tone: 'success',
      });
    } catch {
      setAllowDebtorAdd(!nextVal);
      pushToast({ title: 'Không thể cập nhật quyền link', tone: 'warning' });
    } finally {
      setTogglingPerm(false);
    }
  };

  const handleRevokeLink = async () => {
    if (!user || !ledger.shareToken) return;
    setRevoking(true);
    try {
      await revokePersonalDebtSlip(user.uid, ledger);
      setAllowDebtorAdd(false);
      pushToast({ title: 'Đã tắt link xem công khai', tone: 'info' });
    } catch {
      pushToast({ title: 'Không thể tắt link', tone: 'warning' });
    } finally {
      setRevoking(false);
    }
  };

  const handleCopyText = async () => {
    const text = buildPersonalDebtNoteText(
      ledger,
      entries,
      {
        bankCode: activeBank?.shortName || activeBankCode,
        bankAccount: activeBankAccount,
        bankAccountName: activeBankName,
      },
      shareUrl
    );
    await copyValue('text', text, 'Đã sao chép sổ nợ để gửi Zalo / Tin nhắn');
  };

  const handleDownloadSlipPng = () => {
    const qrCanvas = qrWrapperRef.current?.querySelector('canvas');
    const recentLines = entries.slice(-8);
    const hasQr = Boolean(qrCanvas && qrPayload);
    const width = 760;
    const lineHeight = 36;
    const entriesBlockHeight = recentLines.length > 0 ? 52 + recentLines.length * lineHeight : 0;
    const height = (hasQr ? 680 : 340) + entriesBlockHeight;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFF9F5';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(0, 0, width, 12);

    ctx.fillStyle = '#64748b';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText('CHIANHANH · SỔ NỢ CÁ NHÂN', 44, 54);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(ledger.personName, 44, 102);

    ctx.fillStyle = '#475569';
    ctx.font = '500 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      isSettled
        ? 'Trạng thái: Đã tất toán'
        : isTheyOweMe
        ? 'Số dư hiện còn nợ'
        : 'Số dư mình đang nợ',
      44,
      142
    );

    ctx.fillStyle = isSettled ? '#059669' : isTheyOweMe ? '#d97706' : '#e11d48';
    ctx.font = '700 44px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(formatVND(remaining), 44, 200);

    let y = 240;

    if (recentLines.length > 0) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(44, y);
      ctx.lineTo(width - 44, y);
      ctx.stroke();
      y += 32;

      ctx.fillStyle = '#64748b';
      ctx.font = '600 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        entries.length > 8 ? `DIỄN BIẾN GẦN NHẤT (${recentLines.length}/${entries.length} mục)` : 'CHI TIẾT GHI CHÉP',
        44,
        y
      );
      y += 28;

      recentLines.forEach((item, idx) => {
        const sign = idx === 0 && entries.length <= 8 && item.type === 'add' ? '' : item.type === 'add' ? '+' : '-';
        const leftText = `${formatShortDate(item.entryDate)}: ${sign}${formatShortK(item.amount)}${
          item.note ? ` (${item.note.slice(0, 26)})` : ''
        }`;
        const rightText = `= ${formatShortK(item.balanceAfter)}`;

        ctx.fillStyle = '#1e293b';
        ctx.font = '500 20px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(leftText, 44, y);

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 20px ui-monospace, SFMono-Regular, monospace';
        const metrics = ctx.measureText(rightText);
        ctx.fillText(rightText, width - 44 - metrics.width, y);
        y += lineHeight;
      });
    }

    if (hasQr && qrCanvas) {
      y += 18;
      const qrSize = 260;
      const qrX = (width - qrSize) / 2;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.strokeRect(qrX - 16, y - 16, qrSize + 32, qrSize + 32);
      ctx.drawImage(qrCanvas, qrX, y, qrSize, qrSize);
      y += qrSize + 44;

      ctx.fillStyle = '#0f172a';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      const bankLine = `${activeBank?.shortName || activeBankCode} · ${activeBankAccount}`;
      ctx.fillText(bankLine, (width - ctx.measureText(bankLine).width) / 2, y);
      y += 30;

      if (activeBankName) {
        ctx.fillStyle = '#475569';
        ctx.font = '500 18px system-ui, -apple-system, sans-serif';
        ctx.fillText(activeBankName, (width - ctx.measureText(activeBankName).width) / 2, y);
        y += 28;
      }

      ctx.fillStyle = '#64748b';
      ctx.font = '500 16px ui-monospace, SFMono-Regular, monospace';
      const memoLine = `ND: ${memoText}`;
      ctx.fillText(memoLine, (width - ctx.measureText(memoLine).width) / 2, y);
    }

    const link = document.createElement('a');
    link.download = `so-no-${stripVietnameseAccents(ledger.personName).toLowerCase().replace(/\s+/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    pushToast({ title: 'Đã tải ảnh phiếu sổ nợ & VietQR', tone: 'success' });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#16121C]/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Phiếu sổ nợ cá nhân & VietQR"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-2xl overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-rose-200 dark:bg-[#3B2E4E] rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3.5 border-b border-rose-100/90 dark:border-[#332842] shrink-0">
          <div className="min-w-0 pr-2">
            <h3 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
              {isTheyOweMe ? 'Phiếu báo nợ' : 'Phiếu đối chiếu nợ'} · {ledger.personName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#564664] hover:text-[#2D2235] dark:text-[#A495B5] dark:hover:text-[#FFF8FB] hover:bg-rose-50 dark:hover:bg-[#2D243B] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Running Statement Preview Card (Note Style) */}
          <div className="rounded-3xl bg-[#FFF7F3] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-[#564664] dark:text-[#A495B5]">
                  {isSettled
                    ? 'Trạng thái'
                    : isTheyOweMe
                    ? `${ledger.personName} đang nợ bạn`
                    : `Bạn đang nợ ${ledger.personName}`}
                </div>
                <div
                  className={`text-2xl font-bold font-mono tabular-nums mt-0.5 ${
                    isSettled
                      ? 'text-teal-600 dark:text-teal-400'
                      : isTheyOweMe
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-500 dark:text-rose-400'
                  }`}
                >
                  {isSettled ? 'Đã tất toán (0 ₫)' : formatVND(remaining)}
                </div>
              </div>
              {isSettled && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Xong
                </span>
              )}
            </div>

            {entries.length > 0 && (
              <div className="pt-2.5 border-t border-rose-100/90 dark:border-[#332842] space-y-1.5 font-mono text-xs max-h-40 overflow-y-auto">
                {entries.slice(-10).map((item, idx) => {
                  const isFirstInit = idx === 0 && entries.length <= 10 && item.type === 'add';
                  const sign = isFirstInit ? '' : item.type === 'add' ? '+' : '-';
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-2">
                      <span className="text-[#564664] dark:text-[#C5B7D6] truncate">
                        <span className="text-[#8C7B9B] dark:text-[#8E7EA3]">{formatShortDate(item.entryDate)}:</span>{' '}
                        <span
                          className={
                            item.type === 'subtract'
                              ? 'text-teal-600 dark:text-teal-400 font-semibold'
                              : 'text-[#2D2235] dark:text-[#FFF8FB] font-semibold'
                          }
                        >
                          {sign}
                          {formatShortK(item.amount)}
                        </span>
                        {item.note ? (
                          <span className="text-[#8C7B9B] dark:text-[#8E7EA3]"> ({item.note})</span>
                        ) : null}
                      </span>
                      <span className="font-semibold text-[#2D2235] dark:text-[#FFF8FB] shrink-0 tabular-nums">
                        = {formatShortK(item.balanceAfter)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* VietQR Section (when someone owes me & balance > 0) */}
          {isTheyOweMe && !isSettled && (
            <div className="rounded-3xl border border-rose-100/90 dark:border-[#332842] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] min-w-0">
                  <QrCode className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
                  <span className="truncate">VietQR · {formatVND(remaining)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingBank((v) => !v)}
                  className="text-xs font-semibold text-rose-500 dark:text-rose-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Settings2 className="w-3.5 h-3.5 shrink-0" />
                  {editingBank ? 'Đóng' : activeBankAccount ? 'Đổi TK' : 'Cài TK'}
                </button>
              </div>

              {editingBank ? (
                <form onSubmit={handleSaveBank} className="space-y-2.5 pt-1">
                  <select
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs text-[#2D2235] dark:text-[#FFF8FB]"
                  >
                    {VIETNAM_BANKS.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.shortName} — {b.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="Số tài khoản ngân hàng"
                    className="w-full h-10 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs font-mono text-[#2D2235] dark:text-[#FFF8FB]"
                  />
                  <input
                    type="text"
                    value={bankAccountName}
                    onChange={(e) => setBankAccountName(e.target.value)}
                    placeholder="Tên chủ tài khoản (không dấu)"
                    className="w-full h-10 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs uppercase text-[#2D2235] dark:text-[#FFF8FB]"
                  />
                  <button
                    type="submit"
                    disabled={savingBank}
                    className="w-full h-10 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white text-xs font-display font-bold disabled:opacity-50"
                  >
                    {savingBank ? 'Đang lưu...' : 'Lưu tài khoản & Tạo mã QR'}
                  </button>
                </form>
              ) : qrPayload ? (
                <div className="flex flex-col items-center gap-3 pt-1">
                  <div
                    ref={qrWrapperRef}
                    className="p-3.5 bg-white rounded-3xl border border-rose-100/90 shadow-xs"
                  >
                    <QRCodeCanvas value={qrPayload} size={184} level="M" includeMargin={false} />
                  </div>
                  <div className="text-center space-y-0.5">
                    <div className="text-xs font-semibold text-[#2D2235] dark:text-[#FFF8FB]">
                      {activeBank?.shortName || activeBankCode} ·{' '}
                      <span className="font-mono">{activeBankAccount}</span>
                    </div>
                    {activeBankName && (
                      <div className="text-[11px] text-[#564664] dark:text-[#A495B5]">
                        {activeBankName}
                      </div>
                    )}
                    <div className="text-[11px] font-mono text-[#8C7B9B]">ND: {memoText}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBankPickerOpen(true)}
                    className="w-full h-10 px-3.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.99] text-white text-xs font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all"
                  >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>Mở app ngân hàng để CK</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#564664] dark:text-[#A495B5]">
                  Thêm số tài khoản ngân hàng để tự động nhúng mã VietQR vào phiếu báo nợ này.
                </p>
              )}
            </div>
          )}

          {/* Shareable No-Login Public Link */}
          <div className="rounded-3xl border border-rose-100/90 dark:border-[#332842] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-display text-xs font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                Link xem trực tuyến
              </div>
              {shareUrl && (
                <button
                  type="button"
                  disabled={revoking}
                  onClick={() => setConfirmRevoke(true)}
                  className="text-xs font-semibold text-rose-500 dark:text-rose-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Link2Off className="w-3.5 h-3.5 shrink-0" />
                  Tắt link
                </button>
              )}
            </div>

            {shareUrl && (
              <div className="px-3 py-2 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-[11px] font-mono text-[#564664] dark:text-[#C5B7D6] truncate">
                {shareUrl}
              </div>
            )}

            {/* Owner Permission Control: they_owe_me toggle vs i_owe_them automatic rule summary */}
            {isTheyOweMe ? (
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842]">
                <span className="text-xs font-semibold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                  Cho {ledger.personName} gửi ghi thêm (+) (chờ duyệt)
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowDebtorAdd}
                  aria-label="Cho phép ghi thêm khoản nợ qua link"
                  disabled={togglingPerm}
                  onClick={handleToggleDebtorAdd}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-60 ${
                    allowDebtorAdd
                      ? 'bg-gradient-to-r from-rose-500 to-pink-500'
                      : 'bg-rose-200/80 dark:bg-[#3A2E4D]'
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                      allowDebtorAdd ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            ) : (
              <div className="px-3 py-2.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-[11px] leading-relaxed text-[#564664] dark:text-[#C5B7D6]">
                <span className="font-semibold text-[#2D2235] dark:text-[#FFF8FB]">
                  {ledger.personName}
                </span>{' '}
                có thể tự trừ nợ hoặc bấm <span className="font-semibold text-teal-600 dark:text-teal-400">Đã nhận đủ</span> ngay không cần duyệt. Mọi khoản{' '}
                <span className="font-semibold text-amber-600 dark:text-amber-400">ghi thêm (+)</span> sẽ gửi yêu cầu chờ bạn duyệt.
              </div>
            )}

            <button
              type="button"
              disabled={publishing}
              onClick={handleCreateOrCopyLink}
              className="w-full h-10 px-3 rounded-2xl bg-[#201A29] dark:bg-[#FFF8FB] text-white dark:text-[#2D2235] text-xs font-display font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {copiedKey === 'link' ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Đã chép link</span>
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4 shrink-0" />
                  <span>
                    {publishing
                      ? 'Đang tạo link...'
                      : shareUrl
                      ? 'Chép link sổ nợ'
                      : 'Tạo & chép link'}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Copy Text & Download PNG Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-1 pb-safe">
            <button
              type="button"
              onClick={handleCopyText}
              className="h-11 px-2.5 rounded-2xl border border-rose-200/80 dark:border-[#3B2E4E] bg-white dark:bg-[#282035] hover:bg-rose-50 dark:hover:bg-[#322742] text-[#2D2235] dark:text-[#FFF8FB] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {copiedKey === 'text' ? <Check className="w-4 h-4 text-teal-600 shrink-0" /> : <Copy className="w-4 h-4 text-rose-500 shrink-0" />}
              <span>Chép tin nhắn</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSlipPng}
              className="h-11 px-2.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.98] text-white text-xs font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Tải ảnh PNG</span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmRevoke}
        title="Tắt link xem công khai?"
        description="Người đang giữ đường dẫn cũ sẽ không thể xem sổ nợ hoặc tự ghi thêm nợ được nữa."
        confirmLabel="Tắt link"
        tone="warning"
        onCancel={() => setConfirmRevoke(false)}
        onConfirm={async () => {
          await handleRevokeLink();
          setConfirmRevoke(false);
        }}
      />
      <BankAppPickerModal
        open={bankPickerOpen}
        bankCode={activeBankCode}
        accountNumber={activeBankAccount}
        accountName={activeBankName}
        amount={remaining}
        description={memoText}
        onClose={() => setBankPickerOpen(false)}
        onLaunched={(appName) => {
          setBankPickerOpen(false);
          pushToast({
            title: `Đang mở ${appName}`,
            description: 'Thông tin chuyển khoản đã được điền sẵn.',
            tone: 'info',
          });
        }}
      />
    </div>
  );
}
