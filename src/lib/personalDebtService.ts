import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateSafeId } from './firestoreService';
import { formatVND } from './splitting';
import {
  SCHEMA_LIMITS,
  sanitizeStr,
  type PersonalDebtDirection,
  type PersonalDebtEntry,
  type PersonalDebtEntryType,
  type PersonalDebtLedger,
  type PersonalDebtPaymentRequest,
  type PersonalDebtSlip,
  type PersonalDebtSlipEntry,
  type UserProfile,
} from '../types/models';

export interface ParsedAmountResult {
  items: number[];
  total: number;
  assumedK: boolean;
}

function parseSingleToken(rawToken: string): { value: number; hasUnit: boolean } | null {
  const cleaned = rawToken.trim().toLowerCase().replace(/\s+/g, '');
  if (!cleaned) return null;

  // Match e.g. "1.5tr", "1,5tr", "2m"
  const trMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)(tr|trieu|m)$/);
  if (trMatch) {
    const num = Number(trMatch[1].replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) return null;
    return { value: Math.round(num * 1_000_000), hasUnit: true };
  }

  // Match e.g. "15k", "292.5k", "50,5k"
  const kMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)k$/);
  if (kMatch) {
    const num = Number(kMatch[1].replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) return null;
    return { value: Math.round(num * 1_000), hasUnit: true };
  }

  // Plain digits with optional thousands separators (dots or commas): "50.000", "292000", "50"
  const digitsOnly = cleaned.replace(/[.,₫đ]/g, '');
  if (!/^\d+$/.test(digitsOnly)) return null;
  const val = Number(digitsOnly);
  if (!Number.isFinite(val) || val <= 0) return null;
  return { value: Math.round(val), hasUnit: false };
}

/**
 * Parses single or multi-item Vietnamese note-style amounts:
 * - "15k" -> [15000]
 * - "292.000" -> [292000]
 * - "50 - 5 - 55" or "50k + 5k + 55k" -> [50000, 5000, 55000]
 * - "1.5tr" -> [1500000]
 */
