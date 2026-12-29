import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bell, BellOff, Check, Filter, Lock, Search, X } from 'lucide-react';
import type { ActivityAction, ActivityLog } from '../types/models';

interface Props {
  activities: ActivityLog[];
  canViewActivityLog: boolean;
  browserAlertsEnabled: boolean;
  onToggleBrowserAlerts: () => void;
}

type FilterGroup = 'all' | 'expenses' | 'edits' | 'settlements' | 'access';

const ACTION_GROUP_MAP: Record<ActivityAction, FilterGroup[]> = {
  group_created: ['access'],
  group_updated: ['edits'],
  expense_created: ['expenses'],
  expense_updated: ['expenses', 'edits'],
  expense_deleted: ['expenses', 'edits'],
  settlement_created: ['settlements'],
  settlement_deleted: ['settlements', 'edits'],
  member_added: ['access'],
  member_permissions_updated: ['access', 'edits'],
  member_removed: ['access'],
  member_joined_via_link: ['access'],
  member_bank_updated: ['access', 'edits'],
  share_link_created: ['access'],
  share_link_revoked: ['access'],
  qr_reminder_sent: ['settlements'],
  debt_created: ['settlements'],
  debt_partial_paid: ['settlements'],
  debt_paid: ['settlements'],
  debt_deleted: ['settlements', 'edits'],
  pending_change_approved: ['edits'],
  pending_change_rejected: ['edits'],
  recurring_created: ['expenses'],
  recurring_generated: ['expenses'],
  recurring_deleted: ['expenses', 'edits'],
  fund_contributed: ['settlements'],
  fund_spent: ['expenses'],
  fund_deleted: ['expenses', 'edits'],
};

const ACTION_LABELS: Record<ActivityAction, string> = {
  group_created: 'Tạo nhóm',
  group_updated: 'Sửa nhóm',
  expense_created: 'Thêm chi',
  expense_updated: 'Sửa chi',
  expense_deleted: 'Xóa chi',
  settlement_created: 'Hoàn tiền',
  settlement_deleted: 'Hủy hoàn',
  member_added: 'Thêm người',
  member_permissions_updated: 'Đổi quyền',
  member_removed: 'Xóa người',
  member_joined_via_link: 'Vào nhóm',
  member_bank_updated: 'Sửa VietQR',
  share_link_created: 'Tạo link',
  share_link_revoked: 'Tắt link',
  qr_reminder_sent: 'Gửi QR',
  debt_created: 'Ghi nợ',
  debt_partial_paid: 'Trả nợ',
  debt_paid: 'Đã trả',
  debt_deleted: 'Xóa nợ',
  pending_change_approved: 'Đã duyệt',
  pending_change_rejected: 'Từ chối',
  recurring_created: 'Định kỳ',
  recurring_generated: 'Chốt kỳ',
  recurring_deleted: 'Xóa định kỳ',
  fund_contributed: 'Đóng quỹ',
  fund_spent: 'Chi quỹ',
  fund_deleted: 'Xóa quỹ',
};

const FILTER_OPTIONS: Array<{ key: FilterGroup; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'expenses', label: 'Chi tiêu' },
  { key: 'edits', label: 'Chỉnh sửa' },
  { key: 'settlements', label: 'Hoàn tiền' },
  { key: 'access', label: 'Thành viên' },
];

