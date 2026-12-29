import * as XLSX from 'xlsx';
import { CartItem, User, ProjectContext } from '../api/types';
import { formatDate } from './utils';
import { auditApi } from '../api/endpoints';

export function exportSelectionWorkbook(
  items: CartItem[],
  user?: User | null,
  project?: ProjectContext | null,
  allQuotes?: any[]
) {
  if (!items.length) {
    throw new Error('Selection is empty. Add quotations or variants to export.');
  }

  const wb = XLSX.utils.book_new();

  // 1. Selection Summary Sheet
  const summaryRows: any[] = [];
  summaryRows.push({
    'Instrument Type': 'QUOTATION INTELLIGENCE SYSTEM — SELECTION SUMMARY',
    Make: '',
    Model: '',
    Size: '',
    'Quote Ref': '',
    'Quote Date': '',
    'Unit Price INR': '',
    Qty: '',
    'Total Price INR': '',
    Tag: '',
  });
  summaryRows.push({
    'Instrument Type': `Export Date: ${new Date().toLocaleString('en-IN')}`,
    Make: `Prepared By: ${user?.name || 'Engineer'} (${user?.designation || 'E&I'})`,
    Model: `Project: ${project?.projectName || 'GENERAL'}`,
    Size: `Location: ${project?.projectLocation || 'N/A'}`,
    'Quote Ref': '',
    'Quote Date': '',
    'Unit Price INR': '',
    Qty: '',
    'Total Price INR': '',
    Tag: '',
  });
  summaryRows.push({}); // empty spacer

  let grandTotal = 0;
  items.forEach((item, idx) => {
    const rec = item.record;
    grandTotal += item.totalPrice;
    summaryRows.push({
      'S.No': idx + 1,
      Tag: item.tagNo || rec['Tag No.'] || '—',
      'Instrument Type': rec['Instrument Type'] || rec['Instrument / Valve Type'] || '—',
      Make: rec.Make || '—',
      Model: rec.Model || rec['Model / Technical'] || '—',
      Size: rec.Size || '—',
      'Quote Ref': rec['Quote Ref'] || '—',
      'Quote Date': formatDate(rec['Quote Date']),
      'Unit Price INR': item.unitPrice,
      Qty: item.quantity,
      'Total Price INR': item.totalPrice,
      Notes: item.notes || rec.Remarks || '',
    });
  });

  summaryRows.push({});
  summaryRows.push({
    'Instrument Type': 'GRAND TOTAL',
    'Total Price INR': grandTotal,
  });

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Selection Summary');

  // 2. Detailed Analysis Sheet
  const analysisRows = items.map(item => {
    const rec = item.record;
    return {
      Tag: item.tagNo || rec['Tag No.'] || '',
      Type: rec['Instrument Type'] || rec['Instrument / Valve Type'] || '',
      Make: rec.Make || '',
      Model: rec.Model || rec['Model / Technical'] || '',
      Size: rec.Size || '',
      'Rating/Class': rec['Rating / Class'] || '',
      Service: rec.Service || '',
      Fluid: rec.Fluid || '',
      'Operating Pressure': rec['Operating Pressure'] || '',
      'Operating Temp': rec['Operating Temperature'] || '',
      'Body Material': rec['Body Material'] || '',
      'Ball/Trim Material': rec['Ball Material'] || '',
      'Stem Material': rec['Stem Material'] || '',
      'Seat Material': rec['Seat Material'] || '',
      Actuator: rec['Actuator Model'] || '',
      SOV: rec.SOV || '',
      AFR: rec.AFR || '',
      'Limit Switch': rec['Limit Switch'] || '',
      Protocol: rec.Protocol || '',
      'Ex Approval': rec['Ex Approval'] || '',
      'Unit Price INR': item.unitPrice,
    };
  });
  const wsAnalysis = XLSX.utils.json_to_sheet(analysisRows);
  XLSX.utils.book_append_sheet(wb, wsAnalysis, 'Detailed Analysis');

  // 3. Technical & Process Conditions Sheet
  const techRows: any[] = [];
  items.forEach(item => {
    const rec = item.record;
    const tag = item.tagNo || rec['Tag No.'] || rec.Make;
    techRows.push({ Parameter: 'Tag / Identifier', Value: tag });
    techRows.push({ Parameter: 'Equipment / Line No.', Value: rec['Line No. / Equipment'] || '—' });
    techRows.push({ Parameter: 'Process Fluid', Value: rec.Fluid || '—' });
    techRows.push({ Parameter: 'Fluid State', Value: rec['Fluid State'] || '—' });
    techRows.push({ Parameter: 'Design Pressure', Value: rec['Design Pressure'] || '—' });
    techRows.push({ Parameter: 'Operating Pressure', Value: rec['Operating Pressure'] || '—' });
    techRows.push({ Parameter: 'Design Temperature', Value: rec['Design Temperature'] || '—' });
    techRows.push({ Parameter: 'Operating Temperature', Value: rec['Operating Temperature'] || '—' });
    techRows.push({ Parameter: 'Fail Position', Value: rec['Fail Position'] || '—' });
    techRows.push({ Parameter: 'End Connection', Value: rec['End Connection'] || '—' });
    techRows.push({ Parameter: '---', Value: '---' });
  });
  const wsTech = XLSX.utils.json_to_sheet(techRows);
  XLSX.utils.book_append_sheet(wb, wsTech, 'Technical & Process');

  // 4. Comparison Benchmarks Sheet
  const compRows = items.map(item => {
    const rec = item.record;
    const price = item.unitPrice;
    // Compute simple min/max/avg if allQuotes provided
    const matching = (allQuotes || []).filter(
      q => q['Instrument Type'] === rec['Instrument Type'] && q.Make === rec.Make
    );
    const prices = matching.map(m => Number(m['Price INR'])).filter(p => !isNaN(p) && p > 0);
    const minPrice = prices.length ? Math.min(...prices) : price;
    const maxPrice = prices.length ? Math.max(...prices) : price;
    const avgPrice = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : price;

    return {
      Tag: item.tagNo || rec['Tag No.'] || '—',
      Make: rec.Make || '—',
      'Selected Unit Price INR': price,
      'Historical Min INR': minPrice,
      'Historical Max INR': maxPrice,
      'Historical Avg INR': Math.round(avgPrice),
      'Variance from Avg (%)': Math.round(((price - avgPrice) / (avgPrice || 1)) * 100) + '%',
      'Benchmark Status': price <= avgPrice ? 'OPTIMAL' : 'PREMIUM',
    };
  });
  const wsComp = XLSX.utils.json_to_sheet(compRows);
  XLSX.utils.book_append_sheet(wb, wsComp, 'Comparison');

  // 5. Price Intelligence Traceability Sheet
  const intelRows = items.map(item => {
    const rec = item.record;
    return {
      'Quote Ref': rec['Quote Ref'] || '—',
      'Quote Date': formatDate(rec['Quote Date']),
      Make: rec.Make || '—',
      Model: rec.Model || rec['Model / Technical'] || '—',
      'Price INR': item.unitPrice,
      'Source Sheet': rec['Source Sheet'] || 'Database',
      'Source Row': rec['Source Row'] || '—',
      'Analysis Group': rec['Analysis Group'] || '—',
      'Analysis Key': rec['Analysis Key'] || '—',
    };
  });
  const wsIntel = XLSX.utils.json_to_sheet(intelRows);
  XLSX.utils.book_append_sheet(wb, wsIntel, 'Price Intelligence');

  // Write and trigger download
  const filename = `QIN_Quotation_Intelligence_${project?.projectName?.replace(/[^a-zA-Z0-9]/g, '_') || 'Selection'}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, filename);

  // Audit activity
  auditApi.logActivity({
    action: 'EXPORT_SELECTION_EXCEL',
    detail: `Exported 5-sheet Excel workbook with ${items.length} items (Total: ₹${grandTotal.toLocaleString('en-IN')})`,
  });

  return filename;
}
