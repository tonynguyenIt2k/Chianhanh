import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Calendar,
  Check,
  Copy,
  Download,
  Loader2,
  MessageSquareHeart,
  Share2,
  X,
} from 'lucide-react';
import { formatVND } from '../lib/splitting';
import { buildVietQRPayload, findBankByCode } from '../lib/vietqr';
import { formatFullDate } from '../lib/personalDebtService';

export type ReminderTone = 'polite' | 'friendly' | 'funny' | 'direct';

interface Props {
  open: boolean;
  personName: string;
  amount: number;
  direction: 'they_owe_me' | 'i_owe_them';
  initialDueDate?: string;
  bankCode?: string;
  bankAccount?: string;
  bankAccountName?: string;
  shareUrl?: string | null;
  onSaveDueDate?: (dueDate: string) => Promise<void>;
  onClose: () => void;
}

const TONE_OPTIONS: Array<{ key: ReminderTone; label: string }> = [
  { key: 'polite', label: 'Lịch sự' },
  { key: 'friendly', label: 'Thân thiện' },
  { key: 'funny', label: 'Hài hước' },
  { key: 'direct', label: 'Ngắn gọn' },
];

export function buildPoliteReminderMessage(params: {
  tone: ReminderTone;
  personName: string;
  amount: number;
  dueDate?: string;
  bankCode?: string;
  bankAccount?: string;
  bankAccountName?: string;
  shareUrl?: string | null;
}): string {
  const money = formatVND(params.amount);
  const duePart = params.dueDate ? ` (hẹn ${formatFullDate(params.dueDate)})` : '';
  const bankLine =
    params.bankCode && params.bankAccount
      ? `\nSTK nhận: ${params.bankCode} - ${params.bankAccount}${
          params.bankAccountName ? ` (${params.bankAccountName})` : ''
        }`
      : '';
  const linkLine = params.shareUrl ? `\nXem chi tiết & quét mã VietQR: ${params.shareUrl}` : '';

  switch (params.tone) {
    case 'polite':
      return `Chào ${params.personName}, mình gửi bạn đối chiếu khoản còn lại là ${money}${duePart}. Khi nào tiện bạn chuyển giúp mình nhé, cảm ơn bạn nhiều!${bankLine}${linkLine}`;
    case 'friendly':
      return `${params.personName} ơi, nhắc nhẹ khoản ${money}${duePart} nè. Lúc nào rảnh bắn khoản giúp mình nha, quét QR là xong liền!${bankLine}${linkLine}`;
    case 'funny':
      return `Alo ${params.personName} ơi! Cuối tháng ví mình hơi "mỏng", nhờ ${params.personName} giải cứu khoản ${money}${duePart} với nha. Quét mã phát là tình cảm đi lên liền!${bankLine}${linkLine}`;
    case 'direct':
    default:
      return `Nhắc thanh toán — ${params.personName}: còn lại ${money}${duePart}.${bankLine}${linkLine}`;
  }
}

