export type PinValidationResult =
  | { ok: true; pin: string }
  | { ok: false; error: string };

/**
 * التحقق من رمز الطاولة (4 أرقام غير بديهية مثل 1234 أو 1111 أو 1212).
 */
export function validateTablePin(raw: string): PinValidationResult {
  const pin = raw.trim();
  if (!/^\d{4}$/.test(pin)) {
    return { ok: false, error: "رمز الطاولة يجب أن يكون 4 أرقام بالضبط" };
  }

  // منع تكرار نفس الرقم 4 مرات (مثل 0000، 1111)
  if (/^(\d)\1{3}$/.test(pin)) {
    return { ok: false, error: "اختر رمزاً أصعب — لا يمكن استخدام نفس الرقم 4 مرات" };
  }

  const digits = pin.split("").map(Number);
  const diffs = [digits[1] - digits[0], digits[2] - digits[1], digits[3] - digits[2]];

  // منع 4 أرقام متتالية تصاعدياً أو تنازلياً (مثل 1234، 4321، 6789)
  if (diffs.every((d) => d === 1) || diffs.every((d) => d === -1)) {
    return { ok: false, error: "اختر رمزاً أصعب — لا يمكن استخدام 4 أرقام متتالية مثل 1234" };
  }

  // منع الأنماط المتكررة البسيطة (مثل 1212 أو 1122)
  if ((digits[0] === digits[2] && digits[1] === digits[3]) || (digits[0] === digits[1] && digits[2] === digits[3])) {
    return { ok: false, error: "اختر رمزاً أصعب — تجنّب الأنماط المتكررة مثل 1212 أو 1122" };
  }

  return { ok: true, pin };
}
