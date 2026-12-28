export interface VietnamBank {
  code: string;
  shortName: string;
  name: string;
  bin: string;
}

export interface BankDeeplinkApp {
  appId: string;
  appName: string;
  bankName: string;
  appLogo?: string;
  deeplink?: string;
  shortBadge?: string;
  brandColor?: string;
}

export const VIETNAM_BANKS: VietnamBank[] = [
  { code: 'MB', shortName: 'MB Bank', name: 'Ngân hàng Quân Đội (MB)', bin: '970422' },
  { code: 'VCB', shortName: 'Vietcombank', name: 'Ngân hàng Ngoại thương (VCB)', bin: '970436' },
  { code: 'TCB', shortName: 'Techcombank', name: 'Ngân hàng Kỹ thương (TCB)', bin: '970407' },
  { code: 'BIDV', shortName: 'BIDV', name: 'Ngân hàng Đầu tư & Phát triển (BIDV)', bin: '970418' },
  { code: 'ICB', shortName: 'VietinBank', name: 'Ngân hàng Công thương (VietinBank)', bin: '970415' },
  { code: 'ACB', shortName: 'ACB', name: 'Ngân hàng Á Châu (ACB)', bin: '970416' },
  { code: 'VPB', shortName: 'VPBank', name: 'Ngân hàng Việt Nam Thịnh Vượng (VPBank)', bin: '970432' },
  { code: 'TPB', shortName: 'TPBank', name: 'Ngân hàng Tiên Phong (TPBank)', bin: '970423' },
  { code: 'STB', shortName: 'Sacombank', name: 'Ngân hàng Sài Gòn Thương Tín (Sacombank)', bin: '970403' },
  { code: 'VBA', shortName: 'Agribank', name: 'Ngân hàng Nông nghiệp (Agribank)', bin: '970405' },
  { code: 'VIB', shortName: 'VIB', name: 'Ngân hàng Quốc Tế (VIB)', bin: '970441' },
  { code: 'HDB', shortName: 'HDBank', name: 'Ngân hàng Phát triển TP.HCM (HDBank)', bin: '970437' },
  { code: 'OCB', shortName: 'OCB', name: 'Ngân hàng Phương Đông (OCB)', bin: '970448' },
  { code: 'MSB', shortName: 'MSB', name: 'Ngân hàng Hàng Hải (MSB)', bin: '970426' },
  { code: 'SHB', shortName: 'SHB', name: 'Ngân hàng Sài Gòn - Hà Nội (SHB)', bin: '970443' },
  { code: 'SEAB', shortName: 'SeABank', name: 'Ngân hàng Đông Nam Á (SeABank)', bin: '970440' },
  { code: 'EIB', shortName: 'Eximbank', name: 'Ngân hàng Xuất Nhập Khẩu (Eximbank)', bin: '970431' },
  { code: 'LPB', shortName: 'LPBank', name: 'Ngân hàng Lộc Phát Việt Nam (LPBank)', bin: '970449' },
  { code: 'NAB', shortName: 'Nam A Bank', name: 'Ngân hàng Nam Á (Nam A Bank)', bin: '970428' },
  { code: 'CIMB', shortName: 'CIMB', name: 'Ngân hàng TNHH MTV CIMB Việt Nam', bin: '422589' },
  { code: 'CAKE', shortName: 'CAKE by VPBank', name: 'Ngân hàng số CAKE by VPBank', bin: '546034' },
  { code: 'TIMO', shortName: 'Timo', name: 'Ngân hàng số Timo by BVBank', bin: '963388' },
];

/**
 * Built-in VietQR banking app deeplink catalog matching official VietQR appIds.
 * Used immediately for instant UI render and as fallback when offline.
 */
