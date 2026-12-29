// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState, useMemo } from 'react';
import {
  X,
  FileText,
  Printer,
  Download,
  Building,
  ShieldCheck,
  Receipt,
  User,
  Plus,
  Trash2,
  Save,
  Sliders,
  Layers,
  FileSpreadsheet,
  Image as ImageIcon,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useQueryClient } from '@tanstack/react-query';
import { CartItem, SystemSettings, User as UserType, ProjectContext } from '../../api/types';
import { settingsApi } from '../../api/endpoints';
import { formatINR, formatDate } from '../../lib/utils';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useToast } from '../../context/ToastContext';
import { getPrintLogoHtml } from '../../lib/staticLogo';

interface FormalProposalModalProps {
  items: CartItem[];
  user?: UserType | null;
  project?: ProjectContext | null;
  settings?: SystemSettings | null;
  onClose: () => void;
}

export interface EditableProposalItem {
  id: string;
  tagNo: string;
  description: string;
  make: string;
  model: string;
  sizeRange: string;
  quantity: number;
  unitPrice: number;
}

// Convert numbers to Indian Rupees words
function numberToWordsINR(amount: number): string {
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const num = Math.floor(Math.max(0, amount));
  if (num === 0) return 'Zero Rupees Only';

  const inWords = (n: number): string => {
    let str = '';
    if (n > 9999999) {
      str += inWords(Math.floor(n / 10000000)) + 'Crore ';
      n %= 10000000;
    }
    if (n > 99999) {
      str += inWords(Math.floor(n / 100000)) + 'Lakh ';
      n %= 100000;
    }
    if (n > 999) {
      str += inWords(Math.floor(n / 1000)) + 'Thousand ';
      n %= 1000;
    }
    if (n > 99) {
      str += inWords(Math.floor(n / 100)) + 'Hundred ';
      n %= 100;
    }
    if (n > 19) {
      str += b[Math.floor(n / 10)] + ' ' + a[n % 10];
    } else if (n > 0) {
      str += a[n];
    }
    return str;
  };

  return inWords(num).trim() + ' Rupees Only';
}

