import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Download,
  Loader2,
  Share2,
  TrendingUp,
} from 'lucide-react';
import { formatCompactVND, formatVND } from '../lib/splitting';
import {
  EXPENSE_CATEGORY_LABELS,
  type Expense,
  type ExpenseCategory,
  type Group,
  type GroupMember,
} from '../types/models';

interface Props {
  group: Group;
  members: GroupMember[];
  expenses: Expense[];
}

const CATEGORY_HEX: Record<ExpenseCategory, string> = {
  an_uong: '#F43F5E',
  di_chuyen: '#0EA5E9',
  luu_tru: '#8B5CF6',
  vui_choi: '#F59E0B',
  mua_sam: '#EC4899',
  khac: '#14B8A6',
};

export function AnalyticsWrapUpPanel({ group, members, expenses }: Props) {
  const [period, setPeriod] = useState<'all' | 'month' | '30d'>('all');
  const [exporting, setExporting] = useState(false);

  const filteredExpenses = useMemo(() => {
    if (period === 'all') return expenses;
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const cutoff30 = new Date(now.getTime() - 30 * 86400_000).toISOString().slice(0, 10);
    return expenses.filter((e) => {
      if (period === 'month') return (e.expenseDate || '').startsWith(ym);
      return (e.expenseDate || '') >= cutoff30;
    });
  }, [expenses, period]);

  const stats = useMemo(() => {
    const total = filteredExpenses.reduce((s, e) => s + e.amount, 0);
    const avgPerPerson = members.length > 0 ? Math.round(total / members.length) : 0;

    // Category breakdown
    const catMap = new Map<ExpenseCategory, number>();
    for (const e of filteredExpenses) {
      catMap.set(e.category, (catMap.get(e.category) || 0) + e.amount);
    }
    const categories = Array.from(catMap.entries())
      .map(([cat, amount]) => ({
        category: cat,
        label: EXPENSE_CATEGORY_LABELS[cat],
        amount,
        pct: total > 0 ? Math.round((amount / total) * 100) : 0,
        color: CATEGORY_HEX[cat],
      }))
      .sort((a, b) => b.amount - a.amount);

    // Payer leaderboard ("Đại gia chi nhiều nhất")
    const payerMap = new Map<string, { name: string; amount: number; count: number }>();
    for (const e of filteredExpenses) {
      const prev = payerMap.get(e.paidByMemberId) || {
        name: e.paidByName,
        amount: 0,
        count: 0,
      };
      prev.amount += e.amount;
      prev.count += 1;
      payerMap.set(e.paidByMemberId, prev);
    }
    const topPayers = Array.from(payerMap.entries())
      .map(([id, data]) => ({
        id,
        ...data,
        pct: total > 0 ? Math.round((data.amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const biggestExpense =
      filteredExpenses.length > 0
        ? filteredExpenses.reduce((max, e) => (e.amount > max.amount ? e : max), filteredExpenses[0])
        : null;

    return { total, avgPerPerson, categories, topPayers, biggestExpense };
  }, [filteredExpenses, members.length]);

  const periodLabel =
    period === 'all' ? 'Toàn bộ hành trình' : period === 'month' ? 'Tháng này' : '30 ngày gần nhất';

  // Render an editorial HD Wrap-up Card via Canvas
  const renderWrapUpBlob = async (): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    const W = 1080;
    const H = 1350;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Rich deep plum-to-rose editorial card
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1D1429');
    bg.addColorStop(0.55, '#2A1938');
    bg.addColorStop(1, '#3A1934');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle decorative corner glow
    const glow = ctx.createRadialGradient(W - 140, 140, 40, W - 140, 140, 560);
    glow.addColorStop(0, 'rgba(244, 63, 94, 0.34)');
    glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = '#FDA4AF';
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`CHIANHANH WRAP-UP · ${periodLabel.toUpperCase()}`, 76, 110);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 66px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(group.name.slice(0, 26), 76, 198);

    // Total spend hero box
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(76, 254, W - 152, 230, 36);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#D8CBE6';
    ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Tổng chi tiêu của cả nhóm', 120, 316);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 80px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(formatVND(stats.total), 120, 410);

    ctx.fillStyle = '#5EEAD4';
    ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      `Trung bình ${formatVND(stats.avgPerPerson)} / người · ${filteredExpenses.length} khoản chi · ${members.length} thành viên`,
      120,
      462
    );

    // Top spender highlight
    if (stats.topPayers[0]) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.36)';
      ctx.beginPath();
      ctx.roundRect(76, 520, W - 152, 160, 32);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FECDD3';
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('NGƯỜI CHI NHIỀU NHẤT', 120, 578);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        `${stats.topPayers[0].name} — ${formatVND(stats.topPayers[0].amount)}`,
        120,
        640
      );
    }

    // Category breakdown bars
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Tiền đi đâu nhiều nhất?', 76, 760);

    stats.categories.slice(0, 4).forEach((cat, idx) => {
      const y = 824 + idx * 106;
      ctx.fillStyle = '#E7DCF2';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(cat.label, 76, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${formatVND(cat.amount)} (${cat.pct}%)`, W - 76, y);
      ctx.textAlign = 'left';

      // Track
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.roundRect(76, y + 18, W - 152, 22, 11);
      ctx.fill();

      // Bar
      ctx.fillStyle = cat.color;
      ctx.beginPath();
      ctx.roundRect(76, y + 18, Math.max(24, ((W - 152) * cat.pct) / 100), 22, 11);
      ctx.fill();
    });

    // Footer
    ctx.fillStyle = '#A99BB8';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Tạo tự động bởi ChiaNhanh · chianhanh.vercel.app', 76, H - 64);

    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  };

  const handleShareWrapUp = async (downloadOnly = false) => {
    setExporting(true);
    try {
      const blob = await renderWrapUpBlob();
      if (!blob) return;
      const filename = `ChiaNhanh_TongKet_${group.name.replace(/\s+/g, '_')}.png`;
      if (!downloadOnly && typeof navigator !== 'undefined' && navigator.share) {
        const file = new File([blob], filename, { type: 'image/png' });
        const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
        if (nav.canShare?.({ files: [file] })) {
          await navigator.share({
            title: `Tổng kết chi tiêu - ${group.name}`,
            text: `Tổng kết nhóm "${group.name}": ${formatVND(stats.total)} (${filteredExpenses.length} khoản chi, trung bình ${formatVND(stats.avgPerPerson)}/người).`,
            files: [file],
          });
          return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // user cancelled
    } finally {
      setExporting(false);
    }
  };

  // Build SVG Donut segments
  const donutSegments = useMemo(() => {
    const r = 64;
    const c = 2 * Math.PI * r;
    let offset = 0;
    return stats.categories.map((cat) => {
      const dash = (cat.pct / 100) * c;
      const seg = { ...cat, dash, gap: Math.max(0, c - dash), offset };
      offset += dash;
      return seg;
    });
  }, [stats.categories]);

  return (
    <div className="space-y-5">
      {/* Period filter + Export Wrap-up CTA */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center p-1 rounded-2xl bg-rose-100/70 dark:bg-white/5 border border-rose-200/60 dark:border-white/10">
          {(
            [
              { key: 'all', label: 'Tất cả' },
              { key: 'month', label: 'Tháng này' },
              { key: '30d', label: '30 ngày' },
            ] as const
          ).map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                period === p.key
                  ? 'bg-white dark:bg-rose-500 text-rose-600 dark:text-white shadow-sm'
                  : 'text-[#6B5B78] dark:text-[#B5A7C4]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={exporting || filteredExpenses.length === 0}
            onClick={() => void handleShareWrapUp(false)}
            className="min-h-[40px] px-4 rounded-xl bg-rose-500 hover:bg-rose-600 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            Chia sẻ thẻ tổng kết
          </button>
          <button
            type="button"
            disabled={exporting || filteredExpenses.length === 0}
            onClick={() => void handleShareWrapUp(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-white/10 border border-rose-200/70 dark:border-white/10 text-[#2D2235] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Tải ảnh
          </button>
        </div>
      </div>

      {filteredExpenses.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-8 text-center space-y-1">
          <BarChart3 className="w-8 h-8 text-rose-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-[#2D2235] dark:text-white">
            Chưa có dữ liệu chi tiêu trong khoảng thời gian này
          </p>
          <p className="text-xs text-[#6B5B78] dark:text-[#A99BB8]">
            Thêm khoản chi hoặc chuyển bộ lọc sang “Tất cả” để xem thống kê và thẻ tổng kết.
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPI strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-4 cute-card">
              <p className="text-xs font-medium text-[#6B5B78] dark:text-[#A99BB8]">
                Tổng chi ({periodLabel})
              </p>
              <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#2D2235] dark:text-white">
                {formatVND(stats.total)}
              </p>
              <p className="mt-1 text-[11px] text-[#7D6C8C] dark:text-[#A99BB8]">
                {filteredExpenses.length} khoản chi
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-4">
              <p className="text-xs font-medium text-[#6B5B78] dark:text-[#A99BB8]">
                Trung bình mỗi thành viên
              </p>
              <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-teal-700 dark:text-teal-300">
                {formatVND(stats.avgPerPerson)}
              </p>
              <p className="mt-1 text-[11px] text-[#7D6C8C] dark:text-[#A99BB8]">
                {members.length} thành viên
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-4">
              <p className="text-xs font-medium text-[#6B5B78] dark:text-[#A99BB8]">
                Khoản chi lớn nhất
              </p>
              <p className="mt-1 text-xl font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-300">
                {stats.biggestExpense ? formatVND(stats.biggestExpense.amount) : '0 ₫'}
              </p>
              <p className="mt-1 text-[11px] text-[#7D6C8C] dark:text-[#A99BB8] truncate">
                {stats.biggestExpense?.title}
              </p>
            </div>
          </div>

          {/* 2-Column Visual Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Donut + Category breakdown */}
            <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-rose-500" />
                <h4 className="text-sm font-bold text-[#2D2235] dark:text-white">
                  Cơ cấu chi tiêu theo danh mục
                </h4>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="relative w-40 h-40 shrink-0">
                  <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                    <circle
                      cx="80"
                      cy="80"
                      r="64"
                      fill="none"
                      stroke="currentColor"
                      className="text-rose-100 dark:text-white/10"
                      strokeWidth="18"
                    />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.category}
                        cx="80"
                        cy="80"
                        r="64"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="18"
                        strokeDasharray={`${seg.dash} ${seg.gap}`}
                        strokeDashoffset={-seg.offset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                    <span className="text-[11px] text-[#7D6C8C] dark:text-[#A99BB8]">Tổng</span>
                    <span className="text-sm font-extrabold font-mono tabular-nums text-[#2D2235] dark:text-white">
                      {formatCompactVND(stats.total)}
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2.5">
                  {stats.categories.map((cat) => (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#2D2235] dark:text-white inline-flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.label}
                        </span>
                        <span className="font-mono tabular-nums text-[#6B5B78] dark:text-[#C5B8D4]">
                          {formatVND(cat.amount)} · {cat.pct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-rose-100/70 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.max(4, cat.pct)}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Payer Leaderboard */}
            <div className="rounded-2xl bg-white dark:bg-[#211A2E] border border-rose-200/70 dark:border-white/10 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <h4 className="text-sm font-bold text-[#2D2235] dark:text-white">
                  Xếp hạng người chi nhiều nhất
                </h4>
              </div>

              <div className="space-y-3">
                {stats.topPayers.map((payer, idx) => (
                  <div key={payer.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 text-center font-mono font-bold text-[#6B5B78] dark:text-[#A99BB8]">
                          #{idx + 1}
                        </span>
                        <span className="font-bold text-[#2D2235] dark:text-white truncate">
                          {payer.name}
                        </span>
                        <span className="text-[#7D6C8C] dark:text-[#A99BB8] shrink-0">
                          · {payer.count} lượt
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-300 shrink-0">
                        {formatVND(payer.amount)} ({payer.pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-rose-100/70 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{ width: `${Math.max(6, payer.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
