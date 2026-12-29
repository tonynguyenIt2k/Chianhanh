import { GoogleGenAI } from '@google/genai';

interface VercelLikeRequest {
  method?: string;
  body?: unknown;
}

interface VercelLikeResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
  end: () => void;
}

interface GroupSummaryInput {
  id: string;
  name: string;
  memberCount?: number;
  totalExpenses?: number;
}

interface BalanceSummaryInput {
  memberName: string;
  net: number;
}

interface TransferSummaryInput {
  fromName: string;
  toName: string;
  amount: number;
}

interface PersonalLedgerSummaryInput {
  id: string;
  personName: string;
  direction: 'they_owe_me' | 'i_owe_them';
  currentBalance: number;
  dueDate?: string;
}

interface AssistantContextInput {
  currentScreen?: string;
  currentUserName?: string;
  activeGroup?: {
    id: string;
    name: string;
    totalExpenses: number;
    expenseCount: number;
    memberNames: string[];
    balances?: BalanceSummaryInput[];
    transfers?: TransferSummaryInput[];
    categoryTotals?: Record<string, number>;
  } | null;
  groups?: GroupSummaryInput[];
  personalLedgers?: PersonalLedgerSummaryInput[];
}

function parseBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') {
    return raw as Record<string, unknown>;
  }
  return {};
}

function stripDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

function parseVietnameseAmount(text: string): number {
  const lower = stripDiacritics(text);
  const trShort = lower.match(/(\d+)\s*(?:tr|trieu|cu)\s*(\d{1,2})\b/);
  if (trShort) {
    const frac = trShort[2].length === 1 ? Number(trShort[2]) * 100_000 : Number(trShort[2]) * 10_000;
    return Number(trShort[1]) * 1_000_000 + frac;
  }
  const trDec = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|cu)\b/);
  if (trDec) {
    const val = Number(trDec[1].replace(',', '.'));
    if (!Number.isNaN(val)) return Math.round(val * 1_000_000);
  }
  const xiMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*xi\b/);
  if (xiMatch) {
    const val = Number(xiMatch[1].replace(',', '.'));
    if (!Number.isNaN(val)) return Math.round(val * 100_000);
  }
  const kShort = lower.match(/(\d+)\s*k\s*(\d)\b/);
  if (kShort) return Number(kShort[1]) * 1_000 + Number(kShort[2]) * 100;
  const kMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:k|nghin|ngan)\b/);
  if (kMatch) {
    const val = Number(kMatch[1].replace(',', '.'));
    if (!Number.isNaN(val)) return Math.round(val * 1_000);
  }
  const formatted = lower.match(/\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:d|vnd|dong)?\b/);
  if (formatted) return Number(formatted[1].replace(/[.,]/g, '')) || 0;
  const plainCurr = lower.match(/\b(\d+)\s*(?:d|vnd|dong)\b/);
  if (plainCurr) return Number(plainCurr[1]) || 0;
  const plain = lower.match(/\b(\d{4,})\b/);
  if (plain) return Number(plain[1]) || 0;
  return 0;
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split('-').map(Number);
  const d =
    parts.length === 3 ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])) : new Date();
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function parseRelativeDueDate(text: string, safeToday: string): string {
  const lower = stripDiacritics(text);
  if (/\bngay mai\b|\bmai tra\b|\bhen mai\b/.test(lower)) return addDaysIso(safeToday, 1);
  if (/\bngay kia\b|\bmot\b/.test(lower)) return addDaysIso(safeToday, 2);
  if (/\btuan sau\b/.test(lower)) return addDaysIso(safeToday, 7);
  const thuMatch = lower.match(/\bthu\s*([2-7])\b/);
  if (thuMatch) {
    const targetDow = Number(thuMatch[1]) - 1;
    const parts = safeToday.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    let diff = (targetDow - d.getUTCDay() + 7) % 7;
    if (diff === 0) diff = 7;
    return addDaysIso(safeToday, diff);
  }
  if (/\bchu nhat\b|\bcn\b|\bcuoi tuan\b/.test(lower)) {
    const parts = safeToday.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    let diff = (0 - d.getUTCDay() + 7) % 7;
    if (diff === 0) diff = 7;
    return addDaysIso(safeToday, diff);
  }
  return '';
}