export const FALLBACK_BANK_DEEPLINK_APPS: BankDeeplinkApp[] = [
  {
    appId: 'icb',
    appName: 'VietinBank iPay',
    bankName: 'Ngân hàng TMCP Công thương Việt Nam',
    shortBadge: 'ICB',
    brandColor: '#005BAA',
  },
  {
    appId: 'mb',
    appName: 'MB Bank',
    bankName: 'Ngân hàng TMCP Quân đội',
    shortBadge: 'MB',
    brandColor: '#141ED2',
  },
  {
    appId: 'vcb',
    appName: 'VCB Digibank',
    bankName: 'Ngân hàng TMCP Ngoại Thương Việt Nam',
    shortBadge: 'VCB',
    brandColor: '#006837',
  },
  {
    appId: 'tcb',
    appName: 'Techcombank Mobile',
    bankName: 'Ngân hàng TMCP Kỹ Thương Việt Nam',
    shortBadge: 'TCB',
    brandColor: '#E31E24',
  },
  {
    appId: 'tpb',
    appName: 'TPBank Mobile',
    bankName: 'Ngân hàng TMCP Tiên Phong',
    shortBadge: 'TPB',
    brandColor: '#662D91',
  },
  {
    appId: 'bidv',
    appName: 'BIDV SmartBanking',
    bankName: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam',
    shortBadge: 'BIDV',
    brandColor: '#005689',
  },
  {
    appId: 'vba',
    appName: 'Agribank Plus',
    bankName: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam',
    shortBadge: 'AGR',
    brandColor: '#9E1F32',
  },
  {
    appId: 'acb',
    appName: 'ACB ONE',
    bankName: 'Ngân hàng TMCP Á Châu',
    shortBadge: 'ACB',
    brandColor: '#0066B3',
  },
  {
    appId: 'vpb',
    appName: 'VPBank NEO',
    bankName: 'Ngân hàng TMCP Việt Nam Thịnh Vượng',
    shortBadge: 'VPB',
    brandColor: '#00A651',
  },
  {
    appId: 'cimb',
    appName: 'OCTO by CIMB Vietnam',
    bankName: 'NH TNHH MTV CIMB Việt Nam',
    shortBadge: 'CIMB',
    brandColor: '#C8102E',
  },
  {
    appId: 'stb',
    appName: 'Sacombank Pay',
    bankName: 'Ngân hàng TMCP Sài Gòn Thương Tín',
    shortBadge: 'STB',
    brandColor: '#005BAC',
  },
  {
    appId: 'vib',
    appName: 'MyVIB',
    bankName: 'Ngân hàng TMCP Quốc Tế Việt Nam',
    shortBadge: 'VIB',
    brandColor: '#0066B2',
  },
  {
    appId: 'hdb',
    appName: 'HDBank',
    bankName: 'Ngân hàng TMCP Phát triển TP.HCM',
    shortBadge: 'HDB',
    brandColor: '#DA2128',
  },
  {
    appId: 'ocb',
    appName: 'OCB OMNI',
    bankName: 'Ngân hàng TMCP Phương Đông',
    shortBadge: 'OCB',
    brandColor: '#008C45',
  },
  {
    appId: 'msb',
    appName: 'MSB mBank',
    bankName: 'Ngân hàng TMCP Hàng Hải Việt Nam',
    shortBadge: 'MSB',
    brandColor: '#F37021',
  },
  {
    appId: 'shb',
    appName: 'SHB Mobile',
    bankName: 'Ngân hàng TMCP Sài Gòn - Hà Nội',
    shortBadge: 'SHB',
    brandColor: '#F47920',
  },
  {
    appId: 'seab',
    appName: 'SeAMobile',
    bankName: 'Ngân hàng TMCP Đông Nam Á',
    shortBadge: 'SEA',
    brandColor: '#C4161C',
  },
  {
    appId: 'eib',
    appName: 'Eximbank EDigi',
    bankName: 'Ngân hàng TMCP Xuất Nhập Khẩu Việt Nam',
    shortBadge: 'EIB',
    brandColor: '#005A9C',
  },
  {
    appId: 'lpb',
    appName: 'LPBank',
    bankName: 'Ngân hàng TMCP Lộc Phát Việt Nam',
    shortBadge: 'LPB',
    brandColor: '#F7941D',
  },
  {
    appId: 'nab',
    appName: 'Open Banking Nam A Bank',
    bankName: 'Ngân hàng TMCP Nam Á',
    shortBadge: 'NAB',
    brandColor: '#0054A6',
  },
  {
    appId: 'cake',
    appName: 'CAKE by VPBank',
    bankName: 'Ngân hàng số CAKE by VPBank',
    shortBadge: 'CAKE',
    brandColor: '#EC008C',
  },
  {
    appId: 'timo',
    appName: 'Timo Digital Bank',
    bankName: 'Ngân hàng số Timo by BVBank',
    shortBadge: 'TIMO',
    brandColor: '#5B2D90',
  },
  {
    appId: 'momo',
    appName: 'MoMo',
    bankName: 'Ví điện tử MoMo',
    shortBadge: 'MoMo',
    brandColor: '#A50064',
  },
  {
    appId: 'zalopay',
    appName: 'ZaloPay',
    bankName: 'Ví điện tử ZaloPay',
    shortBadge: 'ZPay',
    brandColor: '#0068FF',
  },
];