export const FormalProposalModal: React.FC<FormalProposalModalProps> = ({
  items,
  user,
  project,
  settings,
  onClose,
}) => {
  const { success, error: toastError } = useToast();
  const queryClient = useQueryClient();

  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'administrator' || Boolean(user?.permissions?.modules?.admin);

  const [activeTab, setActiveTab] = useState<'document' | 'boq' | 'terms' | 'signatories'>('boq');

  // ==========================================
  // 1. BRANDING & LOGO PARAMETERS
  // ==========================================
  const [proposalShowLogo, setProposalShowLogo] = useState(settings?.proposalShowLogo ?? true);
  const [proposalLogoSource, setProposalLogoSource] = useState<'static' | 'custom'>('custom');
  const logoUrl = settings?.logoUrl || '';

  // ==========================================
  // 2. DOCUMENT TITLES & HEADER
  // ==========================================
  const [proposalShowHeader, setProposalShowHeader] = useState(settings?.proposalShowHeader ?? true);
  const [proposalTitle, setProposalTitle] = useState(
    settings?.proposalTitle || 'FORMAL COMMERCIAL & TECHNICAL PROPOSAL'
  );
  const [proposalSubtitle, setProposalSubtitle] = useState(
    settings?.proposalSubtitle || 'Comprehensive Instrumentation & Engineering Solutions Quotation'
  );

  // Proposal Meta
  const [proposalShowRefBox, setProposalShowRefBox] = useState(settings?.proposalShowRefBox ?? true);
  const [proposalRef, setProposalRef] = useState(
    () => `QIN-PROP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [proposalDate, setProposalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [validityDays, setValidityDays] = useState(
    settings?.proposalDefaultValidity || '30 Days from proposal date'
  );
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(
    settings?.proposalOrientation || 'portrait'
  );

  // ==========================================
  // 3. COMPANY / VENDOR COORDINATES
  // ==========================================
  const [proposalShowCompanyMeta, setProposalShowCompanyMeta] = useState(
    settings?.proposalShowCompanyMeta ?? true
  );
  const [companyName, setCompanyName] = useState(settings?.companyName || 'Quotation Intelligence System');
  const [companyAddress, setCompanyAddress] = useState(
    settings?.companyAddress || 'Industrial Instrumentation & Process Automation Hub, Pune, India'
  );
  const [contactEmail, setContactEmail] = useState(settings?.contactEmail || 'procurement@enterprise.local');
  const [contactPhone] = useState(settings?.contactPhone || '+91 00 0000 0000');
  const [taxId, setTaxId] = useState(settings?.taxId || '27AAACG0123M1Z5');

  // ==========================================
  // 4. CLIENT & PROJECT DESTINATION
  // ==========================================
  const [proposalShowClientMeta, setProposalShowClientMeta] = useState(
    settings?.proposalShowClientMeta ?? true
  );
  const [clientName, setClientName] = useState(project?.projectName || 'Valued Industrial Client');
  const [contactPerson, setContactPerson] = useState(project?.contactPerson || 'Procurement & Engineering Manager');
  const [siteLocation, setSiteLocation] = useState(project?.projectLocation || 'Plant Site, Industrial Area');

  // ==========================================
  // 5. LINE ITEMS & TABLE COLUMN TOGGLES
  // ==========================================
  const [proposalShowTable, setProposalShowTable] = useState(settings?.proposalShowTable ?? true);
  const [proposalShowColTag, setProposalShowColTag] = useState(settings?.proposalShowColTag ?? true);
  const [proposalShowColDescription, setProposalShowColDescription] = useState(
    settings?.proposalShowColDescription ?? true
  );
  const [proposalShowMakeModel, setProposalShowMakeModel] = useState(
    settings?.proposalShowMakeModel ?? true
  );
  const [proposalShowItemSpecs, setProposalShowItemSpecs] = useState(
    settings?.proposalShowItemSpecs ?? true
  );
  const [proposalShowColQty, setProposalShowColQty] = useState(settings?.proposalShowColQty ?? true);
  const [proposalShowColRate, setProposalShowColRate] = useState(settings?.proposalShowColRate ?? true);
  const [proposalShowColTotal, setProposalShowColTotal] = useState(settings?.proposalShowColTotal ?? true);

  const [proposalItems, setProposalItems] = useState<EditableProposalItem[]>(() => {
    return items.map((it, idx) => ({
      id: it.id || `item-${idx}-${Date.now()}`,
      tagNo: it.tagNo || it.record['Tag No.'] || it.record['Quote Ref'] || `TAG-${idx + 1}`,
      description: it.record['Instrument Type'] || it.record['Instrument / Valve Type'] || 'Equipment Item',
      make: it.record.Make || '—',
      model: it.record.Model || it.record['Model / Technical'] || '—',
      sizeRange: [it.record.Size, it.record.Range || it.record['Flow / Range']].filter(Boolean).join(' / ') || 'Standard',
      quantity: it.quantity || 1,
      unitPrice: it.unitPrice || 0,
    }));
  });

  // ==========================================
  // 6. FINANCIAL BREAKDOWN & EXTRA CHARGES
  // ==========================================
  const [proposalShowTotals, setProposalShowTotals] = useState(settings?.proposalShowTotals ?? true);
  const [proposalShowSubtotal] = useState(settings?.proposalShowSubtotal ?? true);
  const [proposalShowDiscount, setProposalShowDiscount] = useState(settings?.proposalShowDiscount ?? true);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [proposalShowPacking, setProposalShowPacking] = useState(settings?.proposalShowPacking ?? true);
  const [packingCharges, setPackingCharges] = useState<number>(0);
  const [proposalShowFreight, setProposalShowFreight] = useState(settings?.proposalShowFreight ?? true);
  const [freightCharges, setFreightCharges] = useState<number>(0);
  const [proposalShowGst, setProposalShowGst] = useState(settings?.proposalShowGst ?? true);
  const [gstRate, setGstRate] = useState<number>(settings?.proposalDefaultGst ?? 18);
  const [proposalShowGrandTotal] = useState(
    settings?.proposalShowGrandTotal ?? true
  );
  const [proposalShowAmountInWords, setProposalShowAmountInWords] = useState(
    settings?.proposalShowAmountInWords ?? true
  );

  // Computations
  const subtotal = useMemo(() => {
    return proposalItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0);
  }, [proposalItems]);

  const discountAmount = useMemo(() => {
    if (!proposalShowDiscount) return 0;
    return Math.round((subtotal * (Number(discountPercent) || 0)) / 100);
  }, [subtotal, discountPercent, proposalShowDiscount]);

  const packingAmount = proposalShowPacking ? Number(packingCharges) || 0 : 0;
  const freightAmount = proposalShowFreight ? Number(freightCharges) || 0 : 0;
  const netBase = Math.max(0, subtotal - discountAmount);
  const taxableTotal = netBase + packingAmount + freightAmount;
  const gstAmount = proposalShowGst ? Math.round((taxableTotal * (Number(gstRate) || 0)) / 100) : 0;
  const grandTotal = taxableTotal + gstAmount;

  const [customAmountInWords, setCustomAmountInWords] = useState<string>('');
  const amountInWords = useMemo(() => {
    if (customAmountInWords.trim()) return customAmountInWords;
    return numberToWordsINR(grandTotal);
  }, [grandTotal, customAmountInWords]);

  // Internal Cost vs. Selling Margin Simulator (never exported to customer PDF)
  const [costBasisRates] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    items.forEach((it) => {
      map[it.id] = Number(it.unitPrice) || 0;
    });
    return map;
  });
  const [targetMarginPct, setTargetMarginPct] = useState<number>(15);

  const costBasisSubtotal = useMemo(() => {
    return proposalItems.reduce((sum, it) => {
      const baseCost = costBasisRates[it.id] ?? (Number(it.unitPrice) || 0);
      return sum + (Number(it.quantity) || 0) * baseCost;
    }, 0);
  }, [proposalItems, costBasisRates]);

  const grossMarginAmount = netBase - costBasisSubtotal;
  const grossMarginPct = netBase > 0 ? (grossMarginAmount / netBase) * 100 : 0;

  const handleApplyTargetMargin = (marginPct: number) => {
    const clamped = Math.max(0, Math.min(85, Number(marginPct) || 0));
    setTargetMarginPct(clamped);
    const factor = 1 / (1 - clamped / 100);
    setProposalItems((prev) =>
      prev.map((it) => {
        const baseCost = costBasisRates[it.id] ?? (Number(it.unitPrice) || 0);
        return {
          ...it,
          unitPrice: Math.round(baseCost * factor),
        };
      })
    );
    success('Margin Applied', `Updated BOQ unit rates for ${clamped}% target gross margin.`);
  };

  // ==========================================
  // 7. COMMERCIAL TERMS & CONDITIONS (7 CLAUSES)
  // ==========================================
  const [proposalShowTerms, setProposalShowTerms] = useState(settings?.proposalShowTerms ?? true);

  const [proposalShowDeliveryTerms, setProposalShowDeliveryTerms] = useState(
    settings?.proposalShowDeliveryTerms ?? true
  );
  const [deliveryTerms, setDeliveryTerms] = useState(
    settings?.proposalDeliveryTerms ||
      '4-6 Weeks from the date of confirmed Purchase Order and approved technical drawings.'
  );

  const [proposalShowPaymentTerms, setProposalShowPaymentTerms] = useState(
    settings?.proposalShowPaymentTerms ?? true
  );
  const [paymentTerms, setPaymentTerms] = useState(
    settings?.proposalPaymentTerms ||
      '30% Advance along with order, 70% against Proforma Invoice prior to dispatch.'
  );

  const [proposalShowWarrantyTerms, setProposalShowWarrantyTerms] = useState(
    settings?.proposalShowWarrantyTerms ?? true
  );
  const [warrantyTerms, setWarrantyTerms] = useState(
    settings?.proposalWarrantyTerms ||
      '18 months from the date of dispatch or 12 months from commissioning, whichever is earlier.'
  );

  const [proposalShowPriceBasis, setProposalShowPriceBasis] = useState(
    settings?.proposalShowPriceBasis ?? true
  );
  const [priceBasis, setPriceBasis] = useState(
    settings?.proposalPriceBasis ||
      'Ex-Works Factory / Warehouse Pune, India (Freight & Transit Insurance extra at actuals).'
  );

  const [proposalShowInspectionTerms, setProposalShowInspectionTerms] = useState(
    settings?.proposalShowInspectionTerms ?? true
  );
  const [inspectionTerms, setInspectionTerms] = useState(
    settings?.proposalInspectionTerms ||
      'Standard in-house factory testing and calibration certificate provided. Third-party inspection charges extra.'
  );

  const [proposalShowTaxTerms, setProposalShowTaxTerms] = useState(
    settings?.proposalShowTaxTerms ?? true
  );
  const [taxTerms, setTaxTerms] = useState(
    settings?.proposalTaxTerms ||
      'GST extra as applicable at time of invoicing (Current statutory rate: 18%).'
  );

  const [proposalShowNotes, setProposalShowNotes] = useState(settings?.proposalShowNotes ?? true);
  const [notes, setNotes] = useState(
    settings?.proposalNotes ||
      'All equipment complies with specified process parameters and industrial certifications.'
  );

  const [proposalShowDisclaimer, setProposalShowDisclaimer] = useState(
    settings?.proposalShowDisclaimer ?? true
  );
  const [disclaimer, setDisclaimer] = useState(
    settings?.proposalDisclaimer ||
      'This commercial & technical proposal is strictly confidential, proprietary, and subject to final technical evaluation and standard terms & conditions.'
  );

  // ==========================================
  // 8. SIGNATORY MATRIX & FOOTER
  // ==========================================
  const [proposalShowSignatures, setProposalShowSignatures] = useState(
    settings?.proposalShowSignatures ?? true
  );

  const [proposalShowSignatory1, setProposalShowSignatory1] = useState(
    settings?.proposalShowSignatory1 ?? true
  );
  const [signatory1Title, setSignatory1Title] = useState(settings?.proposalSignatory1Title || 'Prepared By');
  const [signatory1Name, setSignatory1Name] = useState(
    user?.name || settings?.proposalSignatory1Name || 'Shivaji Sambherao'
  );
  const [signatory1Designation, setSignatory1Designation] = useState(
    user?.designation || settings?.proposalSignatory1Designation || 'Lead E&I Proposal Engineer'
  );

  const [proposalShowSignatory2, setProposalShowSignatory2] = useState(
    settings?.proposalShowSignatory2 ?? true
  );
  const [signatory2Title, setSignatory2Title] = useState(settings?.proposalSignatory2Title || 'Technical Verification');
  const [signatory2Name, setSignatory2Name] = useState(settings?.proposalSignatory2Name || 'Rajesh Sharma');
  const [signatory2Designation, setSignatory2Designation] = useState(
    settings?.proposalSignatory2Designation || 'Head of Engineering'
  );

  const [proposalShowSignatory3, setProposalShowSignatory3] = useState(
    settings?.proposalShowSignatory3 ?? true
  );
  const [signatory3Title, setSignatory3Title] = useState(settings?.proposalSignatory3Title || 'Commercial Authorization');
  const [signatory3Name, setSignatory3Name] = useState(settings?.proposalSignatory3Name || 'Amit Patel');
  const [signatory3Designation, setSignatory3Designation] = useState(
    settings?.proposalSignatory3Designation || 'Commercial Director'
  );

  const [proposalShowSignatory4, setProposalShowSignatory4] = useState(
    settings?.proposalShowSignatory4 ?? true
  );
  const [signatory4Title, setSignatory4Title] = useState(settings?.proposalSignatory4Title || 'Client Acceptance');
  const [signatory4Name, setSignatory4Name] = useState(settings?.proposalSignatory4Name || 'Authorized Signatory');
  const [signatory4Designation, setSignatory4Designation] = useState(
    settings?.proposalSignatory4Designation || 'Client Representative / Seal'
  );

  const [proposalShowFooter, setProposalShowFooter] = useState(settings?.proposalShowFooter ?? true);
  const [proposalFooterText, setProposalFooterText] = useState(
    settings?.proposalFooterText ||
      settings?.reportFooter ||
      'Confidential & Proprietary — Engineering & Instrumentation Intelligence Platform'
  );

  // ==========================================
  // ROW MANIPULATION
  // ==========================================
  const handleAddItem = () => {
    const newItem: EditableProposalItem = {
      id: `custom-item-${Date.now()}`,
      tagNo: `TAG-${proposalItems.length + 1}`,
      description: 'New Industrial Equipment Item',
      make: 'Generic',
      model: 'Standard',
      sizeRange: 'Standard',
      quantity: 1,
      unitPrice: 0,
    };
    setProposalItems((prev) => [...prev, newItem]);
  };

  const handleDeleteItem = (id: string) => {
    if (proposalItems.length <= 1) {
      alert('Proposal must contain at least one line item.');
      return;
    }
    setProposalItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleUpdateItem = (id: string, field: keyof EditableProposalItem, value: any) => {
    setProposalItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: value } : it))
    );
  };

  // ==========================================
  // ADMIN SAVE AS GLOBAL DEFAULT
  // ==========================================
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const handleSaveAsDefaultTemplate = async () => {
    setIsSavingTemplate(true);
    try {
      await settingsApi.updateSettings({
        proposalShowLogo,
        proposalLogoSource,
        proposalShowHeader,
        proposalTitle,
        proposalSubtitle,
        proposalShowCompanyMeta,
        proposalShowRefBox,
        proposalDefaultValidity: validityDays,
        proposalDefaultGst: Number(gstRate) || 18,
        proposalShowClientMeta,
        proposalShowTable,
        proposalShowColTag,
        proposalShowColDescription,
        proposalShowMakeModel,
        proposalShowItemSpecs,
        proposalShowColQty,
        proposalShowColRate,
        proposalShowColTotal,
        proposalShowTotals,
        proposalShowSubtotal,
        proposalShowDiscount,
        proposalShowPacking,
        proposalShowFreight,
        proposalShowGst,
        proposalShowGrandTotal,
        proposalShowAmountInWords,
        proposalShowTerms,
        proposalShowDeliveryTerms,
        proposalDeliveryTerms: deliveryTerms,
        proposalShowPaymentTerms,
        proposalPaymentTerms: paymentTerms,
        proposalShowWarrantyTerms,
        proposalWarrantyTerms: warrantyTerms,
        proposalShowPriceBasis,
        proposalPriceBasis: priceBasis,
        proposalShowInspectionTerms,
        proposalInspectionTerms: inspectionTerms,
        proposalShowTaxTerms,
        proposalTaxTerms: taxTerms,
        proposalShowNotes,
        proposalNotes: notes,
        proposalShowDisclaimer,
        proposalDisclaimer: disclaimer,
        proposalShowSignatures,
        proposalShowSignatory1,
        proposalSignatory1Title: signatory1Title,
        proposalSignatory1Name: signatory1Name,
        proposalSignatory1Designation: signatory1Designation,
        proposalShowSignatory2,
        proposalSignatory2Title: signatory2Title,
        proposalSignatory2Name: signatory2Name,
        proposalSignatory2Designation: signatory2Designation,
        proposalShowSignatory3,
        proposalSignatory3Title: signatory3Title,
        proposalSignatory3Name: signatory3Name,
        proposalSignatory3Designation: signatory3Designation,
        proposalShowSignatory4,
        proposalSignatory4Title: signatory4Title,
        proposalSignatory4Name: signatory4Name,
        proposalSignatory4Designation: signatory4Designation,
        proposalShowFooter,
        proposalFooterText,
        proposalOrientation: orientation,
      });
      await queryClient.invalidateQueries({ queryKey: ['system-settings'] });
      success(
        'Global Proposal Template Saved',
        'All default parameters, visible columns, commercial terms, and signatory profiles updated successfully for all users.'
      );
    } catch (err: any) {
      toastError('Save Failed', err.response?.data?.detail || err.message || 'Could not update system proposal defaults');
    } finally {
      setIsSavingTemplate(false);
    }
  };

  // ==========================================
  // EXCEL EXPORT
  // ==========================================
  const handleExportExcel = () => {
    const headerData: any[][] = [];
    if (proposalShowHeader) {
      headerData.push([proposalTitle]);
      headerData.push([proposalSubtitle]);
    }
    if (proposalShowCompanyMeta) {
      headerData.push([companyName]);
      headerData.push([companyAddress]);
      headerData.push([`Contact: ${contactEmail} | Tel: ${contactPhone} | GSTIN: ${taxId}`]);
    }
    headerData.push([]);

    if (proposalShowClientMeta || proposalShowRefBox) {
      headerData.push([
        proposalShowClientMeta ? 'Client Name:' : '',
        proposalShowClientMeta ? clientName : '',
        proposalShowRefBox ? 'Proposal Reference:' : '',
        proposalShowRefBox ? proposalRef : '',
      ]);
      headerData.push([
        proposalShowClientMeta ? 'Attention:' : '',
        proposalShowClientMeta ? contactPerson : '',
        proposalShowRefBox ? 'Date of Issue:' : '',
        proposalShowRefBox ? formatDate(proposalDate) : '',
      ]);
      headerData.push([
        proposalShowClientMeta ? 'Site Location:' : '',
        proposalShowClientMeta ? siteLocation : '',
        proposalShowRefBox ? 'Price Validity:' : '',
        proposalShowRefBox ? validityDays : '',
      ]);
      headerData.push([]);
    }

    // BOQ Header
    const tableHeader: string[] = ['Item #'];
    if (proposalShowColTag) tableHeader.push('Tag No');
    if (proposalShowColDescription) tableHeader.push('Description');
    if (proposalShowMakeModel) {
      tableHeader.push('Make');
      tableHeader.push('Model');
    }
    if (proposalShowItemSpecs) tableHeader.push('Size / Range');
    if (proposalShowColQty) tableHeader.push('Qty');
    if (proposalShowColRate) tableHeader.push(`Unit Rate (${settings?.currency || 'INR'})`);
    if (proposalShowColTotal) tableHeader.push(`Total (${settings?.currency || 'INR'})`);

    const qtyColIdx = proposalShowColQty ? tableHeader.indexOf('Qty') : -1;
    const rateColIdx = proposalShowColRate ? tableHeader.indexOf(`Unit Rate (${settings?.currency || 'INR'})`) : -1;
    const totalColIdx = proposalShowColTotal ? tableHeader.indexOf(`Total (${settings?.currency || 'INR'})`) : -1;

    const firstDataRow = headerData.length + 2; // 1-indexed Excel row for first BOQ item
    const itemRows = proposalItems.map((it, idx) => {
      const excelRow = firstDataRow + idx;
      const row: any[] = [idx + 1];
      if (proposalShowColTag) row.push(it.tagNo);
      if (proposalShowColDescription) row.push(it.description);
      if (proposalShowMakeModel) {
        row.push(it.make);
        row.push(it.model);
      }
      if (proposalShowItemSpecs) row.push(it.sizeRange);
      if (proposalShowColQty) row.push(Number(it.quantity) || 1);
      if (proposalShowColRate) row.push(Number(it.unitPrice) || 0);
      if (proposalShowColTotal) {
        if (qtyColIdx >= 0 && rateColIdx >= 0) {
          const qtyCol = XLSX.utils.encode_col(qtyColIdx);
          const rateCol = XLSX.utils.encode_col(rateColIdx);
          row.push({ t: 'n', f: `${qtyCol}${excelRow}*${rateCol}${excelRow}` });
        } else {
          row.push((Number(it.quantity) || 1) * (Number(it.unitPrice) || 0));
        }
      }
      return row;
    });

    const lastDataRow = firstDataRow + Math.max(0, itemRows.length - 1);
    const valColIdx = totalColIdx >= 0 ? totalColIdx : Math.max(1, tableHeader.length - 1);
    const labelColIdx = Math.max(0, valColIdx - 1);
    const valColLetter = XLSX.utils.encode_col(valColIdx);

    const makeSummaryRow = (label: string, value: any) => {
      const r = new Array(Math.max(valColIdx + 1, 2)).fill('');
      r[labelColIdx] = label;
      r[valColIdx] = value;
      return r;
    };

    const summaryRows: any[][] = [[]];
    let currentSummaryRow = lastDataRow + 2; // +1 blank row, +1 next row
    let subtotalExcelRow: number | null = null;
    let discountExcelRow: number | null = null;
    let packingExcelRow: number | null = null;
    let freightExcelRow: number | null = null;
    let gstExcelRow: number | null = null;

    if (proposalShowTotals) {
      if (proposalShowSubtotal) {
        subtotalExcelRow = currentSummaryRow++;
        const subVal =
          totalColIdx >= 0 && itemRows.length > 0
            ? { t: 'n', f: `SUM(${valColLetter}${firstDataRow}:${valColLetter}${lastDataRow})` }
            : subtotal;
        summaryRows.push(makeSummaryRow('Subtotal:', subVal));
      }
      if (proposalShowDiscount && discountAmount > 0) {
        discountExcelRow = currentSummaryRow++;
        const discVal = subtotalExcelRow
          ? { t: 'n', f: `-ROUND(${valColLetter}${subtotalExcelRow}*${Number(discountPercent) || 0}/100,0)` }
          : -discountAmount;
        summaryRows.push(makeSummaryRow(`Discount (${discountPercent}%):`, discVal));
      }
      if (proposalShowPacking && packingAmount > 0) {
        packingExcelRow = currentSummaryRow++;
        summaryRows.push(makeSummaryRow('Packing & Forwarding:', packingAmount));
      }
      if (proposalShowFreight && freightAmount > 0) {
        freightExcelRow = currentSummaryRow++;
        summaryRows.push(makeSummaryRow('Freight & Transit Insurance:', freightAmount));
      }

      const taxableTerms = [
        subtotalExcelRow ? `${valColLetter}${subtotalExcelRow}` : String(subtotal),
        discountExcelRow ? `${valColLetter}${discountExcelRow}` : null,
        packingExcelRow ? `${valColLetter}${packingExcelRow}` : null,
        freightExcelRow ? `${valColLetter}${freightExcelRow}` : null,
      ].filter(Boolean);
      const taxableExpr = taxableTerms.join('+');

      if (proposalShowGst) {
        gstExcelRow = currentSummaryRow++;
        const gstVal = subtotalExcelRow
          ? { t: 'n', f: `ROUND((${taxableExpr})*${Number(gstRate) || 0}/100,0)` }
          : gstAmount;
        summaryRows.push(makeSummaryRow(`GST (${gstRate}%):`, gstVal));
      }
      if (proposalShowGrandTotal) {
        currentSummaryRow++;
        const grandVal = subtotalExcelRow
          ? { t: 'n', f: `${taxableExpr}${gstExcelRow ? `+${valColLetter}${gstExcelRow}` : ''}` }
          : grandTotal;
        summaryRows.push(makeSummaryRow('Grand Total:', grandVal));
      }
      summaryRows.push([]);
    }

    if (proposalShowAmountInWords) {
      summaryRows.push(['Amount in Words:', amountInWords]);
      summaryRows.push([]);
    }

    if (proposalShowTerms) {
      summaryRows.push(['COMMERCIAL TERMS & CONDITIONS']);
      if (proposalShowDeliveryTerms) summaryRows.push(['1. Delivery Period:', deliveryTerms]);
      if (proposalShowPaymentTerms) summaryRows.push(['2. Payment Terms:', paymentTerms]);
      if (proposalShowWarrantyTerms) summaryRows.push(['3. Warranty:', warrantyTerms]);
      if (proposalShowPriceBasis) summaryRows.push(['4. Price Basis:', priceBasis]);
      if (proposalShowInspectionTerms) summaryRows.push(['5. Inspection & Testing:', inspectionTerms]);
      if (proposalShowTaxTerms) summaryRows.push(['6. Statutory Taxes & Duties:', taxTerms]);
      if (proposalShowNotes && notes) summaryRows.push(['7. Technical & Special Notes:', notes]);
      if (proposalShowDisclaimer && disclaimer) summaryRows.push(['8. Notice & Disclaimer:', disclaimer]);
      summaryRows.push([]);
    }

    if (proposalShowSignatures) {
      const sigs: string[] = [];
      if (proposalShowSignatory1) sigs.push(`${signatory1Title}: ${signatory1Name} (${signatory1Designation})`);
      if (proposalShowSignatory2) sigs.push(`${signatory2Title}: ${signatory2Name} (${signatory2Designation})`);
      if (proposalShowSignatory3) sigs.push(`${signatory3Title}: ${signatory3Name} (${signatory3Designation})`);
      if (proposalShowSignatory4) sigs.push(`${signatory4Title}: ${signatory4Name} (${signatory4Designation})`);
      if (sigs.length > 0) {
        summaryRows.push(['SIGNATORIES & AUTHORIZATION']);
        summaryRows.push(sigs);
      }
    }

    const fullSheet = [...headerData, tableHeader, ...itemRows, ...summaryRows];
    const ws = XLSX.utils.aoa_to_sheet(fullSheet);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Formal Proposal');
    XLSX.writeFile(wb, `${proposalRef}_Formal_Proposal.xlsx`);
    success('Proposal Exported', `Generated formal proposal Excel workbook: ${proposalRef}.xlsx`);
  };

  // ==========================================
  // PRINT / SAVE PDF GENERATION
  // ==========================================
  const handlePrintProposal = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Please allow popups to open the print proposal preview.');
      return;
    }

    const logoHtml = getPrintLogoHtml(
      proposalShowLogo,
      proposalLogoSource,
      logoUrl,
      44,
      160
    );

    const rowsHtml = proposalItems
      .map((it, idx) => {
        const itemTotal = (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0);
        return `
        <tr>
          <td style="text-align: center;">${idx + 1}</td>
          ${proposalShowColTag ? `<td><strong style="font-family: monospace;">${it.tagNo}</strong></td>` : ''}
          ${
            proposalShowColDescription
              ? `<td>
                  <strong>${it.description}</strong>
                  ${
                    proposalShowMakeModel && (it.make !== '—' || it.model !== '—')
                      ? `<div style="font-size: 10px; color: var(--p-sub); margin-top: 1px;">Make: ${it.make} | Model: ${it.model}</div>`
                      : ''
                  }
                </td>`
              : ''
          }
          ${proposalShowItemSpecs ? `<td>${it.sizeRange}</td>` : ''}
          ${proposalShowColQty ? `<td style="text-align: center; font-weight: bold;">${it.quantity}</td>` : ''}
          ${proposalShowColRate ? `<td style="text-align: right; font-family: monospace;">${formatINR(Number(it.unitPrice) || 0)}</td>` : ''}
          ${proposalShowColTotal ? `<td style="text-align: right; font-family: monospace; font-weight: bold;">${formatINR(itemTotal)}</td>` : ''}
        </tr>
      `;
      })
      .join('');

    const activeSignatories = [
      proposalShowSignatory1
        ? `<div class="sign-box"><strong>${signatory1Title}</strong><br/>${signatory1Name}<br/><span style="color: var(--p-muted); font-size: 9px;">${signatory1Designation}</span></div>`
        : '',
      proposalShowSignatory2
        ? `<div class="sign-box"><strong>${signatory2Title}</strong><br/>${signatory2Name}<br/><span style="color: var(--p-muted); font-size: 9px;">${signatory2Designation}</span></div>`
        : '',
      proposalShowSignatory3
        ? `<div class="sign-box"><strong>${signatory3Title}</strong><br/>${signatory3Name}<br/><span style="color: var(--p-muted); font-size: 9px;">${signatory3Designation}</span></div>`
        : '',
      proposalShowSignatory4
        ? `<div class="sign-box"><strong>${signatory4Title}</strong><br/>${signatory4Name}<br/><span style="color: var(--p-muted); font-size: 9px;">${signatory4Designation}</span></div>`
        : '',
    ].filter(Boolean);

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${proposalRef} — ${proposalTitle}</title>
          <style>
            @page {
              size: A4 ${orientation};
              margin: 12mm 12mm 16mm 12mm;
              @bottom-right {
                content: "Page " counter(page) " of " counter(pages);
                font-family: 'Segoe UI', Arial, sans-serif;
                font-size: 9px;
                color: var(--p-muted);
              }
              @bottom-left {
                content: "${proposalRef.replace(/"/g, '')}";
                font-family: 'Segoe UI', Arial, sans-serif;
                font-size: 9px;
                color: var(--p-footer);
              }
            }
            :root {
              --p-body: #1e293b;
              --p-dark: #0f172a;
              --p-sub: #475569;
              --p-muted: #64748b;
              --p-white: #ffffff;
              --p-surface: #f8fafc;
              --p-border: #e2e8f0;
              --p-words-bg: #f1f5f9;
              --p-words-border: #cbd5e1;
              --p-terms-bg: #fafafa;
              --p-warn-bg: #fffbeb;
              --p-warn-border: #fde68a;
              --p-warn-text: #92400e;
              --p-footer: #94a3b8;
            }
            body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; color: var(--p-body); margin: 0; padding: 18px; line-height: 1.4; }
            .header-box { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid var(--p-dark); padding-bottom: 12px; margin-bottom: 14px; }
            .company-name { font-size: 18px; font-weight: 700; color: var(--p-dark); letter-spacing: -0.5px; }
            .company-sub { font-size: 11px; color: var(--p-sub); margin-top: 2px; font-weight: 600; text-transform: uppercase; }
            .company-subtitle { font-size: 10px; color: var(--p-muted); }
            .company-meta { font-size: 9px; color: var(--p-muted); margin-top: 4px; }
            .proposal-pill { background: var(--p-dark); color: var(--p-white); padding: 4px 10px; font-weight: bold; border-radius: 4px; text-transform: uppercase; font-size: 11px; display: inline-block; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; background: var(--p-surface); border: 1px solid var(--p-border); border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; font-size: 10.5px; }
            .meta-col div { margin-bottom: 3px; }
            .meta-label { color: var(--p-muted); font-weight: 600; width: 115px; display: inline-block; }
            table.items-table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10.5px; }
            table.items-table th { background: var(--p-dark); color: var(--p-white); padding: 6px 8px; text-align: left; font-size: 10px; text-transform: uppercase; }
            table.items-table td { border-bottom: 1px solid var(--p-border); padding: 6px 8px; vertical-align: top; }
            table.items-table tr:nth-child(even) { background: var(--p-surface); }
            .totals-container { margin-top: 14px; display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
            .amount-words-box { flex: 1; background: var(--p-words-bg); border: 1px solid var(--p-words-border); border-radius: 6px; padding: 10px 14px; font-size: 10.5px; }
            .amount-title { font-size: 9.5px; color: var(--p-muted); font-weight: 600; text-transform: uppercase; }
            .amount-text { font-weight: bold; color: var(--p-dark); margin-top: 3px; }
            .totals-table { width: 320px; border-collapse: collapse; font-size: 11px; }
            .totals-table td { padding: 4px 8px; }
            .color-muted { color: var(--p-muted); }
            .color-discount { color: var(--p-warn-text); }
            .grand-total-row td { background: var(--p-dark); color: var(--p-white); font-weight: bold; font-size: 12.5px; padding: 6px 8px; }
            .terms-box { margin-top: 20px; border: 1px solid var(--p-border); border-radius: 8px; padding: 10px 14px; background: var(--p-terms-bg); font-size: 10px; }
            .terms-title { font-size: 11px; font-weight: bold; color: var(--p-dark); text-transform: uppercase; margin-bottom: 6px; border-bottom: 1px solid var(--p-border); padding-bottom: 4px; }
            .terms-item { margin-bottom: 4px; line-height: 1.35; }
            .disclaimer-box { margin-top: 12px; padding: 8px 12px; background: var(--p-warn-bg); border: 1px solid var(--p-warn-border); border-radius: 6px; font-size: 9.5px; color: var(--p-warn-text); }
            .sign-grid { display: grid; grid-template-columns: repeat(${activeSignatories.length || 1}, 1fr); gap: 14px; margin-top: 36px; padding-top: 10px; }
            .sign-box { border-top: 1.5px solid var(--p-dark); padding-top: 6px; text-align: center; font-size: 10px; }
            .footer { margin-top: 24px; text-align: center; font-size: 9px; color: var(--p-footer); border-top: 1px solid var(--p-words-bg); padding-top: 8px; }
            @media print {
              body { padding: 0; }
              .no-print { display: none; }
              table.items-table thead { display: table-header-group; }
              table.items-table tfoot { display: table-footer-group; }
              table.items-table tr, .totals-container, .terms-box, .disclaimer-box, .sign-grid {
                break-inside: avoid;
                page-break-inside: avoid;
              }
            }
          </style>
        </head>
        <body>
          <div class="header-box">
            <div style="display: flex; align-items: center; gap: 14px;">
              ${logoHtml}
              <div>
                ${proposalShowCompanyMeta ? `<div class="company-name">${companyName}</div>` : ''}
                ${proposalShowHeader ? `<div class="company-sub">${proposalTitle}</div>` : ''}
                ${proposalShowHeader && proposalSubtitle ? `<div style="font-size: 10px; color: var(--p-muted);">${proposalSubtitle}</div>` : ''}
                ${
                  proposalShowCompanyMeta
                    ? `<div class="company-meta">
                        ${companyAddress}
                        ${contactEmail ? ` | Email: ${contactEmail}` : ''}
                        ${contactPhone ? ` | Tel: ${contactPhone}` : ''}
                        ${taxId ? ` | GSTIN: ${taxId}` : ''}
                      </div>`
                    : ''
                }
              </div>
            </div>
            ${
              proposalShowRefBox
                ? `<div style="text-align: right;">
                    <div class="proposal-pill">PROPOSAL</div>
                    <div style="font-family: monospace; font-size: 11px; font-weight: bold; margin-top: 4px;">${proposalRef}</div>
                    <div style="font-size: 9.5px; color: var(--p-muted);">Date: ${formatDate(proposalDate)}</div>
                  </div>`
                : ''
            }
          </div>

          ${
            proposalShowClientMeta || proposalShowRefBox
              ? `<div class="meta-grid">
                  <div class="meta-col">
                    ${proposalShowClientMeta ? `<div><span class="meta-label">Quotation To:</span> <strong>${clientName}</strong></div>` : ''}
                    ${proposalShowClientMeta ? `<div><span class="meta-label">Attention:</span> ${contactPerson}</div>` : ''}
                    ${proposalShowClientMeta ? `<div><span class="meta-label">Project / Site:</span> ${siteLocation}</div>` : ''}
                  </div>
                  <div class="meta-col">
                    ${proposalShowRefBox ? `<div><span class="meta-label">Proposal Ref:</span> <strong style="font-family: monospace;">${proposalRef}</strong></div>` : ''}
                    ${proposalShowRefBox ? `<div><span class="meta-label">Date of Issue:</span> ${formatDate(proposalDate)}</div>` : ''}
                    ${proposalShowRefBox ? `<div><span class="meta-label">Price Validity:</span> <strong>${validityDays}</strong></div>` : ''}
                  </div>
                </div>`
              : ''
          }

          ${
            proposalShowTable
              ? `<table class="items-table">
                  <thead>
                    <tr>
                      <th style="width: 25px; text-align: center;">#</th>
                      ${proposalShowColTag ? '<th style="width: 100px;">Tag No</th>' : ''}
                      ${proposalShowColDescription ? '<th>Item Description</th>' : ''}
                      ${proposalShowItemSpecs ? '<th style="width: 120px;">Size / Range</th>' : ''}
                      ${proposalShowColQty ? '<th style="width: 35px; text-align: center;">Qty</th>' : ''}
                      ${proposalShowColRate ? '<th style="width: 95px; text-align: right;">Unit Rate (₹)</th>' : ''}
                      ${proposalShowColTotal ? '<th style="width: 105px; text-align: right;">Total (₹)</th>' : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${rowsHtml}
                  </tbody>
                </table>`
              : ''
          }

          ${
            proposalShowTotals || proposalShowAmountInWords
              ? `<div class="totals-container">
                  <div class="amount-words-box" style="${!proposalShowAmountInWords ? 'visibility: hidden;' : ''}">
                    <span style="font-size: 9.5px; color: var(--p-muted); font-weight: 600; text-transform: uppercase tracking-wider;">Amount in Words:</span>
                    <div style="font-weight: bold; color: var(--p-dark); margin-top: 3px;">${amountInWords}</div>
                  </div>

                  ${
                    proposalShowTotals
                      ? `<table class="totals-table">
                          ${
                            proposalShowSubtotal
                              ? `<tr><td style="color: var(--p-muted);">Subtotal:</td><td style="text-align: right; font-family: monospace;">${formatINR(subtotal)}</td></tr>`
                              : ''
                          }
                          ${
                            proposalShowDiscount && discountAmount > 0
                              ? `<tr><td style="color: var(--p-warn-text);">Discount (${discountPercent}%):</td><td style="text-align: right; font-family: monospace; color: var(--p-warn-text);">-${formatINR(discountAmount)}</td></tr>`
                              : ''
                          }
                          ${
                            proposalShowPacking && packingAmount > 0
                              ? `<tr><td style="color: var(--p-muted);">Packing & Forwarding:</td><td style="text-align: right; font-family: monospace;">${formatINR(packingAmount)}</td></tr>`
                              : ''
                          }
                          ${
                            proposalShowFreight && freightAmount > 0
                              ? `<tr><td style="color: var(--p-muted);">Freight & Transit Ins.:</td><td style="text-align: right; font-family: monospace;">${formatINR(freightAmount)}</td></tr>`
                              : ''
                          }
                          ${
                            proposalShowGst
                              ? `<tr><td style="color: var(--p-muted);">GST (${gstRate}%):</td><td style="text-align: right; font-family: monospace;">${formatINR(gstAmount)}</td></tr>`
                              : ''
                          }
                          ${
                            proposalShowGrandTotal
                              ? `<tr class="grand-total-row"><td>GRAND TOTAL (INR):</td><td style="text-align: right; font-family: monospace;">${formatINR(grandTotal)}</td></tr>`
                              : ''
                          }
                        </table>`
                      : ''
                  }
                </div>`
              : ''
          }

          ${
            proposalShowTerms
              ? `<div class="terms-box">
                  <div class="terms-title">Commercial Terms & Conditions</div>
                  ${proposalShowDeliveryTerms ? `<div class="terms-item"><strong>1. Delivery Period:</strong> ${deliveryTerms}</div>` : ''}
                  ${proposalShowPaymentTerms ? `<div class="terms-item"><strong>2. Payment Terms:</strong> ${paymentTerms}</div>` : ''}
                  ${proposalShowWarrantyTerms ? `<div class="terms-item"><strong>3. Warranty Period:</strong> ${warrantyTerms}</div>` : ''}
                  ${proposalShowPriceBasis ? `<div class="terms-item"><strong>4. Price Basis:</strong> ${priceBasis}</div>` : ''}
                  ${proposalShowInspectionTerms ? `<div class="terms-item"><strong>5. Inspection & Quality:</strong> ${inspectionTerms}</div>` : ''}
                  ${proposalShowTaxTerms ? `<div class="terms-item"><strong>6. Statutory Taxes:</strong> ${taxTerms}</div>` : ''}
                  ${proposalShowNotes && notes ? `<div class="terms-item"><strong>7. Notes & Guidelines:</strong> ${notes}</div>` : ''}
                </div>`
              : ''
          }

          ${
            proposalShowDisclaimer && disclaimer
              ? `<div class="disclaimer-box">
                  <strong>NOTICE & DISCLAIMER: </strong>${disclaimer}
                </div>`
              : ''
          }

          ${
            proposalShowSignatures && activeSignatories.length > 0
              ? `<div class="sign-grid">${activeSignatories.join('')}</div>`
              : ''
          }

          ${
            proposalShowFooter
              ? `<div class="footer">
                  ${proposalFooterText} | Generated via ${settings?.shortName || 'QIN'} Enterprise
                </div>`
              : ''
          }
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 450);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex justify-center items-center p-2 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-6xl max-h-[94vh] bg-surface rounded-xl border border-white/10 shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        role="region" aria-label="Proposal Editor Studio" tabIndex={0} onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-border bg-surface-elevated/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/30 to-secondary/30 border border-primary/30 flex justify-center items-center text-primary shadow-xs">
              <FileSpreadsheet className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-foreground">Formal Proposal & PDF Export Studio</h3>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-lg bg-primary/20 text-primary border border-primary/30">
                  {proposalItems.length} Line Items
                </span>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  {orientation.toUpperCase()}
                </span>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-lg bg-primary/20 text-primary border border-primary/30">
                  {logoUrl ? 'CUSTOM LOGO' : 'TEXT HEADER'}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                All parameters, BOQ items, terms, and signatories are editable with individual Show/Hide toggles.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Save className="w-3.5 h-3.5 text-primary" />}
                isLoading={isSavingTemplate}
                onClick={handleSaveAsDefaultTemplate}
                className="text-xs border-primary/30 text-primary hover:bg-primary/10"
                title="Save current titles, terms, visibility toggles, and signatories as global defaults"
              >
                Save as Global Default
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={handleExportExcel}
              className="text-xs"
            >
              Export Excel BOQ
            </Button>

            <Button
              variant="primary"
              size="sm"
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              onClick={handlePrintProposal}
              className="text-xs font-semibold"
            >
              Print / Save PDF
            </Button>

            <button
              onClick={onClose}
              className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 px-6 py-2.5 bg-surface-elevated/40 border-b border-border/80 text-xs overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveTab('boq')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
              activeTab === 'boq'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-surface'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            BOQ Items & Financials
          </button>
          <button
            onClick={() => setActiveTab('document')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
              activeTab === 'document'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-surface'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Logo & Identity
          </button>
          <button
            onClick={() => setActiveTab('terms')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
              activeTab === 'terms'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-surface'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Terms & Conditions (7 Clauses)
          </button>
          <button
            onClick={() => setActiveTab('signatories')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
              activeTab === 'signatories'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-surface'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            Signatories Matrix & Format
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-auto p-6 space-y-6">
          {/* TAB 1: BOQ Items & Pricing */}
          {activeTab === 'boq' && (
            <div className="space-y-6">
              {/* Internal Margin & Costing Simulator (never exported to PDF) */}
              <div className="p-3.5 rounded-xl bg-surface-elevated/70 border border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <span className="text-muted-foreground block">Cost Basis</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {formatINR(costBasisSubtotal)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Selling Net</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {formatINR(netBase)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Gross Margin</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        grossMarginAmount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatINR(grossMarginAmount)} ({grossMarginPct.toFixed(1)}%)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground whitespace-nowrap">Target Margin %:</span>
                  <input
                    type="number"
                    min={0}
                    max={85}
                    step={1}
                    aria-label="Target Margin Percentage"
                    value={targetMarginPct}
                    onChange={(e) => setTargetMarginPct(Number(e.target.value))}
                    className="w-16 px-2 py-1 rounded-lg bg-surface border border-border text-foreground font-mono text-xs tabular-nums"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleApplyTargetMargin(targetMarginPct)}
                  >
                    Apply Margin
                  </Button>
                </div>
              </div>

              {/* Column Show/Hide Toggles */}
              <div className="p-3.5 rounded-xl bg-surface-elevated/50 border border-white/5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-foreground">Table Columns Visibility</span>
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5 text-emerald-400" />}
                    onClick={handleAddItem}
                    className="text-xs"
                  >
                    Add Custom Line Item
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-muted-foreground">
                  <label className="flex items-center gap-1.5 cursor-pointer hover:text-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowTable" checked={proposalShowTable} onChange={(e) => setProposalShowTable(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Show BOQ Table</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer hover:text-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowColTag" checked={proposalShowColTag} onChange={(e) => setProposalShowColTag(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Tag No</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer hover:text-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowColDescription" checked={proposalShowColDescription} onChange={(e) => setProposalShowColDescription(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Item Description</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer hover:text-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowMakeModel" checked={proposalShowMakeModel} onChange={(e) => setProposalShowMakeModel(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Make & Model Subtext</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer hover:text-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowItemSpecs" checked={proposalShowItemSpecs} onChange={(e) => setProposalShowItemSpecs(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Size / Range Specs</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer hover:text-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowColQty" checked={proposalShowColQty} onChange={(e) => setProposalShowColQty(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Qty</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer hover:text-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowColRate" checked={proposalShowColRate} onChange={(e) => setProposalShowColRate(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Unit Rate</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer hover:text-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowColTotal" checked={proposalShowColTotal} onChange={(e) => setProposalShowColTotal(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Total Price</span>
                  </label>
                </div>
              </div>

              {/* Editable Items Table */}
              {proposalShowTable && (
                <div className="border border-white/10 rounded-xl overflow-hidden bg-surface">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-surface-elevated border-b border-border text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                          <th className="py-2.5 px-3 w-10 text-left pl-3">#</th>
                          {proposalShowColTag && <th className="py-2.5 px-3 w-28">Tag No</th>}
                          {proposalShowColDescription && <th className="py-2.5 px-3">Item Description</th>}
                          {proposalShowMakeModel && <th className="py-2.5 px-3 w-28">Make</th>}
                          {proposalShowMakeModel && <th className="py-2.5 px-3 w-28">Model</th>}
                          {proposalShowItemSpecs && <th className="py-2.5 px-3 w-36">Size / Range</th>}
                          {proposalShowColQty && <th className="py-2.5 px-3 w-20 text-right tabular-nums">Qty</th>}
                          {proposalShowColRate && <th className="py-2.5 px-3 w-28 text-right">Unit Rate (₹)</th>}
                          {proposalShowColTotal && <th className="py-2.5 px-3 w-28 text-right">Total (₹)</th>}
                          <th className="py-2.5 px-2 w-10 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {proposalItems.map((it, idx) => {
                          const itemTotal = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
                          return (
                            <tr key={it.id} className="hover:bg-primary/[0.04]">
                              <td className="py-2 px-3 text-left pl-3 text-muted-foreground font-mono tabular-nums">{idx + 1}</td>
                              {proposalShowColTag && (
                                <td className="py-2 px-3">
                                  <input aria-label="Proposal input" value={it.tagNo}
                                    onChange={(e) => handleUpdateItem(it.id, 'tagNo', e.target.value)}
                                    className="w-full px-2 py-1 text-xs font-mono font-semibold bg-surface-elevated border border-border rounded focus:border-primary focus:outline-hidden"
                                  />
                                </td>
                              )}
                              {proposalShowColDescription && (
                                <td className="py-2 px-3">
                                  <input aria-label="Proposal input" value={it.description}
                                    onChange={(e) => handleUpdateItem(it.id, 'description', e.target.value)}
                                    className="w-full px-2 py-1 text-xs bg-surface-elevated border border-border rounded focus:border-primary focus:outline-hidden"
                                  />
                                </td>
                              )}
                              {proposalShowMakeModel && (
                                <td className="py-2 px-3">
                                  <input aria-label="Proposal input" value={it.make}
                                    onChange={(e) => handleUpdateItem(it.id, 'make', e.target.value)}
                                    className="w-full px-2 py-1 text-xs bg-surface-elevated border border-border rounded focus:border-primary focus:outline-hidden"
                                  />
                                </td>
                              )}
                              {proposalShowMakeModel && (
                                <td className="py-2 px-3">
                                  <input aria-label="Proposal input" value={it.model}
                                    onChange={(e) => handleUpdateItem(it.id, 'model', e.target.value)}
                                    className="w-full px-2 py-1 text-xs bg-surface-elevated border border-border rounded focus:border-primary focus:outline-hidden"
                                  />
                                </td>
                              )}
                              {proposalShowItemSpecs && (
                                <td className="py-2 px-3">
                                  <input aria-label="Proposal input" value={it.sizeRange}
                                    onChange={(e) => handleUpdateItem(it.id, 'sizeRange', e.target.value)}
                                    className="w-full px-2 py-1 text-xs bg-surface-elevated border border-border rounded focus:border-primary focus:outline-hidden"
                                  />
                                </td>
                              )}
                              {proposalShowColQty && (
                                <td className="py-2 px-3">
                                  <input aria-label="Proposal input" type="number"
                                    min="1"
                                    value={it.quantity}
                                    onChange={(e) => handleUpdateItem(it.id, 'quantity', Number(e.target.value) || 0)}
                                    className="w-full px-2 py-1 text-xs text-right font-mono font-bold tabular-nums bg-surface-elevated border border-border rounded focus:border-primary focus:outline-hidden"
                                  />
                                </td>
                              )}
                              {proposalShowColRate && (
                                <td className="py-2 px-3">
                                  <input aria-label="Proposal input" type="number"
                                    min="0"
                                    value={it.unitPrice}
                                    onChange={(e) => handleUpdateItem(it.id, 'unitPrice', Number(e.target.value) || 0)}
                                    className="w-full px-2 py-1 text-xs text-right font-mono bg-surface-elevated border border-border rounded focus:border-primary focus:outline-hidden"
                                  />
                                </td>
                              )}
                              {proposalShowColTotal && (
                                <td className="py-2 px-3 text-right font-mono font-bold text-foreground">
                                  {formatINR(itemTotal)}
                                </td>
                              )}
                              <td className="py-2 px-2 text-right">
                                <button
                                  onClick={() => handleDeleteItem(it.id)}
                                  className="p-1 text-muted-foreground hover:text-red-400 hover:bg-red-500/10 rounded transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                                  title="Remove item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Financial Calculation Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 space-y-4 p-4 rounded-xl bg-surface-elevated/40 border border-white/5 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-primary" /> Taxes & Logistics Options
                    </h4>
                    <label className="flex items-center gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground">
                      <input type="checkbox" aria-label="Toggle section proposalShowTotals" checked={proposalShowTotals} onChange={(e) => setProposalShowTotals(e.target.checked)}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      <span>Show Summary Box</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-muted-foreground">Discount (%)</label>
                        <input type="checkbox" aria-label="Toggle section proposalShowDiscount" checked={proposalShowDiscount} onChange={(e) => setProposalShowDiscount(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                          title="Show/Hide Discount"
                        />
                      </div>
                      <Input aria-label="Proposal field" type="number"
                        min="0"
                        max="100"
                        disabled={!proposalShowDiscount}
                        value={discountPercent}
                        onChange={(e) => setDiscountPercent(Number(e.target.value) || 0)}
                        className="text-xs bg-surface font-mono"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-muted-foreground">Packing (₹)</label>
                        <input type="checkbox" aria-label="Toggle section proposalShowPacking" checked={proposalShowPacking} onChange={(e) => setProposalShowPacking(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                          title="Show/Hide Packing"
                        />
                      </div>
                      <Input aria-label="Proposal field" type="number"
                        min="0"
                        disabled={!proposalShowPacking}
                        value={packingCharges}
                        onChange={(e) => setPackingCharges(Number(e.target.value) || 0)}
                        className="text-xs bg-surface font-mono"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-muted-foreground">Freight (₹)</label>
                        <input type="checkbox" aria-label="Toggle section proposalShowFreight" checked={proposalShowFreight} onChange={(e) => setProposalShowFreight(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                          title="Show/Hide Freight"
                        />
                      </div>
                      <Input aria-label="Proposal field" type="number"
                        min="0"
                        disabled={!proposalShowFreight}
                        value={freightCharges}
                        onChange={(e) => setFreightCharges(Number(e.target.value) || 0)}
                        className="text-xs bg-surface font-mono"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-muted-foreground">GST Rate (%)</label>
                        <input type="checkbox" aria-label="Toggle section proposalShowGst" checked={proposalShowGst} onChange={(e) => setProposalShowGst(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                          title="Show/Hide GST"
                        />
                      </div>
                      <Input aria-label="Proposal field" type="number"
                        min="0"
                        disabled={!proposalShowGst}
                        value={gstRate}
                        onChange={(e) => setGstRate(Number(e.target.value) || 0)}
                        className="text-xs bg-surface font-mono"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border/40">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs text-muted-foreground">Amount in Words</label>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowAmountInWords" checked={proposalShowAmountInWords} onChange={(e) => setProposalShowAmountInWords(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Show on PDF</span>
                      </label>
                    </div>
                    <Input aria-label="Proposal field" disabled={!proposalShowAmountInWords}
                      value={customAmountInWords || amountInWords}
                      onChange={(e) => setCustomAmountInWords(e.target.value)}
                      className="text-xs bg-surface"
                      placeholder="e.g. Twelve Lakh Two Thousand Rupees Only"
                    />
                  </div>
                </div>

                {/* Financial Summary Card */}
                {proposalShowTotals && (
                  <div className="lg:col-span-6 p-4 rounded-xl bg-surface-elevated/70 border border-white/10 space-y-2.5 text-xs flex flex-col justify-between">
                    <div className="space-y-2">
                      {proposalShowSubtotal && (
                        <div className="flex justify-between text-muted-foreground">
                          <span>Base Subtotal ({proposalItems.length} items):</span>
                          <span className="font-mono text-foreground font-semibold">{formatINR(subtotal)}</span>
                        </div>
                      )}

                      {proposalShowDiscount && discountAmount > 0 && (
                        <div className="flex justify-between text-emerald-400">
                          <span>Commercial Discount ({discountPercent}%):</span>
                          <span className="font-mono font-semibold">-{formatINR(discountAmount)}</span>
                        </div>
                      )}

                      {proposalShowPacking && packingAmount > 0 && (
                        <div className="flex justify-between text-muted-foreground">
                          <span>Packing & Forwarding:</span>
                          <span className="font-mono text-foreground">{formatINR(packingAmount)}</span>
                        </div>
                      )}

                      {proposalShowFreight && freightAmount > 0 && (
                        <div className="flex justify-between text-muted-foreground">
                          <span>Freight & Transit Insurance:</span>
                          <span className="font-mono text-foreground">{formatINR(freightAmount)}</span>
                        </div>
                      )}

                      <div className="flex justify-between text-muted-foreground border-t border-border pt-1.5">
                        <span>Taxable Value:</span>
                        <span className="font-mono text-foreground font-semibold">{formatINR(taxableTotal)}</span>
                      </div>

                      {proposalShowGst && (
                        <div className="flex justify-between text-muted-foreground">
                          <span>Statutory GST ({gstRate}%):</span>
                          <span className="font-mono text-foreground font-semibold">{formatINR(gstAmount)}</span>
                        </div>
                      )}
                    </div>

                    {proposalShowGrandTotal && (
                      <div className="flex justify-between text-base font-bold text-foreground border-t-2 border-primary/40 pt-2.5 bg-primary/5 p-2 rounded-lg">
                        <span className="text-primary">Grand Total ({settings?.currency || 'INR'}):</span>
                        <span className="font-mono text-primary">{formatINR(grandTotal)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Logo, Branding & Coordinates */}
          {activeTab === 'document' && (
            <div className="space-y-6">
              {/* SECTION: Printing Logo Configuration */}
              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-white/5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-primary" /> Corporate Logo Configuration for Print & PDF
                  </h4>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                    <input type="checkbox" aria-label="Toggle section proposalShowLogo" checked={proposalShowLogo} onChange={(e) => setProposalShowLogo(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span className="font-semibold text-foreground">Print Logo on PDF</span>
                  </label>
                </div>

                {proposalShowLogo && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                    <div className="p-3 rounded-lg bg-surface border border-border space-y-2">
                      <span className="text-xs font-semibold text-foreground block">Select Logo for Print Engine</span>
                      <div className="space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input aria-label="Proposal input" type="radio"
                            name="logoChoice"
                            value="custom"
                            checked={true}
                            onChange={() => setProposalLogoSource('custom')}
                            className="mt-0.5 text-primary focus:ring-primary"
                          />
                          <div>
                            <span className="text-xs font-bold text-foreground block">
                              Custom Uploaded Logo
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {logoUrl
                                ? 'Uses custom company logo image from system settings.'
                                : 'No logo uploaded yet — PDF header will use clean text only.'}
                            </span>
                          </div>
                        </label>
                      </div>
                    </div>

                    {/* Logo Preview Box */}
                    <div className="p-3 rounded-lg bg-white border border-slate-300 text-left flex flex-col justify-center items-center min-h-[90px]">
                      <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1.5">
                        Print Window Logo Preview
                      </span>
                      <div
                        dangerouslySetInnerHTML={{
                          __html: getPrintLogoHtml(proposalShowLogo, proposalLogoSource, logoUrl, 44, 160),
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Document Header Parameters */}
              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-white/5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-primary" /> Document Titles & Subtitles
                  </h4>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                    <input type="checkbox" aria-label="Toggle section proposalShowHeader" checked={proposalShowHeader} onChange={(e) => setProposalShowHeader(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span className="font-semibold text-foreground">Show Document Titles</span>
                  </label>
                </div>

                {proposalShowHeader && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Proposal Document Title</label>
                      <Input aria-label="Proposal field" value={proposalTitle}
                        onChange={(e) => setProposalTitle(e.target.value)}
                        className="text-xs bg-surface font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Document Subtitle / Division</label>
                      <Input aria-label="Proposal field" value={proposalSubtitle}
                        onChange={(e) => setProposalSubtitle(e.target.value)}
                        className="text-xs bg-surface"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-border/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-foreground">Reference, Date & Validity Box</span>
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                      <input type="checkbox" aria-label="Toggle section proposalShowRefBox" checked={proposalShowRefBox} onChange={(e) => setProposalShowRefBox(e.target.checked)}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      <span>Show Ref Block</span>
                    </label>
                  </div>

                  {proposalShowRefBox && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1">Proposal Reference Number</label>
                        <Input aria-label="Proposal field" value={proposalRef}
                          onChange={(e) => setProposalRef(e.target.value)}
                          className="text-xs bg-surface font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1">Date of Proposal</label>
                        <Input aria-label="Proposal field" type="date"
                          value={proposalDate}
                          onChange={(e) => setProposalDate(e.target.value)}
                          className="text-xs bg-surface"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1">Validity Terms</label>
                        <Input aria-label="Proposal field" value={validityDays}
                          onChange={(e) => setValidityDays(e.target.value)}
                          className="text-xs bg-surface"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Company / Vendor Identity */}
              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-white/5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-primary" /> Vendor & Corporate Coordinates
                  </h4>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                    <input type="checkbox" aria-label="Toggle section proposalShowCompanyMeta" checked={proposalShowCompanyMeta} onChange={(e) => setProposalShowCompanyMeta(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span className="font-semibold text-foreground">Show Company Details</span>
                  </label>
                </div>

                {proposalShowCompanyMeta && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1">Company Legal Name</label>
                        <Input aria-label="Proposal field" value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          className="text-xs bg-surface"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1">Corporate GSTIN / Tax ID</label>
                        <Input aria-label="Proposal field" value={taxId}
                          onChange={(e) => setTaxId(e.target.value)}
                          className="text-xs bg-surface font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="text-xs text-muted-foreground block mb-1">Company Address</label>
                        <Input aria-label="Proposal field" value={companyAddress}
                          onChange={(e) => setCompanyAddress(e.target.value)}
                          className="text-xs bg-surface"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1">Contact Email</label>
                        <Input aria-label="Proposal field" value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          className="text-xs bg-surface"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Client & Project Destination */}
              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-white/5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-primary" /> Client & Project Destination
                  </h4>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                    <input type="checkbox" aria-label="Toggle section proposalShowClientMeta" checked={proposalShowClientMeta} onChange={(e) => setProposalShowClientMeta(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span className="font-semibold text-foreground">Show Client Block</span>
                  </label>
                </div>

                {proposalShowClientMeta && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Client Entity / Company</label>
                      <Input aria-label="Proposal field" value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        className="text-xs bg-surface"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Attention (Contact Person)</label>
                      <Input aria-label="Proposal field" value={contactPerson}
                        onChange={(e) => setContactPerson(e.target.value)}
                        className="text-xs bg-surface"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Plant / Site Location</label>
                      <Input aria-label="Proposal field" value={siteLocation}
                        onChange={(e) => setSiteLocation(e.target.value)}
                        className="text-xs bg-surface"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Commercial Terms & Conditions */}
          {activeTab === 'terms' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated/50 border border-white/5 text-xs">
                <div>
                  <span className="font-bold text-foreground block">Commercial Terms & Conditions Section</span>
                  <span className="text-muted-foreground text-xs">
                    Includes standard contractual clauses on delivery, payment, warranty, taxes and testing.
                  </span>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" aria-label="Toggle section proposalShowTerms" checked={proposalShowTerms} onChange={(e) => setProposalShowTerms(e.target.checked)}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <span className="font-semibold text-foreground">Show Terms on Document</span>
                </label>
              </div>

              {proposalShowTerms && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 rounded-lg bg-surface-elevated/40 border border-border/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-foreground">1. Delivery Timeline</label>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowDeliveryTerms" checked={proposalShowDeliveryTerms} onChange={(e) => setProposalShowDeliveryTerms(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      disabled={!proposalShowDeliveryTerms}
                      value={deliveryTerms}
                      onChange={(e) => setDeliveryTerms(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-surface border border-border text-xs focus:border-primary focus:outline-hidden disabled:opacity-50"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-surface-elevated/40 border border-border/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-foreground">2. Commercial Payment Terms</label>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowPaymentTerms" checked={proposalShowPaymentTerms} onChange={(e) => setProposalShowPaymentTerms(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      disabled={!proposalShowPaymentTerms}
                      value={paymentTerms}
                      onChange={(e) => setPaymentTerms(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-surface border border-border text-xs focus:border-primary focus:outline-hidden disabled:opacity-50"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-surface-elevated/40 border border-border/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-foreground">3. Warranty & Guarantee</label>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowWarrantyTerms" checked={proposalShowWarrantyTerms} onChange={(e) => setProposalShowWarrantyTerms(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      disabled={!proposalShowWarrantyTerms}
                      value={warrantyTerms}
                      onChange={(e) => setWarrantyTerms(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-surface border border-border text-xs focus:border-primary focus:outline-hidden disabled:opacity-50"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-surface-elevated/40 border border-border/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-foreground">4. Price Basis & Dispatch Point</label>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowPriceBasis" checked={proposalShowPriceBasis} onChange={(e) => setProposalShowPriceBasis(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      disabled={!proposalShowPriceBasis}
                      value={priceBasis}
                      onChange={(e) => setPriceBasis(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-surface border border-border text-xs focus:border-primary focus:outline-hidden disabled:opacity-50"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-surface-elevated/40 border border-border/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-foreground">5. Inspection & Quality Assurance</label>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowInspectionTerms" checked={proposalShowInspectionTerms} onChange={(e) => setProposalShowInspectionTerms(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      disabled={!proposalShowInspectionTerms}
                      value={inspectionTerms}
                      onChange={(e) => setInspectionTerms(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-surface border border-border text-xs focus:border-primary focus:outline-hidden disabled:opacity-50"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-surface-elevated/40 border border-border/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-foreground">6. Statutory Taxes & Duties</label>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowTaxTerms" checked={proposalShowTaxTerms} onChange={(e) => setProposalShowTaxTerms(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      disabled={!proposalShowTaxTerms}
                      value={taxTerms}
                      onChange={(e) => setTaxTerms(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-surface border border-border text-xs focus:border-primary focus:outline-hidden disabled:opacity-50"
                    />
                  </div>
                </div>
              )}

              {/* Technical Notes */}
              <div className="p-3 rounded-lg bg-surface-elevated/40 border border-border/80 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-foreground">7. Technical & Process Notes</label>
                  <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowNotes" checked={proposalShowNotes} onChange={(e) => setProposalShowNotes(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary scale-75"
                    />
                    <span>Visible</span>
                  </label>
                </div>
                <textarea
                  rows={2}
                  disabled={!proposalShowNotes}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-surface border border-border text-xs focus:border-primary focus:outline-hidden disabled:opacity-50"
                  placeholder="Additional process notes, compliance codes, test parameters..."
                />
              </div>

              {/* Disclaimer */}
              <div className="p-3 rounded-lg bg-surface-elevated/40 border border-border/80 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-amber-400">8. Legal & Engineering Disclaimer</label>
                  <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                    <input type="checkbox" aria-label="Toggle section proposalShowDisclaimer" checked={proposalShowDisclaimer} onChange={(e) => setProposalShowDisclaimer(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary scale-75"
                    />
                    <span>Visible</span>
                  </label>
                </div>
                <textarea
                  rows={2}
                  disabled={!proposalShowDisclaimer}
                  value={disclaimer}
                  onChange={(e) => setDisclaimer(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-surface border border-amber-500/30 text-xs focus:border-primary focus:outline-hidden disabled:opacity-50"
                />
              </div>
            </div>
          )}

          {/* TAB 4: Signatories Matrix & Page Format */}
          {activeTab === 'signatories' && (
            <div className="space-y-6">
              {/* Layout & Orientation */}
              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-white/5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-primary" /> Document Page Orientation
                </h4>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input aria-label="Proposal input" type="radio"
                      name="orientation"
                      checked={orientation === 'portrait'}
                      onChange={() => setOrientation('portrait')}
                      className="text-primary focus:ring-primary"
                    />
                    <span>Portrait (Standard A4 Vertical)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input aria-label="Proposal input" type="radio"
                      name="orientation"
                      checked={orientation === 'landscape'}
                      onChange={() => setOrientation('landscape')}
                      className="text-primary focus:ring-primary"
                    />
                    <span>Landscape (Wide Table A4 Horizontal)</span>
                  </label>
                </div>
              </div>

              {/* Signatures Toggle */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-surface-elevated/40 border border-white/5 text-xs">
                <div>
                  <span className="font-bold text-foreground block">Signatory Authorization Matrix</span>
                  <span className="text-muted-foreground text-xs">
                    Includes up to 4 formal signatory & approval blocks at the footer
                  </span>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" aria-label="Toggle section proposalShowSignatures" checked={proposalShowSignatures} onChange={(e) => setProposalShowSignatures(e.target.checked)}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <span className="font-semibold text-foreground">Enable Signatories Section</span>
                </label>
              </div>

              {/* 4 Signatory Cards */}
              {proposalShowSignatures && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  {/* Signatory 1 */}
                  <div className="p-3.5 rounded-xl bg-surface-elevated/50 border border-border/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary">Signatory 1</span>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowSignatory1" checked={proposalShowSignatory1} onChange={(e) => setProposalShowSignatory1(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Title / Role</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory1}
                        value={signatory1Title}
                        onChange={(e) => setSignatory1Title(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Signatory Name</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory1}
                        value={signatory1Name}
                        onChange={(e) => setSignatory1Name(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Designation</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory1}
                        value={signatory1Designation}
                        onChange={(e) => setSignatory1Designation(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Signatory 2 */}
                  <div className="p-3.5 rounded-xl bg-surface-elevated/50 border border-border/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-secondary">Signatory 2</span>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowSignatory2" checked={proposalShowSignatory2} onChange={(e) => setProposalShowSignatory2(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Title / Role</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory2}
                        value={signatory2Title}
                        onChange={(e) => setSignatory2Title(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Signatory Name</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory2}
                        value={signatory2Name}
                        onChange={(e) => setSignatory2Name(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Designation</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory2}
                        value={signatory2Designation}
                        onChange={(e) => setSignatory2Designation(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Signatory 3 */}
                  <div className="p-3.5 rounded-xl bg-surface-elevated/50 border border-border/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">Signatory 3</span>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowSignatory3" checked={proposalShowSignatory3} onChange={(e) => setProposalShowSignatory3(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Title / Role</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory3}
                        value={signatory3Title}
                        onChange={(e) => setSignatory3Title(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Signatory Name</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory3}
                        value={signatory3Name}
                        onChange={(e) => setSignatory3Name(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Designation</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory3}
                        value={signatory3Designation}
                        onChange={(e) => setSignatory3Designation(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Signatory 4 */}
                  <div className="p-3.5 rounded-xl bg-surface-elevated/50 border border-border/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Signatory 4</span>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground">
                        <input type="checkbox" aria-label="Toggle section proposalShowSignatory4" checked={proposalShowSignatory4} onChange={(e) => setProposalShowSignatory4(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-primary scale-75"
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Title / Role</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory4}
                        value={signatory4Title}
                        onChange={(e) => setSignatory4Title(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Signatory Name</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory4}
                        value={signatory4Name}
                        onChange={(e) => setSignatory4Name(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Designation</label>
                      <Input aria-label="Proposal field" disabled={!proposalShowSignatory4}
                        value={signatory4Designation}
                        onChange={(e) => setSignatory4Designation(e.target.value)}
                        className="text-xs bg-surface disabled:opacity-50"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Footer Notice */}
              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Confidential Footer Notice
                  </h4>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                    <input type="checkbox" aria-label="Toggle section proposalShowFooter" checked={proposalShowFooter} onChange={(e) => setProposalShowFooter(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span className="font-semibold text-foreground">Show Footer on Document</span>
                  </label>
                </div>
                {proposalShowFooter && (
                  <Input aria-label="Proposal field" value={proposalFooterText}
                    onChange={(e) => setProposalFooterText(e.target.value)}
                    className="text-xs bg-surface"
                    placeholder="Confidential & Proprietary statement..."
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-surface-elevated border-t border-border flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>Proposal Ref: <strong className="text-foreground font-mono">{proposalRef}</strong></span>
            <span>•</span>
            <span>Net Value: <strong className="text-primary font-mono">{formatINR(grandTotal)}</strong></span>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              onClick={handlePrintProposal}
              className="font-semibold"
            >
              Print / Save PDF ({orientation})
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