export function parseQuickAmounts(raw: string): ParsedAmountResult {
  const trimmed = raw.trim();
  if (!trimmed) return { items: [], total: 0, assumedK: false };

  // Split by +, -, comma, semicolon (supporting note expressions like "50 - 5 - 55" or "50k + 5k + 55k")
  const rawTokens = trimmed
    .split(/[+\-,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (rawTokens.length === 0) return { items: [], total: 0, assumedK: false };

  const parsed: { value: number; hasUnit: boolean }[] = [];
  for (const tok of rawTokens) {
    const res = parseSingleToken(tok);
    if (!res) return { items: [], total: 0, assumedK: false };
    parsed.push(res);
  }

  // If multiple items are entered without units and all values are <= 999 (e.g. "50 - 5 - 55"),
  // interpret them in thousands (50k, 5k, 55k) just like handwritten notes!
  const isMultiShorthand =
    parsed.length > 1 && parsed.every((p) => !p.hasUnit && p.value > 0 && p.value <= 999);

  const items = parsed
    .slice(0, 15)
    .map((p) => (isMultiShorthand ? p.value * 1_000 : p.value))
    .filter((v) => v > 0 && v <= SCHEMA_LIMITS.EXPENSE_AMOUNT_MAX);

  const total = items.reduce((sum, v) => sum + v, 0);
  return { items, total, assumedK: isMultiShorthand };
}

export function formatShortK(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  if (abs === 0) return '0k';
  if (abs >= 1_000_000 && abs % 100_000 === 0) {
    const tr = abs / 1_000_000;
    return `${Number.isInteger(tr) ? tr : tr.toString().replace('.', ',')}tr`;
  }
  if (abs >= 1_000 && abs % 100 === 0) {
    const k = abs / 1_000;
    return `${Number.isInteger(k) ? k : k.toString().replace('.', ',')}k`;
  }
  return formatVND(abs);
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr || dateStr.length < 10) return dateStr;
  const [, m, d] = dateStr.slice(0, 10).split('-');
  if (!m || !d) return dateStr;
  return `${Number(d)}/${Number(m)}`;
}

export function formatFullDate(dateStr: string): string {
  if (!dateStr || dateStr.length < 10) return dateStr;
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function computeRunningEntries(entries: PersonalDebtEntry[]): {
  ordered: PersonalDebtEntry[];
  finalBalance: number;
} {
  const sorted = [...entries].sort((a, b) => {
    const dateCmp = a.entryDate.localeCompare(b.entryDate);
    if (dateCmp !== 0) return dateCmp;
    const aMs = a.createdAt?.toMillis?.() ?? 0;
    const bMs = b.createdAt?.toMillis?.() ?? 0;
    if (aMs !== bMs) return aMs - bMs;
    return a.id.localeCompare(b.id);
  });

  let running = 0;
  const ordered = sorted.map((entry) => {
    running =
      entry.type === 'add'
        ? Math.min(SCHEMA_LIMITS.EXPENSE_AMOUNT_MAX, running + entry.amount)
        : Math.max(0, running - entry.amount);
    return {
      ...entry,
      balanceAfter: running,
    };
  });

  return { ordered, finalBalance: running };
}

export function buildLastEntrySummary(entry: {
  type: PersonalDebtEntryType;
  amount: number;
  entryDate: string;
  note: string;
  balanceAfter: number;
}): string {
  const sign = entry.type === 'add' ? '+' : '-';
  const datePart = formatShortDate(entry.entryDate);
  const notePart = entry.note ? ` (${entry.note})` : '';
  return sanitizeStr(
    `${datePart}: ${sign}${formatShortK(entry.amount)}${notePart} = ${formatShortK(entry.balanceAfter)}`,
    180
  );
}

export function buildPersonalDebtNoteText(
  ledger: Pick<PersonalDebtLedger, 'personName' | 'direction' | 'currentBalance'>,
  orderedEntries: Pick<PersonalDebtEntry, 'type' | 'amount' | 'entryDate' | 'note' | 'balanceAfter'>[],
  bankInfo?: { bankCode?: string; bankAccount?: string; bankAccountName?: string },
  shareUrl?: string | null
): string {
  const lines: string[] = [];
  const dirLabel = ledger.direction === 'they_owe_me' ? 'Tiền nợ' : 'Mình đang nợ';
  lines.push(`${dirLabel} — ${ledger.personName}`);

  if (orderedEntries.length > 0) {
    lines.push('');
    orderedEntries.forEach((e, idx) => {
      const dateStr = formatShortDate(e.entryDate);
      const notePart = e.note ? ` (${e.note})` : '';
      if (idx === 0 && e.type === 'add') {
        lines.push(`${dateStr}: ${formatShortK(e.amount)}${notePart}`);
      } else {
        const sign = e.type === 'add' ? '+' : '-';
        lines.push(`${dateStr}: ${sign}${formatShortK(e.amount)}${notePart} = ${formatShortK(e.balanceAfter)}`);
      }
    });
  }

  lines.push('');
  if (ledger.currentBalance <= 0) {
    lines.push('→ Đã tất toán (0 ₫)');
  } else {
    lines.push(
      ledger.direction === 'they_owe_me'
        ? `→ Hiện còn nợ: ${formatVND(ledger.currentBalance)}`
        : `→ Mình còn nợ: ${formatVND(ledger.currentBalance)}`
    );
  }

  if (ledger.direction === 'they_owe_me' && ledger.currentBalance > 0 && bankInfo?.bankCode && bankInfo?.bankAccount) {
    lines.push(
      `CK: ${bankInfo.bankCode} - ${bankInfo.bankAccount}${bankInfo.bankAccountName ? ` (${bankInfo.bankAccountName})` : ''}`
    );
  }

  if (shareUrl) {
    lines.push(
      ledger.direction === 'they_owe_me'
        ? `Xem chi tiết & quét mã VietQR: ${shareUrl}`
        : `Xem phiếu đối chiếu sổ nợ: ${shareUrl}`
    );
  }

  return lines.join('\n');
}

export function buildPersonalDebtShareUrl(tokenId: string): string {
  const nativeBase =
    typeof window !== 'undefined' ? window.ChiaNhanhAndroid?.getPublicBaseUrl?.() : '';
  const url = new URL(
    nativeBase && /^https?:\/\//i.test(nativeBase) ? nativeBase : window.location.href
  );
  url.search = '';
  url.hash = '';
  url.searchParams.set('pdebt', tokenId);
  return url.toString();
}

function toSlipEntries(entries: PersonalDebtEntry[]): PersonalDebtSlipEntry[] {
  return entries.slice(-50).map((e) => {
    const base: PersonalDebtSlipEntry = {
      id: e.id,
      type: e.type,
      amount: e.amount,
      entryDate: e.entryDate,
      note: sanitizeStr(e.note || '', 160),
      balanceAfter: e.balanceAfter,
    };
    if (e.addedBy === 'owner' || e.addedBy === 'debtor') {
      base.addedBy = e.addedBy;
    }
    return base;
  });
}

// =========================================================================
// Firestore CRUD Operations
// =========================================================================

export async function createPersonalDebtLedger(
  uid: string,
  input: {
    personName: string;
    direction: PersonalDebtDirection;
    initialAmount: number;
    entryDate: string;
    note: string;
    dueDate?: string;
    reminderNote?: string;
  }
): Promise<string> {
  const ledgerId = generateSafeId('pld', 14);
  const cleanName = sanitizeStr(input.personName, SCHEMA_LIMITS.MEMBER_NAME_MAX);
  const cleanNote = sanitizeStr(input.note || '', SCHEMA_LIMITS.EXPENSE_NOTE_MAX);
  const cleanDueDate = sanitizeStr(input.dueDate || '', 30);
  const cleanReminderNote = sanitizeStr(input.reminderNote || '', 160);
  const initialAmount = Math.max(0, Math.min(SCHEMA_LIMITS.EXPENSE_AMOUNT_MAX, Math.round(input.initialAmount)));
  const rawDate = sanitizeStr(input.entryDate || '', 30);
  const entryDate = rawDate.length >= 8 ? rawDate : new Date().toISOString().slice(0, 10);

  const hasInitial = initialAmount > 0;
  const lastSummary = hasInitial
    ? buildLastEntrySummary({
        type: 'add',
        amount: initialAmount,
        entryDate,
        note: cleanNote ? sanitizeStr(cleanNote, 80) : 'Số dư ban đầu',
        balanceAfter: initialAmount,
      })
    : '';

  const batch = writeBatch(db);
  const ledgerRef = doc(db, 'users', uid, 'personalDebts', ledgerId);

  batch.set(ledgerRef, {
    ownerUid: uid,
    personName: cleanName,
    direction: input.direction,
    note: cleanNote,
    currentBalance: initialAmount,
    status: hasInitial ? 'open' : 'settled',
    entryCount: hasInitial ? 1 : 0,
    lastEntrySummary: lastSummary,
    shareToken: '',
    ...(cleanDueDate ? { dueDate: cleanDueDate } : {}),
    ...(cleanReminderNote ? { reminderNote: cleanReminderNote } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (hasInitial) {
    const entryId = generateSafeId('pde', 14);
    batch.set(doc(db, 'users', uid, 'personalDebts', ledgerId, 'entries', entryId), {
      ledgerId,
      ownerUid: uid,
      type: 'add',
      amount: initialAmount,
      entryDate,
      note: sanitizeStr(cleanNote || 'Số dư ban đầu', 160),
      balanceAfter: initialAmount,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return ledgerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/personalDebts/${ledgerId}`);
  }
}

export async function fetchPersonalDebtEntries(
  uid: string,
  ledgerId: string
): Promise<PersonalDebtEntry[]> {
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'personalDebts', ledgerId, 'entries'));
    const raw = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PersonalDebtEntry, 'id'>) }));
    return computeRunningEntries(raw).ordered;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/personalDebts/${ledgerId}/entries`);
  }
}

export async function addPersonalDebtEntries(
  uid: string,
  ledger: PersonalDebtLedger,
  existingEntries: PersonalDebtEntry[],
  input: {
    type: PersonalDebtEntryType;
    amounts: number[];
    entryDate: string;
    note: string;
  },
  profile: UserProfile | null,
  ownerFallbackName: string
): Promise<{ nextBalance: number; addedCount: number }> {
  const validAmounts = input.amounts
    .map((a) => Math.round(a))
    .filter((a) => a > 0 && a <= SCHEMA_LIMITS.EXPENSE_AMOUNT_MAX)
    .slice(0, 15);

  if (validAmounts.length === 0) {
    return { nextBalance: ledger.currentBalance, addedCount: 0 };
  }

  const rawDate = sanitizeStr(input.entryDate || '', 30);
  const entryDate = rawDate.length >= 8 ? rawDate : new Date().toISOString().slice(0, 10);
  const cleanNote = sanitizeStr(input.note || '', 160);

  // Build provisional combined entries and recompute chronological running balances
  const nowBase = Date.now();
  const newEntryObjects: PersonalDebtEntry[] = validAmounts.map((amount, idx) => ({
    id: generateSafeId('pde', 14),
    ledgerId: ledger.id,
    ownerUid: uid,
    type: input.type,
    amount,
    entryDate,
    note: cleanNote,
    balanceAfter: 0,
    // Tie-break order for newly added items on same date
    createdAt: { toMillis: () => nowBase + idx } as unknown as PersonalDebtEntry['createdAt'],
  }));

  const { ordered, finalBalance } = computeRunningEntries([...existingEntries, ...newEntryObjects]);
  const newIds = new Set(newEntryObjects.map((e) => e.id));
  const lastEntry = ordered[ordered.length - 1];
  const nextStatus = finalBalance === 0 ? 'settled' : 'open';

  const batch = writeBatch(db);

  // Create new entries
  for (const item of ordered) {
    if (newIds.has(item.id)) {
      batch.set(doc(db, 'users', uid, 'personalDebts', ledger.id, 'entries', item.id), {
        ledgerId: ledger.id,
        ownerUid: uid,
        type: item.type,
        amount: item.amount,
        entryDate: item.entryDate,
        note: item.note,
        balanceAfter: item.balanceAfter,
        createdAt: serverTimestamp(),
      });
    } else {
      // If user backdated an entry, update balanceAfter on subsequent existing entries
      const orig = existingEntries.find((e) => e.id === item.id);
      if (orig && orig.balanceAfter !== item.balanceAfter) {
        batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id, 'entries', item.id), {
          balanceAfter: item.balanceAfter,
        });
      }
    }
  }

  batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
    currentBalance: finalBalance,
    status: nextStatus,
    entryCount: ordered.length,
    lastEntrySummary: lastEntry ? buildLastEntrySummary(lastEntry) : '',
    updatedAt: serverTimestamp(),
  });

  // Auto-sync live public slip if active
  if (ledger.shareToken && ledger.shareToken.length >= 16) {
    const ownerName = sanitizeStr(profile?.displayName || ownerFallbackName || 'Chủ sổ', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Chủ sổ';
    batch.update(doc(db, 'personalDebtSlips', ledger.shareToken), {
      ownerName,
      personName: ledger.personName,
      direction: ledger.direction,
      currentBalance: finalBalance,
      status: nextStatus,
      bankCode: sanitizeStr(profile?.bankCode || '', SCHEMA_LIMITS.BANK_CODE_MAX),
      bankAccount: sanitizeStr(profile?.bankAccount || '', SCHEMA_LIMITS.BANK_ACCOUNT_MAX),
      bankAccountName: sanitizeStr(profile?.bankAccountName || '', SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX),
      recentEntries: toSlipEntries(ordered),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { nextBalance: finalBalance, addedCount: validAmounts.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/personalDebts/${ledger.id}`);
  }
}

export async function deletePersonalDebtEntry(
  uid: string,
  ledger: PersonalDebtLedger,
  existingEntries: PersonalDebtEntry[],
  entryId: string,
  profile: UserProfile | null,
  ownerFallbackName: string
): Promise<number> {
  const remaining = existingEntries.filter((e) => e.id !== entryId);
  const { ordered, finalBalance } = computeRunningEntries(remaining);
  const lastEntry = ordered[ordered.length - 1];
  const nextStatus = finalBalance === 0 ? 'settled' : 'open';

  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'personalDebts', ledger.id, 'entries', entryId));

  for (const item of ordered) {
    const orig = remaining.find((e) => e.id === item.id);
    if (orig && orig.balanceAfter !== item.balanceAfter) {
      batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id, 'entries', item.id), {
        balanceAfter: item.balanceAfter,
      });
    }
  }

  batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
    currentBalance: finalBalance,
    status: nextStatus,
    entryCount: ordered.length,
    lastEntrySummary: lastEntry ? buildLastEntrySummary(lastEntry) : '',
    updatedAt: serverTimestamp(),
  });

  if (ledger.shareToken && ledger.shareToken.length >= 16) {
    const ownerName = sanitizeStr(profile?.displayName || ownerFallbackName || 'Chủ sổ', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Chủ sổ';
    batch.update(doc(db, 'personalDebtSlips', ledger.shareToken), {
      ownerName,
      personName: ledger.personName,
      direction: ledger.direction,
      currentBalance: finalBalance,
      status: nextStatus,
      bankCode: sanitizeStr(profile?.bankCode || '', SCHEMA_LIMITS.BANK_CODE_MAX),
      bankAccount: sanitizeStr(profile?.bankAccount || '', SCHEMA_LIMITS.BANK_ACCOUNT_MAX),
      bankAccountName: sanitizeStr(profile?.bankAccountName || '', SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX),
      recentEntries: toSlipEntries(ordered),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return finalBalance;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/personalDebts/${ledger.id}/entries/${entryId}`);
  }
}

export async function updatePersonalDebtMeta(
  uid: string,
  ledger: PersonalDebtLedger,
  updates: {
    personName: string;
    direction: PersonalDebtDirection;
    note: string;
    dueDate?: string;
    reminderNote?: string;
  }
): Promise<void> {
  const cleanName = sanitizeStr(updates.personName, SCHEMA_LIMITS.MEMBER_NAME_MAX);
  const cleanNote = sanitizeStr(updates.note || '', SCHEMA_LIMITS.EXPENSE_NOTE_MAX);
  const hasDueDate = updates.dueDate !== undefined;
  const cleanDueDate = hasDueDate ? sanitizeStr(updates.dueDate || '', 30) : undefined;
  const hasRemNote = updates.reminderNote !== undefined;
  const cleanRemNote = hasRemNote ? sanitizeStr(updates.reminderNote || '', 160) : undefined;
  const batch = writeBatch(db);

  batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
    personName: cleanName,
    direction: updates.direction,
    note: cleanNote,
    ...(hasDueDate ? { dueDate: cleanDueDate } : {}),
    ...(hasRemNote ? { reminderNote: cleanRemNote } : {}),
    updatedAt: serverTimestamp(),
  });

  if (ledger.shareToken && ledger.shareToken.length >= 16) {
    batch.update(doc(db, 'personalDebtSlips', ledger.shareToken), {
      personName: cleanName,
      direction: updates.direction,
      ...(hasDueDate ? { dueDate: cleanDueDate } : {}),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/personalDebts/${ledger.id}`);
  }
}

export async function updatePersonalDebtDueDate(
  uid: string,
  ledger: PersonalDebtLedger,
  dueDate: string,
  reminderNote?: string
): Promise<void> {
  const cleanDueDate = sanitizeStr(dueDate || '', 30);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
    dueDate: cleanDueDate,
    ...(reminderNote !== undefined ? { reminderNote: sanitizeStr(reminderNote, 160) } : {}),
    updatedAt: serverTimestamp(),
  });
  if (ledger.shareToken && ledger.shareToken.length >= 16) {
    batch.update(doc(db, 'personalDebtSlips', ledger.shareToken), {
      dueDate: cleanDueDate,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/personalDebts/${ledger.id}`);
  }
}

export async function deletePersonalDebtLedger(uid: string, ledger: PersonalDebtLedger): Promise<void> {
  try {
    const entriesSnap = await getDocs(
      query(collection(db, 'users', uid, 'personalDebts', ledger.id, 'entries'), limit(200))
    );
    const batch = writeBatch(db);
    entriesSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'personalDebts', ledger.id));
    if (ledger.shareToken && ledger.shareToken.length >= 16) {
      const reqSnap = await getDocs(
        query(collection(db, 'personalDebtSlips', ledger.shareToken, 'paymentRequests'), limit(100))
      );
      reqSnap.docs.forEach((d) => batch.delete(d.ref));
      batch.delete(doc(db, 'personalDebtSlips', ledger.shareToken));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/personalDebts/${ledger.id}`);
  }
}

export async function publishOrSyncPersonalDebtSlip(
  uid: string,
  ledger: PersonalDebtLedger,
  entries: PersonalDebtEntry[],
  profile: UserProfile | null,
  ownerFallbackName: string,
  allowDebtorAddOverride?: boolean
): Promise<string> {
  const { ordered, finalBalance } = computeRunningEntries(entries);
  const ownerName =
    sanitizeStr(profile?.displayName || ownerFallbackName || 'Chủ sổ', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Chủ sổ';
  const existingToken = ledger.shareToken && ledger.shareToken.length >= 16 ? ledger.shareToken : '';
  const tokenId = existingToken || generateSafeId('pds', 20);
  const allowDebtorAdd =
    typeof allowDebtorAddOverride === 'boolean'
      ? allowDebtorAddOverride
      : Boolean(ledger.allowDebtorAdd);

  const batch = writeBatch(db);
  const slipRef = doc(db, 'personalDebtSlips', tokenId);

  if (existingToken) {
    batch.update(slipRef, {
      ownerName,
      personName: ledger.personName,
      direction: ledger.direction,
      currentBalance: finalBalance,
      status: finalBalance === 0 ? 'settled' : 'open',
      active: true,
      allowDebtorAdd,
      bankCode: sanitizeStr(profile?.bankCode || '', SCHEMA_LIMITS.BANK_CODE_MAX),
      bankAccount: sanitizeStr(profile?.bankAccount || '', SCHEMA_LIMITS.BANK_ACCOUNT_MAX),
      bankAccountName: sanitizeStr(profile?.bankAccountName || '', SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX),
      recentEntries: toSlipEntries(ordered),
      dueDate: sanitizeStr(ledger.dueDate || '', 30),
      updatedAt: serverTimestamp(),
    });
    if (Boolean(ledger.allowDebtorAdd) !== allowDebtorAdd) {
      batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
        allowDebtorAdd,
        updatedAt: serverTimestamp(),
      });
    }
  } else {
    batch.set(slipRef, {
      tokenId,
      ownerUid: uid,
      ownerName,
      ledgerId: ledger.id,
      personName: ledger.personName,
      direction: ledger.direction,
      currentBalance: finalBalance,
      status: finalBalance === 0 ? 'settled' : 'open',
      active: true,
      allowDebtorAdd,
      bankCode: sanitizeStr(profile?.bankCode || '', SCHEMA_LIMITS.BANK_CODE_MAX),
      bankAccount: sanitizeStr(profile?.bankAccount || '', SCHEMA_LIMITS.BANK_ACCOUNT_MAX),
      bankAccountName: sanitizeStr(profile?.bankAccountName || '', SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX),
      recentEntries: toSlipEntries(ordered),
      dueDate: sanitizeStr(ledger.dueDate || '', 30),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
      shareToken: tokenId,
      allowDebtorAdd,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return tokenId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `personalDebtSlips/${tokenId}`);
  }
}

export async function updatePersonalDebtAllowDebtorAdd(
  uid: string,
  ledger: PersonalDebtLedger,
  allowDebtorAdd: boolean
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
    allowDebtorAdd,
    updatedAt: serverTimestamp(),
  });
  if (ledger.shareToken && ledger.shareToken.length >= 16) {
    batch.update(doc(db, 'personalDebtSlips', ledger.shareToken), {
      allowDebtorAdd,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/personalDebts/${ledger.id}`);
  }
}

export async function revokePersonalDebtSlip(uid: string, ledger: PersonalDebtLedger): Promise<void> {
  if (!ledger.shareToken) return;
  const tokenId = ledger.shareToken;
  try {
    const reqSnap = await getDocs(
      query(collection(db, 'personalDebtSlips', tokenId, 'paymentRequests'), limit(100))
    );
    const batch = writeBatch(db);
    reqSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'personalDebtSlips', tokenId));
    batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
      shareToken: '',
      allowDebtorAdd: false,
      pendingRequestCount: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `personalDebtSlips/${tokenId}`);
  }
}

