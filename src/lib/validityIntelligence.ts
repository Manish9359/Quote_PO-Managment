import { QuotationRecord } from '../api/types';
import { formatINR, cleanNumeric } from './utils';

export type ValidityStatus = 'FULFILLED' | 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED';

export interface QuoteValidityAnalysis {
  id: string;
  quoteRef: string;
  quoteDateStr: string;
  quoteDate: Date | null;
  validityTerms: string;
  validityDays: number;
  validUntil: string; // Formatted DD.MM.YYYY
  validUntilDate: Date | null;
  daysRemaining: number;
  status: ValidityStatus;
  statusLabel: string;
  statusColor: string;
  totalPrice: number;
  hasPo: boolean;
  poNumber?: string;
  vendorName: string;
  contactEmail?: string;
  instrumentType: string;
  make: string;
  model?: string;
  rawRecord: QuotationRecord;
}

export interface ValidityRadarSummary {
  totalQuotes: number;
  totalItems: number;
  activeCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  fulfilledCount: number;
  activeItemsCount: number;
  expiringSoonItemsCount: number;
  expiredItemsCount: number;
  fulfilledItemsCount: number;
  atRiskValue: number;
  activeValue: number;
  expiredValue: number;
  criticalQuotes: QuoteValidityAnalysis[];
}

/**
 * Robust date parser supporting DD.MM.YYYY, YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, DD-Mon-YYYY.
 */
export function parseDateFlexible(dateStr?: string | null): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const s = dateStr.trim();
  if (!s) return null;

  // 1. DD.MM.YYYY or DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  // 2. YYYY-MM-DD (ISO)
  const ymdMatch = s.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  // 3. DD-Mon-YYYY (e.g. 31-Aug-2026 or 14-Aug-2025)
  const monMap: Record<string, number> = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  };
  const monMatch = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[-/ ](\d{4})$/);
  if (monMatch) {
    const day = parseInt(monMatch[1], 10);
    const mStr = monMatch[2].toLowerCase();
    const year = parseInt(monMatch[3], 10);
    if (monMap[mStr] !== undefined) {
      const d = new Date(year, monMap[mStr], day);
      if (!isNaN(d.getTime())) return d;
    }
  }

  // Fallback native Date constructor
  try {
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d;
  } catch {
    // Ignore
  }

  return null;
}

/**
 * Format date to standard DD.MM.YYYY string
 */
