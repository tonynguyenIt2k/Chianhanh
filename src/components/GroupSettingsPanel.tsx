import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  Clock,
  Landmark,
  Link2,
  Moon,
  Pencil,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  GROUP_CATEGORY_LABELS,
  type Expense,
  type Group,
  type GroupCategory,
  type PendingDeletePayload,
  type PendingExpensePayload,
  type PendingGroupChange,
  type PendingSettlementPayload,
} from '../types/models';
import { formatVND } from '../lib/splitting';
import {
  approvePendingGroupChange,
  rejectPendingGroupChange,
  updateGroupDetails,
  updateGroupSettings,
  type ActorInfo,
} from '../lib/firestoreService';
import { useApp } from '../contexts/AppContext';

function changeTypeLabel(type: PendingGroupChange['changeType']): string {
  switch (type) {
    case 'expense_create':
      return 'Thêm khoản chi';
    case 'expense_update':
      return 'Sửa khoản chi';
    case 'expense_delete':
      return 'Xóa khoản chi';
    case 'settlement_create':
      return 'Báo đã thanh toán';
  }
}

function changeDetailLine(change: PendingGroupChange): string {
  if (change.changeType === 'expense_create' || change.changeType === 'expense_update') {
    const p = change.payload as PendingExpensePayload;
    return `${p.title} · ${formatVND(p.amount)} · ${p.paidByName} trả`;
  }
  if (change.changeType === 'expense_delete') {
    const p = change.payload as PendingDeletePayload;
    return `Xóa "${p.title}" (${formatVND(p.amount)})`;
  }
  const p = change.payload as PendingSettlementPayload;
  return `${p.fromMemberName} → ${p.toMemberName}: ${formatVND(p.amount)}`;
}

interface PendingBannerProps {
  group: Group;
  pendingList: PendingGroupChange[];
  expenses: Expense[];
  totalExpenseAmount: number;
  isOwner: boolean;
  actor: ActorInfo;
}

