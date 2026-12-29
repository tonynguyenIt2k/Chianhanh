import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Filter,
  Link2,
  Moon,
  Pencil,
  Plus,
  QrCode,
  Receipt,
  Scale,
  Search,
  Settings,
  Sun,
  Trash2,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  useGroupWorkspace,
  useMemberships,
  type GuestAccessConfig,
} from '../hooks/useGroupWorkspace';
import {
  calculateMemberBalances,
  computeEqualSplits,
  formatCompactVND,
  formatVND,
  simplifyDebts,
  type DebtTransfer,
} from '../lib/splitting';
import {
  addExpense,
  deleteExpense,
  deleteSettlement,
  fetchGroupMembers,
  fetchGroupTotalExpense,
  recordSettlement,
  removeGroupFromMyList,
  submitPendingGroupChange,
  updateGroupDetails,
  updateGroupMetaQuick,
  type ActorInfo,
  type ExpenseInput,
} from '../lib/firestoreService';
import {
  EXPENSE_CATEGORY_LABELS,
  GROUP_CATEGORY_LABELS,
  ROLE_LABELS,
  type Expense,
  type ExpenseCategory,
  type GroupCategory,
  type UserMembership,
} from '../types/models';
import { CreateGroupModal } from './CreateGroupModal';
import { ExpenseFormModal } from './ExpenseFormModal';
import { ExpenseDetailDrawer } from './ExpenseDetailDrawer';
import { DebtSlipModal, type DebtSlipSource } from './DebtSlipModal';
import { DebtsPanel } from './DebtsPanel';
import { ShareLinksModal } from './ShareLinksModal';
import { MembersAndRolesPanel } from './MembersAndRolesPanel';
import { ActivityLogPanel } from './ActivityLogPanel';
import { GroupSettingsPanel, PendingApprovalsBanner } from './GroupSettingsPanel';
import { BankSettingsModal } from './BankSettingsModal';
import { AppSettingsPanel } from './AppSettingsPanel';
import { PersonalDebtsWorkspace } from './PersonalDebtsWorkspace';
import { CuteBrandMark, getAvatarInitials, getPastelAvatarClass } from './CuteBrandMark';
import { FloatingDock } from './FloatingDock';
import { SwipeableListItem, type SwipeAction } from './SwipeableListItem';
import { ListLoadingSkeleton } from './LoadingVisuals';
import { ConfirmDialog } from './ConfirmDialog';
import { BillScannerModal } from './BillScannerModal';
import { SmartReminderModal } from './SmartReminderModal';
import { ChiaAiFab, UnifiedAiAssistantModal } from './UnifiedAiAssistantModal';
import { RecurringAndFundPanel } from './RecurringAndFundPanel';
import { AnalyticsWrapUpPanel } from './AnalyticsWrapUpPanel';
import type { AssistantContextSnapshot, ParsedNaturalInput } from '../lib/aiSmartApi';
import { usePersonalDebts } from '../hooks/usePersonalDebts';
import {
  addPersonalDebtEntries,
  buildPersonalDebtShareUrl,
  createPersonalDebtLedger,
  fetchPersonalDebtEntries,
  formatFullDate,
  formatShortK,
  updatePersonalDebtDueDate,
} from '../lib/personalDebtService';
import type { PersonalDebtLedger } from '../types/models';

type WorkspaceTab =
  | 'overview'
  | 'debts'
  | 'transactions'
  | 'fund'
  | 'analytics'
  | 'members'
  | 'activity'
  | 'settings';

const CATEGORY_BAR_COLORS: Record<ExpenseCategory, string> = {
  an_uong: 'bg-rose-400 dark:bg-rose-400',
  di_chuyen: 'bg-sky-400 dark:bg-sky-400',
  luu_tru: 'bg-violet-400 dark:bg-violet-400',
  vui_choi: 'bg-amber-400 dark:bg-amber-400',
  mua_sam: 'bg-pink-400 dark:bg-pink-400',
  khac: 'bg-teal-400 dark:bg-teal-400',
};

interface Props {
  activeGroupId: string | null;
  guestAccess?: GuestAccessConfig | null;
  initialDebtId?: string | null;
  onConsumeInitialDebt?: () => void;
  onSelectGroup: (id: string | null) => void;
  onExitGuest?: () => void;
}