export async function fetchPersonalDebtSlipByToken(tokenId: string): Promise<PersonalDebtSlip | null> {
  if (!tokenId || tokenId.length < 16) return null;
  try {
    const snap = await getDoc(doc(db, 'personalDebtSlips', tokenId));
    if (!snap.exists()) return null;
    const data = snap.data() as PersonalDebtSlip;
    if (!data.active) return null;
    return data;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'permission-denied') return null;
    throw err;
  }
}

export function subscribePersonalDebtSlipByToken(
  tokenId: string,
  onData: (slip: PersonalDebtSlip | null) => void,
  onError?: () => void
): Unsubscribe {
  if (!tokenId || tokenId.length < 16) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'personalDebtSlips', tokenId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as PersonalDebtSlip;
      onData(data.active ? data : null);
    },
    () => {
      onData(null);
      onError?.();
    }
  );
}

const DEBTOR_MAX_SINGLE_ADD = 100_000_000;

/**
 * Allows a debtor opening an active public slip with `allowDebtorAdd === true`
 * to atomically record an additional (+) debt entry across the owner's ledger and public slip.
 */
export async function addDebtorSelfEntryByToken(
  tokenId: string,
  slip: PersonalDebtSlip,
  input: { amount: number; note: string }
): Promise<{ nextBalance: number }> {
  if (
    !tokenId ||
    tokenId.length < 16 ||
    !slip.active ||
    slip.direction !== 'they_owe_me' ||
    !slip.allowDebtorAdd
  ) {
    throw new Error('Link chưa được cấp quyền tự ghi thêm nợ.');
  }

  const amount = Math.round(input.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > DEBTOR_MAX_SINGLE_ADD) {
    throw new Error('Số tiền không hợp lệ (tối đa 100.000.000 ₫/lần).');
  }

  const entryDate = new Date().toISOString().slice(0, 10);
  const cleanNote = sanitizeStr(input.note || '', 160);
  const nextBalance = Math.min(SCHEMA_LIMITS.EXPENSE_AMOUNT_MAX, slip.currentBalance + amount);
  const entryId = generateSafeId('pde', 14);

  const newSlipEntry: PersonalDebtSlipEntry = {
    id: entryId,
    type: 'add',
    amount,
    entryDate,
    note: cleanNote,
    balanceAfter: nextBalance,
    addedBy: 'debtor',
  };

  const nextRecentEntries = [...slip.recentEntries, newSlipEntry].slice(-50);

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', slip.ownerUid, 'personalDebts', slip.ledgerId, 'entries', entryId), {
    ledgerId: slip.ledgerId,
    ownerUid: slip.ownerUid,
    type: 'add',
    amount,
    entryDate,
    note: cleanNote,
    balanceAfter: nextBalance,
    addedBy: 'debtor',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', slip.ownerUid, 'personalDebts', slip.ledgerId), {
    currentBalance: nextBalance,
    status: 'open',
    entryCount: increment(1),
    lastEntrySummary: buildLastEntrySummary({
      type: 'add',
      amount,
      entryDate,
      note: cleanNote,
      balanceAfter: nextBalance,
    }),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'personalDebtSlips', tokenId), {
    currentBalance: nextBalance,
    status: 'open',
    recentEntries: nextRecentEntries,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { nextBalance };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `personalDebtSlips/${tokenId}`);
  }
}