export function PendingApprovalsBanner({
  group,
  pendingList,
  expenses,
  totalExpenseAmount,
  isOwner,
  actor,
}: PendingBannerProps) {
  const { pushToast } = useApp();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (pendingList.length === 0) return null;

  const handleApprove = async (item: PendingGroupChange) => {
    setBusyId(item.id);
    try {
      await approvePendingGroupChange(group.id, totalExpenseAmount, item, expenses, actor);
      pushToast({
        title: 'Đã duyệt thay đổi',
        description: item.summary,
        tone: 'success',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (item: PendingGroupChange) => {
    setBusyId(item.id);
    try {
      await rejectPendingGroupChange(group.id, item, actor);
      pushToast({
        title: 'Đã từ chối đề xuất',
        description: item.summary,
        tone: 'info',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      aria-label="Thay đổi chờ trưởng nhóm duyệt"
      className="rounded-3xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/90 dark:border-amber-700/50 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-extrabold text-amber-950 dark:text-amber-100 truncate">
              {isOwner
                ? `Chờ trưởng nhóm duyệt (${pendingList.length})`
                : `Đang chờ trưởng nhóm duyệt (${pendingList.length})`}
            </h3>
            <p className="text-xs text-amber-800/85 dark:text-amber-200/80 truncate">
              {isOwner
                ? 'Kiểm tra và duyệt để áp dụng vào tổng kết nhóm.'
                : 'Các đề xuất sẽ được cập nhật chính thức sau khi trưởng nhóm duyệt.'}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {pendingList.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl bg-white/95 dark:bg-[#201A29] border border-amber-200/70 dark:border-[#3A2F4B] p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 whitespace-nowrap">
                  {changeTypeLabel(item.changeType)}
                </span>
                <span className="text-xs font-semibold text-[#564664] dark:text-[#C5B7D6] truncate">
                  Đề xuất bởi {item.proposerName}
                  {item.shareToken ? ' (qua link)' : ''}
                </span>
              </div>
              <div className="text-sm font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                {changeDetailLine(item)}
              </div>
            </div>

            {isOwner ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleApprove(item)}
                  className="h-9 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  Duyệt
                </button>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleReject(item)}
                  className="h-9 px-3 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                >
                  <X className="w-3.5 h-3.5" />
                  Từ chối
                </button>
              </div>
            ) : (
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
                Đang chờ duyệt
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

interface SettingsProps {
  group: Group;
  isOwner: boolean;
  isGuestMode: boolean;
  guestName: string;
  onChangeGuestName: (name: string) => void;
  canCreateShareLink: boolean;
  browserAlertsEnabled: boolean;
  onToggleBrowserAlerts: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenShareLinks: () => void;
  onOpenBankSettings: () => void;
  onRemoveGroup: () => void;
  actor: ActorInfo;
}

export function GroupSettingsPanel({
  group,
  isOwner,
  isGuestMode,
  guestName,
  onChangeGuestName,
  canCreateShareLink,
  browserAlertsEnabled,
  onToggleBrowserAlerts,
  theme,
  onToggleTheme,
  onOpenShareLinks,
  onOpenBankSettings,
  onRemoveGroup,
  actor,
}: SettingsProps) {
  const { pushToast } = useApp();
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description);
  const [category, setCategory] = useState<GroupCategory>(group.category);
  const [savingMeta, setSavingMeta] = useState(false);
  const [savingToggle, setSavingToggle] = useState<string | null>(null);
  const [guestNameDraft, setGuestNameDraft] = useState(guestName);

  useEffect(() => {
    setName(group.name);
    setDescription(group.description);
    setCategory(group.category);
  }, [group.id, group.name, group.description, group.category]);

  useEffect(() => {
    setGuestNameDraft(guestName);
  }, [guestName]);

  const requireApproval = group.requireEditApproval ?? true;
  const guestEditEnabled = Boolean(group.guestEditEnabled);

  const handleToggleSetting = async (
    key: 'requireEditApproval' | 'guestEditEnabled',
    nextVal: boolean
  ) => {
    if (!isOwner) return;
    setSavingToggle(key);
    try {
      await updateGroupSettings(group.id, { [key]: nextVal });
      pushToast({
        title:
          key === 'requireEditApproval'
            ? nextVal
              ? 'Đã bật: Mọi thay đổi cần trưởng nhóm duyệt'
              : 'Đã tắt yêu cầu duyệt cho thành viên đã đăng nhập'
            : nextVal
            ? 'Đã bật chỉnh sửa không cần đăng nhập qua link'
            : 'Đã tạm tắt chỉnh sửa không cần đăng nhập',
        tone: 'success',
      });
    } finally {
      setSavingToggle(null);
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !name.trim()) return;
    setSavingMeta(true);
    try {
      await updateGroupDetails(group, { name: name.trim(), description: description.trim(), category }, actor);
      pushToast({ title: 'Đã lưu thông tin nhóm', tone: 'success' });
    } finally {
      setSavingMeta(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Approval & No-login Guest Edit Controls */}
      <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-500 dark:text-rose-300 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
              Kiểm duyệt & Chỉnh sửa qua link
            </h3>
            <p className="text-xs text-[#6B5A7A] dark:text-[#A495B5]">
              Quản lý quyền sửa không cần đăng nhập và quy trình trưởng nhóm duyệt.
            </p>
          </div>
        </div>

        <div className="divide-y divide-rose-100/80 dark:divide-[#2F253D]">
          <div className="py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                Mọi thay đổi cần trưởng nhóm duyệt
              </div>
              <p className="text-xs text-[#6B5A7A] dark:text-[#A495B5] mt-0.5 leading-relaxed">
                Khi bật, mọi thao tác thêm/sửa/xóa khoản chi và báo thanh toán từ thành viên hoặc khách qua link đều chờ trưởng nhóm xác nhận.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={requireApproval}
              disabled={!isOwner || savingToggle === 'requireEditApproval'}
              onClick={() => handleToggleSetting('requireEditApproval', !requireApproval)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                requireApproval ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  requireApproval ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                Chỉnh sửa không cần đăng nhập
              </div>
              <p className="text-xs text-[#6B5A7A] dark:text-[#A495B5] mt-0.5 leading-relaxed">
                Cho phép người nhận link quyền Chỉnh sửa gửi đề xuất trực tiếp không cần đăng nhập Google (luôn qua trưởng nhóm duyệt).
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={guestEditEnabled}
              disabled={!isOwner || savingToggle === 'guestEditEnabled'}
              onClick={() => handleToggleSetting('guestEditEnabled', !guestEditEnabled)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                guestEditEnabled ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  guestEditEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {canCreateShareLink && (
          <button
            type="button"
            onClick={onOpenShareLinks}
            className="w-full h-11 px-4 rounded-2xl bg-[#FFF7F3] dark:bg-[#191423] border border-rose-200/80 dark:border-[#3A2F4B] hover:border-rose-400 text-sm font-bold text-rose-600 dark:text-rose-300 inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            <Link2 className="w-4 h-4 shrink-0" />
            Quản lý link chia sẻ & phân quyền
          </button>
        )}
      </div>

      {/* Guest display name editor when in no-login mode */}
      {isGuestMode && (
        <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-300 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                Tên hiển thị của bạn
              </h3>
              <p className="text-xs text-[#6B5A7A] dark:text-[#A495B5]">
                Hiển thị để trưởng nhóm biết ai gửi đề xuất chỉnh sửa.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={60}
              value={guestNameDraft}
              onChange={(e) => setGuestNameDraft(e.target.value)}
              placeholder="VD: Minh, Lan, Huy..."
              className="flex-1 h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-200/80 dark:border-[#3A2F4B] text-sm text-[#2D2235] dark:text-[#FFF8FB] focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
            <button
              type="button"
              onClick={() => {
                const clean = guestNameDraft.trim() || 'Khách';
                onChangeGuestName(clean);
                pushToast({ title: `Đã lưu tên "${clean}"`, tone: 'success' });
              }}
              className="h-11 px-4 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold whitespace-nowrap"
            >
              Lưu tên
            </button>
          </div>
        </div>
      )}

      {/* 2. Group Details (Owner editable) */}
      {isOwner && (
        <form
          onSubmit={handleSaveMeta}
          className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] p-5 space-y-3.5"
        >
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Pencil className="w-4 h-4" />
            </span>
            <h3 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
              Thông tin nhóm
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1">
                Tên nhóm
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] focus:outline-none focus:ring-2 focus:ring-rose-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1">
                Phân loại
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as GroupCategory)}
                className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB]"
              >
                {(['an_uong', 'du_lich', 'vui_choi', 'khac'] as GroupCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {GROUP_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1">
              Ghi chú nhóm
            </label>
            <input
              type="text"
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn chuyến đi hoặc buổi tụ tập..."
              className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
          </div>

          <button
            type="submit"
            disabled={savingMeta || !name.trim()}
            className="h-10 px-5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white text-xs font-display font-bold disabled:opacity-50 whitespace-nowrap"
          >
            {savingMeta ? 'Đang lưu...' : 'Lưu thông tin nhóm'}
          </button>
        </form>
      )}

      {/* 3. App & Personal Preferences */}
      <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] p-5 space-y-2">
        <h3 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB] mb-2">
          Cài đặt chung
        </h3>

        <button
          type="button"
          onClick={onToggleBrowserAlerts}
          className="w-full p-3 rounded-2xl hover:bg-rose-50/70 dark:hover:bg-[#2A2236] flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            {browserAlertsEnabled ? (
              <Bell className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            ) : (
              <BellOff className="w-4 h-4 text-[#8C7B9B] shrink-0" />
            )}
            <span className="text-sm font-semibold text-[#2D2235] dark:text-[#FFF8FB] truncate">
              Thông báo thay đổi tức thì
            </span>
          </div>
          <span className="text-xs font-bold text-rose-600 dark:text-rose-300 whitespace-nowrap">
            {browserAlertsEnabled ? 'Đang bật' : 'Đang tắt'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full p-3 rounded-2xl hover:bg-rose-50/70 dark:hover:bg-[#2A2236] flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Moon className="w-4 h-4 text-violet-500 shrink-0" />
            )}
            <span className="text-sm font-semibold text-[#2D2235] dark:text-[#FFF8FB] truncate">
              Giao diện ứng dụng
            </span>
          </div>
          <span className="text-xs font-bold text-[#6B5A7A] dark:text-[#C5B7D6] whitespace-nowrap">
            {theme === 'dark' ? 'Nền tối' : 'Nền sáng'}
          </span>
        </button>

        {!isGuestMode && (
          <button
            type="button"
            onClick={onOpenBankSettings}
            className="w-full p-3 rounded-2xl hover:bg-rose-50/70 dark:hover:bg-[#2A2236] flex items-center justify-between gap-3 text-left transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Landmark className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="text-sm font-semibold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                Tài khoản ngân hàng VietQR
              </span>
            </div>
            <span className="text-xs font-bold text-rose-600 dark:text-rose-300 whitespace-nowrap">
              Cấu hình
            </span>
          </button>
        )}
      </div>

      {/* 4. Danger Zone */}
      {!isGuestMode && (
        <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-200/80 dark:border-rose-900/50 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-bold text-rose-600 dark:text-rose-400">
              {isOwner ? 'Xóa nhóm này' : 'Rời khỏi nhóm'}
            </div>
            <p className="text-xs text-[#6B5A7A] dark:text-[#A495B5] truncate">
              {isOwner ? 'Xóa nhóm khỏi danh sách quản lý của bạn.' : 'Ngừng theo dõi và gỡ nhóm khỏi danh sách.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onRemoveGroup}
            className="h-10 px-3.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {isOwner ? 'Xóa nhóm' : 'Rời nhóm'}
          </button>
        </div>
      )}
    </div>
  );
}
