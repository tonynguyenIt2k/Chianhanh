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

function parseVietnameseAmount(text: string): number {
  const lower = stripDiacritics(text);

  // e.g. "1tr2", "1.5tr", "1,2 trieu", "2 cu"
  const trShort = lower.match(/(\d+)\s*(?:tr|trieu|cu)\s*(\d{1,2})\b/);
  if (trShort) {
    const whole = Number(trShort[1]);
    const fracStr = trShort[2];
    const frac = fracStr.length === 1 ? Number(fracStr) * 100_000 : Number(fracStr) * 10_000;
    return whole * 1_000_000 + frac;
  }
  const trDec = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|cu)\b/);
  if (trDec) {
    const val = Number(trDec[1].replace(',', '.'));
    if (!Number.isNaN(val)) return Math.round(val * 1_000_000);
  }

  // e.g. "2 xi" -> 200.000
  const xiMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*xi\b/);
  if (xiMatch) {
    const val = Number(xiMatch[1].replace(',', '.'));
    if (!Number.isNaN(val)) return Math.round(val * 100_000);
  }

  // e.g. "185k", "45 nghìn", "50 ngan", "120k5"
  const kShort = lower.match(/(\d+)\s*k\s*(\d)\b/);
  if (kShort) {
    return Number(kShort[1]) * 1_000 + Number(kShort[2]) * 100;
  }
  const kMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:k|nghin|ngan)\b/);
  if (kMatch) {
    const val = Number(kMatch[1].replace(',', '.'));
    if (!Number.isNaN(val)) return Math.round(val * 1_000);
  }

  // Formatted VND: "4.000", "1.250.000", "4,000đ"
  const formattedMatch = lower.match(/\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:d|vnd|dong)?\b/);
  if (formattedMatch) {
    const num = Number(formattedMatch[1].replace(/[.,]/g, ''));
    if (!Number.isNaN(num) && num > 0) return num;
  }

  // Plain integer >= 1000 or followed by đ/vnd/dong
  const plainCurrency = lower.match(/\b(\d+)\s*(?:d|vnd|dong)\b/);
  if (plainCurrency) {
    const num = Number(plainCurrency[1]);
    if (!Number.isNaN(num) && num > 0) return num;
  }
  const plainNumber = lower.match(/\b(\d{4,})\b/);
  if (plainNumber) {
    const num = Number(plainNumber[1]);
    if (!Number.isNaN(num) && num > 0) return num;
  }

  return 0;
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split('-').map(Number);
  const d =
    parts.length === 3
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
      : new Date();
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function parseRelativeDueDate(text: string, safeToday: string): string {
  const lower = stripDiacritics(text);
  if (/\bngay mai\b|\bmai tra\b|\bhen mai\b/.test(lower)) {
    return addDaysIso(safeToday, 1);
  }
  if (/\bngay kia\b|\bmot\b/.test(lower)) {
    return addDaysIso(safeToday, 2);
  }
  if (/\btuan sau\b/.test(lower)) {
    return addDaysIso(safeToday, 7);
  }
  const thuMatch = lower.match(/\bthu\s*([2-7])\b/);
  if (thuMatch) {
    const targetDow = Number(thuMatch[1]) - 1; // Mon=1..Sat=6
    const parts = safeToday.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    const curDow = d.getUTCDay();
    let diff = (targetDow - curDow + 7) % 7;
    if (diff === 0) diff = 7;
    return addDaysIso(safeToday, diff);
  }
  if (/\bchu nhat\b|\bcn\b|\bcuoi tuan\b/.test(lower)) {
    const parts = safeToday.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    const curDow = d.getUTCDay();
    let diff = (0 - curDow + 7) % 7;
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

function parseVietnameseFallback(params: {
  text: string;
  mode: 'group' | 'personal';
  memberNames: string[];
  currentUserName: string;
  safeToday: string;
}) {
  const { text, mode, memberNames, currentUserName, safeToday } = params;
  const lower = stripDiacritics(text);
  const amount = parseVietnameseAmount(text);

  // Match excluded members after "tru" / "khong tinh"
  const excludedNames: string[] = [];
  const exclIdx = lower.search(/\b(tru|khong tinh|bo qua)\b/);
  const exclPart = exclIdx >= 0 ? lower.slice(exclIdx) : '';
  for (const name of memberNames) {
    const norm = stripDiacritics(name);
    const shortName = norm.split(/\s+/).pop() || norm;
    if (exclPart && (exclPart.includes(norm) || (shortName.length >= 2 && exclPart.includes(shortName)))) {
      excludedNames.push(name);
    }
  }

  // Match payer
  let paidByName = '';
  if (/\b(minh|toi|em|anh|tao)\s*(tra|thanh toan|chi|ung|dong)\b/.test(lower)) {
    paidByName = currentUserName || memberNames[0] || '';
  } else {
    for (const name of memberNames) {
      if (excludedNames.includes(name)) continue;
      const norm = stripDiacritics(name);
      const shortName = norm.split(/\s+/).pop() || norm;
      const escapedFull = norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedShort = shortName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const payerRegex = new RegExp(`(?:${escapedFull}|${escapedShort})\\s*(?:tra|thanh toan|chi|ung|dong)`);
      if (payerRegex.test(lower)) {
        paidByName = name;
        break;
      }
    }
  }

  // Personal debt fields
  let debtDirection: 'they_owe_me' | 'i_owe_them' = 'they_owe_me';
  let debtEntryType: 'add' | 'subtract' = 'add';
  if (/\b(minh|toi)\s*(vay|muon|no)\b/.test(lower)) {
    debtDirection = 'i_owe_them';
  } else if (/\bcho\s+.+\s+(vay|muon)\b|\b(vay|muon|no)\b/.test(lower)) {
    debtDirection = 'they_owe_me';
  }
  if (/\b(da tra|vua tra|tra bot|thanh toan|chuyen tra)\b/.test(lower)) {
    debtEntryType = 'subtract';
  }

  // Extract person name for personal debt
  let personName = '';
  if (mode === 'personal') {
    const cleanedForName = text
      .replace(/^(cho\s+)?/i, '')
      .split(/\s+(?:vay|mượn|muon|nợ|no|trả|tra|đã|da|vừa|vua)\b/i)[0]
      .trim();
    if (
      cleanedForName &&
      !/^(mình|minh|tôi|toi|em|anh)$/i.test(cleanedForName) &&
      cleanedForName.length <= 40
    ) {
      personName = cleanedForName;
    }
  }

  // Clean title
  let title = text
    .replace(/\b\d{1,3}(?:[.,]\d{3})+\s*(?:đ|d|vnd|đồng|dong)?\b/gi, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:k|tr|triệu|trieu|nghìn|nghin|ngàn|ngan|xị|xi|củ|cu|đ|vnd)\b/gi, '')
    .replace(/\b(mình|tôi|minh|toi)\s*(trả|tra|chi|ứng|ung|thanh toán|thanh toan)\b/gi, '')
    .replace(/\b(trừ|tru|không tính|khong tinh)\s+.+$/i, '')
    .replace(/[,.\-–]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title || title.length < 2) {
    title = mode === 'personal' ? text.trim().slice(0, 80) : 'Khoản chi nhanh';
  }

  const dueDate = parseRelativeDueDate(text, safeToday);
  const category = inferCategory(text);
  const intent = mode === 'personal' ? 'personal_debt' : 'group_expense';

  return {
    intent,
    title: title.slice(0, 120),
    amount,
    category,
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
    note: mode === 'personal' ? text.trim().slice(0, 200) : '',
    summary: `${title} · ${amount.toLocaleString('vi-VN')} ₫`,
  };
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
  const cleanText = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
  if (cleanText.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập hoặc đọc câu mô tả khoản chi/nợ.' });
    return;
  }

  const rawToday = typeof body.today === 'string' ? body.today : typeof body.todayIso === 'string' ? body.todayIso : '';
  const safeToday = /^\d{4}-\d{2}-\d{2}$/.test(rawToday)
    ? rawToday
    : new Date().toISOString().slice(0, 10);
  const safeMembers = Array.isArray(body.memberNames)
    ? body.memberNames.map((n) => String(n).trim().slice(0, 80)).filter(Boolean).slice(0, 50)
    : [];
  const safeUser = typeof body.currentUserName === 'string' ? body.currentUserName.trim().slice(0, 80) : '';
  const targetMode: 'group' | 'personal' = body.mode === 'personal' ? 'personal' : 'group';

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(200).json(
      parseVietnameseFallback({
        text: cleanText,
        mode: targetMode,
        memberNames: safeMembers,
        currentUserName: safeUser,
        safeToday,
      })
    );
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

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'Bạn là bộ phân tích câu tiếng Việt cho ứng dụng chia tiền nhóm & sổ nợ ChiaNhanh. ' +
        `Ngày hiện tại là ${safeToday}. ` +
        'Quy đổi mọi số tiền tiếng Việt sang VND nguyên: ví dụ 185k -> 185000, 1tr2 / 1.2tr / 1 triệu 2 -> 1200000, 50 nghìn -> 50000, 2 xị -> 200000, 1 củ -> 1000000, 4.000 -> 4000. ' +
        'Hiểu các mốc ngày tương đối ("hôm qua", "ngày mai", "thứ 6", "cuối tuần", "tuần sau", "đầu tháng sau") thành YYYY-MM-DD dựa trên ngày hiện tại. ' +
        'Nếu câu nói có nhắc tên thành viên gần đúng với danh sách nhóm, hãy chuẩn hóa khớp đúng tên trong danh sách thành viên. ' +
        'Nếu người dùng nói "trừ Lan" hoặc "không tính Nam", đưa tên đó vào excludedNames và không đưa vào participantNames. ' +
        'Nếu người dùng nói "mình trả" hoặc "tôi trả", dùng tên người dùng hiện tại làm paidByName.',
      input:
        `Chế độ hiện tại: ${targetMode === 'group' ? 'Khoản chi nhóm' : 'Sổ nợ cá nhân'}.\n` +
        `Người dùng hiện tại: ${safeUser || '(không rõ)'}.\n` +
        `Danh sách thành viên nhóm: ${safeMembers.length > 0 ? safeMembers.join(', ') : '(không có)'}.\n` +
        `Câu nhập của người dùng: "${cleanText}"\n` +
        'Hãy phân tích và trả về JSON có cấu trúc chính xác.',
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            intent: { type: 'string', enum: ['group_expense', 'personal_debt'] },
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
            summary: { type: 'string' },
          },
          required: [
            'intent',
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
            'summary',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(200).json(
        parseVietnameseFallback({
          text: cleanText,
          mode: targetMode,
          memberNames: safeMembers,
          currentUserName: safeUser,
          safeToday,
        })
      );
      return;
    }

    const parsed = JSON.parse(rawText);
    const validCategories = ['an_uong', 'di_chuyen', 'luu_tru', 'vui_choi', 'mua_sam', 'khac'];
    const debtDirection = parsed.debtDirection === 'i_owe_them' ? 'i_owe_them' : 'they_owe_me';
    const debtEntryType = parsed.debtEntryType === 'subtract' ? 'subtract' : 'add';

    res.status(200).json({
      intent: parsed.intent === 'personal_debt' ? 'personal_debt' : 'group_expense',
      title: String(parsed.title || cleanText).trim().slice(0, 120),
      amount: Math.max(0, Math.round(Number(parsed.amount) || 0)),
      category: validCategories.includes(parsed.category) ? parsed.category : 'an_uong',
      paidByName: String(parsed.paidByName || '').trim().slice(0, 80),
      participantNames: Array.isArray(parsed.participantNames)
        ? parsed.participantNames.map((s: unknown) => String(s).trim().slice(0, 80)).filter(Boolean)
        : [],
      excludedNames: Array.isArray(parsed.excludedNames)
        ? parsed.excludedNames.map((s: unknown) => String(s).trim().slice(0, 80)).filter(Boolean)
        : [],
      personName: String(parsed.personName || '').trim().slice(0, 80),
      debtDirection,
      direction: debtDirection,
      debtEntryType,
      entryType: debtEntryType,
      entryDate:
        typeof parsed.entryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.entryDate)
          ? parsed.entryDate
          : safeToday,
      dueDate:
        typeof parsed.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.dueDate)
          ? parsed.dueDate
          : '',
      note: String(parsed.note || '').trim().slice(0, 200),
      summary: String(parsed.summary || '').trim().slice(0, 220),
    });
  } catch {
    res.status(200).json(
      parseVietnameseFallback({
        text: cleanText,
        mode: targetMode,
        memberNames: safeMembers,
        currentUserName: safeUser,
        safeToday,
      })
    );
  }
}
