import type { ExpenseCategory, PersonalDebtDirection, PersonalDebtEntryType } from '../types/models';

export interface ScannedBillItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface ScannedBillResult {
  merchantName: string;
  expenseDate: string;
  category: ExpenseCategory;
  items: ScannedBillItem[];
  subtotal: number;
  taxAmount: number;
  serviceCharge: number;
  discountAmount: number;
  grandTotal: number;
}

export interface ParsedNaturalInput {
  intent: 'group_expense' | 'personal_debt';
  title: string;
  amount: number;
  category: ExpenseCategory;
  paidByName: string;
  participantNames: string[];
  excludedNames: string[];
  personName: string;
  debtDirection: PersonalDebtDirection;
  debtEntryType: PersonalDebtEntryType;
  entryDate: string;
  dueDate: string;
  note: string;
  summary: string;
}

/**
 * Compresses an uploaded/captured receipt photo in the browser to max 1400px JPEG
 * so AI scanning stays fast and reliable even on mobile networks.
 */
export async function compressImageToBase64(file: File | Blob): Promise<{
  base64: string;
  mimeType: string;
  previewUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải ảnh hợp lệ.'));
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            base64: dataUrl.replace(/^data:[^;]+;base64,/, ''),
            mimeType: 'image/jpeg',
            previewUrl: dataUrl,
          });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.84);
        resolve({
          base64: compressed.replace(/^data:[^;]+;base64,/, ''),
          mimeType: 'image/jpeg',
          previewUrl: compressed,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function extractErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') return fallback;
  const obj = data as Record<string, unknown>;
  if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim();
  if (obj.error && typeof obj.error === 'object') {
    const nested = obj.error as Record<string, unknown>;
    if (typeof nested.message === 'string' && nested.message.trim()) {
      return fallback;
    }
  }
  if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim();
  return fallback;
}

function stripDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function parseLocalVietnameseAmount(text: string): number {
  const lower = stripDiacritics(text);
  const trShort = lower.match(/(\d+)\s*(?:tr|trieu|cu)\s*(\d{1,2})\b/);
  if (trShort) {
    const frac = trShort[2].length === 1 ? Number(trShort[2]) * 100_000 : Number(trShort[2]) * 10_000;
    return Number(trShort[1]) * 1_000_000 + frac;
  }
  const trDec = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|cu)\b/);
  if (trDec) return Math.round(Number(trDec[1].replace(',', '.')) * 1_000_000);
  const xiMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*xi\b/);
  if (xiMatch) return Math.round(Number(xiMatch[1].replace(',', '.')) * 100_000);
  const kShort = lower.match(/(\d+)\s*k\s*(\d)\b/);
  if (kShort) return Number(kShort[1]) * 1_000 + Number(kShort[2]) * 100;
  const kMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:k|nghin|ngan)\b/);
  if (kMatch) return Math.round(Number(kMatch[1].replace(',', '.')) * 1_000);
  const formatted = lower.match(/\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:d|vnd|dong)?\b/);
  if (formatted) return Number(formatted[1].replace(/[.,]/g, '')) || 0;
  const plainCurr = lower.match(/\b(\d+)\s*(?:d|vnd|dong)\b/);
  if (plainCurr) return Number(plainCurr[1]) || 0;
  const plain = lower.match(/\b(\d{4,})\b/);
  if (plain) return Number(plain[1]) || 0;
  return 0;
}

