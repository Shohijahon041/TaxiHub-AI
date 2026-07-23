/**
 * Barcha O'zbekiston mobil operatorlari prefikslari
 *
 * Beeline:    90, 91, 92, 20
 * Ucell:      50, 93, 94
 * Mobiuz:     87, 88, 97
 * Uzmobile:   70, 77, 95, 99
 * Humans:     33
 * Perfectum:  80, 98
 * Uztelecom:  55 (VoIP)
 */
export const UZ_MOBILE_PREFIXES = [
  '20', '33', '50', '55',
  '70', '77', '80', '87', '88',
  '90', '91', '92', '93', '94', '95', '97', '98', '99',
];

export const OPERATOR_NAMES: Record<string, string> = {
  '20': 'Beeline',
  '33': 'Humans',
  '50': 'Ucell',
  '55': 'Uztelecom',
  '70': 'Uzmobile',
  '77': 'Uzmobile',
  '80': 'Perfectum',
  '87': 'Mobiuz',
  '88': 'Mobiuz',
  '90': 'Beeline',
  '91': 'Beeline',
  '92': 'Beeline',
  '93': 'Ucell',
  '94': 'Ucell',
  '95': 'Uzmobile',
  '97': 'Mobiuz',
  '98': 'Perfectum',
  '99': 'Uzmobile',
};

export function getOperatorName(phone9: string): string | null {
  const prefix = phone9.substring(0, 2);
  return OPERATOR_NAMES[prefix] ?? null;
}

function isValidUzPrefix(prefix: string): boolean {
  return UZ_MOBILE_PREFIXES.includes(prefix);
}

/**
 * Barcha telefon raqam formatlarini 9 raqamli formatga normalizatsiya qiladi.
 *
 * Qo'llab-quvvatlanadigan formatlar:
 *   "95 2302112"         → "952302112"
 *   "+998911278902"      → "911278902"
 *   "91 212 12 12"       → "912121212"
 *   "91 212 1112"        → "912121112"
 *   "+998 91 127 89 02"  → "911278902"
 *   "998911278902"       → "911278902"
 *   "911278902"          → "911278902"
 *   "50 097 03 08"       → "500970308"
 *   "88 123 45 67"       → "881234567"
 *   "33 123 45 67"       → "331234567"
 *   "70 123 45 67"       → "701234567"
 *
 * Chiqish: 9 raqamli string yoki null
 */
export function normalizePhone(text: string): string | null {
  const digits = text.replace(/\D/g, "");

  // 12 raqam: 998XXXXXXXXX
  if (digits.length === 12 && digits.startsWith("998")) {
    const local = digits.substring(3);
    const prefix = local.substring(0, 2);
    if (isValidUzPrefix(prefix)) return local;
  }

  // 11 raqam: 998XXXXXXXXX (noto'g'ri format)
  if (digits.length === 11 && digits.startsWith("998")) {
    const local = digits.substring(3);
    const prefix = local.substring(0, 2);
    if (isValidUzPrefix(prefix)) return local;
  }

  // 10 raqam: 998XXXXXXXXX yoki XXXXXXXXXX
  if (digits.length === 10) {
    if (digits.startsWith("998")) {
      const local = digits.substring(3);
      const prefix = local.substring(0, 2);
      if (isValidUzPrefix(prefix)) return local;
    }
    const prefix = digits.substring(0, 2);
    if (isValidUzPrefix(prefix)) return digits;
  }

  // 9 raqam: XXXXXXXXX — barcha operator prefikslarini tekshirish
  if (digits.length === 9) {
    const prefix = digits.substring(0, 2);
    if (isValidUzPrefix(prefix)) return digits;
  }

  // 8 raqam: XXXXXXXX — oldiga operator kodi qo'shilishi mumkin
  if (digits.length === 8) {
    const prefix = digits.substring(0, 2);
    if (isValidUzPrefix(prefix)) return digits;
  }

  // 7 raqam: XXXXXXX — oldiga 90 qo'shiladi (eng ko'p ishlatiladigan)
  if (digits.length === 7) {
    return "90" + digits;
  }

  // Agar raqam ichida 998 bor va qolgan qismi to'g'ri
  const idx998 = digits.indexOf("998");
  if (idx998 >= 0) {
    const after998 = digits.substring(idx998 + 3);
    if (after998.length >= 9) {
      const nineDigits = after998.substring(0, 9);
      const prefix = nineDigits.substring(0, 2);
      if (isValidUzPrefix(prefix)) return nineDigits;
    }
  }

  // Oxirgi umid: 9+ raqamli bo'lsa va oxirgi 9 tasi to'g'ri formatda
  if (digits.length > 9) {
    const last9 = digits.substring(digits.length - 9);
    const prefix = last9.substring(0, 2);
    if (isValidUzPrefix(prefix)) return last9;
  }

  return null;
}

/**
 * Telefon raqamini +998 XX XXX XX XX formatda ko'rsatadi
 */
export function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 9) {
    return `+998 ${digits.substring(0, 2)} ${digits.substring(2, 5)} ${digits.substring(5, 7)} ${digits.substring(7)}`;
  }
  return phone;
}

/**
 * Telefon raqamini Telegram clickable link formatda ko'rsatadi
 * t.me/+998911278902 formatda
 */
export function formatPhoneLink(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 9) {
    return `+998${digits}`;
  }
  return phone;
}
