export interface VietnamBank {
  code: string;
  shortName: string;
  name: string;
  bin: string;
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
  { code: 'CAKE', shortName: 'CAKE by VPBank', name: 'Ngân hàng số CAKE by VPBank', bin: '546034' },
  { code: 'TIMO', shortName: 'Timo', name: 'Ngân hàng số Timo by BVBank', bin: '963388' },
];

export function findBankByCode(code: string): VietnamBank | undefined {
  return VIETNAM_BANKS.find((b) => b.code === code || b.bin === code);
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
