import React, { useMemo, useState } from 'react';
import { ArrowRight, History, Pencil, Trash2, X } from 'lucide-react';
import {
  EXPENSE_CATEGORY_LABELS,
  type ActivityLog,
  type Expense,
  type GroupMember,
} from '../types/models';
import { formatVND, getEffectiveSplitsForExpense } from '../lib/splitting';

interface Props {
  expense: Expense;
  members: GroupMember[];
  activities: ActivityLog[];
  canEdit: boolean;
  canDelete: boolean;
  canViewActivityLog: boolean;
  onEdit: () => void;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

export function ExpenseDetailDrawer({
  expense,
  members,
  activities,
  canEdit,
  canDelete,
  canViewActivityLog,
  onEdit,
  onDelete,
  onClose,
}: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const effectiveSplits = useMemo(() => {
    const activeIds = new Set(members.map((m) => m.id));
    return getEffectiveSplitsForExpense(expense, activeIds, members);
  }, [expense, members]);

  const editTrail = useMemo(() => {
    return activities.filter(
      (a) => a.targetId === expense.id && (a.action === 'expense_created' || a.action === 'expense_updated')
    );
  }, [activities, expense.id]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const formatTimestamp = (ts?: { toDate: () => Date }) => {
    if (!ts) return 'Vừa xong';
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(ts.toDate());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết giao dịch"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="min-w-0 pr-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {expense.title}
            </h3>
            <div className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
              <span>{EXPENSE_CATEGORY_LABELS[expense.category]}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{expense.expenseDate}</span>
              <span aria-hidden="true">·</span>
              <span>{expense.splitType === 'equal' ? 'Chia đều' : 'Theo phần trăm'}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Amount Summary */}
          <div className="flex items-baseline justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Tổng khoản chi</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {formatVND(expense.amount)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400">Người ứng tiền</div>
              <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                {expense.paidByName}
              </div>
            </div>
          </div>

          {expense.note && (
            <div className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-xl px-3.5 py-2.5">
              {expense.note}
            </div>
          )}

          {/* Split Breakdown */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Phân bổ chi tiết ({effectiveSplits.length} thành viên)
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
              {effectiveSplits.map((s) => (
                <div key={s.memberId} className="py-2.5 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {s.memberName}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {s.percentage}%
                    </span>
                  </div>
                  <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                    {formatVND(s.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Audit / Revision Trail */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Dấu vết chỉnh sửa ({expense.editCount} lần sửa)
              </h4>
              <span className="text-xs text-slate-400">
                Tạo bởi {expense.createdByName}
              </span>
            </div>

            {!canViewActivityLog ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 py-3 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                Chế độ Chỉ xem không hiển thị chi tiết lịch sử chỉnh sửa. Liên hệ người tạo nhóm để mở quyền Theo dõi.
              </div>
            ) : editTrail.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Tạo bởi {expense.createdByName} · Chưa có chỉnh sửa nào.
              </div>
            ) : (
              <div className="space-y-3">
                {editTrail.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {entry.actorName} · {entry.action === 'expense_created' ? 'Tạo mới' : 'Chỉnh sửa'}
                      </span>
                      <span className="font-mono text-slate-400 shrink-0">
                        {formatTimestamp(entry.createdAt)}
                      </span>
                    </div>
                    {entry.changes.length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                        {entry.changes.map((c, idx) => (
                          <div
                            key={`${entry.id}_${idx}`}
                            className="text-xs flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-slate-300"
                          >
                            <span className="font-medium text-slate-500 dark:text-slate-400">
                              {c.field}:
                            </span>
                            <span className="line-through text-slate-400 dark:text-slate-500">
                              {c.before}
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="font-medium text-slate-900 dark:text-slate-100">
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
        </div>

        {/* Footer Actions */}
        {(canEdit || canDelete) && (
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5 pb-safe shrink-0">
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="flex-1 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {deleting ? 'Đang xóa...' : 'Xác nhận xóa khoản chi'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300"
                >
                  Hủy
                </button>
              </>
            ) : (
              <>
                {canEdit && (
                  <button
                    type="button"
                    onClick={onEdit}
                    className="flex-1 h-11 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                  >
                    <Pencil className="w-4 h-4" />
                    Chỉnh sửa
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="h-11 px-4 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Xóa
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
