import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Pause,
  PiggyBank,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  addGroupFundEntry,
  addRecurringExpense,
  deleteGroupFundEntry,
  deleteRecurringExpense,
  generateExpenseFromRecurring,
  toggleRecurringExpenseActive,
  type ActorInfo,
} from '../lib/firestoreService';
import { computeEqualSplits, formatVND } from '../lib/splitting';
import { formatFullDate } from '../lib/personalDebtService';
import {
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
  type GroupFundEntry,
  type GroupFundEntryType,
  type GroupMember,
  type RecurringCadence,
  type RecurringExpense,
} from '../types/models';

interface Props {
  groupId: string;
  currentTotalExpense: number;
  members: GroupMember[];
  recurringExpenses: RecurringExpense[];
  fundEntries: GroupFundEntry[];
  canEdit: boolean;
  canDelete: boolean;
  actor: ActorInfo | null;
  onNotify: (title: string, description?: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

const RECURRING_PRESETS: Array<{ title: string; category: ExpenseCategory }> = [
  { title: 'Tiền phòng hàng tháng', category: 'luu_tru' },
  { title: 'Tiền điện nước', category: 'luu_tru' },
  { title: 'Internet / Wi-Fi', category: 'khac' },
  { title: 'Netflix / Spotify nhóm', category: 'vui_choi' },
];

export function RecurringAndFundPanel({
  groupId,
  currentTotalExpense,
  members,
  recurringExpenses,
  fundEntries,
  canEdit,
  canDelete,
  actor,
  onNotify,
}: Props) {
  const [subTab, setSubTab] = useState<'fund' | 'recurring'>('fund');

  // Shared fund composer state
  const [fundType, setFundType] = useState<GroupFundEntryType>('contribute');
  const [fundTitle, setFundTitle] = useState('');
  const [fundAmount, setFundAmount] = useState('');
  const [fundMemberId, setFundMemberId] = useState(members[0]?.id || '');
  const [fundCategory, setFundCategory] = useState<ExpenseCategory>('an_uong');
  const [fundNote, setFundNote] = useState('');
  const [savingFund, setSavingFund] = useState(false);

  // Recurring composer state
  const [showRecForm, setShowRecForm] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState<ExpenseCategory>('luu_tru');
  const [recPayerId, setRecPayerId] = useState(members[0]?.id || '');
  const [recCadence, setRecCadence] = useState<RecurringCadence>('monthly');
  const [recDay, setRecDay] = useState(() => new Date().getDate());
  const [recNote, setRecNote] = useState('');
  const [savingRec, setSavingRec] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  // Fund KPIs
  const fundSummary = useMemo(() => {
    let totalIn = 0;
    let totalSpend = 0;
    let totalRefund = 0;
    const byMember = new Map<string, number>();
    for (const m of members) byMember.set(m.id, 0);

    for (const entry of fundEntries) {
      if (entry.type === 'contribute') {
        totalIn += entry.amount;
        if (entry.memberId && byMember.has(entry.memberId)) {
          byMember.set(entry.memberId, (byMember.get(entry.memberId) || 0) + entry.amount);
        }
      } else if (entry.type === 'spend') {
        totalSpend += entry.amount;
      } else if (entry.type === 'refund') {
        totalRefund += entry.amount;
        if (entry.memberId && byMember.has(entry.memberId)) {
          byMember.set(entry.memberId, Math.max(0, (byMember.get(entry.memberId) || 0) - entry.amount));
        }
      }
    }

    const balance = totalIn - totalSpend - totalRefund;
    return { totalIn, totalSpend, totalRefund, balance, byMember };
  }, [fundEntries, members]);

  const today = new Date().toISOString().slice(0, 10);
  const dueRecurringCount = useMemo(
    () => recurringExpenses.filter((r) => r.active && r.nextDueDate <= today).length,
    [recurringExpenses, today]
  );

  const handleAddFund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !canEdit) return;
    const amt = Math.round(Number(fundAmount.replace(/[^\d]/g, '')) || 0);
    if (amt <= 0) {
      onNotify('Số tiền không hợp lệ', 'Nhập số tiền lớn hơn 0 ₫.', 'warning');
      return;
    }
    const member = members.find((m) => m.id === (fundMemberId || members[0]?.id));
    const defaultTitle =
      fundType === 'contribute'
        ? `Đóng quỹ chung${member ? ` - ${member.name}` : ''}`
        : fundType === 'refund'
        ? `Hoàn quỹ dư${member ? ` - ${member.name}` : ''}`
        : 'Chi từ quỹ chung';

    setSavingFund(true);
    try {
      await addGroupFundEntry(
        groupId,
        {
          type: fundType,
          title: fundTitle.trim() || defaultTitle,
          amount: amt,
          memberId: fundType === 'spend' ? '' : member?.id || '',
          memberName: fundType === 'spend' ? '' : member?.name || '',
          category: fundCategory,
          entryDate: today,
          note: fundNote.trim(),
        },
        actor
      );
      setFundTitle('');
      setFundAmount('');
      setFundNote('');
      onNotify('Đã cập nhật quỹ chung', `${defaultTitle} · ${formatVND(amt)}`, 'success');
    } catch (err) {
      onNotify('Lỗi lưu giao dịch quỹ', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setSavingFund(false);
    }
  };

  const handleCreateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !canEdit || members.length === 0) return;
    const amt = Math.round(Number(recAmount.replace(/[^\d]/g, '')) || 0);
    if (!recTitle.trim() || amt <= 0) {
      onNotify('Thiếu thông tin', 'Nhập tên khoản định kỳ và số tiền hợp lệ.', 'warning');
      return;
    }
    const payer = members.find((m) => m.id === (recPayerId || members[0].id)) || members[0];
    const splits = computeEqualSplits(
      amt,
      members.map((m) => ({ id: m.id, name: m.name }))
    );

