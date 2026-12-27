import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Calendar, X } from 'lucide-react';
import type { DebtRecord, GroupMember } from '../types/models';
import { addDebtRecord, type ActorInfo } from '../lib/firestoreService';
import { formatVND } from '../lib/splitting';
import { useApp } from '../contexts/AppContext';

interface Props {
  groupId: string;
  members: GroupMember[];
  defaultCreditorId: string;
  actor: ActorInfo;
  onCreated?: (debt: DebtRecord) => void;
  onClose: () => void;
}

const QUICK_AMOUNTS = [50_000, 100_000, 200_000, 500_000, 1_000_000];
const QUICK_REASONS = ['Ứng hộ tiền ăn', 'Đặt cọc phòng', 'Vé di chuyển', 'Cho mượn tiền mặt'];

export function DebtFormModal({
  groupId,
  members,
  defaultCreditorId,
  actor,
  onCreated,
  onClose,
}: Props) {
  const { pushToast } = useApp();

  const [creditorId, setCreditorId] = useState(defaultCreditorId || members[0]?.id || '');
  const [debtorId, setDebtorId] = useState(() => {
    const other = members.find((m) => m.id !== (defaultCreditorId || members[0]?.id));
    return other?.id || '';
  });
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [openSlipAfterSave, setOpenSlipAfterSave] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!creditorId && members[0]) {
      setCreditorId(members[0].id);
    }
    if ((!debtorId || debtorId === creditorId) && members.length > 1) {
      const other = members.find((m) => m.id !== creditorId);
      if (other) setDebtorId(other.id);
    }
  }, [members, creditorId, debtorId]);

  const numericAmount = useMemo(() => {
    const cleaned = amountStr.replace(/[^\d]/g, '');
    return cleaned ? Number(cleaned) : 0;
  }, [amountStr]);

  const handleSwap = () => {
    const prevCred = creditorId;
    setCreditorId(debtorId);
    setDebtorId(prevCred);
  };

  const canSubmit =
    Boolean(title.trim()) &&
    numericAmount > 0 &&
    Boolean(debtorId) &&
    Boolean(creditorId) &&
    debtorId !== creditorId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const debtor = members.find((m) => m.id === debtorId);
    const creditor = members.find((m) => m.id === creditorId);
    if (!debtor || !creditor) return;

    setSubmitting(true);
    try {
      const debtId = await addDebtRecord(
        groupId,
        {
          title: title.trim(),
          debtorMemberId: debtor.id,
          debtorName: debtor.name,
          creditorMemberId: creditor.id,
          creditorName: creditor.name,
          amount: numericAmount,
          dueDate,
          note: note.trim(),
        },
        actor
      );
      pushToast({
        title: 'Đã ghi nhận khoản nợ mới',
        description: `${debtor.name} nợ ${creditor.name} · ${formatVND(numericAmount)}`,
        tone: 'success',
      });
      if (openSlipAfterSave && onCreated) {
        onCreated({
          id: debtId,
          groupId,
          title: title.trim(),
          debtorMemberId: debtor.id,
          debtorName: debtor.name,
          creditorMemberId: creditor.id,
          creditorName: creditor.name,
          amount: numericAmount,
          paidAmount: 0,
          payments: [],
          dueDate,
          note: note.trim(),
          status: 'unpaid',
          reminderCount: 0,
          createdByUid: actor.uid,
          createdByName: actor.name,
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Thêm khoản ghi nợ"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Ghi nợ mới
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tạo khoản nợ riêng và gửi ngay phiếu báo nợ kèm mã VietQR cho người nợ.
            </p>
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {members.length < 2 ? (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 p-4 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              Nhóm cần ít nhất <strong>2 thành viên</strong> để ghi nợ. Hãy thêm thành viên trong tab <strong>Thành viên</strong> trước.
            </div>
          ) : (
            <>
              {/* Debtor <-> Creditor Pair */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Người nợ tiền
                  </label>
                  <select
                    value={debtorId}
                    onChange={(e) => setDebtorId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleSwap}
                  title="Đổi chiều nợ"
                  aria-label="Đổi chiều người nợ và người nhận"
                  className="h-11 w-full sm:w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Nợ ai (Người nhận)
                  </label>
                  <select
                    value={creditorId}
                    onChange={(e) => setCreditorId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {debtorId && debtorId === creditorId && (
                <p className="text-xs text-rose-600 dark:text-rose-400 -mt-2">
                  Người nợ và người nhận tiền phải là hai thành viên khác nhau.
                </p>
              )}

              {/* Amount Input & One-Tap Presets */}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Số tiền nợ (VNĐ)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={numericAmount > 0 ? new Intl.NumberFormat('vi-VN').format(numericAmount) : ''}
                    onChange={(e) => setAmountStr(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="0"
                    className="w-full h-12 pl-4 pr-12 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                    ₫
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-0.5">
                  {QUICK_AMOUNTS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmountStr(String(numericAmount + val))}
                      className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-mono font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                    >
                      +{val >= 1_000_000 ? `${val / 1_000_000}tr` : `${val / 1000}k`}
                    </button>
                  ))}
                  {numericAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmountStr('')}
                      className="h-9 px-2.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
                    >
                      Xóa
                    </button>
                  )}
                </div>
              </div>

              {/* Reason / Title */}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Nội dung / Lý do ghi nợ
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Ứng hộ vé máy bay, Tiền cọc homestay..."
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-0.5">
                  {QUICK_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setTitle(reason)}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 transition-colors whitespace-nowrap shrink-0"
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>

              {/* Due Date & Note */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Hạn thanh toán (tùy chọn)
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    {!dueDate && (
                      <Calendar className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 hidden" />
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Ghi chú gửi kèm
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Lời nhắn thêm..."
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Auto-open debt slip toggle */}
              <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={openSlipAfterSave}
                  onChange={(e) => setOpenSlipAfterSave(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Mở ngay Phiếu báo nợ &amp; mã VietQR để gửi cho người nợ sau khi lưu
                </span>
              </label>

              <div className="pt-1 pb-safe">
                <button
                  type="submit"
                  disabled={!canSubmit || submitting}
                  className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Đang lưu khoản nợ...' : 'Lưu khoản ghi nợ'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