function inferCategory(text: string): string {
  const lower = stripDiacritics(text);
  if (/(lau|nuong|com|pho|bun|cafe|ca phe|tra sua|bia|nhau|an |an$|uong|banh|pizza|ga ran|sushi)/.test(lower)) {
    return 'an_uong';
  }
  if (/(grab|taxi|xe |xang|ve may bay|ve tau|gui xe|di chuyen|bus|be |xanh sm)/.test(lower)) {
    return 'di_chuyen';
  }
  if (/(khach san|hotel|homestay|phong|nha nghi|resort|villa|airbnb|tien nha)/.test(lower)) {
    return 'luu_tru';
  }
  if (/(karaoke|xem phim|ve xem|game|bida|bowling|du lich|vui choi|bar|pub)/.test(lower)) {
    return 'vui_choi';
  }
  if (/(sieu thi|mua |tap hoa|ao |quan |giay|do dung|shopee|lazada|bach hoa)/.test(lower)) {
    return 'mua_sam';
  }
  return 'an_uong';
}

function runLocalAssistantFallback(message: string, ctx: AssistantContextInput, safeToday: string) {
  const text = message.trim();
  const lower = stripDiacritics(text);
  const ledgers = Array.isArray(ctx.personalLedgers) ? ctx.personalLedgers : [];
  const groups = Array.isArray(ctx.groups) ? ctx.groups : [];
  const activeGroup = ctx.activeGroup || null;
  const memberNames = activeGroup?.memberNames || [];
  const currentUserName = ctx.currentUserName || '';

  // 1. Scan bill command
  if (/\b(quet|chup|scan)\b.*\b(bill|hoa don|anh|phieu)\b|\b(bill|hoa don)\b.*\b(quet|chup|scan)\b/.test(lower)) {
    return {
      mode: 'open_scanner',
      reply: activeGroup
        ? `Mình mở trình quét hóa đơn cho nhóm "${activeGroup.name}" ngay đây!`
        : 'Bạn chọn nhóm muốn chia hóa đơn rồi chụp ảnh để ChiaAI đọc giúp nhé!',
      targetGroupId: activeGroup?.id || groups[0]?.id || '',
      targetLedgerId: '',
      parsed: null,
    };
  }

  // 2. Debt reminder command
  if (/\b(nhac no|doi no|soan tin nhan|gui nhac|nhan tin nhac)\b/.test(lower)) {
    const openDebtors = ledgers.filter((l) => l.currentBalance > 0);
    const matched = openDebtors.find((l) => {
      const norm = stripDiacritics(l.personName);
      const short = norm.split(/\s+/).pop() || norm;
      return lower.includes(norm) || (short.length >= 2 && lower.includes(short));
    });
    const chosen = matched || openDebtors.find((l) => l.direction === 'they_owe_me') || openDebtors[0];
    if (chosen) {
      return {
        mode: 'open_reminder',
        reply: `Mình mở mẫu nhắc nợ khéo cho ${chosen.personName} (${formatVnd(chosen.currentBalance)}) ngay nhé!`,
        targetGroupId: '',
        targetLedgerId: chosen.id,
        parsed: null,
      };
    }
    return {
      mode: 'reply',
      reply: 'Hiện tại bạn không có sổ nợ cá nhân nào đang mở để gửi lời nhắc.',
      targetGroupId: '',
      targetLedgerId: '',
      parsed: null,
    };
  }

  // 3. Amount detected -> parse expense or personal debt
  const amount = parseVietnameseAmount(text);
  const isQuestion = /[?]$|\b(bao nhieu|tong hop|tom tat|ai dang no|minh no ai|thong ke|bao cao|kiem tra|xem so du|con no)\b/.test(lower);

  if (amount > 0 && !isQuestion) {
    const looksPersonal =
      /\b(cho\s+.+\s+(vay|muon)|muon|vay|no|tra no|vua tra|da tra|tra bot|hen\s+(thu|ngay|mai|tuan|cuoi))\b/.test(lower) ||
      (ctx.currentScreen === 'personal' && !/\b(chia deu|chia nhom|nhom|moi nguoi|tru )\b/.test(lower));

    const excludedNames: string[] = [];
    const exclIdx = lower.search(/\b(tru|khong tinh|bo qua)\b/);
    const exclPart = exclIdx >= 0 ? lower.slice(exclIdx) : '';
    for (const m of memberNames) {
      const norm = stripDiacritics(m);
      const shortName = norm.split(/\s+/).pop() || norm;
      if (exclPart && (exclPart.includes(norm) || (shortName.length >= 2 && exclPart.includes(shortName)))) {
        excludedNames.push(m);
      }
    }

    let paidByName = '';
    if (/\b(minh|toi|em|anh|tao)\s*(tra|thanh toan|chi|ung|dong)\b/.test(lower)) {
      paidByName = currentUserName || memberNames[0] || '';
    } else {
      for (const m of memberNames) {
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

    const debtDirection = /\b(minh|toi)\s*(vay|muon|no)\b/.test(lower) ? 'i_owe_them' : 'they_owe_me';
    const debtEntryType = /\b(da tra|vua tra|tra bot|thanh toan|chuyen tra)\b/.test(lower) ? 'subtract' : 'add';

    let personName = '';
    if (looksPersonal) {
      const matchedLedger = ledgers.find((l) => {
        const norm = stripDiacritics(l.personName);
        const short = norm.split(/\s+/).pop() || norm;
        return lower.includes(norm) || (short.length >= 2 && lower.includes(short));
      });
      if (matchedLedger) {
        personName = matchedLedger.personName;
      } else {
        const candidate = text
          .replace(/^(cho\s+)?/i, '')
          .split(/\s+(?:vay|mượn|muon|nợ|no|trả|tra|đã|da|vừa|vua)\b/i)[0]
          .trim();
        if (candidate && !/^(mình|minh|tôi|toi|em|anh)$/i.test(candidate) && candidate.length <= 40) {
          personName = candidate;
        }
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
      title = looksPersonal ? text.slice(0, 80) : 'Khoản chi nhanh';
    }

    const dueDate = parseRelativeDueDate(text, safeToday);
    const parsed = {
      intent: looksPersonal ? 'personal_debt' : 'group_expense',
      title: title.slice(0, 120),
      amount,
      category: inferCategory(text),
      paidByName,
      participantNames: [] as string[],
      excludedNames,
      personName,
      debtDirection,
      direction: debtDirection,
      debtEntryType,
      entryType: debtEntryType,
      entryDate: safeToday,
      dueDate,
      note: looksPersonal ? text.slice(0, 200) : '',
      summary: `${title} · ${formatVnd(amount)}`,
    };

    return {
      mode: looksPersonal ? 'personal_debt' : 'group_expense',
      reply: looksPersonal
        ? `Mình đã ghi nhận nháp sổ nợ ${personName ? `với ${personName}` : ''} số tiền ${formatVnd(amount)}. Bạn kiểm tra rồi bấm Lưu nhé!`
        : `Mình đã phân tích khoản chi "${parsed.title}" (${formatVnd(amount)}). Bấm Lưu để ghi vào nhóm ngay nhé!`,
      targetGroupId: activeGroup?.id || groups[0]?.id || '',
      targetLedgerId: '',
      parsed,
    };
  }

  // 4. Financial Q&A summary from context
  const theyOweMe = ledgers.filter((l) => l.direction === 'they_owe_me' && l.currentBalance > 0);
  const iOweThem = ledgers.filter((l) => l.direction === 'i_owe_them' && l.currentBalance > 0);
  const totalTheyOwe = theyOweMe.reduce((s, l) => s + l.currentBalance, 0);
  const totalIOwe = iOweThem.reduce((s, l) => s + l.currentBalance, 0);

  if (/\b(ai.*no|no minh|no nhieu nhat|phai thu)\b/.test(lower)) {
    if (theyOweMe.length === 0) {
      return {
        mode: 'reply',
        reply: 'Hiện chưa có ai nợ bạn trong Sổ cá nhân.',
        targetGroupId: '',
        targetLedgerId: '',
        parsed: null,
      };
    }
    const sorted = [...theyOweMe].sort((a, b) => b.currentBalance - a.currentBalance);
    const topLines = sorted.slice(0, 4).map((l) => `• ${l.personName}: ${formatVnd(l.currentBalance)}`).join('\n');
    return {
      mode: 'reply',
      reply: `Hiện có ${theyOweMe.length} người đang nợ bạn tổng cộng ${formatVnd(totalTheyOwe)}:\n${topLines}`,
      targetGroupId: '',
      targetLedgerId: sorted[0].id,
      parsed: null,
    };
  }

  if (/\b(minh no|toi no|phai tra)\b/.test(lower)) {
    if (iOweThem.length === 0) {
      return {
        mode: 'reply',
        reply: 'Tuyệt vời! Bạn hiện không nợ ai trong Sổ cá nhân.',
        targetGroupId: '',
        targetLedgerId: '',
        parsed: null,
      };
    }
    const sorted = [...iOweThem].sort((a, b) => b.currentBalance - a.currentBalance);
    const topLines = sorted.slice(0, 4).map((l) => `• ${l.personName}: ${formatVnd(l.currentBalance)}`).join('\n');
    return {
      mode: 'reply',
      reply: `Bạn đang nợ ${iOweThem.length} người với tổng số tiền ${formatVnd(totalIOwe)}:\n${topLines}`,
      targetGroupId: '',
      targetLedgerId: '',
      parsed: null,
    };
  }

  const lines: string[] = [];
  if (activeGroup) {
    lines.push(
      `• Nhóm "${activeGroup.name}": đã chi ${formatVnd(activeGroup.totalExpenses)} (${activeGroup.expenseCount} khoản, ${activeGroup.memberNames.length} thành viên).`
    );
    if (activeGroup.transfers && activeGroup.transfers.length > 0) {
      const topTransfers = activeGroup.transfers
        .slice(0, 3)
        .map((t) => `${t.fromName} → ${t.toName}: ${formatVnd(t.amount)}`)
        .join('; ');
      lines.push(`• Đề xuất chuyển khoản: ${topTransfers}.`);
    } else {
      lines.push('• Công nợ nhóm hiện đã cân bằng.');
    }
  } else if (groups.length > 0) {
    const sumGroups = groups.reduce((s, g) => s + (g.totalExpenses || 0), 0);
    lines.push(`• Bạn đang tham gia ${groups.length} nhóm với tổng chi ${formatVnd(sumGroups)}.`);
  }

  if (theyOweMe.length > 0 || iOweThem.length > 0) {
    lines.push(
      `• Sổ cá nhân: Người khác nợ bạn ${formatVnd(totalTheyOwe)} (${theyOweMe.length} sổ) · Bạn đang nợ ${formatVnd(totalIOwe)} (${iOweThem.length} sổ).`
    );
  } else {
    lines.push('• Sổ cá nhân hiện chưa có khoản nợ nào đang mở.');
  }

  return {
    mode: 'reply',
    reply: `Tổng quan nhanh từ ChiaAI:\n${lines.join('\n')}\n\nBạn có thể nói hoặc gõ để thêm chi tiêu, ghi nợ, quét hóa đơn hoặc nhắc nợ khéo nhé!`,
    targetGroupId: '',
    targetLedgerId: '',
    parsed: null,
  };
}

function buildContextSummaryText(ctx: AssistantContextInput): string {
  const parts: string[] = [];
  parts.push(`Người dùng hiện tại: ${ctx.currentUserName || '(chưa rõ)'}`);
  parts.push(`Màn hình đang xem: ${ctx.currentScreen || 'groups'}`);

  if (ctx.activeGroup) {
    const g = ctx.activeGroup;
    parts.push(
      `Nhóm đang mở: "${g.name}" (id=${g.id}), tổng chi ${formatVnd(g.totalExpenses)}, ${g.expenseCount} khoản chi, thành viên: ${g.memberNames.join(', ')}.`
    );
    if (g.transfers && g.transfers.length > 0) {
      parts.push(
        `Chuyển khoản tất toán đề xuất: ${g.transfers
          .slice(0, 8)
          .map((t) => `${t.fromName} trả ${t.toName} ${formatVnd(t.amount)}`)
          .join('; ')}.`
      );
    }
    if (g.categoryTotals && Object.keys(g.categoryTotals).length > 0) {
      parts.push(
        `Chi theo danh mục: ${Object.entries(g.categoryTotals)
          .map(([k, v]) => `${k}=${formatVnd(v)}`)
          .join(', ')}.`
      );
    }
  }

  if (ctx.groups && ctx.groups.length > 0) {
    parts.push(
      `Danh sách nhóm (${ctx.groups.length}): ${ctx.groups
        .slice(0, 12)
        .map((g) => `${g.name} [id=${g.id}, tổng=${formatVnd(g.totalExpenses || 0)}]`)
        .join('; ')}.`
    );
  }

  if (ctx.personalLedgers && ctx.personalLedgers.length > 0) {
    const open = ctx.personalLedgers.filter((l) => l.currentBalance > 0);
    parts.push(
      `Sổ nợ cá nhân đang mở (${open.length}/${ctx.personalLedgers.length}): ${open
        .slice(0, 15)
        .map(
          (l) =>
            `${l.personName} [id=${l.id}, ${l.direction === 'they_owe_me' ? 'họ nợ mình' : 'mình nợ họ'} ${formatVnd(
              l.currentBalance
            )}${l.dueDate ? `, hẹn ${l.dueDate}` : ''}]`
        )
        .join('; ')}.`
    );
  } else {
    parts.push('Sổ nợ cá nhân: chưa có sổ nào.');
  }

  return parts.join('\n');
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = parseBody(req.body);
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 600) : '';
  if (message.length < 1) {
    res.status(400).json({ error: 'Vui lòng nhập yêu cầu hoặc câu hỏi cho ChiaAI.' });
    return;
  }

  const rawToday = typeof body.today === 'string' ? body.today : '';
  const safeToday = /^\d{4}-\d{2}-\d{2}$/.test(rawToday)
    ? rawToday
    : new Date().toISOString().slice(0, 10);
  const context = (body.context && typeof body.context === 'object'
    ? body.context
    : {}) as AssistantContextInput;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(200).json(runLocalAssistantFallback(message, context, safeToday));
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const contextSummary = buildContextSummaryText(context);

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'Bạn là ChiaAI — trợ lý tài chính thông minh, thân thiện và ngắn gọn của ứng dụng chia tiền & sổ nợ ChiaNhanh. ' +
        `Ngày hôm nay là ${safeToday}. ` +
        'Bạn có 5 chế độ phản hồi (mode): ' +
        '1) "group_expense": khi người dùng muốn ghi một khoản chi tiêu nhóm (có số tiền rõ ràng). Hãy điền đầy đủ đối tượng parsed (amount theo VND nguyên, chuẩn hóa tên thành viên khớp danh sách nhóm nếu có, xử lý "trừ X" vào excludedNames, "mình trả" -> currentUserName, targetGroupId khớp nhóm người dùng nhắc hoặc nhóm đang mở). ' +
        '2) "personal_debt": khi người dùng muốn ghi sổ nợ cá nhân (cho mượn, vay, trả nợ, hẹn trả). Điền đầy đủ parsed với personName, debtDirection ("they_owe_me" hoặc "i_owe_them"), debtEntryType ("add" hoặc "subtract"), dueDate YYYY-MM-DD nếu có hẹn. ' +
        '3) "open_scanner": khi người dùng muốn chụp/quét hóa đơn bằng camera hoặc ảnh. Điền targetGroupId nếu nhận diện được nhóm. ' +
        '4) "open_reminder": khi người dùng muốn soạn tin nhắn nhắc nợ cho ai đó. Điền targetLedgerId khớp id trong danh sách sổ nợ cá nhân nếu có. ' +
        '5) "reply": khi người dùng hỏi đáp, xin tổng hợp công nợ, thống kê chi tiêu, hỏi ai nợ ai, hoặc trò chuyện. Trả lời bằng tiếng Việt tự nhiên, súc tích, chính xác dựa trên dữ liệu thực tế được cung cấp (không bịa số liệu). ' +
        'Quy đổi số tiền tiếng Việt sang VND nguyên: 185k -> 185000, 1tr2 / 1.2tr -> 1200000, 2 xị -> 200000, 1 củ -> 1000000.',
      input: `Dữ liệu hiện tại của người dùng:\n${contextSummary}\n\nYêu cầu của người dùng: "${message}"\nTrả về JSON đúng schema.`,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            mode: {
              type: 'string',
              enum: ['reply', 'group_expense', 'personal_debt', 'open_scanner', 'open_reminder'],
            },
            reply: {
              type: 'string',
              description: 'Câu trả lời tiếng Việt ngắn gọn, thân thiện của ChiaAI',
            },
            targetGroupId: {
              type: 'string',
              description: 'ID nhóm phù hợp nếu có, để rỗng nếu không rõ',
            },
            targetLedgerId: {
              type: 'string',
              description: 'ID sổ nợ cá nhân phù hợp nếu có, để rỗng nếu không rõ',
            },
            hasParsed: {
              type: 'boolean',
              description: 'true nếu mode là group_expense hoặc personal_debt và có số tiền > 0',
            },
            title: { type: 'string' },
            amount: { type: 'number' },
            category: {
              type: 'string',
              enum: ['an_uong', 'di_chuyen', 'luu_tru', 'vui_choi', 'mua_sam', 'khac'],
            },
            paidByName: { type: 'string' },
            participantNames: { type: 'array', items: { type: 'string' } },
            excludedNames: { type: 'array', items: { type: 'string' } },
            personName: { type: 'string' },
            debtDirection: { type: 'string', enum: ['they_owe_me', 'i_owe_them'] },
            debtEntryType: { type: 'string', enum: ['add', 'subtract'] },
            entryDate: { type: 'string' },
            dueDate: { type: 'string' },
            note: { type: 'string' },
          },
          required: [
            'mode',
            'reply',
            'targetGroupId',
            'targetLedgerId',
            'hasParsed',
            'title',
            'amount',
            'category',
            'paidByName',
            'participantNames',
            'excludedNames',
            'personName',
            'debtDirection',
            'debtEntryType',
            'entryDate',
            'dueDate',
            'note',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(200).json(runLocalAssistantFallback(message, context, safeToday));
      return;
    }

    const data = JSON.parse(rawText);
    const validModes = ['reply', 'group_expense', 'personal_debt', 'open_scanner', 'open_reminder'];
    const mode = validModes.includes(data.mode) ? data.mode : 'reply';
    const validCategories = ['an_uong', 'di_chuyen', 'luu_tru', 'vui_choi', 'mua_sam', 'khac'];
    const amount = Math.max(0, Math.round(Number(data.amount) || 0));
    const debtDirection = data.debtDirection === 'i_owe_them' ? 'i_owe_them' : 'they_owe_me';
    const debtEntryType = data.debtEntryType === 'subtract' ? 'subtract' : 'add';

    const parsed =
      (mode === 'group_expense' || mode === 'personal_debt') && amount > 0
        ? {
            intent: mode === 'personal_debt' ? 'personal_debt' : 'group_expense',
            title: String(data.title || message).trim().slice(0, 120),
            amount,
            category: validCategories.includes(data.category) ? data.category : 'an_uong',
            paidByName: String(data.paidByName || '').trim().slice(0, 80),
            participantNames: Array.isArray(data.participantNames)
              ? data.participantNames.map((s: unknown) => String(s).trim().slice(0, 80)).filter(Boolean)
              : [],
            excludedNames: Array.isArray(data.excludedNames)
              ? data.excludedNames.map((s: unknown) => String(s).trim().slice(0, 80)).filter(Boolean)
              : [],
            personName: String(data.personName || '').trim().slice(0, 80),
            debtDirection,
            direction: debtDirection,
            debtEntryType,
            entryType: debtEntryType,
            entryDate:
              typeof data.entryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.entryDate)
                ? data.entryDate
                : safeToday,
            dueDate:
              typeof data.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate)
                ? data.dueDate
                : '',
            note: String(data.note || '').trim().slice(0, 200),
            summary: `${String(data.title || message).trim().slice(0, 80)} · ${formatVnd(amount)}`,
          }
        : null;

    res.status(200).json({
      mode: parsed ? mode : mode === 'group_expense' || mode === 'personal_debt' ? 'reply' : mode,
      reply: String(data.reply || 'Mình đã xử lý xong yêu cầu của bạn.').trim().slice(0, 1200),
      targetGroupId: String(data.targetGroupId || '').trim().slice(0, 80),
      targetLedgerId: String(data.targetLedgerId || '').trim().slice(0, 80),
      parsed,
    });
  } catch {
    res.status(200).json(runLocalAssistantFallback(message, context, safeToday));
  }
}
