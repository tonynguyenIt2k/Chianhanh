import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { parseNaturalTextWithAI, type ParsedNaturalInput } from '../lib/aiSmartApi';
import { formatVND } from '../lib/splitting';
import { EXPENSE_CATEGORY_LABELS } from '../types/models';

interface Props {
  mode: 'group' | 'personal';
  memberNames?: string[];
  currentUserName?: string;
  placeholder?: string;
  onApplyParsed: (parsed: ParsedNaturalInput) => Promise<void>;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

const EXAMPLE_PROMPTS = {
  group: [
    'Ăn lẩu 640k mình trả, chia đều cả nhóm',
    'Trà sữa 185k, chia đều trừ Lan',
    'Grab sân bay 220k',
  ],
  personal: [
    'Cho Minh mượn 500k hẹn thứ 6 trả',
    'Lan vừa trả 200k tiền ăn',
    'Mình nợ Hùng 350k tiền vé xem phim',
  ],
};

export function SmartQuickAddBar({
  mode,
  memberNames = [],
  currentUserName = '',
  placeholder,
  onApplyParsed,
}: Props) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedNaturalInput | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  const startOrStopVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as Record<string, new () => SpeechRecognitionLike>;
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setError('Trình duyệt hiện tại chưa hỗ trợ nhập giọng nói. Bạn có thể gõ trực tiếp câu mô tả.');
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = 'vi-VN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setText(transcript);
          setError(null);
          void runParse(transcript);
        }
      };
      rec.onerror = () => {
        setListening(false);
        setError('Không thu được giọng nói. Hãy kiểm tra quyền micro và thử lại.');
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      setError(null);
      rec.start();
    } catch {
      setListening(false);
      setError('Không thể bật micro lúc này.');
    }
  };

  const runParse = async (rawInput?: string) => {
    const query = (rawInput ?? text).trim();
    if (query.length < 2) return;
    setParsing(true);
    setError(null);
    try {
      const result = await parseNaturalTextWithAI({
        text: query,
        mode,
        memberNames,
        currentUserName,
      });
      if (result.amount <= 0) {
        setError('AI chưa nhận diện được số tiền. Hãy thử ghi rõ ví dụ "185k" hoặc "500.000".');
        setParsed(null);
      } else {
        setParsed(result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể phân tích câu nhập.');
      setParsed(null);
    } finally {
      setParsing(false);
    }
  };

  const handleConfirm = async () => {
    if (!parsed) return;
    setSaving(true);
    setError(null);
    try {
      await onApplyParsed(parsed);
      setParsed(null);
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu dữ liệu.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white/90 dark:bg-[#211A2E]/90 border border-rose-200/75 dark:border-white/10 p-3 space-y-2.5 cute-card">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runParse();
        }}
        className="flex items-center gap-2"
      >
        <div className="w-9 h-9 rounded-xl bg-rose-500/12 dark:bg-rose-400/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            placeholder ||
            (mode === 'group'
              ? 'Gõ hoặc nói: "Ăn lẩu 640k Hùng trả, chia đều trừ Lan"...'
              : 'Gõ hoặc nói: "Cho Minh mượn 500k hẹn thứ 6 trả"...')
          }
          className="flex-1 min-w-0 bg-transparent text-sm text-[#2D2235] dark:text-white placeholder:text-[#8E7EA0] focus:outline-none"
        />

        {speechSupported && (
          <button
            type="button"
            onClick={startOrStopVoice}
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              listening
                ? 'bg-rose-500 text-white'
                : 'bg-rose-50 dark:bg-white/5 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-white/10'
            }`}
            title={listening ? 'Dừng ghi âm' : 'Nói tiếng Việt'}
            aria-label={listening ? 'Dừng ghi âm' : 'Nói tiếng Việt'}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        )}

        <button
          type="submit"
          disabled={parsing || text.trim().length < 2}
          className="min-h-[40px] px-3.5 rounded-xl bg-rose-500 hover:bg-rose-600 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap"
        >
          {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          Phân tích
        </button>
      </form>

      {/* Subtle tap-to-try examples when empty */}
      {!parsed && !text && !listening && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-[11px] text-[#7D6C8C] dark:text-[#A99BB8] pl-11">
          <span className="shrink-0 font-medium">Ví dụ:</span>
          {EXAMPLE_PROMPTS[mode].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setText(sample);
                void runParse(sample);
              }}
              className="shrink-0 hover:text-rose-600 dark:hover:text-rose-300 underline decoration-dotted underline-offset-2 transition-colors"
            >
              “{sample}”
            </button>
          ))}
        </div>
      )}

      {listening && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-300 pl-11">
          Đang nghe tiếng Việt... Hãy đọc câu mô tả khoản chi hoặc khoản nợ.
        </p>
      )}

      {error && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-300 pl-11">{error}</p>
      )}

      {/* Parsed confirmation preview */}
      {parsed && (
        <div className="rounded-2xl bg-rose-50/70 dark:bg-white/[0.04] border border-rose-200/70 dark:border-white/10 p-3.5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-sm font-bold text-[#2D2235] dark:text-white">
                  {parsed.intent === 'personal_debt'
                    ? `${parsed.personName || 'Người liên quan'} · ${
                        parsed.debtEntryType === 'subtract'
                          ? 'Trả bớt nợ'
                          : parsed.debtDirection === 'they_owe_me'
                          ? 'Họ nợ mình'
                          : 'Mình nợ họ'
                      }`
                    : parsed.title}
                </span>
                <span className="text-sm font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-300">
                  {formatVND(parsed.amount)}
                </span>
              </div>
              <div className="text-xs text-[#6B5B78] dark:text-[#B5A7C4] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {parsed.intent === 'group_expense' ? (
                  <>
                    <span>{EXPENSE_CATEGORY_LABELS[parsed.category]}</span>
                    {parsed.paidByName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Trả bởi: {parsed.paidByName}</span>
                      </>
                    )}
                    {parsed.excludedNames.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Không tính: {parsed.excludedNames.join(', ')}</span>
                      </>
                    )}
                    {parsed.participantNames.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Chia cho: {parsed.participantNames.join(', ')}</span>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <span>{parsed.title}</span>
                    {parsed.dueDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Hẹn trả: {parsed.dueDate}</span>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setParsed(null)}
              className="p-1.5 text-[#7D6C8C] hover:text-[#2D2235] dark:hover:text-white shrink-0"
              aria-label="Hủy kết quả"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setParsed(null)}
              className="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-[#6B5B78] dark:text-[#B8ABC7] hover:bg-white/60 dark:hover:bg-white/5"
            >
              Sửa lại câu
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirm}
              className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Lưu ngay
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
