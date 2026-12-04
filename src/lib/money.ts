export const CURRENCY = "₪";
export const CURRENCY_NAME = "شيكل";

const nf = new Intl.NumberFormat("ar-SA-u-nu-latn", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const nfInt = new Intl.NumberFormat("ar-SA-u-nu-latn", {
  maximumFractionDigits: 0
});

/** يحوّل الأغورات إلى نص منسّق: 1250 → "12.50" */
export function money(minor: number): string {
  return nf.format(minor / 100);
}

/** مع العملة: "12.50 ₪" */
export function moneyWithCurrency(minor: number): string {
  return `${nf.format(minor / 100)} ${CURRENCY}`;
}

export function num(value: number): string {
  return nfInt.format(value);
}

export function toMinor(amount: number): number {
  return Math.round(amount * 100);
}

export function fromMinor(minor: number): number {
  return minor / 100;
}

export function lineTotal(unitPriceMinor: number, quantity: number): number {
  return unitPriceMinor * quantity;
}

const dateFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Riyadh"
});

const timeFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Riyadh"
});

const dateOnlyFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
  dateStyle: "long",
  timeZone: "Asia/Riyadh"
});

export function formatDateTime(value: Date | string): string {
  return dateFmt.format(new Date(value));
}

export function formatTime(value: Date | string): string {
  return timeFmt.format(new Date(value));
}

export function formatDate(value: Date | string): string {
  return dateOnlyFmt.format(new Date(value));
}

/** "منذ 3 دقائق" */
export function timeAgo(value: Date | string): string {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "الآن";
  if (minutes === 1) return "منذ دقيقة";
  if (minutes < 60) return `منذ ${num(minutes)} دقيقة`;
  const hours = Math.floor(minutes / 60);
  if (hours === 1) return "منذ ساعة";
  if (hours < 24) return `منذ ${num(hours)} ساعة`;
  return formatTime(value);
}