export function GroupWorkspace({
  activeGroupId,
  guestAccess = null,
  initialDebtId = null,
  onConsumeInitialDebt,
  onSelectGroup,
  onExitGuest,
}: Props) {
  const { user, profile, signingIn, signInWithGoogle, logout, theme, toggleTheme, pushToast } = useApp();
  const { memberships, loading: loadingMemberships } = useMemberships();

  const resolvedGroupId = activeGroupId || memberships[0]?.groupId || null;

  const {
    group,
    members,
    expenses,
    settlements,
    activities,
    shareLinks,
    pendingApprovalList,
    recurringExpenses,
    fundEntries,
    myMember,
    myPermissions,
    isGuestMode,
    requiresApproval,
    loading: loadingGroup,
    accessDenied,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    browserAlertsEnabled,
    toggleBrowserAlerts,
  } = useGroupWorkspace(resolvedGroupId, guestAccess);

  const [guestName, setGuestName] = useState<string>(() => {
    try {
      return localStorage.getItem('chianhanh_guest_name') || '';
    } catch {
      return '';
    }
  });

  const handleChangeGuestName = (next: string) => {
    const clean = next.trim().slice(0, 60);
    setGuestName(clean);
    try {
      if (clean) localStorage.setItem('chianhanh_guest_name', clean);
      else localStorage.removeItem('chianhanh_guest_name');
    } catch {
      // ignore storage errors
    }
  };

  const { ledgers: personalLedgers } = usePersonalDebts();
  const openPersonalCount = useMemo(
    () => personalLedgers.filter((l) => l.currentBalance > 0).length,
    [personalLedgers]
  );
  const openPersonalTotal = useMemo(
    () =>
      personalLedgers
        .filter((l) => l.direction === 'they_owe_me' && l.currentBalance > 0)
        .reduce((sum, l) => sum + l.currentBalance, 0),
    [personalLedgers]
  );

  const [workspaceMode, setWorkspaceMode] = useState<'group' | 'personal' | 'settings'>(() => {
    if (guestAccess || initialDebtId) return 'group';
    try {
      const params = new URLSearchParams(window.location.search);
      const modeParam = params.get('mode');
      if (modeParam === 'personal' || modeParam === 'group' || modeParam === 'settings') {
        return modeParam;
      }
      return localStorage.getItem('chianhanh_workspace_mode') === 'personal' ? 'personal' : 'group';
    } catch {
      return 'group';
    }
  });
  const [newPersonalSignal, setNewPersonalSignal] = useState(0);
  const [pendingWidgetAction, setPendingWidgetAction] = useState<'add-expense' | 'add-debt' | null>(() => {
    try {
      const action = new URLSearchParams(window.location.search).get('action');
      if (action === 'add-expense' || action === 'add-debt') return action;
    } catch {
      // ignore URL errors
    }
    return null;
  });
  const isPersonalMode = !isGuestMode && workspaceMode === 'personal';
  const isSettingsMode = !isGuestMode && workspaceMode === 'settings';

  useEffect(() => {
    if (isGuestMode || workspaceMode === 'settings') return;
    try {
      localStorage.setItem('chianhanh_workspace_mode', workspaceMode);
    } catch {
      // ignore storage errors
    }
  }, [workspaceMode, isGuestMode]);

  // Clear widget deep-link params from URL once captured
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('mode') || url.searchParams.has('action')) {
        url.searchParams.delete('mode');
        url.searchParams.delete('action');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore history errors
    }
  }, []);

  const [groupView, setGroupView] = useState<'list' | 'detail'>(() => {
    if (guestAccess || initialDebtId) return 'detail';
    try {
      const action = new URLSearchParams(window.location.search).get('action');
      if (action === 'add-expense') return 'detail';
    } catch {
      // ignore
    }
    return 'list';
  });
  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);

  // Groups list search & filter
  const [groupSearch, setGroupSearch] = useState('');
  const [groupCategoryFilter, setGroupCategoryFilter] = useState<'all' | GroupCategory>('all');
  const [groupFilterOpen, setGroupFilterOpen] = useState(false);
  const groupFilterRef = useRef<HTMLDivElement>(null);

  // Quick edit group modal from Groups List swipe action
  const [editingListGroup, setEditingListGroup] = useState<UserMembership | null>(null);
  const [listGroupDraft, setListGroupDraft] = useState<{ name: string; category: GroupCategory }>({
    name: '',
    category: 'an_uong',
  });
  const [savingListGroup, setSavingListGroup] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone?: 'danger' | 'warning';
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Modals
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showBankSettings, setShowBankSettings] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [showBillScanner, setShowBillScanner] = useState(false);
  const [showAiAssistant, setShowAiAssistant] = useState(false);
  const [aiReminderLedger, setAiReminderLedger] = useState<PersonalDebtLedger | null>(null);
  const [pendingScanGroupId, setPendingScanGroupId] = useState<string | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [debtSlipSource, setDebtSlipSource] = useState<DebtSlipSource | null>(null);
  const [editingGroupMeta, setEditingGroupMeta] = useState(false);
  const [groupDraft, setGroupDraft] = useState({ name: '', description: '', category: 'an_uong' as GroupCategory });

  // Transaction filters
  const [txSearch, setTxSearch] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'expenses' | 'settlements'>('all');
  const [txFilterOpen, setTxFilterOpen] = useState(false);
  const txFilterRef = useRef<HTMLDivElement>(null);

  // Execute widget quick action once workspace data is ready
  useEffect(() => {
    if (!pendingWidgetAction || isGuestMode) return;
    if (pendingWidgetAction === 'add-debt') {
      setWorkspaceMode('personal');
      setNewPersonalSignal((s) => s + 1);
      setPendingWidgetAction(null);
      return;
    }
    if (pendingWidgetAction === 'add-expense' && !loadingMemberships) {
      if (group && myPermissions.canAddExpense) {
        setWorkspaceMode('group');
        setGroupView('detail');
        setEditingExpense(null);
        setShowExpenseForm(true);
        setPendingWidgetAction(null);
      } else if (memberships.length === 0) {
        setWorkspaceMode('group');
        setShowCreateGroup(true);
        setPendingWidgetAction(null);
      }
    }
  }, [pendingWidgetAction, isGuestMode, loadingMemberships, group, myPermissions.canAddExpense, memberships.length]);

  useEffect(() => {
    if (!groupFilterOpen && !txFilterOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (groupFilterRef.current && !groupFilterRef.current.contains(e.target as Node)) {
        setGroupFilterOpen(false);
      }
      if (txFilterRef.current && !txFilterRef.current.contains(e.target as Node)) {
        setTxFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [groupFilterOpen, txFilterOpen]);

  // If arriving via legacy ?debt= param or guest link, jump directly to group detail
  useEffect(() => {
    if (isGuestMode) {
      setGroupView('detail');
    }
  }, [isGuestMode]);

  useEffect(() => {
    if (!initialDebtId) return;
    setWorkspaceMode('group');
    setGroupView('detail');
    setTab('debts');
    onConsumeInitialDebt?.();
  }, [initialDebtId, onConsumeInitialDebt]);

  const showGroupList = !isPersonalMode && !isSettingsMode && !isGuestMode && groupView === 'list';

  const ownedGroupCount = useMemo(
    () => memberships.filter((m) => m.role === 'owner').length,
    [memberships]
  );

  const filteredMemberships = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    return memberships.filter((m) => {
      if (groupCategoryFilter !== 'all' && m.category !== groupCategoryFilter) return false;
      if (!q) return true;
      return (
        m.groupName.toLowerCase().includes(q) ||
        GROUP_CATEGORY_LABELS[m.category].toLowerCase().includes(q)
      );
    });
  }, [memberships, groupSearch, groupCategoryFilter]);

  const resolvedSlipSource: DebtSlipSource | null = debtSlipSource;

  const actor: ActorInfo = useMemo(
    () => ({
      uid: user?.uid || '',
      name: isGuestMode
        ? guestName.trim() || 'Khách'
        : myMember?.name || profile?.displayName || user?.displayName || 'Thành viên',
    }),
    [user, profile, myMember, isGuestMode, guestName]
  );

  const balances = useMemo(
    () => calculateMemberBalances(members, expenses, settlements),
    [members, expenses, settlements]
  );

  const transfers = useMemo(() => simplifyDebts(balances), [balances]);

  const totalExpenseAmount = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  );

  const totalUnsettledAmount = useMemo(
    () => transfers.reduce((sum, t) => sum + t.amount, 0),
    [transfers]
  );

  const refundMemberCount = useMemo(
    () => balances.filter((b) => b.netBalance > 1).length,
    [balances]
  );

  const oweMemberCount = useMemo(
    () => balances.filter((b) => b.netBalance < -1).length,
    [balances]
  );

  const perPersonAverage = members.length > 0 ? Math.round(totalExpenseAmount / members.length) : 0;

  const categoryBreakdown = useMemo(() => {
    if (totalExpenseAmount <= 0) return [];
    const totals = new Map<ExpenseCategory, number>();
    for (const exp of expenses) {
      totals.set(exp.category, (totals.get(exp.category) || 0) + exp.amount);
    }
    return Array.from(totals.entries())
      .map(([category, amount]) => ({
        category,
        label: EXPENSE_CATEGORY_LABELS[category],
        amount,
        pct: Math.round((amount / totalExpenseAmount) * 1000) / 10,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [expenses, totalExpenseAmount]);

  const isOwner = myMember?.role === 'owner' || (group && user && group.ownerId === user.uid);

  const filteredExpenses = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return expenses.filter((e) => {
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.paidByName.toLowerCase().includes(q) ||
        e.note.toLowerCase().includes(q) ||
        EXPENSE_CATEGORY_LABELS[e.category].toLowerCase().includes(q)
      );
    });
  }, [expenses, txSearch]);

  const filteredSettlements = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return settlements.filter((s) => {
      if (!q) return true;
      return (
        s.fromMemberName.toLowerCase().includes(q) ||
        s.toMemberName.toLowerCase().includes(q) ||
        s.note.toLowerCase().includes(q)
      );
    });
  }, [settlements, txSearch]);

  const handleQuickSettle = async (transfer: DebtTransfer) => {
    if (!group || !myPermissions.canSettleDebt) return;
    if (requiresApproval) {
      await submitPendingGroupChange({
        groupId: group.id,
        changeType: 'settlement_create',
        shareToken: isGuestMode ? guestAccess?.tokenId || '' : '',
        proposerUid: isGuestMode ? '' : actor.uid,
        proposerName: actor.name,
        summary: `Báo đã trả: ${transfer.fromMemberName} → ${transfer.toMemberName} (${formatVND(transfer.amount)})`,
        payload: {
          fromMemberId: transfer.fromMemberId,
          fromMemberName: transfer.fromMemberName,
          toMemberId: transfer.toMemberId,
          toMemberName: transfer.toMemberName,
          amount: transfer.amount,
          method: 'bank_transfer',
          note: 'Đề xuất xác nhận thanh toán',
        },
      });
      pushToast({
        title: 'Đã gửi báo thanh toán chờ trưởng nhóm duyệt',
        description: `${transfer.fromMemberName} → ${transfer.toMemberName}: ${formatVND(transfer.amount)}`,
        tone: 'info',
      });
      return;
    }
    await recordSettlement(
      group.id,
      {
        fromMemberId: transfer.fromMemberId,
        fromMemberName: transfer.fromMemberName,
        toMemberId: transfer.toMemberId,
        toMemberName: transfer.toMemberName,
        amount: transfer.amount,
        method: 'bank_transfer',
        note: 'Xác nhận thanh toán nhanh một chạm',
      },
      actor
    );
    pushToast({
      title: 'Đã ghi nhận thanh toán',
      description: `${transfer.fromMemberName} -> ${transfer.toMemberName}: ${formatVND(transfer.amount)}`,
      tone: 'success',
    });
  };

  const normalizeMatch = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .trim()
      .toLowerCase();

  const handleSaveSmartExpense = async (input: ExpenseInput) => {
    if (!group || !myPermissions.canAddExpense) return;
    if (requiresApproval) {
      await submitPendingGroupChange({
        groupId: group.id,
        changeType: 'expense_create',
        shareToken: isGuestMode ? guestAccess?.tokenId || '' : '',
        proposerUid: isGuestMode ? '' : actor.uid,
        proposerName: actor.name,
        summary: `Đề xuất khoản chi "${input.title}" (${formatVND(input.amount)})`,
        payload: input,
      });
      pushToast({
        title: 'Đã gửi đề xuất khoản chi chờ duyệt',
        description: `${input.title} · ${formatVND(input.amount)}`,
        tone: 'info',
      });
      return;
    }
    await addExpense(group.id, totalExpenseAmount, input, actor);
    pushToast({
      title: 'Đã thêm khoản chi mới',
      description: `${input.title} · ${formatVND(input.amount)}`,
      tone: 'success',
    });
  };

  const handleApplySmartGroupInputForGroup = async (
    targetGroupId: string,
    parsed: ParsedNaturalInput
  ) => {
    const isCurrentActiveGroup = Boolean(group && group.id === targetGroupId && members.length > 0);
    const targetMembersList = isCurrentActiveGroup
      ? members
      : await fetchGroupMembers(targetGroupId);

    if (targetMembersList.length === 0) {
      throw new Error('Nhóm chưa có thành viên để chia khoản chi.');
    }

    const matchMember = (name: string) => {
      const needle = normalizeMatch(name);
      if (!needle) return undefined;
      return (
        targetMembersList.find((m) => normalizeMatch(m.name) === needle) ||
        targetMembersList.find((m) => normalizeMatch(m.name).includes(needle)) ||
        targetMembersList.find((m) => needle.includes(normalizeMatch(m.name)))
      );
    };

    const currentMemberInTarget = isCurrentActiveGroup
      ? myMember
      : targetMembersList.find((m) => m.linkedUid === user?.uid);

    const payer =
      (parsed.paidByName ? matchMember(parsed.paidByName) : undefined) ||
      currentMemberInTarget ||
      targetMembersList[0];

    let targetMembers = targetMembersList;
    if (parsed.participantNames && parsed.participantNames.length > 0) {
      const matched = parsed.participantNames
        .map((n) => matchMember(n))
        .filter((m): m is NonNullable<typeof m> => Boolean(m));
      if (matched.length > 0) {
        const uniqueIds = new Set<string>();
        targetMembers = matched.filter((m) => {
          if (uniqueIds.has(m.id)) return false;
          uniqueIds.add(m.id);
          return true;
        });
      }
    }
    if (parsed.excludedNames && parsed.excludedNames.length > 0) {
      const excludedIds = new Set(
        parsed.excludedNames
          .map((n) => matchMember(n)?.id)
          .filter((id): id is string => Boolean(id))
      );
      const remaining = targetMembers.filter((m) => !excludedIds.has(m.id));
      if (remaining.length > 0) {
        targetMembers = remaining;
      }
    }

    const splits = computeEqualSplits(
      parsed.amount,
      targetMembers.map((m) => ({ id: m.id, name: m.name }))
    );

    const expenseInput: ExpenseInput = {
      title: parsed.title || 'Khoản chi mới',
      amount: parsed.amount,
      category: parsed.category || 'an_uong',
      paidByMemberId: payer.id,
      paidByName: payer.name,
      splitType: 'equal',
      splits,
      note: parsed.note || '',
      expenseDate: parsed.entryDate || new Date().toISOString().slice(0, 10),
    };

    if (isCurrentActiveGroup) {
      await handleSaveSmartExpense(expenseInput);
      return;
    }

    const membership = memberships.find((m) => m.groupId === targetGroupId);
    const currentTotal = await fetchGroupTotalExpense(targetGroupId);
    await addExpense(targetGroupId, currentTotal, expenseInput, actor);
    pushToast({
      title: `Đã thêm vào nhóm ${membership?.groupName || ''}`.trim(),
      description: `${expenseInput.title} · ${formatVND(expenseInput.amount)}`,
      tone: 'success',
    });
  };

  const handleApplySmartPersonalInputFromAi = async (parsed: ParsedNaturalInput) => {
    if (!user || parsed.amount <= 0) {
      throw new Error('Cần đăng nhập và có số tiền hợp lệ để lưu sổ nợ.');
    }
    const personName = (parsed.personName || parsed.title || '').trim();
    if (!personName) {
      throw new Error('Hãy nêu rõ tên người trong sổ nợ.');
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const targetNeedle = normalizeMatch(personName);
    const existing =
      personalLedgers.find((l) => normalizeMatch(l.personName) === targetNeedle) ||
      personalLedgers.find(
        (l) =>
          normalizeMatch(l.personName).includes(targetNeedle) ||
          targetNeedle.includes(normalizeMatch(l.personName))
      );

    if (existing) {
      const existingEntries = await fetchPersonalDebtEntries(user.uid, existing.id);
      const res = await addPersonalDebtEntries(
        user.uid,
        existing,
        existingEntries,
        {
          type: parsed.debtEntryType || 'add',
          amounts: [parsed.amount],
          entryDate: parsed.entryDate || todayIso,
          note: parsed.note || parsed.title || '',
        },
        profile,
        user.displayName || 'Chủ sổ'
      );
      if (parsed.dueDate) {
        await updatePersonalDebtDueDate(user.uid, existing, parsed.dueDate);
      }
      pushToast({
        title:
          parsed.debtEntryType === 'subtract'
            ? `Đã trừ -${formatShortK(parsed.amount)} sổ ${existing.personName}`
            : `Đã ghi +${formatShortK(parsed.amount)} vào sổ ${existing.personName}`,
        description: `Số dư mới: ${formatVND(res.nextBalance)}`,
        tone: 'success',
      });
      return;
    }

    await createPersonalDebtLedger(user.uid, {
      personName,
      direction: parsed.debtDirection || 'they_owe_me',
      initialAmount: parsed.amount,
      entryDate: parsed.entryDate || todayIso,
      note: parsed.note || parsed.title || '',
      dueDate: parsed.dueDate || undefined,
    });
    pushToast({
      title: `Đã tạo sổ ${personName} (${formatShortK(parsed.amount)})`,
      description: parsed.dueDate ? `Hẹn trả ngày ${formatFullDate(parsed.dueDate)}` : undefined,
      tone: 'success',
    });
  };

  useEffect(() => {
    if (!pendingScanGroupId) return;
    if (group?.id === pendingScanGroupId && members.length > 0) {
      setPendingScanGroupId(null);
      setShowBillScanner(true);
    }
  }, [pendingScanGroupId, group?.id, members.length]);

  const handleOpenScannerFromAi = (targetGroupId: string) => {
    if (group?.id === targetGroupId && members.length > 0) {
      setShowBillScanner(true);
      return;
    }
    setWorkspaceMode('group');
    onSelectGroup(targetGroupId);
    setGroupView('detail');
    setTab('overview');
    setPendingScanGroupId(targetGroupId);
  };

  const aiContextSnapshot: AssistantContextSnapshot = useMemo(() => {
    const categoryTotals: Record<string, number> = {};
    for (const exp of expenses) {
      const label = EXPENSE_CATEGORY_LABELS[exp.category] || 'Khác';
      categoryTotals[label] = (categoryTotals[label] || 0) + exp.amount;
    }
    const screen: AssistantContextSnapshot['currentScreen'] = isSettingsMode
      ? 'settings'
      : isPersonalMode
      ? 'personal'
      : groupView === 'detail' && group
      ? 'group_detail'
      : 'groups';
    return {
      currentScreen: screen,
      currentUserName: actor.name,
      activeGroup:
        group && !isPersonalMode && !isSettingsMode && groupView === 'detail'
          ? {
              id: group.id,
              name: group.name,
              totalExpenses: totalExpenseAmount,
              expenseCount: expenses.length,
              memberNames: members.map((m) => m.name),
              balances: balances.map((b) => ({ memberName: b.memberName, net: b.netBalance })),
              transfers: transfers.map((t) => ({
                fromName: t.fromMemberName,
                toName: t.toMemberName,
                amount: t.amount,
              })),
              categoryTotals,
            }
          : null,
      groups: memberships.map((m) => ({
        id: m.groupId,
        name: m.groupName,
      })),
      personalLedgers: personalLedgers.map((l) => ({
        id: l.id,
        personName: l.personName,
        direction: l.direction,
        currentBalance: l.currentBalance,
        dueDate: l.dueDate,
      })),
    };
  }, [
    isSettingsMode,
    isPersonalMode,
    groupView,
    group,
    actor.name,
    totalExpenseAmount,
    expenses,
    members,
    balances,
    transfers,
    memberships,
    personalLedgers,
  ]);

  const openEditGroupMeta = () => {
    if (!group) return;
    setGroupDraft({
      name: group.name,
      description: group.description,
      category: group.category,
    });
    setEditingGroupMeta(true);
  };

  const saveGroupMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!group || !groupDraft.name.trim()) return;
    await updateGroupDetails(group, groupDraft, actor);
    setEditingGroupMeta(false);
    pushToast({
      title: 'Đã cập nhật thông tin nhóm',
      description: 'Dấu vết thay đổi đã được lưu.',
      tone: 'success',
    });
  };

  const handleRemoveGroup = () => {
    if (!user || !resolvedGroupId) return;
    const owner = Boolean(isOwner);
    const name = group?.name || 'nhóm này';
    setConfirmState({
      title: owner ? 'Xóa nhóm này?' : 'Rời khỏi nhóm này?',
      description: owner
        ? `Nhóm "${name}" sẽ bị xóa khỏi danh sách của bạn. Hành động này không thể hoàn tác.`
        : `Bạn sẽ rời khỏi nhóm "${name}" và không còn thấy nhóm này trong danh sách.`,
      confirmLabel: owner ? 'Xóa nhóm' : 'Rời nhóm',
      onConfirm: async () => {
        await removeGroupFromMyList(user.uid, resolvedGroupId, owner);
        pushToast({
          title: owner ? 'Đã xóa nhóm' : 'Đã rời nhóm',
          tone: 'info',
        });
        onSelectGroup(null);
        setGroupView('list');
        setConfirmState(null);
      },
    });
  };

  const handleDeleteListGroup = (m: UserMembership) => {
    if (!user) return;
    const owner = m.role === 'owner';
    setConfirmState({
      title: owner ? 'Xóa nhóm này?' : 'Rời khỏi nhóm này?',
      description: owner
        ? `Nhóm "${m.groupName}" sẽ bị xóa khỏi danh sách của bạn. Hành động này không thể hoàn tác.`
        : `Bạn sẽ rời khỏi nhóm "${m.groupName}" và không còn thấy nhóm này trong danh sách.`,
      confirmLabel: owner ? 'Xóa nhóm' : 'Rời nhóm',
      onConfirm: async () => {
        await removeGroupFromMyList(user.uid, m.groupId, owner);
        if (m.groupId === resolvedGroupId) {
          onSelectGroup(null);
        }
        pushToast({
          title: owner ? `Đã xóa "${m.groupName}"` : `Đã rời "${m.groupName}"`,
          tone: 'info',
        });
        setConfirmState(null);
      },
    });
  };

  const openQuickEditListGroup = (m: UserMembership) => {
    setEditingListGroup(m);
    setListGroupDraft({ name: m.groupName, category: m.category });
  };

  const saveQuickListGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListGroup || !listGroupDraft.name.trim()) return;
    setSavingListGroup(true);
    try {
      await updateGroupMetaQuick(
        editingListGroup.groupId,
        { name: editingListGroup.groupName, category: editingListGroup.category },
        listGroupDraft,
        actor
      );
      setEditingListGroup(null);
      pushToast({ title: 'Đã cập nhật nhóm', tone: 'success' });
    } finally {
      setSavingListGroup(false);
    }
  };

  const handleDeleteExpenseDirect = (exp: Expense) => {
    if (!group) return;
    setConfirmState({
      title: requiresApproval ? 'Gửi đề xuất xóa khoản chi?' : 'Xóa khoản chi này?',
      description: requiresApproval
        ? `Đề xuất xóa "${exp.title}" (${formatVND(exp.amount)}) sẽ được gửi chờ Trưởng nhóm duyệt.`
        : `Khoản chi "${exp.title}" (${formatVND(exp.amount)}) sẽ bị xóa và số dư nhóm sẽ tự động tính lại.`,
      confirmLabel: requiresApproval ? 'Gửi duyệt xóa' : 'Xóa khoản chi',
      onConfirm: async () => {
        if (requiresApproval) {
          await submitPendingGroupChange({
            groupId: group.id,
            changeType: 'expense_delete',
            shareToken: isGuestMode ? guestAccess?.tokenId || '' : '',
            proposerUid: isGuestMode ? '' : actor.uid,
            proposerName: actor.name,
            targetExpenseId: exp.id,
            summary: `Xóa khoản chi "${exp.title}" (${formatVND(exp.amount)})`,
            payload: { title: exp.title, amount: exp.amount },
          });
          pushToast({
            title: 'Đã gửi đề xuất xóa chờ trưởng nhóm duyệt',
            description: exp.title,
            tone: 'info',
          });
        } else {
          await deleteExpense(group.id, totalExpenseAmount, exp, actor);
          pushToast({ title: `Đã xóa "${exp.title}"`, tone: 'info' });
        }
        setConfirmState(null);
      },
    });
  };

  const formatShortDate = (ts?: { toDate: () => Date }) => {
    if (!ts) return 'Vừa xong';
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    }).format(ts.toDate());
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-15 px-4 flex items-center justify-between border-b border-rose-100/90 dark:border-[#2A2236] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <CuteBrandMark size="sm" />
          <span className="text-base font-display font-extrabold tracking-tight text-[#2D2235] dark:text-[#FFF8FB] truncate">
            ChiaNhanh
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateGroup(true)}
          className="h-8 px-3 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.97] text-white text-xs font-display font-bold inline-flex items-center gap-1 shadow-xs transition-all whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Nhóm mới
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {/* Personal Running Debt Ledger Entry */}
        <div className="pb-2.5 mb-2.5 border-b border-rose-100/90 dark:border-[#2A2236]">
          <div className="px-2 py-1 text-[11px] font-display font-bold text-[#8C7B9B] dark:text-[#8E7EA0]">
            Cá nhân
          </div>
          <button
            type="button"
            onClick={() => setWorkspaceMode('personal')}
            className={`w-full text-left px-3 py-2.5 rounded-2xl transition-all flex items-center justify-between gap-2 ${
              isPersonalMode
                ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-950 dark:text-rose-50 ring-1 ring-rose-200 dark:ring-rose-500/40'
                : 'text-[#4C3D58] dark:text-[#D9CCE6] hover:bg-rose-50/60 dark:hover:bg-[#2A2236]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  isPersonalMode
                    ? 'bg-rose-500 text-white'
                    : 'bg-rose-100/80 dark:bg-rose-500/20 text-rose-500 dark:text-rose-300'
                }`}
              >
                <BookOpen className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-display font-bold truncate">Sổ nợ cá nhân</div>
                <div
                  className={`text-[11px] truncate mt-0.5 font-mono ${
                    isPersonalMode
                      ? 'text-rose-600 dark:text-rose-300'
                      : 'text-[#8C7B9B] dark:text-[#9A8AAC]'
                  }`}
                >
                  {openPersonalCount > 0
                    ? openPersonalTotal > 0
                      ? `${openPersonalCount} sổ · Thu ${formatShortK(openPersonalTotal)}`
                      : `${openPersonalCount} sổ đang theo dõi`
                    : 'Ghi nhanh +/- theo ngày'}
                </div>
              </div>
            </div>
            {openPersonalCount > 0 && (
              <span className="text-[11px] font-mono font-bold text-rose-600 dark:text-rose-300 shrink-0">
                {openPersonalCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setWorkspaceMode('group');
            setGroupView('list');
          }}
          className={`w-full text-left px-2 py-1.5 rounded-xl text-[11px] font-display font-bold flex items-center justify-between transition-colors ${
            showGroupList
              ? 'text-rose-600 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-500/10'
              : 'text-[#8C7B9B] dark:text-[#8E7EA0] hover:text-rose-600 dark:hover:text-rose-300'
          }`}
        >
          <span>Danh sách nhóm ({memberships.length})</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>

        {loadingMemberships ? (
          <ListLoadingSkeleton variant="sidebar" count={4} />
        ) : memberships.length === 0 ? (
          <div className="px-2 py-4 text-xs text-[#847292] dark:text-[#A495B5]">
            Chưa có nhóm nào.
          </div>
        ) : (
          memberships.map((m) => {
            const active = !isPersonalMode && !isSettingsMode && !showGroupList && m.groupId === resolvedGroupId;
            return (
              <button
                key={m.groupId}
                type="button"
                onClick={() => {
                  setWorkspaceMode('group');
                  onSelectGroup(m.groupId);
                  setGroupView('detail');
                }}
                className={`w-full text-left px-3 py-2.5 rounded-2xl transition-all ${
                  active
                    ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-950 dark:text-rose-50 ring-1 ring-rose-200 dark:ring-rose-500/40'
                    : 'text-[#4C3D58] dark:text-[#D9CCE6] hover:bg-rose-50/60 dark:hover:bg-[#2A2236]'
                }`}
              >
                <div className="text-sm font-display font-bold truncate">{m.groupName}</div>
                <div
                  className={`text-[11px] truncate mt-0.5 ${
                    active
                      ? 'text-rose-600 dark:text-rose-300'
                      : 'text-[#8C7B9B] dark:text-[#9A8AAC]'
                  }`}
                >
                  {GROUP_CATEGORY_LABELS[m.category]} · {ROLE_LABELS[m.role]}
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Unified Settings & Account Footer */}
      <div className="p-3 border-t border-rose-100/90 dark:border-[#2A2236] shrink-0">
        <button
          type="button"
          onClick={() => setWorkspaceMode('settings')}
          className={`w-full px-3 py-2.5 rounded-2xl flex items-center gap-2.5 text-left transition-all cursor-pointer ${
            isSettingsMode
              ? 'bg-teal-50 dark:bg-teal-500/15 text-teal-900 dark:text-teal-100 ring-1 ring-teal-200 dark:ring-teal-500/40'
              : 'text-[#4C3D58] dark:text-[#D9CCE6] hover:bg-rose-50/70 dark:hover:bg-[#2A2236]'
          }`}
        >
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isSettingsMode
                ? 'bg-teal-500 text-white'
                : 'bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-300'
            }`}
          >
            <Settings className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-display font-bold truncate">Cài đặt</div>
            <div className="text-[11px] text-[#8C7B9B] dark:text-[#9A8AAC] truncate">
              {profile?.displayName || user?.displayName || user?.email || 'Tài khoản & ứng dụng'}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#9A89A8] shrink-0" />
        </button>
      </div>
    </div>
  );

  const guestRoleLabel =
    guestAccess?.mode === 'edit'
      ? 'Chỉnh sửa · Không cần đăng nhập (Chờ duyệt)'
      : guestAccess?.mode === 'track'
      ? 'Theo dõi (Không cần đăng nhập)'
      : 'Chỉ xem (Không cần đăng nhập)';

  const slipCreditor = useMemo(() => {
    if (!resolvedSlipSource) return undefined;
    const creditorId =
      resolvedSlipSource.kind === 'direct'
        ? resolvedSlipSource.debt.creditorMemberId
        : resolvedSlipSource.transfer.toMemberId;
    return members.find((m) => m.id === creditorId);
  }, [resolvedSlipSource, members]);

  const slipCreditorId = resolvedSlipSource
    ? resolvedSlipSource.kind === 'direct'
      ? resolvedSlipSource.debt.creditorMemberId
      : resolvedSlipSource.transfer.toMemberId
    : '';

  return (
    <div className="min-h-dvh text-[#2D2235] dark:text-[#FFF8FB] flex">
      {/* Desktop Sidebar (Authenticated users only) */}
      {!isGuestMode && (
        <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 bg-white/95 dark:bg-[#201A29]/95 backdrop-blur-md border-r border-rose-100/90 dark:border-[#2A2236] z-30">
          {renderSidebarContent()}
        </aside>
      )}

      {/* Main Content Area */}
      <div className={`flex-1 ${isGuestMode ? '' : 'lg:pl-68'} flex flex-col min-w-0`}>
        {/* Compact Sticky Top Bar */}
        <header className="sticky top-0 z-20 h-14 bg-[#FFF9F5]/88 dark:bg-[#16121C]/88 backdrop-blur-md border-b border-rose-100/90 dark:border-[#2A2236] px-3 sm:px-6 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {isGuestMode ? (
              <button
                type="button"
                onClick={onExitGuest}
                className="inline-flex items-center gap-2 text-sm font-display font-extrabold tracking-tight text-[#2D2235] dark:text-[#FFF8FB] hover:opacity-80 whitespace-nowrap shrink-0 pr-1"
              >
                <CuteBrandMark size="sm" />
                <span className="hidden xs:inline">ChiaNhanh</span>
              </button>
            ) : !isPersonalMode && !isSettingsMode && !showGroupList ? (
              <button
                type="button"
                onClick={() => setGroupView('list')}
                aria-label="Quay lại danh sách nhóm"
                className="min-h-[40px] min-w-[40px] -ml-1.5 flex items-center justify-center rounded-xl text-[#564664] dark:text-[#D9CCE6] hover:bg-rose-50 dark:hover:bg-[#2A2236] transition-colors shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <span className="lg:hidden shrink-0">
                <CuteBrandMark size="sm" />
              </span>
            )}

            <div className="min-w-0 flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                {isSettingsMode
                  ? 'Cài đặt'
                  : isPersonalMode
                  ? 'Sổ cá nhân'
                  : showGroupList
                  ? 'Nhóm của bạn'
                  : group
                  ? group.name
                  : 'Nhóm'}
              </h1>
              {!isPersonalMode && !isSettingsMode && !showGroupList && isGuestMode && (
                <span className="hidden md:inline text-xs text-[#8C7B9B] whitespace-nowrap shrink-0">
                  · {guestRoleLabel}
                </span>
              )}
              {!isPersonalMode && !isSettingsMode && !showGroupList && !isGuestMode && myMember && (
                <span className="hidden lg:inline text-xs text-[#8C7B9B] whitespace-nowrap shrink-0">
                  · {ROLE_LABELS[myMember.role]}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Guest Mode quick theme switch */}
            {isGuestMode && (
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Đổi chế độ sáng tối"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {theme === 'light' ? <Moon className="w-4.5 h-4.5" /> : <Sun className="w-4.5 h-4.5" />}
              </button>
            )}

            {/* Notification Bell Popover (only inside group detail) */}
            {!showGroupList && !isPersonalMode && !isSettingsMode && group && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifPopoverOpen((v) => !v);
                    if (!notifPopoverOpen && unreadCount > 0) {
                      markAllNotificationsRead();
                    }
                  }}
                  aria-label="Thông báo thay đổi tức thì"
                  className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6A5978] dark:text-[#C5B7D6] hover:bg-rose-50/80 dark:hover:bg-[#2A2236] transition-colors cursor-pointer"
                >
                  <Bell className="w-4.5 h-4.5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifPopoverOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setNotifPopoverOpen(false)}
                    />
                    <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#342942] shadow-2xl z-40 overflow-hidden">
                      <div className="px-4 py-3 border-b border-rose-100/90 dark:border-[#2A2236] flex items-center justify-between gap-2">
                        <span className="text-xs font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                          Thông báo trực tiếp
                        </span>
                        {(typeof window !== 'undefined' &&
                          Boolean(window.ChiaNhanhAndroid?.requestNotificationPermission)) ||
                        typeof Notification !== 'undefined' ? (
                          <button
                            type="button"
                            onClick={toggleBrowserAlerts}
                            className="text-[11px] font-semibold text-rose-500 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            {browserAlertsEnabled ? 'Tắt thông báo' : 'Bật thông báo'}
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                            Đang bật trong app
                          </span>
                        )}
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-rose-100/70 dark:divide-[#2A2236]">
                        {notifications.length === 0 ? (
                          <div className="p-5 text-center text-xs text-[#7D6B8B] dark:text-[#B4A3C8] leading-relaxed">
                            Chưa có thông báo mới trong phiên này. Mọi thay đổi dữ liệu sẽ hiện tức thì tại đây.
                          </div>
                        ) : (
                          notifications.map((n) => (
                            <div key={n.id} className="px-4 py-3 text-xs space-y-1">
                              <div className="text-[#2D2235] dark:text-[#F2EBF8] leading-snug">
                                {n.summary}
                              </div>
                              <div className="text-[11px] font-mono text-[#9A89A8] dark:text-[#8E7EA3]">
                                {new Intl.DateTimeFormat('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }).format(new Date(n.createdAtMs))}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {isGuestMode && (
              <button
                type="button"
                disabled={signingIn}
                onClick={signInWithGoogle}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50"
              >
                {signingIn ? 'Đang mở...' : 'Đăng nhập'}
              </button>
            )}

            {/* Personal Mode vs Group List vs Group Detail actions (desktop CTA only where Dock handles mobile) */}
            {isSettingsMode ? null : isPersonalMode ? (
              <button
                type="button"
                onClick={() => setNewPersonalSignal((n) => n + 1)}
                className="hidden lg:inline-flex h-10 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.97] text-white text-xs font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)] items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm sổ</span>
              </button>
            ) : showGroupList ? (
              <button
                type="button"
                onClick={() => setShowCreateGroup(true)}
                className="hidden lg:inline-flex h-10 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.97] text-white text-xs font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)] items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo nhóm</span>
              </button>
            ) : (
              <>
                {group && myPermissions.canCreateShareLink && (
                  <button
                    type="button"
                    onClick={() => setShowShareModal(true)}
                    className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-2xl border border-rose-200/80 dark:border-[#342942] bg-white dark:bg-[#221B2D] text-[#564664] dark:text-[#FFF8FB] hover:bg-rose-50 dark:hover:bg-[#332842] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Link2 className="w-4 h-4 text-violet-500 dark:text-violet-400" />
                    <span className="hidden md:inline">Gửi link</span>
                  </button>
                )}

                {group && myPermissions.canAddExpense && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExpense(null);
                      setShowExpenseForm(true);
                    }}
                    className="hidden lg:inline-flex h-10 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.97] text-white text-xs font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)] items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Thêm chi</span>
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {/* Group Sub-Navigation Tabs (only in Group Detail view) */}
        {!isPersonalMode && !isSettingsMode && !showGroupList && group && !accessDenied && (
          <div className="bg-white/85 dark:bg-[#201A29]/85 backdrop-blur-sm border-b border-rose-100/90 dark:border-[#2A2236] px-3 sm:px-6">
            <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
              <div className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar">
                {(
                  [
                    ['overview', 'Tổng quan'],
                    [
                      'debts',
                      transfers.length > 0
                        ? `Tổng kết (${transfers.length})`
                        : 'Tổng kết',
                    ],
                    ['transactions', `Giao dịch (${expenses.length + settlements.length})`],
                    ['fund', 'Quỹ & Định kỳ'],
                    ['analytics', 'Thống kê'],
                    ['members', `Thành viên (${members.length})`],
                    ['activity', 'Hoạt động'],
                    ['settings', 'Cài đặt'],
                  ] as [WorkspaceTab, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`py-3 sm:py-3.5 text-xs sm:text-sm font-display font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      tab === key
                        ? 'border-rose-500 text-rose-600 dark:text-rose-300'
                        : 'border-transparent text-[#564664] dark:text-[#A495B5] hover:text-[#2D2235] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {isOwner && (
                <button
                  type="button"
                  onClick={openEditGroupMeta}
                  className="hidden lg:inline-flex text-xs font-semibold text-[#847292] hover:text-rose-600 dark:hover:text-rose-300 items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Sửa nhóm
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Viewport Container */}
        <main className="flex-1 px-4 sm:px-6 py-4 sm:py-5 pb-28 lg:pb-10">
          <div className="max-w-5xl mx-auto">
            {isSettingsMode ? (
              <AppSettingsPanel
                profile={profile}
                userEmail={user?.email}
                userDisplayName={user?.displayName}
                theme={theme}
                onToggleTheme={toggleTheme}
                browserAlertsEnabled={browserAlertsEnabled}
                onToggleBrowserAlerts={toggleBrowserAlerts}
                onOpenBankSettings={() => setShowBankSettings(true)}
                onLogout={logout}
              />
            ) : isPersonalMode ? (
              <PersonalDebtsWorkspace
                openNewLedgerSignal={newPersonalSignal}
                onSwitchToGroups={() => {
                  setWorkspaceMode('group');
                  setGroupView('list');
                }}
                onOpenSettings={() => {
                  setWorkspaceMode('settings');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                groupCount={memberships.length}
              />
            ) : showGroupList ? (
              /* DEDICATED GROUPS LIST VIEW (Swipe left on any group to Edit / Delete) */
              <div className="space-y-4">
                {/* Search + Category Filter Funnel */}
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-[#8C7B9B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={groupSearch}
                      onChange={(e) => setGroupSearch(e.target.value)}
                      placeholder="Tìm tên nhóm..."
                      className="w-full h-11 pl-10 pr-8 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
                    />
                    {groupSearch && (
                      <button
                        type="button"
                        onClick={() => setGroupSearch('')}
                        aria-label="Xóa tìm kiếm"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#8C7B9B]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="relative shrink-0" ref={groupFilterRef}>
                    <button
                      type="button"
                      onClick={() => setGroupFilterOpen((v) => !v)}
                      aria-label="Lọc theo loại nhóm"
                      className={`h-11 px-3.5 rounded-2xl border cute-card inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                        groupCategoryFilter !== 'all' || groupFilterOpen
                          ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-500/60 text-rose-600 dark:text-rose-300'
                          : 'bg-white dark:bg-[#201A29] border-rose-100/90 dark:border-[#332842] text-[#564664] dark:text-[#C5B7D6]'
                      }`}
                    >
                      <Filter className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline">
                        {groupCategoryFilter === 'all'
                          ? 'Tất cả'
                          : GROUP_CATEGORY_LABELS[groupCategoryFilter]}
                      </span>
                    </button>

                    {groupFilterOpen && (
                      <div className="absolute right-0 mt-2 w-44 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-xl p-1.5 z-30">
                        {(
                          [
                            ['all', 'Tất cả'],
                            ['an_uong', GROUP_CATEGORY_LABELS.an_uong],
                            ['du_lich', GROUP_CATEGORY_LABELS.du_lich],
                            ['vui_choi', GROUP_CATEGORY_LABELS.vui_choi],
                            ['khac', GROUP_CATEGORY_LABELS.khac],
                          ] as ['all' | GroupCategory, string][]
                        ).map(([key, label]) => {
                          const active = groupCategoryFilter === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => {
                                setGroupCategoryFilter(key);
                                setGroupFilterOpen(false);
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
                              <span className="truncate">{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Compact 2-Column Group Summary */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3 sm:p-3.5">
                    <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
                      Tổng nhóm
                    </div>
                    <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#2D2235] dark:text-[#FFF8FB] mt-0.5">
                      {memberships.length}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3 sm:p-3.5">
                    <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
                      Bạn quản lý
                    </div>
                    <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-rose-500 dark:text-rose-400 mt-0.5">
                      {ownedGroupCount}
                    </div>
                  </div>
                </div>

                {/* Groups Swipeable List */}
                {loadingMemberships ? (
                  <ListLoadingSkeleton variant="groups" count={4} />
                ) : memberships.length === 0 ? (
                  <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-7 text-center space-y-3 max-w-md mx-auto">
                    <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-300 flex items-center justify-center">
                      <Receipt className="w-6 h-6" />
                    </div>
                    <div className="text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                      Chưa có nhóm nào
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCreateGroup(true)}
                      className="hidden lg:inline-flex h-10 px-5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Tạo nhóm mới
                    </button>
                  </div>
                ) : filteredMemberships.length === 0 ? (
                  <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-6 text-center text-xs text-[#564664] dark:text-[#A495B5]">
                    Không tìm thấy nhóm phù hợp.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredMemberships.map((m, idx) => {
                      const canEditThisGroup = m.role === 'owner';
                      const actions: SwipeAction[] = [
                        ...(canEditThisGroup
                          ? [
                              {
                                id: 'edit',
                                label: 'Sửa',
                                icon: Pencil,
                                tone: 'amber' as const,
                                onClick: () => openQuickEditListGroup(m),
                              },
                            ]
                          : []),
                        {
                          id: 'delete',
                          label: canEditThisGroup ? 'Xóa' : 'Rời',
                          icon: Trash2,
                          tone: 'rose',
                          onClick: () => handleDeleteListGroup(m),
                        },
                      ];

                      return (
                        <div
                          key={m.groupId}
                          style={{ animationDelay: `${Math.min(idx, 6) * 35}ms` }}
                          className="list-item-enter"
                        >
                          <SwipeableListItem
                            variant="card"
                            selected={m.groupId === resolvedGroupId}
                            actions={actions}
                            onClick={() => {
                              onSelectGroup(m.groupId);
                              setGroupView('detail');
                              setTab('overview');
                            }}
                            contentClassName="px-4 py-3.5"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-display font-extrabold shrink-0 ${getPastelAvatarClass(
                                    m.groupName
                                  )}`}
                                >
                                  {getAvatarInitials(m.groupName)}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-display text-sm font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                                    {m.groupName}
                                  </div>
                                  <div className="text-[11px] text-[#8C7B9B] dark:text-[#A495B5] truncate mt-0.5">
                                    {GROUP_CATEGORY_LABELS[m.category]} · {ROLE_LABELS[m.role]}
                                  </div>
                                </div>
                              </div>

                              <ChevronRight className="w-4 h-4 text-[#8C7B9B] shrink-0" />
                            </div>
                          </SwipeableListItem>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : !loadingMemberships && !resolvedGroupId ? (
              <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-7 text-center space-y-3 max-w-md mx-auto mt-6">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-300 flex items-center justify-center">
                  <Receipt className="w-6 h-6" />
                </div>
                <div className="text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                  Chưa có nhóm nào
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateGroup(true)}
                  className="hidden lg:inline-flex h-10 px-5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Tạo nhóm mới
                </button>
              </div>
            ) : loadingGroup && (!group || group.id !== resolvedGroupId) ? (
              <ListLoadingSkeleton variant="group-detail" />
            ) : accessDenied || !group ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4 max-w-md mx-auto mt-8">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {isGuestMode
                    ? 'Đường dẫn chia sẻ đã bị tắt hoặc không còn hiệu lực'
                    : 'Không thể truy cập nhóm này'}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {isGuestMode
                    ? 'Người tạo nhóm đã thu hồi quyền xem/theo dõi của đường dẫn này. Vui lòng liên hệ người tạo để nhận link mới.'
                    : 'Nhóm đã bị xóa hoặc quyền thành viên của bạn vừa được thu hồi bởi người tạo.'}
                </p>
                <button
                  type="button"
                  onClick={isGuestMode ? onExitGuest : handleRemoveGroup}
                  className="h-11 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                >
                  {isGuestMode ? 'Về trang chủ ChiaNhanh' : 'Xóa khỏi danh sách của tôi'}
                </button>
              </div>
            ) : (
              /* Active Group Views */
              <div className="space-y-6">
                {/* Inline Group Metadata Editor (Owner only) */}
                {editingGroupMeta && isOwner && (
                  <form
                    onSubmit={saveGroupMeta}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Chỉnh sửa thông tin nhóm
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingGroupMeta(false)}
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        value={groupDraft.name}
                        onChange={(e) => setGroupDraft((d) => ({ ...d, name: e.target.value }))}
                        placeholder="Tên nhóm"
                        className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                      />
                      <select
                        value={groupDraft.category}
                        onChange={(e) =>
                          setGroupDraft((d) => ({ ...d, category: e.target.value as GroupCategory }))
                        }
                        className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                      >
                        {(['an_uong', 'du_lich', 'vui_choi', 'khac'] as GroupCategory[]).map((c) => (
                          <option key={c} value={c}>
                            {GROUP_CATEGORY_LABELS[c]}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={groupDraft.description}
                        onChange={(e) => setGroupDraft((d) => ({ ...d, description: e.target.value }))}
                        placeholder="Mô tả ngắn"
                        className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={handleRemoveGroup}
                        className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Xóa nhóm này
                      </button>
                      <button
                        type="submit"
                        className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        Lưu thay đổi
                      </button>
                    </div>
                  </form>
                )}

                <PendingApprovalsBanner
                  group={group}
                  pendingList={pendingApprovalList}
                  expenses={expenses}
                  totalExpenseAmount={totalExpenseAmount}
                  isOwner={Boolean(isOwner)}
                  actor={actor}
                />

                {/* TAB 1: EXECUTIVE OVERVIEW */}
                {tab === 'overview' && (
                  <div className="space-y-5">
                    {/* Compact 1-Line Group Context */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-[#564664] dark:text-[#A495B5] truncate">
                        <span className="font-semibold text-[#2D2235] dark:text-[#FFF8FB]">
                          {GROUP_CATEGORY_LABELS[group.category]}
                        </span>
                        <span> · {group.ownerName}</span>
                        {group.description ? <span> · {group.description}</span> : null}
                      </div>
                      {isOwner && !editingGroupMeta && (
                        <button
                          type="button"
                          onClick={openEditGroupMeta}
                          className="lg:hidden text-xs font-semibold text-rose-600 dark:text-rose-300 whitespace-nowrap shrink-0"
                        >
                          Sửa
                        </button>
                      )}
                    </div>

                    {/* 2x2 / 4-Column Compact KPI Grid */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                      <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3 sm:p-4">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
                            Tổng chi
                          </span>
                          <Wallet className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        </div>
                        <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-[#2D2235] dark:text-[#FFF8FB] truncate mt-1">
                          {formatVND(totalExpenseAmount)}
                        </div>
                        <div className="text-[11px] text-[#8C7B9B] mt-0.5 truncate">
                          {expenses.length} khoản
                        </div>
                      </div>

                      <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3 sm:p-4">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
                            Mỗi người
                          </span>
                          <Users className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                        </div>
                        <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-[#2D2235] dark:text-[#FFF8FB] truncate mt-1">
                          {formatVND(perPersonAverage)}
                        </div>
                        <div className="text-[11px] text-[#8C7B9B] mt-0.5 truncate">
                          {members.length} thành viên
                        </div>
                      </div>

                      <div className="rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3 sm:p-4">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
                            Đóng thêm
                          </span>
                          <QrCode className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        </div>
                        <div
                          className={`text-base sm:text-xl font-bold font-mono tabular-nums truncate mt-1 ${
                            totalUnsettledAmount > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-teal-600 dark:text-teal-400'
                          }`}
                        >
                          {totalUnsettledAmount > 0 ? formatVND(totalUnsettledAmount) : '0 ₫'}
                        </div>
                        <div className="text-[11px] text-[#8C7B9B] mt-0.5 truncate">
                          {oweMemberCount > 0 ? `${oweMemberCount} người thiếu` : 'Cân bằng'}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setTab('debts')}
                        className="text-left rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] hover:border-teal-300 dark:hover:border-teal-500/60 cute-card p-3 sm:p-4 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
                            Hoàn lại
                          </span>
                          <Scale className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                        </div>
                        <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 truncate mt-1">
                          {formatVND(totalUnsettledAmount)}
                        </div>
                        <div className="text-[11px] text-[#8C7B9B] mt-0.5 flex items-center justify-between gap-1">
                          <span className="truncate">
                            {refundMemberCount > 0 ? `${refundMemberCount} người thừa` : 'Tổng kết'}
                          </span>
                          <ChevronRight className="w-3 h-3 shrink-0" />
                        </div>
                      </button>
                    </div>

                    {/* Spending Distribution Bar by Category */}
                    {categoryBreakdown.length > 0 && (
                      <section className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-xs font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                            Cơ cấu chi tiêu
                          </h2>
                          <span className="text-[11px] font-mono text-[#8C7B9B] whitespace-nowrap shrink-0">
                            {categoryBreakdown.length} mục
                          </span>
                        </div>

                        <div className="h-2 w-full rounded-full bg-rose-50 dark:bg-[#2A2236] overflow-hidden flex gap-0.5">
                          {categoryBreakdown.map((item) => (
                            <div
                              key={item.category}
                              style={{ width: `${Math.max(item.pct, 2)}%` }}
                              className={`h-full first:rounded-l-full last:rounded-r-full ${CATEGORY_BAR_COLORS[item.category]}`}
                              title={`${item.label}: ${formatVND(item.amount)} (${item.pct}%)`}
                            />
                          ))}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                          {categoryBreakdown.map((item) => (
                            <div key={item.category} className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[11px] text-[#564664] dark:text-[#C5B7D6]">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${CATEGORY_BAR_COLORS[item.category]}`}
                                />
                                <span className="truncate font-medium">{item.label}</span>
                              </div>
                              <div className="text-xs font-mono tabular-nums text-[#2D2235] dark:text-[#FFF8FB] font-bold mt-0.5 pl-3.5 truncate">
                                {formatCompactVND(item.amount)}{' '}
                                <span className="text-[#8C7B9B] font-normal">{item.pct}%</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Group Reimbursement List (Swipe left for QR / Đã hoàn) */}
                    <section className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                          Hoàn tiền ({transfers.length})
                        </h2>
                        {transfers.length > 0 && (
                          <span className="text-[11px] text-[#8C7B9B] whitespace-nowrap shrink-0">
                            Kéo trái để thao tác
                          </span>
                        )}
                      </div>

                      {transfers.length === 0 ? (
                        <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card px-4 py-3.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CheckCircle2 className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span className="text-xs font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                              {expenses.length === 0 ? 'Chưa có khoản chi nào' : 'Cả nhóm đã cân bằng'}
                            </span>
                          </div>
                          {myPermissions.canAddExpense && expenses.length === 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingExpense(null);
                                setShowExpenseForm(true);
                              }}
                              className="hidden lg:inline-flex h-9 px-3.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold items-center whitespace-nowrap shrink-0"
                            >
                              + Thêm chi
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="divide-y divide-rose-100/80 dark:divide-[#2A2236] rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden">
                          {transfers.map((tr) => {
                            const actions: SwipeAction[] = [
                              {
                                id: 'qr',
                                label: 'Phiếu QR',
                                icon: QrCode,
                                tone: 'slate',
                                onClick: () => setDebtSlipSource({ kind: 'split', transfer: tr }),
                              },
                              ...(myPermissions.canSettleDebt
                                ? [
                                    {
                                      id: 'settle',
                                      label: 'Đã hoàn',
                                      icon: CheckCircle2,
                                      tone: 'teal' as const,
                                      onClick: () => handleQuickSettle(tr),
                                    },
                                  ]
                                : []),
                            ];
                            return (
                              <SwipeableListItem
                                key={`${tr.fromMemberId}_${tr.toMemberId}`}
                                variant="row"
                                actions={actions}
                                onClick={() => setDebtSlipSource({ kind: 'split', transfer: tr })}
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

                    {/* Member Balances Summary & Recent Expenses Split */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {/* Balances */}
                      <section className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                            Tổng kết thành viên
                          </h2>
                          <button
                            type="button"
                            onClick={() => setTab('debts')}
                            className="text-xs font-display font-bold text-rose-600 dark:text-rose-300 hover:underline whitespace-nowrap shrink-0"
                          >
                            Chi tiết
                          </button>
                        </div>
                        <div className="divide-y divide-rose-100/80 dark:divide-[#2A2236] rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden">
                          {balances.map((b) => (
                            <div
                              key={b.memberId}
                              className="px-4 py-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                                  {b.memberName}
                                </div>
                                <div className="text-[11px] font-mono tabular-nums text-[#8C7B9B] truncate mt-0.5">
                                  Chi {formatCompactVND(b.totalPaid)} · Mất {formatCompactVND(b.totalShare)}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div
                                  className={`text-sm font-mono font-bold tabular-nums whitespace-nowrap ${
                                    b.netBalance > 1
                                      ? 'text-teal-600 dark:text-teal-400'
                                      : b.netBalance < -1
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-[#8C7B9B]'
                                  }`}
                                >
                                  {b.netBalance > 1
                                    ? `+${formatVND(b.netBalance)}`
                                    : b.netBalance < -1
                                    ? formatVND(b.netBalance)
                                    : '0 ₫'}
                                </div>
                                <div className="text-[10px] text-[#8C7B9B] whitespace-nowrap">
                                  {b.netBalance > 1
                                    ? 'Được hoàn'
                                    : b.netBalance < -1
                                    ? 'Đóng thêm'
                                    : 'Cân bằng'}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>

                      {/* Recent Expenses (Swipe left to Edit / Delete) */}
                      <section className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                            Khoản chi gần đây
                          </h2>
                          <button
                            type="button"
                            onClick={() => setTab('transactions')}
                            className="text-xs font-display font-bold text-rose-600 dark:text-rose-300 hover:underline whitespace-nowrap shrink-0"
                          >
                            Tất cả
                          </button>
                        </div>

                        {expenses.length === 0 ? (
                          <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-5 text-center text-xs text-[#564664] dark:text-[#A495B5]">
                            Chưa có khoản chi nào.
                          </div>
                        ) : (
                          <div className="divide-y divide-rose-100/80 dark:divide-[#2A2236] rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden">
                            {expenses.slice(0, 5).map((exp) => {
                              const actions: SwipeAction[] = [
                                ...(myPermissions.canEditExpense
                                  ? [
                                      {
                                        id: 'edit',
                                        label: 'Sửa',
                                        icon: Pencil,
                                        tone: 'amber' as const,
                                        onClick: () => {
                                          setEditingExpense(exp);
                                          setShowExpenseForm(true);
                                        },
                                      },
                                    ]
                                  : []),
                                ...(myPermissions.canDeleteExpense
                                  ? [
                                      {
                                        id: 'delete',
                                        label: 'Xóa',
                                        icon: Trash2,
                                        tone: 'rose' as const,
                                        onClick: () => handleDeleteExpenseDirect(exp),
                                      },
                                    ]
                                  : []),
                              ];
                              return (
                                <SwipeableListItem
                                  key={exp.id}
                                  variant="row"
                                  actions={actions}
                                  onClick={() => setSelectedExpense(exp)}
                                  contentClassName="px-4 py-3"
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                                        {exp.title}
                                      </div>
                                      <div className="text-[11px] text-[#8C7B9B] dark:text-[#A495B5] truncate mt-0.5">
                                        {exp.paidByName} · {exp.splitType === 'equal' ? 'Chia đều' : 'Theo %'}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <span className="text-sm font-mono font-bold tabular-nums text-[#2D2235] dark:text-[#FFF8FB] whitespace-nowrap">
                                        {formatVND(exp.amount)}
                                      </span>
                                      <ChevronRight className="w-4 h-4 text-[#8C7B9B]" />
                                    </div>
                                  </div>
                                </SwipeableListItem>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    </div>
                  </div>
                )}

                {/* TAB 2: GROUP COST SUMMARY & REIMBURSEMENT */}
                {tab === 'debts' && (
                  <DebtsPanel
                    group={group}
                    expenses={expenses}
                    balances={balances}
                    splitTransfers={transfers}
                    totalExpenseAmount={totalExpenseAmount}
                    perPersonAverage={perPersonAverage}
                    canAddExpense={myPermissions.canAddExpense}
                    canSettleDebt={myPermissions.canSettleDebt}
                    onOpenNewExpense={() => {
                      setEditingExpense(null);
                      setShowExpenseForm(true);
                    }}
                    onOpenSplitDebtSlip={(transfer) => setDebtSlipSource({ kind: 'split', transfer })}
                    onQuickSettleTransfer={handleQuickSettle}
                  />
                )}

                {/* TAB 3: DETAILED TRANSACTION HISTORY (Swipe left for Edit / Delete) */}
                {tab === 'transactions' && (
                  <div className="space-y-4">
                    {/* Search + Filter Funnel */}
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <Search className="w-4 h-4 text-[#8C7B9B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={txSearch}
                          onChange={(e) => setTxSearch(e.target.value)}
                          placeholder="Tìm khoản chi, người trả..."
                          className="w-full h-11 pl-10 pr-8 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
                        />
                        {txSearch && (
                          <button
                            type="button"
                            onClick={() => setTxSearch('')}
                            aria-label="Xóa tìm kiếm"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#8C7B9B]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="relative shrink-0" ref={txFilterRef}>
                        <button
                          type="button"
                          onClick={() => setTxFilterOpen((v) => !v)}
                          aria-label="Lọc giao dịch"
                          className={`h-11 px-3.5 rounded-2xl border cute-card inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
                            txFilter !== 'all' || txFilterOpen
                              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-500/60 text-rose-600 dark:text-rose-300'
                              : 'bg-white dark:bg-[#201A29] border-rose-100/90 dark:border-[#332842] text-[#564664] dark:text-[#C5B7D6]'
                          }`}
                        >
                          <Filter className="w-4 h-4 shrink-0" />
                          <span className="hidden sm:inline">
                            {txFilter === 'all'
                              ? 'Tất cả'
                              : txFilter === 'expenses'
                              ? 'Chi tiêu'
                              : 'Hoàn tiền'}
                          </span>
                        </button>

                        {txFilterOpen && (
                          <div className="absolute right-0 mt-2 w-44 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-xl p-1.5 z-30">
                            {(
                              [
                                ['all', 'Tất cả', expenses.length + settlements.length],
                                ['expenses', 'Chi tiêu', expenses.length],
                                ['settlements', 'Hoàn tiền', settlements.length],
                              ] as ['all' | 'expenses' | 'settlements', string, number][]
                            ).map(([k, label, count]) => {
                              const active = txFilter === k;
                              return (
                                <button
                                  key={k}
                                  type="button"
                                  onClick={() => {
                                    setTxFilter(k);
                                    setTxFilterOpen(false);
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
                                    <span className="truncate">{label}</span>
                                  </span>
                                  <span className="text-[11px] font-mono text-[#8C7B9B] shrink-0">
                                    {count}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Expenses List (Swipe left for Sửa / Xóa) */}
                    {(txFilter === 'all' || txFilter === 'expenses') && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-display font-bold text-[#564664] dark:text-[#A495B5]">
                          Khoản chi ({filteredExpenses.length})
                        </h3>
                        {filteredExpenses.length === 0 ? (
                          <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-5 text-center text-xs text-[#564664] dark:text-[#A495B5]">
                            Chưa có khoản chi nào.
                          </div>
                        ) : (
                          <div className="divide-y divide-rose-100/80 dark:divide-[#2A2236] rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden">
                            {filteredExpenses.map((exp) => {
                              const actions: SwipeAction[] = [
                                ...(myPermissions.canEditExpense
                                  ? [
                                      {
                                        id: 'edit',
                                        label: 'Sửa',
                                        icon: Pencil,
                                        tone: 'amber' as const,
                                        onClick: () => {
                                          setEditingExpense(exp);
                                          setShowExpenseForm(true);
                                        },
                                      },
                                    ]
                                  : []),
                                ...(myPermissions.canDeleteExpense
                                  ? [
                                      {
                                        id: 'delete',
                                        label: 'Xóa',
                                        icon: Trash2,
                                        tone: 'rose' as const,
                                        onClick: () => handleDeleteExpenseDirect(exp),
                                      },
                                    ]
                                  : []),
                              ];

                              return (
                                <SwipeableListItem
                                  key={exp.id}
                                  variant="row"
                                  actions={actions}
                                  onClick={() => setSelectedExpense(exp)}
                                  contentClassName="px-4 py-3.5"
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                                        {exp.title}
                                      </div>
                                      <div className="text-[11px] text-[#8C7B9B] dark:text-[#A495B5] truncate mt-0.5">
                                        {exp.paidByName} · {EXPENSE_CATEGORY_LABELS[exp.category]} · {exp.expenseDate}
                                        {exp.editCount > 0 ? ' · Đã sửa' : ''}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <span className="text-sm font-mono font-bold tabular-nums text-[#2D2235] dark:text-[#FFF8FB] whitespace-nowrap">
                                        {formatVND(exp.amount)}
                                      </span>
                                      <ChevronRight className="w-4 h-4 text-[#8C7B9B]" />
                                    </div>
                                  </div>
                                </SwipeableListItem>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Settlements List (Swipe left for Hủy) */}
                    {(txFilter === 'all' || txFilter === 'settlements') && (
                      <div className="space-y-2 pt-1">
                        <h3 className="text-xs font-display font-bold text-[#564664] dark:text-[#A495B5]">
                          Đã hoàn tiền ({filteredSettlements.length})
                        </h3>
                        {filteredSettlements.length === 0 ? (
                          <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-5 text-center text-xs text-[#564664] dark:text-[#A495B5]">
                            Chưa có lượt hoàn tiền nào.
                          </div>
                        ) : (
                          <div className="divide-y divide-rose-100/80 dark:divide-[#2A2236] rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden">
                            {filteredSettlements.map((st) => {
                              const actions: SwipeAction[] =
                                isOwner || myPermissions.canDeleteExpense
                                  ? [
                                      {
                                        id: 'delete',
                                        label: 'Hủy',
                                        icon: Trash2,
                                        tone: 'rose',
                                        onClick: () => {
                                          setConfirmState({
                                            title: 'Hủy lượt hoàn tiền này?',
                                            description: `Giao dịch ${st.fromMemberName} → ${st.toMemberName} (${formatVND(st.amount)}) sẽ bị xóa và số dư nợ nhóm sẽ tự tính lại.`,
                                            confirmLabel: 'Xác nhận hủy',
                                            onConfirm: async () => {
                                              await deleteSettlement(group.id, st, actor);
                                              pushToast({ title: 'Đã hủy lượt hoàn tiền', tone: 'info' });
                                              setConfirmState(null);
                                            },
                                          });
                                        },
                                      },
                                    ]
                                  : [];

                              return (
                                <SwipeableListItem
                                  key={st.id}
                                  variant="row"
                                  actions={actions}
                                  contentClassName="px-4 py-3.5"
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] min-w-0">
                                        <span className="truncate">{st.fromMemberName}</span>
                                        <ArrowRight className="w-3.5 h-3.5 text-[#8C7B9B] shrink-0" />
                                        <span className="text-teal-700 dark:text-teal-300 truncate">
                                          {st.toMemberName}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-[#8C7B9B] dark:text-[#A495B5] truncate mt-0.5">
                                        {st.method === 'vietqr'
                                          ? 'VietQR'
                                          : st.method === 'bank_transfer'
                                          ? 'Chuyển khoản'
                                          : 'Tiền mặt'}{' '}
                                        · {st.paidDate || formatShortDate(st.createdAt)}
                                      </div>
                                    </div>
                                    <span className="text-sm font-mono font-bold tabular-nums text-teal-600 dark:text-teal-400 whitespace-nowrap shrink-0">
                                      {formatVND(st.amount)}
                                    </span>
                                  </div>
                                </SwipeableListItem>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3B: RECURRING EXPENSES & SHARED GROUP FUND */}
                {tab === 'fund' && (
                  <RecurringAndFundPanel
                    groupId={group.id}
                    currentTotalExpense={totalExpenseAmount}
                    members={members}
                    recurringExpenses={recurringExpenses}
                    fundEntries={fundEntries}
                    canEdit={myPermissions.canAddExpense && !requiresApproval}
                    canDelete={myPermissions.canDeleteExpense && !requiresApproval}
                    actor={actor}
                    onNotify={(title, description, tone) =>
                      pushToast({
                        title,
                        description,
                        tone: tone === 'error' ? 'warning' : tone || 'success',
                      })
                    }
                  />
                )}

                {/* TAB 3C: ANALYTICS & TRIP/MONTH WRAP-UP CARD */}
                {tab === 'analytics' && (
                  <AnalyticsWrapUpPanel
                    group={group}
                    members={members}
                    expenses={expenses}
                  />
                )}

                {/* TAB 4: MEMBERS & GRANULAR ROLES */}
                {tab === 'members' && (
                  <MembersAndRolesPanel
                    group={group}
                    members={members}
                    expenses={expenses}
                    balances={balances}
                    currentUserUid={user?.uid || ''}
                    canManageMembers={myPermissions.canManageMembers}
                    canEditExpense={myPermissions.canEditExpense}
                    actor={actor}
                  />
                )}

                {/* TAB 5: ACTIVITY LOG & AUDIT TRAIL */}
                {tab === 'activity' && (
                  <ActivityLogPanel
                    activities={activities}
                    canViewActivityLog={myPermissions.canViewActivityLog}
                    browserAlertsEnabled={browserAlertsEnabled}
                    onToggleBrowserAlerts={toggleBrowserAlerts}
                  />
                )}

                {/* TAB 6: GROUP SETTINGS */}
                {tab === 'settings' && (
                  <GroupSettingsPanel
                    group={group}
                    isOwner={Boolean(isOwner)}
                    isGuestMode={isGuestMode}
                    guestName={guestName}
                    onChangeGuestName={handleChangeGuestName}
                    canCreateShareLink={myPermissions.canCreateShareLink}
                    onOpenShareLinks={() => setShowShareModal(true)}
                    onOpenAppSettings={() => {
                      setWorkspaceMode('settings');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onRemoveGroup={handleRemoveGroup}
                    actor={actor}
                  />
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Floating CTA for No-Login Guest Edit Mode */}
      {isGuestMode && guestAccess?.mode === 'edit' && group && !accessDenied && (
        <div className="fixed bottom-5 right-5 z-30">
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setShowExpenseForm(true);
            }}
            className="h-12 px-5 rounded-full bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white text-sm font-display font-bold shadow-xl inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Đề xuất khoản chi
          </button>
        </div>
      )}

      {/* Adaptive Liquid Glass Floating Dock (Bạn · Nhóm · + Tạo mới · Cài đặt) */}
      {!isPersonalMode && !isGuestMode && (
        <FloatingDock
          className="lg:hidden"
          ariaLabel="Điều hướng chính"
          items={[
            {
              id: 'personal_tab',
              label: 'Bạn',
              icon: User,
              badge: openPersonalCount > 0 ? openPersonalCount : undefined,
              tone: 'violet',
              onClick: () => setWorkspaceMode('personal'),
            },
            {
              id: 'groups_tab',
              label: 'Nhóm',
              icon: Users,
              active: !isSettingsMode,
              badge: memberships.length > 0 ? memberships.length : undefined,
              tone: 'rose',
              onClick: () => {
                setWorkspaceMode('group');
                if (groupView === 'detail') {
                  setGroupView('list');
                }
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            },
            ...(!isSettingsMode && !showGroupList && group && !accessDenied
              ? myPermissions.canAddExpense
                ? [
                    {
                      id: 'add_expense',
                      label: 'Thêm chi',
                      icon: Plus,
                      tone: 'amber' as const,
                      onClick: () => {
                        setEditingExpense(null);
                        setShowExpenseForm(true);
                      },
                    },
                  ]
                : []
              : [
                  {
                    id: 'create_group',
                    label: 'Tạo nhóm',
                    icon: Plus,
                    tone: 'amber' as const,
                    onClick: () => {
                      setWorkspaceMode('group');
                      setShowCreateGroup(true);
                    },
                  },
                ]),
            {
              id: 'settings_tab',
              label: 'Cài đặt',
              icon: Settings,
              active: isSettingsMode,
              tone: 'teal',
              onClick: () => {
                setWorkspaceMode('settings');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            },
          ]}
        />
      )}

      {/* Quick Edit Group Modal (triggered by swiping "Sửa" on Groups List) */}
      {editingListGroup && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#16121C]/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sửa thông tin nhóm"
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-2xl overflow-hidden">
            <div className="sm:hidden w-10 h-1.5 bg-rose-200 dark:bg-[#3B2E4E] rounded-full mx-auto mt-3" />
            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-rose-100/90 dark:border-[#332842]">
              <h3 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                Sửa nhóm
              </h3>
              <button
                type="button"
                onClick={() => setEditingListGroup(null)}
                aria-label="Đóng"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#564664]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveQuickListGroup} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1">
                  Tên nhóm
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={80}
                  value={listGroupDraft.name}
                  onChange={(e) => setListGroupDraft((d) => ({ ...d, name: e.target.value }))}
                  className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] focus:outline-none focus:ring-2 focus:ring-rose-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1">
                  Phân loại
                </label>
                <select
                  value={listGroupDraft.category}
                  onChange={(e) =>
                    setListGroupDraft((d) => ({ ...d, category: e.target.value as GroupCategory }))
                  }
                  className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB]"
                >
                  {(['an_uong', 'du_lich', 'vui_choi', 'khac'] as GroupCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {GROUP_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pt-1 pb-safe">
                <button
                  type="submit"
                  disabled={savingListGroup || !listGroupDraft.name.trim()}
                  className="w-full h-11 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-sm font-display font-bold disabled:opacity-40"
                >
                  {savingListGroup ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modals & Drawers */}
      {showCreateGroup && (
        <CreateGroupModal
          onCreated={(id) => {
            setWorkspaceMode('group');
            onSelectGroup(id);
            setGroupView('detail');
            setTab('overview');
          }}
          onClose={() => setShowCreateGroup(false)}
        />
      )}

      {showBankSettings && <BankSettingsModal onClose={() => setShowBankSettings(false)} />}

      {showShareModal && group && (
        <ShareLinksModal
          group={group}
          shareLinks={shareLinks}
          canCreateShareLink={myPermissions.canCreateShareLink}
          actor={actor}
          onClose={() => setShowShareModal(false)}
        />
      )}

      {showExpenseForm && group && (
        <ExpenseFormModal
          groupId={group.id}
          currentTotalExpense={totalExpenseAmount}
          members={members}
          defaultPayerId={myMember?.id || members[0]?.id || ''}
          editingExpense={editingExpense}
          requiresApproval={requiresApproval}
          shareToken={isGuestMode ? guestAccess?.tokenId || '' : ''}
          proposerName={guestName}
          onUpdateProposerName={handleChangeGuestName}
          actor={actor}
          onClose={() => {
            setShowExpenseForm(false);
            setEditingExpense(null);
          }}
        />
      )}

      {showBillScanner && group && (
        <BillScannerModal
          open={showBillScanner}
          members={members}
          defaultPayerId={myMember?.id || members[0]?.id || ''}
          onClose={() => setShowBillScanner(false)}
          onConfirmExpense={async (input) => {
            await handleSaveSmartExpense(input);
            setShowBillScanner(false);
          }}
        />
      )}

      {selectedExpense && group && (
        <ExpenseDetailDrawer
          expense={expenses.find((e) => e.id === selectedExpense.id) || selectedExpense}
          members={members}
          activities={activities}
          canEdit={myPermissions.canEditExpense}
          canDelete={myPermissions.canDeleteExpense}
          canViewActivityLog={myPermissions.canViewActivityLog}
          onEdit={() => {
            const target = expenses.find((e) => e.id === selectedExpense.id) || selectedExpense;
            setSelectedExpense(null);
            setEditingExpense(target);
            setShowExpenseForm(true);
          }}
          onDelete={async () => {
            if (requiresApproval) {
              await submitPendingGroupChange({
                groupId: group.id,
                changeType: 'expense_delete',
                shareToken: isGuestMode ? guestAccess?.tokenId || '' : '',
                proposerUid: isGuestMode ? '' : actor.uid,
                proposerName: actor.name,
                targetExpenseId: selectedExpense.id,
                summary: `Xóa khoản chi "${selectedExpense.title}" (${formatVND(selectedExpense.amount)})`,
                payload: { title: selectedExpense.title, amount: selectedExpense.amount },
              });
              pushToast({
                title: 'Đã gửi đề xuất xóa chờ trưởng nhóm duyệt',
                description: selectedExpense.title,
                tone: 'info',
              });
            } else {
              await deleteExpense(group.id, totalExpenseAmount, selectedExpense, actor);
              pushToast({
                title: 'Đã xóa khoản chi',
                description: 'Hành động xóa đã được ghi vào lịch sử hoạt động.',
                tone: 'info',
              });
            }
          }}
          onClose={() => setSelectedExpense(null)}
        />
      )}

      {resolvedSlipSource && group && (
        <DebtSlipModal
          group={group}
          source={resolvedSlipSource}
          creditor={slipCreditor}
          shareLinks={shareLinks}
          canSettle={myPermissions.canSettleDebt}
          canCreateShareLink={myPermissions.canCreateShareLink}
          canEditCreditorBank={Boolean(
            !isGuestMode && (myPermissions.canManageMembers || slipCreditorId === user?.uid)
          )}
          isGuestMode={isGuestMode}
          requiresApproval={requiresApproval}
          shareToken={isGuestMode ? guestAccess?.tokenId || '' : ''}
          actor={actor}
          onClose={() => setDebtSlipSource(null)}
        />
      )}

      {/* Single Dedicated Unified AI Assistant Button (ChiaAI) */}
      <ChiaAiFab
        onClick={() => setShowAiAssistant(true)}
        hasBottomDock={!isGuestMode}
      />

      <UnifiedAiAssistantModal
        open={showAiAssistant}
        onClose={() => setShowAiAssistant(false)}
        context={aiContextSnapshot}
        memberships={memberships}
        activeGroupId={group?.id || null}
        personalLedgers={personalLedgers}
        canAddGroupExpense={myPermissions.canAddExpense || memberships.length > 0}
        isGuestMode={isGuestMode}
        onApplyGroupExpense={handleApplySmartGroupInputForGroup}
        onApplyPersonalDebt={handleApplySmartPersonalInputFromAi}
        onOpenBillScanner={handleOpenScannerFromAi}
        onOpenReminder={(ledger) => setAiReminderLedger(ledger)}
      />

      {aiReminderLedger && (
        <SmartReminderModal
          open={Boolean(aiReminderLedger)}
          personName={aiReminderLedger.personName}
          amount={aiReminderLedger.currentBalance}
          direction={aiReminderLedger.direction}
          initialDueDate={aiReminderLedger.dueDate || ''}
          bankCode={profile?.bankCode || ''}
          bankAccount={profile?.bankAccount || ''}
          bankAccountName={profile?.bankAccountName || ''}
          shareUrl={
            aiReminderLedger.shareToken
              ? buildPersonalDebtShareUrl(aiReminderLedger.shareToken)
              : null
          }
          onSaveDueDate={
            user
              ? async (dueDate) => {
                  await updatePersonalDebtDueDate(user.uid, aiReminderLedger, dueDate);
                  pushToast({
                    title: dueDate
                      ? `Đã đặt hẹn trả ${formatFullDate(dueDate)}`
                      : 'Đã xóa ngày hẹn trả',
                    tone: 'success',
                  });
                }
              : undefined
          }
          onClose={() => setAiReminderLedger(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Xác nhận xóa'}
        tone={confirmState?.tone || 'danger'}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (confirmState) {
            await confirmState.onConfirm();
          }
        }}
      />
    </div>
  );
}
