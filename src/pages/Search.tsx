// focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 motion-reduce:transition-none active:translate-y-px
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { quotationsApi, savedSearchesApi, auditApi } from '../api/endpoints';
import { QuotationRecord } from '../api/types';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Select } from '../components/ui/Select';
import { Modal } from '../components/ui/Modal';
import { CountUp } from '../components/ui/CountUp';
import { formatINR, formatDate, cleanNumeric, cn } from '../lib/utils';
import { QuoteComparisonModal } from '../components/quotation/QuoteComparisonModal';
import { PriceAnomalyModal } from '../components/quotation/PriceAnomalyModal';
import { ValidityRadarBanner } from '../components/quotation/ValidityRadarBanner';
import { ValidityExtensionModal } from '../components/quotation/ValidityExtensionModal';
import { ExcelImportModal } from '../components/quotation/ExcelImportModal';
import { buildPriceBenchmarks, analyzePriceAnomaly, PriceAnomalyAnalysis } from '../lib/priceIntelligence';
import {
  buildValidityRadarSummary,
  analyzeQuoteValidity,
  QuoteValidityAnalysis,
} from '../lib/validityIntelligence';
import {
  Search as SearchIcon,
  Filter,
  X,
  Bookmark,
  Plus,
  Eye,
  SlidersHorizontal,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Square,
  Sparkles,
  Scale,
  RotateCcw,
  Tag,
  Building2,
  Gauge,
  Radio,
  IndianRupee,
  Calendar,
  Layers,
  ArrowRight,
  ExternalLink,
  Pencil,
  Trash2,
  Star,
  AlertTriangle,
  Check,
  CheckCircle2,
  Database,
  Save,
  FileCheck,
  FileText,
  Receipt,
  Truck,
  FileSpreadsheet,
  Clock,
  ShieldAlert,
  Package,
  Download,
  Copy,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { NavLink, useSearchParams } from 'react-router-dom';

export const SearchPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { addItem } = useCart();
  const { success: toastSuccess, error: toastError } = useToast();
  const { user, project, canEdit, canDelete, canCreate, canImport } = useAuth();
  const [myProjectOnly, setMyProjectOnly] = useState(false);

  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'administrator';
  const hasEditPerm = isAdmin || canEdit;
  const hasDeletePerm = isAdmin || canDelete;
  const hasCreatePerm = isAdmin || canCreate;
  const hasImportPerm = isAdmin || canImport;

  // 1. Fetch Primary Quotation Database
  const { data, isLoading } = useQuery({
    queryKey: ['quotations-data'],
    queryFn: () => quotationsApi.getData(),
  });

  const rawRows: QuotationRecord[] = useMemo(() => data?.rows || [], [data]);

  // Search & Filter State
  const initialQuery = searchParams.get('q') || searchParams.get('keyword') || searchParams.get('ref') || '';
  const initialSo = searchParams.get('so') || '';
  const [globalFilter, setGlobalFilter] = useState(initialQuery);
  const [selectedSo, setSelectedSo] = useState<string>(initialSo);

  useEffect(() => {
    const q = searchParams.get('q') || searchParams.get('keyword') || searchParams.get('ref');
    if (q !== null && q !== undefined) {
      setGlobalFilter(q);
    }
    const so = searchParams.get('so');
    if (so !== null && so !== undefined) {
      setSelectedSo(so);
    }
  }, [searchParams]);
  const [selectedUploadType, setSelectedUploadType] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [searchScope, setSearchScope] = useState<'all' | 'ref' | 'make_model' | 'spec_desc'>('all');
  const [selectedType, setSelectedType] = useState('');
  const [selectedMake, setSelectedMake] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedRange, setSelectedRange] = useState('');
  const [selectedProtocol, setSelectedProtocol] = useState('');
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [budgetPreset, setBudgetPreset] = useState<string>('all');
  const [isFiltersOpen, setIsFiltersOpen] = useState(true);

  // Table State
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});
  const [isColumnMenuOpen, setIsColumnMenuOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<QuotationRecord | null>(null);
  const [detailTab, setDetailTab] = useState<'overview' | 'technical' | 'ocr'>('overview');
  const [ocrSearch, setOcrSearch] = useState('');
  const [aiBriefData, setAiBriefData] = useState<{
    generated_by: string;
    summary: string;
    technical_highlights: string[];
    procurement_recommendations: string[];
    commercial_benchmark: {
      sample_count: number;
      unit_price: number;
      median_price: number | null;
      min_price: number | null;
      max_price: number | null;
      delta_pct: number | null;
      verdict: string;
    };
  } | null>(null);
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefError, setAiBriefError] = useState<string | null>(null);

  const handleGenerateAiBrief = useCallback(async (record: QuotationRecord) => {
    setAiBriefLoading(true);
    setAiBriefError(null);
    try {
      const res = await quotationsApi.generateProductAiBrief(record as Record<string, any>);
      setAiBriefData(res);
    } catch (err: any) {
      setAiBriefError(err?.message || 'Unable to generate AI product brief.');
    } finally {
      setAiBriefLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedRecord) {
      setAiBriefData(null);
      setAiBriefError(null);
      setAiBriefLoading(false);
      return;
    }
    handleGenerateAiBrief(selectedRecord);
  }, [selectedRecord, handleGenerateAiBrief]);

  // Quote Comparison & Price Anomaly State
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [customCompareRecords, setCustomCompareRecords] = useState<QuotationRecord[] | null>(null);
  const [selectedAnomaly, setSelectedAnomaly] = useState<{
    analysis: PriceAnomalyAnalysis;
    record: QuotationRecord;
  } | null>(null);

  // Price Validity Alert Radar State
  const [validityFilter, setValidityFilter] = useState<string>('all');
  const [selectedValidityExtension, setSelectedValidityExtension] = useState<QuoteValidityAnalysis | null>(null);

  // Price Validity Radar Summaries & Memoized Analysis Map
  const validitySummary = useMemo(() => buildValidityRadarSummary(rawRows), [rawRows]);
  const validityAnalysisMap = useMemo(() => {
    const map = new Map<string, QuoteValidityAnalysis>();
    rawRows.forEach((r) => {
      const key = r.id || r['Quote Ref'];
      map.set(key, analyzeQuoteValidity(r));
    });
    return map;
  }, [rawRows]);

  // Price Benchmarks for Anomaly Detection
  const priceBenchmarks = useMemo(() => buildPriceBenchmarks(rawRows), [rawRows]);

  // Helper functions to identify PO vs Commercial Quote accurately
  const isRowPO = useCallback((r: QuotationRecord) => {
    const t = (r['Upload Type'] || r['Document Type'] || '').toLowerCase();
    const ref = (r['Quote Ref'] || '').toUpperCase();
    return Boolean(
      r.has_po ||
      r.po_number ||
      r.po_status === 'ORDERED' ||
      t.includes('purchase') ||
      t.includes('po') ||
      ref.includes('PO')
    );
  }, []);

  const isRowQuote = useCallback((r: QuotationRecord) => {
    if (isRowPO(r)) return false;
    const t = (r['Upload Type'] || r['Document Type'] || '').toLowerCase();
    return Boolean(
      t.includes('commercial') ||
      t.includes('quote') ||
      t.includes('offer') ||
      r['Quote Ref']
    );
  }, [isRowPO]);

  // Total distinct quotations in database
  const distinctQuoteCount = useMemo(() => {
    const s = new Set<string>();
    rawRows.forEach(r => {
      if (isRowQuote(r)) {
        s.add(r['Quote Ref'] || r['Document ID'] || r.id || 'Quote-1');
      }
    });
    return s.size;
  }, [rawRows, isRowQuote]);

  // Total distinct purchase orders in database (there is only 1 PO raised for this quote)
  const distinctPoCount = useMemo(() => {
    const s = new Set<string>();
    rawRows.forEach(r => {
      if (isRowPO(r)) {
        s.add(r.po_number || r['PO Number'] || (r['Quote Ref'] ? `PO-${r['Quote Ref']}` : 'PO-1'));
      }
    });
    return s.size;
  }, [rawRows, isRowPO]);

  // Total line items belonging to PO and Commercial Quotes
  const poItemsCount = useMemo(() => {
    return rawRows.filter(isRowPO).length;
  }, [rawRows, isRowPO]);

  const quoteItemsCount = useMemo(() => {
    return rawRows.filter(isRowQuote).length;
  }, [rawRows, isRowQuote]);

  // Total PO Value across all PO items
  const totalPoValue = useMemo(() => {
    return rawRows.filter(isRowPO).reduce((acc, r) => {
      const qty = Number(r.Qty || r.quantity || 1);
      const rate = Number(r['Price INR'] || r['Unit Price'] || 0);
      const total = Number(r['Total Price']) || (qty * rate);
      return acc + total;
    }, 0);
  }, [rawRows, isRowPO]);

  // Total Quotation Value across all Commercial Quote items
  const totalQuoteValue = useMemo(() => {
    return rawRows.filter(isRowQuote).reduce((acc, r) => {
      const qty = Number(r.Qty || r.quantity || 1);
      const rate = Number(r['Price INR'] || r['Unit Price'] || 0);
      const total = Number(r['Total Price']) || (qty * rate);
      return acc + total;
    }, 0);
  }, [rawRows, isRowQuote]);

  // Unique Years available in catalog for time horizon filtering
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    rawRows.forEach(r => {
      const d = r['Quote Date'] || r.po_date;
      if (d) {
        const match = String(d).match(/\b(20\d{2})\b/);
        if (match) years.add(match[1]);
      }
    });
    return Array.from(years).sort().reverse();
  }, [rawRows]);

  // Top 5 Manufacturers for 1-click catalog filtering
  const topMakes = useMemo(() => {
    const counts = new Map<string, number>();
    rawRows.forEach(r => {
      const make = (r.Make || '').trim();
      if (make) {
        counts.set(make, (counts.get(make) || 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([make, count]) => ({ make, count }));
  }, [rawRows]);

  // Admin Edit / Create Record Modal State
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [isCreateMode, setIsCreateMode] = useState(false);
  const [editingRecord, setEditingRecord] = useState<QuotationRecord | null>(null);
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [formRecord, setFormRecord] = useState<Record<string, any>>({
    'Quote Ref': '',
    'Quote Date': '',
    'Instrument Type': '',
    Make: '',
    Model: '',
    Size: '',
    Range: '',
    Protocol: '',
    'Ex Approval': '',
    'Price INR': 0,
    'Qty': 1,
    'Upload Type': 'Commercial Quotation',
    'Buyer': '',
    'Supplier GSTIN': '',
    'Payment Terms': '',
    'Delivery Terms': '',
    'Warranty': '',
    'HSN / SAC': '',
    'Vendor discount': '',
    Technology: '',
    'Analysis Group': '',
    'Analysis Key': '',
    Remarks: '',
  });

  // Delete Modals State
  const [recordToDelete, setRecordToDelete] = useState<QuotationRecord | null>(null);
  const [isDeletingRecord, setIsDeletingRecord] = useState(false);

  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false);
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [confirmDeleteText, setConfirmDeleteText] = useState('');
  const [isPurgingAll, setIsPurgingAll] = useState(false);

  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isExcelImportModalOpen, setIsExcelImportModalOpen] = useState(false);

  // Save Search Modal State
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [savedSearchName, setSavedSearchName] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Keyboard shortcut Ctrl+K to focus search
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Base subset filtered by document type and sales order for responsive cascading filters
  const baseFilteredSubset = useMemo(() => {
    return rawRows.filter(r => {
      if (selectedUploadType) {
        if (selectedUploadType === 'Purchase Order' && !isRowPO(r)) return false;
        if (selectedUploadType === 'Commercial Quotation' && !isRowQuote(r)) return false;
      }
      if (selectedSo) {
        const rowSo = (r.so_number || r['SO Number'] || r['SO No'] || '').toLowerCase();
        if (!rowSo.includes(selectedSo.toLowerCase())) return false;
      }

      if (myProjectOnly && project && (project.projectName || project.soNumber)) {
        const pSo = (project.soNumber || '').trim().toLowerCase();
        const pName = (project.projectName || '').trim().toLowerCase();
        const rowSo = String(r.so_number || r['SO Number'] || r['SO No'] || '').trim().toLowerCase();
        const rowProj = String(
          (r as any).project_name ||
          (r as any).custom_attributes?.project_name ||
          r['All Fields']?.project_name ||
          ''
        ).trim().toLowerCase();
        const matchesSo = Boolean(pSo && rowSo && rowSo.includes(pSo));
        const matchesProj = Boolean(pName && rowProj && rowProj === pName);
        if (!matchesSo && !matchesProj) return false;
      }
      return true;
    });
  }, [rawRows, selectedUploadType, selectedSo, isRowPO, isRowQuote]);

  // Cascading Filter Derivations
  const uniqueTypes = useMemo(() => {
    const subset = selectedMake ? baseFilteredSubset.filter(r => r.Make === selectedMake) : baseFilteredSubset;
    return Array.from(new Set(subset.map(r => r['Instrument Type']).filter(Boolean))).sort();
  }, [baseFilteredSubset, selectedMake]);

  const allMakes = useMemo(() => {
    return Array.from(new Set(rawRows.map(r => r.Make).filter(Boolean))).sort();
  }, [rawRows]);

  const uniqueMakes = useMemo(() => {
    const subset = selectedType ? baseFilteredSubset.filter(r => r['Instrument Type'] === selectedType) : baseFilteredSubset;
    return Array.from(new Set(subset.map(r => r.Make).filter(Boolean))).sort();
  }, [baseFilteredSubset, selectedType]);

  // Dynamically derived Quick Filter Category Pills from live data in repository without duplicate labels
  const QUICK_CATEGORIES = useMemo(() => {
    const list: Array<{ label: string; type: string; make: string }> = [
      { label: 'All Items', type: '', make: '' }
    ];
    const seenLabels = new Set<string>(['All Items']);

    uniqueTypes.forEach(t => {
      let shortLabel = t;
      if (t.includes('Coriolis')) shortLabel = 'Coriolis Flow';
      else if (t.includes('Vortex')) shortLabel = 'Vortex Flow';
      else if (t.includes('Differential Pressure')) shortLabel = 'Diff. Pressure';
      else if (t.includes('Diaphragm Seal')) shortLabel = 'Diaphragm Seal Pressure';
      else if (t.includes('Pressure')) shortLabel = 'Pressure Transmitters';
      else if (t.includes('Radar') || (t.includes('Level') && t.includes('Transmitter'))) shortLabel = 'Level Transmitters';
      else if (t.includes('Liquiphant') || t.includes('Point Level')) shortLabel = 'Level Switches';
      else if (t.includes('Temperature') || t.includes('iTHERM')) shortLabel = 'Temperature Sensors';
      else if (t.includes('Support') || t.includes('Commissioning')) shortLabel = 'Services & Support';
      else if (shortLabel.length > 22) shortLabel = shortLabel.slice(0, 20) + '...';

      if (!seenLabels.has(shortLabel)) {
        seenLabels.add(shortLabel);
        list.push({ label: shortLabel, type: t, make: '' });
      }
    });

    allMakes.forEach(m => {
      if (m && !seenLabels.has(m)) {
        seenLabels.add(m);
        list.push({ label: m, type: '', make: m });
      }
    });

    return list;
  }, [uniqueTypes, allMakes]);

  const uniqueSizes = useMemo(() => {
    let subset = baseFilteredSubset;
    if (selectedType) subset = subset.filter(r => r['Instrument Type'] === selectedType);
    if (selectedMake) subset = subset.filter(r => r.Make === selectedMake);
    return Array.from(new Set(subset.map(r => r.Size).filter((x): x is string => Boolean(x)))).sort();
  }, [baseFilteredSubset, selectedType, selectedMake]);

  const uniqueRanges = useMemo(() => {
    let subset = baseFilteredSubset;
    if (selectedType) subset = subset.filter(r => r['Instrument Type'] === selectedType);
    if (selectedMake) subset = subset.filter(r => r.Make === selectedMake);
    if (selectedSize) subset = subset.filter(r => r.Size === selectedSize);
    return Array.from(new Set(subset.map(r => r.Range).filter((x): x is string => Boolean(x)))).sort();
  }, [baseFilteredSubset, selectedType, selectedMake, selectedSize]);

  const uniqueProtocols = useMemo(() => {
    let subset = baseFilteredSubset;
    if (selectedType) subset = subset.filter(r => r['Instrument Type'] === selectedType);
    if (selectedMake) subset = subset.filter(r => r.Make === selectedMake);
    return Array.from(new Set(subset.map(r => r.Protocol).filter((x): x is string => Boolean(x)))).sort();
  }, [baseFilteredSubset, selectedType, selectedMake]);

  const uniqueSos = useMemo(() => {
    const s = new Set<string>();
    rawRows.forEach(r => {
      const so = r.so_number || r['SO Number'] || r['SO No'];
      if (so && typeof so === 'string' && so.trim() && so.trim().toUpperCase() !== 'NA') {
        s.add(so.trim());
      }
    });
    return Array.from(s).sort();
  }, [rawRows]);

  // Handle budget preset clicks
  const handleBudgetPreset = (preset: string) => {
    setBudgetPreset(preset);
    if (preset === 'all') {
      setMinPrice('');
      setMaxPrice('');
    } else if (preset === 'under-1l') {
      setMinPrice('0');
      setMaxPrice('100000');
    } else if (preset === '1l-3l') {
      setMinPrice('100000');
      setMaxPrice('300000');
    } else if (preset === '3l-6l') {
      setMinPrice('300000');
      setMaxPrice('600000');
    } else if (preset === 'above-6l') {
      setMinPrice('600000');
      setMaxPrice('');
    }
  };

  // Helper to parse date string into millisecond timestamp for chronological sorting
  const parseDateToTimestamp = useCallback((dateStr?: string | null): number => {
    if (!dateStr) return 0;
    const str = String(dateStr).trim();
    const dmyMatch = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (dmyMatch) {
      const d = parseInt(dmyMatch[1], 10);
      const m = parseInt(dmyMatch[2], 10) - 1;
      const y = parseInt(dmyMatch[3], 10);
      return new Date(y, m, d).getTime();
    }
    const parsed = new Date(str).getTime();
    return isNaN(parsed) ? 0 : parsed;
  }, []);

  // Filtered Rows Calculation
  const filteredRows = useMemo(() => {
    return rawRows.filter(r => {
      if (selectedUploadType) {
        if (selectedUploadType === 'Purchase Order' && !isRowPO(r)) return false;
        if (selectedUploadType === 'Commercial Quotation' && !isRowQuote(r)) return false;
      }

      if (selectedYear) {
        const d = String(r['Quote Date'] || r.po_date || '');
        if (!d.includes(selectedYear)) return false;
      }

      if (selectedType && r['Instrument Type'] !== selectedType) return false;
      if (selectedMake && r.Make !== selectedMake) return false;
      if (selectedSize && r.Size !== selectedSize) return false;
      if (selectedRange && r.Range !== selectedRange) return false;
      if (selectedProtocol && r.Protocol !== selectedProtocol) return false;

      if (selectedSo) {
        const rowSo = (r.so_number || r['SO Number'] || r['SO No'] || '').toLowerCase();
        if (!rowSo.includes(selectedSo.toLowerCase())) return false;
      }

      if (myProjectOnly && project && (project.projectName || project.soNumber)) {
        const pSo = (project.soNumber || '').trim().toLowerCase();
        const pName = (project.projectName || '').trim().toLowerCase();
        const rowSo = String(r.so_number || r['SO Number'] || r['SO No'] || '').trim().toLowerCase();
        const rowProj = String(
          (r as any).project_name ||
          (r as any).custom_attributes?.project_name ||
          r['All Fields']?.project_name ||
          ''
        ).trim().toLowerCase();
        const matchesSo = Boolean(pSo && rowSo && rowSo.includes(pSo));
        const matchesProj = Boolean(pName && rowProj && rowProj === pName);
        if (!matchesSo && !matchesProj) return false;
      }

      const price = Number(r['Price INR']) || 0;
      if (minPrice && price < Number(minPrice)) return false;
      if (maxPrice && price > Number(maxPrice)) return false;

      if (globalFilter.trim()) {
        const query = globalFilter.trim().toLowerCase();
        const tokens = query.split(/\s+/).filter(Boolean);
        const normTokens = tokens.map(t => t.replace(/[^a-z0-9]/g, '')).filter(Boolean);

        const soVal = String(r.so_number || r['SO Number'] || r['SO No'] || '');
        const poVal = String(r.po_number || r['PO Number'] || r['PO No'] || '');
        const soVariants = soVal ? `so:${soVal} so:#${soVal} so#${soVal} so-${soVal} so ${soVal} #${soVal} sales order ${soVal}` : '';
        const poVariants = poVal ? `po:${poVal} po:#${poVal} po#${poVal} po-${poVal} po ${poVal} purchase order ${poVal}` : '';

        let targetAttributes: (string | undefined | null)[] = [];

        if (searchScope === 'ref') {
          targetAttributes = [
            r['Quote Ref'],
            soVal,
            soVariants,
            poVal,
            poVariants,
            r['Document ID'],
            r['Source Document']
          ];
        } else if (searchScope === 'make_model') {
          targetAttributes = [
            r.Make,
            r.Model,
            r.order_code,
            r['Order Code'],
            r.extended_order_code,
            r.Technology
          ];
        } else if (searchScope === 'spec_desc') {
          targetAttributes = [
            r['Instrument Type'],
            r.Size,
            r.Range,
            r.Protocol,
            r.Tag,
            r.tags,
            r.Tags,
            r.tag_number,
            r.Description,
            r.Remarks
          ];
        } else {
          targetAttributes = [
            r['Instrument Type'],
            r.Make,
            r.Model,
            r.Size,
            r.Range,
            r['Quote Ref'],
            soVal,
            soVariants,
            poVal,
            poVariants,
            r['Upload Type'],
            r['Document Type'],
            r.Buyer,
            r['Supplier GSTIN'],
            r['HSN / SAC'],
            r['Payment Terms'],
            r['Delivery Terms'],
            r['Warranty'],
            r['Contact Person'],
            r['Source Document'],
            r.Technology,
            r['Ex Approval'],
            r.Remarks,
            r.Description,
            r.Tag,
            r.tags,
            r.Tags,
            r.tag_number,
            r.order_code,
            r['Order Code'],
            r.extended_order_code,
          ];
        }

        const haystack = targetAttributes
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        const normHaystack = haystack.replace(/[^a-z0-9]/g, '');

        // Support full multi-token matching
        const allMatch = tokens.every((token, idx) => {
          if (haystack.includes(token)) return true;
          const nt = normTokens[idx];
          if (nt && normHaystack.includes(nt)) return true;
          return false;
        });

        if (!allMatch) return false;
      }

      // Validity Alert Radar Filter
      if (validityFilter !== 'all') {
        const key = r.id || r['Quote Ref'];
        const valAnalysis = validityAnalysisMap.get(key);
        if (valAnalysis) {
          if (validityFilter === 'expiring_soon' && valAnalysis.status !== 'EXPIRING_SOON') return false;
          if (validityFilter === 'expired' && valAnalysis.status !== 'EXPIRED') return false;
          if (validityFilter === 'active' && valAnalysis.status !== 'ACTIVE') return false;
          if (validityFilter === 'fulfilled' && valAnalysis.status !== 'FULFILLED') return false;
        }
      }

      return true;
    });
  }, [
    rawRows,
    selectedUploadType,
    selectedYear,
    searchScope,
    selectedType,
    selectedMake,
    selectedSize,
    selectedRange,
    selectedProtocol,
    selectedSo,
    myProjectOnly,
    project,
    minPrice,
    maxPrice,
    globalFilter,
    validityFilter,
    validityAnalysisMap,
    isRowPO,
    isRowQuote,
  ]);

  // Active filter count
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedUploadType) count++;
    if (selectedYear) count++;
    if (searchScope !== 'all') count++;
    if (selectedType) count++;
    if (selectedMake) count++;
    if (selectedSize) count++;
    if (selectedRange) count++;
    if (selectedProtocol) count++;
    if (selectedSo) count++;
    if (minPrice || maxPrice) count++;
    if (globalFilter) count++;
    if (validityFilter !== 'all') count++;
    return count;
  }, [
    selectedUploadType,
    selectedYear,
    searchScope,
    selectedType,
    selectedMake,
    selectedSize,
    selectedRange,
    selectedProtocol,
    selectedSo,
    myProjectOnly,
    project,
    minPrice,
    maxPrice,
    globalFilter,
    validityFilter,
  ]);

  // Reset Filters
  const handleResetFilters = () => {
    setSelectedUploadType('');
    setSelectedYear('');
    setSearchScope('all');
    setSelectedType('');
    setSelectedMake('');
    setSelectedSize('');
    setSelectedRange('');
    setSelectedProtocol('');
    setSelectedSo('');
    setMinPrice('');
    setMaxPrice('');
    setBudgetPreset('all');
    setGlobalFilter('');
    setValidityFilter('all');
  };

  // General CSV exporter helper
  const exportRowsToCSV = (rowsToExport: QuotationRecord[], filename: string) => {
    if (!rowsToExport.length) return;
    const headers = [
      'Line Item #',
      'Upload Type',
      'Quote Ref',
      'SO Number',
      'PO Number',
      'Instrument Type',
      'Manufacturer',
      'Model',
      'Size',
      'Range',
      'Protocol',
      'Qty',
      'Unit Price INR',
      'Total Price INR',
      'Quote Date',
      'Buyer',
      'Warranty',
      'Payment Terms',
      'Delivery Terms',
    ];
    const rows = rowsToExport.map((r, i) => [
      r.item_number || r['Item Number'] || (i + 1),
      r['Upload Type'] || r['Document Type'] || 'Quotation',
      r['Quote Ref'] || '',
      r.so_number || r['SO Number'] || r['SO No'] || 'NA',
      r.po_number || r['PO Number'] || r['PO No'] || '',
      r['Instrument Type'] || '',
      r.Make || '',
      r.Model || '',
      r.Size || '',
      r.Range || '',
      r.Protocol || '',
      r.Qty || r.quantity || 1,
      r['Price INR'] || r['Unit Price'] || 0,
      r['Total Price'] || (Number(r.Qty || 1) * Number(r['Price INR'] || 0)),
      r['Quote Date'] || '',
      r.Buyer || '',
      r.Warranty || '',
      r['Payment Terms'] || '',
      r['Delivery Terms'] || '',
    ]);
    const csvContent = [
      headers.map(h => `"${h}"`).join(','),
      ...rows.map(row => row.map(val => `"${String(val ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Export current filtered rows to CSV
  const handleExportCSV = () => {
    if (!filteredRows.length) {
      toastError('Export Empty', 'No results match the current search filters.');
      return;
    }
    exportRowsToCSV(filteredRows, `quotations_export_${new Date().toISOString().slice(0, 10)}.csv`);
    toastSuccess('Export Complete', `Exported ${filteredRows.length} line items to CSV.`);
  };

  // Copy Reference / ID to Clipboard with 1.5s Check Morph
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [focusedRowIdx, setFocusedRowIdx] = useState<number>(-1);
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);

  const handleCopyRef = useCallback((text: string, label: string, e: React.MouseEvent, copyId?: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    if (copyId) {
      setCopiedKey(copyId);
      setTimeout(() => setCopiedKey(prev => (prev === copyId ? null : prev)), 1500);
    }
    toastSuccess('Copied to Clipboard', `${label}: ${text}`);
  }, [toastSuccess]);

  // Save Current Filter Search
  const handleSaveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!savedSearchName.trim()) return;
    setIsSaving(true);
    try {
      await savedSearchesApi.createSavedSearch(savedSearchName.trim(), {
        instrumentType: selectedType,
        make: selectedMake,
        size: selectedSize,
        range: selectedRange,
        protocol: selectedProtocol,
        minPrice,
        maxPrice,
        keyword: globalFilter,
      });
      toastSuccess('Search Template Saved', `Saved "${savedSearchName.trim()}"`);
      setIsSaveModalOpen(false);
      setSavedSearchName('');
    } catch (err: any) {
      toastError('Save Failed', err.message || 'Could not save search template.');
    } finally {
      setIsSaving(false);
    }
  };

  // Start Editing Record
  const handleStartEdit = (record: QuotationRecord) => {
    setIsCreateMode(false);
    setEditingRecord(record);
    setFormRecord({
      'Quote Ref': record['Quote Ref'] || '',
      'Quote Date': record['Quote Date'] || '',
      'Instrument Type': record['Instrument Type'] || '',
      Make: record.Make || '',
      Model: record.Model || '',
      Size: record.Size || '',
      Range: record.Range || '',
      Protocol: record.Protocol || '',
      'Ex Approval': record['Ex Approval'] || '',
      'Price INR': record['Price INR'] ?? 0,
      'Qty': record.Qty ?? 1,
      'Upload Type': record['Upload Type'] || record['Document Type'] || 'Commercial Quotation',
      'Buyer': record.Buyer || '',
      'Supplier GSTIN': record['Supplier GSTIN'] || '',
      'Payment Terms': record['Payment Terms'] || '',
      'Delivery Terms': record['Delivery Terms'] || '',
      'Warranty': record.Warranty || '',
      'HSN / SAC': record['HSN / SAC'] || '',
      'Vendor discount': record['Vendor discount'] ?? '',
      Technology: record.Technology || '',
      'Analysis Group': record['Analysis Group'] || record['Instrument Type'] || '',
      'Analysis Key': record['Analysis Key'] || `${record.Make} - ${record.Model || ''}`,
      Remarks: record.Remarks || '',
    });
    setIsRecordModalOpen(true);
  };

  // Start Creating New Record
  const handleStartCreate = () => {
    const today = new Date();
    const dStr = `${String(today.getDate()).padStart(2, '0')}.${String(today.getMonth() + 1).padStart(2, '0')}.${today.getFullYear()}`;
    const rndRef = `QTN-${today.getFullYear()}-IN-${Math.floor(1000 + Math.random() * 9000)}`;

    setIsCreateMode(true);
    setEditingRecord(null);
    setFormRecord({
      'Quote Ref': rndRef,
      'Quote Date': dStr,
      'Instrument Type': '',
      Make: '',
      Model: '',
      Size: '',
      Range: '',
      Protocol: '',
      'Ex Approval': '',
      'Price INR': 0,
      'Qty': 1,
      'Upload Type': 'Commercial Quotation',
      'Buyer': '',
      'Supplier GSTIN': '',
      'Payment Terms': '',
      'Delivery Terms': '',
      'Warranty': '',
      'HSN / SAC': '',
      'Vendor discount': '',
      Technology: '',
      'Analysis Group': '',
      'Analysis Key': '',
      Remarks: '',
    });
    setIsRecordModalOpen(true);
  };

  // Save (Create or Update) Record
  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formRecord['Quote Ref']?.trim()) {
      toastError('Validation Error', 'Quote Reference is required.');
      return;
    }
    if (!formRecord['Instrument Type']?.trim()) {
      toastError('Validation Error', 'Instrument Type is required.');
      return;
    }
    if (!formRecord.Make?.trim()) {
      toastError('Validation Error', 'Manufacturer / Make is required.');
      return;
    }

    setIsSavingRecord(true);
    try {
      const payload: Partial<QuotationRecord> = {
        ...formRecord,
        'Price INR': Number(formRecord['Price INR']) || 0,
      };

      if (isCreateMode) {
        await quotationsApi.createRecord(payload);
        toastSuccess('Quotation Created', `Added quotation "${payload['Quote Ref']}" to the repository.`);
      } else {
        const targetId = editingRecord?.id || editingRecord?.['Quote Ref'] || '';
        await quotationsApi.updateRecord(targetId, payload);
        toastSuccess('Quotation Updated', `All fields updated for quotation "${payload['Quote Ref']}".`);
      }

      await queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
      setIsRecordModalOpen(false);
      setEditingRecord(null);
    } catch (err: any) {
      toastError(isCreateMode ? 'Create Failed' : 'Update Failed', err.message || 'Operation failed.');
    } finally {
      setIsSavingRecord(false);
    }
  };

  // Confirm Single Delete
  const handleConfirmDeleteSingle = async () => {
    if (!recordToDelete) return;
    setIsDeletingRecord(true);
    try {
      const targetId = recordToDelete.id || recordToDelete['Quote Ref'];
      await quotationsApi.deleteRecord(targetId);
      toastSuccess('Record Deleted', `Quotation ${recordToDelete['Quote Ref']} was deleted from the repository.`);
      await queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
      setRecordToDelete(null);
    } catch (err: any) {
      toastError('Delete Failed', err.message || 'Could not delete quotation record.');
    } finally {
      setIsDeletingRecord(false);
    }
  };

  // Confirm Bulk Delete
  const handleConfirmBulkDelete = async () => {
    const selectedRecords = selectedItemsList.length > 0
      ? selectedItemsList
      : Object.keys(rowSelection).map(idx => filteredRows[Number(idx)]).filter(Boolean);

    if (!selectedRecords.length) return;
    const ids = selectedRecords.map(r => r.id).filter((x): x is string => Boolean(x));
    const quoteRefs = selectedRecords.map(r => r['Quote Ref']).filter((x): x is string => Boolean(x));

    setIsBulkDeleting(true);
    try {
      const res = await quotationsApi.bulkDelete(ids, quoteRefs);
      toastSuccess('Bulk Delete Complete', `Deleted ${res.deletedCount || selectedRecords.length} quotation records.`);
      setRowSelection({});
      setSelectedItemMap({});
      await queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
      setIsBulkDeleteModalOpen(false);
    } catch (err: any) {
      toastError('Bulk Delete Failed', err.message || 'Could not delete selected records.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Confirm Delete All / Purge
  const handleConfirmDeleteAll = async () => {
    if (confirmDeleteText.trim().toUpperCase() !== 'DELETE ALL') {
      toastError('Confirmation Required', 'Please type DELETE ALL to proceed with repository purge.');
      return;
    }
    setIsPurgingAll(true);
    try {
      const res = await quotationsApi.deleteAll();
      toastSuccess('Repository Purged', `All ${res.purgedCount || ''} quotation records were deleted.`);
      setRowSelection({});
      setConfirmDeleteText('');
      await queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
      setIsDeleteAllModalOpen(false);
    } catch (err: any) {
      toastError('Purge Failed', err.message || 'Could not purge records.');
    } finally {
      setIsPurgingAll(false);
    }
  };

  // Confirm Reset Baseline Data
  const handleConfirmResetData = async () => {
    setIsResetting(true);
    try {
      await quotationsApi.resetData();
      toastSuccess('Data Restored', 'Baseline quotation records restored successfully.');
      setRowSelection({});
      await queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
      setIsResetModalOpen(false);
    } catch (err: any) {
      toastError('Reset Failed', err.message || 'Could not reset baseline data.');
    } finally {
      setIsResetting(false);
    }
  };

  // Vendor Badge Color Stylers
  const getMakeBadgeClass = (make: string) => {
    const m = (make || '').toLowerCase();
    if (m.includes('endress') || m.includes('e&h')) {
      return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
    }
    if (m.includes('emerson') || m.includes('rosemount') || m.includes('micro motion')) {
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    }
    if (m.includes('yokogawa')) {
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    }
    if (m.includes('gemu') || m.includes('gemü')) {
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    }
    return 'bg-violet-500/15 text-violet-300 border-violet-500/30';
  };

  // Helper to normalize strings for product matching
  const normalizeForMatch = (val: string | null | undefined) => {
    return (val || '').toLowerCase().replace(/[^a-z0-9]/g, '').trim();
  };

  // Precompute multi-vendor competing quotes for every quotation record
  const competingQuotesMap = useMemo(() => {
    const map = new Map<string, QuotationRecord[]>();

    rawRows.forEach((current) => {
      const currentVendor = (current.Vendor || current['Vendor Name'] || current.Supplier || current.Make || '').trim().toLowerCase();
      const currentModel = normalizeForMatch(current.Model);
      const currentMake = normalizeForMatch(current.Make);
      const currentType = normalizeForMatch(current['Instrument Type']);

      const competing = rawRows.filter((other) => {
        if (other.id && current.id && other.id === current.id) return true;
        if (!other.id && other === current) return true;

        // Determine if they represent the same instrument/product
        let isSameProduct = false;

        const otherModel = normalizeForMatch(other.Model);
        if (currentModel.length >= 3 && otherModel.length >= 3) {
          if (currentModel === otherModel || currentModel.includes(otherModel) || otherModel.includes(currentModel)) {
            isSameProduct = true;
          }
        }

        if (!isSameProduct) {
          const otherMake = normalizeForMatch(other.Make);
          const otherType = normalizeForMatch(other['Instrument Type']);
          if (currentMake && otherMake && currentMake === otherMake && currentType && otherType && currentType === otherType) {
            isSameProduct = true;
          }
        }

        return isSameProduct;
      });

      // Filter distinct vendors so each vendor's quote is represented
      const uniqueVendorQuotes: QuotationRecord[] = [];
      const seenVendors = new Set<string>();

      // Keep current row first
      uniqueVendorQuotes.push(current);
      seenVendors.add(currentVendor + '___' + (current['Quote Ref'] || ''));

      competing.forEach((item) => {
        const itemVendor = (item.Vendor || item['Vendor Name'] || item.Supplier || item.Make || '').trim().toLowerCase();
        const key = itemVendor + '___' + (item['Quote Ref'] || '');
        if (!seenVendors.has(key)) {
          seenVendors.add(key);
          uniqueVendorQuotes.push(item);
        }
      });

      const rowKey = current.id || current['Quote Ref'] || `${current.Make}_${current.Model}`;
      map.set(rowKey, uniqueVendorQuotes);
    });

    return map;
  }, [rawRows]);

  // Unified Procurement Database State (All Quotes, POs, and SOs mixed in one standard table)
  const [docSortBy, setDocSortBy] = useState<'date_desc' | 'date_asc' | 'val_desc' | 'val_asc' | 'items_desc' | 'num_asc'>('date_desc');
  const [docPageIndex, setDocPageIndex] = useState<number>(0);
  const [docPageSize, setDocPageSize] = useState<number>(25);
  const [jumpDocPageInput, setJumpDocPageInput] = useState<string>('');
  const [selectedItemMap, setSelectedItemMap] = useState<Record<string, boolean>>({});
  const [visibleExtraCols, setVisibleExtraCols] = useState<Record<'hsn' | 'gstin' | 'email' | 'payment' | 'delivery' | 'warranty', boolean>>(() => {
    try {
      const saved = localStorage.getItem('qin_db_extra_cols');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return { hsn: false, gstin: false, email: false, payment: false, delivery: false, warranty: false };
  });

  const toggleExtraCol = (col: 'hsn' | 'gstin' | 'email' | 'payment' | 'delivery' | 'warranty') => {
    setVisibleExtraCols(prev => {
      const next = { ...prev, [col]: !prev[col] };
      try {
        localStorage.setItem('qin_db_extra_cols', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Inline Quick-Edit State (SO # or Unit Rate)
  const [inlineEdit, setInlineEdit] = useState<{
    key: string;
    field: 'so_number' | 'Price INR';
    value: string;
    record: QuotationRecord;
  } | null>(null);
  const [isInlineSaving, setIsInlineSaving] = useState<boolean>(false);

  const handleSaveInlineEdit = async () => {
    if (!inlineEdit) return;
    setIsInlineSaving(true);
    try {
      const targetId = inlineEdit.record.id || inlineEdit.record['Quote Ref'] || '';
      const payload: Partial<QuotationRecord> =
        inlineEdit.field === 'Price INR'
          ? { 'Price INR': Number(inlineEdit.value) || 0 }
          : { so_number: inlineEdit.value.trim() || 'NA', 'SO Number': inlineEdit.value.trim() || 'NA' };
      await quotationsApi.updateRecord(targetId, payload);
      await queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
      await queryClient.invalidateQueries({ queryKey: ['quotations-search-paginated'] });
      toastSuccess('Updated', `Saved ${inlineEdit.field === 'Price INR' ? 'Unit Rate' : 'SO #'}.`);
      setInlineEdit(null);
    } catch (err: any) {
      toastError('Update Failed', err?.message || 'Could not update record.');
    } finally {
      setIsInlineSaving(false);
    }
  };

  // Reset page index when search or filters change
  useEffect(() => {
    setDocPageIndex(0);
  }, [globalFilter, selectedSo, selectedUploadType, selectedYear, selectedMake, selectedType, docSortBy]);

  // Stable Item Key Generator
  const getItemKey = useCallback((item: QuotationRecord, idx?: number) => {
    return String(item.id || `${item['Quote Ref'] || 'doc'}_${item.item_number || item['Item Number'] || idx || ''}_${item.Model || ''}`);
  }, []);

  // Summary counts by document group (used by top KPI summary cards)
  const allDocumentGroups = useMemo(() => {
    const groupsMap = new Map<string, {
      id: string;
      docType: 'PO' | 'QUOTATION';
      docNumber: string;
      status: string;
    }>();

    filteredRows.forEach((r, idx) => {
      const isPO = isRowPO(r);
      const poNum = (r.po_number || r['PO Number'] || r['PO No'] || '').trim();
      const qRef = (r['Quote Ref'] || r['Document ID'] || '').trim();
      const docType: 'PO' | 'QUOTATION' = isPO ? 'PO' : 'QUOTATION';
      const docNumber = isPO
        ? (poNum || (qRef ? `PO-${qRef}` : `PO-${idx + 1}`))
        : (qRef || (poNum ? `QTN-${poNum}` : `QTN-${idx + 1}`));
      const groupKey = `${docType}_${docNumber}`;

      if (!groupsMap.has(groupKey)) {
        const docStatus = r.po_status || (docType === 'PO' ? 'ORDERED' : 'APPROVED');
        groupsMap.set(groupKey, { id: groupKey, docType, docNumber, status: docStatus });
      }
    });

    return Array.from(groupsMap.values());
  }, [filteredRows, isRowPO]);

  const allDocGroupsCount = allDocumentGroups.length;
  const poDocGroupsCount = useMemo(() => allDocumentGroups.filter(g => g.docType === 'PO').length, [allDocumentGroups]);
  const quoteDocGroupsCount = useMemo(() => allDocumentGroups.filter(g => g.docType === 'QUOTATION').length, [allDocumentGroups]);

  // Unified Sorted Database Rows (Quotes & POs mixed together in one standard database grid)
  const sortedDatabaseRows = useMemo(() => {
    const list = [...filteredRows];
    list.sort((a, b) => {
      const rateA = cleanNumeric(a['Price INR'] ?? a['Unit Price'] ?? a['Unit Rate'] ?? 0);
      const rateB = cleanNumeric(b['Price INR'] ?? b['Unit Price'] ?? b['Unit Rate'] ?? 0);
      const qtyA = Number(a.Qty || a.quantity || 1);
      const qtyB = Number(b.Qty || b.quantity || 1);
      const totalA = Number(a['Total Price']) || (qtyA * rateA);
      const totalB = Number(b['Total Price']) || (qtyB * rateB);
      const refA = (a.po_number || a['PO Number'] || a['Quote Ref'] || '').trim();
      const refB = (b.po_number || b['PO Number'] || b['Quote Ref'] || '').trim();
      const dateA = parseDateToTimestamp(a['Quote Date'] || a.po_date || '');
      const dateB = parseDateToTimestamp(b['Quote Date'] || b.po_date || '');

      let cmp = 0;
      if (docSortBy === 'val_desc') cmp = totalB - totalA;
      else if (docSortBy === 'val_asc') cmp = totalA - totalB;
      else if (docSortBy === 'num_asc') cmp = refA.localeCompare(refB);
      else if (docSortBy === 'date_asc') cmp = dateA - dateB;
      else cmp = dateB - dateA;

      if (cmp !== 0) return cmp;
      // Keep items from the same document ordered by line item number
      const refTie = refA.localeCompare(refB);
      if (refTie !== 0) return refTie;
      return Number(a.item_number || a['Item Number'] || 0) - Number(b.item_number || b['Item Number'] || 0);
    });
    return list;
  }, [filteredRows, docSortBy, parseDateToTimestamp]);

  // Server-Side Pagination Query for PO & Quotation records
  const hasLocalOnlyFilters = Boolean(
    minPrice || maxPrice || budgetPreset !== 'all' || selectedSize || selectedRange || selectedProtocol || searchScope !== 'all'
  );
  const { data: serverPaginatedData } = useQuery({
    queryKey: [
      'quotations-search-paginated',
      docPageIndex + 1,
      docPageSize,
      globalFilter,
      selectedUploadType,
      selectedSo,
      selectedYear,
      selectedMake,
      selectedType,
      docSortBy,
    ],
    queryFn: () =>
      quotationsApi.searchPaginated({
        page: docPageIndex + 1,
        limit: docPageSize,
        q: globalFilter || undefined,
        doc_type: selectedUploadType || 'ALL',
        so: selectedSo || 'ALL',
        year: selectedYear || 'ALL',
        make: selectedMake || 'ALL',
        instrument_type: selectedType || 'ALL',
        sort_by: docSortBy,
      }),
    enabled: !hasLocalOnlyFilters,
  });

  // Paginated Database Rows (Server-paginated by default; local fallback for advanced spec/budget filters)
  const totalDatabaseCount = !hasLocalOnlyFilters && serverPaginatedData ? serverPaginatedData.total : sortedDatabaseRows.length;
  const totalDocPages = !hasLocalOnlyFilters && serverPaginatedData
    ? Math.max(1, serverPaginatedData.totalPages)
    : Math.max(1, Math.ceil(sortedDatabaseRows.length / docPageSize));
  const paginatedDatabaseRows = useMemo(() => {
    if (!hasLocalOnlyFilters && serverPaginatedData?.rows) {
      return serverPaginatedData.rows;
    }
    const start = docPageIndex * docPageSize;
    return sortedDatabaseRows.slice(start, start + docPageSize);
  }, [hasLocalOnlyFilters, serverPaginatedData, sortedDatabaseRows, docPageIndex, docPageSize]);

  // Selection Logic
  const selectedItemsList = useMemo(() => {
    const list: QuotationRecord[] = [];
    rawRows.forEach((r, idx) => {
      if (selectedItemMap[getItemKey(r, idx)]) {
        list.push(r);
      }
    });
    return list;
  }, [rawRows, selectedItemMap, getItemKey]);

  const selectedCount = selectedItemsList.length;

  const handleToggleItemSelect = (item: QuotationRecord, idx?: number) => {
    const key = getItemKey(item, idx);
    setSelectedItemMap(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const allVisibleItems = paginatedDatabaseRows;

  const isPageAllSelected = useMemo(() => {
    if (!allVisibleItems.length) return false;
    return allVisibleItems.every((it, idx) => selectedItemMap[getItemKey(it, idx)]);
  }, [allVisibleItems, selectedItemMap, getItemKey]);

  const isPageSomeSelected = useMemo(() => {
    if (!allVisibleItems.length) return false;
    return allVisibleItems.some((it, idx) => selectedItemMap[getItemKey(it, idx)]) && !isPageAllSelected;
  }, [allVisibleItems, selectedItemMap, isPageAllSelected, getItemKey]);

  const handleTogglePageSelect = () => {
    setSelectedItemMap(prev => {
      const next = { ...prev };
      allVisibleItems.forEach((it, idx) => {
        const key = getItemKey(it, idx);
        next[key] = !isPageAllSelected;
      });
      return next;
    });
  };

  // Selected Items Export Helper
  const handleExportSelectedCSV = () => {
    if (!selectedItemsList.length) {
      toastError('Export Empty', 'No items currently selected.');
      return;
    }
    exportRowsToCSV(selectedItemsList, `selected_line_items_${new Date().toISOString().slice(0, 10)}.csv`);
    toastSuccess('Export Complete', `Exported ${selectedItemsList.length} selected items to CSV.`);
  };

  // Approved Documents Count
  const approvedDocsCount = useMemo(() => {
    return allDocumentGroups.filter(g => g.status === 'APPROVED' || g.status === 'ORDERED').length;
  }, [allDocumentGroups]);

  // Table Horizontal Palm Tool / Hand Drag Panning Logic
  const tableContainerRef = React.useRef<HTMLDivElement>(null);
  const scrollCleanupRef = React.useRef<(() => void) | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const handleSlideColumns = (direction: 'left' | 'right') => {
    const el = tableContainerRef.current;
    if (!el) return;
    const distance = 420;
    el.scrollBy({
      left: direction === 'right' ? distance : -distance,
      behavior: 'smooth',
    });
  };

  // Callback ref that binds Palm (Hand) grab & drag panning directly when the table mounts in the DOM
  const setTableContainerRef = useCallback((node: HTMLDivElement | null) => {
    if (scrollCleanupRef.current) {
      scrollCleanupRef.current();
      scrollCleanupRef.current = null;
    }

    tableContainerRef.current = node;
    if (!node) return;

    const checkBounds = () => {
      setCanScrollLeft(node.scrollLeft > 10);
      setCanScrollRight(node.scrollLeft < node.scrollWidth - node.clientWidth - 10);
    };

    checkBounds();
    node.addEventListener('scroll', checkBounds, { passive: true });
    window.addEventListener('resize', checkBounds);

    // Palm (Hand) Drag / Panning: Click and drag with mouse palm to pan horizontally across columns
    let isDown = false;
    let startX = 0;
    let initialScrollLeft = 0;

    const onMouseDown = (e: MouseEvent) => {
      // Primary mouse button only
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      // Do not initiate palm drag when clicking on interactive controls (buttons, inputs, links)
      if (target.closest('button, input, select, a, [role="button"], label, svg')) return;

      isDown = true;
      startX = e.pageX - node.offsetLeft;
      initialScrollLeft = node.scrollLeft;
      node.style.cursor = 'grabbing';
      node.style.userSelect = 'none';
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - node.offsetLeft;
      const walk = (x - startX) * 1.5;
      node.scrollLeft = initialScrollLeft - walk;
      checkBounds();
    };

    const onMouseUp = () => {
      if (isDown) {
        isDown = false;
        node.style.cursor = 'grab';
        node.style.removeProperty('user-select');
      }
    };

    node.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    scrollCleanupRef.current = () => {
      node.removeEventListener('scroll', checkBounds);
      window.removeEventListener('resize', checkBounds);
      node.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  // Selected compare records
  const selectedCompareRecords = useMemo(() => {
    const selectedIndices = Object.keys(rowSelection).filter(k => rowSelection[k]);
    return selectedIndices.map(idx => filteredRows[Number(idx)]).filter(Boolean);
  }, [rowSelection, filteredRows]);

  return (
    <div className="space-y-6 text-left">
      {/* 0. Enterprise Workspace Header */}
      <div className="p-5 sm:p-6 rounded-xl glass-card border border-white/[0.09] shadow-md metallic-edge space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="primary" size="sm">
                <Database className="w-3.5 h-3.5 mr-1 text-primary" /> Procurement Repository
              </Badge>
              <span className="text-xs text-muted-foreground">•</span>
              <span className="text-xs text-muted-foreground font-medium">
                Enterprise Document Intelligence & Hierarchical Data Grid
              </span>
            </div>

            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
              Quotation & Purchase Order Management
            </h1>

            <p className="text-xs sm:text-sm text-muted-foreground max-w-3xl leading-relaxed">
              Unified procurement engine managing historical purchase orders, commercial quotations, sales orders, and itemized instrument specifications.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasCreatePerm && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={handleStartCreate}
                aria-label="Add new quotation"
              >
                Add Document
              </Button>
            )}
            {hasImportPerm && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<FileSpreadsheet className="w-4 h-4 text-emerald-400" />}
                onClick={() => setIsExcelImportModalOpen(true)}
                className="border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10"
                aria-label="Import documents from Excel"
              >
                Import Excel
              </Button>
            )}
          </div>
        </div>

        {/* 4. Compact Enterprise Dashboard Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-white/[0.07]">
          {/* 1. Total Purchase Orders */}
          <div className="px-3.5 py-2.5 rounded-xl bg-surface-elevated/70 border border-amber-500/20 text-left">
            <div className="flex items-center justify-between gap-1 text-amber-400 mb-1">
              <span className="text-xs uppercase tracking-wider font-semibold">Purchase Orders</span>
              <FileCheck className="w-3.5 h-3.5 shrink-0" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground tabular-nums">
              <CountUp value={distinctPoCount} />
            </div>
            <span className="text-xs text-muted-foreground block truncate">
              {poItemsCount} line items linked
            </span>
          </div>

          {/* 2. Total Quotations */}
          <div className="px-3.5 py-2.5 rounded-xl bg-surface-elevated/70 border border-primary/20 text-left">
            <div className="flex items-center justify-between gap-1 text-primary mb-1">
              <span className="text-xs uppercase tracking-wider font-semibold">Quotations</span>
              <Tag className="w-3.5 h-3.5 shrink-0" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground tabular-nums">
              <CountUp value={distinctQuoteCount} />
            </div>
            <span className="text-xs text-muted-foreground block truncate">
              {quoteItemsCount} commercial items
            </span>
          </div>

          {/* 3. Total Line Items */}
          <div className="px-3.5 py-2.5 rounded-xl bg-surface-elevated/70 border border-emerald-500/20 text-left">
            <div className="flex items-center justify-between gap-1 text-emerald-400 mb-1">
              <span className="text-xs uppercase tracking-wider font-semibold">Total Line Items</span>
              <Layers className="w-3.5 h-3.5 shrink-0" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground tabular-nums">
              <CountUp value={rawRows.length} />
            </div>
            <span className="text-xs text-muted-foreground block truncate">
              {filteredRows.length} active in search
            </span>
          </div>

          {/* 4. Total Purchase Order Value */}
          <div className="px-3.5 py-2.5 rounded-xl bg-surface-elevated/70 border border-amber-500/20 text-left">
            <div className="flex items-center justify-between gap-1 text-amber-400 mb-1">
              <span className="text-xs uppercase tracking-wider font-semibold">Total PO Value</span>
              <IndianRupee className="w-3.5 h-3.5 shrink-0" />
            </div>
            <div className="text-base sm:text-lg font-bold font-mono text-amber-300 tabular-nums truncate" title={formatINR(totalPoValue)}>
              {formatINR(totalPoValue)}
            </div>
            <span className="text-xs text-muted-foreground block truncate">
              Fulfilled contracts
            </span>
          </div>

          {/* 5. Total Quotation Value */}
          <div className="px-3.5 py-2.5 rounded-xl bg-surface-elevated/70 border border-primary/20 text-left">
            <div className="flex items-center justify-between gap-1 text-primary mb-1">
              <span className="text-xs uppercase tracking-wider font-semibold">Total Quote Value</span>
              <IndianRupee className="w-3.5 h-3.5 shrink-0" />
            </div>
            <div className="text-base sm:text-lg font-bold font-mono text-primary tabular-nums truncate" title={formatINR(totalQuoteValue)}>
              {formatINR(totalQuoteValue)}
            </div>
            <span className="text-xs text-muted-foreground block truncate">
              Commercial offerings
            </span>
          </div>

          {/* 6. Document Status */}
          <div className="px-3.5 py-2.5 rounded-xl bg-surface-elevated/70 border border-emerald-500/20 text-left">
            <div className="flex items-center justify-between gap-1 text-emerald-400 mb-1">
              <span className="text-xs uppercase tracking-wider font-semibold">Status Overview</span>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            </div>
            <div className="text-xl font-bold font-mono text-emerald-400 tabular-nums">
              {approvedDocsCount} Approved
            </div>
            <span className="text-xs text-muted-foreground block truncate">
              100% verified status
            </span>
          </div>
        </div>
      </div>

      {/* Quotation Expiry & Commercial Price Validity Alert Radar */}
      <ValidityRadarBanner
        summary={validitySummary}
        selectedFilter={validityFilter}
        onSelectFilter={(filter) => setValidityFilter(filter)}
        onRequestExtension={(analysis) => setSelectedValidityExtension(analysis)}
      />

      {/* 1. Frosted Glass Search & Filter Control Center */}
      <div className="glass-card rounded-xl p-5 sm:p-6 border border-white/[0.09] shadow-lg relative overflow-hidden metallic-edge">
        {/* Subtle Ambient Radial Highlight inside card */}
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-lg bg-primary/10 blur-3xl pointer-events-none" />

        <div className="space-y-4 relative z-10">
          {/* Main Search Input Bar with Integrated Scope Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 flex items-center rounded-xl bg-surface/65 border border-white/[0.12] focus-within:ring-2 focus-within:ring-primary/40 focus-within:border-primary shadow-inner">
              {/* Target Scope Dropdown */}
              <div className="relative border-r border-white/[0.08] shrink-0">
                <select
                  aria-label="Search Target Scope"
                  value={searchScope}
                  onChange={e => setSearchScope(e.target.value as any)}
                  className="bg-transparent text-xs text-muted-foreground hover:text-foreground py-3 pl-3 pr-7 focus:outline-none cursor-pointer appearance-none font-medium"
                >
                  <option value="all">All Attributes</option>
                  <option value="ref">PO & Quote Ref</option>
                  <option value="make_model">Make & Model</option>
                  <option value="spec_desc">Specs & Tag</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
              </div>

              {/* Text Input */}
              <div className="relative flex-1">
                <input
                  ref={searchInputRef}
                  aria-label="Search quotations and purchase orders"
                  type="text"
                  placeholder={
                    searchScope === 'ref'
                      ? 'Search PO number, Quote ref, SO number, doc id...'
                      : searchScope === 'make_model'
                        ? 'Search manufacturer, model code, order code...'
                        : searchScope === 'spec_desc'
                          ? 'Search instrument type, tag number, process range...'
                          : 'Search across quotes, POs, model codes, specs, or references...'
                  }
                  value={globalFilter}
                  onChange={e => setGlobalFilter(e.target.value)}
                  className="w-full bg-transparent pl-9 pr-14 py-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                />
                <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />
                {globalFilter ? (
                  <button
                    onClick={() => setGlobalFilter('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 transition-colors motion-reduce:transition-none cursor-pointer"
                    title="Clear search query"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-lg bg-surface-muted/80 text-xs font-mono border border-border text-muted-foreground/75">
                    Ctrl K
                  </kbd>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant={isFiltersOpen ? 'primary' : 'outline'}
                size="md"
                leftIcon={<Filter className="w-4 h-4" />}
                onClick={() => setIsFiltersOpen(prev => !prev)}
                className="transition-colors motion-reduce:transition-none"
              >
                <span>Filters</span>
                {activeFiltersCount > 0 && (
                  <span className="ml-1.5 px-2 py-0.5 rounded-lg bg-surface-muted text-foreground border border-border text-xs font-semibold">
                    {activeFiltersCount}
                  </span>
                )}
              </Button>

              <Button
                variant="outline"
                size="md"
                leftIcon={<Bookmark className="w-4 h-4 text-primary" />}
                onClick={() => setIsSaveModalOpen(true)}
              >
                Save
              </Button>

              {hasCreatePerm && (
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={<Plus className="w-4 h-4" />}
                  onClick={handleStartCreate}
                  className="glow-pill shadow-md"
                >
                  Add Quote
                </Button>
              )}

              {activeFiltersCount > 0 && (
                <Button variant="ghost" size="md" onClick={handleResetFilters} leftIcon={<RotateCcw className="w-3.5 h-3.5" />}>
                  Reset
                </Button>
              )}
            </div>
          </div>

          {/* Document Upload Type & Year Tabs Selector */}
          <div className="flex items-center gap-2 border-b border-white/[0.08] pb-3 text-xs overflow-x-auto no-scrollbar flex-wrap">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-primary" /> Document:
            </span>
            <button
              type="button"
              onClick={() => setSelectedUploadType('')}
              className={`px-3 py-1.5 rounded-xl font-semibold transition-colors motion-reduce:transition-none duration-150 flex items-center gap-1.5 cursor-pointer shrink-0 ${selectedUploadType === ''
                ? 'bg-primary text-white shadow-md shadow-primary/25 border border-primary/50'
                : 'bg-surface/60 hover:bg-surface border border-white/[0.08] text-muted-foreground hover:text-foreground'
                }`}
            >
              <span>All Line Items</span>
              <span className="px-1.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-white/20 tabular-nums">
                {rawRows.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedUploadType(prev => (prev === 'Purchase Order' ? '' : 'Purchase Order'))}
              className={`px-3 py-1.5 rounded-xl font-semibold transition-colors motion-reduce:transition-none duration-150 flex items-center gap-1.5 cursor-pointer shrink-0 ${selectedUploadType === 'Purchase Order'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/25 border border-emerald-400'
                : 'bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300'
                }`}
            >
              <FileCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Purchase Orders</span>
              <span className="px-1.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-emerald-500/30 text-emerald-100 tabular-nums">
                {poItemsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedUploadType(prev => (prev === 'Commercial Quotation' ? '' : 'Commercial Quotation'))}
              className={`px-3 py-1.5 rounded-xl font-semibold transition-colors motion-reduce:transition-none duration-150 flex items-center gap-1.5 cursor-pointer shrink-0 ${selectedUploadType === 'Commercial Quotation'
                ? 'bg-violet-600 text-white shadow-md shadow-violet-500/25 border border-violet-400'
                : 'bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/20 text-violet-300'
                }`}
            >
              <Tag className="w-3.5 h-3.5 text-violet-400" />
              <span>Commercial Quotations</span>
              <span className="px-1.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-violet-500/30 text-violet-100 tabular-nums">
                {quoteItemsCount}
              </span>
            </button>

            {/* Year Horizon Selector */}
            {availableYears.length > 0 && (
              <>
                <span className="text-white/[0.1] hidden sm:inline">|</span>
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-primary" /> Year:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedYear('')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors motion-reduce:transition-none cursor-pointer shrink-0 ${selectedYear === ''
                    ? 'bg-primary/20 text-primary border border-primary/40 font-semibold'
                    : 'bg-surface/50 hover:bg-surface border border-white/[0.08] text-muted-foreground hover:text-foreground'
                  }`}
                >
                  All Years
                </button>
                {availableYears.map(yr => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(prev => (prev === yr ? '' : yr))}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors motion-reduce:transition-none cursor-pointer shrink-0 font-mono ${selectedYear === yr
                      ? 'bg-primary text-white border border-primary font-bold'
                      : 'bg-surface/50 hover:bg-surface border border-white/[0.08] text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </>
            )}
          </div>

          {/* Quick Filter Strip: Top Makes & Equipment Categories */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs no-scrollbar flex-wrap">
            {topMakes.length > 0 && (
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-semibold text-muted-foreground/80 uppercase tracking-wider mr-1 flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-secondary" /> Top Makes:
                </span>
                {topMakes.map(({ make, count }) => {
                  const isActive = selectedMake === make;
                  return (
                    <button
                      key={make}
                      type="button"
                      onClick={() => setSelectedMake(prev => (prev === make ? '' : make))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors motion-reduce:transition-none duration-150 shrink-0 cursor-pointer flex items-center gap-1.5 border ${
                        isActive
                          ? 'bg-secondary text-white border-secondary shadow-xs font-semibold'
                          : 'bg-surface/60 hover:bg-surface border-white/[0.08] text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <span>{make}</span>
                      <span className="font-mono text-xs opacity-75 tabular-nums">({count})</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-semibold text-muted-foreground/80 uppercase tracking-wider mr-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-primary" /> Quick:
              </span>
              {QUICK_CATEGORIES.map(cat => {
                const isActive =
                  (!cat.type && !cat.make && !selectedType && !selectedMake) ||
                  (cat.type && selectedType === cat.type) ||
                  (cat.make && selectedMake === cat.make);

                return (
                  <button
                    key={cat.label}
                    type="button"
                    onClick={() => {
                      if (cat.type) {
                        setSelectedType(prev => (prev === cat.type ? '' : cat.type));
                      } else if (cat.make) {
                        setSelectedMake(prev => (prev === cat.make ? '' : cat.make));
                      } else {
                        setSelectedType('');
                        setSelectedMake('');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors motion-reduce:transition-none duration-150 shrink-0 cursor-pointer ${isActive
                      ? 'bg-primary text-white shadow-md shadow-primary/25 border border-primary/50'
                      : 'bg-surface/60 hover:bg-surface border border-white/[0.08] text-muted-foreground hover:text-foreground'
                      }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Active Project & Sales Order (SO) Pills */}
          {(uniqueSos.length > 0 || project?.projectName || project?.soNumber) && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
              {(project?.projectName || project?.soNumber) && (
                <button
                  type="button"
                  onClick={() => setMyProjectOnly(prev => !prev)}
                  className={cn(
                    "px-3 py-1 rounded-lg text-xs font-semibold transition-colors motion-reduce:transition-none shrink-0 cursor-pointer flex items-center gap-1.5 border",
                    myProjectOnly
                      ? "bg-primary text-white border-primary"
                      : "bg-primary/15 text-primary border-primary/30 hover:bg-primary/25"
                  )}
                  title="Filter records linked to your active Project / SO"
                >
                  <span>My Active Project: {project.projectName}{project.soNumber ? ` (#${project.soNumber})` : ''}</span>
                </button>
              )}
              {uniqueSos.length > 0 && (
                <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1">
                  <Package className="w-3 h-3 text-amber-400" /> Sales Order:
                </span>
              )}
              {uniqueSos.map(so => {
                const isActive = selectedSo === so;
                const soCount = rawRows.filter(r => (r.so_number || r['SO Number'] || r['SO No']) === so).length;
                return (
                  <button
                    key={so}
                    type="button"
                    onClick={() => setSelectedSo(prev => (prev === so ? '' : so))}
                    className={cn(
                      "px-3 py-1 rounded-lg text-xs font-bold transition-colors motion-reduce:transition-none duration-150 shrink-0 cursor-pointer flex items-center gap-1.5 border shadow-xs",
                      isActive
                        ? "bg-amber-500 text-slate-950 border-amber-400 shadow-amber-500/25 font-bold"
                        : "bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25"
                    )}
                    title={`Click to filter all ${soCount} related instruments for Sales Order #${so}`}
                  >
                    <Package className="w-3 h-3 text-amber-400" />
                    <span>SO: #{so}</span>
                    <span className={cn(
                      "px-1.5 py-0.2 rounded-lg text-xs",
                      isActive ? "bg-amber-950/40 text-amber-950 font-bold" : "bg-amber-950/40 text-amber-200"
                    )}>
                      {soCount}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Collapsible Advanced Filters Matrix */}
          {isFiltersOpen && (
            <div className="pt-4 border-t border-white/[0.08] space-y-3.5 animate-in fade-in duration-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                {/* 1. Type */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <Tag className="w-3 h-3 text-primary" /> Instrument Type
                  </label>
                  <Select aria-label="Filter option" value={selectedType}
                    onChange={e => {
                      setSelectedType(e.target.value);
                      setSelectedSize('');
                      setSelectedRange('');
                    }}
                    className="bg-surface/75 border-white/[0.1] text-xs py-2"
                  >
                    <option value="">All Types ({uniqueTypes.length})</option>
                    {uniqueTypes.map(t => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* 2. Make */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-secondary" /> Manufacturer
                  </label>
                  <Select aria-label="Filter option" value={selectedMake}
                    onChange={e => {
                      setSelectedMake(e.target.value);
                      setSelectedSize('');
                      setSelectedRange('');
                    }}
                    className="bg-surface/75 border-white/[0.1] text-xs py-2"
                  >
                    <option value="">All Makes ({uniqueMakes.length})</option>
                    {uniqueMakes.map(m => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* 3. Nominal Size */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-emerald-400" /> Nominal Size
                  </label>
                  <Select aria-label="Filter option" value={selectedSize}
                    onChange={e => {
                      setSelectedSize(e.target.value);
                      setSelectedRange('');
                    }}
                    className="bg-surface/75 border-white/[0.1] text-xs py-2"
                  >
                    <option value="">All Sizes ({uniqueSizes.length})</option>
                    {uniqueSizes.map(s => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* 4. Process Range */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <Layers className="w-3 h-3 text-amber-400" /> Process Range
                  </label>
                  <Select aria-label="Filter option" value={selectedRange}
                    onChange={e => setSelectedRange(e.target.value)}
                    className="bg-surface/75 border-white/[0.1] text-xs py-2"
                  >
                    <option value="">All Ranges ({uniqueRanges.length})</option>
                    {uniqueRanges.map(r => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* 5. Output Protocol */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <Radio className="w-3 h-3 text-violet-400" /> Protocol
                  </label>
                  <Select aria-label="Filter option" value={selectedProtocol}
                    onChange={e => setSelectedProtocol(e.target.value)}
                    className="bg-surface/75 border-white/[0.1] text-xs py-2"
                  >
                    <option value="">All Protocols ({uniqueProtocols.length})</option>
                    {uniqueProtocols.map(p => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* 6. Sales Order (SO No) */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1">
                    <Package className="w-3 h-3 text-amber-400" /> Sales Order (SO)
                  </label>
                  <Select aria-label="Filter option" value={selectedSo}
                    onChange={e => setSelectedSo(e.target.value)}
                    className="bg-surface/75 border-white/[0.1] text-xs py-2 font-medium"
                  >
                    <option value="">All SOs ({uniqueSos.length})</option>
                    {uniqueSos.map(so => {
                      const count = rawRows.filter(r => (r.so_number || r['SO Number'] || r['SO No']) === so).length;
                      return (
                        <option key={so} value={so}>
                          SO #{so} ({count} items)
                        </option>
                      );
                    })}
                  </Select>
                </div>
              </div>

              {/* Price Range & Quick Budget Pills */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1 mr-1">
                    <IndianRupee className="w-3 h-3 text-emerald-400" /> Budget:
                  </span>
                  {[
                    { id: 'all', label: 'All Budgets' },
                    { id: 'under-1l', label: '< ₹1,00,000' },
                    { id: '1l-3l', label: '₹1L – ₹3L' },
                    { id: '3l-6l', label: '₹3L – ₹6L' },
                    { id: 'above-6l', label: '> ₹6,00,000' },
                  ].map(b => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleBudgetPreset(b.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors motion-reduce:transition-none cursor-pointer ${budgetPreset === b.id
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-surface/50 hover:bg-surface border border-white/[0.08] text-muted-foreground'
                        }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>

                {/* Custom Min / Max Inputs */}
                <div className="flex items-center gap-2">
                  <div className="relative w-28">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">₹</span>
                    <input type="number" placeholder="Min" aria-label="Minimum price"
                      value={minPrice}
                      onChange={e => {
                        setMinPrice(e.target.value);
                        setBudgetPreset('custom');
                      }}
                      className="w-full rounded-lg bg-surface/75 border border-white/[0.1] pl-6 pr-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <span className="text-muted-foreground text-xs">–</span>
                  <div className="relative w-28">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">₹</span>
                    <input type="number" placeholder="Max" aria-label="Maximum price"
                      value={maxPrice}
                      onChange={e => {
                        setMaxPrice(e.target.value);
                        setBudgetPreset('custom');
                      }}
                      className="w-full rounded-lg bg-surface/75 border border-white/[0.1] pl-6 pr-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Active Filters Summary Pills */}
          {activeFiltersCount > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-white/[0.06] text-xs">
              <span className="text-xs font-semibold text-muted-foreground mr-1">Active Filters:</span>

              {searchScope !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-primary/15 border border-primary/30 text-primary text-xs font-medium">
                  Scope: {searchScope === 'ref' ? 'PO & Quote Ref' : searchScope === 'make_model' ? 'Make & Model' : 'Specs & Tag'}
                  <button onClick={() => setSearchScope('all')} className="hover:text-white cursor-pointer" aria-label="Reset scope">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedYear && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-sky-500/20 border border-sky-500/30 text-sky-300 text-xs font-semibold">
                  Year: {selectedYear}
                  <button onClick={() => setSelectedYear('')} className="hover:text-white cursor-pointer" aria-label="Remove year filter">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedUploadType && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                  Upload: {selectedUploadType}
                  <button onClick={() => setSelectedUploadType('')} className="hover:text-white cursor-pointer" aria-label="Remove upload type filter">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedType && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-primary/15 border border-primary/30 text-primary text-xs font-medium">
                  Type: {selectedType}
                  <button onClick={() => setSelectedType('')} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedMake && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-secondary/15 border border-secondary/30 text-secondary text-xs font-medium">
                  Make: {selectedMake}
                  <button onClick={() => setSelectedMake('')} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedSize && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
                  Size: {selectedSize}
                  <button onClick={() => setSelectedSize('')} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedRange && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium">
                  Range: {selectedRange}
                  <button onClick={() => setSelectedRange('')} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedProtocol && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-medium">
                  Protocol: {selectedProtocol}
                  <button onClick={() => setSelectedProtocol('')} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedSo && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/35 text-amber-300 text-xs font-semibold">
                  SO: #{selectedSo}
                  <button onClick={() => setSelectedSo('')} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {(minPrice || maxPrice) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
                  Price: {minPrice ? formatINR(Number(minPrice)) : '₹0'} – {maxPrice ? formatINR(Number(maxPrice)) : 'Max'}
                  <button
                    onClick={() => {
                      setMinPrice('');
                      setMaxPrice('');
                      setBudgetPreset('all');
                    }}
                    className="hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {globalFilter && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-surface-elevated border border-border text-foreground text-xs font-medium">
                  Keyword: "{globalFilter}"
                  <button onClick={() => setGlobalFilter('')} className="hover:text-primary">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              <button
                onClick={handleResetFilters}
                className="text-xs text-muted-foreground hover:text-danger ml-auto underline cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Sales Order Filter Active Banner */}
      {selectedSo && (
        <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-500/20 via-surface-elevated to-surface-elevated border border-amber-500/40 text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg shadow-amber-500/10 ">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/30 text-amber-300 flex justify-center items-center shrink-0 border border-amber-500/50">
              <Package className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="font-bold text-sm text-amber-100 flex items-center gap-2">
                <span>Sales Order Filtering Active:</span>
                <span className="font-mono px-2.5 py-0.5 rounded-lg bg-amber-500/30 text-amber-300 font-bold border border-amber-500/50">
                  SO #{selectedSo}
                </span>
              </div>
              <p className="text-xs text-amber-300/80 mt-0.5">
                Displaying all {filteredRows.length} related instruments and equipment items configured under this Sales Order.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedSo('')}
            className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-bold transition-colors motion-reduce:transition-none cursor-pointer flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear SO Filter</span>
          </button>
        </div>
      )}

      {/* 5. Unified Database Toolbar & Bulk Actions */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-0.5">
          {/* Unified Mixed Database Header Strip (Quotes + POs + SOs together) */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-elevated/80 border border-white/[0.08] text-xs">
              <Layers className="w-3.5 h-3.5 text-primary" />
              <span className="font-semibold text-foreground">Unified Procurement Database</span>
              <span className="font-mono text-xs px-2 py-0.5 rounded-lg bg-primary/15 text-primary border border-primary/25 font-bold tabular-nums">
                {totalDatabaseCount.toLocaleString()} Records
              </span>
            </div>
            <span className="text-xs text-muted-foreground font-mono tabular-nums">
              {allDocGroupsCount.toLocaleString()} Documents ({poDocGroupsCount.toLocaleString()} POs · {quoteDocGroupsCount.toLocaleString()} Quotes)
            </span>
          </div>

          {/* Operational Toolbar */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Horizontal Palm Scroll / Column Slide Controls */}
            <div className="flex items-center border border-white/[0.08] rounded-xl overflow-hidden bg-surface-elevated/70 text-xs">
              <button
                type="button"
                onClick={() => handleSlideColumns('left')}
                disabled={!canScrollLeft}
                className="px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-surface disabled:opacity-35 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none cursor-pointer flex items-center"
                aria-label="Scroll table columns left"
                title="Scroll columns left (or drag table with mouse)"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-4 bg-white/[0.08]" />
              <button
                type="button"
                onClick={() => handleSlideColumns('right')}
                disabled={!canScrollRight}
                className="px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-surface disabled:opacity-35 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none cursor-pointer flex items-center"
                aria-label="Scroll table columns right"
                title="Scroll columns right (or drag table with mouse)"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Column Chooser Dropdown */}
            <div className="relative">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" />}
                onClick={() => setIsColumnMenuOpen(p => !p)}
                aria-label="Choose visible database columns"
              >
                Columns
              </Button>
              {isColumnMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl bg-surface-elevated border border-white/[0.1] shadow-lg p-2 z-40 text-xs space-y-1">
                  <div className="font-semibold text-muted-foreground px-2 py-1 border-b border-border/60 uppercase tracking-wider text-xs">
                    Extra Columns
                  </div>
                  {(
                    [
                      ['hsn', 'HSN / SAC'],
                      ['gstin', 'Supplier GSTIN'],
                      ['email', 'Contact Email'],
                      ['payment', 'Payment Terms'],
                      ['delivery', 'Delivery Terms'],
                      ['warranty', 'Warranty'],
                    ] as const
                  ).map(([colKey, colLabel]) => (
                    <label
                      key={colKey}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-surface cursor-pointer text-foreground"
                    >
                      <input
                        type="checkbox"
                        aria-label={`Toggle ${colLabel} column`}
                        checked={visibleExtraCols[colKey]}
                        onChange={() => toggleExtraCol(colKey)}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      <span>{colLabel}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-1.5 bg-surface-elevated/70 border border-white/[0.08] rounded-xl px-2.5 py-1 text-xs">
              <SlidersHorizontal className="w-3 h-3 text-muted-foreground" />
              <select
                aria-label="Sort database records"
                value={docSortBy}
                onChange={e => setDocSortBy(e.target.value as any)}
                className="bg-transparent text-muted-foreground hover:text-foreground font-medium focus:outline-none cursor-pointer"
              >
                <option value="date_desc">Date: Newest First</option>
                <option value="date_asc">Date: Oldest First</option>
                <option value="val_desc">Value: Highest First</option>
                <option value="val_asc">Value: Lowest First</option>
                <option value="num_asc">Document Ref #</option>
              </select>
            </div>

            {(hasCreatePerm || hasEditPerm) && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={handleStartCreate}
                aria-label="Add new database record"
              >
                Add Record
              </Button>
            )}

            {/* Export CSV */}
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5 text-primary" />}
              onClick={handleExportCSV}
              aria-label="Export all filtered items to CSV"
              title={`Export all ${filteredRows.length} filtered line items to CSV`}
            >
              Export CSV
            </Button>

            {/* Admin Operations Dropdown */}
            {isAdmin && (
              <div className="relative">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                  onClick={() => setIsAdminMenuOpen(p => !p)}
                  aria-label="Open admin tools menu"
                >
                  Admin Tools
                </Button>

                {isAdminMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl bg-surface-elevated border border-white/[0.1] shadow-lg p-1.5 z-40 text-xs space-y-1 animate-in fade-in zoom-in-95">
                    <div className="font-semibold text-foreground px-2.5 py-1 border-b border-border/60 text-xs text-muted-foreground uppercase tracking-wider">
                      Repository Admin
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAdminMenuOpen(false);
                        setIsExcelImportModalOpen(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-emerald-400 hover:bg-emerald-500/15 flex items-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer"
                      aria-label="Import from Excel or CSV"
                    >
                      <FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span>Import from Excel / CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAdminMenuOpen(false);
                        setIsDeleteAllModalOpen(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-rose-400 hover:bg-rose-500/15 flex items-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer"
                      aria-label="Delete all quotes"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>Delete All Quotes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAdminMenuOpen(false);
                        setIsResetModalOpen(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface flex items-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer"
                      aria-label="Restore baseline seeds"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0 text-primary" />
                      <span>Restore Baseline Seeds</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bulk Selection Action Bar */}
        {selectedCount > 0 && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-surface-elevated border border-primary/30 shadow-md animate-in fade-in flex-wrap">
            <div className="flex items-center gap-2 text-xs">
              <CheckSquare className="w-4 h-4 text-primary" />
              <span className="font-semibold text-foreground font-mono tabular-nums">
                {selectedCount} item{selectedCount === 1 ? '' : 's'} selected
              </span>
              <span className="text-muted-foreground">across visible documents</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => {
                  selectedItemsList.forEach(it => addItem(it, 'quotation'));
                  toastSuccess('Bulk Add Complete', `Added ${selectedCount} items to selection cart.`);
                  setSelectedItemMap({});
                }}
                aria-label="Add selected items to cart"
              >
                Add to Cart ({selectedCount})
              </Button>
              {selectedCount >= 2 && (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Scale className="w-3.5 h-3.5 text-primary" />}
                  onClick={() => {
                    setCustomCompareRecords(selectedItemsList);
                    setIsCompareModalOpen(true);
                  }}
                  aria-label="Compare selected items"
                >
                  Compare ({selectedCount})
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Download className="w-3.5 h-3.5 text-muted-foreground" />}
                onClick={handleExportSelectedCSV}
                aria-label="Export selected to CSV"
              >
                Export Selected
              </Button>
              {hasDeletePerm && (
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() => setIsBulkDeleteModalOpen(true)}
                  aria-label="Delete selected items"
                >
                  Delete Selected
                </Button>
              )}
              <button
                type="button"
                onClick={() => setSelectedItemMap({})}
                className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer ml-2"
                aria-label="Clear selection"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 6. Unified Standard Procurement Database Table (Quotes, POs & SOs mixed in one table) */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="rounded-xl border border-white/[0.09] bg-surface/95 overflow-hidden">
            <div className="bg-surface-elevated border-b border-white/[0.08] px-4 py-3 flex items-center justify-between">
              <div className="h-3.5 w-48 rounded-lg bg-white/[0.06] skeleton-shimmer motion-reduce:animate-none" />
              <div className="h-3.5 w-28 rounded-lg bg-white/[0.06] skeleton-shimmer motion-reduce:animate-none" />
            </div>
            <div className="divide-y divide-white/[0.04]">
              {Array.from({ length: 8 }).map((_, sIdx) => (
                <div key={sIdx} className="px-4 py-3 grid grid-cols-12 gap-3 items-center">
                  <div className="col-span-1 h-4 rounded-lg bg-white/[0.05] skeleton-shimmer motion-reduce:animate-none" />
                  <div className="col-span-2 h-4 rounded-lg bg-white/[0.06] skeleton-shimmer motion-reduce:animate-none" />
                  <div className="col-span-2 h-4 rounded-lg bg-white/[0.05] skeleton-shimmer motion-reduce:animate-none" />
                  <div className="col-span-3 h-4 rounded-lg bg-white/[0.06] skeleton-shimmer motion-reduce:animate-none" />
                  <div className="col-span-2 h-4 rounded-lg bg-white/[0.05] skeleton-shimmer motion-reduce:animate-none" />
                  <div className="col-span-2 h-4 rounded-lg bg-white/[0.06] skeleton-shimmer motion-reduce:animate-none" />
                </div>
              ))}
            </div>
          </div>
        ) : totalDatabaseCount === 0 ? (
          <div className="p-12 rounded-xl border border-white/[0.09] bg-surface-elevated/40 text-left space-y-4">
            <div className="w-11 h-11 rounded-xl bg-surface-muted flex justify-center items-center text-muted-foreground border border-border">
              <SearchIcon className="w-5 h-5 text-primary" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-foreground">No matching procurement records found</p>
              <p className="text-xs text-muted-foreground max-w-lg leading-relaxed">
                No Purchase Orders or Quotations matched your current filter combinations. Try clearing active filters or searching across another model code or document reference.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={handleResetFilters} aria-label="Reset all filters">
              Reset All Filters
            </Button>
          </div>
        ) : (
          <div className="relative rounded-xl border border-white/[0.09] bg-surface/95 overflow-hidden shadow-sm">
            {canScrollLeft && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-4 z-20 border-l-2 border-primary/50 bg-black/20"
              />
            )}
            {canScrollRight && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-4 z-20 border-r-2 border-primary/50 bg-black/20"
              />
            )}
            <div
              ref={setTableContainerRef}
              tabIndex={0}
              aria-label="Procurement database table. Use Up and Down arrows to select rows and Enter to inspect."
              onKeyDown={e => {
                if (!paginatedDatabaseRows.length) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setFocusedRowIdx(i => Math.min(paginatedDatabaseRows.length - 1, i + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setFocusedRowIdx(i => Math.max(0, i - 1));
                } else if (e.key === 'Enter' && focusedRowIdx >= 0 && paginatedDatabaseRows[focusedRowIdx]) {
                  e.preventDefault();
                  setSelectedRecord(paginatedDatabaseRows[focusedRowIdx]);
                }
              }}
              className="overflow-x-auto cursor-grab focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <table className="w-full text-left border-collapse min-w-[1180px]">
                <thead className="bg-surface-elevated border-b border-white/[0.08] text-xs font-semibold text-muted-foreground uppercase tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="py-2 px-2 w-12 text-left">
                      <button
                        type="button"
                        onClick={handleTogglePageSelect}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-primary transition-colors motion-reduce:transition-none cursor-pointer"
                        aria-label={isPageAllSelected ? 'Deselect all rows on page' : 'Select all rows on page'}
                        title={isPageAllSelected ? 'Deselect page' : 'Select page'}
                      >
                        {isPageAllSelected ? (
                          <CheckSquare className="w-4 h-4 text-primary" />
                        ) : isPageSomeSelected ? (
                          <div className="w-4 h-4 rounded-lg border border-primary/50 bg-primary/20 flex items-center justify-center">
                            <div className="w-2 h-0.5 bg-primary" />
                          </div>
                        ) : (
                          <Square className="w-4 h-4 text-muted-foreground/60" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3 w-20">Type</th>
                    <th className="py-3 px-3 w-40">Doc / Ref #</th>
                    <th className="py-3 px-3 w-24">SO #</th>
                    <th className="py-3 px-3 w-28">Date</th>
                    <th className="py-3 px-3 w-40">Vendor</th>
                    <th className="py-3 px-3 w-16 text-left">Item</th>
                    <th className="py-3 px-4">Instrument / Description</th>
                    <th className="py-3 px-3 w-32">Make</th>
                    <th className="py-3 px-3 w-40">Model / Code</th>
                    <th className="py-3 px-3 w-16 text-right">Qty</th>
                    <th className="py-3 px-3 w-32 text-right">Unit Rate</th>
                    <th className="py-3 px-3 w-32 text-right">Total</th>
                    {visibleExtraCols.hsn && <th className="py-3 px-3 w-28">HSN / SAC</th>}
                    {visibleExtraCols.gstin && <th className="py-3 px-3 w-36">Supplier GSTIN</th>}
                    {visibleExtraCols.email && <th className="py-3 px-3 w-44">Contact Email</th>}
                    {visibleExtraCols.payment && <th className="py-3 px-3 w-40">Payment Terms</th>}
                    {visibleExtraCols.delivery && <th className="py-3 px-3 w-40">Delivery Terms</th>}
                    {visibleExtraCols.warranty && <th className="py-3 px-3 w-28">Warranty</th>}
                    <th className="py-3 px-3 w-32 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04] text-xs">
                  {paginatedDatabaseRows.map((item, itemIdx) => {
                    const itemKey = getItemKey(item, itemIdx);
                    const isItemSelected = Boolean(selectedItemMap[itemKey]);
                    const isPO = isRowPO(item);
                    const poNum = (item.po_number || item['PO Number'] || item['PO No'] || '').trim();
                    const qRef = (item['Quote Ref'] || item['Document ID'] || '').trim();
                    const docNumber = isPO ? (poNum || qRef || '—') : (qRef || poNum || '—');
                    const rawSo = (item.so_number || item['SO Number'] || item['SO No'] || '').trim();
                    const soNum = rawSo && rawSo.toUpperCase() !== 'NA' ? rawSo : '';
                    const docDate = item['Quote Date'] || item.po_date || '';
                    const vendorName = item.Vendor || item['Vendor Name'] || item.Supplier || item.Make || '—';
                    const itemNum = item.item_number || item['Item Number'] || 1;

                    const rawPrice = item['Price INR'] ?? item['Unit Price'] ?? item['Unit Rate'] ?? 0;
                    const rate = cleanNumeric(rawPrice);
                    const qty = Number(item.Qty || item.quantity || 1);
                    const lineTotal = Number(item['Total Price']) || (qty * rate);

                    const rowKey = item.id || item['Quote Ref'] || `${item.Make}_${item.Model}`;
                    const competingList = competingQuotesMap.get(rowKey) || [];
                    const anomalyAnalysis = analyzePriceAnomaly(
                      rate,
                      item['Instrument Type'] || '',
                      item.Make,
                      priceBenchmarks
                    );
                    const tagNum = item.Tag || item.tags || item.tag_number;

                    return (
                      <tr
                        key={itemKey}
                        onClick={() => setFocusedRowIdx(itemIdx)}
                        className={cn(
                          "hover:bg-primary/[0.05] transition-colors motion-reduce:transition-none duration-150 group animate-row-enter motion-reduce:animate-none",
                          isItemSelected && "bg-primary/[0.08]",
                          focusedRowIdx === itemIdx && "bg-primary/[0.07] ring-1 ring-inset ring-primary/50",
                          justAddedKey === itemKey && "bg-emerald-500/15"
                        )}
                      >
                        {/* Checkbox */}
                        <td className="py-2.5 px-3 align-middle">
                          <button
                            type="button"
                            onClick={() => handleToggleItemSelect(item, itemIdx)}
                            className="p-1 text-muted-foreground hover:text-primary transition-colors motion-reduce:transition-none cursor-pointer"
                            aria-label={`Select item #${itemNum} from ${docNumber}`}
                          >
                            {isItemSelected ? (
                              <CheckSquare className="w-4 h-4 text-primary" />
                            ) : (
                              <Square className="w-4 h-4 text-muted-foreground/60" />
                            )}
                          </button>
                        </td>

                        {/* Type (PO / Quote) */}
                        <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                          {isPO ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                              <span>PO</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs font-semibold bg-primary/15 text-primary border border-primary/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                              <span>Quote</span>
                            </span>
                          )}
                        </td>

                        {/* Doc / Ref # */}
                        <td className="py-2.5 px-3 align-middle">
                          <div className="flex items-center gap-1 group/docref max-w-[155px]">
                            <span className="font-mono text-xs font-semibold text-foreground truncate" title={docNumber}>
                              {docNumber}
                            </span>
                            {docNumber !== '—' && (
                              <button
                                type="button"
                                onClick={(e) => handleCopyRef(docNumber, isPO ? 'PO Number' : 'Quote Ref', e, `doc_${itemKey}`)}
                                className={cn(
                                  "p-0.5 rounded-lg hover:bg-surface transition-opacity motion-reduce:transition-none cursor-pointer shrink-0",
                                  copiedKey === `doc_${itemKey}`
                                    ? "opacity-100 text-emerald-400"
                                    : "opacity-0 group-hover/docref:opacity-100 text-muted-foreground hover:text-foreground"
                                )}
                                aria-label="Copy document reference"
                                title="Copy document reference"
                              >
                                {copiedKey === `doc_${itemKey}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              </button>
                            )}
                          </div>
                        </td>

                        {/* SO # (Inline Quick-Edit) */}
                        <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                          {inlineEdit?.key === itemKey && inlineEdit.field === 'so_number' ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                aria-label="Edit SO number"
                                autoFocus
                                value={inlineEdit.value}
                                onChange={e => setInlineEdit(prev => (prev ? { ...prev, value: e.target.value } : null))}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') void handleSaveInlineEdit();
                                  if (e.key === 'Escape') setInlineEdit(null);
                                }}
                                disabled={isInlineSaving}
                                className="w-20 px-1.5 py-0.5 rounded-lg bg-surface-elevated border border-primary text-xs font-mono text-foreground focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveInlineEdit()}
                                disabled={isInlineSaving}
                                className="text-emerald-400 hover:text-emerald-300 text-xs font-bold cursor-pointer"
                                title="Save SO #"
                              >
                                ✓
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 group/so">
                              {soNum ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedSo(soNum);
                                  }}
                                  className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-mono font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors motion-reduce:transition-none cursor-pointer"
                                  title={`Filter by SO #${soNum}`}
                                >
                                  {soNum}
                                </button>
                              ) : (
                                <span className="font-mono text-xs text-muted-foreground/60">NA</span>
                              )}
                              {hasEditPerm && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInlineEdit({ key: itemKey, field: 'so_number', value: soNum || '', record: item });
                                  }}
                                  className="opacity-0 group-hover/so:opacity-100 p-0.5 rounded-lg text-muted-foreground hover:text-foreground transition-opacity motion-reduce:transition-none cursor-pointer"
                                  aria-label="Quick edit SO number"
                                  title="Quick edit SO #"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Date */}
                        <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {docDate ? formatDate(docDate) : '—'}
                          </span>
                        </td>

                        {/* Vendor */}
                        <td className="py-2.5 px-3 align-middle">
                          <span className="text-xs font-medium text-foreground/90 truncate block max-w-[155px]" title={vendorName}>
                            {vendorName}
                          </span>
                        </td>

                        {/* Item # */}
                        <td className="py-2.5 px-3 align-middle text-left">
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            #{itemNum}
                          </span>
                        </td>

                        {/* Instrument / Description */}
                        <td className="py-2.5 px-4 align-middle">
                          <div className="space-y-0.5 max-w-[260px]">
                            <span
                              className="font-semibold text-foreground text-xs block leading-snug truncate"
                              title={item['Instrument Type']}
                            >
                              {item['Instrument Type'] || 'Instrumentation Item'}
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap text-xs text-muted-foreground">
                              {tagNum && (
                                <span className="font-mono text-xs px-1.5 py-0.2 rounded-lg bg-surface-elevated border border-white/[0.08] text-muted-foreground">
                                  Tag: {tagNum}
                                </span>
                              )}
                              {item.Size && (
                                <span className="font-mono text-xs text-muted-foreground/75">
                                  {item.Size}
                                </span>
                              )}
                              {competingList.length >= 2 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCustomCompareRecords(competingList);
                                    setIsCompareModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs px-1.5 py-0.2 rounded-lg font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors motion-reduce:transition-none cursor-pointer"
                                  aria-label="Compare competing vendor quotes"
                                >
                                  <Scale className="w-3 h-3 text-amber-400" />
                                  <span>{competingList.length} Quotes</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Manufacturer / Make */}
                        <td className="py-2.5 px-3 align-middle">
                          <span className={cn("px-2 py-0.5 rounded-lg text-xs font-semibold border inline-block truncate max-w-[120px]", getMakeBadgeClass(item.Make))}>
                            {item.Make || '—'}
                          </span>
                        </td>

                        {/* Model / Code */}
                        <td className="py-2.5 px-3 align-middle">
                          <div className="flex items-center gap-1 group/model max-w-[155px]">
                            <span className="font-mono text-xs text-foreground/85 truncate" title={item.Model || item.order_code}>
                              {item.Model || item.order_code || '—'}
                            </span>
                            {(item.Model || item.order_code) && (
                              <button
                                type="button"
                                onClick={(e) => handleCopyRef(item.Model || item.order_code || '', 'Model Code', e, `model_${itemKey}`)}
                                className={cn(
                                  "p-0.5 rounded-lg hover:bg-surface transition-opacity motion-reduce:transition-none cursor-pointer shrink-0",
                                  copiedKey === `model_${itemKey}`
                                    ? "opacity-100 text-emerald-400"
                                    : "opacity-0 group-hover/model:opacity-100 text-muted-foreground hover:text-foreground"
                                )}
                                aria-label="Copy model code"
                                title="Copy model code"
                              >
                                {copiedKey === `model_${itemKey}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Qty */}
                        <td className="py-2.5 px-3 text-right align-middle">
                          <span className="font-mono font-semibold text-xs text-foreground/90 tabular-nums">
                            {qty}
                          </span>
                        </td>

                        {/* Unit Rate (Inline Quick-Edit) */}
                        <td className="py-2.5 px-3 text-right align-middle">
                          {inlineEdit?.key === itemKey && inlineEdit.field === 'Price INR' ? (
                            <div className="flex items-center justify-end gap-1">
                              <input
                                type="number"
                                aria-label="Edit unit rate"
                                autoFocus
                                value={inlineEdit.value}
                                onChange={e => setInlineEdit(prev => (prev ? { ...prev, value: e.target.value } : null))}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') void handleSaveInlineEdit();
                                  if (e.key === 'Escape') setInlineEdit(null);
                                }}
                                disabled={isInlineSaving}
                                className="w-24 px-1.5 py-0.5 rounded-lg bg-surface-elevated border border-primary text-xs font-mono text-right text-foreground focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveInlineEdit()}
                                disabled={isInlineSaving}
                                className="text-emerald-400 hover:text-emerald-300 text-xs font-bold cursor-pointer"
                                title="Save Unit Rate"
                              >
                                ✓
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-0.5 group/rate">
                              <div className="flex items-center justify-end gap-1">
                                {hasEditPerm && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setInlineEdit({ key: itemKey, field: 'Price INR', value: String(rate), record: item });
                                    }}
                                    className="opacity-0 group-hover/rate:opacity-100 p-0.5 rounded-lg text-muted-foreground hover:text-foreground transition-opacity motion-reduce:transition-none cursor-pointer"
                                    aria-label="Quick edit unit rate"
                                    title="Quick edit Unit Rate"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                )}
                                <span className="font-mono text-xs font-semibold text-foreground/90 tabular-nums">
                                  {formatINR(rate)}
                                </span>
                              </div>
                              {anomalyAnalysis.type !== 'insufficient_data' && (
                                <div className="flex flex-col items-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedAnomaly({ analysis: anomalyAnalysis, record: item })}
                                    className={cn(
                                      "inline-flex items-center gap-0.5 text-xs px-1.5 py-0.2 rounded-lg font-semibold border cursor-pointer transition-transform motion-reduce:transition-none hover:scale-105",
                                      anomalyAnalysis.type === 'overpriced'
                                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                        : anomalyAnalysis.type === 'discounted'
                                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                          : 'bg-surface text-muted-foreground border-white/[0.08]'
                                    )}
                                    aria-label="Inspect price anomaly analysis"
                                  >
                                    <span>
                                      {anomalyAnalysis.type === 'overpriced'
                                        ? `+${anomalyAnalysis.deviationPercent}%`
                                        : anomalyAnalysis.type === 'discounted'
                                          ? `${anomalyAnalysis.deviationPercent}%`
                                          : 'Fair'}
                                    </span>
                                  </button>
                                  <div className="w-10 h-1 rounded-full bg-white/[0.08] overflow-hidden" title="Price variance meter">
                                    <div
                                      className={cn(
                                        'h-full rounded-full transition-all duration-300 motion-reduce:transition-none',
                                        anomalyAnalysis.type === 'overpriced'
                                          ? 'bg-rose-400 w-full'
                                          : anomalyAnalysis.type === 'discounted'
                                            ? 'bg-emerald-400 w-1/3'
                                            : 'bg-primary w-2/3'
                                      )}
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Line Total */}
                        <td className="py-2.5 px-3 text-right align-middle whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                            {formatINR(lineTotal)}
                          </span>
                        </td>

                        {/* Optional Toggleable Extra Columns */}
                        {visibleExtraCols.hsn && (
                          <td className="py-2.5 px-3 align-middle whitespace-nowrap font-mono text-xs text-muted-foreground">
                            {item['HSN / SAC'] || '—'}
                          </td>
                        )}
                        {visibleExtraCols.gstin && (
                          <td className="py-2.5 px-3 align-middle whitespace-nowrap font-mono text-xs text-muted-foreground">
                            {item['Supplier GSTIN'] || '—'}
                          </td>
                        )}
                        {visibleExtraCols.email && (
                          <td className="py-2.5 px-3 align-middle">
                            <span className="font-mono text-xs text-primary truncate block max-w-[170px]" title={item['Contact Email'] || ''}>
                              {item['Contact Email'] || '—'}
                            </span>
                          </td>
                        )}
                        {visibleExtraCols.payment && (
                          <td className="py-2.5 px-3 align-middle">
                            <span className="text-xs text-muted-foreground truncate block max-w-[160px]" title={item['Payment Terms'] || ''}>
                              {item['Payment Terms'] || '—'}
                            </span>
                          </td>
                        )}
                        {visibleExtraCols.delivery && (
                          <td className="py-2.5 px-3 align-middle">
                            <span className="text-xs text-muted-foreground truncate block max-w-[160px]" title={item['Delivery Terms'] || ''}>
                              {item['Delivery Terms'] || '—'}
                            </span>
                          </td>
                        )}
                        {visibleExtraCols.warranty && (
                          <td className="py-2.5 px-3 align-middle whitespace-nowrap text-xs text-muted-foreground">
                            {item.Warranty || '—'}
                          </td>
                        )}

                        {/* Actions */}
                        <td className="py-2.5 px-3 text-right align-middle whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRecord(item);
                                auditApi.logActivity({
                                  action: 'VIEW_HISTORICAL_QUOTATION',
                                  detail: `Inspected quotation ${item['Quote Ref']} (${item.Make})`,
                                  selectedQuotation: item,
                                });
                              }}
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-elevated transition-colors motion-reduce:transition-none cursor-pointer"
                              aria-label="Inspect technical specs"
                              title="Inspect Technical Specs"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                addItem(item, 'quotation');
                                setJustAddedKey(itemKey);
                                setTimeout(() => setJustAddedKey(prev => (prev === itemKey ? null : prev)), 650);
                              }}
                              className="p-1.5 rounded-lg text-primary hover:text-white hover:bg-primary transition-colors motion-reduce:transition-none cursor-pointer"
                              aria-label="Add item to selection cart"
                              title="Add to Cart"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                            {hasEditPerm && (
                              <button
                                type="button"
                                onClick={() => handleStartEdit(item)}
                                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-elevated transition-colors motion-reduce:transition-none cursor-pointer"
                                aria-label="Edit line item record"
                                title="Edit Record"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {hasDeletePerm && (
                              <button
                                type="button"
                                onClick={() => setRecordToDelete(item)}
                                className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 transition-colors motion-reduce:transition-none cursor-pointer"
                                aria-label="Delete line item record"
                                title="Delete Record"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 9. Enterprise Database Pagination Bar */}
        {totalDatabaseCount > 0 && (
          <div className="flex flex-col md:flex-row items-center justify-between gap-3 px-4 py-3 rounded-xl border border-white/[0.08] bg-surface-elevated/40 text-xs text-muted-foreground flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span>Rows per page:</span>
              <select
                aria-label="Rows per page"
                value={docPageSize}
                onChange={e => {
                  setDocPageSize(Number(e.target.value));
                  setDocPageIndex(0);
                }}
                className="bg-surface/80 border border-white/[0.1] rounded-lg px-2.5 py-1 text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer font-mono"
              >
                {[25, 50, 100, 250].map(size => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <span className="text-muted-foreground/40 hidden sm:inline">|</span>
              <span className="hidden sm:inline font-mono tabular-nums">
                Showing {docPageIndex * docPageSize + 1}–{Math.min((docPageIndex + 1) * docPageSize, totalDatabaseCount)} of {totalDatabaseCount.toLocaleString()} records
              </span>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              {/* Quick Jump Input */}
              <form
                onSubmit={e => {
                  e.preventDefault();
                  const p = parseInt(jumpDocPageInput, 10);
                  if (!isNaN(p) && p >= 1 && p <= totalDocPages) {
                    setDocPageIndex(p - 1);
                    setJumpDocPageInput('');
                  }
                }}
              >
                <label className="flex items-center gap-1.5 cursor-pointer text-muted-foreground/80">
                  <span>Go to:</span>
                  <input
                    aria-label="Go to page number"
                    type="number"
                    min={1}
                    max={totalDocPages}
                    placeholder={String(docPageIndex + 1)}
                    value={jumpDocPageInput}
                    onChange={e => setJumpDocPageInput(e.target.value)}
                    className="w-14 rounded-lg bg-surface/80 border border-white/[0.1] px-2 py-1 text-xs text-foreground font-mono text-center focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </label>
              </form>

              <span className="font-mono text-muted-foreground">
                Page <span className="font-bold text-foreground tabular-nums">{docPageIndex + 1}</span> of <span className="tabular-nums">{totalDocPages}</span>
              </span>

              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 p-0 flex items-center justify-center cursor-pointer"
                  onClick={() => setDocPageIndex(0)}
                  disabled={docPageIndex === 0}
                  aria-label="First page"
                  title="First page"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 cursor-pointer"
                  onClick={() => setDocPageIndex(prev => Math.max(0, prev - 1))}
                  disabled={docPageIndex === 0}
                  aria-label="Previous page"
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 cursor-pointer"
                  onClick={() => setDocPageIndex(prev => Math.min(totalDocPages - 1, prev + 1))}
                  disabled={docPageIndex >= totalDocPages - 1}
                  aria-label="Next page"
                >
                  Next
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 p-0 flex items-center justify-center cursor-pointer"
                  onClick={() => setDocPageIndex(totalDocPages - 1)}
                  disabled={docPageIndex >= totalDocPages - 1}
                  aria-label="Last page"
                  title="Last page"
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. Inspection Drawer Modal (Full Data as per Upload Type) */}
      {selectedRecord && (() => {
        const typeStr = (selectedRecord['Upload Type'] || selectedRecord['Document Type'] || '').toLowerCase();
        const refStr = (selectedRecord['Quote Ref'] || '').toUpperCase();
        const isPO = typeStr.includes('purchase') || typeStr.includes('po') || refStr.includes('PO');
        const allFields = selectedRecord['All Fields'] || {};

        const cleanDisplayTerm = (term: any, fallback: string = 'Standard'): string => {
          if (!term || typeof term !== 'string') return fallback;
          const cut = term.split('|')[0].split('##')[0].split('<!--')[0].trim();
          const cleaned = cut.replace(/\s+/g, ' ').trim();
          if (!cleaned || cleaned.length < 2) return fallback;
          if (/^8\.\d+\s+SUBJECT/i.test(cleaned) || /SUBJECT AND PERIOD/i.test(cleaned)) {
            return '12 Months from date of Invoice / delivery';
          }
          return cleaned.length > 150 ? cleaned.slice(0, 150) + '...' : cleaned;
        };
        const fieldEntries = Object.entries(allFields).filter(([k]) => {
          if (!ocrSearch.trim()) return true;
          const q = ocrSearch.toLowerCase();
          return k.toLowerCase().includes(q) || String(allFields[k]).toLowerCase().includes(q);
        });

        const qty = Number(selectedRecord.Qty || selectedRecord.quantity || 1);
        const unitPrice = Number(selectedRecord['Price INR'] || selectedRecord['Unit Price'] || 0);
        const totalPrice = Number(selectedRecord['Total Price']) || (qty * unitPrice);

        const selectedRowKey = selectedRecord.id || selectedRecord['Quote Ref'] || `${selectedRecord.Make}_${selectedRecord.Model}`;
        const selectedCompetingList = competingQuotesMap.get(selectedRowKey) || [selectedRecord];
        let lowestRateForSelected = Infinity;
        selectedCompetingList.forEach(item => {
          const r = Number(item['Price INR'] || item['Unit Price'] || 0);
          if (r > 0 && r < lowestRateForSelected) lowestRateForSelected = r;
        });
        if (lowestRateForSelected === Infinity) lowestRateForSelected = 0;

        const tagsRaw = selectedRecord.tags || selectedRecord.Tags || selectedRecord.tag || selectedRecord['tag_number'] || '';
        const tagsList: string[] = Array.isArray(tagsRaw)
          ? tagsRaw
          : typeof tagsRaw === 'string' && tagsRaw.trim()
          ? tagsRaw.split(',').map((t: string) => t.trim()).filter(Boolean)
          : [];

        const subItemsList: any[] = Array.isArray(selectedRecord.sub_items)
          ? selectedRecord.sub_items
          : [];

        const qRef = selectedRecord['Quote Ref'];
        const docId = selectedRecord['Document ID'];
        const srcDoc = selectedRecord['Source Document'];
        const rawSo = (selectedRecord.so_number || selectedRecord['SO Number'] || selectedRecord['SO No'] || allFields.so_number || '').trim();
        const soNumber = rawSo && /\d/.test(rawSo) && !['NA', 'NONE', 'NULL'].includes(rawSo.toUpperCase()) ? rawSo : 'NA';
        const rawPo = (selectedRecord.po_number || selectedRecord['PO Number'] || selectedRecord['PO No'] || allFields.po_number || '').trim();
        const poNumber = rawPo && !['NA', 'NONE', 'NULL'].includes(rawPo.toUpperCase()) ? rawPo : '';
        const contactEmail = (
          selectedRecord['Contact Email'] ||
          selectedRecord.contact_email ||
          allFields.contact_email ||
          allFields['Contact Email'] ||
          (selectedRecord as any).custom_attributes?.contact_email ||
          (selectedRecord as any).semantic_data?.vendor_details?.contact_details?.email ||
          ''
        ).trim();
        const contactPerson = (
          selectedRecord['Contact Person'] ||
          selectedRecord.contact_person ||
          allFields.contact_person ||
          allFields['Contact Person'] ||
          (selectedRecord as any).custom_attributes?.contact_person ||
          (selectedRecord as any).semantic_data?.vendor_details?.contact_details?.contact_person ||
          ''
        ).trim();
        const contactPhone = (
          selectedRecord['Contact Phone'] ||
          selectedRecord.contact_phone ||
          allFields.contact_phone ||
          allFields['Contact Phone'] ||
          (selectedRecord as any).custom_attributes?.contact_phone ||
          (selectedRecord as any).semantic_data?.vendor_details?.contact_details?.phone ||
          ''
        ).trim();
        const supplierGstin = (
          selectedRecord['Supplier GSTIN'] ||
          selectedRecord.supplier_gstin ||
          allFields.supplier_gstin ||
          allFields['Supplier GSTIN'] ||
          (selectedRecord as any).custom_attributes?.supplier_gstin ||
          (selectedRecord as any).semantic_data?.vendor_details?.gst_number ||
          ''
        ).trim();
        const vendorName = (selectedRecord.Vendor || selectedRecord['Vendor Name'] || selectedRecord.Supplier || selectedRecord.Make || '').trim();
        const buyerName = (selectedRecord.Buyer || allFields.buyer_name || '').trim();
        const sameQuoteItems = rawRows.filter((r: QuotationRecord) => {
          if (qRef && r['Quote Ref'] && r['Quote Ref'] === qRef) return true;
          if (docId && r['Document ID'] && r['Document ID'] === docId) return true;
          if (srcDoc && r['Source Document'] && r['Source Document'] === srcDoc) return true;
          if (soNumber && soNumber !== 'NA' && (r.so_number === soNumber || r['SO Number'] === soNumber || r['SO No'] === soNumber)) return true;
          return false;
        }).sort((a: any, b: any) => (Number(a.item_number || a['Item Number'] || 0) - Number(b.item_number || b['Item Number'] || 0)));

        return (
          <Modal
            isOpen={Boolean(selectedRecord)}
            onClose={() => {
              setSelectedRecord(null);
              setOcrSearch('');
              setDetailTab('overview');
            }}
            maxWidth="4xl"
            title={`${selectedRecord.Make} — ${selectedRecord['Instrument Type']}`}
            description={`${isPO ? 'Purchase Order Ref' : 'Quotation Ref'}: ${selectedRecord['Quote Ref']} | Date: ${formatDate(selectedRecord['Quote Date'])}`}
          >
            <div className="space-y-4 text-left text-xs overflow-y-auto pr-1">
              {/* Top Banner: Upload Type Identification & Action Bar */}
              <div className="p-3.5 rounded-xl bg-surface/80 border border-white/[0.09] flex flex-col gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  {isPO ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border bg-emerald-500/15 text-emerald-300 border-emerald-500/35">
                      <FileCheck className="w-3.5 h-3.5 text-emerald-400" />
                      PURCHASE ORDER
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border bg-violet-500/15 text-violet-300 border-violet-500/35">
                      <Tag className="w-3.5 h-3.5 text-violet-400" />
                      COMMERCIAL QUOTATION
                    </span>
                  )}

                  {soNumber && soNumber !== 'NA' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSo(soNumber);
                        setSelectedRecord(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25 transition-colors motion-reduce:transition-none cursor-pointer"
                      title={`Click to filter all ${sameQuoteItems.length} related instruments in Sales Order #${soNumber}`}
                    >
                      <Package className="w-3.5 h-3.5 text-amber-400" />
                      <span>SO #{soNumber}</span>
                    </button>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border bg-surface-elevated text-muted-foreground border-white/[0.08]"
                      title="Sales Order Not Available"
                    >
                      <Package className="w-3.5 h-3.5 text-muted-foreground/60" />
                      <span>SO: NA</span>
                    </span>
                  )}

                  {(poNumber || selectedRecord.has_po || selectedRecord.po_status === 'ORDERED') && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>PO FULFILLED ({poNumber || selectedRecord.po_number || 'ORDERED'})</span>
                    </span>
                  )}
                </div>

                {selectedRecord['Source Document'] && (
                  <div className="text-xs text-muted-foreground font-mono truncate flex items-center gap-1.5" title={selectedRecord['Source Document']}>
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{selectedRecord['Source Document']}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-white/[0.06]">
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => {
                      addItem(selectedRecord, 'quotation');
                      toastSuccess('Item Added', `Added ${selectedRecord['Instrument Type']} to selection cart.`);
                    }}
                  >
                    Add to Cart
                  </Button>
                  {hasEditPerm && (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Pencil className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setSelectedRecord(null);
                        handleStartEdit(selectedRecord);
                      }}
                    >
                      Edit
                    </Button>
                  )}
                  {hasImportPerm && selectedRecord['Document ID'] && (
                    <NavLink
                      to={`/import?id=${selectedRecord['Document ID']}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-surface-elevated hover:bg-interactive border border-white/[0.09] text-foreground transition-colors motion-reduce:transition-none"
                      title="Inspect extracted OCR bounding boxes and raw pages"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-primary" />
                      <span>View OCR</span>
                    </NavLink>
                  )}
                </div>
              </div>

              {/* Navigation Tabs inside Inspection Drawer */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.08] pb-2 text-xs">
                <button
                  type="button"
                  onClick={() => setDetailTab('overview')}
                  className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none flex items-center gap-1.5 cursor-pointer ${detailTab === 'overview'
                    ? 'bg-primary/20 text-primary border border-primary/30'
                    : 'text-muted-foreground hover:text-foreground hover:bg-white/[0.04]'
                    }`}
                >
                  <Receipt className="w-3.5 h-3.5 shrink-0" />
                  <span>{isPO ? 'PO Commercials' : 'Commercials'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailTab('technical')}
                  className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none flex items-center gap-1.5 cursor-pointer ${detailTab === 'technical'
                    ? 'bg-secondary/20 text-secondary border border-secondary/30'
                    : 'text-muted-foreground hover:text-foreground hover:bg-white/[0.04]'
                    }`}
                >
                  <Gauge className="w-3.5 h-3.5 shrink-0" />
                  <span>Technical Specs</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailTab('ocr')}
                  className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none flex items-center gap-1.5 cursor-pointer ${detailTab === 'ocr'
                    ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                    : 'text-muted-foreground hover:text-foreground hover:bg-white/[0.04]'
                    }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  <span>Attributes ({Object.keys(allFields).length})</span>
                </button>
              </div>

              {/* Tab 1: Commercial Overview */}
              {detailTab === 'overview' && (
                <div className="space-y-4 animate-row-enter motion-reduce:animate-none">
                  {/* Document Lifecycle Pipeline Rail */}
                  {(() => {
                    const hasPoStage = isPO || Boolean(poNumber || selectedRecord.po_number || selectedRecord.has_po);
                    const isOrderedStage = hasPoStage && String(selectedRecord.po_status || '').toUpperCase() === 'ORDERED';
                    const activeStep = isOrderedStage ? 3 : hasPoStage ? 2 : 1;
                    const steps = ['RFQ / Quote', 'AI Verified', 'PO Issued', 'Ordered'];
                    return (
                      <div className="p-3 rounded-xl bg-surface/70 border border-white/[0.08]">
                        <div className="grid grid-cols-4 gap-2">
                          {steps.map((label, idx) => {
                            const done = idx <= activeStep;
                            return (
                              <div key={label} className="space-y-1.5">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={cn(
                                      'w-2 h-2 rounded-full shrink-0 transition-colors motion-reduce:transition-none',
                                      done ? 'bg-emerald-400' : 'bg-white/[0.14]'
                                    )}
                                  />
                                  <span className={cn('text-xs font-semibold truncate', done ? 'text-foreground' : 'text-muted-foreground')}>
                                    {label}
                                  </span>
                                </div>
                                <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                                  <div
                                    className={cn(
                                      'h-full rounded-full transition-all duration-300 motion-reduce:transition-none',
                                      done ? 'w-full bg-primary' : 'w-0'
                                    )}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Financial Stats Showcase */}
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface/80 border border-white/[0.09]">
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Unit Rate</span>
                      <div className="text-base sm:text-lg font-bold font-mono text-foreground tabular-nums truncate">
                        {formatINR(unitPrice)}
                      </div>
                      <span className="text-xs text-muted-foreground">Price per item</span>
                    </div>

                    <div className="space-y-0.5 min-w-0">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Quantity</span>
                      <div className="text-base sm:text-lg font-bold font-mono text-primary tabular-nums truncate">
                        {qty} <span className="text-xs font-medium text-muted-foreground">Units</span>
                      </div>
                      <span className="text-xs text-muted-foreground">Billed quantity</span>
                    </div>

                    <div className="space-y-0.5 min-w-0">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                        Item Total
                      </span>
                      <div className="text-base sm:text-lg font-bold font-mono text-foreground tabular-nums truncate">
                        {formatINR(totalPrice)}
                      </div>
                      <span className="text-xs text-muted-foreground">Before GST</span>
                    </div>

                    <div className="space-y-0.5 min-w-0">
                      <span className="text-xs text-emerald-400 uppercase tracking-wider font-semibold">
                        {isPO ? 'PO Total (Document)' : 'Document Total'}
                      </span>
                      <div className="text-base sm:text-lg font-bold font-mono text-emerald-400 tabular-nums truncate">
                        {formatINR(selectedRecord['Grand Total'] || selectedRecord['Taxable Amount'] || totalPrice)}
                      </div>
                      <span className="text-xs text-emerald-500/80 block truncate">
                        {selectedRecord['Tax Amount'] ? `GST: ${formatINR(selectedRecord['Tax Amount'])}` : (selectedRecord['Taxable Amount'] ? `Taxable: ${formatINR(selectedRecord['Taxable Amount'])}` : 'Document total')}
                      </span>
                    </div>
                  </div>

                  {/* Multi-Vendor Competitive Offers Section */}
                  {selectedCompetingList.length > 1 && (
                    <div className="p-4 rounded-xl bg-gradient-to-br from-amber-500/10 via-surface/80 to-surface border border-amber-500/30 space-y-3 shadow-md">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex justify-center items-center text-amber-400 shrink-0">
                            <Scale className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                              <span>Multi-Vendor Competitive Offers</span>
                              <span className="px-2 py-0.5 rounded-lg bg-amber-500/25 text-amber-300 text-xs font-bold border border-amber-500/40">
                                {selectedCompetingList.length} Competing Vendors Quoted
                              </span>
                            </h4>
                            <p className="text-xs text-muted-foreground">
                              Multiple vendor quotations available for {selectedRecord.Make} {selectedRecord['Instrument Type']}
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={<Scale className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setCustomCompareRecords(selectedCompetingList);
                            setIsCompareModalOpen(true);
                          }}
                          className="glow-pill text-xs py-1.5 shrink-0"
                        >
                          Compare Side-by-Side Matrix
                        </Button>
                      </div>

                      {/* Mini Side-by-Side Comparison Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
                        {selectedCompetingList.map((item, idx) => {
                          const itemVendor = item.Vendor || item['Vendor Name'] || item.Supplier || item.Make || 'Vendor';
                          const itemRate = Number(item['Price INR'] || item['Unit Price'] || 0);
                          const isCurrent = (item.id && item.id === selectedRecord.id) || item['Quote Ref'] === selectedRecord['Quote Ref'];
                          const isLowest = itemRate > 0 && itemRate === lowestRateForSelected;
                          const rateDiff = lowestRateForSelected > 0 && itemRate > lowestRateForSelected
                            ? Math.round(((itemRate - lowestRateForSelected) / lowestRateForSelected) * 100)
                            : 0;

                          return (
                            <div role="button" tabIndex={0}
                              key={item.id || idx}
                              onClick={() => setSelectedRecord(item)}
                              className={`p-3 rounded-xl border text-xs space-y-1.5 cursor-pointer transition-colors motion-reduce:transition-none hover:scale-[1.01] ${isCurrent
                                ? 'bg-primary/15 border-primary/40 ring-1 ring-primary/40 shadow-xs'
                                : 'bg-surface/90 border-white/[0.08] hover:border-white/20'
                                }`}
                            >
                              <div className="flex justify-between items-start gap-1">
                                <span className="font-bold text-foreground truncate" title={itemVendor}>
                                  {itemVendor}
                                </span>
                                {isLowest ? (
                                  <span className="text-xs px-1.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30 shrink-0 inline-flex items-center gap-1">
                                    <Star className="w-3 h-3 fill-emerald-400 text-emerald-400 shrink-0" />
                                    <span>Lowest Rate</span>
                                  </span>
                                ) : rateDiff > 0 ? (
                                  <span className="text-xs px-1.5 py-0.5 rounded-lg bg-surface-muted text-muted-foreground font-medium shrink-0">
                                    +{rateDiff}%
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-muted-foreground">Unit Rate:</span>
                                <span className="font-mono font-bold text-foreground">
                                  {formatINR(itemRate)}
                                </span>
                              </div>
                              <div className="flex justify-between items-baseline text-xs">
                                <span className="text-muted-foreground">Quote Ref:</span>
                                <span className="font-mono text-muted-foreground truncate max-w-[120px]">
                                  {item['Quote Ref']}
                                </span>
                              </div>
                              <div className="flex justify-between items-baseline text-xs">
                                <span className="text-muted-foreground">Delivery:</span>
                                <span className="text-foreground truncate max-w-[120px]">
                                  {cleanDisplayTerm(item['Delivery Terms'], 'Standard')}
                                </span>
                              </div>
                              <div className="flex justify-between items-baseline text-xs">
                                <span className="text-muted-foreground">Warranty:</span>
                                <span className="text-foreground truncate max-w-[120px]">
                                  {cleanDisplayTerm(item.Warranty, 'Standard')}
                                </span>
                              </div>
                              {item.has_po && (
                                <div className="text-xs text-emerald-400 font-semibold flex items-center gap-1 pt-0.5">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>PO Fulfilled ({item.po_number || 'Confirmed'})</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}



                  {/* Active Instrument Snapshot Banner */}
                  <div className="p-3.5 rounded-xl bg-gradient-to-r from-primary/10 via-surface/80 to-surface border border-primary/25 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/40 flex justify-center items-center text-primary shrink-0">
                          <Gauge className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-foreground">
                              {selectedRecord.Make} • {selectedRecord['Instrument Type']}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-primary/20 text-primary text-xs font-bold border border-primary/30">
                              Item #{selectedRecord.item_number || selectedRecord['Item Number'] || 1}
                            </span>
                          </div>
                          <p className="text-xs font-mono text-muted-foreground truncate max-w-[500px]">
                            {selectedRecord.Model || '—'} {selectedRecord.order_code ? `(${selectedRecord.order_code})` : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setDetailTab('technical')}
                        className="text-xs font-semibold text-primary hover:underline flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <span>View Detailed Bill of Materials ({subItemsList.length > 0 ? `${subItemsList.length} Sub-Items` : 'Specs'})</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="p-2 rounded-lg bg-surface/60 border border-white/[0.04]">
                        <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Nominal Size</span>
                        <span className="font-bold text-foreground text-xs font-mono block truncate" title={selectedRecord.Size || '—'}>
                          {selectedRecord.Size || 'Standard'}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-surface/60 border border-white/[0.04]">
                        <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Calibrated Span / Range</span>
                        <span className="font-bold text-foreground text-xs font-mono block truncate" title={selectedRecord.Range || selectedRecord['Process Range'] || '—'}>
                          {selectedRecord.Range || selectedRecord['Process Range'] || 'Standard Span'}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-surface/60 border border-white/[0.04]">
                        <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Output Protocol</span>
                        <span className="font-bold text-foreground text-xs font-mono block">
                          {selectedRecord.Protocol || '4-20mA HART'}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-surface/60 border border-white/[0.04]">
                        <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Ex-Approval</span>
                        <span className="font-bold text-foreground text-xs truncate block" title={selectedRecord['Ex Approval'] || 'Industrial'}>
                          {selectedRecord['Ex Approval'] || 'Industrial Standard'}
                        </span>
                      </div>
                    </div>

                    {tagsList.length > 0 && (
                      <div className="flex items-center gap-2 pt-1 flex-wrap">
                        <span className="text-xs font-semibold text-muted-foreground">Configured Tags ({tagsList.length}):</span>
                        <div className="flex flex-wrap gap-1">
                          {tagsList.slice(0, 8).map((t, tidx) => (
                            <span key={tidx} className="px-1.5 py-0.5 rounded-lg bg-primary/15 text-primary border border-primary/25 font-mono text-xs font-bold">
                              {t}
                            </span>
                          ))}
                          {tagsList.length > 8 && (
                            <span className="text-xs text-muted-foreground font-semibold">+{tagsList.length - 8} more</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Parties & Commercial Terms Cards (2 Columns with Clean Proportional Rows) */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Entity Details Card */}
                    <div className="p-4 rounded-xl bg-surface/70 border border-white/[0.08] space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-wider pb-2 border-b border-white/[0.06]">
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Parties & Contact Information</span>
                      </div>
                      <div className="divide-y divide-white/[0.04] text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                          <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Buyer Organization</span>
                          <span className="sm:col-span-7 font-semibold text-foreground break-words text-xs">
                            {buyerName || 'NA'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                          <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Supplier / Vendor</span>
                          <span className="sm:col-span-7 font-semibold text-foreground break-words text-xs">
                            {vendorName || 'NA'}
                          </span>
                        </div>
                        {selectedRecord.Make && (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                            <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Manufacturer / Brand</span>
                            <span className="sm:col-span-7 font-semibold text-secondary break-words text-xs">
                              {selectedRecord.Make}
                            </span>
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                          <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Supplier GSTIN</span>
                          <span className="sm:col-span-7 font-mono font-semibold text-secondary break-words text-xs">
                            {supplierGstin || 'NA'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                          <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Contact Person</span>
                          <span className="sm:col-span-7 text-foreground break-words text-xs">
                            {contactPerson || 'NA'}
                          </span>
                        </div>
                        {contactPhone && contactPhone !== 'NA' && (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                            <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Contact Phone</span>
                            <span className="sm:col-span-7 font-mono text-foreground break-words text-xs">
                              {contactPhone}
                            </span>
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                          <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Contact Email</span>
                          <div className="sm:col-span-7 min-w-0">
                            {contactEmail && contactEmail !== 'NA' ? (
                              <a
                                href={`mailto:${contactEmail}`}
                                className="font-mono text-primary font-medium hover:underline break-words text-xs block"
                                title={contactEmail}
                              >
                                {contactEmail}
                              </a>
                            ) : (
                              <span className="font-mono text-muted-foreground">NA</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Commercial Terms Card */}
                    <div className="p-4 rounded-xl bg-surface/70 border border-white/[0.08] space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-secondary uppercase tracking-wider pb-2 border-b border-white/[0.06]">
                        <Truck className="w-3.5 h-3.5" />
                        <span>Commercial & Delivery Terms</span>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        {/* Sales Order Row */}
                        <div className={cn(
                          "px-2.5 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2",
                          soNumber && soNumber !== 'NA'
                            ? "bg-amber-500/10 border-amber-500/30"
                            : "bg-surface-elevated/40 border-white/[0.06]"
                        )}>
                          <span className={cn(
                            "font-bold flex items-center gap-1.5 shrink-0",
                            soNumber && soNumber !== 'NA' ? "text-amber-300" : "text-muted-foreground"
                          )}>
                            <Package className={cn("w-3.5 h-3.5", soNumber && soNumber !== 'NA' ? "text-amber-400" : "text-muted-foreground/60")} />
                            <span>Sales Order (SO)</span>
                          </span>
                          <div className="flex items-center gap-2">
                            {soNumber && soNumber !== 'NA' ? (
                              <>
                                <span className="font-mono font-bold text-amber-200 text-xs px-2 py-0.5 rounded-lg bg-amber-500/25 border border-amber-500/40">
                                  #{soNumber}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedSo(soNumber);
                                    setSelectedRecord(null);
                                  }}
                                  className="text-xs text-amber-300 hover:text-amber-100 underline font-semibold cursor-pointer"
                                  title={`Filter all instruments under SO #${soNumber}`}
                                >
                                  Filter in Table
                                </button>
                              </>
                            ) : (
                              <span className="font-mono font-medium text-muted-foreground text-xs px-2 py-0.5 rounded-lg bg-surface-elevated border border-white/[0.08]">
                                NA
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Purchase Order Row */}
                        {(poNumber || selectedRecord.po_number) && (
                          <div className="px-2.5 py-2 rounded-lg border bg-sky-500/10 border-sky-500/30 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sky-300 font-bold flex items-center gap-1.5 shrink-0">
                              <FileCheck className="w-3.5 h-3.5 text-sky-400" />
                              <span>Purchase Order (PO)</span>
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-sky-200 text-xs px-2 py-0.5 rounded-lg bg-sky-500/25 border border-sky-500/40">
                                #{poNumber || selectedRecord.po_number}
                              </span>
                              {selectedRecord.po_date && (
                                <span className="text-xs text-sky-300/80 font-mono">
                                  ({formatDate(selectedRecord.po_date)})
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="divide-y divide-white/[0.04]">
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                            <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">{isPO ? 'PO Number' : 'Quote Reference'}</span>
                            <span className="sm:col-span-7 font-mono font-bold text-foreground break-words text-xs">
                              {selectedRecord['Quote Ref']}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                            <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">{isPO ? 'PO Date' : 'Quotation Date'}</span>
                            <span className="sm:col-span-7 font-mono text-foreground break-words text-xs">{formatDate(selectedRecord['Quote Date'])}</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                            <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Payment Terms</span>
                            <span className="sm:col-span-7 font-semibold text-emerald-300 break-words text-xs">
                              {cleanDisplayTerm(selectedRecord['Payment Terms'], 'Payment with proforma invoice')}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                            <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Delivery / Dispatch</span>
                            <span className="sm:col-span-7 text-foreground break-words text-xs">
                              {cleanDisplayTerm(selectedRecord['Delivery Terms'], 'DAP Site')}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                            <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">Warranty Period</span>
                            <span className="sm:col-span-7 text-foreground break-words text-xs">
                              {cleanDisplayTerm(selectedRecord.Warranty, '12 months')}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-1 py-2 items-baseline">
                            <span className="sm:col-span-5 text-muted-foreground font-medium text-xs">HSN / SAC Code</span>
                            <span className="sm:col-span-7 font-mono text-foreground break-words text-xs">{selectedRecord['HSN / SAC'] || '90261010'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Price Validity & Commercial Escalation Guard */}
                  {(() => {
                    const selKey = selectedRecord.id || selectedRecord['Quote Ref'] || `${selectedRecord.Make}_${selectedRecord.Model}`;
                    const selAnalysis = validityAnalysisMap.get(selKey) || analyzeQuoteValidity(selectedRecord);
                    const isFulfilled = selAnalysis.status === 'FULFILLED' || selectedRecord.has_po || Boolean(selectedRecord.po_number);
                    const isHistorical = !isFulfilled && selAnalysis.daysRemaining < -60;

                    return (
                      <div className="p-4 rounded-xl bg-surface/70 border border-white/[0.08] space-y-3 relative overflow-hidden">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                            {isFulfilled ? (
                              <div className="flex items-center gap-2 text-sky-400">
                                <CheckCircle2 className="w-4 h-4 text-sky-400" />
                                <span>Purchase Order Fulfillment & Commercial Baseline</span>
                              </div>
                            ) : isHistorical ? (
                              <div className="flex items-center gap-2 text-muted-foreground">
                                <ShieldAlert className="w-4 h-4 text-muted-foreground" />
                                <span>Archival Commercial Baseline</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 text-amber-400">
                                <ShieldAlert className="w-4 h-4 text-amber-400" />
                                <span>Price Validity & Escalation Guard</span>
                              </div>
                            )}
                          </div>
                          <span className={cn(
                            "px-2.5 py-0.5 rounded-lg text-xs font-bold border",
                            isFulfilled
                              ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                              : isHistorical
                              ? "bg-slate-500/15 text-slate-300 border-slate-500/30"
                              : selAnalysis.statusColor
                          )}>
                            {isFulfilled ? `PO Locked (${selectedRecord.po_number || 'Fulfilled'})` : isHistorical ? `Historical Baseline` : selAnalysis.statusLabel}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                          <div className="p-2.5 rounded-lg bg-surface/60 border border-white/[0.05]">
                            <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Commercial Validity</span>
                            <span className="font-mono font-bold text-foreground text-sm">{selAnalysis.validUntil}</span>
                            <span className="text-xs text-muted-foreground block mt-0.5">{selAnalysis.validityTerms || '30 Days Standard'}</span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-surface/60 border border-white/[0.05]">
                            <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Commercial Status</span>
                            <span className="font-bold text-foreground text-sm">
                              {isFulfilled
                                ? 'Contractually Locked'
                                : isHistorical
                                ? 'Validity Concluded'
                                : selAnalysis.daysRemaining > 0
                                ? `${selAnalysis.daysRemaining} Day(s) Left`
                                : `Expired (${Math.abs(selAnalysis.daysRemaining)}d ago)`}
                            </span>
                            <span className="text-xs text-muted-foreground block mt-0.5">
                              {isFulfilled
                                ? `Fulfilled via PO #${selectedRecord.po_number || '242502140'}`
                                : isHistorical
                                ? 'Preserved Historical Pricing Benchmark'
                                : selAnalysis.status === 'EXPIRING_SOON'
                                ? 'High Escalation Risk'
                                : 'Within Active Quotation Window'}
                            </span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-surface/60 border border-white/[0.05] flex flex-col justify-between">
                            <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Procurement Action</span>
                            {isFulfilled ? (
                              <div className="mt-1 w-full flex justify-center items-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                                <span>Fulfilled under PO {selectedRecord.po_number || '242502140'}</span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedValidityExtension(selAnalysis)}
                                className={cn(
                                  "mt-1 w-full flex justify-center items-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors motion-reduce:transition-none cursor-pointer shadow-xs",
                                  isHistorical
                                    ? "bg-surface-elevated hover:bg-white/[0.08] border border-white/10 text-muted-foreground hover:text-foreground"
                                    : "bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300"
                                )}
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>{isHistorical ? 'Request Price Refresh' : 'Request Extension'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Selected Product AI Intelligence Brief */}
                  <div className="space-y-3 p-4 rounded-xl bg-surface/80 border border-white/[0.09]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-primary/15 border border-primary/30 text-primary">
                          <Sparkles className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <span className="text-xs font-bold text-foreground block">
                            AI Product Brief
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Single-product technical & commercial synthesis
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {aiBriefData?.generated_by && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-mono bg-surface-elevated border border-white/[0.08] text-muted-foreground">
                            {aiBriefData.generated_by}
                          </span>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={aiBriefLoading}
                          onClick={() => handleGenerateAiBrief(selectedRecord)}
                          leftIcon={<Sparkles className="w-3.5 h-3.5 text-primary" />}
                        >
                          {aiBriefLoading ? 'Generating...' : 'Regenerate AI Brief'}
                        </Button>
                      </div>
                    </div>

                    {aiBriefLoading && !aiBriefData && (
                      <div className="p-3 rounded-lg bg-surface-elevated/50 border border-white/[0.06] text-xs text-muted-foreground">
                        Generating brief for {selectedRecord.Make || ''} {selectedRecord['Instrument Type'] || 'selected product'}...
                      </div>
                    )}

                    {aiBriefError && (
                      <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                        {aiBriefError}
                      </div>
                    )}

                    {aiBriefData && (
                      <div className="space-y-3">
                        <p className="text-xs text-foreground/95 leading-relaxed max-w-prose">
                          {aiBriefData.summary}
                        </p>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="p-3 rounded-lg bg-surface-elevated/50 border border-white/[0.06] space-y-1.5">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                              Key Product Specs
                            </span>
                            <ul className="space-y-1 text-xs text-foreground/90">
                              {aiBriefData.technical_highlights.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <span className="text-primary mt-0.5">•</span>
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="p-3 rounded-lg bg-surface-elevated/50 border border-white/[0.06] space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                Market Benchmark
                              </span>
                              <span className="text-xs font-semibold text-foreground">
                                {aiBriefData.commercial_benchmark.verdict}
                              </span>
                            </div>
                            {aiBriefData.commercial_benchmark.median_price !== null ? (
                              <div className="grid grid-cols-3 gap-2 text-xs pt-1 border-t border-white/[0.06]">
                                <div>
                                  <span className="text-muted-foreground block">Median</span>
                                  <span className="font-mono font-semibold text-foreground tabular-nums">
                                    {formatINR(aiBriefData.commercial_benchmark.median_price)}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-muted-foreground block">Min</span>
                                  <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                                    {formatINR(aiBriefData.commercial_benchmark.min_price || 0)}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-muted-foreground block">
                                    Samples ({aiBriefData.commercial_benchmark.sample_count})
                                  </span>
                                  <span className="font-mono font-semibold text-foreground tabular-nums">
                                    {aiBriefData.commercial_benchmark.delta_pct !== null
                                      ? `${aiBriefData.commercial_benchmark.delta_pct > 0 ? '+' : ''}${aiBriefData.commercial_benchmark.delta_pct}%`
                                      : '—'}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground">
                                No peer historical records found for this instrument type yet.
                              </p>
                            )}

                            <div className="pt-1 border-t border-white/[0.06] space-y-1">
                              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                                Recommendations
                              </span>
                              <ul className="space-y-1 text-xs text-foreground/90">
                                {aiBriefData.procurement_recommendations.map((rec, idx) => (
                                  <li key={idx} className="flex items-start gap-1.5">
                                    <span className="text-emerald-400 mt-0.5">›</span>
                                    <span>{rec}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 2: Technical Specifications & Identification */}
              {detailTab === 'technical' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  {/* Active Instrument Header Banner */}
                  <div className="p-4 rounded-xl bg-surface/80 border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm sm:text-base font-bold text-foreground">
                          {selectedRecord.Make} • {selectedRecord['Instrument Type']}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-primary/20 text-primary text-xs font-bold border border-primary/30">
                          Item #{selectedRecord.item_number || selectedRecord['Item Number'] || 1}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-foreground/90 font-semibold">
                        {selectedRecord.Model || '—'}
                      </div>
                      {selectedRecord.order_code && (
                        <div className="text-xs font-mono text-primary">
                          Order Code: {selectedRecord.order_code}
                        </div>
                      )}
                    </div>

                    {selectedRecord.extended_order_code && (
                      <div className="p-2.5 rounded-lg bg-surface-elevated/70 border border-white/[0.06] text-xs max-w-sm">
                        <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Extended Technology String</span>
                        <span className="font-mono text-secondary text-xs block break-all font-semibold">
                          {selectedRecord.extended_order_code}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Instrument Tags Bar */}
                  {tagsList.length > 0 && (
                    <div className="space-y-2 p-3.5 rounded-xl bg-surface/75 border border-white/[0.08]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-foreground font-bold flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-primary" />
                          <span>Configured Instrument Tags ({tagsList.length})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(tagsList.join(', '));
                            toastSuccess('Copied', 'Tag list copied to clipboard');
                          }}
                          className="text-xs text-primary hover:underline font-semibold cursor-pointer"
                        >
                          Copy All Tags
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto custom-scrollbar pt-1">
                        {tagsList.map((tag: string, tidx: number) => (
                          <span
                            key={tidx}
                            className="px-2 py-0.5 rounded-lg bg-primary/15 text-primary border border-primary/30 font-mono text-xs font-bold shadow-2xs hover:bg-primary/25 transition-colors motion-reduce:transition-none"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 4-Column Technical Specs Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-surface/70 border border-white/[0.07]">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Nominal Size / Flange</span>
                      <span className="font-bold text-foreground text-xs font-mono block mt-0.5">
                        {selectedRecord.Size || 'Standard'}
                      </span>
                      <span className="text-xs text-muted-foreground block mt-0.5">Connection</span>
                    </div>

                    <div className="p-3 rounded-xl bg-surface/70 border border-white/[0.07]">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Process Range / Span</span>
                      <span className="font-bold text-foreground text-xs font-mono block mt-0.5">
                        {selectedRecord.Range || selectedRecord['Process Range'] || 'Standard Span'}
                      </span>
                      <span className="text-xs text-muted-foreground block mt-0.5">Calibrated Span</span>
                    </div>

                    <div className="p-3 rounded-xl bg-surface/70 border border-white/[0.07]">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Communication Protocol</span>
                      <span className="font-bold text-foreground text-xs font-mono block mt-0.5">
                        {selectedRecord.Protocol || '4-20mA HART'}
                      </span>
                      <span className="text-xs text-muted-foreground block mt-0.5">Output Interface</span>
                    </div>

                    <div className="p-3 rounded-xl bg-surface/70 border border-white/[0.07]">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">Ex Approval / Standard</span>
                      <span className="font-semibold text-foreground text-xs block mt-0.5 truncate" title={selectedRecord['Ex Approval'] || 'Industrial'}>
                        {selectedRecord['Ex Approval'] || 'Industrial Standard'}
                      </span>
                      <span className="text-xs text-muted-foreground block mt-0.5">Hazardous Area</span>
                    </div>
                  </div>

                  {/* Full Package Sub-Items & Accessories Breakdown Table (BOM) */}
                  {subItemsList.length > 0 && (
                    <div className="space-y-2 p-3.5 rounded-xl bg-surface/75 border border-white/[0.08]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-secondary" />
                          <span>Package Components & Technical Datasheet Sub-Items ({subItemsList.length})</span>
                        </span>
                        <span className="text-xs text-muted-foreground">Technical Annexure Bill of Materials</span>
                      </div>
                      <div className="rounded-xl border border-white/[0.07] overflow-hidden bg-surface-elevated/40">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-surface/90 border-b border-white/[0.08] text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                              <th className="py-2 px-3">Item #</th>
                              <th className="py-2 px-3">Model / Sub-Component Description</th>
                              <th className="py-2 px-3 text-right">Quantity</th>
                              <th className="py-2 px-3">Size / Measuring Span</th>
                              <th className="py-2 px-3">Configured Tags</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.04]">
                            {subItemsList.map((sub: any, sidx: number) => (
                              <tr key={sidx} className="hover:bg-white/[0.02] transition-colors motion-reduce:transition-none">
                                <td className="py-2 px-3 font-mono text-xs text-muted-foreground font-semibold">{sub.code || `00${sidx+1}`}</td>
                                <td className="py-2 px-3">
                                  <div className="font-semibold text-foreground text-xs">{sub.model || sub.description?.slice(0, 55) || 'Component'}</div>
                                  {sub.order_code && <div className="text-xs font-mono text-primary mt-0.5">{sub.order_code}</div>}
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-foreground font-semibold tabular-nums">{sub.quantity} {sub.unit || 'PC'}</td>
                                <td className="py-2 px-3 text-xs text-muted-foreground">
                                  {sub.size && <div>Size: <span className="text-foreground font-mono">{sub.size}</span></div>}
                                  {sub.range && <div>Span: <span className="text-foreground font-mono">{sub.range}</span></div>}
                                  {!sub.size && !sub.range && <span>—</span>}
                                </td>
                                <td className="py-2 px-3">
                                  {Array.isArray(sub.tags) && sub.tags.length > 0 ? (
                                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                                      {sub.tags.slice(0, 4).map((st: string, stidx: number) => (
                                        <span key={stidx} className="px-1.5 py-0.5 rounded-lg bg-primary/20 text-primary font-mono text-xs font-semibold">
                                          {st}
                                        </span>
                                      ))}
                                      {sub.tags.length > 4 && (
                                        <span className="text-xs text-muted-foreground font-semibold">+{sub.tags.length - 4}</span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-muted-foreground text-xs">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Equipment Scope Description Narrative from PDF */}
                  {selectedRecord.Description && (
                    <div className="p-3.5 rounded-xl bg-surface/60 border border-white/[0.07] space-y-1.5">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold block">
                        Equipment Scope & Engineering Description
                      </span>
                      <p className="text-xs text-foreground/90 leading-relaxed font-mono whitespace-pre-line">
                        {selectedRecord.Description}
                      </p>
                    </div>
                  )}

                  <div className="pt-1">
                    <NavLink
                      to={`/analysis?group=${encodeURIComponent(selectedRecord['Analysis Group'] || '')}`}
                      className="text-xs font-semibold text-primary hover:underline flex items-center gap-1.5"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                      <span>View Full Engineering Datasheet ({selectedRecord['Analysis Group'] || 'Group'})</span>
                    </NavLink>
                  </div>
                </div>
              )}

              {/* Tab 3: All Extracted Document Attributes */}
              {detailTab === 'ocr' && (
                <div className="space-y-3 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between gap-3">
                    <div className="relative flex-1">
                      <input aria-label="Search filter input" type="text"
                        placeholder="Search extracted attributes..."
                        value={ocrSearch}
                        onChange={e => setOcrSearch(e.target.value)}
                        className="w-full rounded-xl bg-surface/80 border border-white/[0.1] pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    </div>

                    {hasImportPerm && selectedRecord['Document ID'] && (
                      <NavLink
                        to={`/import?id=${selectedRecord['Document ID']}`}
                        className="px-3 py-1.5 rounded-xl bg-primary/20 hover:bg-primary/30 border border-primary/40 text-primary-light text-xs font-semibold flex items-center gap-1.5 transition-colors motion-reduce:transition-none shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>OCR Review Screen</span>
                      </NavLink>
                    )}
                  </div>

                  <div className="rounded-xl border border-white/[0.08] overflow-hidden bg-surface/60 max-h-72 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-surface-elevated/80 border-b border-white/[0.08] text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                          <th className="py-2 px-3 w-1/3">Extracted Field Name</th>
                          <th className="py-2 px-3">Captured Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05]">
                        {fieldEntries.length > 0 ? (
                          fieldEntries.map(([k, v]) => {
                            const formattedKey = k
                              .replace(/_/g, ' ')
                              .replace(/\b\w/g, l => l.toUpperCase());
                            return (
                              <tr key={k} className="hover:bg-white/[0.03]">
                                <td className="py-2 px-3 font-medium text-foreground/80 font-mono text-xs">
                                  {formattedKey}
                                </td>
                                <td className="py-2 px-3 font-mono text-primary text-xs break-all">
                                  {String(v || '—')}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={2} className="py-6 text-left px-4 text-muted-foreground">
                              {ocrSearch ? 'No attributes match your search filter.' : 'No extended OCR attributes captured for this record.'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Quick Links & Close Footer */}
              <div className="pt-3 flex flex-col sm:flex-row justify-between items-center gap-2 border-t border-white/[0.08]">
                <div className="flex items-center gap-2 text-muted-foreground text-xs">
                  <span>Uploaded Record ID:</span>
                  <span className="font-mono text-foreground/80">{selectedRecord.id || selectedRecord['Quote Ref']}</span>
                </div>

                <Button variant="ghost" size="sm" onClick={() => setSelectedRecord(null)}>
                  Close
                </Button>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* 5. Save Search Template Modal */}
      <Modal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        maxWidth="md"
        title="Save Search Template"
        description="Save your active query filters to quickly re-execute later."
      >
        <form onSubmit={handleSaveSearch} className="space-y-4 text-left">
          <Input label="Search Template Name" aria-label="Search Template Name"
            placeholder="e.g., E&H Coriolis Flow Meters (80 NB)"
            value={savedSearchName}
            onChange={e => setSavedSearchName(e.target.value)}
            required
            autoFocus
          />

          <div className="p-3.5 rounded-xl bg-surface/80 border border-white/[0.08] text-xs space-y-1.5">
            <div className="font-semibold text-foreground">Current Active Filters to Save:</div>
            {selectedType && <div>Instrument Type: <span className="text-primary font-medium">{selectedType}</span></div>}
            {selectedMake && <div>Manufacturer: <span className="text-secondary font-medium">{selectedMake}</span></div>}
            {selectedSize && <div>Size: <span className="text-emerald-300 font-mono">{selectedSize}</span></div>}
            {selectedRange && <div>Range: <span className="text-amber-300 font-mono">{selectedRange}</span></div>}
            {selectedProtocol && <div>Protocol: <span className="text-violet-300 font-mono">{selectedProtocol}</span></div>}
            {(minPrice || maxPrice) && <div>Budget: <span className="text-foreground font-mono">{minPrice || '0'} – {maxPrice || 'Max'}</span></div>}
            {globalFilter && <div>Keyword: "{globalFilter}"</div>}
            {activeFiltersCount === 0 && (
              <div className="text-muted-foreground">All database records (No filters applied)</div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsSaveModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
              Save Search Template
            </Button>
          </div>
        </form>
      </Modal>

      {/* 6. Admin Edit / Create Quotation Record Modal (Every Single Field Editable) */}
      <Modal
        isOpen={isRecordModalOpen}
        onClose={() => setIsRecordModalOpen(false)}
        maxWidth="2xl"
        title={isCreateMode ? 'Add New Quotation Record' : 'Edit Quotation Record (All Fields)'}
        description={
          isCreateMode
            ? 'Enter all commercial and technical attributes to create a new quotation record.'
            : `Modify each and every field for quotation ${formRecord['Quote Ref'] || ''}. Changes reflect immediately across search, analytics, and pricing.`
        }
      >
        <form onSubmit={handleSaveRecord} className="space-y-4 text-left max-h-[75vh] overflow-y-auto pr-1">
          {/* Section 1: Commercial & Identity */}
          <div className="p-3.5 rounded-xl bg-surface/80 border border-border space-y-3">
            <div className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider text-xs text-primary">
              <Building2 className="w-3.5 h-3.5" />
              <span>1. Commercial & Identification</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-foreground/90 mb-1">Upload Document Type</label>
                  <Select aria-label="Filter option" value={formRecord['Upload Type'] || 'Commercial Quotation'}
                    onChange={e => setFormRecord(prev => ({ ...prev, 'Upload Type': e.target.value, 'Document Type': e.target.value }))}
                    className="bg-surface/80 border-border text-xs py-2"
                  >
                    <option value="Commercial Quotation">Commercial Quotation</option>
                    <option value="Purchase Order">Purchase Order</option>
                  </Select>
                </div>
                <Input label="Buyer Organization" aria-label="Buyer Organization"
                  placeholder="Enter buyer organization name"
                  value={formRecord.Buyer || ''}
                  onChange={e => setFormRecord(prev => ({ ...prev, Buyer: e.target.value }))}
                />
                <Input label="Supplier GSTIN" aria-label="Supplier GSTIN"
                  placeholder="e.g. 27AABCP2568C1ZL"
                  value={formRecord['Supplier GSTIN'] || ''}
                  onChange={e => setFormRecord(prev => ({ ...prev, 'Supplier GSTIN': e.target.value }))}
                />
              </div>

              <Input label="Quote Reference No." aria-label="Quote Reference No."
                placeholder="e.g. EMR-2024-IN-001"
                value={formRecord['Quote Ref'] || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, 'Quote Ref': e.target.value }))}
                required
              />
              <Input label="Quote Date (DD.MM.YYYY)" aria-label="Quote Date (DD.MM.YYYY)"
                placeholder="e.g. 15.03.2024"
                value={formRecord['Quote Date'] || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, 'Quote Date': e.target.value }))}
                required
              />
              <Input label="Manufacturer / Make" aria-label="Manufacturer / Make"
                placeholder="e.g. Emerson, Endress+Hauser, Yokogawa"
                value={formRecord.Make || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, Make: e.target.value }))}
                required
              />
              <Input label="Instrument Type" aria-label="Instrument Type"
                placeholder="e.g. Coriolis Mass Flow Meter"
                value={formRecord['Instrument Type'] || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, 'Instrument Type': e.target.value }))}
                required
              />
              <div className="sm:col-span-2">
                <Input label="Technology / Configuration Details" aria-label="Technology / Configuration Details"
                  placeholder="e.g. Micro Motion ELITE Coriolis Flowmeter"
                  value={formRecord.Technology || ''}
                  onChange={e => setFormRecord(prev => ({ ...prev, Technology: e.target.value }))}
                />
              </div>
            </div>
          </div>

          {/* Section 2: Technical Specifications */}
          <div className="p-3.5 rounded-xl bg-surface/80 border border-border space-y-3">
            <div className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider text-xs text-secondary">
              <Gauge className="w-3.5 h-3.5" />
              <span>2. Technical Specifications</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <Input label="Model Number / Code" aria-label="Model Number / Code"
                  placeholder="e.g. CMF200M418NRAUEZZZ + 2700R12ABUEZZZ"
                  value={formRecord.Model || ''}
                  onChange={e => setFormRecord(prev => ({ ...prev, Model: e.target.value }))}
                />
              </div>
              <Input label="Nominal Size / Line Size" aria-label="Nominal Size / Line Size"
                placeholder="e.g. 2 Inch (DN 50)"
                value={formRecord.Size || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, Size: e.target.value }))}
              />
              <Input label="Process Range / Flow Span" aria-label="Process Range / Flow Span"
                placeholder="e.g. 0 - 50,000 kg/h"
                value={formRecord.Range || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, Range: e.target.value }))}
              />
              <Input label="Communication Protocol / Output" aria-label="Communication Protocol / Output"
                placeholder="e.g. HART 7, Foundation Fieldbus, 4-20mA"
                value={formRecord.Protocol || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, Protocol: e.target.value }))}
              />
              <Input label="Ex Approval / Area Classification" aria-label="Ex Approval / Area Classification"
                placeholder="e.g. ATEX II 1/2G Ex ia/db IIC T6"
                value={formRecord['Ex Approval'] || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, 'Ex Approval': e.target.value }))}
              />
            </div>
          </div>

          {/* Section 3: Pricing & Commercial Terms */}
          <div className="p-3.5 rounded-xl bg-surface/80 border border-border space-y-3">
            <div className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider text-xs text-emerald-400">
              <IndianRupee className="w-3.5 h-3.5" />
              <span>3. Pricing, Quantities & Commercial Terms</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-xs font-medium text-foreground/90 mb-1">
                  Unit Price (INR) <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-mono">₹</span>
                  <input aria-label="Search filter input" type="number"
                    step="any"
                    value={formRecord['Price INR']}
                    onChange={e => setFormRecord(prev => ({ ...prev, 'Price INR': e.target.value }))}
                    className="w-full rounded-xl bg-surface border border-border pl-8 pr-3 py-2 text-xs text-foreground font-mono font-bold focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground/90 mb-1">Quantity</label>
                <input aria-label="Search filter input" type="number"
                  min="1"
                  value={formRecord.Qty || 1}
                  onChange={e => setFormRecord(prev => ({ ...prev, Qty: Number(e.target.value) || 1 }))}
                  className="w-full rounded-xl bg-surface border border-border px-3 py-2 text-xs text-foreground font-mono font-bold focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </div>

              <Input label="HSN / SAC Code" aria-label="HSN / SAC Code"
                placeholder="e.g. 84713010"
                value={formRecord['HSN / SAC'] || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, 'HSN / SAC': e.target.value }))}
              />

              <Input label="Payment Terms" aria-label="Payment Terms"
                placeholder="e.g. CREDIT 30 DAYS, 100% Against PI"
                value={formRecord['Payment Terms'] || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, 'Payment Terms': e.target.value }))}
              />

              <Input label="Delivery / Dispatch Terms" aria-label="Delivery / Dispatch Terms"
                placeholder="e.g. Free Delivery, Ex-Works"
                value={formRecord['Delivery Terms'] || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, 'Delivery Terms': e.target.value }))}
              />

              <Input label="Warranty Period" aria-label="Warranty Period"
                placeholder="e.g. One Year, 18 Months"
                value={formRecord.Warranty || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, Warranty: e.target.value }))}
              />

              <div className="sm:col-span-3">
                <Input label="Vendor Discount / Remarks" aria-label="Vendor Discount / Remarks"
                  placeholder="e.g. 15% Standard Trade Discount"
                  value={formRecord['Vendor discount'] || ''}
                  onChange={e => setFormRecord(prev => ({ ...prev, 'Vendor discount': e.target.value }))}
                />
              </div>
            </div>
          </div>

          {/* Section 4: Engineering Analysis & Remarks */}
          <div className="p-3.5 rounded-xl bg-surface/80 border border-border space-y-3">
            <div className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider text-xs text-violet-400">
              <Layers className="w-3.5 h-3.5" />
              <span>4. Engineering Categorization & Remarks</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <Input label="Analysis Group" aria-label="Analysis Group"
                placeholder="e.g. Coriolis Mass Flow Meter"
                value={formRecord['Analysis Group'] || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, 'Analysis Group': e.target.value }))}
              />
              <Input label="Analysis Key" aria-label="Analysis Key"
                placeholder="e.g. Emerson - CMF200"
                value={formRecord['Analysis Key'] || ''}
                onChange={e => setFormRecord(prev => ({ ...prev, 'Analysis Key': e.target.value }))}
              />
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-foreground/90 mb-1">
                  Remarks / Engineering Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Flanged ANSI 300#, SS316L wetted parts, dual curved tubes..."
                  value={formRecord.Remarks || ''}
                  onChange={e => setFormRecord(prev => ({ ...prev, Remarks: e.target.value }))}
                  className="w-full rounded-xl bg-surface border border-border px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsRecordModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSavingRecord}
              leftIcon={<Save className="w-4 h-4" />}
            >
              {isCreateMode ? 'Create Quotation Record' : 'Save All Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 7. Delete Single Record Modal */}
      {recordToDelete && (
        <Modal
          isOpen={Boolean(recordToDelete)}
          onClose={() => setRecordToDelete(null)}
          maxWidth="md"
          title="Delete Quotation Record"
          description="Are you sure you want to permanently delete this quotation record?"
        >
          <div className="space-y-4 text-left">
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs space-y-1.5">
              <div className="font-semibold text-rose-300">Quotation to Delete:</div>
              <div>Ref: <span className="font-mono font-bold text-foreground">{recordToDelete['Quote Ref']}</span></div>
              <div>Type: <span className="font-medium text-foreground">{recordToDelete['Instrument Type']}</span></div>
              <div>Manufacturer: <span className="font-medium text-foreground">{recordToDelete.Make}</span></div>
              <div>Price: <span className="font-mono font-bold text-primary">{formatINR(recordToDelete['Price INR'])}</span></div>
            </div>
            <p className="text-xs text-muted-foreground">
              This will remove this quotation line item from the central intelligence repository.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setRecordToDelete(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                isLoading={isDeletingRecord}
                onClick={handleConfirmDeleteSingle}
                leftIcon={<Trash2 className="w-4 h-4" />}
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* 8. Bulk Delete Modal */}
      <Modal
        isOpen={isBulkDeleteModalOpen}
        onClose={() => setIsBulkDeleteModalOpen(false)}
        maxWidth="md"
        title="Delete Selected Quotations"
        description={`Confirm deletion of ${Object.keys(rowSelection).length} quotation records.`}
      >
        <div className="space-y-4 text-left">
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
            You are about to delete <strong>{Object.keys(rowSelection).length}</strong> quotation records simultaneously. This action cannot be reversed.
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsBulkDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={isBulkDeleting}
              onClick={handleConfirmBulkDelete}
              leftIcon={<Trash2 className="w-4 h-4" />}
            >
              Delete Selected
            </Button>
          </div>
        </div>
      </Modal>

      {/* 9. Purge / Delete All Modal */}
      <Modal
        isOpen={isDeleteAllModalOpen}
        onClose={() => setIsDeleteAllModalOpen(false)}
        maxWidth="md"
        title="Purge Entire Quotation Repository"
        description="Permanently delete all quotation records from the central database."
      >
        <div className="space-y-4 text-left">
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 space-y-2">
            <div className="font-bold flex items-center gap-1.5 text-rose-400">
              <AlertTriangle className="w-4 h-4" /> DANGER: ALL DATA WILL BE DELETED
            </div>
            <p>
              This will wipe out all {rawRows.length} quotation records from the database.
            </p>
          </div>
          <div className="space-y-1.5 text-xs">
            <label className="text-muted-foreground block">
              Type <strong className="text-foreground font-mono">DELETE ALL</strong> below to confirm:
            </label>
            <Input aria-label="Confirm deletion text" value={confirmDeleteText}
              onChange={e => setConfirmDeleteText(e.target.value)}
              placeholder="DELETE ALL"
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsDeleteAllModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={confirmDeleteText.trim().toUpperCase() !== 'DELETE ALL'}
              isLoading={isPurgingAll}
              onClick={handleConfirmDeleteAll}
              leftIcon={<Trash2 className="w-4 h-4" />}
            >
              Purge All Quotes
            </Button>
          </div>
        </div>
      </Modal>

      {/* 10. Reset Baseline Seed Data Modal */}
      <Modal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        maxWidth="md"
        title="Restore Baseline Seed Data"
        description="Reset database back to the factory-seeded 66 quotation records."
      >
        <div className="space-y-4 text-left">
          <p className="text-xs text-muted-foreground leading-relaxed">
            This operation will restore the standard initial instrumentation dataset (Emerson, Endress+Hauser, Yokogawa, Gemü). All current records will be replaced with fresh baseline entries.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsResetModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={isResetting}
              onClick={handleConfirmResetData}
              leftIcon={<RotateCcw className="w-4 h-4" />}
            >
              Confirm Restore
            </Button>
          </div>
        </div>
      </Modal>

      {/* 11. Vendor Quote Comparison Matrix Modal */}
      {isCompareModalOpen && (
        <QuoteComparisonModal
          records={customCompareRecords || selectedCompareRecords}
          onClose={() => {
            setIsCompareModalOpen(false);
            setCustomCompareRecords(null);
          }}
          onViewRecord={(rec) => {
            setIsCompareModalOpen(false);
            setCustomCompareRecords(null);
            setSelectedRecord(rec);
          }}
        />
      )}

      {/* 12. Statistical Price Variance & Anomaly Inspector Modal */}
      {selectedAnomaly && (
        <PriceAnomalyModal
          analysis={selectedAnomaly.analysis}
          record={selectedAnomaly.record}
          onClose={() => setSelectedAnomaly(null)}
        />
      )}

      {/* 13. Commercial Validity Extension Request Modal */}
      {selectedValidityExtension && (
        <ValidityExtensionModal
          analysis={selectedValidityExtension}
          onClose={() => setSelectedValidityExtension(null)}
        />
      )}

      {/* 14. Direct Excel & CSV Import Modal */}
      <ExcelImportModal
        isOpen={isExcelImportModalOpen}
        onClose={() => setIsExcelImportModalOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
        }}
      />
    </div>
  );
};
export default SearchPage;
