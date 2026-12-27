import React, { useMemo, useState } from 'react';
import { ArrowRight, Calendar, CheckCircle2, Wallet, X } from 'lucide-react';
import {
  getDebtPaidAmount,
  getDebtRemainingAmount,
  type DebtRecord,
  type SettlementMethod,
} from '../types/models';
import { formatVND, type DebtTransfer } from '../lib/splitting';
import {
  recordDebtPayment,
  recordSettlement,
  type ActorInfo,
} from '../lib/firestoreService';
import { useApp } from '../contexts/AppContext';

export type PartialPaymentTarget =
  | { kind: 'direct'; debt: DebtRecord }
  | { kind: 'split'; transfer: DebtTransfer };

interface Props {
  groupId: string;
  target: PartialPaymentTarget;
  actor: ActorInfo;
  onClose: () => void;
}

const QUICK_ADD_AMOUNTS = [50_000, 100_000, 200_000, 500_000];

export function PartialPaymentModal({ groupId, target, actor, onClose }: Props) {
  const { pushToast } = useApp();

  const isDirect = target.kind === 'direct';
  const debtorName = isDirect ? target.debt.debtorName : target.transfer.fromMemberName;
  const creditorName = isDirect ? target.debt.creditorName : target.transfer.toMemberName;
  const originalAmount = isDirect ? target.debt.amount : target.transfer.amount;
  const alreadyPaid = isDirect ? getDebtPaidAmount(target.debt) : 0;
  const remainingAmount = isDirect ? getDebtRemainingAmount(target.debt) : target.transfer.amount;
  const title = isDirect ? target.debt.title : 'Công nợ chia tiền nhóm';

  const [paidDate, setPaidDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountStr, setAmountStr] = useState('');
  const [method, setMethod] = useState<SettlementMethod>('bank_transfer');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const payAmount = useMemo(() => {
    const cleaned = amountStr.replace(/[^\d]/g, '');
    return cleaned ? Number(cleaned) : 0;
  }, [amountStr]);

  const effectivePay = Math.min(remainingAmount, payAmount);
  const afterRemaining = Math.max(0, remainingAmount - effectivePay);
  const willFinish = effectivePay > 0 && afterRemaining === 0;
  const isOverLimit = payAmount > remainingAmount;

  const progressBeforePct =
    originalAmount > 0 ? Math.min(100, Math.round((alreadyPaid / originalAmount) * 100)) : 0;
  const progressAfterPct =
    originalAmount > 0
      ? Math.min(100, Math.round(((alreadyPaid + effectivePay) / originalAmount) * 100))
      : 0;

  const canSubmit = payAmount > 0 && payAmount <= remainingAmount && Boolean(paidDate);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      if (isDirect) {
        const res = await recordDebtPayment(
          groupId,
          target.debt,
          {
            amount: payAmount,
            paidDate,
            note: note.trim(),
          },
          actor
        );
        pushToast({
          title: res.fullyPaid ? 'Đã tất toán xong khoản nợ' : 'Đã trừ nợ theo đợt thanh toán',
          description: res.fullyPaid
            ? `${debtorName} đã trả nốt ${formatVND(payAmount)} ngày ${paidDate}.`
            : `${debtorName} trả ${formatVND(payAmount)} ngày ${paidDate} · Còn nợ ${formatVND(res.nextRemaining)}.`,
          tone: 'success',
        });
      } else {
        await recordSettlement(
          groupId,
          {
            fromMemberId: target.transfer.fromMemberId,
            fromMemberName: target.transfer.fromMemberName,
            toMemberId: target.transfer.toMemberId,
            toMemberName: target.transfer.toMemberName,
            amount: payAmount,
            method,
            paidDate,
            note: note.trim() || (willFinish ? 'Tất toán phần còn lại' : `Trả dần ngày ${paidDate}`),
          },
          actor
        );
        pushToast({
          title: willFinish ? 'Đã tất toán công nợ nhóm' : 'Đã trừ dần công nợ nhóm',
          description: willFinish
            ? `${debtorName} đã trả đủ ${formatVND(payAmount)} ngày ${paidDate}.`
            : `${debtorName} trả ${formatVND(payAmount)} ngày ${paidDate} · Còn ${formatVND(afterRemaining)}.`,
          tone: 'success',
        });
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      pushToast({
        title: 'Không thể ghi nhận đợt trả tiền',
        description: msg.includes('giới hạn tối đa')
          ? msg
          : 'Vui lòng kiểm tra quyền thanh toán hoặc thử lại sau giây lát.',
        tone: 'warning',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#16121C]/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ghi nhận trả dần theo ngày"
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-2xl overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-rose-200 dark:bg-[#3B2E4E] rounded-full mx-auto mt-3 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3.5 border-b border-rose-100/90 dark:border-[#332842] shrink-0">
          <div className="min-w-0 pr-2">
            <h3 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
              Trả dần &amp; Trừ nợ theo ngày
            </h3>
            <p className="text-xs text-[#564664] dark:text-[#A495B5] truncate mt-0.5">
              {title}
            </p>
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Current Balance Snapshot */}
          <div className="rounded-3xl bg-[#FFF7F3] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0 font-semibold">
                <span className="text-[#2D2235] dark:text-[#FFF8FB] truncate">{debtorName}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#8C7B9B] shrink-0" />
                <span className="text-teal-600 dark:text-teal-400 truncate">{creditorName}</span>
              </div>
              {alreadyPaid > 0 && (
                <span className="text-[11px] font-mono text-[#564664] dark:text-[#A495B5] shrink-0">
                  Gốc {formatVND(originalAmount)}
                </span>
              )}
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-[#564664] dark:text-[#A495B5]">Đang còn nợ</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {formatVND(remainingAmount)}
              </span>
            </div>

            {/* Dual-layer progress bar: already paid + preview of new deduction */}
            <div className="space-y-1.5">
              <div className="h-2.5 w-full rounded-full bg-rose-100/80 dark:bg-[#2D243B] overflow-hidden relative">
                {progressBeforePct > 0 && (
                  <div
                    style={{ width: `${progressBeforePct}%` }}
                    className="h-full bg-teal-500 dark:bg-teal-400 absolute left-0 top-0 transition-all"
                  />
                )}
                {effectivePay > 0 && (
                  <div
                    style={{
                      left: `${progressBeforePct}%`,
                      width: `${Math.max(0, progressAfterPct - progressBeforePct)}%`,
                    }}
                    className="h-full bg-rose-400 dark:bg-rose-400 absolute top-0 transition-all"
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#564664] dark:text-[#A495B5]">
                <span>
                  Đã trả: {formatVND(alreadyPaid)}
                  {effectivePay > 0 ? ` (+${formatVND(effectivePay)})` : ''}
                </span>
                <span>{progressAfterPct}%</span>
              </div>
            </div>
          </div>

          {/* Payment Date */}
          <div>
            <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
              Ngày trả tiền
            </label>
            <div className="relative">
              <input
                type="date"
                required
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm font-mono text-[#2D2235] dark:text-[#FFF8FB] focus:outline-none focus:ring-2 focus:ring-rose-400"
              />
              <Calendar className="w-4 h-4 text-[#8C7B9B] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 hidden" />
            </div>
          </div>

          {/* Partial Payment Amount + Quick Chips */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#564664] dark:text-[#A495B5]">
                Số tiền trả đợt này (VNĐ)
              </label>
              <button
                type="button"
                onClick={() => setAmountStr(String(remainingAmount))}
                className="text-xs font-semibold text-rose-500 dark:text-rose-400 hover:underline"
              >
                Trả hết ({formatVND(remainingAmount)})
              </button>
            </div>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                required
                autoFocus
                value={payAmount > 0 ? new Intl.NumberFormat('vi-VN').format(payAmount) : ''}
                onChange={(e) => setAmountStr(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="Nhập số tiền trả hôm nay"
                className={`w-full h-12 pl-4 pr-12 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border text-xl font-mono font-bold tabular-nums text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 ${
                  isOverLimit
                    ? 'border-rose-400 focus:ring-rose-500'
                    : 'border-rose-100/90 dark:border-[#332842] focus:ring-rose-400'
                }`}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#8C7B9B]">
                ₫
              </span>
            </div>

            {isOverLimit && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-1.5">
                Số tiền trả không thể vượt quá số nợ còn lại ({formatVND(remainingAmount)}).
              </p>
            )}

            <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-0.5">
              {QUICK_ADD_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    setAmountStr(String(Math.min(remainingAmount, payAmount + val)))
                  }
                  className="h-9 px-3 rounded-xl bg-rose-50/80 dark:bg-[#282035] hover:bg-rose-100 dark:hover:bg-[#322742] text-xs font-mono font-semibold text-[#2D2235] dark:text-[#FFF8FB] transition-colors whitespace-nowrap shrink-0"
                >
                  +{val / 1000}k
                </button>
              ))}
              {remainingAmount >= 2000 && (
                <button
                  type="button"
                  onClick={() => setAmountStr(String(Math.round(remainingAmount / 2)))}
                  className="h-9 px-3 rounded-xl bg-rose-50/80 dark:bg-[#282035] hover:bg-rose-100 dark:hover:bg-[#322742] text-xs font-mono font-semibold text-[#2D2235] dark:text-[#FFF8FB] transition-colors whitespace-nowrap shrink-0"
                >
                  50%
                </button>
              )}
              {payAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setAmountStr('')}
                  className="h-9 px-2.5 rounded-xl text-xs text-[#564664] hover:text-[#2D2235] dark:hover:text-[#FFF8FB] whitespace-nowrap shrink-0"
                >
                  Xóa
                </button>
              )}
            </div>
          </div>

          {/* Method Selector (for Split Transfers) */}
          {!isDirect && (
            <div>
              <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
                Hình thức thanh toán
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['bank_transfer', 'Chuyển khoản'],
                    ['vietqr', 'VietQR'],
                    ['cash', 'Tiền mặt'],
                  ] as [SettlementMethod, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`h-10 rounded-2xl text-xs font-semibold border transition-colors ${
                      method === m
                        ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300'
                        : 'border-rose-100/90 dark:border-[#332842] bg-white dark:bg-[#191423] text-[#564664] dark:text-[#A495B5]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Note */}
          <div>
            <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
              Ghi chú đợt trả (tùy chọn)
            </label>
            <input
              type="text"
              maxLength={150}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Chuyển khoản MB đợt 1, Trả tiền mặt..."
              className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
          </div>

          {/* Live Deduction Result Preview */}
          {payAmount > 0 && !isOverLimit && (
            <div className="rounded-2xl bg-teal-50/90 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-900/60 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-teal-800 dark:text-teal-300 font-semibold">
                {willFinish ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <Wallet className="w-4 h-4 shrink-0" />
                )}
                <span>{willFinish ? 'Sau đợt này sẽ tất toán xong' : 'Còn nợ sau khi trừ'}</span>
              </div>
              <span className="text-sm font-mono font-bold tabular-nums text-teal-700 dark:text-teal-300 shrink-0">
                {willFinish ? '0 ₫' : formatVND(afterRemaining)}
              </span>
            </div>
          )}

          <div className="pt-1 pb-safe">
            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 active:scale-[0.98] text-white text-sm font-display font-bold shadow-[0_8px_20px_-4px_rgba(20,184,166,0.45)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting
                ? 'Đang ghi nhận...'
                : willFinish
                ? `Tất toán hết ${formatVND(effectivePay)}`
                : effectivePay > 0
                ? `Trừ nợ ${formatVND(effectivePay)} (còn ${formatVND(afterRemaining)})`
                : 'Xác nhận trừ nợ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