    setSavingRec(true);
    try {
      await addRecurringExpense(
        groupId,
        {
          title: recTitle.trim(),
          amount: amt,
          category: recCategory,
          paidByMemberId: payer.id,
          paidByName: payer.name,
          splitType: 'equal',
          splits,
          cadence: recCadence,
          dayOfPeriod: recDay,
          nextDueDate: today,
          note: recNote.trim(),
        },
        actor
      );
      setRecTitle('');
      setRecAmount('');
      setRecNote('');
      setShowRecForm(false);
      onNotify('Đã tạo khoản chi định kỳ', recTitle.trim(), 'success');
    } catch (err) {
      onNotify('Không thể tạo lịch định kỳ', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setSavingRec(false);
    }
  };

  const handleGenerateNow = async (rec: RecurringExpense) => {
    if (!actor || !canEdit) return;
    setGeneratingId(rec.id);
    try {
      await generateExpenseFromRecurring(groupId, currentTotalExpense, rec, actor);
      onNotify(
        'Đã tạo khoản chi kỳ này',
        `${rec.title} (${formatVND(rec.amount)}) đã được cộng vào sổ chi nhóm.`,
        'success'
      );
    } catch (err) {
      onNotify('Lỗi tạo khoản chi', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setGeneratingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Segmented switcher */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center p-1 rounded-2xl bg-rose-100/70 dark:bg-white/5 border border-rose-200/60 dark:border-white/10">
          <button
            type="button"
            onClick={() => setSubTab('fund')}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              subTab === 'fund'
                ? 'bg-white dark:bg-rose-500 text-rose-600 dark:text-white shadow-sm'
                : 'text-[#6B5B78] dark:text-[#B5A7C4] hover:text-[#2D2235] dark:hover:text-white'
            }`}
          >
            <PiggyBank className="w-4 h-4" />
            Quỹ chung nhóm
          </button>
          <button
            type="button"
            onClick={() => setSubTab('recurring')}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              subTab === 'recurring'
                ? 'bg-white dark:bg-rose-500 text-rose-600 dark:text-white shadow-sm'
                : 'text-[#6B5B78] dark:text-[#B5A7C4] hover:text-[#2D2235] dark:hover:text-white'
            }`}
          >
            <CalendarClock className="w-4 h-4" />
            Chi định kỳ{dueRecurringCount > 0 ? ` (${dueRecurringCount} đến hạn)` : ''}
          </button>
        </div>

        {subTab === 'recurring' && canEdit && (
          <button
            type="button"
            onClick={() => setShowRecForm((v) => !v)}
            className="min-h-[40px] px-4 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Thêm lịch định kỳ
          </button>
        )}
      </div>

      {subTab === 'fund' ? (
        <div className="space-y-5">
          {/* Pool balance KPI row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-4 cute-card">
              <p className="text-xs font-medium text-[#6B5B78] dark:text-[#A99BB8]">Số dư quỹ hiện tại</p>
              <p
                className={`mt-1 text-2xl font-extrabold font-mono tabular-nums ${
                  fundSummary.balance >= 0
                    ? 'text-teal-700 dark:text-teal-300'
                    : 'text-rose-600 dark:text-rose-300'
                }`}
              >
                {formatVND(fundSummary.balance)}
              </p>
              <p className="mt-1 text-[11px] text-[#7D6C8C] dark:text-[#A99BB8]">
                {fundSummary.balance >= 0 ? 'Sẵn sàng chi chung' : 'Đang âm quỹ, cần đóng thêm'}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-4">
              <p className="text-xs font-medium text-[#6B5B78] dark:text-[#A99BB8]">Tổng đã đóng vào quỹ</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#2D2235] dark:text-white">
                {formatVND(fundSummary.totalIn)}
              </p>
              <p className="mt-1 text-[11px] text-[#7D6C8C] dark:text-[#A99BB8]">
                {fundEntries.filter((e) => e.type === 'contribute').length} lượt đóng góp
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-4">
              <p className="text-xs font-medium text-[#6B5B78] dark:text-[#A99BB8]">Đã chi từ quỹ</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-300">
                {formatVND(fundSummary.totalSpend)}
              </p>
              <p className="mt-1 text-[11px] text-[#7D6C8C] dark:text-[#A99BB8]">
                Hoàn dư: {formatVND(fundSummary.totalRefund)}
              </p>
            </div>
          </div>

          {/* Per-member contribution progress */}
          {members.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-4 space-y-2.5">
              <h4 className="text-sm font-bold text-[#2D2235] dark:text-white">
                Tiến độ đóng quỹ theo thành viên
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {members.map((m) => {
                  const contributed = fundSummary.byMember.get(m.id) || 0;
                  const maxContrib = Math.max(
                    1,
                    ...Array.from(fundSummary.byMember.values())
                  );
                  const pct = Math.min(100, Math.round((contributed / maxContrib) * 100));
                  return (
                    <div key={m.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#2D2235] dark:text-white truncate">
                          {m.name}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-teal-700 dark:text-teal-300">
                          {formatVND(contributed)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-rose-100/70 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-teal-500 transition-all"
                          style={{ width: `${contributed > 0 ? Math.max(6, pct) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Fund Transaction Composer */}
          {canEdit && (
            <form
              onSubmit={handleAddFund}
              className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-4 space-y-3"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-sm font-bold text-[#2D2235] dark:text-white">
                  Ghi giao dịch quỹ chung
                </h4>
                <div className="inline-flex p-0.5 rounded-xl bg-rose-50 dark:bg-white/5">
                  {(
                    [
                      { key: 'contribute', label: '+ Đóng quỹ' },
                      { key: 'spend', label: '- Chi từ quỹ' },
                      { key: 'refund', label: 'Hoàn quỹ dư' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setFundType(t.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                        fundType === t.key
                          ? 'bg-white dark:bg-rose-500 text-rose-600 dark:text-white shadow-sm'
                          : 'text-[#6B5B78] dark:text-[#B5A7C4]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {fundType !== 'spend' ? (
                  <select
                    value={fundMemberId || members[0]?.id || ''}
                    onChange={(e) => setFundMemberId(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl bg-rose-50/50 dark:bg-[#271F35] border border-rose-200/70 dark:border-white/10 text-sm text-[#2D2235] dark:text-white"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={fundCategory}
                    onChange={(e) => setFundCategory(e.target.value as ExpenseCategory)}
                    className="min-h-[42px] px-3 rounded-xl bg-rose-50/50 dark:bg-[#271F35] border border-rose-200/70 dark:border-white/10 text-sm text-[#2D2235] dark:text-white"
                  >
                    {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {EXPENSE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="text"
                  value={fundTitle}
                  onChange={(e) => setFundTitle(e.target.value)}
                  placeholder={
                    fundType === 'contribute'
                      ? 'VD: Đóng quỹ đi Đà Lạt đợt 1'
                      : fundType === 'spend'
                      ? 'VD: Mua nước suối & đồ ăn vặt'
                      : 'VD: Trả lại quỹ thừa cuối chuyến'
                  }
                  className="min-h-[42px] px-3 rounded-xl bg-rose-50/50 dark:bg-white/5 border border-rose-200/70 dark:border-white/10 text-sm text-[#2D2235] dark:text-white"
                />

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value)}
                    placeholder="Số tiền (₫)"
                    className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-rose-50/50 dark:bg-white/5 border border-rose-200/70 dark:border-white/10 text-sm font-mono tabular-nums text-[#2D2235] dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingFund}
                    className="min-h-[42px] px-4 rounded-xl bg-rose-500 hover:bg-rose-600 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5"
                  >
                    {savingFund ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Lưu'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Fund history list */}
          <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 divide-y divide-rose-100 dark:divide-white/10">
            {fundEntries.length === 0 ? (
              <div className="p-8 text-center space-y-1">
                <p className="text-sm font-semibold text-[#2D2235] dark:text-white">
                  Chưa có giao dịch quỹ chung nào
                </p>
                <p className="text-xs text-[#6B5B78] dark:text-[#A99BB8]">
                  Mỗi người đóng trước một khoản (VD: 1.000.000 ₫/người) rồi chi đâu trừ thẳng vào quỹ để theo dõi số dư minh bạch.
                </p>
              </div>
            ) : (
              fundEntries.map((entry) => {
                const isIn = entry.type === 'contribute';
                return (
                  <div key={entry.id} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isIn
                            ? 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                            : 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {isIn ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#2D2235] dark:text-white truncate">
                          {entry.title}
                        </p>
                        <p className="text-xs text-[#6B5B78] dark:text-[#A99BB8] truncate">
                          {entry.memberName ? `${entry.memberName} · ` : ''}
                          {formatFullDate(entry.entryDate)}
                          {entry.type === 'spend' ? ` · ${EXPENSE_CATEGORY_LABELS[entry.category]}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-sm font-bold font-mono tabular-nums ${
                          isIn
                            ? 'text-teal-700 dark:text-teal-300'
                            : 'text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {isIn ? '+' : '-'}
                        {formatVND(entry.amount)}
                      </span>
                      {canDelete && actor && (
                        <button
                          type="button"
                          onClick={() => void deleteGroupFundEntry(groupId, entry, actor)}
                          className="p-1.5 text-[#8A7A99] hover:text-rose-600"
                          aria-label="Xóa giao dịch quỹ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {showRecForm && canEdit && (
            <form
              onSubmit={handleCreateRecurring}
              className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/80 dark:border-white/10 p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-sm font-bold text-[#2D2235] dark:text-white">
                  Tạo mẫu chi tiêu định kỳ mới
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {RECURRING_PRESETS.map((p) => (
                    <button
                      key={p.title}
                      type="button"
                      onClick={() => {
                        setRecTitle(p.title);
                        setRecCategory(p.category);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-white/5 hover:bg-rose-100 text-xs font-medium text-[#6B5B78] dark:text-[#C5B8D4]"
                    >
                      {p.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="Tên khoản định kỳ (VD: Tiền phòng, Điện nước)"
                  className="min-h-[42px] px-3.5 rounded-xl bg-rose-50/40 dark:bg-white/5 border border-rose-200/70 dark:border-white/10 text-sm text-[#2D2235] dark:text-white"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  value={recAmount}
                  onChange={(e) => setRecAmount(e.target.value)}
                  placeholder="Số tiền dự kiến mỗi kỳ (₫)"
                  className="min-h-[42px] px-3.5 rounded-xl bg-rose-50/40 dark:bg-white/5 border border-rose-200/70 dark:border-white/10 text-sm font-mono tabular-nums text-[#2D2235] dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <select
                  value={recPayerId || members[0]?.id || ''}
                  onChange={(e) => setRecPayerId(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-rose-50/40 dark:bg-[#271F35] border border-rose-200/70 dark:border-white/10 text-xs font-medium text-[#2D2235] dark:text-white"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      Trả bởi: {m.name}
                    </option>
                  ))}
                </select>
                <select
                  value={recCategory}
                  onChange={(e) => setRecCategory(e.target.value as ExpenseCategory)}
                  className="min-h-[42px] px-3 rounded-xl bg-rose-50/40 dark:bg-[#271F35] border border-rose-200/70 dark:border-white/10 text-xs font-medium text-[#2D2235] dark:text-white"
                >
                  {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {EXPENSE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <select
                  value={recCadence}
                  onChange={(e) => setRecCadence(e.target.value as RecurringCadence)}
                  className="min-h-[42px] px-3 rounded-xl bg-rose-50/40 dark:bg-[#271F35] border border-rose-200/70 dark:border-white/10 text-xs font-medium text-[#2D2235] dark:text-white"
                >
                  <option value="monthly">Hàng tháng</option>
                  <option value="weekly">Hàng tuần</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={recCadence === 'monthly' ? 31 : 7}
                  value={recDay}
                  onChange={(e) => setRecDay(Math.max(1, Math.min(31, Number(e.target.value) || 1)))}
                  placeholder="Ngày chốt"
                  className="min-h-[42px] px-3 rounded-xl bg-rose-50/40 dark:bg-white/5 border border-rose-200/70 dark:border-white/10 text-xs font-mono tabular-nums text-[#2D2235] dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRecForm(false)}
                  className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-[#6B5B78] dark:text-[#B5A7C4]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingRec}
                  className="min-h-[40px] px-5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {savingRec && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Lưu lịch định kỳ
                </button>
              </div>
            </form>
          )}

          {/* Recurring templates list */}
          <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 divide-y divide-rose-100 dark:divide-white/10">
            {recurringExpenses.length === 0 ? (
              <div className="p-8 text-center space-y-1">
                <p className="text-sm font-semibold text-[#2D2235] dark:text-white">
                  Chưa có khoản chi định kỳ nào
                </p>
                <p className="text-xs text-[#6B5B78] dark:text-[#A99BB8]">
                  Phù hợp cho nhóm ở ghép hoặc dùng chung dịch vụ: tiền phòng, điện nước, mạng, Netflix — đến kỳ chỉ bấm 1 nút để tự chia.
                </p>
              </div>
            ) : (
              recurringExpenses.map((rec) => {
                const isDue = rec.active && rec.nextDueDate <= today;
                return (
                  <div
                    key={rec.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      !rec.active ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#2D2235] dark:text-white">
                          {rec.title}
                        </span>
                        <span className="text-sm font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-300">
                          {formatVND(rec.amount)}
                        </span>
                      </div>
                      <div className="text-xs text-[#6B5B78] dark:text-[#A99BB8] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{rec.cadence === 'monthly' ? `Ngày ${rec.dayOfPeriod} hàng tháng` : 'Hàng tuần'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Trả bởi {rec.paidByName}</span>
                        <span aria-hidden="true">·</span>
                        <span className={isDue ? 'text-rose-600 dark:text-rose-300 font-semibold' : ''}>
                          {isDue
                            ? `Đến hạn (${formatFullDate(rec.nextDueDate)})`
                            : `Kỳ tiếp: ${formatFullDate(rec.nextDueDate)}`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canEdit && rec.active && (
                        <button
                          type="button"
                          disabled={generatingId === rec.id}
                          onClick={() => void handleGenerateNow(rec)}
                          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                            isDue
                              ? 'bg-rose-500 hover:bg-rose-600 text-white'
                              : 'bg-teal-600 hover:bg-teal-700 text-white'
                          }`}
                        >
                          {generatingId === rec.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Chốt kỳ này
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => void toggleRecurringExpenseActive(groupId, rec, !rec.active)}
                          className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-white/5 text-[#6B5B78] dark:text-[#C5B8D4] flex items-center justify-center"
                          title={rec.active ? 'Tạm dừng' : 'Kích hoạt lại'}
                        >
                          {rec.active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </button>
                      )}
                      {canDelete && actor && (
                        <button
                          type="button"
                          onClick={() => void deleteRecurringExpense(groupId, rec, actor)}
                          className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-white/5 text-[#8A7A99] hover:text-rose-600 flex items-center justify-center"
                          title="Xóa mẫu định kỳ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
