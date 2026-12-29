import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Bell,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Receipt,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  askUnifiedAssistant,
  type AssistantContextSnapshot,
  type ParsedNaturalInput,
  type UnifiedAssistantResponse,
} from '../lib/aiSmartApi';
import { formatVND } from '../lib/splitting';
import {
  EXPENSE_CATEGORY_LABELS,
  type PersonalDebtLedger,
  type UserMembership,
} from '../types/models';

export const AI_ASSISTANT_NAME = 'ChiaAI';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  response?: UnifiedAssistantResponse;
  saved?: boolean;
  selectedGroupId?: string;
}

interface FabProps {
  onClick: () => void;
  hasBottomDock?: boolean;
}

/**
 * Single dedicated floating AI button (ChiaAI) positioned cleanly above the bottom dock on mobile
 * and bottom-right on desktop.
 */
export function ChiaAiFab({ onClick, hasBottomDock = true }: FabProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Mở trợ lý ${AI_ASSISTANT_NAME}`}
      className={`fixed right-3.5 sm:right-6 z-40 h-12 px-4 rounded-full bg-gradient-to-tr from-rose-500 via-fuchsia-500 to-violet-500 hover:from-rose-600 hover:via-fuchsia-600 hover:to-violet-600 active:scale-[0.96] text-white shadow-[0_12px_28px_-6px_rgba(217,70,239,0.52)] ring-1 ring-white/40 dark:ring-white/20 inline-flex items-center gap-2 transition-all ${
        hasBottomDock
          ? 'bottom-[calc(max(0.875rem,env(safe-area-inset-bottom))+4.85rem)] lg:bottom-6'
          : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))] lg:bottom-6'
      }`}
    >
      <Sparkles className="w-[18px] h-[18px] shrink-0" />
      <span className="font-display font-bold text-xs tracking-tight whitespace-nowrap">
        {AI_ASSISTANT_NAME}
      </span>
    </button>
  );
}

interface ModalProps {
  open: boolean;
  onClose: () => void;
  context: AssistantContextSnapshot;
  memberships: UserMembership[];
  activeGroupId: string | null;
  personalLedgers: PersonalDebtLedger[];
  canAddGroupExpense: boolean;
  isGuestMode?: boolean;
  onApplyGroupExpense: (groupId: string, parsed: ParsedNaturalInput) => Promise<void>;
  onApplyPersonalDebt: (parsed: ParsedNaturalInput) => Promise<void>;
  onOpenBillScanner: (groupId: string) => void;
  onOpenReminder: (ledger: PersonalDebtLedger) => void;
}

export function UnifiedAiAssistantModal({
  open,
  onClose,
  context,
  memberships,
  activeGroupId,
  personalLedgers,
  canAddGroupExpense,
  isGuestMode = false,
  onApplyGroupExpense,
  onApplyPersonalDebt,
  onOpenBillScanner,
  onOpenReminder,
}: ModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [toolPicker, setToolPicker] = useState<'none' | 'scan_group' | 'reminder_ledger'>('none');
  const [errorMsg, setErrorMsg] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  const openDebtors = useMemo(
    () => personalLedgers.filter((l) => l.direction === 'they_owe_me' && l.currentBalance > 0),
    [personalLedgers]
  );

  const defaultGroupId = activeGroupId || context.activeGroup?.id || memberships[0]?.groupId || '';

  useEffect(() => {
    if (!open) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      setToolPicker('none');
      return;
    }
    const t = window.setTimeout(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
    return () => window.clearTimeout(t);
  }, [open, messages.length, loading, toolPicker]);

  if (!open) return null;

  const submitQuery = async (raw: string) => {
    const clean = raw.trim();
    if (!clean || loading) return;

    setErrorMsg('');
    setToolPicker('none');
    setInputText('');

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const response = await askUnifiedAssistant({
        message: clean,
        context,
      });

      const resolvedGroupId =
        response.targetGroupId && memberships.some((m) => m.groupId === response.targetGroupId)
          ? response.targetGroupId
          : defaultGroupId;

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: response.reply,
        response,
        selectedGroupId: resolvedGroupId,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `${AI_ASSISTANT_NAME} đang bận, bạn thử lại nhé.`
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = () => {
    if (!speechSupported) {
      setErrorMsg('Trình duyệt chưa hỗ trợ nhập giọng nói. Bạn hãy gõ trực tiếp nhé.');
      return;
    }
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;

    setErrorMsg('');
    const rec = new Ctor();
    rec.lang = 'vi-VN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
      if (transcript) {
        setInputText(transcript);
        void submitQuery(transcript);
      }
    };
    rec.onerror = (ev) => {
      if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
        setErrorMsg('Không thu được giọng nói. Hãy kiểm tra quyền micro.');
      }
      setListening(false);
    };
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    try {
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg('Không khởi động được micro lúc này.');
    }
  };

  const handleTriggerScanShortcut = () => {
    if (!canAddGroupExpense && memberships.length === 0) {
      setErrorMsg('Hãy tạo hoặc mở một nhóm trước khi quét hóa đơn nhé.');
      return;
    }
    if (context.activeGroup?.id) {
      onClose();
      onOpenBillScanner(context.activeGroup.id);
      return;
    }
    if (memberships.length === 1) {
      onClose();
      onOpenBillScanner(memberships[0].groupId);
      return;
    }
    if (memberships.length === 0) {
      setErrorMsg('Bạn chưa có nhóm nào để quét hóa đơn. Hãy tạo nhóm mới trước nhé.');
      return;
    }
    setToolPicker((prev) => (prev === 'scan_group' ? 'none' : 'scan_group'));
  };

  const handleTriggerReminderShortcut = () => {
    if (isGuestMode) {
      setErrorMsg('Đăng nhập Google để dùng tính năng nhắc nợ Sổ cá nhân.');
      return;
    }
    if (openDebtors.length === 0) {
      setErrorMsg('Hiện chưa có sổ nợ cá nhân nào đang mở để nhắc.');
      return;
    }
    if (openDebtors.length === 1) {
      onClose();
      onOpenReminder(openDebtors[0]);
      return;
    }
    setToolPicker((prev) => (prev === 'reminder_ledger' ? 'none' : 'reminder_ledger'));
  };

  const handleConfirmParsed = async (msg: ChatMessage) => {
    const parsed = msg.response?.parsed;
    if (!parsed || savingMsgId) return;

    setSavingMsgId(msg.id);
    setErrorMsg('');
    try {
      if (msg.response?.mode === 'personal_debt' || parsed.intent === 'personal_debt') {
        if (isGuestMode) {
          setErrorMsg('Đăng nhập Google để lưu vào Sổ cá nhân.');
          return;
        }
        await onApplyPersonalDebt(parsed);
      } else {
        const targetGroupId = msg.selectedGroupId || defaultGroupId;
        if (!targetGroupId) {
          setErrorMsg('Hãy chọn hoặc tạo một nhóm trước khi lưu khoản chi.');
          return;
        }
        await onApplyGroupExpense(targetGroupId, parsed);
      }
      setMessages((prev) =>
        prev.map((item) => (item.id === msg.id ? { ...item, saved: true } : item))
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu dữ liệu lúc này.');
    } finally {
      setSavingMsgId(null);
    }
  };

  const quickPrompts = [
    'Tổng hợp công nợ của mình',
    context.activeGroup
      ? `Nhóm ${context.activeGroup.name} ai cần chuyển tiền?`
      : 'Ai đang nợ mình nhiều nhất?',
    'Ăn lẩu 640k mình trả chia đều',
    'Cho Minh mượn 300k hẹn thứ 6 trả',
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2D2235]/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Trợ lý ${AI_ASSISTANT_NAME}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[88vh] sm:max-h-[84vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1E1828] border border-rose-100/90 dark:border-[#342942] shadow-2xl overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-rose-200/80 dark:bg-[#3A2E4B]" />
        </div>

        {/* Header */}
        <div className="px-4 py-3 border-b border-rose-100/80 dark:border-[#2E243B] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-rose-500 via-fuchsia-500 to-violet-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                  {AI_ASSISTANT_NAME}
                </h2>
              </div>
              <p className="text-[11px] text-[#8C7B9B] truncate">
                Trợ lý chi tiêu, quét bill & sổ nợ thông minh
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setErrorMsg('');
                  setToolPicker('none');
                }}
                title="Làm mới hội thoại"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[#8C7B9B] hover:text-[#2D2235] dark:hover:text-[#FFF8FB] hover:bg-rose-50 dark:hover:bg-[#2C223B] transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng trợ lý"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[#8C7B9B] hover:text-[#2D2235] dark:hover:text-[#FFF8FB] hover:bg-rose-50 dark:hover:bg-[#2C223B] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Unified 4-in-1 AI Tool Shortcuts */}
        <div className="px-4 pt-3 pb-2.5 border-b border-rose-100/70 dark:border-[#2A2136] shrink-0">
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleTriggerScanShortcut}
              className="rounded-2xl py-2.5 px-1.5 bg-rose-50/90 dark:bg-rose-950/30 hover:bg-rose-100/90 dark:hover:bg-rose-950/50 border border-rose-200/70 dark:border-rose-900/50 flex flex-col items-center gap-1.5 transition-colors"
            >
              <Camera className="w-4 h-4 text-rose-500 dark:text-rose-300" />
              <span className="text-[11px] font-semibold text-[#2D2235] dark:text-[#FFF8FB] leading-tight text-center">
                Quét bill
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setToolPicker('none');
                setInputText('Ăn ');
                inputRef.current?.focus();
              }}
              className="rounded-2xl py-2.5 px-1.5 bg-amber-50/90 dark:bg-amber-950/25 hover:bg-amber-100/80 dark:hover:bg-amber-950/45 border border-amber-200/70 dark:border-amber-900/40 flex flex-col items-center gap-1.5 transition-colors"
            >
              <Receipt className="w-4 h-4 text-amber-600 dark:text-amber-300" />
              <span className="text-[11px] font-semibold text-[#2D2235] dark:text-[#FFF8FB] leading-tight text-center">
                Ghi chi
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setToolPicker('none');
                setInputText('Cho ');
                inputRef.current?.focus();
              }}
              className="rounded-2xl py-2.5 px-1.5 bg-violet-50/90 dark:bg-violet-950/30 hover:bg-violet-100/90 dark:hover:bg-violet-950/50 border border-violet-200/70 dark:border-violet-900/50 flex flex-col items-center gap-1.5 transition-colors"
            >
              <BookOpen className="w-4 h-4 text-violet-600 dark:text-violet-300" />
              <span className="text-[11px] font-semibold text-[#2D2235] dark:text-[#FFF8FB] leading-tight text-center">
                Ghi nợ
              </span>
            </button>

            <button
              type="button"
              onClick={handleTriggerReminderShortcut}
              className="rounded-2xl py-2.5 px-1.5 bg-teal-50/90 dark:bg-teal-950/25 hover:bg-teal-100/80 dark:hover:bg-teal-950/45 border border-teal-200/70 dark:border-teal-900/40 flex flex-col items-center gap-1.5 transition-colors"
            >
              <Bell className="w-4 h-4 text-teal-600 dark:text-teal-300" />
              <span className="text-[11px] font-semibold text-[#2D2235] dark:text-[#FFF8FB] leading-tight text-center">
                Nhắc nợ
              </span>
            </button>
          </div>

          {/* Inline picker for Scan Group or Reminder Debtor */}
          {toolPicker === 'scan_group' && (
            <div className="mt-2.5 p-2.5 rounded-2xl bg-[#FFF9F6] dark:bg-[#261F33] border border-rose-200/70 dark:border-[#3A2E4B]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                  Chọn nhóm để quét hóa đơn
                </span>
                <button
                  type="button"
                  onClick={() => setToolPicker('none')}
                  className="text-[11px] text-[#8C7B9B] hover:text-[#2D2235]"
                >
                  Đóng
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {memberships.map((m) => (
                  <button
                    key={m.groupId}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBillScanner(m.groupId);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#1E1828] border border-rose-200/80 dark:border-[#3A2E4B] hover:border-rose-400 text-xs font-semibold text-[#2D2235] dark:text-[#FFF8FB] inline-flex items-center gap-1.5"
                  >
                    <Users className="w-3.5 h-3.5 text-rose-500" />
                    <span className="truncate max-w-[160px]">{m.groupName}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {toolPicker === 'reminder_ledger' && (
            <div className="mt-2.5 p-2.5 rounded-2xl bg-[#FFF9F6] dark:bg-[#261F33] border border-teal-200/70 dark:border-[#3A2E4B]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                  Chọn người cần soạn tin nhắc nợ
                </span>
                <button
                  type="button"
                  onClick={() => setToolPicker('none')}
                  className="text-[11px] text-[#8C7B9B] hover:text-[#2D2235]"
                >
                  Đóng
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {openDebtors.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenReminder(l);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#1E1828] border border-teal-200/80 dark:border-[#3A2E4B] hover:border-teal-400 text-xs font-semibold text-[#2D2235] dark:text-[#FFF8FB] inline-flex items-center gap-1.5"
                  >
                    <span className="truncate max-w-[120px]">{l.personName}</span>
                    <span className="font-mono text-[11px] text-teal-600 dark:text-teal-300">
                      {formatVND(l.currentBalance)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Conversation Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 min-h-[220px]">
          {messages.length === 0 ? (
            <div className="space-y-3">
              <div className="rounded-2xl rounded-tl-md bg-[#FFF8F5] dark:bg-[#261F33] border border-rose-100/90 dark:border-[#352A46] p-3.5 text-sm text-[#2D2235] dark:text-[#F8F1FB] leading-relaxed">
                Chào bạn! Mình là <span className="font-bold text-rose-600 dark:text-rose-300">{AI_ASSISTANT_NAME}</span>. Bạn có thể nói hoặc nhắn bất kỳ yêu cầu nào: ghi chi tiêu nhóm, ghi sổ nợ, quét hóa đơn, soạn nhắc nợ hoặc hỏi tổng kết tài chính.
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[#8C7B9B] px-0.5">
                  Gợi ý nhanh
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void submitQuery(prompt)}
                      className="text-left px-3 py-2 rounded-2xl bg-white dark:bg-[#241D30] hover:bg-rose-50 dark:hover:bg-[#2D243C] border border-rose-100 dark:border-[#342942] text-xs font-medium text-[#564664] dark:text-[#DCD2EA] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              const resp = msg.response;
              const parsed = resp?.parsed;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-2`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'rounded-tr-md bg-gradient-to-r from-rose-500 to-fuchsia-500 text-white'
                        : 'rounded-tl-md bg-[#FFF8F5] dark:bg-[#261F33] border border-rose-100/90 dark:border-[#352A46] text-[#2D2235] dark:text-[#F8F1FB]'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {/* Interactive Confirm Card for Parsed Expense / Personal Debt */}
                  {!isUser && parsed && parsed.amount > 0 && (
                    <div className="w-full max-w-[94%] rounded-2xl bg-white dark:bg-[#231C30] border border-rose-200/80 dark:border-[#3A2E4B] p-3 space-y-2.5 shadow-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-violet-600 dark:text-violet-300">
                            {resp?.mode === 'personal_debt'
                              ? parsed.debtEntryType === 'subtract'
                                ? 'Sổ cá nhân · Trừ nợ'
                                : parsed.debtDirection === 'i_owe_them'
                                ? 'Sổ cá nhân · Mình nợ họ'
                                : 'Sổ cá nhân · Họ nợ mình'
                              : `Chi tiêu nhóm · ${EXPENSE_CATEGORY_LABELS[parsed.category] || 'Khác'}`}
                          </div>
                          <div className="text-sm font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate mt-0.5">
                            {resp?.mode === 'personal_debt' && parsed.personName
                              ? `${parsed.personName} — ${parsed.title}`
                              : parsed.title}
                          </div>
                        </div>
                        <div className="text-sm font-bold font-mono tabular-nums text-rose-600 dark:text-rose-300 shrink-0">
                          {formatVND(parsed.amount)}
                        </div>
                      </div>

                      <div className="text-[11px] text-[#564664] dark:text-[#B9AACB] flex flex-wrap gap-x-3 gap-y-1">
                        {resp?.mode === 'group_expense' && parsed.paidByName && (
                          <span>Người trả: {parsed.paidByName}</span>
                        )}
                        {resp?.mode === 'group_expense' && parsed.excludedNames?.length > 0 && (
                          <span>Trừ: {parsed.excludedNames.join(', ')}</span>
                        )}
                        {parsed.dueDate && <span>Hẹn trả: {parsed.dueDate}</span>}
                      </div>

                      {/* Group picker if saving a group expense */}
                      {resp?.mode === 'group_expense' && memberships.length > 0 && !msg.saved && (
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] font-semibold text-[#8C7B9B] shrink-0">
                            Lưu vào nhóm:
                          </label>
                          <select
                            value={msg.selectedGroupId || defaultGroupId}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              setMessages((prev) =>
                                prev.map((item) =>
                                  item.id === msg.id ? { ...item, selectedGroupId: nextId } : item
                                )
                              );
                            }}
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-[#FFF8F5] dark:bg-[#1B1524] border border-rose-200/80 dark:border-[#3A2E4B] text-xs font-semibold text-[#2D2235] dark:text-[#FFF8FB]"
                          >
                            {memberships.map((m) => (
                              <option key={m.groupId} value={m.groupId}>
                                {m.groupName}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {msg.saved ? (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-teal-600 dark:text-teal-300">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Đã lưu thành công</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={savingMsgId === msg.id}
                          onClick={() => void handleConfirmParsed(msg)}
                          className="w-full h-9 rounded-xl bg-gradient-to-r from-rose-500 to-fuchsia-500 hover:from-rose-600 hover:to-fuchsia-600 text-white text-xs font-display font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          {savingMsgId === msg.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {savingMsgId === msg.id ? 'Đang lưu...' : 'Xác nhận & Lưu ngay'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* One-tap launcher for open_scanner / open_reminder commands */}
                  {!isUser && resp?.mode === 'open_scanner' && (
                    <button
                      type="button"
                      onClick={() => {
                        const gid = msg.selectedGroupId || defaultGroupId;
                        if (gid) {
                          onClose();
                          onOpenBillScanner(gid);
                        } else {
                          handleTriggerScanShortcut();
                        }
                      }}
                      className="h-9 px-3.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-display font-bold inline-flex items-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Mở camera quét hóa đơn</span>
                    </button>
                  )}

                  {!isUser && resp?.mode === 'open_reminder' && (
                    <button
                      type="button"
                      onClick={() => {
                        const ledger =
                          personalLedgers.find((l) => l.id === resp.targetLedgerId) ||
                          openDebtors[0];
                        if (ledger) {
                          onClose();
                          onOpenReminder(ledger);
                        }
                      }}
                      className="h-9 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-display font-bold inline-flex items-center gap-1.5"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>Mở mẫu nhắc nợ khéo</span>
                    </button>
                  )}
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#8C7B9B] px-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-fuchsia-500" />
              <span>{AI_ASSISTANT_NAME} đang xử lý...</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Bottom Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuery(inputText);
          }}
          className="px-3.5 pt-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-rose-100/80 dark:border-[#2E243B] bg-white/95 dark:bg-[#1E1828]/95 shrink-0"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={listening ? 'Dừng ghi âm' : 'Nói với trợ lý'}
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-all ${
                listening
                  ? 'bg-rose-500 text-white shadow-md'
                  : 'bg-[#FFF5F2] dark:bg-[#2A2238] text-rose-500 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-[#342A46]'
              }`}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                listening
                  ? 'Đang nghe giọng nói tiếng Việt...'
                  : `Nhắn hoặc ra lệnh cho ${AI_ASSISTANT_NAME}...`
              }
              className="flex-1 min-w-0 h-11 px-3.5 rounded-2xl bg-[#FFF8F5] dark:bg-[#261F33] border border-rose-100 dark:border-[#352A46] text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-fuchsia-400"
            />

            <button
              type="submit"
              disabled={loading || !inputText.trim()}
              aria-label="Gửi yêu cầu"
              className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-rose-500 via-fuchsia-500 to-violet-500 text-white flex items-center justify-center shrink-0 disabled:opacity-40 active:scale-[0.96] transition-all"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
