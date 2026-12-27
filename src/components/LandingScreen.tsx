import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  History,
  Link2,
  Moon,
  Plus,
  Minus,
  QrCode,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatVND } from '../lib/splitting';
import { CuteBrandMark, getAvatarInitials, getPastelAvatarClass } from './CuteBrandMark';

interface ScenarioMember {
  name: string;
  paid: number;
}

interface GroupScenario {
  id: string;
  label: string;
  title: string;
  members: ScenarioMember[];
}

const GROUP_SCENARIOS: GroupScenario[] = [
  {
    id: 'lau',
    label: 'Lẩu cuối tuần',
    title: 'Lẩu hải sản & trà sữa',
    members: [
      { name: 'Minh Khôi', paid: 960_000 },
      { name: 'Lan Anh', paid: 240_000 },
      { name: 'Tuấn Đạt', paid: 0 },
    ],
  },
  {
    id: 'dalat',
    label: 'Đà Lạt 3N2Đ',
    title: 'Homestay, xe & ăn uống',
    members: [
      { name: 'Minh Khôi', paid: 2_850_000 },
      { name: 'Lan Anh', paid: 1_350_000 },
      { name: 'Tuấn Đạt', paid: 600_000 },
    ],
  },
  {
    id: 'tiec',
    label: 'Tiệc công ty',
    title: 'Liên hoan team quý IV',
    members: [
      { name: 'Minh Khôi', paid: 1_500_000 },
      { name: 'Lan Anh', paid: 1_800_000 },
      { name: 'Tuấn Đạt', paid: 300_000 },
    ],
  },
];

interface DemoLedgerEntry {
  id: string;
  date: string;
  note: string;
  delta: number;
  byDebtor?: boolean;
}

const INITIAL_LEDGER_ENTRIES: DemoLedgerEntry[] = [
  { id: 'e1', date: '25/12', note: 'Trà sữa & bánh mì', delta: 120_000 },
  { id: 'e2', date: '26/12', note: 'Đặt xe đi làm', delta: 85_000, byDebtor: true },
  { id: 'e3', date: '27/12', note: 'Chuyển khoản bớt', delta: -50_000 },
];

/** Smoothly animates VND figures when preview presets or entries change */
function AnimatedCurrency({
  value,
  signed = false,
  className = '',
}: {
  value: number;
  signed?: boolean;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const startVal = currentRef.current;
    const endVal = value;
    if (startVal === endVal) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      currentRef.current = endVal;
      setDisplay(endVal);
      return;
    }

    let frameId = 0;
    const duration = 300;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + (endVal - startVal) * eased);
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [value]);

  const absFormatted = formatVND(Math.abs(display));
  const text = signed
    ? display > 0
      ? `+${absFormatted}`
      : display < 0
      ? `-${absFormatted}`
      : absFormatted
    : formatVND(display);

  return <span className={`tabular-nums ${className}`}>{text}</span>;
}

