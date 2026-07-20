export function normalizePhone(text: string): string | null {
  const digits = text.replace(/\D/g, "");

  if (digits.length === 9)
    return "+998" + digits;

  if (digits.length === 12 && digits.startsWith("998"))
    return "+" + digits;

  return null;
}