const BANK_APPS_CACHE_KEY = 'chianhanh_vietqr_apps_v1';
const RECENT_BANK_APP_KEY = 'chianhanh_recent_bank_app';
let inMemoryBankApps: BankDeeplinkApp[] | null = null;

export function getRecentBankAppId(): string {
  try {
    return localStorage.getItem(RECENT_BANK_APP_KEY) || '';
  } catch {
    return '';
  }
}

export function setRecentBankAppId(appId: string): void {
  try {
    localStorage.setItem(RECENT_BANK_APP_KEY, appId);
  } catch {
    // ignore storage errors
  }
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/i.test(navigator.userAgent);
}

/**
 * Fetches live VietQR banking app list (with official logos & deeplink prefixes),
 * cached for 24h in localStorage and gracefully merged with offline fallback list.
 */
export async function fetchVietQrBankApps(): Promise<BankDeeplinkApp[]> {
  if (inMemoryBankApps && inMemoryBankApps.length > 0) {
    return inMemoryBankApps;
  }

  const platform = isIosDevice() ? 'ios' : 'android';
  const cacheKey = `${BANK_APPS_CACHE_KEY}_${platform}`;

  try {
    const cachedRaw = localStorage.getItem(cacheKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { ts: number; apps: BankDeeplinkApp[] };
      if (parsed && Array.isArray(parsed.apps) && parsed.apps.length > 0 && Date.now() - parsed.ts < 86_400_000) {
        inMemoryBankApps = parsed.apps;
        return parsed.apps;
      }
    }
  } catch {
    // ignore cache parse errors
  }

  try {
    const endpoint =
      platform === 'ios'
        ? 'https://api.vietqr.io/v2/ios-app-deeplinks'
        : 'https://api.vietqr.io/v2/android-app-deeplinks';
    const res = await fetch(endpoint, { method: 'GET' });
    if (res.ok) {
      const data = (await res.json()) as {
        apps?: Array<{
          appId?: string;
          appName?: string;
          bankName?: string;
          appLogo?: string;
          deeplink?: string;
        }>;
      };
      if (Array.isArray(data?.apps) && data.apps.length > 0) {
        const fallbackMap = new Map(
          FALLBACK_BANK_DEEPLINK_APPS.map((a) => [a.appId.toLowerCase(), a])
        );
        const mapped: BankDeeplinkApp[] = data.apps
          .filter((a) => Boolean(a.appId && a.appName))
          .map((a) => {
            const id = String(a.appId).trim();
            const fb = fallbackMap.get(id.toLowerCase());
            return {
              appId: id,
              appName: String(a.appName).trim(),
              bankName: String(a.bankName || fb?.bankName || '').trim(),
              appLogo: a.appLogo ? String(a.appLogo).trim() : undefined,
              deeplink: a.deeplink ? String(a.deeplink).trim() : undefined,
              shortBadge: fb?.shortBadge || id.toUpperCase().slice(0, 4),
              brandColor: fb?.brandColor || '#F43F5E',
            };
          });
        if (mapped.length > 0) {
          inMemoryBankApps = mapped;
          try {
            localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), apps: mapped }));
          } catch {
            // ignore storage quota errors
          }
          return mapped;
        }
      }
    }
  } catch {
    // fallback silently when offline or CORS-blocked
  }

  return FALLBACK_BANK_DEEPLINK_APPS;
}

