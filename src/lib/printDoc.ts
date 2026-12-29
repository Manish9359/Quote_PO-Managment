import { CartItem, User, ProjectContext, SystemSettings } from '../api/types';
import { formatINR, formatDate } from './utils';
import { auditApi } from '../api/endpoints';
import { getPrintLogoHtml } from './staticLogo';

export function generatePrintDocument(
  items: CartItem[],
  user?: User | null,
  project?: ProjectContext | null,
  settings?: SystemSettings | null
) {
  if (!items.length) {
    throw new Error('Selection is empty. Select items to generate formal print document.');
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const printDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!printDoc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    throw new Error('Could not initialize print frame.');
  }

  const grandTotal = items.reduce((sum, i) => sum + i.totalPrice, 0);
  const now = new Date().toLocaleString('en-IN');

  const rowsHtml = items
    .map((item, idx) => {
      const rec = item.record;
      return `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td><strong>${item.tagNo || rec['Tag No.'] || '—'}</strong></td>
        <td>${rec['Instrument Type'] || rec['Instrument / Valve Type'] || '—'}</td>
        <td>${rec.Make || '—'}</td>
        <td style="font-family: monospace; font-size: 11px;">${rec.Model || rec['Model / Technical'] || '—'}</td>
        <td>${rec.Size || '—'}</td>
        <td>${rec.Range || rec['Flow / Range'] || '—'}</td>
        <td style="font-family: monospace; font-size: 11px;">${rec['Quote Ref'] || '—'}</td>
        <td>${formatDate(rec['Quote Date'])}</td>
        <td style="text-align: right; font-family: monospace;">${formatINR(item.unitPrice)}</td>
        <td style="text-align: center;">${item.quantity}</td>
        <td style="text-align: right; font-family: monospace; font-weight: bold;">${formatINR(item.totalPrice)}</td>
      </tr>
    `;
    })
    .join('');

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${settings?.proposalTitle || 'QIN — Formal Engineering Quotation Intelligence Summary'}</title>
        <style>
          @page { size: A4 ${settings?.proposalOrientation || 'landscape'}; margin: 15mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; color: #111; margin: 0; padding: 20px; }
          .header-table { width: 100%; border-bottom: 2px solid #1e293b; padding-bottom: 12px; margin-bottom: 16px; }
          .header-title { font-size: 18px; font-weight: bold; color: #0f172a; letter-spacing: -0.5px; }
          .header-sub { font-size: 11px; color: #475569; margin-top: 3px; }
          .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; padding: 8px 12px; border-radius: 6px; margin-bottom: 16px; font-size: 11px; }
          .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
          table.data-table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10.5px; }
          table.data-table th { background: #0f172a; color: #ffffff; padding: 6px 8px; text-align: left; font-weight: 600; font-size: 10px; text-transform: uppercase; }
          table.data-table td { border-bottom: 1px solid #e2e8f0; padding: 6px 8px; vertical-align: top; }
          table.data-table tr:nth-child(even) { background: #f8fafc; }
          .total-row td { background: #f1f5f9; font-weight: bold; border-top: 2px solid #0f172a; font-size: 12px; }
          .disclaimer { margin-top: 24px; padding: 10px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 4px; font-size: 10px; color: #92400e; }
          .sign-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-top: 40px; padding-top: 10px; }
          .sign-box { border-top: 1px solid #475569; padding-top: 6px; text-align: center; font-size: 10px; }
          .footer { margin-top: 20px; text-align: center; font-size: 9px; color: #94a3b8; }
          @media print {
            body { padding: 0; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header-table">
          <div style="display: flex; justify-content: space-between; align-items: flex-start;">
            <div style="display: flex; align-items: center; gap: 14px;">
              ${getPrintLogoHtml(
                settings?.proposalShowLogo ?? true,
                'custom',
                settings?.logoUrl,
                48,
                160
              )}
              <div>
                <div class="header-title">${settings?.companyName || 'Quotation Intelligence System (QIN)'}</div>
                <div class="header-sub">${settings?.reportHeader || 'ELECTRICAL & INSTRUMENTATION ENGINEERING INTELLIGENCE'}</div>
                ${settings?.reportSubheader ? `<div style="font-size: 10px; color: #64748b; margin-top: 2px;">${settings.reportSubheader}</div>` : ''}
                ${
                  settings?.companyAddress || settings?.contactEmail || settings?.taxId
                    ? `<div style="font-size: 9.5px; color: #475569; margin-top: 3px;">
                        ${[
                          settings?.companyAddress,
                          settings?.contactEmail ? `Email: ${settings.contactEmail}` : '',
                          settings?.contactPhone ? `Tel: ${settings.contactPhone}` : '',
                          settings?.taxId ? `Tax ID: ${settings.taxId}` : '',
                        ]
                          .filter(Boolean)
                          .join(' | ')}
                      </div>`
                    : ''
                }
              </div>
            </div>
            <div style="text-align: right; font-size: 10px; color: #64748b;">
              <div>Document ID: <strong>${settings?.shortName || 'QIN'}-REP-${Date.now().toString().slice(-6)}</strong></div>
              <div>Generated: ${now}</div>
            </div>
          </div>
        </div>

        <div class="meta-box">
          <div class="meta-grid">
            <div><strong>Project / Enquiry:</strong> ${project?.projectName || 'GENERAL ENQUIRY'}</div>
            <div><strong>Site Location:</strong> ${project?.projectLocation || 'N/A'}</div>
            <div><strong>Contact Person:</strong> ${project?.contactPerson || '—'}</div>
            <div><strong>Prepared By:</strong> ${user?.name || 'Engineer'} (${user?.designation || 'E&I'})</div>
          </div>
        </div>

        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 30px; text-align: center;">#</th>
              <th>Tag No.</th>
              <th>Instrument Type</th>
              <th>Make</th>
              <th>Model / Technical</th>
              <th>Size</th>
              <th>Range</th>
              <th>Quote Ref</th>
              <th>Date</th>
              <th style="text-align: right;">Unit Price</th>
              <th style="width: 30px; text-align: center;">Qty</th>
              <th style="text-align: right;">Total Price</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr class="total-row">
              <td colspan="10" style="text-align: right;">GRAND TOTAL (${settings?.currency || 'INR'})</td>
              <td style="text-align: center;">${items.reduce((s, i) => s + i.quantity, 0)}</td>
              <td style="text-align: right; font-family: monospace;">${formatINR(grandTotal)}</td>
            </tr>
          </tbody>
        </table>

        <div class="disclaimer">
          <strong>${settings?.proposalTitle ? 'NOTICE & DISCLAIMER:' : 'ENGINEERING DISCLAIMER:'}</strong>
          ${settings?.proposalDisclaimer || 'This document summarizes quotation intelligence for cost estimation, budget compilation, and technical comparison. Final technical verification, sizing calculations, process compatibility checks, and vendor commercial terms shall be carried out by the E&I Department prior to final submission or procurement.'}
        </div>

        ${
          settings?.proposalShowSignatures !== false
            ? `
        <div class="sign-grid">
          <div class="sign-box">
            <strong>${settings?.proposalSignatory1Title || 'PREPARED BY'}</strong><br/>
            ${user?.name || settings?.proposalSignatory1Name || 'Engineer'}<br/>
            ${user?.designation || settings?.proposalSignatory1Designation || 'Instrumentation Engineer'}
          </div>
          <div class="sign-box">
            <strong>${settings?.proposalSignatory2Title || 'TECHNICAL VERIFICATION'}</strong><br/>
            ${settings?.proposalSignatory2Name || 'Lead E&I Engineer'}<br/>
            ${settings?.proposalSignatory2Designation || 'Engineering Department'}
          </div>
          <div class="sign-box">
            <strong>${settings?.proposalSignatory3Title || 'COMMERCIAL AUTHORIZATION'}</strong><br/>
            ${settings?.proposalSignatory3Name || 'Commercial Director'}<br/>
            ${settings?.proposalSignatory3Designation || 'Commercial Department'}
          </div>
          <div class="sign-box">
            <strong>${settings?.proposalSignatory4Title || 'CLIENT ACCEPTANCE'}</strong><br/>
            ${settings?.proposalSignatory4Name || 'Authorized Signatory'}<br/>
            ${settings?.proposalSignatory4Designation || 'Client Representative / Seal'}
          </div>
        </div>
        `
            : ''
        }

        <div class="footer">
          ${settings?.reportFooter || 'Confidential & Proprietary — Engineering & Instrumentation Intelligence Platform'} | Printed via ${settings?.shortName || 'QIN'} Enterprise
        </div>

      </body>
    </html>
  `;

  let cleaned = false;
  const cleanupIframe = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    } catch {
      // ignore cleanup error
    }
  };

  printDoc.open();
  printDoc.write(html);
  printDoc.close();

  const frameWin = iframe.contentWindow;
  frameWin.addEventListener('afterprint', cleanupIframe);
  frameWin.onafterprint = cleanupIframe;

  setTimeout(() => {
    try {
      frameWin.focus();
      frameWin.print();
    } catch {
      cleanupIframe();
    }
    // Fallback cleanup in case browser does not fire afterprint
    setTimeout(cleanupIframe, 60000);
  }, 300);

  // Audit event
  auditApi.logActivity({
    action: 'FINAL_PRINT',
    detail: `Generated formal engineering print document with ${items.length} items (Total: ₹${grandTotal.toLocaleString('en-IN')})`,
  });
}
