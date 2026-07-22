const CYRILLIC_TO_LATIN: Record<string, string> = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd',
  'е': 'e', 'ё': 'yo', 'ж': 'j', 'з': 'z', 'и': 'i',
  'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n',
  'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't',
  'у': 'u', 'ф': 'f', 'х': 'x', 'ц': 'ts', 'ч': 'ch',
  'ш': 'sh', 'щ': 'shch', 'ъ': '', 'ы': 'y', 'ь': '',
  'э': 'e', 'ю': 'yu', 'я': 'ya',
  'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Д': 'D',
  'Е': 'E', 'Ё': 'Yo', 'Ж': 'J', 'З': 'Z', 'И': 'I',
  'Й': 'Y', 'К': 'K', 'Л': 'L', 'М': 'M', 'Н': 'N',
  'О': 'O', 'П': 'P', 'Р': 'R', 'С': 'S', 'Т': 'T',
  'У': 'U', 'Ф': 'F', 'Х': 'X', 'Ц': 'Ts', 'Ч': 'Ch',
  'Ш': 'Sh', 'Щ': 'Shch', 'Ъ': '', 'Ы': 'Y', 'Ь': '',
  'Э': 'E', 'Ю': 'Yu', 'Я': 'Ya',
  'қ': 'q', 'ғ': 'g\'', 'ў': 'o\'', 'ҳ': 'h',
  'Қ': 'Q', 'Ғ': 'G\'', 'Ў': 'O\'', 'Ҳ': 'H',
};

export function transliterateCyrillic(text: string): string {
  return text.split('').map(char => CYRILLIC_TO_LATIN[char] ?? char).join('');
}

export function normalizeText(text: string): string {
  const hasCyrillic = /[а-яА-ЯёЁъьыЭ]/.test(text);
  if (!hasCyrillic) return text;
  return transliterateCyrillic(text);
}

const TIME_EXPRESSIONS: Record<string, string> = {
  'ertalab': 'morning',
  'tongda': 'morning',
  'ertalabki': 'morning',
  'kunduzi': 'afternoon',
  'kun paytida': 'afternoon',
  'peshin': 'midday',
  'peshinda': 'midday',
  'tushdan keyin': 'afternoon',
  'kechqurun': 'evening',
  'kechda': 'evening',
  'kechpeshin': 'afternoon',
  'tunda': 'night',
  'kecha': 'night',
  'yarmida': 'night',
  'yarim tunda': 'night',
};

export interface TimeInfo {
  hour: number | null;
  minute: number | null;
  period: string | null;
  raw: string | null;
}

export function parseTime(text: string): TimeInfo {
  const lower = text.toLowerCase();

  // "05:00", "5:00", "05.00", "17:30" format
  const timeMatch = lower.match(/(\d{1,2})[:\.\s](\d{2})\b/);
  if (timeMatch) {
    const hour = parseInt(timeMatch[1], 10);
    const minute = parseInt(timeMatch[2], 10);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      let period: string | null = null;
      for (const [expr, p] of Object.entries(TIME_EXPRESSIONS)) {
        if (lower.includes(expr)) { period = p; break; }
      }
      return { hour, minute, period, raw: `${timeMatch[1]}:${timeMatch[2]}` };
    }
  }

  // "soat ertalab 5", "soat 5 da"
  const soatMatch = lower.match(/soat\s+(\d{1,2})(?:\s*da|\s*ta|\s*da)?/);
  if (soatMatch) {
    const hour = parseInt(soatMatch[1], 10);
    if (hour >= 0 && hour <= 23) {
      let period: string | null = null;
      for (const [expr, p] of Object.entries(TIME_EXPRESSIONS)) {
        if (lower.includes(expr)) { period = p; break; }
      }
      return { hour, minute: 0, period, raw: `${hour}:00` };
    }
  }

  // Just time expressions
  for (const [expr, period] of Object.entries(TIME_EXPRESSIONS)) {
    if (lower.includes(expr)) {
      return { hour: null, minute: null, period, raw: expr };
    }
  }

  return { hour: null, minute: null, period: null, raw: null };
}
