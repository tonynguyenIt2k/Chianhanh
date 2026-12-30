import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  History,
  Home,
  Minus,
  Moon,
  Plus,
  QrCode,
  Send,
  Smartphone,
  Sun,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  formatFullDate,
  formatShortDate,
  formatShortK,
  parseQuickAmounts,
  submitDebtorPaymentRequestByToken,
  subscribePersonalDebtSlipByToken,
  subscribeSlipPaymentRequests,
  subtractCreditorSelfEntryByToken,
} from '../lib/personalDebtService';
import { buildVietQRPayload, findBankByCode, stripVietnameseAccents } from '../lib/vietqr';
import { formatVND } from '../lib/splitting';
import { useApp } from '../contexts/AppContext';
import type { PersonalDebtPaymentRequest, PersonalDebtSlip } from '../types/models';
import { CuteBrandMark, getAvatarInitials, getPastelAvatarClass } from './CuteBrandMark';
import { FloatingDock, type DockItem } from './FloatingDock';
import { ListLoadingSkeleton } from './LoadingVisuals';
import { BankAppPickerModal } from './BankAppPickerModal';

interface Props {
  tokenId: string;
  onExit: () => void;
}

const DEBTOR_QUICK_CHIPS = [10_000, 20_000, 50_000, 100_000];

