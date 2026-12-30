import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Filter,
  MessageSquareHeart,
  Minus,
  Pencil,
  Plus,
  QrCode,
  Search,
  Send,
  Settings,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  usePersonalDebtEntries,
  usePersonalDebtPaymentRequests,
  usePersonalDebts,
} from '../hooks/usePersonalDebts';
import {
  addPersonalDebtEntries,
  approvePersonalDebtPaymentRequest,
  buildPersonalDebtNoteText,
  buildPersonalDebtShareUrl,
  createPersonalDebtLedger,
  deletePersonalDebtEntry,
  deletePersonalDebtLedger,
  fetchPersonalDebtEntries,
  formatFullDate,
  formatShortDate,
  formatShortK,
  parseQuickAmounts,
  rejectPersonalDebtPaymentRequest,
  updatePersonalDebtDueDate,
  updatePersonalDebtMeta,
} from '../lib/personalDebtService';
import { formatVND } from '../lib/splitting';
import type {
  PersonalDebtDirection,
  PersonalDebtEntry,
  PersonalDebtEntryType,
  PersonalDebtLedger,
  PersonalDebtPaymentRequest,
} from '../types/models';
import { PersonalDebtSlipModal } from './PersonalDebtSlipModal';
import { SmartReminderModal } from './SmartReminderModal';
import { ConfirmDialog } from './ConfirmDialog';
import { getAvatarInitials, getPastelAvatarClass } from './CuteBrandMark';
import { FloatingDock, type DockItem } from './FloatingDock';
import { SwipeableListItem } from './SwipeableListItem';
import { ListLoadingSkeleton } from './LoadingVisuals';

const QUICK_CHIPS = [5_000, 10_000, 15_000, 20_000, 50_000, 100_000];

interface Props {
  openNewLedgerSignal?: number;
  onSwitchToGroups?: () => void;
  onOpenSettings?: () => void;
  groupCount?: number;
}