/**
 * Allows a creditor opening an active `i_owe_them` public slip (when owner owes them)
 * to directly subtract (-) / mark paid in full WITHOUT requiring owner approval.
 */
export async function subtractCreditorSelfEntryByToken(
  tokenId: string,
  slip: PersonalDebtSlip,
  input: { amount: number; note: string }
): Promise<{ nextBalance: number }> {
  if (!tokenId || tokenId.length < 16 || !slip.active || slip.direction !== 'i_owe_them') {
    throw new Error('Link sổ nợ không hỗ trợ trừ nợ trực tiếp.');
  }
  if (slip.currentBalance <= 0) {
    throw new Error('Khoản nợ đã được tất toán.');
  }

  const amount = Math.round(input.amount);
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > slip.currentBalance ||
    amount > SCHEMA_LIMITS.EXPENSE_AMOUNT_MAX
  ) {
    throw new Error('Số tiền trừ nợ không hợp lệ hoặc vượt quá số nợ hiện tại.');
  }

  const entryDate = new Date().toISOString().slice(0, 10);
  const nextBalance = Math.max(0, slip.currentBalance - amount);
  const nextStatus = nextBalance === 0 ? 'settled' : 'open';
  const defaultNote =
    nextBalance === 0
      ? `${slip.personName} xác nhận đã nhận đủ`
      : `${slip.personName} xác nhận đã nhận tiền`;
  const cleanNote = sanitizeStr(input.note?.trim() || defaultNote, 160);
  const entryId = generateSafeId('pde', 14);

  const newSlipEntry: PersonalDebtSlipEntry = {
    id: entryId,
    type: 'subtract',
    amount,
    entryDate,
    note: cleanNote,
    balanceAfter: nextBalance,
    addedBy: 'debtor',
  };

  const nextRecentEntries = [...slip.recentEntries, newSlipEntry].slice(-50);

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', slip.ownerUid, 'personalDebts', slip.ledgerId, 'entries', entryId), {
    ledgerId: slip.ledgerId,
    ownerUid: slip.ownerUid,
    type: 'subtract',
    amount,
    entryDate,
    note: cleanNote,
    balanceAfter: nextBalance,
    addedBy: 'debtor',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', slip.ownerUid, 'personalDebts', slip.ledgerId), {
    currentBalance: nextBalance,
    status: nextStatus,
    entryCount: increment(1),
    lastEntrySummary: buildLastEntrySummary({
      type: 'subtract',
      amount,
      entryDate,
      note: cleanNote,
      balanceAfter: nextBalance,
    }),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'personalDebtSlips', tokenId), {
    currentBalance: nextBalance,
    status: nextStatus,
    recentEntries: nextRecentEntries,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { nextBalance };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `personalDebtSlips/${tokenId}`);
  }
}

