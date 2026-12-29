import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(val?: number | string | null): string {
  if (val === null || val === undefined) return '₹0.00';
  const num = typeof val === 'string' ? parseFloat(val.replace(/,/g, '').trim()) : val;
  if (isNaN(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatNumber(val?: number | null): string {
  if (val === null || val === undefined || isNaN(val)) return '0';
  return new Intl.NumberFormat('en-IN').format(val);
}

export function cleanNumeric(val?: number | string | null): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  // If already formatted like DD.MM.YYYY, return as is
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) return dateStr;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}.${month}.${year}`;
  } catch {
    return dateStr;
  }
}

/**
 * Normalizes nominal size (e.g., '3", 150#' -> '3') so that ratings and pressure classes
 * remain comparable across manufacturers.
 */
export function sizeCore(size?: string | null): string {
  if (!size) return '';
  let s = String(size).trim();
  s = s.replace(/#.*$/, '');
  s = s.replace(/[/,\s]+(150|300|600|900|1500|2500).*$/i, '');
  s = s.replace(/\s*(NB|MM|INCH|")/gi, '');
  return s.trim();
}

/**
 * Maps raw instrument text to standardized canonical engineering group.
 */
export function analysisGroupFor(type?: string | null): string {
  if (!type) return 'GENERAL';
  const t = String(type).toUpperCase();
  if (t.includes('CORIOLIS')) return 'CORIOLIS_FLOW_TRANSMITTER';
  if (t.includes('MAGNETIC') || t.includes('MAGFLOW')) return 'MAGNETIC_FLOW_TRANSMITTER';
  if (t.includes('VORTEX')) return 'VORTEX_FLOW_TRANSMITTER';
  if (t.includes('RADAR') || t.includes('LEVEL')) return 'RADAR_LEVEL_TRANSMITTER';
  if (t.includes('DIFF') || t.includes('DP ')) return 'DIFF_PRESSURE_TRANSMITTER';
  if (t.includes('PRESSURE')) return 'PRESSURE_TRANSMITTER';
  if (t.includes('TEMP')) return 'TEMPERATURE_TRANSMITTER';
  if (t.includes('BALL')) return 'ON_OFF_BALL_VALVE';
  if (t.includes('BUTTERFLY')) return 'BUTTERFLY_VALVE';
  if (t.includes('GLOBE') || t.includes('CONTROL VALVE')) return 'CONTROL_VALVE_GLOBE';
  if (t.includes('SOV') || t.includes('SOLENOID')) return 'INLINE_SOV';
  return t.replace(/[^A-Z0-9]/g, '_');
}