export function formatDDMMYYYY(d: Date | null): string {
  if (!d || isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

/**
 * Extracts numeric validity duration in days from validity string terms.
 * Defaults to 30 days if unspecified (standard commercial baseline).
 */
export function parseValidityDurationDays(valStr?: string | null): number {
  if (!valStr || typeof valStr !== 'string') return 30;
  const s = valStr.toLowerCase().trim();

  // Explicit days, e.g. "30 days", "60 Days", "validity: 45 days"
  const mDays = s.match(/(\d+)\s*days?/);
  if (mDays) return parseInt(mDays[1], 10);

  // Weeks, e.g. "4 weeks" -> 28 days
  const mWeeks = s.match(/(\d+)\s*weeks?/);
  if (mWeeks) return parseInt(mWeeks[1], 10) * 7;

  // Months, e.g. "1 month" -> 30, "2 months" -> 60
  const mMonths = s.match(/(\d+)\s*months?/);
  if (mMonths) return parseInt(mMonths[1], 10) * 30;

  // Digits only
  const mDigits = s.match(/^(\d+)$/);
  if (mDigits) return parseInt(mDigits[1], 10);

  return 30;
}

/**
 * Analyzes validity for a single quotation record.
 */
export function analyzeQuoteValidity(
  record: QuotationRecord,
  referenceDate: Date = new Date()
): QuoteValidityAnalysis {
  const quoteRef = record['Quote Ref'] || 'N/A';
  const quoteDateStr = record['Quote Date'] || '';
  const quoteDate = parseDateFlexible(quoteDateStr);

  const validityTerms = String(
    record.Validity || record.validity || record['Quote Validity'] || '30 Days'
  ).trim();
  const validityDays = parseValidityDurationDays(validityTerms);

  // Calculate valid until date
  let validUntilDate: Date | null = null;
  if (quoteDate) {
    validUntilDate = new Date(quoteDate.getTime());
    validUntilDate.setDate(validUntilDate.getDate() + validityDays);
  }

  // Calculate days remaining
  let daysRemaining = 0;
  if (validUntilDate) {
    const diffTime = validUntilDate.getTime() - referenceDate.getTime();
    daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  } else {
    daysRemaining = 30;
  }

  // Check PO fulfillment
  const typeStr = (record['Upload Type'] || record['Document Type'] || '').toLowerCase();
  const isPO = typeStr.includes('purchase') || typeStr.includes('po') || (record['Quote Ref'] || '').toUpperCase().includes('PO');
  const hasPo = Boolean(record.has_po || record.po_number || record.po_status === 'ORDERED' || isPO);
  const poNumber = record.po_number || (isPO ? record['Quote Ref'] : undefined);

  let status: ValidityStatus = 'ACTIVE';
  let statusLabel = `Valid (${daysRemaining}d left)`;
  let statusColor = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

  if (hasPo) {
    status = 'FULFILLED';
    statusLabel = `PO Locked (${poNumber || 'Fulfilled'})`;
    statusColor = 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  } else if (daysRemaining < 0) {
    status = 'EXPIRED';
    const daysAgo = Math.abs(daysRemaining);
    if (daysAgo > 60) {
      statusLabel = `Historical Baseline`;
      statusColor = 'bg-slate-500/15 text-slate-300 border-slate-500/30';
    } else {
      statusLabel = `Expired ${daysAgo}d ago`;
      statusColor = 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    }
  } else if (daysRemaining <= 7) {
    status = 'EXPIRING_SOON';
    statusLabel = daysRemaining === 0 ? 'Expires Today' : `Expires in ${daysRemaining}d`;
    statusColor = 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse';
  }

  const qty = Number(record.Qty || record.quantity || 1);
  const unitPrice = cleanNumeric(record['Price INR'] || record['Unit Price'] || 0);
  const totalPrice = Number(record['Total Price']) || (qty * unitPrice);

  const vendorName = String(
    record.Vendor || record['Vendor Name'] || record.Supplier || record.Make || 'Vendor'
  ).trim();

  return {
    id: record.id || quoteRef,
    quoteRef,
    quoteDateStr,
    quoteDate,
    validityTerms,
    validityDays,
    validUntil: formatDDMMYYYY(validUntilDate),
    validUntilDate,
    daysRemaining,
    status,
    statusLabel,
    statusColor,
    totalPrice,
    hasPo,
    poNumber,
    vendorName,
    contactEmail: record['Contact Email'] || undefined,
    instrumentType: record['Instrument Type'] || 'Instrumentation',
    make: record.Make || 'Make',
    model: record.Model || undefined,
    rawRecord: record,
  };
}

/**
 * Builds system-wide Validity Radar summary metrics from records.
 */
export function buildValidityRadarSummary(
  records: QuotationRecord[],
  referenceDate: Date = new Date()
): ValidityRadarSummary {
  const analyses = records.map((r) => analyzeQuoteValidity(r, referenceDate));

  let activeItemsCount = 0;
  let expiringSoonItemsCount = 0;
  let expiredItemsCount = 0;
  let fulfilledItemsCount = 0;
  let atRiskValue = 0;
  let activeValue = 0;
  let expiredValue = 0;

  // Group by unique quotation reference so quote counts reflect actual quotes, not line-item rows
  const quoteGroups = new Map<string, QuoteValidityAnalysis>();

  analyses.forEach((a) => {
    if (a.status === 'FULFILLED') {
      fulfilledItemsCount++;
    } else if (a.status === 'EXPIRING_SOON') {
      expiringSoonItemsCount++;
      atRiskValue += a.totalPrice;
    } else if (a.status === 'EXPIRED') {
      expiredItemsCount++;
      expiredValue += a.totalPrice;
    } else {
      activeItemsCount++;
      activeValue += a.totalPrice;
    }

    const groupKey = `${a.status}::${(a.quoteRef || a.poNumber || a.id).trim().toUpperCase()}`;
    const existing = quoteGroups.get(groupKey);
    if (!existing) {
      quoteGroups.set(groupKey, { ...a });
    } else {
      existing.totalPrice += a.totalPrice;
    }
  });

  let activeCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;
  let fulfilledCount = 0;
  const criticalQuotes: QuoteValidityAnalysis[] = [];

  quoteGroups.forEach((g) => {
    if (g.status === 'FULFILLED') {
      fulfilledCount++;
    } else if (g.status === 'EXPIRING_SOON') {
      expiringSoonCount++;
      criticalQuotes.push(g);
    } else if (g.status === 'EXPIRED') {
      expiredCount++;
      criticalQuotes.push(g);
    } else {
      activeCount++;
    }
  });

  // Sort critical quotes: soonest expiring first, then expired
  criticalQuotes.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return {
    totalQuotes: quoteGroups.size,
    totalItems: records.length,
    activeCount,
    expiringSoonCount,
    expiredCount,
    fulfilledCount,
    activeItemsCount,
    expiringSoonItemsCount,
    expiredItemsCount,
    fulfilledItemsCount,
    atRiskValue,
    activeValue,
    expiredValue,
    criticalQuotes,
  };
}

/**
 * Generates an official commercial Validity Extension Request email.
 */
export function generateExtensionRequestEmail(
  analysis: QuoteValidityAnalysis,
  requestedExtensionDays: number = 30
): { subject: string; body: string; mailtoUrl: string } {
  const vendorName = analysis.vendorName || 'Supplier';
  const quoteRef = analysis.quoteRef;
  const quoteDate = analysis.quoteDateStr || 'recent quotation';
  const equipment = `${analysis.make} ${analysis.instrumentType}${analysis.model ? ` (${analysis.model})` : ''}`;
  const totalVal = formatINR(analysis.totalPrice);

  const subject = `Request for Commercial Validity Extension: Quote Ref ${quoteRef}`;

  const body = `Dear ${vendorName} Sales Team,

We refer to your commercial quotation ${quoteRef} dated ${quoteDate} for ${equipment} totaling ${totalVal}.

Our engineering project review and commercial procurement evaluation are in the final approval phase. To prevent any price escalation and ensure seamless issuance of our Purchase Order, we kindly request a ${requestedExtensionDays}-day validity extension for your quoted prices, commercial discounts, and delivery lead times.

Could you please confirm your acceptance of this validity extension by return email at your earliest convenience?

Quotation Summary for Reference:
- Quote Reference: ${quoteRef}
- Quotation Date: ${quoteDate}
- Product: ${equipment}
- Total Price: ${totalVal}
- Current Validity Expiry: ${analysis.validUntil}
- Requested Extended Expiry: Extended by ${requestedExtensionDays} Days

Thank you for your continuous support and cooperation.

Best regards,
Procurement & Contracts Division`;

  const emailRecipient = analysis.contactEmail || '';
  const mailtoUrl = `mailto:${encodeURIComponent(emailRecipient)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;

  return {
    subject,
    body,
    mailtoUrl,
  };
}