export function PersonalDebtsWorkspace({
  openNewLedgerSignal = 0,
  onSwitchToGroups,
  onOpenSettings,
  groupCount = 0,
}: Props) {
  const { user, profile, pushToast } = useApp();
  const { ledgers, loading: loadingLedgers } = usePersonalDebts();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'open' | 'they_owe_me' | 'i_owe_them' | 'settled' | 'all'>('open');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const [viewStyle, setViewStyle] = useState<'ledger' | 'note'>('ledger');

  useEffect(() => {
    if (!filterMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [filterMenuOpen]);

  // Create new person modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [newDirection, setNewDirection] = useState<PersonalDebtDirection>('they_owe_me');
  const [newInitialRaw, setNewInitialRaw] = useState('');
  const [newEntryDate, setNewEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newDueDate, setNewDueDate] = useState('');
  const [newNote, setNewNote] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit person meta inline
  const [editingMeta, setEditingMeta] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDirection, setEditDirection] = useState<PersonalDebtDirection>('they_owe_me');
  const [editNote, setEditNote] = useState('');
  const [editDueDate, setEditDueDate] = useState('');

  // Quick +/- entry composer
  const [entryType, setEntryType] = useState<PersonalDebtEntryType>('add');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountInput, setAmountInput] = useState('');
  const [entryNote, setEntryNote] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const [copiedNote, setCopiedNote] = useState(false);
  const amountInputRef = useRef<HTMLInputElement>(null);

  // VietQR & Share slip modal + Smart Reminder modal
  const [showSlipModal, setShowSlipModal] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const dueAlertNotifiedRef = useRef(false);
  const [processingReqId, setProcessingReqId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone?: 'danger' | 'warning';
    onConfirm: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    if (openNewLedgerSignal > 0) {
      setShowNewModal(true);
    }
  }, [openNewLedgerSignal]);

  // Auto-select first ledger on desktop when ledgers load
  useEffect(() => {
    if (!selectedId && ledgers.length > 0) {
      setSelectedId(ledgers[0].id);
    } else if (selectedId && !ledgers.some((l) => l.id === selectedId)) {
      setSelectedId(ledgers[0]?.id || null);
      setMobileDetailOpen(false);
    }
  }, [ledgers, selectedId]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // One-time due-date reminder alert when overdue/due-today debts exist
  useEffect(() => {
    if (dueAlertNotifiedRef.current || ledgers.length === 0) return;
    const dueList = ledgers.filter(
      (l) => l.currentBalance > 0 && l.dueDate && l.dueDate <= todayIso
    );
    if (dueList.length > 0) {
      dueAlertNotifiedRef.current = true;
      const first = dueList[0];
      pushToast({
        title:
          dueList.length === 1
            ? `Khoản nợ ${first.personName} đã đến hạn`
            : `${dueList.length} khoản nợ đã đến hạn trả`,
        description: `${first.personName}: ${formatVND(first.currentBalance)} · Hẹn ${formatFullDate(
          first.dueDate!
        )}`,
        tone: 'info',
      });
    }
  }, [ledgers, todayIso, pushToast]);

  const activeLedger: PersonalDebtLedger | null = useMemo(
    () => ledgers.find((l) => l.id === selectedId) || null,
    [ledgers, selectedId]
  );

  const { entries, computedBalance, loading: loadingEntries } = usePersonalDebtEntries(
    activeLedger?.id || null
  );
  const { pendingRequests } = usePersonalDebtPaymentRequests(activeLedger?.shareToken);

  const displayBalance = activeLedger
    ? loadingEntries
      ? activeLedger.currentBalance
      : entries.length > 0
      ? computedBalance
      : activeLedger.currentBalance
    : 0;

  // KPI metrics
  const totalTheyOweMe = useMemo(
    () =>
      ledgers
        .filter((l) => l.direction === 'they_owe_me' && l.currentBalance > 0)
        .reduce((s, l) => s + l.currentBalance, 0),
    [ledgers]
  );
  const countTheyOweMe = useMemo(
    () => ledgers.filter((l) => l.direction === 'they_owe_me' && l.currentBalance > 0).length,
    [ledgers]
  );
  const totalIOweThem = useMemo(
    () =>
      ledgers
        .filter((l) => l.direction === 'i_owe_them' && l.currentBalance > 0)
        .reduce((s, l) => s + l.currentBalance, 0),
    [ledgers]
  );
  const countIOweThem = useMemo(
    () => ledgers.filter((l) => l.direction === 'i_owe_them' && l.currentBalance > 0).length,
    [ledgers]
  );
  const countSettled = useMemo(
    () => ledgers.filter((l) => l.currentBalance <= 0 || l.status === 'settled').length,
    [ledgers]
  );

  const countOpen = countTheyOweMe + countIOweThem;

  const filterOptions: Array<{
    key: 'open' | 'they_owe_me' | 'i_owe_them' | 'settled' | 'all';
    label: string;
    count: number;
  }> = [
    { key: 'open', label: 'Đang nợ', count: countOpen },
    { key: 'they_owe_me', label: 'Họ nợ mình', count: countTheyOweMe },
    { key: 'i_owe_them', label: 'Mình nợ họ', count: countIOweThem },
    { key: 'settled', label: 'Đã tất toán', count: countSettled },
    { key: 'all', label: 'Tất cả sổ', count: ledgers.length },
  ];

  const activeFilterLabel = filterOptions.find((o) => o.key === filter)?.label || 'Đang nợ';

  const filteredLedgers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledgers.filter((l) => {
      if (filter === 'open' && l.currentBalance <= 0) return false;
      if (filter === 'they_owe_me' && (l.direction !== 'they_owe_me' || l.currentBalance <= 0))
        return false;
      if (filter === 'i_owe_them' && (l.direction !== 'i_owe_them' || l.currentBalance <= 0))
        return false;
      if (filter === 'settled' && l.currentBalance > 0) return false;
      if (!q) return true;
      return (
        l.personName.toLowerCase().includes(q) ||
        l.note.toLowerCase().includes(q) ||
        l.lastEntrySummary.toLowerCase().includes(q)
      );
    });
  }, [ledgers, filter, search]);

  // Live parser for quick +/- entry input
  const parsedInput = useMemo(() => parseQuickAmounts(amountInput), [amountInput]);
  const previewNextBalance = useMemo(() => {
    if (parsedInput.total <= 0) return displayBalance;
    return entryType === 'add'
      ? displayBalance + parsedInput.total
      : Math.max(0, displayBalance - parsedInput.total);
  }, [displayBalance, parsedInput.total, entryType]);

  // Live parser for New Person initial amount
  const parsedNewInitial = useMemo(() => parseQuickAmounts(newInitialRaw), [newInitialRaw]);

  const handleSelectLedger = (ledger: PersonalDebtLedger, quickMode?: PersonalDebtEntryType) => {
    setSelectedId(ledger.id);
    setMobileDetailOpen(true);
    setEditingMeta(false);
    if (quickMode) {
      setEntryType(quickMode);
    }
  };

  const handleCreateLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newPersonName.trim()) return;
    setCreating(true);
    try {
      const id = await createPersonalDebtLedger(user.uid, {
        personName: newPersonName.trim(),
        direction: newDirection,
        initialAmount: parsedNewInitial.total,
        entryDate: newEntryDate,
        note: newNote.trim(),
        dueDate: newDueDate || undefined,
      });
      setSelectedId(id);
      setMobileDetailOpen(true);
      setShowNewModal(false);
      setNewPersonName('');
      setNewInitialRaw('');
      setNewNote('');
      setNewDueDate('');
      setNewDirection('they_owe_me');
      setNewEntryDate(new Date().toISOString().slice(0, 10));
      pushToast({
        title: `Đã mở sổ nợ cho ${newPersonName.trim()}`,
        description:
          parsedNewInitial.total > 0
            ? `Số dư ban đầu: ${formatVND(parsedNewInitial.total)}`
            : 'Bạn có thể bắt đầu ghi các khoản + / - ngay bây giờ.',
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Không thể tạo sổ nợ mới', tone: 'warning' });
    } finally {
      setCreating(false);
    }
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeLedger || parsedInput.items.length === 0) return;
    setSavingEntry(true);
    try {
      const res = await addPersonalDebtEntries(
        user.uid,
        activeLedger,
        entries,
        {
          type: entryType,
          amounts: parsedInput.items,
          entryDate,
          note: entryNote.trim(),
        },
        profile,
        user.displayName || 'Chủ sổ'
      );
      setAmountInput('');
      setEntryNote('');
      pushToast({
        title:
          entryType === 'add'
            ? `Đã ghi thêm +${formatShortK(parsedInput.total)}`
            : res.nextBalance === 0
            ? `Đã tất toán xong sổ ${activeLedger.personName}`
            : `Đã trừ -${formatShortK(parsedInput.total)}`,
        description:
          res.nextBalance === 0
            ? 'Số dư hiện tại đã về 0 ₫.'
            : `Còn lại: ${formatVND(res.nextBalance)} (${res.addedCount} dòng mới)`,
        tone: 'success',
      });
    } catch {
      pushToast({
        title: 'Không thể ghi dòng mới',
        description: 'Vui lòng thử lại sau giây lát.',
        tone: 'warning',
      });
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntryConfirmed = async (entryId: string) => {
    if (!user || !activeLedger) return;
    setDeletingEntryId(entryId);
    try {
      const nextBal = await deletePersonalDebtEntry(
        user.uid,
        activeLedger,
        entries,
        entryId,
        profile,
        user.displayName || 'Chủ sổ'
      );
      pushToast({
        title: 'Đã xóa dòng và tính lại số dư',
        description: `Số dư hiện tại: ${formatVND(nextBal)}`,
        tone: 'info',
      });
    } catch {
      pushToast({ title: 'Không thể xóa dòng này', tone: 'warning' });
    } finally {
      setDeletingEntryId(null);
      setConfirmState(null);
    }
  };

  const requestDeleteEntry = (item: PersonalDebtEntry) => {
    const sign = item.type === 'add' ? '+' : '-';
    setConfirmState({
      title: 'Xóa dòng giao dịch này?',
      description: `Dòng ${sign}${formatVND(item.amount)}${item.note ? ` (${item.note})` : ''} ngày ${formatFullDate(item.entryDate)} sẽ bị xóa và số dư sẽ tự tính lại.`,
      confirmLabel: 'Xóa dòng',
      onConfirm: () => handleDeleteEntryConfirmed(item.id),
    });
  };

  const handleApproveRequest = async (req: PersonalDebtPaymentRequest) => {
    if (!user || !activeLedger) return;
    const isAddReq = req.requestType === 'add';
    setProcessingReqId(req.id);
    try {
      const nextBal = await approvePersonalDebtPaymentRequest(
        user.uid,
        activeLedger,
        entries,
        req,
        pendingRequests.length,
        profile,
        user.displayName || 'Chủ sổ'
      );
      pushToast({
        title: isAddReq
          ? `Đã duyệt cộng +${formatVND(req.amount)}`
          : `Đã phê duyệt trừ -${formatVND(req.amount)}`,
        description: `Số dư hiện tại: ${formatVND(nextBal)}`,
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Không thể phê duyệt yêu cầu này', tone: 'warning' });
    } finally {
      setProcessingReqId(null);
    }
  };

  const requestRejectPayment = (req: PersonalDebtPaymentRequest) => {
    if (!user || !activeLedger) return;
    const isAddReq = req.requestType === 'add';
    setConfirmState({
      title: isAddReq ? 'Từ chối yêu cầu ghi thêm nợ?' : 'Từ chối yêu cầu trừ nợ?',
      description: isAddReq
        ? `Yêu cầu ghi thêm +${formatVND(req.amount)}${req.note ? ` (${req.note})` : ''} sẽ bị từ chối và số dư nợ giữ nguyên.`
        : `Yêu cầu báo đã trả -${formatVND(req.amount)}${req.note ? ` (${req.note})` : ''} sẽ bị từ chối và số dư nợ giữ nguyên.`,
      confirmLabel: 'Từ chối',
      tone: 'warning',
      onConfirm: async () => {
        setProcessingReqId(req.id);
        try {
          await rejectPersonalDebtPaymentRequest(
            user.uid,
            activeLedger,
            req,
            pendingRequests.length
          );
          pushToast({
            title: isAddReq ? 'Đã từ chối yêu cầu ghi thêm nợ' : 'Đã từ chối yêu cầu trừ nợ',
            tone: 'info',
          });
        } catch {
          pushToast({ title: 'Không thể từ chối yêu cầu', tone: 'warning' });
        } finally {
          setProcessingReqId(null);
          setConfirmState(null);
        }
      },
    });
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeLedger || !editName.trim()) return;
    try {
      await updatePersonalDebtMeta(user.uid, activeLedger, {
        personName: editName.trim(),
        direction: editDirection,
        note: editNote.trim(),
        dueDate: editDueDate,
      });
      setEditingMeta(false);
      pushToast({ title: 'Đã cập nhật thông tin sổ nợ', tone: 'success' });
    } catch {
      pushToast({ title: 'Không thể cập nhật thông tin', tone: 'warning' });
    }
  };

  const handleStartEditLedger = (ledger: PersonalDebtLedger) => {
    setSelectedId(ledger.id);
    setMobileDetailOpen(true);
    setEditName(ledger.personName);
    setEditDirection(ledger.direction);
    setEditNote(ledger.note || '');
    setEditDueDate(ledger.dueDate || '');
    setEditingMeta(true);
  };

  const requestDeleteLedger = (target?: PersonalDebtLedger) => {
    const ledger = target || activeLedger;
    if (!user || !ledger) return;
    const name = ledger.personName;
    setConfirmState({
      title: 'Xóa sổ nợ này?',
      description: `Toàn bộ sổ nợ và lịch sử ghi/trừ nợ của "${name}" sẽ bị xóa vĩnh viễn và không thể khôi phục.`,
      confirmLabel: 'Xóa sổ nợ',
      onConfirm: async () => {
        try {
          await deletePersonalDebtLedger(user.uid, ledger);
          if (activeLedger?.id === ledger.id) {
            setMobileDetailOpen(false);
          }
          pushToast({ title: `Đã xóa sổ của ${name}`, tone: 'info' });
        } catch {
          pushToast({ title: 'Không thể xóa sổ nợ này', tone: 'warning' });
        } finally {
          setConfirmState(null);
        }
      },
    });
  };

  const handleCopyPlainNote = async () => {
    if (!activeLedger) return;
    const shareUrl = activeLedger.shareToken
      ? buildPersonalDebtShareUrl(activeLedger.shareToken)
      : null;
    const text = buildPersonalDebtNoteText(
      { ...activeLedger, currentBalance: displayBalance },
      entries,
      {
        bankCode: profile?.bankCode,
        bankAccount: profile?.bankAccount,
        bankAccountName: profile?.bankAccountName,
      },
      shareUrl
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNote(true);
      pushToast({ title: 'Đã sao chép sổ nợ dạng ghi chú', tone: 'success' });
      setTimeout(() => setCopiedNote(false), 2000);
    } catch {
      pushToast({ title: 'Không thể sao chép tự động', tone: 'warning' });
    }
  };

  const appendChipAmount = (chipVal: number) => {
    if (!amountInput.trim()) {
      setAmountInput(formatShortK(chipVal));
      return;
    }
    const sep = entryType === 'subtract' ? ' - ' : ' + ';
    setAmountInput(`${amountInput.trim()}${sep}${formatShortK(chipVal)}`);
  };

  return (
    <div className="space-y-4">
      {/* Top Search + Filter Funnel & Compact 2x2 Stats Grid */}
      <div className={`${mobileDetailOpen ? 'hidden lg:block' : 'block'} space-y-3`}>
        {/* Search Bar + Filter Funnel Button */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#8C7B9B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên người hoặc ghi chú..."
              className="w-full h-11 pl-10 pr-9 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#8C7B9B] hover:text-[#2D2235] dark:hover:text-[#FFF8FB] hover:bg-rose-50 dark:hover:bg-[#2D243B]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Funnel Popover */}
          <div className="relative shrink-0" ref={filterMenuRef}>
            <button
              type="button"
              onClick={() => setFilterMenuOpen((v) => !v)}
              aria-label="Lọc danh sách sổ nợ"
              aria-expanded={filterMenuOpen}
              className={`h-11 px-3.5 rounded-2xl border cute-card inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-all ${
                filter !== 'open' || filterMenuOpen
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-500/60 text-rose-600 dark:text-rose-300'
                  : 'bg-white dark:bg-[#201A29] border-rose-100/90 dark:border-[#332842] text-[#564664] dark:text-[#C5B7D6] hover:text-rose-600 dark:hover:text-rose-300'
              }`}
            >
              <Filter className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">{activeFilterLabel}</span>
              {filter !== 'open' && (
                <span className="sm:hidden w-2 h-2 rounded-full bg-rose-500 shrink-0" />
              )}
            </button>

            {filterMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-xl p-1.5 z-30">
                <div className="px-2.5 py-1.5 text-[11px] font-semibold text-[#8C7B9B] dark:text-[#8E7EA3]">
                  Lọc theo trạng thái
                </div>
                {filterOptions.map((opt) => {
                  const active = filter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setFilter(opt.key);
                        setFilterMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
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
                      <span className="text-[11px] font-mono text-[#8C7B9B] dark:text-[#8E7EA3] shrink-0">
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Compact 2-Row × 2-Column Stats Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setFilter((f) => (f === 'they_owe_me' ? 'open' : 'they_owe_me'))}
            className={`text-left rounded-2xl bg-white dark:bg-[#201A29] border cute-card p-3 sm:p-3.5 transition-all ${
              filter === 'they_owe_me'
                ? 'border-amber-400 dark:border-amber-400/70 ring-2 ring-amber-400/15'
                : 'border-rose-100/90 dark:border-[#332842] hover:border-rose-200 dark:hover:border-[#493A5E]'
            }`}
          >
            <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
              Họ nợ mình
            </div>
            <div
              className={`text-base sm:text-xl font-bold font-mono tabular-nums tracking-tight truncate mt-0.5 ${
                totalTheyOweMe > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-teal-600 dark:text-teal-400'
              }`}
            >
              {formatVND(totalTheyOweMe)}
            </div>
            <div className="text-[11px] text-[#8C7B9B] dark:text-[#8E7EA3] mt-0.5 truncate">
              {countTheyOweMe} người
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilter((f) => (f === 'i_owe_them' ? 'open' : 'i_owe_them'))}
            className={`text-left rounded-2xl bg-white dark:bg-[#201A29] border cute-card p-3 sm:p-3.5 transition-all ${
              filter === 'i_owe_them'
                ? 'border-rose-400 dark:border-rose-400/70 ring-2 ring-rose-400/15'
                : 'border-rose-100/90 dark:border-[#332842] hover:border-rose-200 dark:hover:border-[#493A5E]'
            }`}
          >
            <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
              Mình nợ họ
            </div>
            <div
              className={`text-base sm:text-xl font-bold font-mono tabular-nums tracking-tight truncate mt-0.5 ${
                totalIOweThem > 0
                  ? 'text-rose-500 dark:text-rose-400'
                  : 'text-[#2D2235] dark:text-[#FFF8FB]'
              }`}
            >
              {formatVND(totalIOweThem)}
            </div>
            <div className="text-[11px] text-[#8C7B9B] dark:text-[#8E7EA3] mt-0.5 truncate">
              {countIOweThem} sổ
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilter((f) => (f === 'all' ? 'open' : 'all'))}
            className={`text-left rounded-2xl bg-white dark:bg-[#201A29] border cute-card p-3 sm:p-3.5 transition-all ${
              filter === 'all'
                ? 'border-violet-400 dark:border-violet-400/70 ring-2 ring-violet-400/15'
                : 'border-rose-100/90 dark:border-[#332842] hover:border-rose-200 dark:hover:border-[#493A5E]'
            }`}
          >
            <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
              Tổng sổ
            </div>
            <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-[#2D2235] dark:text-[#FFF8FB] mt-0.5">
              {ledgers.length}
            </div>
            <div className="text-[11px] text-[#8C7B9B] dark:text-[#8E7EA3] mt-0.5 truncate">
              {countOpen} đang mở
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilter((f) => (f === 'settled' ? 'open' : 'settled'))}
            className={`text-left rounded-2xl bg-white dark:bg-[#201A29] border cute-card p-3 sm:p-3.5 transition-all ${
              filter === 'settled'
                ? 'border-teal-400 dark:border-teal-400/70 ring-2 ring-teal-400/15'
                : 'border-rose-100/90 dark:border-[#332842] hover:border-rose-200 dark:hover:border-[#493A5E]'
            }`}
          >
            <div className="text-[11px] font-semibold text-[#564664] dark:text-[#A495B5] truncate">
              Tất toán
            </div>
            <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-0.5">
              {countSettled}
            </div>
            <div className="text-[11px] text-[#8C7B9B] dark:text-[#8E7EA3] mt-0.5 truncate">
              Đã xong
            </div>
          </button>
        </div>
      </div>

      {/* Empty State when no ledgers exist */}
      {!loadingLedgers && ledgers.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-7 text-center space-y-3 max-w-md mx-auto">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-300 flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <div className="text-sm font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
            Chưa có sổ cá nhân nào
          </div>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="hidden lg:inline-flex h-10 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tạo sổ đầu tiên
          </button>
        </div>
      ) : (
        /* Master-Detail Two-Pane Layout */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT PANE: People List (Swipe left for QR / Sửa / Xóa) */}
          <div
            className={`lg:col-span-5 space-y-2 ${
              mobileDetailOpen ? 'hidden lg:block' : 'block'
            }`}
          >
            {loadingLedgers ? (
              <ListLoadingSkeleton variant="personal" count={4} />
            ) : filteredLedgers.length === 0 ? (
              <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-6 text-center text-xs text-[#564664] dark:text-[#A495B5]">
                Không có sổ nào phù hợp.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredLedgers.map((item, idx) => {
                  const isSelected = activeLedger?.id === item.id;
                  const isSettled = item.currentBalance <= 0;
                  const isTheyOwe = item.direction === 'they_owe_me';
                  return (
                    <div
                      key={item.id}
                      style={{ animationDelay: `${Math.min(idx, 6) * 35}ms` }}
                      className="list-item-enter"
                    >
                    <SwipeableListItem
                      variant="card"
                      selected={isSelected}
                      onClick={() => handleSelectLedger(item)}
                      contentClassName="px-4 py-3.5"
                      actions={[
                        {
                          id: 'qr',
                          label: isTheyOwe ? 'QR' : 'Phiếu',
                          icon: QrCode,
                          tone: 'slate',
                          onClick: () => {
                            setSelectedId(item.id);
                            setShowSlipModal(true);
                          },
                        },
                        {
                          id: 'edit',
                          label: 'Sửa',
                          icon: Pencil,
                          tone: 'amber',
                          onClick: () => handleStartEditLedger(item),
                        },
                        {
                          id: 'delete',
                          label: 'Xóa',
                          icon: Trash2,
                          tone: 'rose',
                          onClick: () => requestDeleteLedger(item),
                        },
                      ]}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <div
                              className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-display font-extrabold ${getPastelAvatarClass(
                                item.personName
                              )}`}
                            >
                              {getAvatarInitials(item.personName)}
                            </div>
                            {(item.pendingRequestCount ?? 0) > 0 && (
                              <span
                                title={
                                  isTheyOwe
                                    ? 'Có yêu cầu chờ phê duyệt'
                                    : 'Có yêu cầu ghi thêm nợ chờ phê duyệt'
                                }
                                className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-mono font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#201A29]"
                              >
                                {item.pendingRequestCount}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-display text-sm font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                                {item.personName}
                              </span>
                              <span className="text-[11px] font-medium text-[#8C7B9B] dark:text-[#8E7EA3] whitespace-nowrap shrink-0">
                                · {isTheyOwe ? 'Nợ mình' : 'Mình nợ'}
                              </span>
                            </div>
                            <div className="text-xs font-mono text-[#564664] dark:text-[#A495B5] truncate mt-0.5">
                              {(item.pendingRequestCount ?? 0) > 0 ? (
                                <span className="font-sans font-semibold text-amber-600 dark:text-amber-400">
                                  {isTheyOwe
                                    ? `${item.pendingRequestCount} yêu cầu chờ duyệt`
                                    : `${item.pendingRequestCount} yêu cầu ghi thêm nợ chờ duyệt`}
                                </span>
                              ) : (
                                item.lastEntrySummary || 'Chưa có ghi chép'
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm sm:text-base font-mono font-bold tabular-nums whitespace-nowrap ${
                              isSettled
                                ? 'text-teal-600 dark:text-teal-400'
                                : isTheyOwe
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-500 dark:text-rose-400'
                            }`}
                          >
                            {isSettled ? '0 ₫' : formatVND(item.currentBalance)}
                          </div>
                          {!isSettled && (
                            <div className="text-[11px] font-mono text-[#8C7B9B] whitespace-nowrap">
                              {item.dueDate ? (
                                <span
                                  className={
                                    item.dueDate < todayIso
                                      ? 'text-rose-500 dark:text-rose-400 font-semibold'
                                      : item.dueDate === todayIso
                                      ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                      : 'text-[#8C7B9B]'
                                  }
                                >
                                  {item.dueDate < todayIso
                                    ? `Quá hạn ${formatShortDate(item.dueDate)}`
                                    : item.dueDate === todayIso
                                    ? 'Hạn hôm nay'
                                    : `Hẹn ${formatShortDate(item.dueDate)}`}
                                </span>
                              ) : (
                                `${item.entryCount} dòng`
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </SwipeableListItem>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT PANE: Active Person Running Notebook */}
          <div
            className={`lg:col-span-7 ${
              mobileDetailOpen ? 'block' : 'hidden lg:block'
            }`}
          >
            {!activeLedger ? (
              <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-10 text-center text-xs text-[#564664] dark:text-[#A495B5]">
                Chọn một người ở danh sách bên trái để xem chi tiết sổ nợ và ghi thêm / trừ nợ.
              </div>
            ) : (
              <div className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden">
                {/* Notebook Header */}
                <div className="p-4 sm:p-5 border-b border-rose-100/90 dark:border-[#332842] space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-display font-extrabold shrink-0 ${getPastelAvatarClass(
                          activeLedger.personName
                        )}`}
                      >
                        {getAvatarInitials(activeLedger.personName)}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-2">
                          <h3 className="font-display text-lg font-extrabold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                            {activeLedger.personName}
                          </h3>
                          <span className="text-xs font-medium text-[#564664] dark:text-[#A495B5]">
                            ·{' '}
                            {activeLedger.direction === 'they_owe_me'
                              ? 'Họ đang nợ mình'
                              : 'Mình đang nợ họ'}
                          </span>
                        </div>
                        {activeLedger.note && (
                          <p className="text-xs text-[#564664] dark:text-[#A495B5] mt-0.5">
                            {activeLedger.note}
                          </p>
                        )}
                        {activeLedger.dueDate && displayBalance > 0 && (
                          <div
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold mt-1 ${
                              activeLedger.dueDate < todayIso
                                ? 'text-rose-600 dark:text-rose-400'
                                : activeLedger.dueDate === todayIso
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-[#7C6B8B] dark:text-[#A495B5]'
                            }`}
                          >
                            <Bell className="w-3 h-3 shrink-0" />
                            <span>
                              {activeLedger.dueDate < todayIso
                                ? `Quá hạn trả (${formatFullDate(activeLedger.dueDate)})`
                                : activeLedger.dueDate === todayIso
                                ? 'Đến hạn trả hôm nay'
                                : `Hẹn trả: ${formatFullDate(activeLedger.dueDate)}`}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditName(activeLedger.personName);
                          setEditDirection(activeLedger.direction);
                          setEditNote(activeLedger.note || '');
                          setEditDueDate(activeLedger.dueDate || '');
                          setEditingMeta((v) => !v);
                        }}
                        aria-label="Sửa tên hoặc ghi chú"
                        className="h-9 w-9 rounded-xl text-[#564664] hover:text-[#2D2235] dark:text-[#A495B5] dark:hover:text-[#FFF8FB] hover:bg-rose-50 dark:hover:bg-[#2D243B] flex items-center justify-center transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteLedger()}
                        aria-label="Xóa sổ nợ"
                        className="h-9 w-9 rounded-xl text-[#8C7B9B] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Meta Editor */}
                  {editingMeta && (
                    <form
                      onSubmit={handleSaveMeta}
                      className="rounded-2xl bg-[#FFF9F5] dark:bg-[#191322] border border-rose-100/90 dark:border-[#332842] p-3 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Tên người"
                          className="h-9 px-3 rounded-xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] text-xs text-[#2D2235] dark:text-[#FFF8FB]"
                        />
                        <select
                          value={editDirection}
                          onChange={(e) => setEditDirection(e.target.value as PersonalDebtDirection)}
                          className="h-9 px-3 rounded-xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] text-xs text-[#2D2235] dark:text-[#FFF8FB]"
                        >
                          <option value="they_owe_me">Họ nợ mình</option>
                          <option value="i_owe_them">Mình nợ họ</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          placeholder="Ghi chú chung (tùy chọn)"
                          className="h-9 px-3 rounded-xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] text-xs text-[#2D2235] dark:text-[#FFF8FB]"
                        />
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[#6A5978] dark:text-[#A495B5] whitespace-nowrap shrink-0">
                            Hẹn trả:
                          </span>
                          <input
                            type="date"
                            value={editDueDate}
                            onChange={(e) => setEditDueDate(e.target.value)}
                            className="flex-1 min-w-0 h-9 px-2.5 rounded-xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] text-xs font-mono text-[#2D2235] dark:text-[#FFF8FB]"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingMeta(false)}
                          className="h-8 px-3 rounded-xl text-xs text-[#564664] hover:text-[#2D2235] dark:hover:text-[#FFF8FB]"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          className="h-8 px-3.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-display font-bold"
                        >
                          Lưu
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Big Current Running Balance + Share Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
                    <div>
                      <div className="text-xs font-medium text-[#564664] dark:text-[#A495B5]">
                        {displayBalance <= 0
                          ? 'Đã thanh toán hết'
                          : activeLedger.direction === 'they_owe_me'
                          ? 'Hiện còn nợ bạn'
                          : 'Bạn hiện còn nợ'}
                      </div>
                      <div className="flex items-baseline gap-2.5 mt-0.5">
                        <span
                          className={`text-3xl font-bold font-mono tabular-nums ${
                            displayBalance <= 0
                              ? 'text-teal-600 dark:text-teal-400'
                              : activeLedger.direction === 'they_owe_me'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-500 dark:text-rose-400'
                          }`}
                        >
                          {formatVND(displayBalance)}
                        </span>
                        {displayBalance > 0 && (
                          <span className="text-sm font-mono font-semibold text-[#8C7B9B] dark:text-[#8E7EA3]">
                            ({formatShortK(displayBalance)})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {displayBalance > 0 && activeLedger.direction === 'they_owe_me' && (
                        <button
                          type="button"
                          onClick={() => setShowReminderModal(true)}
                          className="h-10 px-3.5 rounded-2xl border border-amber-200 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/70 dark:hover:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-xs font-display font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <MessageSquareHeart className="w-3.5 h-3.5 shrink-0" />
                          Nhắc nợ khéo
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleCopyPlainNote}
                        className="h-10 px-3.5 rounded-2xl border border-rose-200/80 dark:border-[#3B2E4E] bg-white dark:bg-[#282035] hover:bg-rose-50 dark:hover:bg-[#322742] text-[#2D2235] dark:text-[#FFF8FB] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        {copiedNote ? (
                          <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-rose-500 dark:text-rose-300" />
                        )}
                        Sao chép sổ
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowSlipModal(true)}
                        className="hidden lg:inline-flex h-10 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.97] text-white text-xs font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.42)] items-center gap-1.5 transition-all whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {activeLedger.direction === 'they_owe_me'
                          ? 'Gửi phiếu & VietQR'
                          : 'Gửi phiếu đối chiếu'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* PENDING APPROVAL QUEUE FROM PUBLIC SLIP */}
                {pendingRequests.length > 0 && (() => {
                  const hasOnlyAddReqs = pendingRequests.every((r) => r.requestType === 'add');
                  const hasOnlySubReqs = pendingRequests.every((r) => r.requestType !== 'add');
                  return (
                    <div
                      className={`p-4 sm:p-5 border-b space-y-2.5 ${
                        hasOnlyAddReqs
                          ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-500/25'
                          : 'bg-teal-50/65 dark:bg-teal-950/25 border-teal-200/80 dark:border-teal-500/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div
                          className={`inline-flex items-center gap-1.5 text-xs font-display font-extrabold ${
                            hasOnlyAddReqs
                              ? 'text-amber-800 dark:text-amber-300'
                              : 'text-teal-800 dark:text-teal-300'
                          }`}
                        >
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>
                            {hasOnlyAddReqs
                              ? `Chờ duyệt ghi thêm nợ (${pendingRequests.length})`
                              : hasOnlySubReqs
                              ? `Chờ duyệt báo đã trả (${pendingRequests.length})`
                              : `Chờ phê duyệt từ link (${pendingRequests.length})`}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-medium truncate ${
                            hasOnlyAddReqs
                              ? 'text-amber-700/80 dark:text-amber-300/80'
                              : 'text-teal-700/80 dark:text-teal-300/80'
                          }`}
                        >
                          Từ link chia sẻ
                        </span>
                      </div>

                      <div className="space-y-2">
                        {pendingRequests.map((req) => {
                          const busy = processingReqId === req.id;
                          const isAddReq = req.requestType === 'add';
                          return (
                            <div
                              key={req.id}
                              className={`rounded-2xl bg-white dark:bg-[#201A29] border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                                isAddReq
                                  ? 'border-amber-200/80 dark:border-amber-500/30'
                                  : 'border-teal-200/80 dark:border-teal-500/30'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`font-mono text-sm font-bold whitespace-nowrap ${
                                      isAddReq
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-teal-600 dark:text-teal-400'
                                    }`}
                                  >
                                    {isAddReq ? '+' : '-'}
                                    {formatVND(req.amount)}
                                  </span>
                                  <span className="text-[11px] font-mono text-[#8C7B9B]">
                                    · {formatFullDate(req.entryDate)}
                                  </span>
                                </div>
                                <div className="text-xs text-[#564664] dark:text-[#C5B7D6] truncate mt-0.5">
                                  {req.note ||
                                    (isAddReq
                                      ? `${activeLedger.personName} yêu cầu ghi thêm nợ`
                                      : `${activeLedger.personName} báo đã trả`)}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => requestRejectPayment(req)}
                                  className="h-9 px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-display font-bold whitespace-nowrap transition-colors disabled:opacity-50"
                                >
                                  Từ chối
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleApproveRequest(req)}
                                  className={`h-9 px-3.5 rounded-xl text-white text-xs font-display font-bold inline-flex items-center gap-1 whitespace-nowrap shadow-xs transition-all disabled:opacity-50 ${
                                    isAddReq
                                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600'
                                      : 'bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {busy
                                      ? 'Đang xử lý...'
                                      : isAddReq
                                      ? 'Duyệt cộng nợ'
                                      : 'Duyệt trừ nợ'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* QUICK ONE-TAP +/- ENTRY COMPOSER (Like MIUI Notes, but automatic!) */}
                <form
                  onSubmit={handleAddEntry}
                  className="p-4 sm:p-5 bg-[#FFF7F3] dark:bg-[#191423] border-b border-rose-100/90 dark:border-[#332842] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    {/* Mobile active-mode indicator (mode switching lives on the FloatingDock) */}
                    <div
                      className={`lg:hidden inline-flex items-center gap-1.5 text-xs font-display font-extrabold ${
                        entryType === 'add'
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-teal-700 dark:text-teal-300'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          entryType === 'add' ? 'bg-amber-500' : 'bg-teal-500'
                        }`}
                      />
                      {entryType === 'add'
                        ? activeLedger.direction === 'they_owe_me'
                          ? 'Ghi thêm nợ (+)'
                          : 'Nợ thêm (+)'
                        : activeLedger.direction === 'they_owe_me'
                        ? 'Họ đã trả (-)'
                        : 'Mình đã trả (-)'}
                    </div>

                    {/* Desktop +/- mode toggle */}
                    <div className="hidden lg:grid grid-cols-2 gap-1 p-1 rounded-2xl bg-rose-100/60 dark:bg-[#231B2F] border border-rose-100/90 dark:border-[#332842]">
                      <button
                        type="button"
                        onClick={() => setEntryType('add')}
                        className={`h-9 px-3 rounded-xl text-xs font-display font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                          entryType === 'add'
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs'
                            : 'text-[#564664] dark:text-[#A495B5] hover:text-[#2D2235] dark:hover:text-[#FFF8FB]'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {activeLedger.direction === 'they_owe_me' ? 'Ghi thêm nợ (+)' : 'Nợ thêm (+)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryType('subtract')}
                        className={`h-9 px-3 rounded-xl text-xs font-display font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                          entryType === 'subtract'
                            ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-white shadow-xs'
                            : 'text-[#564664] dark:text-[#A495B5] hover:text-[#2D2235] dark:hover:text-[#FFF8FB]'
                        }`}
                      >
                        <Minus className="w-3.5 h-3.5" />
                        {activeLedger.direction === 'they_owe_me' ? 'Họ đã trả (-)' : 'Mình đã trả (-)'}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#8C7B9B] shrink-0" />
                      <input
                        type="date"
                        required
                        value={entryDate}
                        onChange={(e) => setEntryDate(e.target.value)}
                        className="h-9 px-2.5 rounded-xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] text-xs font-mono text-[#2D2235] dark:text-[#FFF8FB] focus:outline-none focus:ring-2 focus:ring-rose-400"
                      />
                    </div>
                  </div>

                  {/* Smart Amount & Note Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-6 relative">
                      <input
                        ref={amountInputRef}
                        type="text"
                        required
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        placeholder={
                          entryType === 'add'
                            ? 'VD: 15k hoặc 15000'
                            : 'VD: 50k hoặc 50 - 5 - 55'
                        }
                        className="w-full h-11 px-3.5 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] text-sm font-mono font-semibold text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
                      />
                    </div>
                    <div className="sm:col-span-6">
                      <input
                        type="text"
                        maxLength={150}
                        value={entryNote}
                        onChange={(e) => setEntryNote(e.target.value)}
                        placeholder={
                          entryType === 'add'
                            ? 'Lý do (VD: bánh mỳ, cà phê...)'
                            : 'Ghi chú (VD: chuyển khoản, tiền mặt...)'
                        }
                        className="w-full h-11 px-3.5 rounded-2xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
                      />
                    </div>
                  </div>

                  {/* 1-Tap Quick Amount Chips + Pay Full */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {QUICK_CHIPS.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => appendChipAmount(val)}
                        className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#261F33] border border-rose-100/90 dark:border-[#3B2E4E] hover:bg-rose-50 dark:hover:bg-[#322742] hover:border-rose-200 text-xs font-mono font-semibold text-[#2D2235] dark:text-[#FFF8FB] whitespace-nowrap shrink-0 transition-colors"
                      >
                        {entryType === 'add' ? '+' : '-'}
                        {val / 1000}k
                      </button>
                    ))}
                    {entryType === 'subtract' && displayBalance > 0 && (
                      <button
                        type="button"
                        onClick={() => setAmountInput(String(displayBalance))}
                        className="h-8 px-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-700 dark:text-teal-300 whitespace-nowrap shrink-0"
                      >
                        Trả hết ({formatShortK(displayBalance)})
                      </button>
                    )}
                    {amountInput && (
                      <button
                        type="button"
                        onClick={() => setAmountInput('')}
                        className="h-8 px-2 text-xs text-[#8C7B9B] hover:text-[#2D2235] dark:hover:text-[#FFF8FB] shrink-0"
                      >
                        Xóa
                      </button>
                    )}
                  </div>

                  {/* Live Math Equation Preview + Submit */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-0.5">
                    <div className="text-xs font-mono text-[#564664] dark:text-[#C5B7D6] min-w-0">
                      {parsedInput.items.length > 0 ? (
                        <span className="inline-flex items-center flex-wrap gap-1">
                          <span className="text-[#8C7B9B]">{formatShortK(displayBalance)}</span>
                          {parsedInput.items.map((v, i) => (
                            <span
                              key={i}
                              className={
                                entryType === 'add'
                                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                  : 'text-teal-600 dark:text-teal-400 font-semibold'
                              }
                            >
                              {entryType === 'add' ? '+' : '-'} {formatShortK(v)}
                            </span>
                          ))}
                          <span className="font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                            = {formatShortK(previewNextBalance)}
                          </span>
                          {parsedInput.items.length > 1 && (
                            <span className="text-[11px] font-sans text-[#8C7B9B]">
                              ({parsedInput.items.length} khoản)
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="font-sans text-[#8C7B9B] dark:text-[#8E7EA3] truncate block">
                          VD: <span className="font-mono">50 - 5 - 55</span> hoặc <span className="font-mono">15k</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={savingEntry || parsedInput.items.length === 0}
                      className={`h-10 px-4 rounded-2xl text-white text-xs font-display font-bold transition-all active:scale-[0.97] whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                        entryType === 'add'
                          ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 shadow-[0_6px_14px_-4px_rgba(245,158,11,0.45)]'
                          : 'bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 shadow-[0_6px_14px_-4px_rgba(20,184,166,0.45)]'
                      }`}
                    >
                      {savingEntry
                        ? 'Đang lưu...'
                        : parsedInput.total > 0
                        ? entryType === 'add'
                          ? `Ghi +${formatShortK(parsedInput.total)} → ${formatShortK(previewNextBalance)}`
                          : `Trừ -${formatShortK(parsedInput.total)} → ${formatShortK(previewNextBalance)}`
                        : entryType === 'add'
                        ? 'Ghi thêm nợ'
                        : 'Xác nhận trừ nợ'}
                    </button>
                  </div>
                </form>

                {/* View Mode Switcher (Structured Ledger vs Note Mode) */}
                <div className="px-4 sm:px-5 pt-3.5 pb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#564664] dark:text-[#A495B5]">
                    Lịch sử ghi chép ({entries.length})
                  </span>
                  <div className="inline-flex rounded-xl bg-rose-50/80 dark:bg-[#191423] p-0.5 border border-rose-100/80 dark:border-[#332842]">
                    <button
                      type="button"
                      onClick={() => setViewStyle('ledger')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        viewStyle === 'ledger'
                          ? 'bg-white dark:bg-[#2D243B] text-rose-600 dark:text-rose-300 shadow-xs'
                          : 'text-[#564664] dark:text-[#A495B5]'
                      }`}
                    >
                      Bảng chi tiết
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewStyle('note')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        viewStyle === 'note'
                          ? 'bg-white dark:bg-[#2D243B] text-rose-600 dark:text-rose-300 shadow-xs'
                          : 'text-[#564664] dark:text-[#A495B5]'
                      }`}
                    >
                      Dạng ghi chú
                    </button>
                  </div>
                </div>

                {/* Running Entries Body */}
                <div className="p-4 sm:p-5 pt-1">
                  {loadingEntries ? (
                    <ListLoadingSkeleton variant="entries" count={4} />
                  ) : entries.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#8C7B9B] dark:text-[#8E7EA3]">
                      Chưa có dòng ghi chép nào. Nhập số tiền ở khung phía trên để bắt đầu.
                    </div>
                  ) : viewStyle === 'note' ? (
                    /* Cozy Plum Note-Style View (Inspired directly by user's MIUI Notes workflow!) */
                    <div className="rounded-3xl bg-[#20182B] text-[#FFF8FB] p-4 sm:p-5 font-mono text-sm leading-relaxed space-y-1.5 border border-[#3B2E4E]">
                      <div className="font-display text-base font-extrabold text-rose-200 pb-1">
                        {activeLedger.personName}
                      </div>
                      {entries.map((item, idx) => {
                        const isFirstInit = idx === 0 && item.type === 'add';
                        return (
                          <div key={item.id} className="flex items-baseline justify-between gap-3">
                            <span className="text-[#D8CCE6]">
                              <span className="text-[#8E7EA3]">{formatShortDate(item.entryDate)}:</span>{' '}
                              {isFirstInit ? (
                                <span className="text-white font-semibold">
                                  {formatShortK(item.amount)}
                                </span>
                              ) : (
                                <span
                                  className={
                                    item.type === 'add'
                                      ? 'text-amber-300 font-semibold'
                                      : 'text-teal-300 font-semibold'
                                  }
                                >
                                  {item.type === 'add' ? '+' : '-'}
                                  {formatShortK(item.amount)}
                                </span>
                              )}
                              {item.note ? (
                                <span className="text-[#A495B5]"> ({item.note})</span>
                              ) : null}
                            </span>
                            {!isFirstInit && (
                              <span className="text-white font-semibold shrink-0 tabular-nums">
                                = {formatShortK(item.balanceAfter)}
                              </span>
                            )}
                          </div>
                        );
                      })}
                      <div className="pt-2.5 mt-2 border-t border-[#3B2E4E] flex items-center justify-between text-xs">
                        <span className="text-[#A495B5]">Hiện còn:</span>
                        <span
                          className={`text-sm font-bold ${
                            displayBalance <= 0 ? 'text-teal-300' : 'text-amber-300'
                          }`}
                        >
                          {formatVND(displayBalance)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    /* Structured Running-Balance Ledger (Swipe left to delete) */
                    <div className="divide-y divide-rose-100/80 dark:divide-[#332842] rounded-2xl border border-rose-100/90 dark:border-[#332842] overflow-hidden">
                      {[...entries].reverse().map((item) => {
                        const isAdd = item.type === 'add';
                        return (
                          <SwipeableListItem
                            key={item.id}
                            variant="row"
                            contentClassName="px-3.5 py-3"
                            actions={[
                              {
                                id: 'delete',
                                label: 'Xóa',
                                icon: Trash2,
                                tone: 'rose',
                                disabled: deletingEntryId === item.id,
                                onClick: () => requestDeleteEntry(item),
                              },
                            ]}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                    isAdd
                                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                                      : 'bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400'
                                  }`}
                                >
                                  {isAdd ? (
                                    <Plus className="w-4 h-4" />
                                  ) : (
                                    <Minus className="w-4 h-4" />
                                  )}
                                </div>

                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`text-sm font-mono font-bold tabular-nums whitespace-nowrap ${
                                        isAdd
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-teal-600 dark:text-teal-400'
                                      }`}
                                    >
                                      {isAdd ? '+' : '-'}
                                      {formatVND(item.amount)}
                                    </span>
                                    <span className="text-[11px] font-mono text-[#8C7B9B] whitespace-nowrap truncate">
                                      · {formatShortDate(item.entryDate)}
                                      {item.addedBy === 'debtor' ? ` · ${activeLedger.personName} gửi` : ''}
                                    </span>
                                  </div>
                                  {item.note && (
                                    <div className="text-xs text-[#564664] dark:text-[#C5B7D6] truncate mt-0.5">
                                      {item.note}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <div className="text-[10px] text-[#8C7B9B] whitespace-nowrap">Còn</div>
                                <div className="text-xs font-mono font-bold tabular-nums text-[#2D2235] dark:text-[#FFF8FB] whitespace-nowrap">
                                  {formatShortK(item.balanceAfter)}
                                </div>
                              </div>
                            </div>
                          </SwipeableListItem>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create New Person Ledger Modal */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#16121C]/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tạo sổ ghi nợ cá nhân mới"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-2xl overflow-hidden">
            <div className="sm:hidden w-10 h-1.5 bg-rose-200 dark:bg-[#3B2E4E] rounded-full mx-auto mt-3" />
            <div className="flex items-center justify-between px-5 pt-4 pb-3.5 border-b border-rose-100/90 dark:border-[#332842]">
              <div>
                <h3 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                  Mở sổ nợ cá nhân mới
                </h3>
                <p className="text-xs text-[#564664] dark:text-[#A495B5] mt-0.5">
                  Theo dõi riêng mọi khoản vay / mượn của một người
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label="Đóng"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#564664] hover:text-[#2D2235] dark:text-[#A495B5] dark:hover:text-[#FFF8FB] hover:bg-rose-50 dark:hover:bg-[#2D243B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateLedger} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
                  Tên người (VD: Lan Anh, Minh...)
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={80}
                  value={newPersonName}
                  onChange={(e) => setNewPersonName(e.target.value)}
                  placeholder="Nhập tên người..."
                  className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
                  Chiều công nợ
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewDirection('they_owe_me')}
                    className={`h-11 rounded-2xl border text-xs font-display font-bold transition-colors ${
                      newDirection === 'they_owe_me'
                        ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                        : 'border-rose-100/90 dark:border-[#332842] text-[#564664] dark:text-[#A495B5]'
                    }`}
                  >
                    Họ nợ mình
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewDirection('i_owe_them')}
                    className={`h-11 rounded-2xl border text-xs font-display font-bold transition-colors ${
                      newDirection === 'i_owe_them'
                        ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300'
                        : 'border-rose-100/90 dark:border-[#332842] text-[#564664] dark:text-[#A495B5]'
                    }`}
                  >
                    Mình nợ họ
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
                    Số nợ ban đầu (VD: 292k)
                  </label>
                  <input
                    type="text"
                    value={newInitialRaw}
                    onChange={(e) => setNewInitialRaw(e.target.value)}
                    placeholder="292k hoặc để trống"
                    className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm font-mono font-semibold text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                  {parsedNewInitial.total > 0 && (
                    <div className="text-[11px] font-mono text-teal-600 dark:text-teal-400 mt-1">
                      = {formatVND(parsedNewInitial.total)}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
                    Ngày ghi
                  </label>
                  <input
                    type="date"
                    required
                    value={newEntryDate}
                    onChange={(e) => setNewEntryDate(e.target.value)}
                    className="w-full h-11 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs font-mono text-[#2D2235] dark:text-[#FFF8FB] focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
                    Ngày hẹn trả (tùy chọn)
                  </label>
                  <input
                    type="date"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    className="w-full h-11 px-3 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-xs font-mono text-[#2D2235] dark:text-[#FFF8FB] focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
                    Ghi chú ban đầu (tùy chọn)
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="VD: Tiền ứng hôm đi chơi..."
                    className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                </div>
              </div>

              <div className="pt-1 pb-safe">
                <button
                  type="submit"
                  disabled={creating || !newPersonName.trim()}
                  className="w-full h-12 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.98] text-white text-sm font-display font-bold shadow-[0_8px_20px_-4px_rgba(244,63,94,0.45)] transition-all disabled:opacity-40"
                >
                  {creating ? 'Đang tạo sổ...' : 'Tạo sổ ghi nợ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Personal Debt Slip & VietQR Modal */}
      {showSlipModal && activeLedger && (
        <PersonalDebtSlipModal
          ledger={{ ...activeLedger, currentBalance: displayBalance }}
          entries={entries}
          onClose={() => setShowSlipModal(false)}
        />
      )}

      {/* Polite Debt Reminder & Shareable VietQR Card Modal */}
      {showReminderModal && activeLedger && (
        <SmartReminderModal
          open={showReminderModal}
          personName={activeLedger.personName}
          amount={displayBalance}
          direction={activeLedger.direction}
          initialDueDate={activeLedger.dueDate || ''}
          bankCode={profile?.bankCode}
          bankAccount={profile?.bankAccount}
          bankAccountName={profile?.bankAccountName}
          shareUrl={
            activeLedger.shareToken ? buildPersonalDebtShareUrl(activeLedger.shareToken) : null
          }
          onSaveDueDate={async (nextDate) => {
            if (!user) return;
            await updatePersonalDebtDueDate(user.uid, activeLedger, nextDate);
            pushToast({
              title: nextDate ? `Đã đặt hẹn trả ${formatFullDate(nextDate)}` : 'Đã xóa ngày hẹn trả',
              tone: 'success',
            });
          }}
          onClose={() => setShowReminderModal(false)}
        />
      )}

      {/* Adaptive Liquid Glass Floating Dock (changes between List view & Person Notebook view) */}
      <FloatingDock
        className="lg:hidden"
        ariaLabel={mobileDetailOpen && activeLedger ? 'Thao tác sổ nợ' : 'Điều hướng sổ nợ cá nhân'}
        items={
          mobileDetailOpen && activeLedger
            ? ([
                {
                  id: 'back',
                  label: 'Danh sách',
                  icon: ArrowLeft,
                  onClick: () => setMobileDetailOpen(false),
                },
                {
                  id: 'quick_add',
                  label: 'Thêm (+)',
                  icon: Plus,
                  active: entryType === 'add',
                  tone: 'amber',
                  onClick: () => {
                    setEntryType('add');
                    amountInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    setTimeout(() => amountInputRef.current?.focus(), 200);
                  },
                },
                {
                  id: 'quick_sub',
                  label: 'Trừ (-)',
                  icon: Minus,
                  active: entryType === 'subtract',
                  tone: 'teal',
                  onClick: () => {
                    setEntryType('subtract');
                    amountInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    setTimeout(() => amountInputRef.current?.focus(), 200);
                  },
                },
                {
                  id: 'qr_slip',
                  label: activeLedger.direction === 'they_owe_me' ? 'Phiếu QR' : 'Phiếu nợ',
                  icon: QrCode,
                  onClick: () => setShowSlipModal(true),
                },
              ] as DockItem[])
            : ([
                {
                  id: 'personal_home',
                  label: 'Bạn',
                  icon: User,
                  active: true,
                  badge: countOpen > 0 ? countOpen : undefined,
                  tone: 'rose',
                  onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
                },
                ...(onSwitchToGroups
                  ? [
                      {
                        id: 'switch_groups',
                        label: 'Nhóm',
                        icon: Users,
                        badge: groupCount > 0 ? groupCount : undefined,
                        onClick: onSwitchToGroups,
                      },
                    ]
                  : []),
                {
                  id: 'new_person',
                  label: 'Thêm sổ',
                  icon: UserPlus,
                  onClick: () => setShowNewModal(true),
                },
                ...(onOpenSettings
                  ? [
                      {
                        id: 'settings_tab',
                        label: 'Cài đặt',
                        icon: Settings,
                        tone: 'teal' as const,
                        onClick: onOpenSettings,
                      },
                    ]
                  : []),
              ] as DockItem[])
        }
      />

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