/** Gentle, once-only scroll reveal using IntersectionObserver */
function RevealBlock({
  children,
  className = '',
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -32px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`landing-reveal ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function LandingScreen() {
  const { signInWithGoogle, signingIn, theme, toggleTheme } = useApp();

  // Hero live preview state: Group settlement vs Personal running debt
  const [previewTab, setPreviewTab] = useState<'group' | 'personal'>('group');
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [ledgerEntries, setLedgerEntries] = useState<DemoLedgerEntry[]>(INITIAL_LEDGER_ENTRIES);
  const [demoAllowDebtorAdd, setDemoAllowDebtorAdd] = useState(true);

  const activeScenario = GROUP_SCENARIOS[scenarioIndex];

  const groupCalc = useMemo(() => {
    const total = activeScenario.members.reduce((sum, m) => sum + m.paid, 0);
    const perPerson = Math.round(total / activeScenario.members.length);
    const rows = activeScenario.members.map((m) => ({
      ...m,
      net: m.paid - perPerson,
    }));
    const transferCount = rows.filter((r) => r.net < 0).length;
    return { total, perPerson, rows, transferCount };
  }, [activeScenario]);

  const personalBalance = useMemo(
    () => ledgerEntries.reduce((sum, item) => sum + item.delta, 0),
    [ledgerEntries]
  );

  const handleDemoLedgerAction = (delta: number) => {
    const isAdd = delta > 0;
    const entry: DemoLedgerEntry = {
      id: `${Date.now()}-${Math.random()}`,
      date: 'Hôm nay',
      note: isAdd
        ? demoAllowDebtorAdd
          ? 'Tự ghi thêm cà phê'
          : 'Ghi thêm khoản mới'
        : 'Trả bớt qua VietQR',
      delta,
      byDebtor: isAdd && demoAllowDebtorAdd,
    };
    setLedgerEntries((prev) => [entry, ...prev].slice(0, 4));
  };

  return (
    <div className="min-h-dvh text-[#2D2235] dark:text-[#F8F3FC] flex flex-col selection:bg-rose-200/70 dark:selection:bg-rose-500/30">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FFF9F5]/82 dark:bg-[#15111B]/82 backdrop-blur-xl border-b border-rose-100/80 dark:border-[#2C2238]/90 transition-colors">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-lg font-display font-extrabold tracking-tight text-[#2D2235] dark:text-[#FFF8FB] whitespace-nowrap shrink-0"
          >
            <CuteBrandMark size="md" />
            ChiaNhanh
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#6C5A7A] dark:text-[#B9AAC8]">
            <a
              href="#tinh-nang"
              className="landing-nav-link hover:text-[#2D2235] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Chia nhóm
            </a>
            <a
              href="#so-no"
              className="landing-nav-link hover:text-[#2D2235] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sổ nợ cá nhân
            </a>
            <a
              href="#quy-trinh"
              className="landing-nav-link hover:text-[#2D2235] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Quy trình
            </a>
            <a
              href="#minh-bach"
              className="landing-nav-link hover:text-[#2D2235] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Minh bạch
            </a>
          </nav>

          <button
            type="button"
            disabled={signingIn}
            onClick={signInWithGoogle}
            className="h-10 px-5 rounded-xl bg-[#2D2235] dark:bg-rose-500 hover:bg-[#1E1624] dark:hover:bg-rose-600 active:scale-[0.98] text-white text-xs font-display font-bold shadow-xs transition-all duration-200 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            {signingIn ? 'Đang kết nối...' : 'Đăng nhập Google'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 overflow-x-clip">
        {/* HERO SECTION */}
        <section className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-12 pb-14 lg:pt-20 lg:pb-20">
          {/* Calm ambient glow layers */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-6 right-0 w-[26rem] h-[26rem] rounded-full bg-rose-300/20 dark:bg-rose-500/12 blur-3xl landing-aurora-a"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-36 right-44 w-[20rem] h-[20rem] rounded-full bg-teal-300/18 dark:bg-teal-400/10 blur-3xl landing-aurora-b"
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Left Value Proposition */}
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-6">
                <div
                  className="landing-hero-enter flex items-center justify-between gap-3"
                  style={{ animationDelay: '0ms' }}
                >
                  <div className="text-xs font-semibold text-rose-600/90 dark:text-rose-300 flex items-center gap-2 min-w-0 truncate">
                    <span>Chia nhóm</span>
                    <span aria-hidden="true" className="opacity-45">·</span>
                    <span>Sổ nợ cá nhân</span>
                    <span aria-hidden="true" className="opacity-45">·</span>
                    <span>VietQR chuẩn số tiền</span>
                  </div>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label="Đổi chế độ sáng tối"
                    className="h-9 px-3 rounded-xl border border-rose-200/80 dark:border-[#342942] bg-white/85 dark:bg-[#221B2D] text-xs font-semibold text-[#5E4D6B] dark:text-[#D9CCE6] inline-flex items-center gap-1.5 hover:border-rose-300 dark:hover:border-rose-400/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {theme === 'light' ? (
                      <Moon className="w-3.5 h-3.5 text-violet-500" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    {theme === 'light' ? 'Tối' : 'Sáng'}
                  </button>
                </div>

                <h1
                  className="landing-hero-enter text-[clamp(2.25rem,4.3vw,3.55rem)] font-display font-extrabold tracking-tight text-[#2D2235] dark:text-[#FFF8FB] leading-[1.09] [text-wrap:balance]"
                  style={{ animationDelay: '70ms' }}
                >
                  Chia tiền nhóm rõ ràng, giữ sổ nợ cá nhân chuẩn từng đồng.
                </h1>

                <p
                  className="landing-hero-enter text-base sm:text-[17px] text-[#665575] dark:text-[#B9AAC8] leading-relaxed max-w-xl"
                  style={{ animationDelay: '140ms' }}
                >
                  Cộng tổng khoản chi của cả nhóm rồi tự bù trừ ai cần trả, ai được hoàn lại. Ghi sổ nợ cá nhân từng ngày, xuất mã VietQR và gửi link để bạn bè xem hoặc tự ghi thêm nợ không cần đăng nhập.
                </p>
              </div>

              <div
                className="landing-hero-enter space-y-5"
                style={{ animationDelay: '210ms' }}
              >
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={signInWithGoogle}
                    className="group h-12 px-6 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.98] text-white text-sm font-display font-bold shadow-[0_12px_24px_-8px_rgba(244,63,94,0.48)] inline-flex items-center justify-center gap-2 transition-all duration-200 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    {signingIn ? 'Đang đăng nhập...' : 'Bắt đầu miễn phí ngay'}
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                  <a
                    href="#quy-trinh"
                    className="h-12 px-5 rounded-2xl border border-rose-200/85 dark:border-[#342942] bg-white/90 dark:bg-[#211A2B] text-[#4C3D58] dark:text-[#E5DAF0] hover:bg-rose-50/70 dark:hover:bg-[#2A2237] text-sm font-semibold inline-flex items-center justify-center transition-colors duration-200 whitespace-nowrap shrink-0"
                  >
                    Xem quy trình 3 bước
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#7E6C8E] dark:text-[#A495B5]">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Miễn phí trọn đời
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Đồng bộ thời gian thực
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Người xem link không cần đăng nhập
                  </span>
                </div>
              </div>
            </div>

            {/* Right Interactive Live Product Showcase */}
            <div
              className="landing-hero-enter lg:col-span-6 flex flex-col"
              style={{ animationDelay: '160ms' }}
            >
              <div className="flex-1 rounded-3xl bg-white/95 dark:bg-[#1E1828]/95 backdrop-blur-md border border-rose-200/70 dark:border-[#332842] cute-card p-5 sm:p-6 flex flex-col justify-between space-y-5">
                {/* Sliding Segmented Mode Switcher */}
                <div className="space-y-4">
                  <div className="relative grid grid-cols-2 p-1 rounded-2xl bg-rose-50/90 dark:bg-[#14101B] border border-rose-100/90 dark:border-[#2C2238]">
                    <div
                      aria-hidden="true"
                      className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-white dark:bg-[#292136] shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        previewTab === 'personal' ? 'translate-x-full' : 'translate-x-0'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setPreviewTab('group')}
                      className={`relative z-10 h-9 rounded-xl text-xs font-display font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        previewTab === 'group'
                          ? 'text-[#2D2235] dark:text-white'
                          : 'text-[#7C6A8B] dark:text-[#A495B5]'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      Chia nhóm
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('personal')}
                      className={`relative z-10 h-9 rounded-xl text-xs font-display font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        previewTab === 'personal'
                          ? 'text-[#2D2235] dark:text-white'
                          : 'text-[#7C6A8B] dark:text-[#A495B5]'
                      }`}
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      Sổ nợ cá nhân
                    </button>
                  </div>

                  {previewTab === 'group' ? (
                    <div key="group-panel" className="list-item-enter space-y-4">
                      {/* Scenario preset buttons */}
                      <div className="flex items-center gap-2">
                        {GROUP_SCENARIOS.map((sc, idx) => (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => setScenarioIndex(idx)}
                            className={`flex-1 h-9 px-2.5 rounded-xl text-xs font-semibold transition-all duration-200 active:scale-[0.98] whitespace-nowrap truncate cursor-pointer ${
                              scenarioIndex === idx
                                ? 'bg-[#2D2235] dark:bg-rose-500 text-white shadow-xs'
                                : 'bg-rose-50/80 dark:bg-[#271F34] text-[#6A5778] dark:text-[#CFC2DF] hover:bg-rose-100/80 dark:hover:bg-[#312740]'
                            }`}
                          >
                            {sc.label}
                          </button>
                        ))}
                      </div>

                      {/* Group totals strip */}
                      <div className="flex items-end justify-between gap-4 pt-1">
                        <div className="min-w-0">
                          <div className="text-xs text-[#847292] dark:text-[#A495B5]">
                            Tổng chi cả nhóm · {activeScenario.members.length} thành viên
                          </div>
                          <div className="text-base font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate mt-0.5">
                            {activeScenario.title}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[11px] text-[#847292] dark:text-[#A495B5]">
                            Mỗi người{' '}
                            <AnimatedCurrency
                              value={groupCalc.perPerson}
                              className="font-mono font-semibold text-[#5E4D6B] dark:text-[#D9CCE6]"
                            />
                          </div>
                          <AnimatedCurrency
                            value={groupCalc.total}
                            className="font-mono text-lg font-bold text-rose-500 dark:text-rose-400"
                          />
                        </div>
                      </div>

                      {/* Member settlement breakdown */}
                      <div className="divide-y divide-rose-100/80 dark:divide-[#2D233B] border-t border-b border-rose-100/80 dark:border-[#2D233B]">
                        {groupCalc.rows.map((member) => {
                          const isReceive = member.net > 0;
                          const isEven = member.net === 0;
                          return (
                            <div
                              key={member.name}
                              className="py-3 flex items-center justify-between gap-3 text-sm"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-8 h-8 rounded-full text-[11px] font-display font-bold flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                                    member.name
                                  )}`}
                                >
                                  {getAvatarInitials(member.name)}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#2D2235] dark:text-[#F8F3FC] truncate">
                                    {member.name}
                                  </div>
                                  <div className="text-xs text-[#847292] dark:text-[#A495B5] font-mono tabular-nums">
                                    Đã chi {formatVND(member.paid)}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <AnimatedCurrency
                                  value={member.net}
                                  signed
                                  className={`font-mono text-sm font-bold ${
                                    isReceive
                                      ? 'text-teal-600 dark:text-teal-400'
                                      : isEven
                                      ? 'text-[#7C6A8B] dark:text-[#A495B5]'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                />
                                <div className="text-[11px] text-[#847292] dark:text-[#A495B5]">
                                  {isReceive ? 'Được hoàn lại' : isEven ? 'Đã cân bằng' : 'Cần trả thêm'}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div key="personal-panel" className="list-item-enter space-y-4">
                      {/* Personal ledger summary header */}
                      <div className="flex items-center justify-between gap-3 pt-0.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-full text-xs font-display font-bold flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                              'Minh Anh'
                            )}`}
                          >
                            MA
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-display font-bold text-[#2D2235] dark:text-[#FFF8FB] truncate">
                              Sổ nợ · Minh Anh
                            </div>
                            <div className="text-xs text-[#847292] dark:text-[#A495B5]">
                              Cộng (+) trừ (-) trực tiếp theo ngày
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[11px] text-[#847292] dark:text-[#A495B5]">
                            Số dư hiện tại
                          </div>
                          <AnimatedCurrency
                            value={personalBalance}
                            className="font-mono text-lg font-bold text-rose-500 dark:text-rose-400"
                          />
                        </div>
                      </div>

                      {/* Quick interactive + / - buttons */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDemoLedgerAction(50_000)}
                          className="flex-1 h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 active:scale-[0.98] text-rose-600 dark:text-rose-300 text-xs font-mono font-bold inline-flex items-center justify-center gap-1 transition-all whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          50k
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDemoLedgerAction(100_000)}
                          className="flex-1 h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 active:scale-[0.98] text-rose-600 dark:text-rose-300 text-xs font-mono font-bold inline-flex items-center justify-center gap-1 transition-all whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          100k
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDemoLedgerAction(-100_000)}
                          className="flex-1 h-9 px-3 rounded-xl bg-teal-50 dark:bg-teal-500/15 hover:bg-teal-100 dark:hover:bg-teal-500/25 active:scale-[0.98] text-teal-700 dark:text-teal-300 text-xs font-mono font-bold inline-flex items-center justify-center gap-1 transition-all whitespace-nowrap cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                          Trả 100k
                        </button>
                      </div>

                      {/* Live toggle for debtor self-add permission */}
                      <div className="flex items-center justify-between gap-3 py-2 px-3 rounded-xl bg-rose-50/60 dark:bg-[#17121F] border border-rose-100/80 dark:border-[#2C2238]">
                        <span className="text-xs font-medium text-[#5E4D6B] dark:text-[#D5C7E3] truncate">
                          Cho phép tự ghi thêm nợ (+) qua link
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={demoAllowDebtorAdd}
                          onClick={() => setDemoAllowDebtorAdd((v) => !v)}
                          className={`relative w-9 h-5 rounded-full transition-colors duration-200 shrink-0 cursor-pointer ${
                            demoAllowDebtorAdd
                              ? 'bg-rose-500'
                              : 'bg-rose-200/80 dark:bg-[#362C46]'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                              demoAllowDebtorAdd ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Recent entries */}
                      <div className="divide-y divide-rose-100/80 dark:divide-[#2D233B] border-t border-b border-rose-100/80 dark:border-[#2D233B]">
                        {ledgerEntries.slice(0, 3).map((item) => {
                          const isAdd = item.delta > 0;
                          return (
                            <div
                              key={item.id}
                              className="py-2.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-[#2D2235] dark:text-[#F8F3FC] truncate">
                                  {item.note}
                                </div>
                                <div className="text-[#847292] dark:text-[#A495B5] mt-0.5">
                                  {item.date}
                                  {item.byDebtor ? ' · Tự ghi' : ''}
                                </div>
                              </div>
                              <span
                                className={`font-mono font-bold tabular-nums shrink-0 ${
                                  isAdd
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-teal-600 dark:text-teal-400'
                                }`}
                              >
                                {isAdd ? '+' : '-'}
                                {formatVND(Math.abs(item.delta))}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Preview footer readout */}
                <div className="flex items-center justify-between gap-3 pt-1 text-xs text-[#7C6A8B] dark:text-[#A495B5]">
                  <span className="truncate">
                    {previewTab === 'group'
                      ? 'Tự bù trừ chéo, tối thiểu số lượt chuyển'
                      : 'Đồng bộ trực tiếp hai chiều không cần đăng nhập'}
                  </span>
                  <span className="font-mono font-semibold text-teal-600 dark:text-teal-400 whitespace-nowrap shrink-0">
                    {previewTab === 'group'
                      ? `${groupCalc.transferCount} mã VietQR sẵn sàng`
                      : 'Link VietQR trực tuyến'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Full-Width 4-Column Quantitative Proof Strip */}
          <RevealBlock delayMs={60} className="mt-12 lg:mt-16">
            <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-b border-rose-200/70 dark:border-[#2E243B] divide-y lg:divide-y-0 lg:divide-x divide-rose-200/70 dark:divide-[#2E243B]">
              {[
                {
                  metric: '0 tài khoản',
                  label: 'Người nhận link không cần đăng ký để xem phiếu hoặc tự ghi nợ',
                },
                {
                  metric: '1 chạm',
                  label: 'Tạo mã VietQR tự điền sẵn số tiền và nội dung chuyển khoản',
                },
                {
                  metric: '3 loại link',
                  label: 'Chỉ xem, theo dõi trực tuyến, hoặc phân 7 quyền chỉnh sửa',
                },
                {
                  metric: '100% dấu vết',
                  label: 'Lưu rõ giá trị trước & sau mỗi lần thay đổi khoản chi',
                },
              ].map((stat) => (
                <div key={stat.metric} className="py-5 px-3 sm:px-6 first:pl-0 last:pr-0">
                  <div className="text-xl sm:text-2xl font-display font-extrabold tracking-tight tabular-nums text-[#2D2235] dark:text-[#FFF8FB]">
                    {stat.metric}
                  </div>
                  <p className="text-xs text-[#736182] dark:text-[#A899B8] mt-1 leading-relaxed">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </RevealBlock>
        </section>

        {/* ASYMMETRIC BENTO CAPABILITIES SECTION */}
        <section
          id="tinh-nang"
          className="border-t border-rose-100/90 dark:border-[#2C2238] bg-white/65 dark:bg-[#191422]/75"
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24 space-y-12">
            <RevealBlock className="max-w-2xl space-y-3">
              <div className="text-xs font-semibold text-rose-600/90 dark:text-rose-300">
                Thiết kế cho thói quen chi tiêu tại Việt Nam
              </div>
              <h2 className="text-2xl sm:text-4xl font-display font-extrabold tracking-tight text-[#2D2235] dark:text-[#FFF8FB] leading-[1.15] [text-wrap:balance]">
                Mọi bài toán chia tiền &amp; đối chiếu đều gọn trên một màn hình.
              </h2>
            </RevealBlock>

            {/* Asymmetric 12-Col Bento Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
              {/* 01. Group Settlement (Wide 7 cols) */}
              <RevealBlock delayMs={0} className="lg:col-span-7 flex">
                <div className="flex-1 rounded-3xl bg-[#FFFDFB] dark:bg-[#201A2B] border border-rose-200/65 dark:border-[#312640] p-6 sm:p-7 flex flex-col justify-between gap-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-300/80 dark:hover:border-rose-400/35">
                  <div className="space-y-2.5">
                    <div className="text-xs font-mono font-semibold text-rose-500 dark:text-rose-400">
                      01. Tổng kết nhóm theo người chi
                    </div>
                    <h3 className="text-xl font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                      Cộng tổng chi, chia đều và tự khấu trừ người đã ứng
                    </h3>
                    <p className="text-sm text-[#6C5A7A] dark:text-[#B9AAC8] leading-relaxed max-w-lg">
                      Mỗi thành viên cứ nhập khoản mình đã trả. Hệ thống cộng tất cả, chia phần từng người rồi tự đối trừ để chỉ ra chính xác ai cần chuyển thêm và ai được hoàn lại.
                    </p>
                  </div>

                  {/* Clean hairline visual ledger bar */}
                  <div className="pt-4 border-t border-rose-100/90 dark:border-[#2E243B] grid grid-cols-3 gap-4 text-xs">
                    <div>
                      <div className="text-[#847292] dark:text-[#A495B5]">Tổng chi</div>
                      <div className="font-mono font-bold tabular-nums text-sm text-[#2D2235] dark:text-white mt-0.5">
                        4.800.000 đ
                      </div>
                    </div>
                    <div>
                      <div className="text-[#847292] dark:text-[#A495B5]">Mỗi người chịu</div>
                      <div className="font-mono font-bold tabular-nums text-sm text-[#2D2235] dark:text-white mt-0.5">
                        1.600.000 đ
                      </div>
                    </div>
                    <div>
                      <div className="text-[#847292] dark:text-[#A495B5]">Chuyển bù trừ</div>
                      <div className="font-mono font-bold tabular-nums text-sm text-teal-600 dark:text-teal-400 mt-0.5">
                        Chỉ 2 lượt
                      </div>
                    </div>
                  </div>
                </div>
              </RevealBlock>

              {/* 02. Personal Running Debt & Self-Add Link (5 cols) */}
              <RevealBlock delayMs={80} className="lg:col-span-5 flex">
                <div
                  id="so-no"
                  className="flex-1 rounded-3xl bg-[#FFFDFB] dark:bg-[#201A2B] border border-rose-200/65 dark:border-[#312640] p-6 sm:p-7 flex flex-col justify-between gap-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-300/80 dark:hover:border-rose-400/35"
                >
                  <div className="space-y-2.5">
                    <div className="text-xs font-mono font-semibold text-rose-500 dark:text-rose-400">
                      02. Sổ nợ cá nhân &amp; tự ghi qua link
                    </div>
                    <h3 className="text-xl font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                      Ghi cộng (+) trừ (-) gọn như sổ tay
                    </h3>
                    <p className="text-sm text-[#6C5A7A] dark:text-[#B9AAC8] leading-relaxed">
                      Theo dõi công nợ từng người bạn theo ngày. Khi bạn bật quyền trên link, người nợ có thể tự ghi thêm khoản mới (+) mà không chỉnh sửa hay trừ được số dư cũ.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-rose-100/90 dark:border-[#2E243B] flex items-center justify-between text-xs font-mono">
                    <span className="text-[#7C6A8B] dark:text-[#A495B5]">27/12 · Tự ghi</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      +45.000 đ = 245k
                    </span>
                  </div>
                </div>
              </RevealBlock>

              {/* 03. Instant VietQR (5 cols) */}
              <RevealBlock delayMs={120} className="lg:col-span-5 flex">
                <div className="flex-1 rounded-3xl bg-[#FFFDFB] dark:bg-[#201A2B] border border-rose-200/65 dark:border-[#312640] p-6 sm:p-7 flex flex-col justify-between gap-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-300/80 dark:hover:border-rose-400/35">
                  <div className="space-y-2.5">
                    <div className="text-xs font-mono font-semibold text-teal-600 dark:text-teal-400">
                      03. Phiếu VietQR chuẩn ngân hàng
                    </div>
                    <h3 className="text-xl font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                      Quét là đúng số tiền, không cần gõ lại
                    </h3>
                    <p className="text-sm text-[#6C5A7A] dark:text-[#B9AAC8] leading-relaxed">
                      Hỗ trợ toàn bộ ngân hàng Việt Nam. Tự điền sẵn số tài khoản, số tiền lẻ và nội dung thanh toán — xuất ảnh sắc nét hoặc gửi link trực tiếp.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-rose-100/90 dark:border-[#2E243B] flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#2D2235] dark:text-[#F8F3FC]">
                      <QrCode className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      VietQR · Napas 24/7
                    </span>
                    <span className="text-[#847292] dark:text-[#A495B5]">Tải ảnh phiếu 1 chạm</span>
                  </div>
                </div>
              </RevealBlock>

              {/* 04. Granular Permissions & Audit Trail (Wide 7 cols) */}
              <RevealBlock delayMs={180} className="lg:col-span-7 flex">
                <div
                  id="minh-bach"
                  className="flex-1 rounded-3xl bg-[#FFFDFB] dark:bg-[#201A2B] border border-rose-200/65 dark:border-[#312640] p-6 sm:p-7 flex flex-col justify-between gap-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-300/80 dark:hover:border-rose-400/35"
                >
                  <div className="space-y-2.5">
                    <div className="text-xs font-mono font-semibold text-violet-600 dark:text-violet-300">
                      04. Phân quyền &amp; nhật ký minh bạch
                    </div>
                    <h3 className="text-xl font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                      Kiểm soát quyền từng link, lưu vết mọi thay đổi
                    </h3>
                    <p className="text-sm text-[#6C5A7A] dark:text-[#B9AAC8] leading-relaxed max-w-xl">
                      Mặc định chỉ người tạo mới được chỉnh sửa. Chủ nhóm có thể cấp 7 quyền chi tiết cho từng thành viên, thu hồi link bất kỳ lúc nào và tra cứu đầy đủ lịch sử giá trị trước — sau của mọi lần sửa.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-rose-100/90 dark:border-[#2E243B] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#6C5A7A] dark:text-[#B9AAC8]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-violet-500 dark:text-violet-300" />
                      7 quyền thành viên độc lập
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Link2 className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                      Thu hồi link ngay lập tức
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <History className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      Đối chiếu lịch sử trước &amp; sau
                    </span>
                  </div>
                </div>
              </RevealBlock>
            </div>
          </div>
        </section>

        {/* 3-STEP WORKFLOW SECTION */}
        <section id="quy-trinh" className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24">
          <RevealBlock className="max-w-2xl space-y-3 mb-12">
            <div className="text-xs font-semibold text-rose-600/90 dark:text-rose-300">
              Quy trình 30 giây
            </div>
            <h2 className="text-2xl sm:text-4xl font-display font-extrabold tracking-tight text-[#2D2235] dark:text-[#FFF8FB] leading-[1.15] [text-wrap:balance]">
              Từ lúc chốt hóa đơn đến khi nhận đủ tiền chỉ qua ba bước.
            </h2>
          </RevealBlock>

          <div className="relative">
            {/* Subtle animated hairline beam connecting steps on desktop */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute top-5 left-0 right-0 h-px bg-rose-200/80 dark:bg-[#312640] overflow-hidden"
            >
              <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-rose-400/80 dark:via-rose-400/70 to-transparent landing-beam-sheen" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
              {[
                {
                  step: '01',
                  title: 'Nhập khoản chi hoặc sổ nợ',
                  desc: 'Chọn nhóm hoặc một người bạn. Gõ nhanh số tiền dạng 50k, 120k hoặc cộng gộp nhiều món trên một dòng.',
                },
                {
                  step: '02',
                  title: 'Tự tính bù trừ & tạo mã QR',
                  desc: 'ChiaNhanh tự tổng hợp tổng chi, trừ phần đã ứng của từng người và sinh mã VietQR chính xác từng đồng.',
                },
                {
                  step: '03',
                  title: 'Gửi link xem & chốt gọn',
                  desc: 'Gửi một đường link qua Zalo hoặc Messenger. Bạn bè mở xem ngay, quét mã trả tiền hoặc tự ghi thêm nợ khi được cấp quyền.',
                },
              ].map((item, idx) => (
                <RevealBlock key={item.step} delayMs={idx * 90} className="space-y-4">
                  <div className="relative z-10 inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#FFF9F5] dark:bg-[#16121C] border border-rose-200/90 dark:border-[#362B47] font-mono text-xs font-bold text-rose-600 dark:text-rose-300">
                    {item.step}
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-lg font-display font-bold text-[#2D2235] dark:text-[#FFF8FB]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#6C5A7A] dark:text-[#B9AAC8] leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </RevealBlock>
              ))}
            </div>
          </div>
        </section>

        {/* FOCUSED CLOSING CONVERSION BAND */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pb-16 lg:pb-24">
          <RevealBlock>
            <div className="rounded-3xl bg-[#2D2235] dark:bg-[#231B2E] border border-[#3E304A] dark:border-[#352A46] px-6 py-10 sm:px-10 sm:py-14 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
              <div className="space-y-2.5 max-w-xl">
                <div className="text-xs font-semibold text-rose-300">
                  Sẵn sàng trong một chạm
                </div>
                <h2 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-white leading-tight [text-wrap:balance]">
                  Bắt đầu quản lý nhóm chi tiêu và sổ nợ gọn gàng ngay hôm nay.
                </h2>
                <p className="text-sm text-[#C8B9D6] leading-relaxed">
                  Đăng nhập bằng Google để đồng bộ dữ liệu trên mọi thiết bị và tạo link chia sẻ tức thì.
                </p>
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={signInWithGoogle}
                className="group h-12 px-6 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-400 hover:to-pink-500 active:scale-[0.98] text-white text-sm font-display font-bold shadow-[0_12px_26px_-8px_rgba(244,63,94,0.55)] inline-flex items-center justify-center gap-2 transition-all duration-200 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                {signingIn ? 'Đang đăng nhập...' : 'Đăng nhập với Google'}
                <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </RevealBlock>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-rose-100/90 dark:border-[#2C2238] py-7">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#847292] dark:text-[#A495B5]">
          <div className="inline-flex items-center gap-2.5 font-medium text-[#5E4D6B] dark:text-[#D5C7E3]">
            <CuteBrandMark size="sm" />
            <span>ChiaNhanh · Chia tiền nhóm &amp; sổ nợ cá nhân</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#tinh-nang" className="hover:text-[#2D2235] dark:hover:text-white transition-colors whitespace-nowrap">
              Tính năng
            </a>
            <a href="#quy-trinh" className="hover:text-[#2D2235] dark:hover:text-white transition-colors whitespace-nowrap">
              Quy trình
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              className="hover:text-[#2D2235] dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              {theme === 'light' ? 'Chế độ tối' : 'Chế độ sáng'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