export function SmartReminderModal({
  open,
  personName,
  amount,
  direction,
  initialDueDate = '',
  bankCode = '',
  bankAccount = '',
  bankAccountName = '',
  shareUrl = null,
  onSaveDueDate,
  onClose,
}: Props) {
  const [tone, setTone] = useState<ReminderTone>('friendly');
  const [dueDate, setDueDate] = useState(initialDueDate);
  const [savingDue, setSavingDue] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const qrWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDueDate(initialDueDate);
  }, [initialDueDate, open]);

  const bank = useMemo(() => findBankByCode(bankCode), [bankCode]);
  const qrPayload = useMemo(() => {
    if (direction !== 'they_owe_me' || !bank || !bankAccount || amount <= 0) return '';
    return (
      buildVietQRPayload({
        bankCode: bank.code,
        accountNumber: bankAccount,
        amount,
        description: `CHIANHANH ${personName} TRA NO`,
      }) || ''
    );
  }, [direction, bank, bankAccount, amount, personName]);

  const message = useMemo(
    () =>
      buildPoliteReminderMessage({
        tone,
        personName,
        amount,
        dueDate,
        bankCode,
        bankAccount,
        bankAccountName,
        shareUrl,
      }),
    [tone, personName, amount, dueDate, bankCode, bankAccount, bankAccountName, shareUrl]
  );

  if (!open) return null;

  const renderCardBlob = async (): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    const W = 1080;
    const H = 1320;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Warm ivory background with subtle rose glow
    ctx.fillStyle = '#FFF9F5';
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createRadialGradient(140, 80, 40, 140, 80, 620);
    grad.addColorStop(0, 'rgba(244, 63, 94, 0.14)');
    grad.addColorStop(1, 'rgba(255, 249, 245, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Inner card container
    const pad = 64;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#FDE2E7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(pad, pad, W - pad * 2, H - pad * 2, 44);
    ctx.fill();
    ctx.stroke();

    // Brand header
    ctx.fillStyle = '#F43F5E';
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ChiaNhanh · Phiếu nhắc thanh toán', pad + 56, pad + 92);

    // Person & Amount
    ctx.fillStyle = '#6B5B78';
    ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      direction === 'they_owe_me' ? `Gửi tới: ${personName}` : `Trả cho: ${personName}`,
      pad + 56,
      pad + 168
    );

    ctx.fillStyle = '#2D2235';
    ctx.font = '800 84px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(formatVND(amount), pad + 56, pad + 272);

    if (dueDate) {
      ctx.fillStyle = '#E11D48';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Ngày hẹn trả: ${formatFullDate(dueDate)}`, pad + 56, pad + 330);
    }

    // Divider
    ctx.strokeStyle = '#F5E6EB';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad + 56, pad + 368);
    ctx.lineTo(W - pad - 56, pad + 368);
    ctx.stroke();

    // Polite message wrapped
    ctx.fillStyle = '#4A3B56';
    ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
    const maxLineW = W - (pad + 56) * 2;
    const words = message.split('\n')[0].split(' ');
    let line = '';
    let y = pad + 428;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxLineW) {
        ctx.fillText(line, pad + 56, y);
        line = word;
        y += 44;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, pad + 56, y);
    }

    // Embedded VietQR
    const qrCanvas = qrWrapRef.current?.querySelector('canvas');
    if (qrCanvas) {
      const qrSize = 380;
      const qrX = (W - qrSize) / 2;
      const qrY = pad + 590;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#FBCFE8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 32);
      ctx.fill();
      ctx.stroke();
      ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

      ctx.fillStyle = '#2D2235';
      ctx.textAlign = 'center';
      ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${bankCode} · ${bankAccount}`, W / 2, qrY + qrSize + 76);
      if (bankAccountName) {
        ctx.fillStyle = '#6B5B78';
        ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(bankAccountName, W / 2, qrY + qrSize + 116);
      }
      ctx.textAlign = 'left';
    }

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadCard = async () => {
    setSharing(true);
    try {
      const blob = await renderCardBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ChiaNhanh_NhacNo_${personName.replace(/\s+/g, '_')}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setSharing(false);
    }
  };

  const handleShareNative = async () => {
    setSharing(true);
    try {
      const blob = await renderCardBlob();
      if (blob && typeof navigator !== 'undefined' && navigator.share) {
        const file = new File(
          [blob],
          `ChiaNhanh_NhacNo_${personName.replace(/\s+/g, '_')}.png`,
          { type: 'image/png' }
        );
        const nav = navigator as Navigator & {
          canShare?: (data: ShareData) => boolean;
        };
        if (nav.canShare?.({ files: [file] })) {
          await navigator.share({
            title: `Nhắc thanh toán - ${personName}`,
            text: message,
            files: [file],
          });
          return;
        }
        await navigator.share({
          title: `Nhắc thanh toán - ${personName}`,
          text: message,
        });
        return;
      }
      await handleCopyText();
    } catch {
      // User dismissed share sheet
    } finally {
      setSharing(false);
    }
  };

  const handleSaveDue = async () => {
    if (!onSaveDueDate) return;
    setSavingDue(true);
    try {
      await onSaveDueDate(dueDate);
    } finally {
      setSavingDue(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#14101B]/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#FFFDFB] dark:bg-[#1E1828] border border-rose-200/70 dark:border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-rose-100 dark:border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/12 dark:bg-rose-400/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
              <MessageSquareHeart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#2D2235] dark:text-white truncate">
                Nhắc nợ khéo & hẹn ngày trả
              </h3>
              <p className="text-xs text-[#6B5B78] dark:text-[#A99BB8] truncate">
                {personName} · {formatVND(amount)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-rose-50 dark:bg-white/5 text-[#6B5B78] dark:text-[#C5B8D4] flex items-center justify-center shrink-0"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Due Date Picker */}
          {onSaveDueDate && (
            <div className="rounded-2xl bg-rose-50/60 dark:bg-white/[0.04] border border-rose-200/60 dark:border-white/10 p-3.5 space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-bold text-[#2D2235] dark:text-white">
                <Calendar className="w-3.5 h-3.5 text-rose-500" />
                Ngày hẹn trả (tự cảnh báo khi đến hạn)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#271F35] border border-rose-200/80 dark:border-white/15 text-sm text-[#2D2235] dark:text-white"
                />
                <button
                  type="button"
                  disabled={savingDue}
                  onClick={handleSaveDue}
                  className="min-h-[42px] px-4 rounded-xl bg-[#2D2235] dark:bg-rose-500 text-white text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  {savingDue ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Lưu hạn'}
                </button>
              </div>
            </div>
          )}

          {/* Tone selector */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-[#6B5B78] dark:text-[#A99BB8]">
              Chọn giọng điệu lời nhắc
            </span>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-rose-50 dark:bg-white/5">
              {TONE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setTone(opt.key)}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    tone === opt.key
                      ? 'bg-white dark:bg-rose-500 text-rose-600 dark:text-white shadow-sm'
                      : 'text-[#6B5B78] dark:text-[#B5A7C4] hover:text-[#2D2235] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live message preview */}
          <div className="rounded-2xl bg-white dark:bg-white/[0.04] border border-rose-200/70 dark:border-white/10 p-4 space-y-2">
            <p className="text-sm leading-relaxed text-[#2D2235] dark:text-white whitespace-pre-line">
              {message}
            </p>
            {!qrPayload && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Mẹo: Cài đặt tài khoản ngân hàng trong Hồ sơ để ảnh phiếu nhắc có sẵn mã VietQR quét là chuyển ngay.
              </p>
            )}
          </div>

          {/* Hidden QR canvas for HD image export */}
          {qrPayload && (
            <div ref={qrWrapRef} className="hidden" aria-hidden="true">
              <QRCodeCanvas value={qrPayload} size={420} level="M" includeMargin />
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="px-5 py-3.5 border-t border-rose-100 dark:border-white/10 flex flex-wrap items-center gap-2 bg-[#FFFDFB] dark:bg-[#1E1828]">
          <button
            type="button"
            disabled={sharing}
            onClick={handleShareNative}
            className="flex-1 min-h-[44px] px-4 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            {sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            Gửi Zalo / Messenger
          </button>
          <button
            type="button"
            disabled={sharing}
            onClick={handleDownloadCard}
            className="min-h-[44px] px-3.5 rounded-2xl bg-rose-50 dark:bg-white/10 text-rose-700 dark:text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Tải ảnh
          </button>
          <button
            type="button"
            onClick={handleCopyText}
            className="min-h-[44px] px-3.5 rounded-2xl bg-slate-100 dark:bg-white/10 text-[#2D2235] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-teal-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Đã chép' : 'Chép chữ'}
          </button>
        </div>
      </div>
    </div>
  );
}
