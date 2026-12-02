export interface GstBreakdown {
  baseAmount: number;
  gstAmount: number;
  gstRate: number | null;
}

const GST_TAG_REGEX =
  /\[GST:\s*Base\s*₹([\d,]+(?:\.\d+)?)\s*\+\s*₹([\d,]+(?:\.\d+)?)(?:\s*\(([\d.]+)%\))?\]/i;

export function roundCurrency(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function formatInr(amount: number, decimals = 0): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const val = decimals === 0 ? Math.round(Math.abs(safe)) : Math.abs(safe);
  const formatted = val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${safe < 0 ? '-' : ''}₹${formatted}`;
}

export function extractGstFromNotes(notes?: string | null): {
  gst: GstBreakdown | null;
  cleanNotes: string;
} {
  if (!notes) {
    return { gst: null, cleanNotes: '' };
  }
  const match = notes.match(GST_TAG_REGEX);
  if (!match) {
    return { gst: null, cleanNotes: notes.trim() };
  }
  const baseAmount = parseFloat(match[1].replace(/,/g, ''));
  const gstAmount = parseFloat(match[2].replace(/,/g, ''));
  const gstRate = match[3] ? parseFloat(match[3]) : null;
  const cleanNotes = notes.replace(GST_TAG_REGEX, '').trim();

  if (!Number.isFinite(gstAmount) || gstAmount <= 0) {
    return { gst: null, cleanNotes };
  }

  return {
    gst: {
      baseAmount: Number.isFinite(baseAmount) ? roundCurrency(baseAmount) : 0,
      gstAmount: roundCurrency(gstAmount),
      gstRate: gstRate !== null && Number.isFinite(gstRate) ? gstRate : null,
    },
    cleanNotes,
  };
}

export function composeNotesWithGst(
  userNotes: string,
  gst: GstBreakdown | null,
): string | null {
  const cleaned = userNotes.replace(GST_TAG_REGEX, '').trim();
  if (!gst || gst.gstAmount <= 0) {
    return cleaned || null;
  }
  const baseStr = roundCurrency(gst.baseAmount).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  });
  const gstStr = roundCurrency(gst.gstAmount).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  });
  const ratePart = gst.gstRate && gst.gstRate > 0 ? ` (${gst.gstRate}%)` : '';
  const tag = `[GST: Base ₹${baseStr} + ₹${gstStr}${ratePart}]`;
  return cleaned ? `${cleaned}\n${tag}` : tag;
}

export function sumGstInput(expenses: Array<{ notes?: string | null }>): number {
  let total = 0;
  for (const exp of expenses) {
    const { gst } = extractGstFromNotes(exp.notes);
    if (gst && gst.gstAmount > 0) {
      total += gst.gstAmount;
    }
  }
  return roundCurrency(total);
}

export function formatHoldingDuration(dateInput: string | Date): string {
  const start = new Date(dateInput);
  if (Number.isNaN(start.getTime())) return '—';
  const now = new Date();
  if (start.getTime() > now.getTime()) return '0 days';

  let years = now.getFullYear() - start.getFullYear();
  let months = now.getMonth() - start.getMonth();
  let days = now.getDate() - start.getDate();

  if (days < 0) {
    const prevMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    days += prevMonthDays;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  if (years > 0 && months > 0) {
    return `${years} ${years === 1 ? 'yr' : 'yrs'}, ${months} ${months === 1 ? 'mo' : 'mos'}`;
  }
  if (years > 0) {
    return `${years} ${years === 1 ? 'yr' : 'yrs'}`;
  }
  if (months > 0) {
    return `${months} ${months === 1 ? 'mo' : 'mos'}`;
  }
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatMonthYear(monthKey: string, short = false): string {
  const parts = monthKey.split('-').map(Number);
  if (parts.length !== 2 || !parts[0] || !parts[1]) return monthKey;
  const [year, month] = parts;
  const list = short ? MONTHS_SHORT : MONTHS_FULL;
  const label = list[month - 1] || '';
  return `${label} ${year}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = (parseInt(mStr, 10) || new Date().getMonth() + 1) - 1;
  const next = new Date(y, m + delta, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
