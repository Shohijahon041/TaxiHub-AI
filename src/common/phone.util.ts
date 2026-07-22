/**
 * Barcha telefon raqam formatlarini 9 raqamli formatga normalizatsiya qiladi.
 *
 * Kirish formatlari:
 *   "95 2302112"         → "952302112"
 *   "+998911278902"      → "911278902"
 *   "91 212 12 12"       → "912121212"
 *   "91 212 1112"        → "912121112"
 *   "+998 91 127 89 02"  → "911278902"
 *   "998911278902"       → "911278902"
 *   "911278902"          → "911278902"
 *   "91278902"           → "91278902" (7 raqamli — oldiga 9 qo'shiladi)
 *
 * Chiqish: 9 raqamli string yoki null
 */
export function normalizePhone(text: string): string | null {
  const digits = text.replace(/\D/g, "");

  // 12 raqam: 998XXXXXXXXX
  if (digits.length === 12 && digits.startsWith("998")) {
    return digits.substring(3);
  }

  // 11 raqam: 998XXXXXXXXX (noto'g'ri format)
  if (digits.length === 11 && digits.startsWith("998")) {
    return digits.substring(3);
  }

  // 10 raqam: 998XXXXXXXXX yoki 9XXXXXXXXX
  if (digits.length === 10) {
    if (digits.startsWith("998")) {
      return digits.substring(3);
    }
    if (digits.startsWith("9")) {
      return digits.substring(1);
    }
  }

  // 9 raqam: XXXXXXXXX (9 bilan boshlanishi kerak)
  if (digits.length === 9 && digits.startsWith("9")) {
    return digits;
  }

  // 8 raqam: XXXXXXXX (oldiga 9 qo'shiladi)
  if (digits.length === 8 && digits.startsWith("9")) {
    return "9" + digits;
  }

  // 7 raqam: XXXXXXX (oldiga 99 qo'shiladi)
  if (digits.length === 7) {
    return "99" + digits;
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