function parseVietnameseFallback(params: {
  text: string;
  mode: 'group' | 'personal';
  memberNames?: string[];
  currentUserName?: string;
  today: string;
}): ParsedNaturalInput {
  const text = params.text.trim();
  const lower = stripDiacritics(text);
  const members = params.memberNames || [];
  const amount = parseLocalVietnameseAmount(text);

  const excludedNames: string[] = [];
  const exclIdx = lower.search(/\b(tru|khong tinh|bo qua)\b/);
  const exclPart = exclIdx >= 0 ? lower.slice(exclIdx) : '';
  for (const m of members) {
    const norm = stripDiacritics(m);
    const shortName = norm.split(/\s+/).pop() || norm;
    if (exclPart && (exclPart.includes(norm) || (shortName.length >= 2 && exclPart.includes(shortName)))) {
      excludedNames.push(m);
    }
  }

  let paidByName = '';
  if (/\b(minh|toi|em|anh|tao)\s*(tra|thanh toan|chi|ung|dong)\b/.test(lower)) {
    paidByName = params.currentUserName || members[0] || '';
  } else {
    for (const m of members) {
      if (excludedNames.includes(m)) continue;
      const norm = stripDiacritics(m);
      const shortName = norm.split(/\s+/).pop() || norm;
      const eFull = norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const eShort = shortName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?:${eFull}|${eShort})\\s*(?:tra|thanh toan|chi|ung|dong)`).test(lower)) {
        paidByName = m;
        break;
      }
    }
  }

  const debtDirection: PersonalDebtDirection = /\b(minh|toi)\s*(vay|muon|no)\b/.test(lower)
    ? 'i_owe_them'
    : 'they_owe_me';
  const debtEntryType: PersonalDebtEntryType = /\b(da tra|vua tra|tra bot|thanh toan|chuyen tra)\b/.test(lower)
    ? 'subtract'
    : 'add';

  let personName = '';
  if (params.mode === 'personal') {
    const candidate = text
      .replace(/^(cho\s+)?/i, '')
      .split(/\s+(?:vay|mượn|muon|nợ|no|trả|tra|đã|da|vừa|vua)\b/i)[0]
      .trim();
    if (candidate && !/^(mình|minh|tôi|toi|em|anh)$/i.test(candidate) && candidate.length <= 40) {
      personName = candidate;
    }
  }

  let title = text
    .replace(/\b\d{1,3}(?:[.,]\d{3})+\s*(?:đ|d|vnd|đồng|dong)?\b/gi, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:k|tr|triệu|trieu|nghìn|nghin|ngàn|ngan|xị|xi|củ|cu|đ|vnd)\b/gi, '')
    .replace(/\b(mình|tôi|minh|toi)\s*(trả|tra|chi|ứng|ung|thanh toán|thanh toan)\b/gi, '')
    .replace(/\b(trừ|tru|không tính|khong tinh)\s+.+$/i, '')
    .replace(/[,.\-–]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title || title.length < 2) {
    title = params.mode === 'personal' ? text.slice(0, 80) : 'Khoản chi nhanh';
  }

  return {
    intent: params.mode === 'personal' ? 'personal_debt' : 'group_expense',
    title: title.slice(0, 120),
    amount,
    category: 'an_uong',
    paidByName,
    participantNames: [],
    excludedNames,
    personName,
    debtDirection,
    debtEntryType,
    entryDate: params.today,
    dueDate: '',
    note: params.mode === 'personal' ? text.slice(0, 200) : '',
    summary: `${title} · ${amount.toLocaleString('vi-VN')} ₫`,
  };
}

export async function scanReceiptWithAI(
  imageBase64: string,
  mimeType: string
): Promise<ScannedBillResult> {
  const res = await fetch('/api/ai/scan-bill', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      extractErrorMessage(
        data,
        res.status === 404
          ? 'Máy chủ chưa có endpoint quét hóa đơn AI. Hãy deploy bản mới nhất lên Vercel.'
          : 'Không thể quét hóa đơn lúc này.'
      )
    );
  }

  const rawItems = Array.isArray(data.items) ? data.items : [];
  return {
    merchantName: String(data.merchantName || data.merchant || 'Hóa đơn quét AI'),
    expenseDate: String(data.expenseDate || data.date || new Date().toISOString().slice(0, 10)),
    category: (data.category as ExpenseCategory) || 'an_uong',
    items: rawItems.map((it: Record<string, unknown>, idx: number) => ({
      id: `item_${idx}_${Date.now()}`,
      name: String(it.name || `Món ${idx + 1}`),
      quantity: Math.max(1, Number(it.quantity) || 1),
      unitPrice: Math.max(0, Math.round(Number(it.unitPrice) || 0)),
      totalPrice: Math.max(0, Math.round(Number(it.totalPrice) || 0)),
    })),
    subtotal: Math.max(0, Math.round(Number(data.subtotal) || 0)),
    taxAmount: Math.max(0, Math.round(Number(data.taxAmount) || 0)),
    serviceCharge: Math.max(0, Math.round(Number(data.serviceCharge) || 0)),
    discountAmount: Math.max(0, Math.round(Number(data.discountAmount) || 0)),
    grandTotal: Math.max(0, Math.round(Number(data.grandTotal) || 0)),
  };
}

export async function parseNaturalTextWithAI(params: {
  text: string;
  mode: 'group' | 'personal';
  memberNames?: string[];
  currentUserName?: string;
}): Promise<ParsedNaturalInput> {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const res = await fetch('/api/ai/parse-input', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: params.text,
        mode: params.mode,
        memberNames: params.memberNames || [],
        currentUserName: params.currentUserName || '',
        today,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data && typeof data === 'object' && 'amount' in data) {
      return data as ParsedNaturalInput;
    }
  } catch {
    // Fall through to local Vietnamese parser when offline or backend unavailable
  }

  const local = parseVietnameseFallback({ ...params, today });
  if (local.amount <= 0) {
    throw new Error('Không nhận diện được số tiền. Hãy thử nói rõ hơn, VD: "Ăn lẩu 400k mình trả".');
  }
  return local;
}

export interface AssistantContextSnapshot {
  currentScreen?: 'groups' | 'group_detail' | 'personal' | 'settings';
  currentUserName?: string;
  activeGroup?: {
    id: string;
    name: string;
    totalExpenses: number;
    expenseCount: number;
    memberNames: string[];
    balances?: Array<{ memberName: string; net: number }>;
    transfers?: Array<{ fromName: string; toName: string; amount: number }>;
    categoryTotals?: Record<string, number>;
  } | null;
  groups?: Array<{
    id: string;
    name: string;
    memberCount?: number;
    totalExpenses?: number;
  }>;
  personalLedgers?: Array<{
    id: string;
    personName: string;
    direction: PersonalDebtDirection;
    currentBalance: number;
    dueDate?: string;
  }>;
}

export type UnifiedAssistantMode =
  | 'reply'
  | 'group_expense'
  | 'personal_debt'
  | 'open_scanner'
  | 'open_reminder';

export interface UnifiedAssistantResponse {
  mode: UnifiedAssistantMode;
  reply: string;
  targetGroupId?: string;
  targetLedgerId?: string;
  parsed?: ParsedNaturalInput | null;
}

function buildLocalAssistantResponse(
  message: string,
  context: AssistantContextSnapshot,
  today: string
): UnifiedAssistantResponse {
  const text = message.trim();
  const lower = stripDiacritics(text);
  const ledgers = context.personalLedgers || [];
  const groups = context.groups || [];
  const activeGroup = context.activeGroup || null;
  const fmtVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;

  if (/\b(quet|chup|scan)\b.*\b(bill|hoa don|anh|phieu)\b|\b(bill|hoa don)\b.*\b(quet|chup|scan)\b/.test(lower)) {
    return {
      mode: 'open_scanner',
      reply: activeGroup
        ? `Mình mở trình quét hóa đơn cho nhóm "${activeGroup.name}" ngay đây!`
        : 'Bạn chọn nhóm muốn chia hóa đơn rồi chụp ảnh để ChiaAI đọc giúp nhé!',
      targetGroupId: activeGroup?.id || groups[0]?.id || '',
    };
  }

  if (/\b(nhac no|doi no|soan tin nhan|gui nhac|nhan tin nhac)\b/.test(lower)) {
    const open = ledgers.filter((l) => l.currentBalance > 0);
    const matched = open.find((l) => {
      const norm = stripDiacritics(l.personName);
      const short = norm.split(/\s+/).pop() || norm;
      return lower.includes(norm) || (short.length >= 2 && lower.includes(short));
    });
    const chosen = matched || open.find((l) => l.direction === 'they_owe_me') || open[0];
    if (chosen) {
      return {
        mode: 'open_reminder',
        reply: `Mình mở mẫu nhắc nợ khéo cho ${chosen.personName} (${fmtVnd(chosen.currentBalance)}) ngay nhé!`,
        targetLedgerId: chosen.id,
      };
    }
    return {
      mode: 'reply',
      reply: 'Hiện chưa có sổ nợ cá nhân nào đang mở để gửi lời nhắc.',
    };
  }

  const amount = parseLocalVietnameseAmount(text);
  const isQuestion = /[?]$|\b(bao nhieu|tong hop|tom tat|ai dang no|minh no ai|thong ke|bao cao|kiem tra|xem so du|con no)\b/.test(lower);

  if (amount > 0 && !isQuestion) {
    const looksPersonal =
      /\b(cho\s+.+\s+(vay|muon)|muon|vay|no|tra no|vua tra|da tra|tra bot|hen\s+(thu|ngay|mai|tuan|cuoi))\b/.test(lower) ||
      (context.currentScreen === 'personal' && !/\b(chia deu|chia nhom|nhom|moi nguoi|tru )\b/.test(lower));

    const parsed = parseVietnameseFallback({
      text,
      mode: looksPersonal ? 'personal' : 'group',
      memberNames: activeGroup?.memberNames || [],
      currentUserName: context.currentUserName,
      today,
    });

    if (looksPersonal && !parsed.personName) {
      const matched = ledgers.find((l) => {
        const norm = stripDiacritics(l.personName);
        const short = norm.split(/\s+/).pop() || norm;
        return lower.includes(norm) || (short.length >= 2 && lower.includes(short));
      });
      if (matched) parsed.personName = matched.personName;
    }

    return {
      mode: looksPersonal ? 'personal_debt' : 'group_expense',
      reply: looksPersonal
        ? `Mình đã ghi nhận nháp sổ nợ ${parsed.personName ? `với ${parsed.personName}` : ''} số tiền ${fmtVnd(amount)}. Bạn kiểm tra rồi bấm Lưu nhé!`
        : `Mình đã phân tích khoản chi "${parsed.title}" (${fmtVnd(amount)}). Bấm Lưu để ghi vào nhóm ngay nhé!`,
      targetGroupId: activeGroup?.id || groups[0]?.id || '',
      parsed,
    };
  }

  const theyOwe = ledgers.filter((l) => l.direction === 'they_owe_me' && l.currentBalance > 0);
  const iOwe = ledgers.filter((l) => l.direction === 'i_owe_them' && l.currentBalance > 0);
  const totalTheyOwe = theyOwe.reduce((s, l) => s + l.currentBalance, 0);
  const totalIOwe = iOwe.reduce((s, l) => s + l.currentBalance, 0);

  if (/\b(ai.*no|no minh|no nhieu nhat|phai thu)\b/.test(lower)) {
    if (theyOwe.length === 0) {
      return { mode: 'reply', reply: 'Hiện chưa có ai nợ bạn trong Sổ cá nhân.' };
    }
    const sorted = [...theyOwe].sort((a, b) => b.currentBalance - a.currentBalance);
    const rows = sorted.slice(0, 4).map((l) => `• ${l.personName}: ${fmtVnd(l.currentBalance)}`).join('\n');
    return {
      mode: 'reply',
      reply: `Hiện có ${theyOwe.length} người đang nợ bạn tổng cộng ${fmtVnd(totalTheyOwe)}:\n${rows}`,
      targetLedgerId: sorted[0].id,
    };
  }

  if (/\b(minh no|toi no|phai tra)\b/.test(lower)) {
    if (iOwe.length === 0) {
      return { mode: 'reply', reply: 'Tuyệt vời! Hiện bạn không nợ ai trong Sổ cá nhân.' };
    }
    const sorted = [...iOwe].sort((a, b) => b.currentBalance - a.currentBalance);
    const rows = sorted.slice(0, 4).map((l) => `• ${l.personName}: ${fmtVnd(l.currentBalance)}`).join('\n');
    return {
      mode: 'reply',
      reply: `Bạn đang nợ ${iOwe.length} người với tổng ${fmtVnd(totalIOwe)}:\n${rows}`,
    };
  }

  const lines: string[] = [];
  if (activeGroup) {
    lines.push(
      `• Nhóm "${activeGroup.name}": đã chi ${fmtVnd(activeGroup.totalExpenses)} (${activeGroup.expenseCount} khoản).`
    );
    if (activeGroup.transfers && activeGroup.transfers.length > 0) {
      lines.push(
        `• Cần chuyển khoản: ${activeGroup.transfers
          .slice(0, 3)
          .map((t) => `${t.fromName} → ${t.toName}: ${fmtVnd(t.amount)}`)
          .join('; ')}.`
      );
    }
  } else if (groups.length > 0) {
    lines.push(`• Bạn đang có ${groups.length} nhóm chi tiêu.`);
  }
  lines.push(
    `• Sổ cá nhân: Họ nợ bạn ${fmtVnd(totalTheyOwe)} (${theyOwe.length} sổ) · Bạn nợ họ ${fmtVnd(totalIOwe)} (${iOwe.length} sổ).`
  );

  return {
    mode: 'reply',
    reply: `Tổng quan nhanh từ ChiaAI:\n${lines.join('\n')}`,
  };
}

export async function askUnifiedAssistant(params: {
  message: string;
  context: AssistantContextSnapshot;
}): Promise<UnifiedAssistantResponse> {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const res = await fetch('/api/ai/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: params.message,
        context: params.context,
        today,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data && typeof data === 'object' && typeof data.reply === 'string') {
      return data as UnifiedAssistantResponse;
    }
  } catch {
    // Fall through to local Vietnamese assistant engine
  }
  return buildLocalAssistantResponse(params.message, params.context, today);
}

