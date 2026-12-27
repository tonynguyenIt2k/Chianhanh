import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Filter,
  Plus,
  QrCode,
  Scale,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import type { Expense, Group } from '../types/models';
import {
  formatCompactVND,
  formatVND,
  type DebtTransfer,
  type MemberBalance,
} from '../lib/splitting';
import { useApp } from '../contexts/AppContext';
import { getAvatarInitials, getPastelAvatarClass } from './CuteBrandMark';
import { SwipeableListItem, type SwipeAction } from './SwipeableListItem';

interface Props {
  group: Group;
  expenses: Expense[];
  balances: MemberBalance[];
  splitTransfers: DebtTransfer[];
  totalExpenseAmount: number;
  perPersonAverage: number;
  canAddExpense: boolean;
  canSettleDebt: boolean;
  onOpenNewExpense: () => void;
  onOpenSplitDebtSlip: (transfer: DebtTransfer) => void;
  onQuickSettleTransfer: (transfer: DebtTransfer) => Promise<void>;
}

export function DebtsPanel({
  group,
  expenses,
  balances,
  splitTransfers,
  totalExpenseAmount,
  perPersonAverage,
  canAddExpense,
  canSettleDebt,
  onOpenNewExpense,
  onOpenSplitDebtSlip,
  onQuickSettleTransfer,
}: Props) {
  const { pushToast } = useApp();
  const [filter, setFilter] = useState<'all' | 'refund' | 'owe' | 'balanced'>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [settlingKey, setSettlingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!filterOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [filterOpen]);

  const paidCountByMember = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of expenses) {
      map.set(exp.paidByMemberId, (map.get(exp.paidByMemberId) || 0) + 1);
    }
    return map;
  }, [expenses]);

  const creditors = useMemo(() => balances.filter((b) => b.netBalance > 1), [balances]);
  const debtors = useMemo(() => balances.filter((b) => b.netBalance < -1), [balances]);
  const balancedMembers = useMemo(
    () => balances.filter((b) => Math.abs(b.netBalance) <= 1),
    [balances]
  );

  const totalToReimburse = useMemo(
    () => creditors.reduce((sum, b) => sum + b.netBalance, 0),
    [creditors]
  );

  const totalToPayMore = useMemo(
    () => debtors.reduce((sum, b) => sum + Math.abs(b.netBalance), 0),
    [debtors]
  );

  const filterOptions: Array<{
    key: 'all' | 'refund' | 'owe' | 'balanced';
    label: string;
    count: number;
  }> = [
    { key: 'all', label: 'Tất cả', count: balances.length },
    { key: 'refund', label: 'Được hoàn', count: creditors.length },
    { key: 'owe', label: 'Đóng thêm', count: debtors.length },
    { key: 'balanced', label: 'Cân bằng', count: balancedMembers.length },
  ];

  const activeFilterLabel = filterOptions.find((o) => o.key === filter)?.label || 'Tất cả';

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return balances.filter((b) => {
      if (filter === 'refund' && b.netBalance <= 1) return false;
      if (filter === 'owe' && b.netBalance >= -1) return false;
      if (filter === 'balanced' && Math.abs(b.netBalance) > 1) return false;
      if (!q) return true;
      return b.memberName.toLowerCase().includes(q);
    });
  }, [balances, filter, search]);

  const handleCopySummary = async () => {
    const lines: string[] = [
      `TỔNG KẾT · ${group.name}`,
      `Tổng chi: ${formatVND(totalExpenseAmount)} (${expenses.length} khoản)`,
      `Mỗi người (TB): ${formatVND(perPersonAverage)}`,
      '',
    ];

    for (const b of balances) {
      const statusText =
        b.netBalance > 1
          ? `Hoàn +${formatVND(b.netBalance)}`
          : b.netBalance < -1
          ? `Đóng ${formatVND(Math.abs(b.netBalance))}`
          : '0 ₫';
      lines.push(
        `• ${b.memberName}: Chi ${formatCompactVND(b.totalPaid)} · Mất ${formatCompactVND(b.totalShare)} → ${statusText}`
      );
    }

    if (splitTransfers.length > 0) {
      lines.push('', 'CHUYỂN KHOẢN:');
      for (const tr of splitTransfers) {
        lines.push(`• ${tr.fromMemberName} → ${tr.toMemberName}: ${formatVND(tr.amount)}`);
      }
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      pushToast({ title: 'Đã sao chép tổng kết', tone: 'success' });
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      pushToast({ title: 'Không thể sao chép', tone: 'warning' });
    }
  };

  const handleSettle = async (tr: DebtTransfer) => {
    const key = `${tr.fromMemberId}_${tr.toMemberId}`;
    setSettlingKey(key);
    try {
      await onQuickSettleTransfer(tr);
    } finally {
      setSettlingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Search + Filter Funnel + Copy Button */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#8C7B9B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm thành viên..."
            className="w-full h-11 pl-10 pr-8 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#8C7B9B]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter Funnel */}
        <div className="relative shrink-0" ref={filterRef}>
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-label="Lọc thành viên"
            className={`h-11 px-3 rounded-2xl border cute-card inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
              filter !== 'all' || filterOpen
                ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-500/60 text-rose-600 dark:text-rose-300'
                : 'bg-white dark:bg-[#201A29] border-rose-100/90 dark:border-[#332842] text-[#564664] dark:text-[#C5B7D6]'
            }`}
          >
            <Filter className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{activeFilterLabel}</span>
          </button>

          {filterOpen && (
            <div className="absolute right-0 mt-2 w-48 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-xl p-1.5 z-30">
              {filterOptions.map((opt) => {
                const active = filter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setFilter(opt.key);
                      setFilterOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 whitespace-nowrap ${
                      active
                        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300'
                        : 'text-[#2D2235] dark:text-[#FFF8FB] hover:bg-[#FFF9F5] dark:hover:bg-[#282035]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      {active ? (
                        <Check className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    <span className="text-[11px] font-mono text-[#8C7B9B] shrink-0">
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopySummary}
          aria-label="Sao chép tổng kết"
          className="h-11 px-3.5 rounded-2xl border border-rose-100/90 dark:border-[#332842] bg-white dark:bg-[#201A29] hover:bg-rose-50 dark:hover:bg-[#332842] cute-card text-[#2D2235] dark:text-[#FFF8FB] text-xs font-display font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {copiedSummary ? (
            <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          ) : (
            <Copy className="w-4 h-4 text-rose-500 dark:text-rose-300 shrink-0" />
          )}
          <span className="hidden sm:inline">{copiedSummary ? 'Đã chép' : 'Sao chép'}</span>
        </button>
      </div>

      {/* Compact 2x2 Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3 sm:p-3.5">
          <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
            Tổng chi
          </div>
          <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-[#2D2235] dark:text-[#FFF8FB] mt-0.5 truncate">
            {formatVND(totalExpenseAmount)}
          </div>
          <div className="text-[11px] text-[#8C7B9B] mt-0.5 truncate">
            {expenses.length} khoản
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3 sm:p-3.5">
          <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
            Mỗi người
          </div>
          <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-[#2D2235] dark:text-[#FFF8FB] mt-0.5 truncate">
            {formatVND(perPersonAverage)}
          </div>
          <div className="text-[11px] text-[#8C7B9B] mt-0.5 truncate">
            {balances.length} thành viên
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3 sm:p-3.5">
          <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
            Được hoàn
          </div>
          <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-0.5 truncate">
            {formatVND(totalToReimburse)}
          </div>
          <div className="text-[11px] text-[#8C7B9B] mt-0.5 truncate">
            {creditors.length} người thừa
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3 sm:p-3.5">
          <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
            Đóng thêm
          </div>
          <div
            className={`text-base sm:text-xl font-bold font-mono tabular-nums mt-0.5 truncate ${
              totalToPayMore > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-teal-600 dark:text-teal-400'
            }`}
          >
            {formatVND(totalToPayMore)}
          </div>
          <div className="text-[11px] text-[#8C7B9B] mt-0.5 truncate">
            {debtors.length > 0 ? `${debtors.length} người thiếu` : 'Cân bằng'}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {expenses.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-7 text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-500 flex items-center justify-center">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
            Chưa có khoản chi nào
          </div>
          {canAddExpense && (
            <button
              type="button"
              onClick={onOpenNewExpense}
              className="hidden lg:inline-flex h-10 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Thêm chi đầu tiên
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Section 1: Optimized Reimbursement Transfers (Swipe left for QR / Đã hoàn) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] inline-flex items-center gap-1.5 truncate">
                <Scale className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="truncate">Hoàn tiền ({splitTransfers.length})</span>
              </h3>
              {splitTransfers.length > 0 && (
                <span className="text-[11px] text-[#8C7B9B] whitespace-nowrap shrink-0">
                  Kéo trái để thao tác
                </span>
              )}
            </div>

            {splitTransfers.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card px-4 py-3.5 flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="text-xs font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                  Đã hoàn tiền cân bằng
                </span>
              </div>
            ) : (
              <div className="divide-y divide-rose-100/80 dark:divide-[#2A2236] rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden">
                {splitTransfers.map((tr) => {
                  const key = `${tr.fromMemberId}_${tr.toMemberId}`;
                  const actions: SwipeAction[] = [
                    {
                      id: 'qr',
                      label: 'Phiếu QR',
                      icon: QrCode,
                      tone: 'slate',
                      onClick: () => onOpenSplitDebtSlip(tr),
                    },
                    ...(canSettleDebt
                      ? [
                          {
                            id: 'settle',
                            label: settlingKey === key ? '...' : 'Đã hoàn',
                            icon: CheckCircle2,
                            tone: 'teal' as const,
                            disabled: settlingKey === key,
                            onClick: () => handleSettle(tr),
                          },
                        ]
                      : []),
                  ];

                  return (
                    <SwipeableListItem
                      key={key}
                      variant="row"
                      actions={actions}
                      onClick={() => onOpenSplitDebtSlip(tr)}
                      contentClassName="px-4 py-3.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                            {tr.fromMemberName}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#8C7B9B] shrink-0" />
                          <span className="text-sm font-display font-bold text-teal-700 dark:text-teal-300 truncate">
                            {tr.toMemberName}
                          </span>
                        </div>
                        <span className="text-sm font-mono font-bold tabular-nums text-[#2D2235] dark:text-[#FFF8FB] whitespace-nowrap shrink-0">
                          {formatVND(tr.amount)}
                        </span>
                      </div>
                    </SwipeableListItem>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Per-Member Cost Breakdown */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
              Từng thành viên ({filteredBalances.length})
            </h3>

            {filteredBalances.length === 0 ? (
              <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-5 text-center text-xs text-[#564664] dark:text-[#A495B5]">
                Không có kết quả.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredBalances.map((b) => {
                  const isRefund = b.netBalance > 1;
                  const isOwe = b.netBalance < -1;
                  const paidCount = paidCountByMember.get(b.memberId) || 0;

                  return (
                    <div
                      key={b.memberId}
                      className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-display font-extrabold shrink-0 ${getPastelAvatarClass(
                              b.memberName
                            )}`}
                          >
                            {getAvatarInitials(b.memberName)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                              {b.memberName}
                            </div>
                            <div className="text-[11px] text-[#8C7B9B] dark:text-[#A495B5] truncate">
                              {paidCount > 0 ? `Đã chi ${paidCount} khoản` : 'Chưa chi'}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm sm:text-base font-mono font-bold tabular-nums whitespace-nowrap ${
                              isRefund
                                ? 'text-teal-600 dark:text-teal-400'
                                : isOwe
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[#8C7B9B]'
                            }`}
                          >
                            {isRefund
                              ? `+${formatVND(b.netBalance)}`
                              : isOwe
                              ? formatVND(b.netBalance)
                              : '0 ₫'}
                          </div>
                          <div
                            className={`text-[10px] font-semibold whitespace-nowrap ${
                              isRefund
                                ? 'text-teal-600 dark:text-teal-400'
                                : isOwe
                                ? 'text-rose-500 dark:text-rose-400'
                                : 'text-[#8C7B9B]'
                            }`}
                          >
                            {isRefund ? 'Được hoàn' : isOwe ? 'Đóng thêm' : 'Cân bằng'}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-rose-100/80 dark:border-[#2A2236]">
                        <div className="rounded-xl bg-[#FFF9F5] dark:bg-[#191423] px-2.5 py-1.5 min-w-0">
                          <div className="text-[10px] text-[#8C7B9B] truncate">Đã chi</div>
                          <div className="text-xs font-mono font-bold tabular-nums text-[#2D2235] dark:text-[#FFF8FB] truncate">
                            {formatCompactVND(b.totalPaid)}
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#FFF9F5] dark:bg-[#191423] px-2.5 py-1.5 min-w-0">
                          <div className="text-[10px] text-[#8C7B9B] truncate">Phần mất</div>
                          <div className="text-xs font-mono font-bold tabular-nums text-[#2D2235] dark:text-[#FFF8FB] truncate">
                            {formatCompactVND(b.totalShare)}
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#FFF9F5] dark:bg-[#191423] px-2.5 py-1.5 min-w-0">
                          <div className="text-[10px] text-[#8C7B9B] truncate">
                            {isRefund ? 'Hoàn lại' : isOwe ? 'Đóng thêm' : 'Chênh lệch'}
                          </div>
                          <div
                            className={`text-xs font-mono font-bold tabular-nums truncate ${
                              isRefund
                                ? 'text-teal-600 dark:text-teal-400'
                                : isOwe
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[#8C7B9B]'
                            }`}
                          >
                            {isRefund
                              ? `+${formatCompactVND(b.netBalance)}`
                              : isOwe
                              ? formatCompactVND(Math.abs(b.netBalance))
                              : '0 ₫'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
