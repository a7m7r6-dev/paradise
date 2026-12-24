/**
 * Converts Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits to ASCII 0-9.
 */
export function normalizeDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * Normalizes Yemeni, Saudi, and valid international phone numbers into E.164 format.
 * Examples:
 * - "771234567" -> "+967771234567"
 * - "0771234567" -> "+967771234567"
 * - "00967771234567" -> "+967771234567"
 * - "0551234567" -> "+966551234567"
 * - "551234567" -> "+966551234567"
 * - "+971501234567" -> "+971501234567"
 */
export function normalizePhoneNumber(rawInput: string): string | null {
  if (!rawInput || typeof rawInput !== 'string') return null;

  const cleaned = normalizeDigits(rawInput)
    .trim()
    .replace(/[\s\-().]/g, '');

  if (!cleaned) return null;

  // Convert 00 international prefix to +
  let value = cleaned.startsWith('00') ? `+${cleaned.slice(2)}` : cleaned;

  // Explicit international format
  if (value.startsWith('+')) {
    const digits = value.slice(1);
    if (!/^\d{8,15}$/.test(digits)) return null;
    if (digits.startsWith('967')) {
      const local = digits.slice(3);
      return /^7[01378]\d{7}$/.test(local) ? `+967${local}` : null;
    }
    if (digits.startsWith('966')) {
      const local = digits.slice(3);
      return /^5\d{8}$/.test(local) ? `+966${local}` : null;
    }
    return `+${digits}`;
  }

  // Only digits left
  if (!/^\d+$/.test(value)) return null;

  // Yemeni without +
  if (value.startsWith('967') && value.length === 12) {
    const local = value.slice(3);
    return /^7[01378]\d{7}$/.test(local) ? `+967${local}` : null;
  }
  if (/^7[01378]\d{7}$/.test(value)) {
    return `+967${value}`;
  }
  if (/^07[01378]\d{7}$/.test(value)) {
    return `+967${value.slice(1)}`;
  }

  // Saudi without +
  if (value.startsWith('966') && value.length === 12) {
    const local = value.slice(3);
    return /^5\d{8}$/.test(local) ? `+966${local}` : null;
  }
  if (/^05\d{8}$/.test(value)) {
    return `+966${value.slice(1)}`;
  }
  if (/^5\d{8}$/.test(value)) {
    return `+966${value}`;
  }

  return null;
}

export function formatPhoneForDisplay(phone: string): string {
  const normalized = normalizePhoneNumber(phone) ?? phone;
  if (normalized.startsWith('+967') && normalized.length === 13) {
    return `+967 ${normalized.slice(4, 7)} ${normalized.slice(7, 10)} ${normalized.slice(10)}`;
  }
  if (normalized.startsWith('+966') && normalized.length === 13) {
    return `+966 ${normalized.slice(4, 6)} ${normalized.slice(6, 9)} ${normalized.slice(9)}`;
  }
  return normalized;
}
