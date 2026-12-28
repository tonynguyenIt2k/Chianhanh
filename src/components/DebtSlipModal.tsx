import React, { useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Link2,
  MinusCircle,
  QrCode,
  Send,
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
import { formatVND, type DebtTransfer } from '../lib/splitting';
import {
  buildDebtShareUrl,
  buildShareUrl,
  createShareLink,
  incrementDebtReminder,
  logQrReminderActivity,
  markDebtPaid,
  recordSettlement,
  submitPendingGroupChange,
  updateMemberBankInfo,
  type ActorInfo,
} from '../lib/firestoreService';
import {
  getDebtPaidAmount,
  getDebtRemainingAmount,
  type DebtRecord,
  type Group,
  type GroupMember,
  type ShareLink,
} from '../types/models';
import { useApp } from '../contexts/AppContext';
import { BankAppPickerModal } from './BankAppPickerModal';

export type DebtSlipSource =
  | { kind: 'direct'; debt: DebtRecord }
  | { kind: 'split'; transfer: DebtTransfer };

interface Props {
  group: Group;
  source: DebtSlipSource;
  creditor: GroupMember | undefined;
  shareLinks: ShareLink[];
  canSettle: boolean;
  canCreateShareLink: boolean;
  canEditCreditorBank: boolean;
  isGuestMode?: boolean;
  requiresApproval?: boolean;
  shareToken?: string;
  actor: ActorInfo;
  onRequestPartialPayment?: () => void;
  onClose: () => void;
}

function formatViDate(dateStr: string): string {
  if (!dateStr || dateStr.length < 10) return dateStr;
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function DebtSlipModal({
  group,
  source,
  creditor,
  shareLinks,
  canSettle,
  canCreateShareLink,
  canEditCreditorBank,
  isGuestMode = false,
  requiresApproval = false,
  shareToken = '',
  actor,
  onRequestPartialPayment,
  onClose,
}: Props) {
  const { pushToast } = useApp();
  const qrWrapperRef = useRef<HTMLDivElement>(null);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);

  const isDirect = source.kind === 'direct';
  const debtorName = isDirect ? source.debt.debtorName : source.transfer.fromMemberName;
  const creditorName = isDirect ? source.debt.creditorName : source.transfer.toMemberName;
  const originalAmount = isDirect ? source.debt.amount : source.transfer.amount;
  const paidAmount = isDirect ? getDebtPaidAmount(source.debt) : 0;
  const remainingAmount = isDirect
    ? getDebtRemainingAmount(source.debt)
    : source.transfer.amount;
  const payments = useMemo(
    () =>
      isDirect && Array.isArray(source.debt.payments)
        ? [...source.debt.payments].sort((a, b) => b.paidDate.localeCompare(a.paidDate))
        : [],
    [isDirect, source]
  );
  const progressPct =
    originalAmount > 0 ? Math.min(100, Math.round((paidAmount / originalAmount) * 100)) : 0;

  const title = isDirect ? source.debt.title : `Thanh toán chia tiền nhóm ${group.name}`;
  const dueDate = isDirect ? source.debt.dueDate : '';
  const note = isDirect ? source.debt.note : '';
  const isPaid = isDirect && (source.debt.status === 'paid' || remainingAmount === 0);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [settling, setSettling] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [editingBank, setEditingBank] = useState(
    Boolean(!isGuestMode && canEditCreditorBank && (!creditor?.bankCode || !creditor?.bankAccount))
  );

  const [bankCode, setBankCode] = useState(creditor?.bankCode || 'MB');
  const [bankAccount, setBankAccount] = useState(creditor?.bankAccount || '');
  const [bankAccountName, setBankAccountName] = useState(
    creditor?.bankAccountName || stripVietnameseAccents(creditor?.name || creditorName).toUpperCase()
  );
  const [savingBank, setSavingBank] = useState(false);

  const memoText = useMemo(() => {
    const cleanTitle = stripVietnameseAccents(isDirect ? source.debt.title : group.name).slice(0, 20);
    const cleanDebtor = stripVietnameseAccents(debtorName).slice(0, 15);
    return `CHIANHANH ${cleanDebtor} ${cleanTitle}`.trim().slice(0, 48);
  }, [isDirect, source, group.name, debtorName]);

  const activeBankCode = creditor?.bankCode || '';
  const activeBankAccount = creditor?.bankAccount || '';
  const activeBank = findBankByCode(activeBankCode);

  // VietQR always encodes the REMAINING unpaid balance!
  const qrPayload = useMemo(() => {
    if (!activeBankCode || !activeBankAccount || remainingAmount <= 0) return null;
    return buildVietQRPayload({
      bankCode: activeBankCode,
      accountNumber: activeBankAccount,
      amount: remainingAmount,
      description: memoText,
    });
  }, [activeBankCode, activeBankAccount, remainingAmount, memoText]);

  const existingGuestLink = useMemo(() => {
    return (
      shareLinks.find((l) => l.active && l.accessMode === 'track') ||
      shareLinks.find((l) => l.active && l.accessMode === 'view') ||
      null
    );
  }, [shareLinks]);

  const ensurePublicDebtUrl = async (): Promise<string | null> => {
    if (isGuestMode) {
      const current = new URL(window.location.href);
      if (isDirect) {
        current.searchParams.set('debt', source.debt.id);
      }
      return current.toString();
    }

    let token = existingGuestLink?.tokenId || null;
    if (!token && canCreateShareLink) {
      const created = await createShareLink(group, 'track', actor);
      token = created.tokenId;
    }
    if (!token) return null;
    return isDirect ? buildDebtShareUrl(token, source.debt.id) : buildShareUrl(token);
  };

  const logReminderSent = async () => {
    if (isGuestMode) return;
    if (isDirect && !isPaid) {
      await incrementDebtReminder(group.id, source.debt, actor);
    } else if (!isDirect) {
      await logQrReminderActivity(group.id, source.transfer, actor);
    }
  };

  const buildReminderText = (shareUrl?: string | null) => {
    const lines = [
      `PHIẾU BÁO NỢ · ${group.name}`,
      `Người cần thanh toán: ${debtorName}`,
      `Người nhận: ${creditorName}`,
      `Nội dung: ${title}`,
    ];
    if (paidAmount > 0) {
      lines.push(`Tổng nợ gốc: ${formatVND(originalAmount)}`);
      lines.push(`Đã trả dần: -${formatVND(paidAmount)} (${payments.length} đợt)`);
      lines.push(`CÒN PHẢI TRẢ: ${formatVND(remainingAmount)}`);
      if (payments.length > 0) {
        const recent = payments
          .slice(0, 5)
          .map((p) => `  • ${formatViDate(p.paidDate)}: -${formatVND(p.amount)}${p.note ? ` (${p.note})` : ''}`);
        lines.push('Lịch sử trả gần đây:');
        lines.push(...recent);
      }
    } else {
      lines.push(`Số tiền: ${formatVND(remainingAmount)}`);
    }
    if (dueDate) lines.push(`Hạn thanh toán: ${formatViDate(dueDate)}`);
    if (note) lines.push(`Ghi chú: ${note}`);
    if (activeBank && activeBankAccount && !isPaid) {
      lines.push(
        `Chuyển khoản: ${activeBank.shortName} · STK ${activeBankAccount}${
          creditor?.bankAccountName ? ` (${creditor.bankAccountName})` : ''
        }`
      );
      lines.push(`Nội dung CK: ${memoText}`);
    }
    if (shareUrl) {
      lines.push(`Xem phiếu & quét VietQR ngay (không cần đăng nhập): ${shareUrl}`);
    }
    return lines.join('\n');
  };

  const handleCopyAccount = async () => {
    if (!activeBankAccount) return;
    try {
      await navigator.clipboard.writeText(activeBankAccount);
      setCopiedKey('acc');
      window.setTimeout(() => setCopiedKey(null), 1800);
      pushToast({ title: 'Đã sao chép số tài khoản', tone: 'success' });
    } catch {
      pushToast({ title: 'Không thể sao chép tự động', tone: 'warning' });
    }
  };

  const handleCopySlipLink = async () => {
    setGeneratingLink(true);
    try {
      const url = await ensurePublicDebtUrl();
      if (!url) {
        pushToast({
          title: 'Chưa có link chia sẻ công khai',
          description: 'Liên hệ người tạo nhóm để bật link Theo dõi/Chỉ xem.',
          tone: 'warning',
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopiedKey('link');
      window.setTimeout(() => setCopiedKey(null), 2000);
      await logReminderSent();
      pushToast({
        title: 'Đã chép link Phiếu báo nợ',
        description: `${debtorName} chỉ cần mở link để xem số dư còn nợ & quét VietQR.`,
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Không thể sao chép link tự động', tone: 'warning' });
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleCopyMessage = async () => {
    setGeneratingLink(true);
    try {
      const url = await ensurePublicDebtUrl();
      const message = buildReminderText(url);
      await navigator.clipboard.writeText(message);
      setCopiedKey('msg');
      window.setTimeout(() => setCopiedKey(null), 2000);
      await logReminderSent();
      pushToast({
        title: isDirect ? 'Đã sao chép tin nhắn nhắc nợ' : 'Đã sao chép tin nhắn hoàn tiền',
        description:
          paidAmount > 0
            ? 'Đã gồm chi tiết số tiền đã trừ dần và số còn lại.'
            : 'Đã kèm đầy đủ thông tin chuyển khoản và đường dẫn VietQR.',
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Không thể sao chép tự động', tone: 'warning' });
    } finally {
      setGeneratingLink(false);
    }
  };

  /**
   * Renders a crisp high-DPI fintech receipt card PNG (with remaining balance, installment log & embedded VietQR).
   */
  const handleDownloadSlipImage = async () => {
    const qrCanvas = qrWrapperRef.current?.querySelector('canvas');
    const visibleHistory = payments.slice(0, 4);
    const extraPaidRows = paidAmount > 0 ? 78 : 0;
    const historyHeight = visibleHistory.length > 0 ? 48 + visibleHistory.length * 34 : 0;
    const width = 760;
    const height = (qrCanvas ? 1050 : 620) + extraPaidRows + historyHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, width, height);

    // Card surface
    const pad = 36;
    const cardW = width - pad * 2;
    const cardH = height - pad * 2;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, cardH, 28);
    ctx.fill();
    ctx.stroke();

    // Header band
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('ChiaNhanh', pad + 36, pad + 56);

    ctx.fillStyle = isPaid ? '#059669' : '#d97706';
    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
    const statusLabel = isPaid ? 'ĐÃ TẤT TOÁN' : paidAmount > 0 ? 'ĐANG TRẢ DẦN' : 'PHIẾU BÁO NỢ';
    const statusW = ctx.measureText(statusLabel).width;
    ctx.fillText(statusLabel, width - pad - 36 - statusW, pad + 54);

    // Group subtitle
    ctx.fillStyle = '#64748b';
    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(group.name.slice(0, 46), pad + 36, pad + 88);

    // Divider
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad + 36, pad + 114);
    ctx.lineTo(width - pad - 36, pad + 114);
    ctx.stroke();

    // Amount highlight box
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(pad + 36, pad + 138, cardW - 72, 136, 20);
    ctx.fill();

    ctx.fillStyle = '#64748b';
    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isPaid ? 'Đã tất toán toàn bộ khoản nợ' : paidAmount > 0 ? 'Số tiền còn phải thanh toán' : 'Số tiền cần thanh toán',
      width / 2,
      pad + 176
    );

    ctx.fillStyle = '#059669';
    ctx.font = '700 46px "JetBrains Mono", monospace';
    ctx.fillText(formatVND(isPaid ? originalAmount : remainingAmount), width / 2, pad + 236);
    ctx.textAlign = 'left';

    // Detail rows
    let y = pad + 322;
    const drawRow = (label: string, val: string, valueColor = '#0f172a') => {
      ctx.fillStyle = '#64748b';
      ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(label, pad + 36, y);

      ctx.fillStyle = valueColor;
      ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(val.slice(0, 38), width - pad - 36, y);
      ctx.textAlign = 'left';
      y += 40;
    };

    drawRow('Người cần trả', debtorName);
    drawRow('Người nhận tiền', creditorName);
    drawRow('Nội dung', title);
    if (paidAmount > 0) {
      drawRow('Tổng nợ gốc', formatVND(originalAmount));
      drawRow('Đã trả dần', `-${formatVND(paidAmount)} (${progressPct}%)`, '#059669');
    }
    if (dueDate) drawRow('Hạn thanh toán', formatViDate(dueDate));
    if (activeBank && activeBankAccount && !isPaid) {
      drawRow('Ngân hàng', `${activeBank.shortName} · ${activeBankAccount}`);
      if (creditor?.bankAccountName) {
        drawRow('Chủ tài khoản', creditor.bankAccountName);
      }
      drawRow('Nội dung CK', memoText);
    }

    // Installment history box
    if (visibleHistory.length > 0) {
      y += 6;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(pad + 36, y - 22, cardW - 72, 34 + visibleHistory.length * 34, 16);
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Lịch sử trả dần theo ngày', pad + 54, y + 6);
      y += 36;

      for (const p of visibleHistory) {
        ctx.fillStyle = '#334155';
        ctx.font = '500 16px "JetBrains Mono", monospace';
        const leftTxt = `${formatViDate(p.paidDate)}${p.note ? ` · ${p.note.slice(0, 22)}` : ''}`;
        ctx.fillText(leftTxt, pad + 54, y);

        ctx.fillStyle = '#059669';
        ctx.font = '700 16px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`-${formatVND(p.amount)}`, width - pad - 54, y);
        ctx.textAlign = 'left';
        y += 34;
      }
    }

    // QR Code section
    if (qrCanvas) {
      const qrSize = 300;
      const qrX = (width - qrSize) / 2;
      const qrY = Math.max(y + 22, height - pad - qrSize - 88);

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 20);
      ctx.fill();
      ctx.stroke();

      ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Quét mã VietQR để thanh toán đúng số dư còn lại', width / 2, qrY + qrSize + 46);
      ctx.textAlign = 'left';
    }

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `PhieuBaoNo_${stripVietnameseAccents(debtorName).replace(/\s+/g, '_')}_${remainingAmount}.png`;
    link.click();

    await logReminderSent();
    pushToast({
      title: 'Đã tải ảnh Phiếu báo nợ',
      description: 'Ảnh đã cập nhật đúng số dư còn nợ & lịch sử trừ dần.',
      tone: 'success',
    });
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditor || !bankAccount.trim()) return;
    setSavingBank(true);
    try {
      await updateMemberBankInfo(
        group.id,
        creditor,
        {
          name: creditor.name,
          bankCode,
          bankAccount: bankAccount.trim(),
          bankAccountName: bankAccountName.trim().toUpperCase(),
        },
        actor
      );
      setEditingBank(false);
      pushToast({
        title: 'Đã lưu tài khoản nhận VietQR',
        description: 'Mã QR thanh toán trên phiếu báo nợ đã sẵn sàng.',
        tone: 'success',
      });
    } finally {
      setSavingBank(false);
    }
  };

  const handleMarkFullyPaid = async () => {
    if (!canSettle || isPaid) return;
    setSettling(true);
    try {
      if (requiresApproval && !isDirect) {
        await submitPendingGroupChange({
          groupId: group.id,
          changeType: 'settlement_create',
          shareToken,
          proposerUid: shareToken ? '' : actor.uid,
          proposerName: actor.name || 'Khách',
          summary: `Báo đã trả: ${source.transfer.fromMemberName} → ${source.transfer.toMemberName} (${formatVND(source.transfer.amount)})`,
          payload: {
            fromMemberId: source.transfer.fromMemberId,
            fromMemberName: source.transfer.fromMemberName,
            toMemberId: source.transfer.toMemberId,
            toMemberName: source.transfer.toMemberName,
            amount: source.transfer.amount,
            method: qrPayload ? 'vietqr' : 'bank_transfer',
            note: memoText,
          },
        });
        pushToast({
          title: 'Đã gửi báo thanh toán chờ trưởng nhóm duyệt',
          description: `${debtorName} → ${creditorName}: ${formatVND(remainingAmount)}`,
          tone: 'info',
        });
        onClose();
        return;
      }

      if (isDirect) {
        await markDebtPaid(group.id, source.debt, actor);
      } else {
        await recordSettlement(
          group.id,
          {
            fromMemberId: source.transfer.fromMemberId,
            fromMemberName: source.transfer.fromMemberName,
            toMemberId: source.transfer.toMemberId,
            toMemberName: source.transfer.toMemberName,
            amount: source.transfer.amount,
            method: qrPayload ? 'vietqr' : 'bank_transfer',
            paidDate: new Date().toISOString().slice(0, 10),
            note: memoText,
          },
          actor
        );
      }
      pushToast({
        title: 'Đã tất toán toàn bộ khoản nợ',
        description: `${debtorName} đã hoàn tất ${formatVND(remainingAmount)} cho ${creditorName}.`,
        tone: 'success',
      });
      onClose();
    } finally {
      setSettling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Phiếu báo nợ và VietQR"
    >
      <div className="w-full sm:max-w-md max-h-[93dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {group.name} ·{' '}
              {isPaid
                ? 'Đã tất toán'
                : paidAmount > 0
                ? `Đã trả ${progressPct}%`
                : 'Chưa thanh toán'}
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {isDirect ? 'Phiếu báo nợ & VietQR' : 'Phiếu hoàn tiền & VietQR'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Fintech Receipt Hero */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <div className="text-center">
              <div className="text-xs text-slate-500 dark:text-slate-400">{title}</div>
              <div
                className={`text-3xl font-bold font-mono tabular-nums mt-1 ${
                  isPaid
                    ? 'text-slate-400 line-through'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatVND(isPaid ? originalAmount : remainingAmount)}
              </div>
              {paidAmount > 0 && !isPaid && (
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                  Tổng nợ gốc {formatVND(originalAmount)} · Đã trừ -{formatVND(paidAmount)}
                </div>
              )}
              {dueDate && !isPaid && (
                <div className="text-xs text-amber-600 dark:text-amber-400 font-medium mt-1">
                  Hạn thanh toán: <span className="font-mono">{formatViDate(dueDate)}</span>
                </div>
              )}
            </div>

            {paidAmount > 0 && (
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    style={{ width: `${progressPct}%` }}
                    className="h-full rounded-full bg-emerald-500 dark:bg-emerald-400 transition-all"
                  />
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Người cần trả</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">{debtorName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Người nhận tiền</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">{creditorName}</span>
              </div>
              {note && (
                <div className="flex items-start justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">Ghi chú</span>
                  <span className="text-slate-700 dark:text-slate-300 text-right">{note}</span>
                </div>
              )}
            </div>
          </div>

          {/* Dated Partial Payment History (visible to both creditor and debtor) */}
          {payments.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  Lịch sử trả dần ({payments.length} đợt)
                </span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                  -{formatVND(paidAmount)}
                </span>
              </div>
              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-white dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {formatViDate(p.paidDate)}
                      </span>
                      {p.note && (
                        <span className="text-slate-500 dark:text-slate-400 ml-1.5">
                          · {p.note}
                        </span>
                      )}
                    </div>
                    <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                      -{formatVND(p.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bank Setup or VietQR Block (hidden when already fully paid) */}
          {!isPaid && (
            editingBank && creditor ? (
              <form
                onSubmit={handleSaveBank}
                className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-4"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Cài đặt tài khoản nhận tiền cho {creditor.name}
                </div>
                <select
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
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
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  placeholder="Tên chủ tài khoản (không dấu)"
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingBank}
                    className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                  >
                    {savingBank ? 'Đang lưu...' : 'Lưu & Tạo mã VietQR'}
                  </button>
                  {activeBankAccount && (
                    <button
                      type="button"
                      onClick={() => setEditingBank(false)}
                      className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300"
                    >
                      Hủy
                    </button>
                  )}
                </div>
              </form>
            ) : qrPayload ? (
              <div className="flex flex-col items-center gap-3.5">
                <div
                  ref={qrWrapperRef}
                  className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-xs"
                >
                  <QRCodeCanvas
                    value={qrPayload}
                    size={200}
                    level="M"
                    bgColor="#ffffff"
                    fgColor="#0f172a"
                  />
                </div>

                <div className="w-full divide-y divide-slate-100 dark:divide-slate-800 text-xs border-t border-b border-slate-100 dark:border-slate-800">
                  <div className="py-2 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Ngân hàng</span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {activeBank?.shortName || activeBankCode}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Số tài khoản</span>
                    <button
                      type="button"
                      onClick={handleCopyAccount}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400"
                    >
                      {activeBankAccount}
                      {copiedKey === 'acc' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Nội dung CK</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                      {memoText}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setBankPickerOpen(true)}
                  className="w-full h-11 px-3.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.99] text-white text-xs font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all"
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>Mở app ngân hàng để CK</span>
                </button>

                {!isGuestMode && canEditCreditorBank && (
                  <button
                    type="button"
                    onClick={() => setEditingBank(true)}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 inline-flex items-center gap-1"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Đổi thông tin ngân hàng của {creditor?.name}
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center space-y-2.5">
                <QrCode className="w-6 h-6 mx-auto text-slate-400" />
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  {creditorName} chưa cài tài khoản ngân hàng để sinh mã VietQR tự động.
                </div>
                {!isGuestMode && canEditCreditorBank && (
                  <button
                    type="button"
                    onClick={() => setEditingBank(true)}
                    className="h-9 px-3.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                  >
                    Cài đặt tài khoản VietQR ngay
                  </button>
                )}
              </div>
            )
          )}

          {/* Share / Send to Debtor Action Suite */}
          <div className="space-y-2.5 pt-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
              Gửi phiếu cho {debtorName}
            </div>

            <button
              type="button"
              disabled={generatingLink}
              onClick={handleCopySlipLink}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-opacity disabled:opacity-50"
            >
              {copiedKey === 'link' ? (
                <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
              ) : (
                <Link2 className="w-4 h-4 shrink-0" />
              )}
              <span>{copiedKey === 'link' ? 'Đã chép link' : 'Chép link phiếu'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadSlipImage}
                className="h-11 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Tải ảnh</span>
              </button>
              <button
                type="button"
                disabled={generatingLink}
                onClick={handleCopyMessage}
                className="h-11 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {copiedKey === 'msg' ? (
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Send className="w-4 h-4 shrink-0" />
                )}
                <span>Chép tin nhắn</span>
              </button>
            </div>
          </div>

          {/* Partial Payment & Full Settlement CTAs */}
          {canSettle && !isPaid && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 pb-safe">
              {onRequestPartialPayment && (
                <button
                  type="button"
                  onClick={onRequestPartialPayment}
                  className="w-full h-11 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all"
                >
                  <MinusCircle className="w-4 h-4 shrink-0" />
                  <span>Ghi trả dần</span>
                </button>
              )}
              <button
                type="button"
                disabled={settling}
                onClick={handleMarkFullyPaid}
                className="w-full h-11 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {settling
                    ? 'Đang lưu...'
                    : isDirect
                    ? `Tất toán · ${formatVND(remainingAmount)}`
                    : `Đã hoàn · ${formatVND(remainingAmount)}`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      <BankAppPickerModal
        open={bankPickerOpen}
        bankCode={activeBankCode}
        accountNumber={activeBankAccount}
        accountName={creditor?.bankAccountName}
        amount={remainingAmount}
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