/**
 * Builds an official VietQR deep link URL that opens the chosen Vietnamese
 * banking app with recipient bank, account number, amount, and transfer note pre-filled.
 */
export function buildVietQrDeeplinkUrl(params: {
  appId: string;
  deeplinkBase?: string;
  bankCode: string;
  accountNumber: string;
  accountName?: string;
  amount?: number;
  description?: string;
}): string {
  const bank = findBankByCode(params.bankCode);
  const bankId = (bank?.code || params.bankCode || '').trim().toLowerCase();
  const cleanAccount = params.accountNumber.replace(/\s+/g, '').trim();
  const amountVal = params.amount && params.amount > 0 ? Math.round(params.amount) : 0;
  const cleanDesc = params.description
    ? stripVietnameseAccents(params.description).slice(0, 50)
    : '';
  const cleanName = params.accountName
    ? stripVietnameseAccents(params.accountName).toUpperCase().slice(0, 50)
    : '';

  const base =
    params.deeplinkBase && params.deeplinkBase.startsWith('http')
      ? params.deeplinkBase
      : `https://dl.vietqr.io/pay?app=${encodeURIComponent(params.appId)}`;

  const sep = base.includes('?') ? '&' : '?';
  const qs = new URLSearchParams();
  if (cleanAccount && bankId) {
    qs.set('ba', `${cleanAccount}@${bankId}`);
  }
  if (amountVal > 0) {
    qs.set('am', String(amountVal));
  }
  if (cleanDesc) {
    qs.set('tn', cleanDesc);
  }
  if (cleanName) {
    qs.set('bn', cleanName);
  }

  return `${base}${sep}${qs.toString()}`;
}

export function findBankByCode(code: string): VietnamBank | undefined {
  const clean = code.trim().toUpperCase();
  return VIETNAM_BANKS.find(
    (b) => b.code.toUpperCase() === clean || b.bin === clean || b.shortName.toUpperCase() === clean
  );
}

export function stripVietnameseAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9\s\-_.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

function crc16CcittFalse(str: string): string {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Generates an EMVCo / NAPAS247 VietQR compliant payload string.
 * Scannable directly by Vietnamese banking apps (MB, VCB, TCB, BIDV, MoMo, etc.).
 */
export function buildVietQRPayload(params: {
  bankCode: string;
  accountNumber: string;
  amount?: number;
  description?: string;
}): string | null {
  const bank = findBankByCode(params.bankCode);
  const cleanAccount = params.accountNumber.replace(/\s+/g, '').trim();
  if (!bank || !cleanAccount) return null;

  // Tag 38: Merchant Account Information (NAPAS VietQR)
  const napasAid = tlv('00', 'A000000727');
  const beneficiary = tlv('00', bank.bin) + tlv('01', cleanAccount);
  const serviceCode = tlv('02', 'QRIBFTTA'); // Fast transfer to account
  const merchantAccountInfo = tlv('38', napasAid + tlv('01', beneficiary) + serviceCode);

  const amountVal = params.amount && params.amount > 0 ? Math.round(params.amount) : 0;
  const pointOfInitiation = amountVal > 0 ? tlv('01', '12') : tlv('01', '11');

  let payload =
    tlv('00', '01') +
    pointOfInitiation +
    merchantAccountInfo +
    tlv('53', '704'); // VND ISO 4217 numeric code

  if (amountVal > 0) {
    payload += tlv('54', String(amountVal));
  }

  payload += tlv('58', 'VN');

  const cleanDesc = params.description
    ? stripVietnameseAccents(params.description).slice(0, 50)
    : '';
  if (cleanDesc) {
    payload += tlv('62', tlv('08', cleanDesc));
  }

  payload += '6304';
  return payload + crc16CcittFalse(payload);
}