/**
 * Subscribes live to pending approval requests for a public personal debt slip.
 */
export function subscribeSlipPaymentRequests(
  tokenId: string,
  onData: (requests: PersonalDebtPaymentRequest[]) => void
): Unsubscribe {
  if (!tokenId || tokenId.length < 16) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'personalDebtSlips', tokenId, 'paymentRequests'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PersonalDebtPaymentRequest, 'id'>),
        }))
      );
    },
    () => {
      onData([]);
    }
  );
}

/**
 * Submits a pending approval request from an active public slip:
 * - `they_owe_me`: (-) payment claim (requires remaining balance > 0)
 * - `i_owe_them`: (+) add-debt proposal awaiting owner approval
 */
export async function submitDebtorPaymentRequestByToken(
  tokenId: string,
  slip: PersonalDebtSlip,
  input: { amount: number; note: string; requestType?: PersonalDebtEntryType }
): Promise<string> {
  if (!tokenId || tokenId.length < 16 || !slip.active) {
    throw new Error('Link sổ nợ không còn hiệu lực.');
  }

  const requestType: PersonalDebtEntryType =
    input.requestType ?? (slip.direction === 'i_owe_them' ? 'add' : 'subtract');

  const amount = Math.round(input.amount);

  if (requestType === 'subtract') {
    if (slip.direction !== 'they_owe_me') {
      throw new Error('Sổ này hỗ trợ trừ nợ trực tiếp không cần gửi duyệt.');
    }
    if (slip.currentBalance <= 0) {
      throw new Error('Khoản nợ đã được tất toán.');
    }
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > slip.currentBalance ||
      amount > DEBTOR_MAX_SINGLE_ADD
    ) {
      throw new Error('Số tiền báo trả không hợp lệ hoặc vượt quá số nợ hiện tại.');
    }
  } else {
    if (slip.direction === 'they_owe_me' && !slip.allowDebtorAdd) {
      throw new Error('Link chưa bật quyền gửi yêu cầu ghi thêm nợ.');
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > DEBTOR_MAX_SINGLE_ADD) {
      throw new Error('Số tiền không hợp lệ (tối đa 100.000.000 ₫/lần).');
    }
  }

  const requestId = generateSafeId('pdr', 14);
  const entryDate = new Date().toISOString().slice(0, 10);
  const cleanNote = sanitizeStr(input.note || '', 160);

  const batch = writeBatch(db);
  batch.set(doc(db, 'personalDebtSlips', tokenId, 'paymentRequests', requestId), {
    id: requestId,
    tokenId,
    ownerUid: slip.ownerUid,
    ledgerId: slip.ledgerId,
    requestType,
    amount,
    entryDate,
    note: cleanNote,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', slip.ownerUid, 'personalDebts', slip.ledgerId), {
    pendingRequestCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `personalDebtSlips/${tokenId}/paymentRequests/${requestId}`);
  }
}

