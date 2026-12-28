import React, { useEffect, useMemo, useState } from 'react';
import { Check, Equal, Percent, RotateCcw, X } from 'lucide-react';
import {
  EXPENSE_CATEGORY_LABELS,
  type Expense,
  type ExpenseCategory,
  type GroupMember,
  type SplitType,
} from '../types/models';
import { computeEqualSplits, computePercentageSplits, formatVND } from '../lib/splitting';
import {
  addExpense,
  submitPendingGroupChange,
  updateExpense,
  type ActorInfo,
} from '../lib/firestoreService';
import { useApp } from '../contexts/AppContext';

interface Props {
  groupId: string;
  currentTotalExpense: number;
  members: GroupMember[];
  defaultPayerId: string;
  editingExpense?: Expense | null;
  requiresApproval?: boolean;
  shareToken?: string;
  proposerName?: string;
  onUpdateProposerName?: (name: string) => void;
  actor: ActorInfo;
  onClose: () => void;
}

const QUICK_AMOUNTS = [50_000, 100_000, 200_000, 500_000];

const CATEGORY_OPTIONS: ExpenseCategory[] = [
  'an_uong',
  'di_chuyen',
  'luu_tru',
  'vui_choi',
  'mua_sam',
  'khac',
];

export function ExpenseFormModal({
  groupId,
  currentTotalExpense,
  members,
  defaultPayerId,
  editingExpense,
  requiresApproval = false,
  shareToken = '',
  proposerName = '',
  onUpdateProposerName,
  actor,
  onClose,
}: Props) {
  const { pushToast } = useApp();
  const [guestLabel, setGuestLabel] = useState(proposerName || actor.name || '');

  const [title, setTitle] = useState(editingExpense?.title || '');
  const [amountStr, setAmountStr] = useState(
    editingExpense ? String(Math.round(editingExpense.amount)) : ''
  );
  const [category, setCategory] = useState<ExpenseCategory>(editingExpense?.category || 'an_uong');
  const [paidByMemberId, setPaidByMemberId] = useState(
    editingExpense?.paidByMemberId || defaultPayerId || members[0]?.id || ''
  );
  const [splitType, setSplitType] = useState<SplitType>(editingExpense?.splitType || 'equal');
  const [expenseDate, setExpenseDate] = useState(
    editingExpense?.expenseDate || new Date().toISOString().slice(0, 10)
  );
  const [note, setNote] = useState(editingExpense?.note || '');
  const [submitting, setSubmitting] = useState(false);

  // Selected member IDs for equal split (restricted to currently active members)
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const activeIds = new Set(members.map((m) => m.id));
    if (editingExpense) {
      const filtered = editingExpense.splits
        .map((s) => s.memberId)
        .filter((id) => activeIds.has(id));
      return filtered.length > 0 ? filtered : members.map((m) => m.id);
    }
    return members.map((m) => m.id);
  });

  // Percentages map for percentage split (normalized to 100% among active members)
  const [percentages, setPercentages] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    if (editingExpense) {
      const rawSum = members.reduce((sum, m) => {
        const found = editingExpense.splits.find((s) => s.memberId === m.id);
        return sum + (found ? found.percentage : 0);
      }, 0);
      if (rawSum > 0) {
        let running = 0;
        const positiveMembers = members.filter((m) =>
          editingExpense.splits.some((s) => s.memberId === m.id && s.percentage > 0)
        );
        for (const m of members) map[m.id] = 0;
        positiveMembers.forEach((m, idx) => {
          const found = editingExpense.splits.find((s) => s.memberId === m.id);
          const raw = found ? found.percentage : 0;
          const isLast = idx === positiveMembers.length - 1;
          const normalized = isLast
            ? Math.max(0, Number((100 - running).toFixed(2)))
            : Number(((raw / rawSum) * 100).toFixed(2));
          running += normalized;
          map[m.id] = normalized;
        });
        return map;
      }
    }
    const equalPct = members.length > 0 ? Number((100 / members.length).toFixed(2)) : 0;
    members.forEach((m, idx) => {
      map[m.id] =
        idx === members.length - 1
          ? Number((100 - equalPct * (members.length - 1)).toFixed(2))
          : equalPct;
    });
    return map;
  });

  useEffect(() => {
    const activeIds = new Set(members.map((m) => m.id));
    if ((!paidByMemberId || !activeIds.has(paidByMemberId)) && members.length > 0) {
      setPaidByMemberId(members[0].id);
    }
  }, [members, paidByMemberId]);

  const numericAmount = useMemo(() => {
    const cleaned = amountStr.replace(/[^\d]/g, '');
    return cleaned ? Number(cleaned) : 0;
  }, [amountStr]);

  const totalPercentage = useMemo(() => {
    const sum = members.reduce((acc, m) => acc + (Number(percentages[m.id]) || 0), 0);
    return Number(sum.toFixed(2));
  }, [members, percentages]);

  const previewSplits = useMemo(() => {
    if (numericAmount <= 0) return [];
    if (splitType === 'equal') {
      const active = members.filter((m) => selectedIds.includes(m.id));
      return computeEqualSplits(
        numericAmount,
        active.map((m) => ({ id: m.id, name: m.name }))
      );
    }
    return computePercentageSplits(
      numericAmount,
      members.map((m) => ({
        memberId: m.id,
        memberName: m.name,
        percentage: Number(percentages[m.id]) || 0,
      }))
    );
  }, [numericAmount, splitType, members, selectedIds, percentages]);

  const toggleParticipant = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev; // Keep at least 1 participant
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const resetPercentagesEqually = () => {
    const targetMembers = members.filter((m) => selectedIds.includes(m.id));
    const list = targetMembers.length > 0 ? targetMembers : members;
    const base = Number((100 / list.length).toFixed(2));
    const next: Record<string, number> = {};
    for (const m of members) next[m.id] = 0;
    list.forEach((m, idx) => {
      next[m.id] = idx === list.length - 1 ? Number((100 - base * (list.length - 1)).toFixed(2)) : base;
    });
    setPercentages(next);
  };

  const fillRemainingToMember = (memberId: string) => {
    const othersSum = members.reduce(
      (acc, m) => (m.id === memberId ? acc : acc + (Number(percentages[m.id]) || 0)),
      0
    );
    const rem = Math.max(0, Number((100 - othersSum).toFixed(2)));
    setPercentages((prev) => ({ ...prev, [memberId]: rem }));
  };

  const addQuickAmount = (delta: number) => {
    setAmountStr(String(numericAmount + delta));
  };

  const canSubmit = useMemo(() => {
    if (!title.trim() || numericAmount <= 0 || !paidByMemberId) return false;
    if (splitType === 'equal') return selectedIds.length > 0;
    return Math.abs(totalPercentage - 100) <= 0.05 && previewSplits.length > 0;
  }, [title, numericAmount, paidByMemberId, splitType, selectedIds.length, totalPercentage, previewSplits.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const payer = members.find((m) => m.id === paidByMemberId);
    if (!payer) return;

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        amount: numericAmount,
        category,
        paidByMemberId: payer.id,
        paidByName: payer.name,
        splitType,
        splits: previewSplits,
        note: note.trim(),
        expenseDate,
      };

      if (requiresApproval) {
        const finalProposer = guestLabel.trim() || actor.name || 'Khách';
        if (shareToken && onUpdateProposerName) {
          onUpdateProposerName(finalProposer);
        }
        await submitPendingGroupChange({
          groupId,
          changeType: editingExpense ? 'expense_update' : 'expense_create',
          shareToken,
          proposerUid: shareToken ? '' : actor.uid,
          proposerName: finalProposer,
          targetExpenseId: editingExpense?.id || '',
          summary: editingExpense
            ? `Sửa "${payload.title}" (${formatVND(payload.amount)})`
            : `Thêm "${payload.title}" (${formatVND(payload.amount)})`,
          payload,
        });
        pushToast({
          title: 'Đã gửi đề xuất chờ trưởng nhóm duyệt',
          description: `${payload.title} · ${formatVND(payload.amount)}`,
          tone: 'info',
        });
      } else if (editingExpense) {
        await updateExpense(groupId, currentTotalExpense, editingExpense, payload, actor);
        pushToast({
          title: 'Đã cập nhật khoản chi',
          description: 'Dấu vết chỉnh sửa đã được lưu tự động.',
          tone: 'success',
        });
      } else {
        await addExpense(groupId, currentTotalExpense, payload, actor);
        pushToast({
          title: 'Đã thêm khoản chi mới',
          description: `${payload.title} · ${formatVND(payload.amount)}`,
          tone: 'success',
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingExpense ? 'Chỉnh sửa khoản chi' : 'Thêm khoản chi mới'}
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {editingExpense ? 'Chỉnh sửa khoản chi' : 'Thêm khoản chi mới'}
            </h3>
            {editingExpense && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                Mọi thay đổi sẽ được lưu vào dấu vết chỉnh sửa (lần sửa #{editingExpense.editCount + 1})
              </p>
            )}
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
          {/* Title & Amount */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Nội dung chi tiêu
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Lẩu hải sản tối thứ 7, Vé cáp treo, Tiền phòng..."
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Tổng số tiền (VNĐ)
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={numericAmount > 0 ? new Intl.NumberFormat('vi-VN').format(numericAmount) : ''}
                  onChange={(e) => setAmountStr(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0"
                  className="w-full h-12 pl-3.5 pr-12 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                  ₫
                </span>
              </div>
              {/* One-tap quick amount chips */}
              <div className="flex items-center gap-2 mt-2 overflow-x-auto pb-0.5">
                {QUICK_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => addQuickAmount(val)}
                    className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-mono font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    +{val / 1000}k
                  </button>
                ))}
                {numericAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmountStr('')}
                    className="h-9 px-2.5 rounded-lg text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    Xóa
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Payer & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Người ứng tiền trả
              </label>
              <select
                value={paidByMemberId}
                onChange={(e) => setPaidByMemberId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Ngày chi
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Category Selector */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Danh mục
            </label>
            <div className="grid grid-cols-3 gap-2">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`h-10 px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {EXPENSE_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          {/* Split Method Switch (One-tap segmented control) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Cách chia tiền
              </label>
              {splitType === 'percentage' && (
                <button
                  type="button"
                  onClick={resetPercentagesEqually}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Chia đều lại %
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setSplitType('equal')}
                className={`h-10 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                  splitType === 'equal'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Equal className="w-4 h-4 shrink-0" />
                <span>Chia đều</span>
              </button>
              <button
                type="button"
                onClick={() => setSplitType('percentage')}
                className={`h-10 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                  splitType === 'percentage'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Percent className="w-4 h-4 shrink-0" />
                <span>Theo %</span>
              </button>
            </div>

            {/* Equal Split Participant Checkboxes */}
            {splitType === 'equal' ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 px-1">
                  <span className="truncate">Thành viên ({selectedIds.length}/{members.length})</span>
                  {numericAmount > 0 && selectedIds.length > 0 && (
                    <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-medium whitespace-nowrap shrink-0">
                      ~{formatVND(numericAmount / selectedIds.length)} / người
                    </span>
                  )}
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {members.map((m) => {
                    const checked = selectedIds.includes(m.id);
                    const splitRow = previewSplits.find((s) => s.memberId === m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleParticipant(m.id)}
                        className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {m.name}
                          </span>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0 ml-2">
                          {checked && splitRow ? formatVND(splitRow.amount) : 'Không chia'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Percentage Split Editor */
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-slate-500 dark:text-slate-400">
                    Tổng tỷ lệ đóng góp
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      Math.abs(totalPercentage - 100) <= 0.05
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {totalPercentage}% / 100%
                    {Math.abs(totalPercentage - 100) > 0.05
                      ? ` (${totalPercentage < 100 ? `thiếu ${(100 - totalPercentage).toFixed(1)}%` : `dư ${(totalPercentage - 100).toFixed(1)}%`})`
                      : ' · Hợp lệ'}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {members.map((m) => {
                    const pct = percentages[m.id] ?? 0;
                    const splitRow = previewSplits.find((s) => s.memberId === m.id);
                    return (
                      <div
                        key={m.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {m.name}
                          </div>
                          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {splitRow ? formatVND(splitRow.amount) : '0 ₫'}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {Math.abs(totalPercentage - 100) > 0.05 && (
                            <button
                              type="button"
                              onClick={() => fillRemainingToMember(m.id)}
                              className="h-9 px-2 rounded-lg text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap"
                            >
                              Bù %
                            </button>
                          )}
                          <div className="relative w-22">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              value={pct}
                              onChange={(e) => {
                                const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                                setPercentages((prev) => ({ ...prev, [m.id]: val }));
                              }}
                              className="w-full h-10 pl-2.5 pr-6 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                              %
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Optional Note */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Ghi chú (không bắt buộc)
            </label>
            <input
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Thêm địa điểm, mã hóa đơn hoặc ghi chú thêm..."
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {requiresApproval && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-700/50 p-3 space-y-2">
              <div className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                Thay đổi này sẽ được gửi vào hàng chờ để Trưởng nhóm duyệt trước khi áp dụng.
              </div>
              {shareToken && (
                <div>
                  <label className="block text-[11px] font-medium text-amber-900/80 dark:text-amber-200/80 mb-1">
                    Tên người đề xuất
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={guestLabel}
                    onChange={(e) => setGuestLabel(e.target.value)}
                    placeholder="VD: Minh, Lan..."
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-700/60 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
            </div>
          )}

          <div className="pt-2 pb-safe">
            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting
                ? 'Đang gửi...'
                : requiresApproval
                ? editingExpense
                  ? 'Gửi duyệt chỉnh sửa'
                  : 'Gửi duyệt khoản chi'
                : editingExpense
                ? 'Lưu thay đổi & Ghi dấu vết'
                : 'Thêm khoản chi ngay'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