export function ActivityLogPanel({
  activities,
  canViewActivityLog,
  browserAlertsEnabled,
  onToggleBrowserAlerts,
}: Props) {
  const [filter, setFilter] = useState<FilterGroup>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((item) => {
      if (filter !== 'all' && !ACTION_GROUP_MAP[item.action]?.includes(filter)) {
        return false;
      }
      if (!q) return true;
      return (
        item.summary.toLowerCase().includes(q) ||
        item.actorName.toLowerCase().includes(q) ||
        item.targetLabel.toLowerCase().includes(q)
      );
    });
  }, [activities, filter, search]);

  const formatTime = (ts?: { toDate: () => Date }) => {
    if (!ts) return 'Vừa xong';
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    }).format(ts.toDate());
  };

  if (!canViewActivityLog) {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-8 text-center space-y-2.5">
        <div className="mx-auto w-10 h-10 rounded-2xl bg-rose-50 dark:bg-[#2A2236] text-[#8C7B9B] flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
          Không có quyền xem hoạt động
        </h3>
      </div>
    );
  }

  const activeFilterLabel = FILTER_OPTIONS.find((f) => f.key === filter)?.label || 'Tất cả';

  return (
    <div className="space-y-4">
      {/* Compact Search + Filter Funnel + Alert Toggle */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#8C7B9B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm hoạt động..."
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

        <div className="relative shrink-0" ref={filterRef}>
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-label="Lọc hoạt động"
            className={`h-11 px-3 rounded-2xl border cute-card inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
              filter !== 'all' || filterOpen
                ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-500/60 text-rose-600 dark:text-rose-300'
                : 'bg-white dark:bg-[#201A29] border-rose-100/90 dark:border-[#332842] text-[#564664] dark:text-[#C5B7D6]'
            }`}
          >
            <Filter className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{activeFilterLabel}</span>
          </button>

          {filterOpen && (
            <div className="absolute right-0 mt-2 w-44 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-xl p-1.5 z-30">
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setFilter(opt.key);
                      setFilterOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap ${
                      active
                        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300'
                        : 'text-[#2D2235] dark:text-[#FFF8FB] hover:bg-[#FFF9F5] dark:hover:bg-[#282035]'
                    }`}
                  >
                    {active ? (
                      <Check className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    ) : (
                      <span className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleBrowserAlerts}
          aria-label={browserAlertsEnabled ? 'Tắt thông báo' : 'Bật thông báo'}
          className={`h-11 px-3 rounded-2xl border cute-card text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
            browserAlertsEnabled
              ? 'border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
              : 'border-rose-100/90 dark:border-[#332842] bg-white dark:bg-[#201A29] text-[#564664] dark:text-[#C5B7D6]'
          }`}
        >
          {browserAlertsEnabled ? <Bell className="w-4 h-4 shrink-0" /> : <BellOff className="w-4 h-4 shrink-0" />}
          <span className="hidden sm:inline">{browserAlertsEnabled ? 'Đang bật' : 'Báo đẩy'}</span>
        </button>
      </div>

      {/* Activity Feed */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-6 text-center text-xs text-[#564664] dark:text-[#A495B5]">
          Chưa có hoạt động nào.
        </div>
      ) : (
        <div className="divide-y divide-rose-100/80 dark:divide-[#2A2236] rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden">
          {filtered.map((item) => (
            <div key={item.id} className="px-4 py-3 space-y-1.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                    {item.summary}
                  </div>
                  <div className="text-[11px] text-[#8C7B9B] dark:text-[#A495B5] truncate mt-0.5">
                    {ACTION_LABELS[item.action]} · {item.actorName}
                  </div>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#8C7B9B] whitespace-nowrap shrink-0">
                  {formatTime(item.createdAt)}
                </span>
              </div>

              {item.changes && item.changes.length > 0 && (
                <div className="rounded-xl bg-[#FFF9F5] dark:bg-[#191423] px-2.5 py-1.5 space-y-1">
                  {item.changes.map((c, idx) => (
                    <div
                      key={`${item.id}_c_${idx}`}
                      className="text-[11px] flex items-center gap-1.5 text-[#564664] dark:text-[#C5B7D6] truncate"
                    >
                      <span className="font-medium shrink-0">{c.field}:</span>
                      <span className="line-through text-[#8C7B9B] truncate">{c.before}</span>
                      <ArrowRight className="w-3 h-3 text-[#8C7B9B] shrink-0" />
                      <span className="font-semibold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                        {c.after}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