export function PublicPersonalDebtView({ tokenId, onExit }: Props) {
  const { theme, toggleTheme, pushToast } = useApp();
  const [slip, setSlip] = useState<PersonalDebtSlip | null>(null);
  const [paymentRequests, setPaymentRequests] = useState<PersonalDebtPaymentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<'summary' | 'action' | 'qr' | 'history'>('summary');

  // Debtor self-action state: '+' add (only if allowDebtorAdd) or '-' subtract request (always needs owner approval)
  const [actionMode, setActionMode] = useState<'subtract' | 'add'>('subtract');
  const [amountRaw, setAmountRaw] = useState('');
  const [noteRaw, setNoteRaw] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const actionSectionRef = useRef<HTMLDivElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const qrSectionRef = useRef<HTMLDivElement>(null);
  const historySectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLoading(true);
    const unsubSlip = subscribePersonalDebtSlipByToken(
      tokenId,
      (res) => {
        setSlip(res);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    const unsubReqs = subscribeSlipPaymentRequests(tokenId, setPaymentRequests);
    return () => {
      unsubSlip();
      unsubReqs();
    };
  }, [tokenId]);

  const isTheyOweOwner = slip?.direction !== 'i_owe_them';
  // they_owe_me: (-) subtract always needs owner approval; (+) add (when enabled by owner) also needs owner approval
  // i_owe_them: (-) subtract / paid-in-full applies immediately without approval; (+) add always sends pending request for owner approval
  const canDebtorAdd = Boolean(slip?.active && (isTheyOweOwner ? slip?.allowDebtorAdd : true));
  const canDebtorSubtract = Boolean(slip?.active && (slip?.currentBalance ?? 0) > 0);
  const showActionCard = canDebtorAdd || canDebtorSubtract;

  // Keep active mode valid when balance hits 0 or owner toggles allowDebtorAdd
  const effectiveMode: 'subtract' | 'add' =
    actionMode === 'add' && canDebtorAdd
      ? 'add'
      : canDebtorSubtract
      ? 'subtract'
      : 'add';

  const requiresOwnerApproval = effectiveMode === 'add' || isTheyOweOwner;

  const parsedInput = useMemo(() => parseQuickAmounts(amountRaw), [amountRaw]);
  const isSubtractOverBalance =
    effectiveMode === 'subtract' &&
    Boolean(slip) &&
    parsedInput.total > (slip?.currentBalance ?? 0);

  const pendingCount = useMemo(
    () => paymentRequests.filter((r) => r.status === 'pending').length,
    [paymentRequests]
  );

  const memoText = useMemo(() => {
    if (!slip) return '';
    const cleanPerson = stripVietnameseAccents(slip.personName).slice(0, 22);
    return `CHIANHANH ${cleanPerson} TRA NO`.trim().slice(0, 48);
  }, [slip]);

  const qrPayload = useMemo(() => {
    if (
      !slip ||
      slip.direction !== 'they_owe_me' ||
      slip.currentBalance <= 0 ||
      !slip.bankCode ||
      !slip.bankAccount
    ) {
      return null;
    }
    return buildVietQRPayload({
      bankCode: slip.bankCode,
      accountNumber: slip.bankAccount,
      amount: slip.currentBalance,
      description: memoText,
    });
  }, [slip, memoText]);

  const bankInfo = slip?.bankCode ? findBankByCode(slip.bankCode) : undefined;

  const copyVal = async (key: string, value: string, title: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      pushToast({ title, tone: 'success' });
      setTimeout(() => setCopiedKey((p) => (p === key ? null : p)), 2000);
    } catch {
      pushToast({ title: 'Không thể sao chép tự động', tone: 'warning' });
    }
  };

  const handleSubmitAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slip || parsedInput.total <= 0) return;

    if (effectiveMode === 'add') {
      // Both they_owe_me (when allowDebtorAdd is enabled) and i_owe_them require owner approval for (+) add-debt
      if (isTheyOweOwner && !slip.allowDebtorAdd) return;
      setSubmitting(true);
      try {
        await submitDebtorPaymentRequestByToken(tokenId, slip, {
          amount: parsedInput.total,
          note: noteRaw,
          requestType: 'add',
        });
        setAmountRaw('');
        setNoteRaw('');
        pushToast({
          title: `Đã gửi yêu cầu ghi thêm +${formatVND(parsedInput.total)}`,
          description: `Đang chờ ${slip.ownerName} xác nhận để cộng vào số dư.`,
          tone: 'success',
        });
      } catch {
        pushToast({
          title: 'Không thể gửi yêu cầu ghi thêm nợ',
          description: 'Chủ sổ có thể vừa tắt quyền ghi thêm hoặc số tiền vượt giới hạn.',
          tone: 'warning',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Subtract mode
    if (parsedInput.total > slip.currentBalance) {
      pushToast({
        title: 'Vượt quá số nợ hiện tại',
        description: `Tối đa ${formatVND(slip.currentBalance)}.`,
        tone: 'warning',
      });
      return;
    }

    if (!isTheyOweOwner) {
      // i_owe_them: creditor marks received / paid-in-full -> applies IMMEDIATELY without owner approval
      setSubmitting(true);
      try {
        const { nextBalance } = await subtractCreditorSelfEntryByToken(tokenId, slip, {
          amount: parsedInput.total,
          note: noteRaw,
        });
        setAmountRaw('');
        setNoteRaw('');
        pushToast({
          title:
            nextBalance === 0
              ? 'Đã xác nhận nhận đủ & tất toán sổ nợ!'
              : `Đã trừ nợ -${formatVND(parsedInput.total)}`,
          description:
            nextBalance === 0
              ? `Số dư của ${slip.ownerName} đã về 0 ₫.`
              : `Còn lại: ${formatVND(nextBalance)}.`,
          tone: 'success',
        });
      } catch {
        pushToast({
          title: 'Không thể trừ nợ lúc này',
          description: 'Vui lòng kiểm tra lại số tiền hoặc thử lại sau giây lát.',
          tone: 'warning',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // they_owe_me: debtor reports payment -> creates a pending approval request
    setSubmitting(true);
    try {
      await submitDebtorPaymentRequestByToken(tokenId, slip, {
        amount: parsedInput.total,
        note: noteRaw,
        requestType: 'subtract',
      });
      setAmountRaw('');
      setNoteRaw('');
      pushToast({
        title: `Đã gửi yêu cầu trừ -${formatVND(parsedInput.total)}`,
        description: `Đang chờ ${slip.ownerName} xác nhận để cập nhật số dư.`,
        tone: 'success',
      });
    } catch {
      pushToast({
        title: 'Không thể gửi yêu cầu trừ nợ',
        description: 'Vui lòng kiểm tra lại số tiền hoặc thử lại sau giây lát.',
        tone: 'warning',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#FFF9F5] dark:bg-[#16121C] text-[#2D2235] dark:text-[#FFF8FB] flex flex-col">
      <header className="sticky top-0 z-20 h-14 bg-[#FFF9F5]/88 dark:bg-[#16121C]/88 backdrop-blur-md border-b border-rose-100/90 dark:border-[#332842] px-4 sm:px-6 flex items-center justify-between">
        {slip ? (
          <div className="inline-flex items-center gap-2.5 font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
            <CuteBrandMark size="sm" />
            <span>ChiaNhanh</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2.5 font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB]"
          >
            <CuteBrandMark size="sm" />
            <span>ChiaNhanh</span>
          </button>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Đổi chế độ sáng tối"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#564664] dark:text-[#C5B7D6] hover:bg-rose-50 dark:hover:bg-[#282035]"
        >
          {theme === 'light' ? <Moon className="w-4.5 h-4.5" /> : <Sun className="w-4.5 h-4.5" />}
        </button>
      </header>

      <main className="flex-1 px-4 py-6 pb-28 sm:py-10 sm:pb-28">
        <div className="max-w-lg mx-auto">
          {loading ? (
            <ListLoadingSkeleton variant="public-slip" />
          ) : !slip ? (
            <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-8 text-center space-y-4">
              <h2 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                Link sổ nợ không tồn tại hoặc đã bị tắt
              </h2>
              <p className="text-xs text-[#564664] dark:text-[#A495B5]">
                Chủ sổ đã tắt quyền chia sẻ công khai hoặc đường dẫn đã thay đổi.
              </p>
              <button
                type="button"
                onClick={onExit}
                className="h-10 px-5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)]"
              >
                Về trang chủ ChiaNhanh
              </button>
            </div>
          ) : (
            <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden">
              <div className="h-2 bg-gradient-to-r from-rose-500 via-pink-500 to-amber-400" />
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center text-sm font-display font-extrabold shrink-0 ${getPastelAvatarClass(
                      slip.personName
                    )}`}
                  >
                    {getAvatarInitials(slip.personName)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#564664] dark:text-[#A495B5] truncate">
                      Sổ nợ · {slip.ownerName}
                    </div>
                    <h1 className="font-display text-2xl font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                      {slip.personName}
                    </h1>
                  </div>
                </div>

                {/* Current Balance Highlight */}
                <div className="rounded-3xl bg-[#FFF7F3] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#564664] dark:text-[#A495B5] truncate">
                      {slip.currentBalance <= 0
                        ? 'Trạng thái'
                        : slip.direction === 'they_owe_me'
                        ? `Còn nợ ${slip.ownerName}`
                        : `${slip.ownerName} còn nợ`}
                    </div>
                    <div
                      className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 ${
                        slip.currentBalance <= 0
                          ? 'text-teal-600 dark:text-teal-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {slip.currentBalance <= 0 ? 'Đã tất toán' : formatVND(slip.currentBalance)}
                    </div>
                    {slip.dueDate && slip.currentBalance > 0 && (
                      <div className="text-[11px] font-medium text-[#7C6B8B] dark:text-[#A495B5] mt-1">
                        Hẹn thanh toán: {formatFullDate(slip.dueDate)}
                      </div>
                    )}
                  </div>
                  {slip.currentBalance <= 0 && (
                    <CheckCircle2 className="w-8 h-8 text-teal-600 dark:text-teal-400 shrink-0" />
                  )}
                </div>

                {/* Debtor Self-Action Card: (-) Subtract Request (Needs Approval) + Optional (+) Self-Add */}
                {showActionCard && (
                  <div
                    ref={actionSectionRef}
                    className={`scroll-mt-20 rounded-3xl border p-4 space-y-3 transition-colors ${
                      effectiveMode === 'add'
                        ? 'border-amber-200/80 dark:border-amber-500/25 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-teal-200/80 dark:border-teal-500/25 bg-teal-50/45 dark:bg-teal-950/20'
                    }`}
                  >
                    {canDebtorAdd && canDebtorSubtract ? (
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white/80 dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842]">
                        <button
                          type="button"
                          onClick={() => {
                            setActionMode('subtract');
                            setAmountRaw('');
                          }}
                          className={`h-9 px-2.5 rounded-xl text-xs font-display font-bold inline-flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                            effectiveMode === 'subtract'
                              ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-white shadow-xs'
                              : 'text-[#564664] dark:text-[#A495B5]'
                          }`}
                        >
                          <Minus className="w-3.5 h-3.5 shrink-0" />
                          <span>{isTheyOweOwner ? 'Báo đã trả (-)' : 'Đã nhận tiền (-)'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionMode('add');
                            setAmountRaw('');
                          }}
                          className={`h-9 px-2.5 rounded-xl text-xs font-display font-bold inline-flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                            effectiveMode === 'add'
                              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs'
                              : 'text-[#564664] dark:text-[#A495B5]'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Ghi thêm (+)</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-display text-xs font-extrabold truncate ${
                            effectiveMode === 'add'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-teal-700 dark:text-teal-300'
                          }`}
                        >
                          {effectiveMode === 'add'
                            ? isTheyOweOwner
                              ? 'Ghi thêm nợ (+) chờ duyệt'
                              : `Ghi thêm khoản ${slip.ownerName} nợ (+)`
                            : isTheyOweOwner
                            ? 'Báo đã trả bớt nợ (-)'
                            : 'Xác nhận đã nhận tiền (-)'}
                        </span>
                        {parsedInput.total > 0 && (
                          <span
                            className={`font-mono text-xs font-bold whitespace-nowrap shrink-0 ${
                              effectiveMode === 'add'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-teal-600 dark:text-teal-400'
                            }`}
                          >
                            {effectiveMode === 'add' ? '+' : '-'}
                            {formatVND(parsedInput.total)}
                          </span>
                        )}
                      </div>
                    )}

                    {requiresOwnerApproval ? (
                      <div
                        className={`flex items-center gap-1.5 text-[11px] font-medium ${
                          effectiveMode === 'add'
                            ? 'text-amber-700/90 dark:text-amber-300/90'
                            : 'text-teal-700/90 dark:text-teal-300/90'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {effectiveMode === 'add'
                            ? `Số dư sẽ tự cộng thêm sau khi ${slip.ownerName} xác nhận phê duyệt.`
                            : `Số dư sẽ tự trừ ngay sau khi ${slip.ownerName} xác nhận phê duyệt.`}
                        </span>
                      </div>
                    ) : (
                      !isTheyOweOwner &&
                      effectiveMode === 'subtract' && (
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-teal-700/90 dark:text-teal-300/90">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Số dư sẽ tự trừ ngay lập tức, không cần chờ duyệt.</span>
                        </div>
                      )
                    )}

                    <form onSubmit={handleSubmitAction} className="space-y-2.5">
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        {DEBTOR_QUICK_CHIPS.map((amt) => {
                          if (effectiveMode === 'subtract' && amt >= slip.currentBalance) return null;
                          return (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setAmountRaw(formatShortK(amt))}
                              className={`h-8 px-2.5 rounded-xl bg-white dark:bg-[#261F33] border text-xs font-mono font-semibold text-[#2D2235] dark:text-[#FFF8FB] whitespace-nowrap shrink-0 transition-colors ${
                                effectiveMode === 'add'
                                  ? 'border-amber-200/80 dark:border-[#3B2E4E] hover:bg-amber-50 dark:hover:bg-[#322742]'
                                  : 'border-teal-200/80 dark:border-[#3B2E4E] hover:bg-teal-50 dark:hover:bg-[#322742]'
                              }`}
                            >
                              {effectiveMode === 'add' ? '+' : '-'}
                              {formatShortK(amt)}
                            </button>
                          );
                        })}
                        {effectiveMode === 'subtract' && slip.currentBalance > 0 && (
                          <button
                            type="button"
                            onClick={() => setAmountRaw(String(slip.currentBalance))}
                            className="h-8 px-2.5 rounded-xl bg-teal-600/10 dark:bg-teal-400/15 border border-teal-300/80 dark:border-teal-500/35 text-xs font-display font-bold text-teal-700 dark:text-teal-300 whitespace-nowrap shrink-0 hover:bg-teal-600/15 transition-colors"
                          >
                            {isTheyOweOwner ? 'Trả hết' : 'Đã nhận đủ'} ({formatShortK(slip.currentBalance)})
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          ref={amountInputRef}
                          type="text"
                          value={amountRaw}
                          onChange={(e) => setAmountRaw(e.target.value)}
                          placeholder={
                            effectiveMode === 'add'
                              ? 'VD: 25k, 50.000...'
                              : isTheyOweOwner
                              ? 'Nhập số tiền đã trả (VD: 50k)...'
                              : 'Nhập số tiền đã nhận (VD: 50k)...'
                          }
                          className={`flex-1 min-w-0 h-10 px-3.5 rounded-2xl bg-white dark:bg-[#201A29] border text-sm font-mono font-semibold text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 ${
                            effectiveMode === 'add'
                              ? 'border-amber-200/80 dark:border-[#3B2E4E] focus:ring-amber-400'
                              : 'border-teal-200/80 dark:border-[#3B2E4E] focus:ring-teal-400'
                          }`}
                        />
                        <button
                          type="submit"
                          disabled={
                            submitting || parsedInput.total <= 0 || isSubtractOverBalance
                          }
                          className={`h-10 px-3.5 rounded-2xl text-white text-xs font-display font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 active:scale-[0.97] disabled:opacity-40 transition-all ${
                            effectiveMode === 'add'
                              ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 shadow-[0_6px_16px_-4px_rgba(245,158,11,0.45)]'
                              : 'bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 shadow-[0_6px_16px_-4px_rgba(20,184,166,0.4)]'
                          }`}
                        >
                          {requiresOwnerApproval ? (
                            <Send className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {submitting
                              ? requiresOwnerApproval
                                ? 'Đang gửi...'
                                : 'Đang lưu...'
                              : requiresOwnerApproval
                              ? 'Gửi duyệt'
                              : 'Trừ nợ ngay'}
                          </span>
                        </button>
                      </div>

                      {isSubtractOverBalance && (
                        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {isTheyOweOwner
                            ? `Số tiền báo trả không thể lớn hơn số nợ hiện tại (${formatVND(slip.currentBalance)}).`
                            : `Số tiền đã nhận không thể lớn hơn số nợ hiện tại (${formatVND(slip.currentBalance)}).`}
                        </p>
                      )}

                      <input
                        type="text"
                        maxLength={160}
                        value={noteRaw}
                        onChange={(e) => setNoteRaw(e.target.value)}
                        placeholder={
                          effectiveMode === 'add'
                            ? 'Ghi chú (VD: Cà phê, ăn trưa...)'
                            : isTheyOweOwner
                            ? 'Ghi chú (VD: Đã CK Vietcombank, đưa tiền mặt...)'
                            : 'Ghi chú (VD: Đã nhận CK, nhận tiền mặt...)'
                        }
                        className={`w-full h-9 px-3.5 rounded-2xl bg-white dark:bg-[#201A29] border text-xs text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 ${
                          effectiveMode === 'add'
                            ? 'border-amber-200/70 dark:border-[#3B2E4E] focus:ring-amber-400'
                            : 'border-teal-200/70 dark:border-[#3B2E4E] focus:ring-teal-400'
                        }`}
                      />
                    </form>
                  </div>
                )}

                {/* Live Approval Requests Status */}
                {paymentRequests.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#564664] dark:text-[#A495B5]">
                      <span className="truncate">
                        {paymentRequests.every((r) => r.requestType === 'add')
                          ? `Yêu cầu ghi thêm nợ đã gửi (${paymentRequests.length})`
                          : paymentRequests.every((r) => r.requestType !== 'add')
                          ? `Yêu cầu trừ nợ đã gửi (${paymentRequests.length})`
                          : `Yêu cầu chờ duyệt đã gửi (${paymentRequests.length})`}
                      </span>
                      {pendingCount > 0 && (
                        <span className="text-[11px] font-display font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
                          {pendingCount} chờ duyệt
                        </span>
                      )}
                    </div>
                    <div className="divide-y divide-rose-100/80 dark:divide-[#332842] rounded-2xl border border-rose-100/90 dark:border-[#332842] overflow-hidden bg-[#FFFBF9] dark:bg-[#1A1524]">
                      {paymentRequests.slice(0, 6).map((req) => {
                        const isAddReq = req.requestType === 'add';
                        return (
                        <div
                          key={req.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`font-mono font-bold whitespace-nowrap shrink-0 ${
                                  isAddReq
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-teal-600 dark:text-teal-400'
                                }`}
                              >
                                {isAddReq ? '+' : '-'}
                                {formatVND(req.amount)}
                              </span>
                              <span className="font-mono text-[#8C7B9B] truncate">
                                · {formatFullDate(req.entryDate)}
                              </span>
                            </div>
                            {req.note && (
                              <div className="text-[#564664] dark:text-[#C5B7D6] truncate mt-0.5">
                                {req.note}
                              </div>
                            )}
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-display font-bold whitespace-nowrap shrink-0 ${
                              req.status === 'pending'
                                ? 'text-amber-600 dark:text-amber-400'
                                : req.status === 'approved'
                                ? 'text-teal-600 dark:text-teal-400'
                                : 'text-rose-500 dark:text-rose-400'
                            }`}
                          >
                            {req.status === 'pending' ? (
                              <>
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                Chờ duyệt
                              </>
                            ) : req.status === 'approved' ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Đã duyệt
                              </>
                            ) : (
                              <>
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                                Từ chối
                              </>
                            )}
                          </span>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* VietQR Card */}
                {qrPayload && (
                  <div
                    ref={qrSectionRef}
                    className="scroll-mt-20 rounded-3xl border border-rose-100/90 dark:border-[#332842] p-4 space-y-3 text-center"
                  >
                    <div className="inline-flex items-center justify-center gap-1.5 text-xs font-display font-bold text-rose-600 dark:text-rose-300 whitespace-nowrap max-w-full">
                      <QrCode className="w-4 h-4 shrink-0" />
                      <span className="truncate">VietQR · {formatVND(slip.currentBalance)}</span>
                    </div>
                    <div className="mx-auto w-fit p-3.5 bg-white rounded-3xl border border-rose-100/90 shadow-xs">
                      <QRCodeCanvas value={qrPayload} size={196} level="M" includeMargin={false} />
                    </div>
                    <div className="space-y-0.5 text-xs">
                      <div className="font-semibold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                        {bankInfo?.shortName || slip.bankCode} ·{' '}
                        <span className="font-mono">{slip.bankAccount}</span>
                      </div>
                      {slip.bankAccountName && (
                        <div className="text-[#564664] dark:text-[#A495B5] truncate">
                          {slip.bankAccountName}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setBankPickerOpen(true)}
                      className="w-full h-11 px-3.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.99] text-white text-xs font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all"
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <span>Mở app ngân hàng để CK</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => copyVal('acc', slip.bankAccount, 'Đã sao chép số tài khoản')}
                        className="h-9 px-2.5 rounded-2xl border border-rose-200/80 dark:border-[#3B2E4E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-rose-50 dark:hover:bg-[#2D243B]"
                      >
                        {copiedKey === 'acc' ? <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" /> : <Copy className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                        <span>Chép STK</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyVal('memo', memoText, 'Đã sao chép nội dung CK')}
                        className="h-9 px-2.5 rounded-2xl border border-rose-200/80 dark:border-[#3B2E4E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-rose-50 dark:hover:bg-[#2D243B]"
                      >
                        {copiedKey === 'memo' ? <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" /> : <Copy className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                        <span>Chép ND CK</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Running Timeline */}
                <div ref={historySectionRef} className="scroll-mt-20 space-y-2.5">
                  <div className="text-xs font-semibold text-[#564664] dark:text-[#A495B5] truncate">
                    Lịch sử ({slip.recentEntries.length})
                  </div>
                  {slip.recentEntries.length === 0 ? (
                    <div className="text-xs text-[#8C7B9B] py-4 text-center">
                      Chưa có dòng ghi chép nào.
                    </div>
                  ) : (
                    <div className="divide-y divide-rose-100/80 dark:divide-[#332842] rounded-2xl border border-rose-100/90 dark:border-[#332842] overflow-hidden">
                      {[...slip.recentEntries].reverse().map((item) => {
                        const isAdd = item.type === 'add';
                        return (
                          <div
                            key={item.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                                  isAdd
                                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                                    : 'bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400'
                                }`}
                              >
                                {isAdd ? (
                                  <Plus className="w-3.5 h-3.5" />
                                ) : (
                                  <Minus className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`font-mono font-bold tabular-nums whitespace-nowrap shrink-0 ${
                                      isAdd
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-teal-600 dark:text-teal-400'
                                    }`}
                                  >
                                    {isAdd ? '+' : '-'}
                                    {formatVND(item.amount)}
                                  </span>
                                  <span className="font-mono text-[#8C7B9B] dark:text-[#8E7EA3] whitespace-nowrap truncate">
                                    · {formatFullDate(item.entryDate)}
                                    {item.addedBy === 'debtor'
                                      ? !isTheyOweOwner && !isAdd
                                        ? ' · Đã trừ'
                                        : ' · Đã duyệt'
                                      : ''}
                                  </span>
                                </div>
                                {item.note && (
                                  <div className="text-[#564664] dark:text-[#C5B7D6] truncate">
                                    {item.note}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="font-mono font-bold text-[#2D2235] dark:text-[#FFF8FB] shrink-0 tabular-nums whitespace-nowrap">
                              = {formatShortK(item.balanceAfter)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Compact Note-style footer */}
                  {slip.recentEntries.length > 0 && (
                    <div className="rounded-2xl bg-[#FFF7F3] dark:bg-[#191423] border border-rose-100/80 dark:border-[#332842] px-3.5 py-2.5 font-mono text-[11px] text-[#564664] dark:text-[#A495B5] space-y-0.5">
                      {slip.recentEntries.slice(-4).map((e) => (
                        <div key={`mini_${e.id}`} className="truncate">
                          {formatShortDate(e.entryDate)}: {e.type === 'add' ? '+' : '-'}
                          {formatShortK(e.amount)}
                          {e.note ? ` (${e.note})` : ''} = {formatShortK(e.balanceAfter)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {slip && (
        <FloatingDock
          ariaLabel="Điều hướng phiếu nợ"
          items={[
            {
              id: 'summary',
              label: 'Số dư',
              icon: Wallet,
              active: activeSection === 'summary',
              tone: 'rose',
              onClick: () => {
                setActiveSection('summary');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            },
            ...(showActionCard
              ? [
                  {
                    id: 'action',
                    label: canDebtorSubtract
                      ? isTheyOweOwner
                        ? 'Báo trả'
                        : 'Đã nhận'
                      : 'Ghi thêm',
                    icon: canDebtorSubtract ? Minus : Plus,
                    active: activeSection === 'action',
                    badge: pendingCount > 0 ? pendingCount : undefined,
                    tone: canDebtorSubtract ? ('teal' as const) : ('amber' as const),
                    onClick: () => {
                      setActiveSection('action');
                      actionSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      window.setTimeout(() => amountInputRef.current?.focus(), 250);
                    },
                  },
                ]
              : []),
            ...(qrPayload
              ? [
                  {
                    id: 'qr',
                    label: 'VietQR',
                    icon: QrCode,
                    active: activeSection === 'qr',
                    tone: 'rose' as const,
                    onClick: () => {
                      setActiveSection('qr');
                      qrSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    },
                  },
                ]
              : []),
            {
              id: 'history',
              label: 'Lịch sử',
              icon: History,
              active: activeSection === 'history',
              tone: 'slate',
              onClick: () => {
                setActiveSection('history');
                historySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              },
            },
            ...(!showActionCard
              ? [
                  {
                    id: 'home',
                    label: 'Trang chủ',
                    icon: Home,
                    onClick: onExit,
                  },
                ]
              : []),
          ] as DockItem[]}
        />
      )}

      {slip && (
        <BankAppPickerModal
          open={bankPickerOpen}
          bankCode={slip.bankCode}
          accountNumber={slip.bankAccount}
          accountName={slip.bankAccountName}
          amount={slip.currentBalance}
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
      )}
    </div>
  );
}
