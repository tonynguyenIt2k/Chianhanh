import React, { useState } from 'react';
import {
  Check,
  Landmark,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  PERMISSION_DESCRIPTIONS,
  ROLE_LABELS,
  getPermissionsForRole,
  type Expense,
  type Group,
  type GroupMember,
  type MemberPermissions,
  type MemberRole,
} from '../types/models';
import {
  addGuestMember,
  removeMember,
  updateMemberBankInfo,
  updateMemberPermissions,
  type ActorInfo,
} from '../lib/firestoreService';
import { findBankByCode, VIETNAM_BANKS } from '../lib/vietqr';
import { formatCompactVND, formatVND, type MemberBalance } from '../lib/splitting';
import { useApp } from '../contexts/AppContext';
import { getAvatarInitials, getPastelAvatarClass } from './CuteBrandMark';
import { SwipeableListItem, type SwipeAction } from './SwipeableListItem';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  group: Group;
  members: GroupMember[];
  expenses: Expense[];
  balances: MemberBalance[];
  currentUserUid: string;
  canManageMembers: boolean;
  canEditExpense: boolean;
  actor: ActorInfo;
}

const ASSIGNABLE_ROLES: Exclude<MemberRole, 'owner'>[] = ['viewer', 'tracker', 'editor'];

export function MembersAndRolesPanel({
  group,
  members,
  expenses,
  balances,
  currentUserUid,
  canManageMembers,
  canEditExpense,
  actor,
}: Props) {
  const { pushToast } = useApp();
  const [confirmRemoveMember, setConfirmRemoveMember] = useState<GroupMember | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<Exclude<MemberRole, 'owner'>>('viewer');
  const [newBankCode, setNewBankCode] = useState('');
  const [newBankAccount, setNewBankAccount] = useState('');
  const [newBankAccountName, setNewBankAccountName] = useState('');
  const [adding, setAdding] = useState(false);

  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [bankDraft, setBankDraft] = useState({ name: '', bankCode: 'MB', bankAccount: '', bankAccountName: '' });
  const [savingId, setSavingId] = useState<string | null>(null);

  const getBalanceFor = (id: string) => balances.find((b) => b.memberId === id);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await addGuestMember(
        group.id,
        members.length,
        {
          name: newName.trim(),
          role: newRole,
          permissions: getPermissionsForRole(newRole),
          bankCode: newBankCode,
          bankAccount: newBankAccount.trim(),
          bankAccountName: newBankAccountName.trim().toUpperCase(),
        },
        actor
      );
      setNewName('');
      setNewRole('viewer');
      setNewBankCode('');
      setNewBankAccount('');
      setNewBankAccountName('');
      setShowAddForm(false);
      pushToast({ title: 'Đã thêm thành viên', tone: 'success' });
    } finally {
      setAdding(false);
    }
  };

  const handlePresetRole = async (member: GroupMember, role: Exclude<MemberRole, 'owner'>) => {
    setSavingId(member.id);
    try {
      await updateMemberPermissions(group.id, member, role, getPermissionsForRole(role), actor);
      pushToast({ title: `${member.name} · ${ROLE_LABELS[role]}`, tone: 'success' });
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePerm = async (
    member: GroupMember,
    permKey: keyof MemberPermissions
  ) => {
    if (member.role === 'owner') return;
    const nextPerms: MemberPermissions = {
      ...member.permissions,
      [permKey]: !member.permissions[permKey],
    };
    const derivedRole: Exclude<MemberRole, 'owner'> =
      nextPerms.canAddExpense || nextPerms.canEditExpense || nextPerms.canManageMembers
        ? 'editor'
        : nextPerms.canViewActivityLog
        ? 'tracker'
        : 'viewer';

    setSavingId(member.id);
    try {
      await updateMemberPermissions(group.id, member, derivedRole, nextPerms, actor);
      pushToast({ title: 'Đã lưu phân quyền', tone: 'success' });
    } finally {
      setSavingId(null);
    }
  };

  const startEditBank = (member: GroupMember) => {
    setExpandedMemberId(null);
    setEditingBankId(member.id);
    setBankDraft({
      name: member.name,
      bankCode: member.bankCode || 'MB',
      bankAccount: member.bankAccount || '',
      bankAccountName: member.bankAccountName || '',
    });
  };

  const saveBank = async (member: GroupMember) => {
    setSavingId(member.id);
    try {
      await updateMemberBankInfo(group.id, member, bankDraft, actor);
      setEditingBankId(null);
      pushToast({ title: 'Đã lưu TK VietQR', tone: 'success' });
    } finally {
      setSavingId(null);
    }
  };

  const handleRemoveConfirmed = async (member: GroupMember) => {
    if (member.role === 'owner') return;
    setSavingId(member.id);
    try {
      await removeMember(group.id, member, members.length, actor, {
        remainingMembers: members,
        expenses,
        canEditExpenses: canEditExpense,
      });
      pushToast({
        title: `Đã xóa ${member.name}`,
        description: 'Các khoản chi đã tự động chia lại cho thành viên còn lại.',
        tone: 'info',
      });
    } finally {
      setSavingId(null);
      setConfirmRemoveMember(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
          Thành viên ({members.length})
        </h2>

        {canManageMembers && (
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="h-9 px-3.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Thêm người
          </button>
        )}
      </div>

      {/* Add Guest Participant Form */}
      {showAddForm && canManageMembers && (
        <form
          onSubmit={handleAddMember}
          className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
              Thêm thành viên
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1 text-[#8C7B9B] hover:text-[#2D2235] dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              maxLength={80}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Tên thành viên..."
              className="w-full h-10 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as Exclude<MemberRole, 'owner'>)}
              className="w-full h-10 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB]"
            >
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={newBankCode}
              onChange={(e) => setNewBankCode(e.target.value)}
              className="w-full h-10 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs text-[#2D2235] dark:text-[#FFF8FB]"
            >
              <option value="">Ngân hàng (tùy chọn)</option>
              {VIETNAM_BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.shortName}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newBankAccount}
              onChange={(e) => setNewBankAccount(e.target.value)}
              placeholder="Số TK (tùy chọn)"
              className="w-full h-10 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs font-mono text-[#2D2235] dark:text-[#FFF8FB]"
            />
            <input
              type="text"
              value={newBankAccountName}
              onChange={(e) => setNewBankAccountName(e.target.value)}
              placeholder="Tên chủ TK"
              className="w-full h-10 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs text-[#2D2235] dark:text-[#FFF8FB]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={adding}
              className="h-9 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold disabled:opacity-50 whitespace-nowrap"
            >
              {adding ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </form>
      )}

      {/* Member List with Swipe Actions */}
      <div className="space-y-2">
        {members.map((member) => {
          const bal = getBalanceFor(member.id);
          const isMe = member.id === currentUserUid || member.linkedUid === currentUserUid;
          const isOwner = member.role === 'owner';
          const isExpanded = expandedMemberId === member.id;
          const isEditingBank = editingBankId === member.id;
          const bank = findBankByCode(member.bankCode);
          const canEditThisBank = isMe || (canManageMembers && !isOwner);

          const actions: SwipeAction[] = [
            ...(canEditThisBank
              ? [
                  {
                    id: 'bank',
                    label: 'VietQR',
                    icon: Landmark,
                    tone: 'violet' as const,
                    onClick: () => (isEditingBank ? setEditingBankId(null) : startEditBank(member)),
                  },
                ]
              : []),
            ...(!isOwner
              ? [
                  {
                    id: 'perms',
                    label: 'Quyền',
                    icon: Shield,
                    tone: 'amber' as const,
                    onClick: () => {
                      setEditingBankId(null);
                      setExpandedMemberId(isExpanded ? null : member.id);
                    },
                  },
                ]
              : []),
            ...(canManageMembers && !isOwner
              ? [
                  {
                    id: 'remove',
                    label: 'Xóa',
                    icon: Trash2,
                    tone: 'rose' as const,
                    disabled: savingId === member.id,
                    onClick: () => setConfirmRemoveMember(member),
                  },
                ]
              : []),
          ];

          return (
            <div key={member.id} className="space-y-1.5">
              <SwipeableListItem
                variant="card"
                actions={actions}
                onClick={() => {
                  if (!isOwner) {
                    setEditingBankId(null);
                    setExpandedMemberId(isExpanded ? null : member.id);
                  } else if (canEditThisBank) {
                    isEditingBank ? setEditingBankId(null) : startEditBank(member);
                  }
                }}
                contentClassName="px-4 py-3.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full font-display font-extrabold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                        member.name
                      )}`}
                    >
                      {getAvatarInitials(member.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                        <span className="truncate">{member.name}</span>
                        {isMe && (
                          <span className="text-[11px] font-semibold text-rose-500 dark:text-rose-300 whitespace-nowrap shrink-0">
                            (Bạn)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8C7B9B] dark:text-[#A495B5] truncate mt-0.5">
                        <span className={isOwner ? 'text-teal-600 dark:text-teal-400 font-semibold' : ''}>
                          {ROLE_LABELS[member.role]}
                        </span>
                        {bank && member.bankAccount ? ` · ${bank.shortName} ${member.bankAccount}` : ''}
                      </div>
                    </div>
                  </div>

                  {bal && (
                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-mono font-bold tabular-nums whitespace-nowrap ${
                          bal.netBalance > 1
                            ? 'text-teal-600 dark:text-teal-400'
                            : bal.netBalance < -1
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-[#8C7B9B]'
                        }`}
                      >
                        {bal.netBalance > 1
                          ? `+${formatVND(bal.netBalance)}`
                          : bal.netBalance < -1
                          ? formatVND(bal.netBalance)
                          : '0 ₫'}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#8C7B9B] whitespace-nowrap">
                        Chi {formatCompactVND(bal.totalPaid)}
                      </div>
                    </div>
                  )}
                </div>
              </SwipeableListItem>

              {/* Inline Bank Editor */}
              {isEditingBank && (
                <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] p-3.5 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={bankDraft.name}
                      onChange={(e) => setBankDraft((d) => ({ ...d, name: e.target.value }))}
                      placeholder="Tên hiển thị"
                      className="h-9 px-3 rounded-xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs text-[#2D2235] dark:text-[#FFF8FB]"
                    />
                    <select
                      value={bankDraft.bankCode}
                      onChange={(e) => setBankDraft((d) => ({ ...d, bankCode: e.target.value }))}
                      className="h-9 px-3 rounded-xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs text-[#2D2235] dark:text-[#FFF8FB]"
                    >
                      {VIETNAM_BANKS.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.shortName}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={bankDraft.bankAccount}
                      onChange={(e) => setBankDraft((d) => ({ ...d, bankAccount: e.target.value }))}
                      placeholder="Số tài khoản"
                      className="h-9 px-3 rounded-xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs font-mono text-[#2D2235] dark:text-[#FFF8FB]"
                    />
                    <input
                      type="text"
                      value={bankDraft.bankAccountName}
                      onChange={(e) => setBankDraft((d) => ({ ...d, bankAccountName: e.target.value }))}
                      placeholder="Tên chủ TK"
                      className="h-9 px-3 rounded-xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs text-[#2D2235] dark:text-[#FFF8FB]"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingBankId(null)}
                      className="h-8 px-3 rounded-xl text-xs text-[#564664]"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={savingId === member.id}
                      onClick={() => saveBank(member)}
                      className="h-8 px-3.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Lưu
                    </button>
                  </div>
                </div>
              )}

              {/* Granular Permissions Drawer */}
              {isExpanded && !isOwner && (
                <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] p-3.5 space-y-2.5">
                  {canManageMembers && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      {ASSIGNABLE_ROLES.map((role) => (
                        <button
                          key={role}
                          type="button"
                          disabled={savingId === member.id}
                          onClick={() => handlePresetRole(member, role)}
                          className={`h-8 px-3 rounded-xl text-xs font-display font-bold whitespace-nowrap shrink-0 transition-colors ${
                            member.role === role
                              ? 'bg-[#201A29] dark:bg-[#FFF8FB] text-white dark:text-[#2D2235]'
                              : 'bg-rose-50 dark:bg-[#282035] text-[#564664] dark:text-[#C5B7D6]'
                          }`}
                        >
                          {ROLE_LABELS[role]}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="divide-y divide-rose-100/80 dark:divide-[#2A2236]">
                    {PERMISSION_DESCRIPTIONS.map((perm) => {
                      const enabled = member.permissions[perm.key];
                      return (
                        <div
                          key={perm.key}
                          className="py-2 flex items-center justify-between gap-3"
                        >
                          <span className="text-xs font-medium text-[#2D2235] dark:text-[#FFF8FB] truncate">
                            {perm.label}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            disabled={!canManageMembers || savingId === member.id}
                            onClick={() => handleTogglePerm(member, perm.key)}
                            className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${
                              enabled
                                ? 'bg-teal-500'
                                : 'bg-rose-100 dark:bg-[#342942]'
                            } ${!canManageMembers ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            <span
                              className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                                enabled ? 'translate-x-5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(confirmRemoveMember)}
        title="Xóa thành viên này?"
        description={
          confirmRemoveMember
            ? `"${confirmRemoveMember.name}" sẽ bị xóa khỏi nhóm và không còn được chia tiền trong các khoản chi của nhóm nữa.`
            : ''
        }
        confirmLabel="Xóa thành viên"
        onCancel={() => setConfirmRemoveMember(null)}
        onConfirm={async () => {
          if (confirmRemoveMember) {
            await handleRemoveConfirmed(confirmRemoveMember);
          }
        }}
      />
    </div>
  );
}