/**
 * Owner approves a pending slip request:
 * - `subtract` (default): deducts balance, writes (-) entry, syncs public slip
 * - `add`: adds to balance, writes (+) entry, syncs public slip
 */
export async function approvePersonalDebtPaymentRequest(
  uid: string,
  ledger: PersonalDebtLedger,
  existingEntries: PersonalDebtEntry[],
  request: PersonalDebtPaymentRequest,
  remainingPendingCount: number,
  profile: UserProfile | null,
  ownerFallbackName: string
): Promise<number> {
  const entryId = generateSafeId('pde', 14);
  const nowMs = Date.now();
  const entryType: PersonalDebtEntryType = request.requestType === 'add' ? 'add' : 'subtract';
  const defaultNote =
    entryType === 'add'
      ? `${ledger.personName} ghi thêm nợ (đã duyệt)`
      : ledger.direction === 'they_owe_me'
      ? `${ledger.personName} báo đã trả`
      : `${ledger.personName} xác nhận đã nhận tiền`;

  const newEntry: PersonalDebtEntry = {
    id: entryId,
    ledgerId: ledger.id,
    ownerUid: uid,
    type: entryType,
    amount: request.amount,
    entryDate: request.entryDate,
    note: sanitizeStr(request.note || defaultNote, 160),
    balanceAfter: 0,
    addedBy: 'debtor',
    createdAt: { toMillis: () => nowMs } as unknown as PersonalDebtEntry['createdAt'],
  };

  const { ordered, finalBalance } = computeRunningEntries([...existingEntries, newEntry]);
  const lastEntry = ordered[ordered.length - 1];
  const nextStatus = finalBalance === 0 ? 'settled' : 'open';
  const nextPending = Math.max(0, remainingPendingCount - 1);

  const batch = writeBatch(db);

  for (const item of ordered) {
    if (item.id === entryId) {
      batch.set(doc(db, 'users', uid, 'personalDebts', ledger.id, 'entries', entryId), {
        ledgerId: ledger.id,
        ownerUid: uid,
        type: entryType,
        amount: item.amount,
        entryDate: item.entryDate,
        note: item.note,
        balanceAfter: item.balanceAfter,
        addedBy: 'debtor',
        createdAt: serverTimestamp(),
      });
    } else {
      const orig = existingEntries.find((e) => e.id === item.id);
      if (orig && orig.balanceAfter !== item.balanceAfter) {
        batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id, 'entries', item.id), {
          balanceAfter: item.balanceAfter,
        });
      }
    }
  }

  batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
    currentBalance: finalBalance,
    status: nextStatus,
    entryCount: ordered.length,
    lastEntrySummary: lastEntry ? buildLastEntrySummary(lastEntry) : '',
    pendingRequestCount: nextPending,
    updatedAt: serverTimestamp(),
  });

  if (ledger.shareToken && ledger.shareToken.length >= 16) {
    const ownerName =
      sanitizeStr(profile?.displayName || ownerFallbackName || 'Chủ sổ', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Chủ sổ';
    batch.update(doc(db, 'personalDebtSlips', ledger.shareToken), {
      ownerName,
      personName: ledger.personName,
      direction: ledger.direction,
      currentBalance: finalBalance,
      status: nextStatus,
      bankCode: sanitizeStr(profile?.bankCode || '', SCHEMA_LIMITS.BANK_CODE_MAX),
      bankAccount: sanitizeStr(profile?.bankAccount || '', SCHEMA_LIMITS.BANK_ACCOUNT_MAX),
      bankAccountName: sanitizeStr(profile?.bankAccountName || '', SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX),
      recentEntries: toSlipEntries(ordered),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'personalDebtSlips', request.tokenId, 'paymentRequests', request.id), {
    status: 'approved',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return finalBalance;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `personalDebtSlips/${request.tokenId}/paymentRequests/${request.id}`
    );
  }
}

/**
 * Owner rejects a pending debtor payment (-) request (balance remains unchanged).
 */
export async function rejectPersonalDebtPaymentRequest(
  uid: string,
  ledger: PersonalDebtLedger,
  request: PersonalDebtPaymentRequest,
  remainingPendingCount: number
): Promise<void> {
  const nextPending = Math.max(0, remainingPendingCount - 1);
  const batch = writeBatch(db);

  batch.update(doc(db, 'personalDebtSlips', request.tokenId, 'paymentRequests', request.id), {
    status: 'rejected',
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', uid, 'personalDebts', ledger.id), {
    pendingRequestCount: nextPending,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `personalDebtSlips/${request.tokenId}/paymentRequests/${request.id}`
    );
  }
}
