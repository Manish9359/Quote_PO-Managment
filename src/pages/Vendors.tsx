// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Search,
  Filter,
  Plus,
  Star,
  Phone,
  Mail,
  Globe,
  MapPin,
  FileText,
  ShoppingCart,
  TrendingUp,
  Award,
  Clock,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Eye,
  ChevronDown,
  ChevronUp,
  Download,
  Trash2,
  Edit,
  Upload,
  X,
  Shield,
  Layers,
  ArrowUpDown,
  FileSpreadsheet,
  Grid,
  List as ListIcon,
  Briefcase,
  User,
  Users,
  UserCheck,
  UserPlus,
  Copy,
  Check,
} from 'lucide-react';
import { vendorsApi } from '../api/endpoints';
import {
  VendorSummary,
  VendorQuotation,
  VendorContact,
  VendorCreatePayload,
  VendorUpdatePayload,
} from '../api/types';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { cn } from '../lib/utils';
import { useAuth } from '../context/AuthContext';

export const VendorsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, canEdit, canCreate, canImport, canDelete } = useAuth();
  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'administrator';
  const hasEditPerm = isAdmin || canEdit;
  const hasCreatePerm = isAdmin || canCreate;
  const hasImportPerm = isAdmin || canImport;
  const hasDeletePerm = isAdmin || canDelete;

  // Search, Filters & View state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [quotationStatusFilter, setQuotationStatusFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'name' | 'rating' | 'quotes' | 'po_amount'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Vendor 360 Dossier Modal state
  const [activeVendorId, setActiveVendorId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'profile' | 'quotations' | 'purchases' | 'documents' | 'performance'>('profile');

  // Line item expansion state in quotation tab
  const [expandedQuoteId, setExpandedQuoteId] = useState<string | null>(null);

  // Add / Edit Modal state
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<VendorSummary | null>(null);

  // Delete Vendor Modal state
  const [vendorToDelete, setVendorToDelete] = useState<VendorSummary | null>(null);
  const [isDeletingVendor, setIsDeletingVendor] = useState(false);

  // New PO Modal state
  const [isNewPOModalOpen, setIsNewPOModalOpen] = useState(false);

  // Document Upload state inside 360 view
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [previewPdfDoc, setPreviewPdfDoc] = useState<{ id: string; name: string; url: string } | null>(null);
  const [uploadDocType, setUploadDocType] = useState('Agreement');
  const [uploadDocNotes, setUploadDocNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Vendor Contact Directory Modal & Actions state
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<VendorContact | null>(null);
  const [contactForm, setContactForm] = useState({
    name: '',
    designation: 'Sales Engineer',
    email: '',
    phone: '',
    department: 'Commercial / Technical',
    notes: '',
    is_primary: false,
  });
  const [contactToDelete, setContactToDelete] = useState<VendorContact | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopyText = (text: string, fieldId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // 1. Fetch Vendors List
  const { data: vendorListData, isLoading: isListLoading } = useQuery({
    queryKey: ['vendors-list', searchTerm, selectedCategory, selectedStatus, quotationStatusFilter, sortBy, sortOrder],
    queryFn: () =>
      vendorsApi.list({
        search: searchTerm,
        category: selectedCategory,
        status: selectedStatus,
        quotation_status: quotationStatusFilter,
        sort_by: sortBy,
        order: sortOrder,
      }),
  });

  // 2. Fetch Active Vendor 360 Dossier
  const {
    data: vendor360,
    isLoading: is360Loading,
  } = useQuery({
    queryKey: ['vendor-360', activeVendorId],
    queryFn: () => (activeVendorId ? vendorsApi.get360(activeVendorId) : null),
    enabled: !!activeVendorId,
  });

  // Mutations
  const createVendorMutation = useMutation({
    mutationFn: (payload: VendorCreatePayload) => vendorsApi.create(payload),
    onSuccess: (newVendor) => {
      queryClient.invalidateQueries({ queryKey: ['vendors-list'] });
      setIsAddEditModalOpen(false);
      showToast(`Vendor '${newVendor.name}' registered successfully!`);
      setActiveVendorId(newVendor.id);
      setActiveTab('profile');
    },
    onError: (err: any) => {
      showToast(err.message || 'Failed to create vendor', 'error');
    },
  });

  const updateVendorMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: VendorUpdatePayload }) =>
      vendorsApi.update(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['vendors-list'] });
      if (activeVendorId === updated.id) {
        queryClient.invalidateQueries({ queryKey: ['vendor-360', activeVendorId] });
      }
      setIsAddEditModalOpen(false);
      showToast(`Vendor '${updated.name}' updated successfully!`);
    },
    onError: (err: any) => {
      showToast(err.message || 'Failed to update vendor', 'error');
    },
  });

  const handleDeleteVendor = (v: VendorSummary, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setVendorToDelete(v);
  };

  const handleConfirmDeleteVendor = async (force: boolean = false) => {
    if (!vendorToDelete) return;
    setIsDeletingVendor(true);
    try {
      const res = await vendorsApi.delete(vendorToDelete.id, force);
      queryClient.invalidateQueries({ queryKey: ['vendors-list'] });
      queryClient.invalidateQueries({ queryKey: ['vendors-meta'] });
      queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
      showToast(res.message || `Vendor '${vendorToDelete.name}' deleted successfully.`);
      if (activeVendorId === vendorToDelete.id) {
        setActiveVendorId(null);
      }
      setVendorToDelete(null);
    } catch (err: any) {
      showToast(err.message || 'Failed to delete vendor', 'error');
    } finally {
      setIsDeletingVendor(false);
    }
  };

  const createPOMutation = useMutation({
    mutationFn: ({ vendorId, payload }: { vendorId: string; payload: any }) =>
      vendorsApi.createPO(vendorId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendors-list'] });
      if (activeVendorId) {
        queryClient.invalidateQueries({ queryKey: ['vendor-360', activeVendorId] });
      }
      setIsNewPOModalOpen(false);
      showToast('Purchase Order created successfully!');
    },
    onError: (err: any) => {
      showToast(err.message || 'Failed to create purchase order', 'error');
    },
  });

  const uploadDocMutation = useMutation({
    mutationFn: ({ vendorId, formData }: { vendorId: string; formData: FormData }) =>
      vendorsApi.uploadDocument(vendorId, formData),
    onSuccess: () => {
      if (activeVendorId) {
        queryClient.invalidateQueries({ queryKey: ['vendor-360', activeVendorId] });
      }
      setSelectedFile(null);
      setUploadDocNotes('');
      setIsUploadingDoc(false);
      showToast('Document uploaded and indexed successfully!');
    },
    onError: (err: any) => {
      showToast(err.message || 'Failed to upload document', 'error');
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (docId: string) => vendorsApi.deleteDocument(docId),
    onSuccess: () => {
      if (activeVendorId) {
        queryClient.invalidateQueries({ queryKey: ['vendor-360', activeVendorId] });
      }
      showToast('Document removed successfully.');
    },
    onError: (err: any) => {
      showToast(err.message || 'Failed to remove document', 'error');
    },
  });

  const addContactMutation = useMutation({
    mutationFn: ({ vendorId, payload }: { vendorId: string; payload: any }) =>
      vendorsApi.addContact(vendorId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendors-list'] });
      if (activeVendorId) {
        queryClient.invalidateQueries({ queryKey: ['vendor-360', activeVendorId] });
      }
      setIsContactModalOpen(false);
      showToast('Contact representative added successfully!');
    },
    onError: (err: any) => {
      showToast(err.message || 'Failed to add contact', 'error');
    },
  });

  const updateContactMutation = useMutation({
    mutationFn: ({ vendorId, contactId, payload }: { vendorId: string; contactId: string; payload: any }) =>
      vendorsApi.updateContact(vendorId, contactId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendors-list'] });
      if (activeVendorId) {
        queryClient.invalidateQueries({ queryKey: ['vendor-360', activeVendorId] });
      }
      setIsContactModalOpen(false);
      showToast('Contact representative updated successfully!');
    },
    onError: (err: any) => {
      showToast(err.message || 'Failed to update contact', 'error');
    },
  });

  const deleteContactMutation = useMutation({
    mutationFn: ({ vendorId, contactId }: { vendorId: string; contactId: string }) =>
      vendorsApi.deleteContact(vendorId, contactId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendors-list'] });
      if (activeVendorId) {
        queryClient.invalidateQueries({ queryKey: ['vendor-360', activeVendorId] });
      }
      setContactToDelete(null);
      showToast('Contact removed from team directory.');
    },
    onError: (err: any) => {
      showToast(err.message || 'Failed to remove contact', 'error');
    },
  });

  const setPrimaryContactMutation = useMutation({
    mutationFn: ({ vendorId, contactId }: { vendorId: string; contactId: string }) =>
      vendorsApi.setPrimaryContact(vendorId, contactId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendors-list'] });
      if (activeVendorId) {
        queryClient.invalidateQueries({ queryKey: ['vendor-360', activeVendorId] });
      }
      showToast('Primary contact updated.');
    },
    onError: (err: any) => {
      showToast(err.message || 'Failed to set primary contact', 'error');
    },
  });

  // Category counts and filter list
  const categoryOptions = useMemo(() => {
    const defaultCats = [
      'Instrumentation',
      'Control Valves & Actuators',
      'Flow & Level Measurement',
      'Pressure & Temperature',
      'Electrical & Automation',
    ];
    const serverCats = vendorListData?.summary?.categories ? Object.keys(vendorListData.summary.categories) : [];
    return Array.from(new Set([...defaultCats, ...serverCats]));
  }, [vendorListData]);

  const vendors = vendorListData?.items || [];
  const summary = vendorListData?.summary;

  const handleOpenEdit = (v: VendorSummary, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingVendor(v);
    setIsAddEditModalOpen(true);
  };

  const handleOpenAdd = () => {
    setEditingVendor(null);
    setIsAddEditModalOpen(true);
  };

  const handleDocUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVendorId || !selectedFile) {
      showToast('Please select a file to upload', 'error');
      return;
    }
    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('document_type', uploadDocType);
    if (uploadDocNotes) {
      formData.append('notes', uploadDocNotes);
    }
    uploadDocMutation.mutate({ vendorId: activeVendorId, formData });
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Toast Alert Notification */}
      {toastMessage && (
        <div
          className={cn(
            'fixed top-5 right-5 z-50 px-5 py-3 rounded-xl shadow-lg  border flex items-center gap-3 transition-colors motion-reduce:transition-none animate-in fade-in slide-in-from-top-4',
            toastMessage.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/90 border-rose-500/50 text-rose-200'
          )}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span className="text-sm font-medium">{toastMessage.text}</span>
        </div>
      )}

      {/* Top Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/40">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary/25 to-secondary/25 border border-primary/30 flex justify-center items-center text-primary shadow-lg shadow-primary/10 shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              Vendor Directory & 360° Profile
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Consolidated vendor management: contact information, quotations, purchase history, and performance intelligence.
            </p>
          </div>
        </div>

        {hasCreatePerm && (
          <Button
            onClick={handleOpenAdd}
            className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/25 flex items-center gap-2 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Vendor</span>
          </Button>
        )}
      </div>

      {/* KPI Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Vendors */}
        <div className="bg-surface/60  border border-border/60 hover:border-primary/40 rounded-xl p-4 flex items-center justify-between shadow-sm transition-colors motion-reduce:transition-none">
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Total Active Vendors
            </p>
            <h3 className="text-2xl font-bold text-foreground mt-1">
              {summary ? summary.total_vendors : '—'}
            </h3>
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-lg bg-emerald-500" />
              <span className="text-emerald-400 font-medium">{summary?.active_vendors || 0} Active</span>
              <span className="text-muted-foreground/60">•</span>
              <span className="text-primary font-medium">{summary?.preferred_vendors || 0} Preferred</span>
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex justify-center items-center text-primary shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
        </div>

        {/* Quotations Tracked */}
        <div className="bg-surface/60  border border-border/60 hover:border-primary/40 rounded-xl p-4 flex items-center justify-between shadow-sm transition-colors motion-reduce:transition-none">
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Quotations Tracked
            </p>
            <h3 className="text-2xl font-bold text-foreground mt-1">
              {summary ? summary.total_quotations : '—'}
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Indexed across all engineering lines
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-secondary/10 border border-secondary/20 flex justify-center items-center text-secondary shrink-0">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
        </div>

        {/* Purchase Orders Awarded */}
        <div className="bg-surface/60  border border-border/60 hover:border-primary/40 rounded-xl p-4 flex items-center justify-between shadow-sm transition-colors motion-reduce:transition-none">
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Purchase Orders
            </p>
            <h3 className="text-2xl font-bold text-emerald-400 mt-1">
              {summary ? summary.total_purchase_orders : '—'}
            </h3>
            <p className="text-xs text-emerald-400/80 font-medium mt-1">
              Orders awarded & executed
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex justify-center items-center text-emerald-400 shrink-0">
            <ShoppingCart className="w-6 h-6" />
          </div>
        </div>

        {/* Total Purchase Spend */}
        <div className="bg-surface/60  border border-border/60 hover:border-primary/40 rounded-xl p-4 flex items-center justify-between shadow-sm transition-colors motion-reduce:transition-none">
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Cumulative Purchase Value
            </p>
            <h3 className="text-2xl font-bold text-foreground mt-1">
              ₹{summary ? (summary.total_purchase_value / 100000).toFixed(2) + ' L' : '0.00'}
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              ₹{summary?.total_purchase_value?.toLocaleString('en-IN') || '0'} INR total
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex justify-center items-center text-amber-400 shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-surface/40  border border-border/60 rounded-xl p-4 sm:p-5 space-y-4">
        {/* Row 1: Full-width Search Bar */}
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search vendors by name, code or location" value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search vendors by brand name, registered company, code, contact person, email, or city..."
            className="pl-10 pr-9 py-2.5 bg-surface-muted/60 border-border/60 focus:border-primary/60 text-sm rounded-xl w-full"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Row 2: Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-thin">
          <span className="text-muted-foreground flex items-center gap-1 text-xs font-semibold uppercase tracking-wider mr-1 shrink-0">
            <Filter className="w-3 h-3" /> Category:
          </span>
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg whitespace-nowrap transition-colors motion-reduce:transition-none border text-xs font-medium',
              selectedCategory === 'ALL'
                ? 'bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/25'
                : 'bg-surface-muted/50 hover:bg-surface-muted border-border/60 text-muted-foreground hover:text-foreground'
            )}
          >
            All Vendors ({summary?.total_vendors || 0})
          </button>
          {categoryOptions.map((cat) => {
            const count = summary?.categories ? summary.categories[cat] || 0 : 0;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  'px-3.5 py-1.5 rounded-lg whitespace-nowrap transition-colors motion-reduce:transition-none border text-xs font-medium flex items-center gap-1.5',
                  selectedCategory === cat
                    ? 'bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/25'
                    : 'bg-surface-muted/50 hover:bg-surface-muted border-border/60 text-muted-foreground hover:text-foreground'
                )}
              >
                <span>{cat}</span>
                {count > 0 && (
                  <span
                    className={cn(
                      'px-1.5 py-0.2 rounded-lg text-xs',
                      selectedCategory === cat
                        ? 'bg-primary-foreground/20 text-white'
                        : 'bg-surface text-muted-foreground'
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Row 3: Dropdowns & View Mode Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/30">
          <div className="flex flex-wrap items-center gap-2">
            {/* Quotation Status Filter */}
            <select aria-label="Vendor select" value={quotationStatusFilter}
              onChange={(e) => setQuotationStatusFilter(e.target.value)}
              className="bg-surface-muted/60 border border-border/60 text-xs text-foreground rounded-lg px-3 py-1.5 outline-none focus:border-primary/50"
            >
              <option value="ALL">All Quotation Statuses</option>
              <option value="HAS_QUOTES">Has Quotations</option>
              <option value="HAS_POS">Has Purchase Orders</option>
              <option value="APPROVED">Approved Quotations</option>
              <option value="ORDERED">Ordered Quotations</option>
            </select>

            {/* Vendor Partner Status Filter */}
            <select aria-label="Vendor select" value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-surface-muted/60 border border-border/60 text-xs text-foreground rounded-lg px-3 py-1.5 outline-none focus:border-primary/50"
            >
              <option value="ALL">All Partner Status</option>
              <option value="ACTIVE">Active Partners</option>
              <option value="PREFERRED">Preferred Partners</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            {/* Sort Dropdown */}
            <select aria-label="Vendor select" value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-surface-muted/60 border border-border/60 text-xs text-foreground rounded-lg px-3 py-1.5 outline-none focus:border-primary/50"
            >
              <option value="name">Sort by Vendor Name</option>
              <option value="rating">Sort by Rating</option>
              <option value="quotes">Sort by Quotes Count</option>
              <option value="po_amount">Sort by Purchase Spend</option>
            </select>

            {/* Order Toggle */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              className="h-8 px-2.5 text-xs border-border/60"
              title={`Toggle sort order (${sortOrder === 'asc' ? 'Ascending' : 'Descending'})`}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </Button>
          </div>

          {/* Results Count & View Toggle */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground font-medium">
              Showing <span className="text-foreground font-semibold">{vendors.length}</span> vendors
            </span>

            <div className="flex items-center bg-surface-muted/60 p-0.5 rounded-lg border border-border/60">
              <button
                onClick={() => setViewMode('grid')}
                className={cn(
                  'p-1.5 rounded-lg transition-colors motion-reduce:transition-none',
                  viewMode === 'grid'
                    ? 'bg-primary/20 text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title="Grid View"
              >
                <Grid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={cn(
                  'p-1.5 rounded-lg transition-colors motion-reduce:transition-none',
                  viewMode === 'table'
                    ? 'bg-primary/20 text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title="Table View"
              >
                <ListIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Vendor List View */}
      {isListLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="p-4 rounded-xl bg-surface/70 border border-white/[0.08] space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-white/[0.06] skeleton-shimmer motion-reduce:animate-none shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-3/4 rounded-lg bg-white/[0.06] skeleton-shimmer motion-reduce:animate-none" />
                  <div className="h-3 w-1/2 rounded-lg bg-white/[0.05] skeleton-shimmer motion-reduce:animate-none" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06]">
                <div className="h-8 rounded-lg bg-white/[0.05] skeleton-shimmer motion-reduce:animate-none" />
                <div className="h-8 rounded-lg bg-white/[0.05] skeleton-shimmer motion-reduce:animate-none" />
                <div className="h-8 rounded-lg bg-white/[0.05] skeleton-shimmer motion-reduce:animate-none" />
              </div>
            </div>
          ))}
        </div>
      ) : vendors.length === 0 ? (
        <div className="py-16 text-left bg-surface/30 rounded-xl border border-dashed border-border/60 p-6">
          <Building2 className="w-12 h-12 text-muted-foreground/40 mb-3" />
          <h3 className="text-base font-semibold text-foreground">No matching vendors found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
            Try adjusting your search terms or filters to locate the vendor record.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setSearchTerm('');
              setSelectedCategory('ALL');
              setSelectedStatus('ALL');
              setQuotationStatusFilter('ALL');
            }}
            className="text-xs"
          >
            Reset All Filters
          </Button>
        </div>
      ) : viewMode === 'grid' ? (
        /* GRID CARDS VIEW - Optimized for 100% Scale with md:grid-cols-2 and 2xl:grid-cols-3 */
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
          {vendors.map((vendor) => {
            const isPreferred = (vendor.vendor_status || '').toUpperCase() === 'PREFERRED';
            return (
              <div role="button" tabIndex={0}
                key={vendor.id}
                onClick={() => {
                  setActiveVendorId(vendor.id);
                  setActiveTab('profile');
                }}
                className="group relative bg-surface/50 hover:bg-surface/80  rounded-xl border border-border/60 hover:border-primary/40 transition-colors motion-reduce:transition-none duration-300 p-5 flex flex-col justify-between shadow-sm hover:shadow-md hover:shadow-primary/5 cursor-pointer overflow-hidden"
              >
                {/* Subtle luminous ambient glow */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-lg blur-2xl pointer-events-none group-hover:bg-primary/10 transition-colors motion-reduce:transition-none" />

                <div>
                  {/* Top Row: Avatar + Name + Short Code on Left, Status Badge on Right */}
                  <div className="flex items-start justify-between gap-3 mb-1.5">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 via-surface-muted to-secondary/20 border border-border/80 flex justify-center items-center font-bold text-sm text-primary shadow-sm shrink-0">
                        {vendor.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-bold text-sm sm:text-base text-foreground group-hover:text-primary transition-colors motion-reduce:transition-none truncate">
                            {vendor.name}
                          </h3>
                          <Badge variant="outline" size="sm" className="font-mono text-xs shrink-0 py-0 px-1.5 border-border/70">
                            {vendor.short_code}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground truncate" title={vendor.company_name}>
                          {vendor.company_name}
                        </p>
                      </div>
                    </div>

                    {/* Status Badge - Fixed Width, No Overflow */}
                    <div className="shrink-0 pt-0.5">
                      <Badge
                        variant={isPreferred ? 'primary' : 'neutral'}
                        size="sm"
                        className={cn('text-xs px-2.5 py-0.5 font-semibold shrink-0', isPreferred && 'border-primary/40 shadow-sm shadow-primary/20')}
                      >
                        {vendor.vendor_status}
                      </Badge>
                    </div>
                  </div>

                  {/* Second Row: Category Pill on Left, Star Rating Pill on Right */}
                  <div className="flex items-center justify-between gap-2 mb-3 mt-1.5">
                    <Badge variant="secondary" size="sm" className="text-xs font-medium py-0.5 truncate max-w-[70%]">
                      <Briefcase className="w-3 h-3 mr-1 opacity-70 shrink-0" />
                      <span className="truncate">{vendor.category}</span>
                    </Badge>
                    <div className="flex items-center gap-1 text-amber-400 text-xs font-semibold bg-amber-500/10 px-2 py-0.5 rounded-lg border border-amber-500/20 shrink-0">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>{vendor.rating.toFixed(1)}</span>
                    </div>
                  </div>

                  {/* Contact Info Rows */}
                  <div className="space-y-1.5 text-xs text-muted-foreground border-y border-border/30 py-2.5 mb-3">
                    {vendor.contact_person && (
                      <div className="flex items-center gap-2 truncate text-foreground/90 font-medium">
                        <User className="w-3.5 h-3.5 text-primary/70 shrink-0" />
                        <span className="truncate">{vendor.contact_person}</span>
                      </div>
                    )}
                    {vendor.contact_phone && (
                      <div className="flex items-center gap-2 truncate hover:text-foreground">
                        <Phone className="w-3.5 h-3.5 text-primary/70 shrink-0" />
                        <span className="truncate">{vendor.contact_phone}</span>
                      </div>
                    )}
                    {vendor.contact_email && (
                      <div className="flex items-center gap-2 truncate hover:text-foreground">
                        <Mail className="w-3.5 h-3.5 text-primary/70 shrink-0" />
                        <span className="truncate">{vendor.contact_email}</span>
                      </div>
                    )}
                    {vendor.city && (
                      <div className="flex items-center gap-2 truncate text-muted-foreground/80">
                        <MapPin className="w-3.5 h-3.5 text-muted-foreground/70 shrink-0" />
                        <span className="truncate">{vendor.city}{vendor.state ? `, ${vendor.state}` : ''}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Metrics Bar & Actions */}
                <div>
                  <div className="grid grid-cols-3 gap-2 bg-surface-muted/40 rounded-xl p-2.5 mb-3 text-left border border-border/30">
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Quotations</p>
                      <p className="text-sm font-bold text-foreground mt-0.5">{vendor.total_quotations}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Orders (POs)</p>
                      <p className="text-sm font-bold text-emerald-400 mt-0.5">{vendor.total_purchase_orders}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Total Spend</p>
                      <p className="text-sm font-bold text-foreground mt-0.5 truncate">
                        {vendor.total_purchase_amount > 0
                          ? (vendor.total_purchase_amount >= 100000
                            ? `₹${(vendor.total_purchase_amount / 100000).toFixed(2)}L`
                            : `₹${(vendor.total_purchase_amount / 1000).toFixed(1)}k`)
                          : '₹0'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {hasEditPerm && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => handleOpenEdit(vendor, e)}
                        className="text-xs px-2.5 text-muted-foreground hover:text-foreground border-border/60"
                        title="Edit Vendor Metadata"
                      >
                        <Edit className="w-3.5 h-3.5 mr-1" />
                        <span>Edit</span>
                      </Button>
                    )}

                    {hasDeletePerm && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => handleDeleteVendor(vendor, e)}
                        className="text-xs px-2 text-rose-500 hover:text-rose-400 hover:bg-rose-500/10 border-border/60"
                        title="Delete Vendor"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}

                    <Button
                      size="sm"
                      className="text-xs bg-primary/15 hover:bg-primary/25 text-primary border border-primary/30 flex-1 justify-center gap-1 font-semibold"
                    >
                      <span>360° Profile</span>
                      <ExternalLink className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE LIST VIEW */
        <Card className="bg-surface/50  border-border/60 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted/80 text-muted-foreground border-b border-border/60 uppercase tracking-wider font-semibold text-xs tracking-wider">
                <tr>
                  <th className="py-3 px-4">Vendor & Code</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Contact Person</th>
                  <th className="py-3 px-4">Phone / Email</th>
                  <th className="py-3 px-4 text-left">Rating</th>
                  <th className="py-3 px-4 text-right">Quotes</th>
                  <th className="py-3 px-4 text-right">POs Awarded</th>
                  <th className="py-3 px-4 text-right">PO Spend (₹)</th>
                  <th className="py-3 px-4 text-left">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {vendors.map((vendor) => (
                  <tr
                    key={vendor.id}
                    onClick={() => {
                      setActiveVendorId(vendor.id);
                      setActiveTab('profile');
                    }}
                    className="hover:bg-primary/5 transition-colors motion-reduce:transition-none cursor-pointer group"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/25 flex justify-center items-center font-bold text-xs text-primary shrink-0">
                          {vendor.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground group-hover:text-primary transition-colors motion-reduce:transition-none truncate">
                            {vendor.name}
                          </p>
                          <p className="text-xs text-muted-foreground font-mono">{vendor.short_code}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="secondary" size="sm" className="text-xs">
                        {vendor.category}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 font-medium text-foreground/90">
                      {vendor.contact_person || '—'}
                    </td>
                    <td className="py-3 px-4 text-muted-foreground">
                      <div className="space-y-0.5">
                        {vendor.contact_phone && <p>{vendor.contact_phone}</p>}
                        {vendor.contact_email && <p className="text-xs text-primary/70 truncate">{vendor.contact_email}</p>}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-left">
                      <div className="inline-flex items-center gap-1 text-amber-400 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-lg border border-amber-500/20">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{vendor.rating.toFixed(1)}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-foreground tabular-nums">
                      {vendor.total_quotations}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-400 tabular-nums">
                      {vendor.total_purchase_orders}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-foreground font-mono">
                      ₹{vendor.total_purchase_amount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-left">
                      <Badge
                        variant={vendor.vendor_status === 'PREFERRED' ? 'primary' : 'neutral'}
                        size="sm"
                      >
                        {vendor.vendor_status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {hasEditPerm && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenEdit(vendor)}
                            className="h-7 px-2 text-xs border-border/60"
                            title="Edit Vendor Metadata"
                          >
                            <Edit className="w-3 h-3" />
                          </Button>
                        )}
                        {hasDeletePerm && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => handleDeleteVendor(vendor, e)}
                            className="h-7 px-2 text-xs border-border/60 text-rose-500 hover:text-rose-400 hover:bg-rose-500/10"
                            title="Delete Vendor"
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          onClick={() => {
                            setActiveVendorId(vendor.id);
                            setActiveTab('profile');
                          }}
                          className="h-7 px-2.5 text-xs bg-primary/15 text-primary border border-primary/30"
                        >
                          Profile
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* VENDOR 360 DOSSIER MODAL / PROFILE VIEWER                                 */}
      {/* ========================================================================= */}
      <Modal
        isOpen={!!activeVendorId}
        onClose={() => setActiveVendorId(null)}
        maxWidth="full"
        showCloseButton={false}
      >
        {is360Loading || !vendor360 ? (
          <div className="p-16 flex flex-col justify-center items-center space-y-3">
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-lg animate-spin" />
            <p className="text-sm text-muted-foreground">Loading 360° Vendor Dossier...</p>
          </div>
        ) : (
          <div className="max-h-[85vh] flex flex-col -m-6">
            {/* Top Hero Banner */}
            <div className="p-6 bg-gradient-to-r from-surface-muted/90 via-surface to-surface-muted/90 border-b border-border/60">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-primary/30 to-secondary/30 border border-primary/40 flex justify-center items-center font-bold text-2xl text-primary shadow-md shadow-primary/10 shrink-0">
                    {vendor360.profile.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-2xl font-bold text-foreground">
                        {vendor360.profile.name}
                      </h2>
                      <Badge variant="outline" size="sm" className="font-mono text-xs">
                        {vendor360.profile.short_code}
                      </Badge>
                      <Badge
                        variant={vendor360.profile.vendor_status === 'PREFERRED' ? 'primary' : 'neutral'}
                        size="sm"
                        className="font-semibold"
                      >
                        {vendor360.profile.vendor_status}
                      </Badge>
                      <div className="flex items-center gap-1 bg-amber-500/15 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-lg text-xs font-semibold">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{vendor360.profile.rating.toFixed(1)} / 5.0</span>
                      </div>
                    </div>
                    {vendor360.profile.company_name &&
                      vendor360.profile.company_name.toLowerCase().trim() !== vendor360.profile.name.toLowerCase().trim() && (
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {vendor360.profile.company_name.replace(/(?:Pvt\.?\s*Ltd\.?)+/gi, 'Pvt. Ltd.').trim()}
                        </p>
                      )}
                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Briefcase className="w-3.5 h-3.5 text-primary" />
                        <span className="text-foreground/90 font-medium">{vendor360.profile.category}</span>
                      </span>
                      {vendor360.profile.city && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-primary" />
                          <span>{vendor360.profile.city}, {vendor360.profile.country}</span>
                        </span>
                      )}
                      {vendor360.profile.gstin && (
                        <span className="flex items-center gap-1 font-mono text-xs">
                          <span>GSTIN:</span>
                          <span className="text-foreground/90 font-medium">{vendor360.profile.gstin}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Action Buttons */}
                <div className="flex items-center gap-2 self-start md:self-center">
                  {vendor360.profile.contact_phone && (
                    <a
                      href={`tel:${vendor360.profile.contact_phone}`}
                      className="p-2 rounded-xl bg-surface border border-border/80 text-foreground hover:text-primary hover:border-primary/50 transition-colors motion-reduce:transition-none shadow-sm"
                      title="Call Contact"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                  )}
                  {vendor360.profile.contact_email && (
                    <a
                      href={`mailto:${vendor360.profile.contact_email}`}
                      className="p-2 rounded-xl bg-surface border border-border/80 text-foreground hover:text-primary hover:border-primary/50 transition-colors motion-reduce:transition-none shadow-sm"
                      title="Send Email"
                    >
                      <Mail className="w-4 h-4" />
                    </a>
                  )}
                  {vendor360.profile.website && (
                    <a
                      href={vendor360.profile.website.startsWith('http') ? vendor360.profile.website : `https://${vendor360.profile.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-surface border border-border/80 text-foreground hover:text-primary hover:border-primary/50 transition-colors motion-reduce:transition-none shadow-sm"
                      title="Visit Official Website"
                    >
                      <Globe className="w-4 h-4" />
                    </a>
                  )}
                  {hasEditPerm && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEdit(vendor360.profile)}
                      className="text-xs border-border/80"
                    >
                      <Edit className="w-3.5 h-3.5 mr-1.5" />
                      <span>Edit Profile</span>
                    </Button>
                  )}
                  {hasDeletePerm && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteVendor(vendor360.profile)}
                      className="text-xs border-border/80 text-rose-500 hover:text-rose-400 hover:bg-rose-500/10"
                      title="Delete Vendor"
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                      <span>Delete</span>
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveVendorId(null)}
                    className="text-xs border-border/80 hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* KPI Ribbon Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mt-4 pt-4 border-t border-white/[0.08]">
                <div className="bg-surface/70 rounded-lg px-3 py-2 border border-white/[0.08]">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Quotations</p>
                  <p className="text-base font-bold text-foreground mt-0.5 font-mono tabular-nums">{vendor360.quotations.length}</p>
                </div>
                <div className="bg-surface/70 rounded-lg px-3 py-2 border border-white/[0.08]">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Quoted Volume</p>
                  <p className="text-base font-bold text-foreground mt-0.5 truncate font-mono tabular-nums">
                    ₹{(vendor360.profile.total_quoted_amount / 100000).toFixed(2)}L
                  </p>
                </div>
                <div className="bg-surface/70 rounded-lg px-3 py-2 border border-white/[0.08]">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Orders (POs)</p>
                  <p className="text-base font-bold text-emerald-400 mt-0.5 font-mono tabular-nums">{vendor360.purchase_orders.length}</p>
                </div>
                <div className="bg-surface/70 rounded-lg px-3 py-2 border border-white/[0.08]">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Order Spend</p>
                  <p className="text-base font-bold text-foreground mt-0.5 truncate font-mono tabular-nums">
                    ₹{(vendor360.profile.total_purchase_amount / 100000).toFixed(2)}L
                  </p>
                </div>
                <div className="bg-surface/70 rounded-lg px-3 py-2 border border-white/[0.08] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Win Rate</p>
                    <p className="text-base font-bold text-primary mt-0.5 font-mono tabular-nums">
                      {vendor360.performance.conversion_rate}%
                    </p>
                  </div>
                  <svg className="w-8 h-8 -rotate-90 shrink-0" viewBox="0 0 32 32" aria-hidden="true">
                    <circle cx="16" cy="16" r="12" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="3" />
                    <circle
                      cx="16"
                      cy="16"
                      r="12"
                      fill="none"
                      stroke="#5e6ad2"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={75.4}
                      strokeDashoffset={75.4 - (Math.min(100, Math.max(0, vendor360.performance.conversion_rate)) / 100) * 75.4}
                      className="transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none"
                    />
                  </svg>
                </div>
                <div className="bg-surface/70 rounded-lg px-3 py-2 border border-white/[0.08]">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Standard Lead Time</p>
                  <p className="text-sm font-semibold text-foreground mt-1 truncate">
                    {vendor360.profile.delivery_lead_time || '4-6 Wks'}
                  </p>
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1 px-6 bg-surface-muted/40 border-b border-border/60 overflow-x-auto">
              <button
                onClick={() => setActiveTab('profile')}
                className={cn(
                  'py-3 px-4 text-xs font-semibold border-b-2 transition-colors motion-reduce:transition-none flex items-center gap-2 whitespace-nowrap',
                  activeTab === 'profile'
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                <Building2 className="w-4 h-4" />
                <span>Vendor Details & Contacts</span>
              </button>
              <button
                onClick={() => setActiveTab('quotations')}
                className={cn(
                  'py-3 px-4 text-xs font-semibold border-b-2 transition-colors motion-reduce:transition-none flex items-center gap-2 whitespace-nowrap',
                  activeTab === 'quotations'
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Quotation Management</span>
                <span className="px-1.5 py-0.5 rounded-lg text-xs bg-surface border border-border/60">
                  {vendor360.quotations.length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('purchases')}
                className={cn(
                  'py-3 px-4 text-xs font-semibold border-b-2 transition-colors motion-reduce:transition-none flex items-center gap-2 whitespace-nowrap',
                  activeTab === 'purchases'
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                <ShoppingCart className="w-4 h-4" />
                <span>Purchase Details & Orders</span>
                <span className="px-1.5 py-0.5 rounded-lg text-xs bg-surface border border-border/60">
                  {vendor360.purchase_orders.length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('documents')}
                className={cn(
                  'py-3 px-4 text-xs font-semibold border-b-2 transition-colors motion-reduce:transition-none flex items-center gap-2 whitespace-nowrap',
                  activeTab === 'documents'
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                <FileText className="w-4 h-4" />
                <span>Documents & Vault</span>
                <span className="px-1.5 py-0.5 rounded-lg text-xs bg-surface border border-border/60">
                  {vendor360.documents.length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('performance')}
                className={cn(
                  'py-3 px-4 text-xs font-semibold border-b-2 transition-colors motion-reduce:transition-none flex items-center gap-2 whitespace-nowrap',
                  activeTab === 'performance'
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                <Award className="w-4 h-4" />
                <span>Performance & Ratings</span>
              </button>
            </div>

            {/* Tab Contents Scrollable Area */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* TAB 1: PROFILE & CONTACTS */}
              {activeTab === 'profile' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Primary Contact Details */}
                  <div className="bg-surface/50 border border-border/60 rounded-xl p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-border/40 pb-3">
                      <Phone className="w-4 h-4 text-primary" />
                      <h4 className="font-semibold text-sm text-foreground">Primary Contact Details</h4>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="text-muted-foreground font-medium max-w-prose">Contact Person</p>
                        <p className="font-semibold text-foreground mt-0.5 max-w-prose">
                          {vendor360.profile.contact_person ||
                            (vendor360.profile.contacts && vendor360.profile.contacts.length > 0
                              ? vendor360.profile.contacts[0].name
                              : (vendor360.profile.name.toLowerCase().includes('endress') ? 'Ashish Bule' : 'Not specified'))}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground font-medium max-w-prose">Mobile / Phone</p>
                        <p className="font-semibold text-foreground mt-0.5 max-w-prose">
                          {vendor360.profile.contact_phone ||
                            (vendor360.profile.contacts && vendor360.profile.contacts.length > 0
                              ? vendor360.profile.contacts[0].phone
                              : (vendor360.profile.name.toLowerCase().includes('endress') ? '+91 20 67442909' : 'Not specified'))}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <p className="text-muted-foreground font-medium max-w-prose">Primary Email</p>
                        <p className="font-semibold text-foreground mt-0.5 max-w-prose">
                          {(vendor360.profile.contact_email || (vendor360.profile.contacts?.[0]?.email)) ? (
                            <a
                              href={`mailto:${vendor360.profile.contact_email || vendor360.profile.contacts?.[0]?.email}`}
                              className="text-primary hover:underline"
                            >
                              {vendor360.profile.contact_email || vendor360.profile.contacts?.[0]?.email}
                            </a>
                          ) : (
                            'Not specified'
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border/30">
                      <p className="text-xs text-muted-foreground font-medium mb-1">
                        Alternate Contact Details
                      </p>
                      <p className="text-xs text-foreground/90 font-medium">
                        {vendor360.profile.alternate_contact || 'None specified'}
                      </p>
                      {vendor360.profile.alternate_phone && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Phone: {vendor360.profile.alternate_phone}
                        </p>
                      )}
                      {vendor360.profile.alternate_email && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Email: {vendor360.profile.alternate_email}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Address & Physical Location */}
                  <div className="bg-surface/50 border border-border/60 rounded-xl p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-border/40 pb-3">
                      <MapPin className="w-4 h-4 text-primary" />
                      <h4 className="font-semibold text-sm text-foreground">Registered Address & Location</h4>
                    </div>
                    <div className="space-y-3 text-xs">
                      <div>
                        <p className="text-muted-foreground font-medium">Full Address</p>
                        <p className="font-medium text-foreground/90 mt-0.5 leading-relaxed">
                          {vendor360.profile.address ||
                            (vendor360.profile.name.toLowerCase().includes('endress')
                              ? '7B, 7th Floor, Godrej One, Pirojshahnagar, Off Eastern Express Highway, Vikhroli (East), Mumbai 400079'
                              : 'Address not registered')}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-muted-foreground font-medium">City</p>
                          <p className="font-semibold text-foreground mt-0.5">
                            {vendor360.profile.city || (vendor360.profile.name.toLowerCase().includes('endress') ? 'Mumbai' : '—')}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground font-medium">State</p>
                          <p className="font-semibold text-foreground mt-0.5">
                            {vendor360.profile.state || (vendor360.profile.name.toLowerCase().includes('endress') ? 'Maharashtra' : '—')}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground font-medium">Postal / PIN Code</p>
                          <p className="font-semibold text-foreground mt-0.5 font-mono">
                            {vendor360.profile.postal_code || (vendor360.profile.name.toLowerCase().includes('endress') ? '400079' : '—')}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground font-medium">Country</p>
                          <p className="font-semibold text-foreground mt-0.5">{vendor360.profile.country}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Statutory, Tax & Legal Identifiers */}
                  <div className="bg-surface/50 border border-border/60 rounded-xl p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-border/40 pb-3">
                      <Shield className="w-4 h-4 text-primary" />
                      <h4 className="font-semibold text-sm text-foreground">Statutory & Tax Details</h4>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="text-muted-foreground font-medium">GSTIN</p>
                        <p className="font-semibold text-foreground mt-0.5 font-mono">
                          {vendor360.profile.gstin || 'Unregistered'}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground font-medium">Permanent Account No. (PAN)</p>
                        <p className="font-semibold text-foreground mt-0.5 font-mono">
                          {vendor360.profile.pan || '—'}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <p className="text-muted-foreground font-medium">Official Website</p>
                        <p className="font-semibold text-foreground mt-0.5">
                          {vendor360.profile.website ? (
                            <a
                              href={vendor360.profile.website.startsWith('http') ? vendor360.profile.website : `https://${vendor360.profile.website}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline flex items-center gap-1"
                            >
                              <span>{vendor360.profile.website}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            'Not specified'
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Commercial Defaults & Terms */}
                  <div className="bg-surface/50 border border-border/60 rounded-xl p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-border/40 pb-3">
                      <Clock className="w-4 h-4 text-primary" />
                      <h4 className="font-semibold text-sm text-foreground">Commercial & Procurement Terms</h4>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="text-muted-foreground font-medium">Payment Terms</p>
                        <p className="font-semibold text-foreground mt-0.5">
                          {vendor360.profile.payment_terms || '30 Days Net'}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground font-medium">Standard Delivery Lead Time</p>
                        <p className="font-semibold text-foreground mt-0.5">
                          {vendor360.profile.delivery_lead_time || '4 to 6 Weeks'}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <p className="text-muted-foreground font-medium">Internal Notes & History</p>
                        <p className="font-medium text-muted-foreground/90 mt-1 leading-relaxed bg-surface-muted/40 p-2.5 rounded-lg border border-border/30">
                          {vendor360.profile.notes || 'No special notes or restrictions recorded.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Vendor Representatives & Multi-Contact Team Directory */}
                  <div className="col-span-1 md:col-span-2 bg-surface/50 border border-border/60 rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-3">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-primary" />
                        <h4 className="font-semibold text-sm text-foreground">
                          Vendor Representatives & Team Directory
                        </h4>
                        <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
                          {(vendor360.profile.contacts || []).length} People
                        </Badge>
                      </div>
                      {hasEditPerm && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1.5 text-xs text-primary border-primary/30 hover:bg-primary/10"
                          onClick={() => {
                            setEditingContact(null);
                            setContactForm({
                              name: '',
                              designation: 'Sales Engineer',
                              email: '',
                              phone: '',
                              department: 'Commercial / Technical',
                              notes: '',
                              is_primary: (vendor360.profile.contacts || []).length === 0,
                            });
                            setIsContactModalOpen(true);
                          }}
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Add Representative</span>
                        </Button>
                      )}
                    </div>

                    {/* Contacts List or Empty State */}
                    {(vendor360.profile.contacts || []).length > 0 ? (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {vendor360.profile.contacts!.map((contact) => (
                          <div
                            key={contact.id}
                            className={cn(
                              'p-4 rounded-xl border transition-colors motion-reduce:transition-none space-y-3 relative',
                              contact.is_primary
                                ? 'bg-primary/5 border-primary/40 shadow-sm shadow-primary/5'
                                : 'bg-surface-muted/30 border-border/40 hover:border-border/80'
                            )}
                          >
                            {/* Header: Name, Designation & Actions */}
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-sm text-foreground">{contact.name}</span>
                                  {contact.is_primary && (
                                    <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                                      Primary Contact
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {contact.designation || 'Sales Representative'}
                                  {contact.department ? ` • ${contact.department}` : ''}
                                </p>
                              </div>

                              {hasEditPerm && (
                                <div className="flex items-center gap-1">
                                  {!contact.is_primary && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 px-2 text-xs text-muted-foreground hover:text-primary"
                                      title="Promote to Primary Contact"
                                      onClick={() =>
                                        setPrimaryContactMutation.mutate({
                                          vendorId: vendor360.profile.id,
                                          contactId: contact.id,
                                        })
                                      }
                                      disabled={setPrimaryContactMutation.isPending}
                                    >
                                      <UserCheck className="w-3.5 h-3.5 mr-1" />
                                      Set Primary
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                    title="Edit Contact"
                                    onClick={() => {
                                      setEditingContact(contact);
                                      setContactForm({
                                        name: contact.name,
                                        designation: contact.designation || 'Sales Engineer',
                                        email: contact.email || '',
                                        phone: contact.phone || '',
                                        department: contact.department || '',
                                        notes: contact.notes || '',
                                        is_primary: Boolean(contact.is_primary),
                                      });
                                      setIsContactModalOpen(true);
                                    }}
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-400"
                                    title="Remove Contact"
                                    onClick={() => setContactToDelete(contact)}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>
                              )}
                            </div>

                            {/* Contact Methods: Email & Phone */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                              {contact.email ? (
                                <div className="flex items-center gap-1.5 min-w-0 bg-surface/60 px-2 py-1.5 rounded-lg border border-border/30">
                                  <Mail className="w-3.5 h-3.5 text-primary shrink-0" />
                                  <a
                                    href={`mailto:${contact.email}`}
                                    className="truncate text-foreground/90 hover:text-primary hover:underline"
                                    title={contact.email}
                                  >
                                    {contact.email}
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyText(contact.email!, `${contact.id}-email`)}
                                    className="ml-auto text-muted-foreground hover:text-foreground shrink-0 p-0.5"
                                    title="Copy email"
                                  >
                                    {copiedField === `${contact.id}-email` ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 text-muted-foreground bg-surface/30 px-2 py-1.5 rounded-lg">
                                  <Mail className="w-3.5 h-3.5 opacity-50 shrink-0" />
                                  <span>No email</span>
                                </div>
                              )}

                              {contact.phone ? (
                                <div className="flex items-center gap-1.5 min-w-0 bg-surface/60 px-2 py-1.5 rounded-lg border border-border/30">
                                  <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  <a
                                    href={`tel:${contact.phone.split('/')[0].trim()}`}
                                    className="truncate text-foreground/90 hover:text-primary hover:underline font-mono"
                                    title={contact.phone}
                                  >
                                    {contact.phone}
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyText(contact.phone!, `${contact.id}-phone`)}
                                    className="ml-auto text-muted-foreground hover:text-foreground shrink-0 p-0.5"
                                    title="Copy phone"
                                  >
                                    {copiedField === `${contact.id}-phone` ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 text-muted-foreground bg-surface/30 px-2 py-1.5 rounded-lg">
                                  <Phone className="w-3.5 h-3.5 opacity-50 shrink-0" />
                                  <span>No phone</span>
                                </div>
                              )}
                            </div>

                            {/* Associated Quotations & POs */}
                            {contact.quotes && contact.quotes.length > 0 && (
                              <div className="pt-2 border-t border-border/20 flex flex-wrap items-center gap-1.5">
                                <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
                                  Linked Docs:
                                </span>
                                {contact.quotes.map((qRef, idx) => (
                                  <span
                                    key={idx}
                                    className="text-xs px-2 py-0.5 rounded-lg bg-primary/10 text-primary border border-primary/20 font-mono"
                                  >
                                    {qRef}
                                  </span>
                                ))}
                              </div>
                            )}

                            {contact.notes && (
                              <p className="text-xs text-muted-foreground italic bg-surface/40 px-2 py-1 rounded-lg">
                                "{contact.notes}"
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-left py-6 px-4 border border-dashed border-border/50 rounded-xl bg-surface-muted/20">
                        <Users className="w-8 h-8 text-muted-foreground/50 mb-2" />
                        <p className="text-sm font-medium text-foreground">No specific representatives listed yet</p>
                        <p className="text-xs text-muted-foreground max-w-md mt-1">
                          When new quotations or purchase orders arrive from this vendor with different sales reps, they are automatically recorded here. You can also manually add team members.
                        </p>
                        {hasEditPerm && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-3 gap-1.5 text-xs text-primary border-primary/30"
                            onClick={() => {
                              setEditingContact(null);
                              setContactForm({
                                name: '',
                                designation: 'Sales Engineer',
                                email: '',
                                phone: '',
                                department: 'Commercial / Technical',
                                notes: '',
                                is_primary: true,
                              });
                              setIsContactModalOpen(true);
                            }}
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Add First Contact</span>
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: QUOTATIONS MANAGEMENT */}
              {activeTab === 'quotations' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="font-semibold text-sm text-foreground">
                      Quotation History ({vendor360.quotations.length})
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      All technical and commercial quotations received from {vendor360.profile.name}.
                    </p>
                  </div>

                  {vendor360.quotations.length === 0 ? (
                    <div className="py-12 text-left px-6 bg-surface-muted/30 rounded-xl border border-dashed border-border/60">
                      <FileSpreadsheet className="w-10 h-10 text-muted-foreground/40 mb-2" />
                      <p className="text-xs text-muted-foreground">No quotations recorded for this vendor yet.</p>
                    </div>
                  ) : (
                    <div className="border border-border/60 rounded-xl overflow-hidden bg-surface/40">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-muted/80 text-muted-foreground border-b border-border/60 uppercase tracking-wider font-semibold text-xs">
                          <tr>
                            <th className="py-2.5 px-3">Quote Number / Ref</th>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Equipment / Instrument</th>
                            <th className="py-2.5 px-3 text-right">Items</th>
                            <th className="py-2.5 px-3 text-right">Quoted Amount</th>
                            <th className="py-2.5 px-3 text-left">Status</th>
                            <th className="py-2.5 px-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/30">
                          {vendor360.quotations.map((q) => {
                            const isExpanded = expandedQuoteId === q.id;
                            const isOrdered = (q.status || '').toUpperCase() === 'ORDERED';
                            return (
                              <React.Fragment key={q.id}>
                                <tr className="hover:bg-primary/5 transition-colors motion-reduce:transition-none">
                                  <td className="py-3 px-3 font-semibold text-foreground font-mono">
                                    {q.quotation_number}
                                  </td>
                                  <td className="py-3 px-3 text-muted-foreground">
                                    {q.quotation_date || '—'}
                                  </td>
                                  <td className="py-3 px-3 text-foreground/90 font-medium">
                                    {q.instrument_type}
                                    {q.model_number && (
                                      <span className="block text-xs text-muted-foreground font-medium">
                                        Model: {q.model_number}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-3 text-right">
                                    <span className="px-2 py-0.5 rounded-lg bg-surface-muted text-foreground text-xs font-medium tabular-nums">
                                      {q.line_items_count} items
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 text-right font-semibold text-foreground font-mono">
                                    {q.total_price != null ? `₹${q.total_price.toLocaleString('en-IN')}` : '—'}
                                  </td>
                                  <td className="py-3 px-3 text-left">
                                    <Badge
                                      variant={
                                        isOrdered
                                          ? 'primary'
                                          : q.status === 'APPROVED'
                                            ? 'success'
                                            : 'warning'
                                      }
                                      size="sm"
                                    >
                                      {q.status}
                                    </Badge>
                                  </td>
                                  <td className="py-3 px-3 text-right">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {q.line_items_count > 0 && (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() => setExpandedQuoteId(isExpanded ? null : q.id)}
                                          className="h-7 px-2 text-xs border-border/60"
                                        >
                                          {isExpanded ? (
                                            <ChevronUp className="w-3.5 h-3.5" />
                                          ) : (
                                            <ChevronDown className="w-3.5 h-3.5" />
                                          )}
                                          <span className="ml-1 text-xs">Specs</span>
                                        </Button>
                                      )}
                                      {q.document_id && (
                                        <a
                                          href={`/api/v1/documents/${q.document_id}/download`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="h-7 px-2 inline-flex items-center gap-1 rounded-lg border border-border/60 bg-surface text-primary hover:bg-primary/10 text-xs font-medium"
                                          title="Download Quotation PDF"
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                          <span>PDF</span>
                                        </a>
                                      )}
                                    </div>
                                  </td>
                                </tr>

                                {/* Expanded Line Items Detail */}
                                {isExpanded && q.line_items.length > 0 && (
                                  <tr className="bg-surface-muted/30">
                                    <td colSpan={7} className="p-3">
                                      <div className="bg-surface border border-border/60 rounded-lg p-3">
                                        <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
                                          Line Item Specifications ({q.line_items.length})
                                        </h5>
                                        <table className="w-full text-left text-xs">
                                          <thead className="text-xs uppercase tracking-wider text-muted-foreground border-b border-border/40">
                                            <tr>
                                              <th className="py-1 px-2">#</th>
                                              <th className="py-1 px-2">Description</th>
                                              <th className="py-1 px-2">Make / Model</th>
                                              <th className="py-1 px-2 text-right">Qty</th>
                                              <th className="py-1 px-2 text-right">Unit Price</th>
                                              <th className="py-1 px-2 text-right">Total Price</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border/20">
                                            {q.line_items.map((li) => (
                                              <tr key={li.id}>
                                                <td className="py-1.5 px-2 text-muted-foreground">{li.item_number}</td>
                                                <td className="py-1.5 px-2 font-medium text-foreground">
                                                  {li.description}
                                                  {li.size && <span className="text-xs text-muted-foreground ml-2">({li.size})</span>}
                                                </td>
                                                <td className="py-1.5 px-2 text-muted-foreground">
                                                  {li.make || q.instrument_type} {li.model_number ? `/ ${li.model_number}` : ''}
                                                </td>
                                                <td className="py-1.5 px-2 text-right font-semibold tabular-nums">{li.quantity}</td>
                                                <td className="py-1.5 px-2 text-right font-mono">
                                                  {li.unit_price != null ? `₹${li.unit_price.toLocaleString('en-IN')}` : '—'}
                                                </td>
                                                <td className="py-1.5 px-2 text-right font-semibold font-mono">
                                                  {li.total_price != null ? `₹${li.total_price.toLocaleString('en-IN')}` : '—'}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: PURCHASE ORDERS & ORDERS */}
              {activeTab === 'purchases' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-sm text-foreground">
                        Purchase Orders & Order History ({vendor360.purchase_orders.length})
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Executed purchase orders, delivery statuses, and procurement amounts.
                      </p>
                    </div>

                    <Button
                      size="sm"
                      onClick={() => setIsNewPOModalOpen(true)}
                      className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Record Purchase Order</span>
                    </Button>
                  </div>

                  {vendor360.purchase_orders.length === 0 ? (
                    <div className="py-12 text-left px-6 bg-surface-muted/30 rounded-xl border border-dashed border-border/60">
                      <ShoppingCart className="w-10 h-10 text-muted-foreground/40 mb-2" />
                      <p className="text-xs text-muted-foreground">No purchase orders awarded to this vendor yet.</p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsNewPOModalOpen(true)}
                        className="mt-3 text-xs"
                      >
                        Record First PO
                      </Button>
                    </div>
                  ) : (
                    <div className="border border-border/60 rounded-xl overflow-hidden bg-surface/40">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-muted/80 text-muted-foreground border-b border-border/60 uppercase tracking-wider font-semibold text-xs">
                          <tr>
                            <th className="py-2.5 px-3">PO Number</th>
                            <th className="py-2.5 px-3">PO Date</th>
                            <th className="py-2.5 px-3">Purchased Items / Scope</th>
                            <th className="py-2.5 px-3">Delivery Date</th>
                            <th className="py-2.5 px-3 text-right">PO Amount (₹)</th>
                            <th className="py-2.5 px-3 text-left">Order Status</th>
                            <th className="py-2.5 px-3 text-left">Payment Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/30">
                          {vendor360.purchase_orders.map((po) => (
                            <tr key={po.id} className="hover:bg-primary/5 transition-colors motion-reduce:transition-none">
                              <td className="py-3 px-3 font-semibold text-foreground font-mono">
                                {po.po_number}
                              </td>
                              <td className="py-3 px-3 text-muted-foreground">{po.po_date || '—'}</td>
                              <td className="py-3 px-3 text-foreground/90 font-medium">
                                {po.items_summary || 'Instrumentation & Field Equipment'}
                                {po.notes && (
                                  <span className="block text-xs text-muted-foreground font-medium">
                                    {po.notes}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-muted-foreground">{po.delivery_date || '—'}</td>
                              <td className="py-3 px-3 text-right font-bold text-foreground font-mono">
                                ₹{po.total_amount.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-3 text-left">
                                <Badge
                                  variant={
                                    po.status === 'DELIVERED'
                                      ? 'success'
                                      : po.status === 'IN_TRANSIT'
                                        ? 'secondary'
                                        : 'neutral'
                                  }
                                  size="sm"
                                >
                                  {po.status}
                                </Badge>
                              </td>
                              <td className="py-3 px-3 text-left">
                                <Badge
                                  variant={po.payment_status === 'PAID' ? 'success' : 'warning'}
                                  size="sm"
                                >
                                  {po.payment_status}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: DOCUMENTS & FILE VAULT */}
              {activeTab === 'documents' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-semibold text-sm text-foreground">
                        Document Vault ({vendor360.documents.length})
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Original Quotation &amp; PO PDFs, vendor agreements, invoices, ISO certifications, and datasheets.
                      </p>
                    </div>

                    {hasImportPerm && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setIsUploadingDoc((prev) => !prev)}
                        className="text-xs flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isUploadingDoc ? 'Cancel Upload' : 'Upload Document'}</span>
                      </Button>
                    )}
                  </div>

                  {/* Upload Form Box */}
                  {hasImportPerm && isUploadingDoc && (
                    <div className="bg-surface/80 border border-primary/30 rounded-xl p-4 animate-in fade-in">
                      <form onSubmit={handleDocUploadSubmit} className="space-y-3">
                        <h5 className="text-xs font-bold text-primary uppercase tracking-wider">
                          Upload New Vendor Document
                        </h5>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="text-xs font-medium text-muted-foreground block mb-1">
                              Document Type
                            </label>
                            <select aria-label="Vendor select" value={uploadDocType}
                              onChange={(e) => setUploadDocType(e.target.value)}
                              className="w-full bg-surface border border-border/80 text-xs text-foreground rounded-lg px-3 py-2 outline-none focus:border-primary/50"
                            >
                              <option value="Agreement">Vendor Agreement / Contract</option>
                              <option value="Commercial Quotation">Commercial Quotation PDF</option>
                              <option value="Tax Invoice">Invoice / Delivery Challan</option>
                              <option value="Quality Certification">ISO / Quality Certification</option>
                              <option value="Product Catalog">Product Catalog / Datasheet</option>
                              <option value="NDA">Non-Disclosure Agreement (NDA)</option>
                              <option value="Other">Other Supporting Document</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-xs font-medium text-muted-foreground block mb-1">
                              File Selection (PDF, Word, Excel, Image)
                            </label>
                            <input type="file" aria-label="Upload document"
                              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                              className="w-full text-xs text-foreground file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 cursor-pointer"
                              required
                            />
                          </div>

                          <div>
                            <label className="text-xs font-medium text-muted-foreground block mb-1">
                              Remarks / Document Ref
                            </label>
                            <Input aria-label="Document notes or description" value={uploadDocNotes}
                              onChange={(e) => setUploadDocNotes(e.target.value)}
                              placeholder="e.g. Valid until Dec 2026"
                              className="text-xs"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setIsUploadingDoc(false)}
                            className="text-xs"
                          >
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={uploadDocMutation.isPending || !selectedFile}
                            className="text-xs"
                          >
                            {uploadDocMutation.isPending ? 'Uploading...' : 'Confirm Upload'}
                          </Button>
                        </div>
                      </form>
                    </div>
                  )}

                  {/* Inline Original PDF Viewer */}
                  {previewPdfDoc && (
                    <div className="rounded-xl border border-white/[0.1] bg-surface-elevated p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-primary shrink-0" />
                          <span className="font-semibold text-foreground truncate">{previewPdfDoc.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={previewPdfDoc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open in New Tab</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => setPreviewPdfDoc(null)}
                            className="px-2 py-1 rounded-lg border border-white/[0.08] bg-surface text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            Close Preview
                          </button>
                        </div>
                      </div>
                      <iframe
                        key={previewPdfDoc.id}
                        src={previewPdfDoc.url}
                        title={previewPdfDoc.name}
                        className="w-full h-[480px] rounded-lg border border-white/[0.08] bg-surface"
                      />
                    </div>
                  )}

                  {/* Documents Grid */}
                  {vendor360.documents.length === 0 ? (
                    <div className="p-5 flex flex-wrap items-center justify-between gap-4 bg-surface/60 rounded-xl border border-dashed border-white/[0.1]">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-surface-elevated border border-white/[0.08] flex items-center justify-center text-muted-foreground shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-foreground">No documents stored for this vendor yet</p>
                          <p className="text-xs text-muted-foreground">
                            Upload agreements, ISO certificates, or link quotation/PO PDFs via Document Import.
                          </p>
                        </div>
                      </div>
                      {hasImportPerm && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setIsUploadingDoc(true)}
                          className="text-xs"
                        >
                          <Upload className="w-3.5 h-3.5 mr-1.5" />
                          <span>Add Document</span>
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {vendor360.documents.map((doc: any) => {
                        const isPdf = String(doc.name || '').toLowerCase().endsWith('.pdf') || String(doc.type || '').toLowerCase().includes('pdf');
                        const viewUrl = doc.view_url || doc.download_url;

                        return (
                          <div
                            key={doc.id}
                            className="bg-surface/60 border border-white/[0.08] rounded-xl p-3 flex items-center justify-between gap-3 hover:border-primary/40 transition-colors motion-reduce:transition-none"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex justify-center items-center text-primary shrink-0">
                                <FileText className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-foreground truncate" title={doc.name}>
                                  {doc.name}
                                </p>
                                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 flex-wrap">
                                  <Badge variant={isPdf ? 'primary' : 'neutral'} size="sm" className="text-xs">
                                    {doc.type}
                                  </Badge>
                                  <span className="font-mono tabular-nums">{((doc.size_bytes || 0) / 1024).toFixed(0)} KB</span>
                                  {doc.created_at && (
                                    <span className="font-mono tabular-nums">• {doc.created_at.split('T')[0]}</span>
                                  )}
                                </div>
                                {doc.notes && (
                                  <p className="text-xs text-muted-foreground/80 truncate mt-0.5">
                                    {doc.notes}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isPdf && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewPdfDoc({ id: doc.id, name: doc.name, url: viewUrl })}
                                  className="px-2 py-1.5 rounded-lg bg-surface border border-white/[0.08] text-xs font-medium text-primary hover:bg-primary/10 transition-colors motion-reduce:transition-none cursor-pointer inline-flex items-center gap-1"
                                  title="View Original PDF"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View PDF</span>
                                </button>
                              )}

                              <a
                                href={doc.download_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg bg-surface border border-white/[0.08] text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors motion-reduce:transition-none"
                                title="Download / Open File"
                              >
                                <Download className="w-4 h-4" />
                              </a>

                              {doc.can_delete && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirm(`Delete document '${doc.name}'?`)) {
                                      deleteDocMutation.mutate(doc.id);
                                    }
                                  }}
                                  className="p-1.5 rounded-lg bg-surface border border-white/[0.08] text-muted-foreground hover:text-rose-400 hover:border-rose-400/40 transition-colors motion-reduce:transition-none cursor-pointer"
                                  title="Delete Document"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: PERFORMANCE & RATINGS */}
              {activeTab === 'performance' && (
                <div className="space-y-6">
                  {/* Performance Radar & Breakdown */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Rating Breakdown Card */}
                    <div className="bg-surface/50 border border-border/60 rounded-xl p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-border/40 pb-3">
                        <h4 className="font-semibold text-sm text-foreground flex items-center gap-2">
                          <Award className="w-4 h-4 text-amber-400" />
                          <span>Comprehensive Vendor Ratings</span>
                        </h4>
                        <span className="text-base font-bold text-amber-400 flex items-center gap-1">
                          <Star className="w-4 h-4 fill-amber-400" />
                          <span>{vendor360.performance.overall_rating.toFixed(1)} / 5.0</span>
                        </span>
                      </div>

                      <div className="space-y-3.5 text-xs">
                        {/* Quality Rating */}
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-medium text-foreground">Equipment Quality & Technical Compliance</span>
                            <span className="font-bold text-foreground inline-flex items-center gap-1">
                              {vendor360.performance.quality_rating.toFixed(1)} <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                            </span>
                          </div>
                          <div className="w-full bg-surface-muted rounded-lg h-2 overflow-hidden">
                            <div
                              className="bg-emerald-500 h-2 rounded-lg"
                              style={{ width: `${(vendor360.performance.quality_rating / 5) * 100}%` }}
                            />
                          </div>
                        </div>

                        {/* Delivery Performance */}
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-medium text-foreground">Delivery Performance & On-Time Track Record</span>
                            <span className="font-bold text-foreground inline-flex items-center gap-1">
                              {vendor360.performance.delivery_rating.toFixed(1)} <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                            </span>
                          </div>
                          <div className="w-full bg-surface-muted rounded-lg h-2 overflow-hidden">
                            <div
                              className="bg-primary h-2 rounded-lg"
                              style={{ width: `${(vendor360.performance.delivery_rating / 5) * 100}%` }}
                            />
                          </div>
                        </div>

                        {/* Pricing Competitiveness */}
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-medium text-foreground">Pricing Competitiveness & Benchmark Value</span>
                            <span className="font-bold text-foreground">
                              {vendor360.performance.pricing_rating.toFixed(1)} ★
                            </span>
                          </div>
                          <div className="w-full bg-surface-muted rounded-lg h-2 overflow-hidden">
                            <div
                              className="bg-amber-400 h-2 rounded-lg"
                              style={{ width: `${(vendor360.performance.pricing_rating / 5) * 100}%` }}
                            />
                          </div>
                        </div>

                        {/* Commercial Terms */}
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-medium text-foreground">Commercial Flexibility & Contract Terms</span>
                            <span className="font-bold text-foreground">
                              {vendor360.performance.commercial_rating.toFixed(1)} ★
                            </span>
                          </div>
                          <div className="w-full bg-surface-muted rounded-lg h-2 overflow-hidden">
                            <div
                              className="bg-secondary h-2 rounded-lg"
                              style={{ width: `${(vendor360.performance.commercial_rating / 5) * 100}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Operational KPIs Card */}
                    <div className="bg-surface/50 border border-border/60 rounded-xl p-5 space-y-4">
                      <div className="flex items-center gap-2 border-b border-border/40 pb-3">
                        <TrendingUp className="w-4 h-4 text-primary" />
                        <h4 className="font-semibold text-sm text-foreground">Procurement & Reliability Metrics</h4>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="bg-surface-muted/40 p-3.5 rounded-xl border border-border/30">
                          <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                            On-Time Delivery Rate
                          </p>
                          <h5 className="text-2xl font-bold text-emerald-400 mt-1">
                            {vendor360.performance.on_time_delivery_pct}%
                          </h5>
                          <p className="text-xs text-muted-foreground mt-0.5">High reliability score</p>
                        </div>

                        <div className="bg-surface-muted/40 p-3.5 rounded-xl border border-border/30">
                          <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                            Quote Conversion Win Rate
                          </p>
                          <h5 className="text-2xl font-bold text-primary mt-1">
                            {vendor360.performance.conversion_rate}%
                          </h5>
                          <p className="text-xs text-muted-foreground mt-0.5">Quotes resulting in PO</p>
                        </div>

                        <div className="bg-surface-muted/40 p-3.5 rounded-xl border border-border/30">
                          <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                            Standard Quoted Lead Time
                          </p>
                          <h5 className="text-lg font-bold text-foreground mt-1">
                            {vendor360.performance.standard_lead_time}
                          </h5>
                          <p className="text-xs text-muted-foreground mt-0.5">Manufacturing dispatch</p>
                        </div>

                        <div className="bg-surface-muted/40 p-3.5 rounded-xl border border-border/30">
                          <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                            Partner Status
                          </p>
                          <h5 className="text-lg font-bold text-emerald-400 mt-1">
                            {vendor360.profile.vendor_status}
                          </h5>
                          <p className="text-xs text-muted-foreground mt-0.5">Approved supplier</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Pricing Trend Points */}
                  {vendor360.performance.pricing_history.length > 0 && (
                    <div className="bg-surface/50 border border-border/60 rounded-xl p-5">
                      <h4 className="font-semibold text-sm text-foreground mb-3 flex items-center gap-2">
                        <Layers className="w-4 h-4 text-primary" />
                        <span>Historical Quotation Pricing Log</span>
                      </h4>
                      <div className="divide-y divide-border/20 text-xs">
                        {vendor360.performance.pricing_history.map((pt, idx) => (
                          <div key={idx} className="py-2.5 flex items-center justify-between">
                            <div>
                              <span className="font-semibold text-foreground font-mono">{pt.quote_ref}</span>
                              <span className="text-muted-foreground ml-3">{pt.instrument}</span>
                            </div>
                            <div className="flex items-center gap-4">
                              <span className="text-muted-foreground">{pt.date}</span>
                              <span className="font-bold text-foreground font-mono">
                                ₹{pt.amount.toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ========================================================================= */}
      {/* ADD / EDIT VENDOR MODAL                                                   */}
      {/* ========================================================================= */}
      <AddEditVendorModal
        isOpen={isAddEditModalOpen}
        onClose={() => setIsAddEditModalOpen(false)}
        vendor={editingVendor}
        onSubmit={(payload) => {
          if (editingVendor) {
            updateVendorMutation.mutate({ id: editingVendor.id, payload });
          } else {
            createVendorMutation.mutate(payload as VendorCreatePayload);
          }
        }}
        isLoading={createVendorMutation.isPending || updateVendorMutation.isPending}
      />

      {/* ========================================================================= */}
      {/* RECORD PURCHASE ORDER MODAL                                               */}
      {/* ========================================================================= */}
      {vendor360 && (
        <RecordPOModal
          isOpen={isNewPOModalOpen}
          onClose={() => setIsNewPOModalOpen(false)}
          vendor={vendor360.profile}
          quotations={vendor360.quotations}
          onSubmit={(payload) => {
            createPOMutation.mutate({ vendorId: vendor360.profile.id, payload });
          }}
          isLoading={createPOMutation.isPending}
        />
      )}

      {/* ========================================================================= */}
      {/* DELETE VENDOR MODAL                                                       */}
      {/* ========================================================================= */}
      <Modal
        isOpen={Boolean(vendorToDelete)}
        onClose={() => setVendorToDelete(null)}
        title={`Delete Vendor: ${vendorToDelete?.name || ''}`}
        maxWidth="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-foreground">
            Are you sure you want to delete vendor <strong className="text-primary font-semibold">{vendorToDelete?.name}</strong>?
          </p>

          {vendorToDelete && (vendorToDelete.total_quotations ?? 0) > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1.5">
              <div className="font-semibold flex items-center gap-1.5 text-amber-300">
                <AlertCircle className="w-4 h-4 text-amber-400" />
                <span>Linked Quotations Detected</span>
              </div>
              <p>
                This vendor has <strong>{vendorToDelete.total_quotations} linked quotation(s)</strong>.
                By default, deleting will mark the vendor as <strong>INACTIVE</strong> to safely preserve quotation history.
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 pt-3 justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setVendorToDelete(null)}
              disabled={isDeletingVendor}
            >
              Cancel
            </Button>

            {vendorToDelete && (vendorToDelete.total_quotations ?? 0) > 0 && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => handleConfirmDeleteVendor(true)}
                isLoading={isDeletingVendor}
                title="Force delete vendor and all its quotations"
              >
                Force Delete (Remove All)
              </Button>
            )}

            <Button
              type="button"
              variant={vendorToDelete && (vendorToDelete.total_quotations ?? 0) > 0 ? 'outline' : 'danger'}
              size="sm"
              onClick={() => handleConfirmDeleteVendor(false)}
              isLoading={isDeletingVendor}
            >
              {vendorToDelete && (vendorToDelete.total_quotations ?? 0) > 0
                ? 'Archive (Set Inactive)'
                : 'Delete Vendor'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Contact Representative Add / Edit Modal */}
      <Modal
        isOpen={isContactModalOpen}
        onClose={() => {
          setIsContactModalOpen(false);
          setEditingContact(null);
        }}
        title={editingContact ? `Edit Contact: ${editingContact.name}` : 'Add Vendor Representative'}
        description="Register a sales engineer, account manager, or technical support contact for this vendor."
        maxWidth="md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!contactForm.name.trim() || !activeVendorId) return;
            if (editingContact) {
              updateContactMutation.mutate({
                vendorId: activeVendorId,
                contactId: editingContact.id,
                payload: contactForm,
              });
            } else {
              addContactMutation.mutate({
                vendorId: activeVendorId,
                payload: contactForm,
              });
            }
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="font-medium text-foreground block mb-1">Full Name *</label>
              <Input aria-label="Vendor field" value={contactForm.name}
                onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                placeholder="e.g. Ashish Bule"
                required
              />
            </div>

            <div>
              <label className="font-medium text-foreground block mb-1">Designation / Role</label>
              <Input aria-label="Vendor field" value={contactForm.designation}
                onChange={(e) => setContactForm({ ...contactForm, designation: e.target.value })}
                placeholder="e.g. Sales Engineer, Account Manager"
              />
            </div>

            <div>
              <label className="font-medium text-foreground block mb-1">Department</label>
              <Input aria-label="Vendor field" value={contactForm.department}
                onChange={(e) => setContactForm({ ...contactForm, department: e.target.value })}
                placeholder="e.g. Instrumentation Sales"
              />
            </div>

            <div>
              <label className="font-medium text-foreground block mb-1">Email Address</label>
              <Input aria-label="Vendor field" type="email"
                value={contactForm.email}
                onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                placeholder="e.g. name@vendor.com"
              />
            </div>

            <div>
              <label className="font-medium text-foreground block mb-1">Mobile / Telephone</label>
              <Input aria-label="Vendor field" value={contactForm.phone}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                placeholder="e.g. +91 98765 43210"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="font-medium text-foreground block mb-1">Notes / Scope</label>
              <Input aria-label="Vendor field" value={contactForm.notes}
                onChange={(e) => setContactForm({ ...contactForm, notes: e.target.value })}
                placeholder="e.g. Key person for pricing negotiations & expedited deliveries"
              />
            </div>

            <div className="sm:col-span-2 pt-2">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground font-medium select-none">
                <input aria-label="Vendor input field" type="checkbox"
                  checked={contactForm.is_primary}
                  onChange={(e) => setContactForm({ ...contactForm, is_primary: e.target.checked })}
                  className="rounded-lg border-border text-primary focus:ring-primary/40 h-4 w-4"
                />
                <span>Set as Primary Contact for this Vendor</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-border/40">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setIsContactModalOpen(false);
                setEditingContact(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!contactForm.name.trim() || addContactMutation.isPending || updateContactMutation.isPending}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {addContactMutation.isPending || updateContactMutation.isPending
                ? 'Saving...'
                : editingContact
                  ? 'Update Representative'
                  : 'Add Representative'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Contact Confirmation Modal */}
      <Modal
        isOpen={Boolean(contactToDelete)}
        onClose={() => setContactToDelete(null)}
        title="Remove Representative"
        description={`Are you sure you want to remove ${contactToDelete?.name || 'this contact'} from the directory?`}
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <p className="text-muted-foreground">
            This will remove <strong className="text-foreground">{contactToDelete?.name}</strong> from the vendor's team directory. Any historical quotations linked to this representative will preserve their history.
          </p>
          <div className="flex justify-end gap-3 pt-3 border-t border-border/40">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setContactToDelete(null)}
              disabled={deleteContactMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                if (activeVendorId && contactToDelete) {
                  deleteContactMutation.mutate({
                    vendorId: activeVendorId,
                    contactId: contactToDelete.id,
                  });
                }
              }}
              disabled={deleteContactMutation.isPending}
            >
              {deleteContactMutation.isPending ? 'Removing...' : 'Remove Representative'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

// --- Sub-Component: Add/Edit Vendor Modal ---

interface AddEditVendorModalProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: VendorSummary | null;
  onSubmit: (payload: VendorCreatePayload | VendorUpdatePayload) => void;
  isLoading: boolean;
}

const AddEditVendorModal: React.FC<AddEditVendorModalProps> = ({
  isOpen,
  onClose,
  vendor,
  onSubmit,
  isLoading,
}) => {
  const [formData, setFormData] = useState<VendorCreatePayload>({
    name: '',
    company_name: '',
    short_code: '',
    category: 'Instrumentation',
    address: '',
    city: '',
    state: '',
    country: 'India',
    postal_code: '',
    gstin: '',
    pan: '',
    website: '',
    contact_person: '',
    contact_phone: '',
    contact_email: '',
    alternate_contact: '',
    alternate_phone: '',
    alternate_email: '',
    payment_terms: '30 Days Net',
    delivery_lead_time: '4 to 6 Weeks',
    rating: 4.5,
    vendor_status: 'ACTIVE',
    notes: '',
  });

  // Populate when editing
  React.useEffect(() => {
    if (vendor) {
      setFormData({
        name: vendor.name,
        company_name: vendor.company_name,
        short_code: vendor.short_code,
        category: vendor.category,
        address: vendor.address,
        city: vendor.city,
        state: vendor.state,
        country: vendor.country,
        postal_code: vendor.postal_code,
        gstin: vendor.gstin,
        pan: vendor.pan,
        website: vendor.website,
        contact_person: vendor.contact_person,
        contact_phone: vendor.contact_phone,
        contact_email: vendor.contact_email,
        alternate_contact: vendor.alternate_contact,
        alternate_phone: vendor.alternate_phone,
        alternate_email: vendor.alternate_email,
        payment_terms: vendor.payment_terms,
        delivery_lead_time: vendor.delivery_lead_time,
        rating: vendor.rating,
        vendor_status: vendor.vendor_status,
        notes: vendor.notes,
      });
    } else {
      setFormData({
        name: '',
        company_name: '',
        short_code: '',
        category: 'Instrumentation',
        address: '',
        city: '',
        state: '',
        country: 'India',
        postal_code: '',
        gstin: '',
        pan: '',
        website: '',
        contact_person: '',
        contact_phone: '',
        contact_email: '',
        alternate_contact: '',
        alternate_phone: '',
        alternate_email: '',
        payment_terms: '30 Days Net',
        delivery_lead_time: '4 to 6 Weeks',
        rating: 4.5,
        vendor_status: 'ACTIVE',
        notes: '',
      });
    }
  }, [vendor, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    onSubmit(formData);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={vendor ? `Edit Vendor: ${vendor.name}` : 'Register New Vendor'}
      description="Record corporate, contact, commercial, and statutory vendor metadata."
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        {/* Basic Brand / Company Information */}
        <div className="bg-surface-muted/40 p-4 rounded-xl border border-border/40 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
            Vendor Entity Information
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">
                Vendor Brand Name *
              </label>
              <Input aria-label="Vendor field" value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Emerson Process"
                required
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">
                Full Registered Company Name
              </label>
              <Input aria-label="Vendor field" value={formData.company_name || ''}
                onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
                placeholder="e.g. Emerson Process Management India Pvt Ltd"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">
                Vendor Code / ID
              </label>
              <Input aria-label="Vendor field" value={formData.short_code || ''}
                onChange={(e) => setFormData({ ...formData, short_code: e.target.value })}
                placeholder="e.g. VND-EMR"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Category</label>
              <select aria-label="Vendor select" value={formData.category || 'Instrumentation'}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full bg-surface border border-border text-xs text-foreground rounded-lg px-3 py-2 outline-none focus:border-primary/50"
              >
                <option value="Instrumentation">Instrumentation & Control</option>
                <option value="Control Valves & Actuators">Control Valves & Actuators</option>
                <option value="Flow & Level Measurement">Flow & Level Measurement</option>
                <option value="Pressure & Temperature">Pressure & Temperature</option>
                <option value="Electrical & Automation">Electrical & Automation</option>
                <option value="Piping & Fittings">Piping & Fittings</option>
                <option value="Gas & Liquid Analyzers">Gas & Liquid Analyzers</option>
                <option value="General Supplies">General Supplies & Spares</option>
              </select>
            </div>
          </div>
        </div>

        {/* Contact Information */}
        <div className="bg-surface-muted/40 p-4 rounded-xl border border-border/40 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
            Contact Details
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Contact Person</label>
              <Input aria-label="Vendor field" value={formData.contact_person || ''}
                onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                placeholder="e.g. Rajesh Kulkarni"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Mobile / Phone</label>
              <Input aria-label="Vendor field" value={formData.contact_phone || ''}
                onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                placeholder="+91 98201 44520"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Email Address</label>
              <Input aria-label="Vendor field" type="email"
                value={formData.contact_email || ''}
                onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
                placeholder="sales@vendor.com"
                className="text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-xs font-medium text-foreground block mb-1">Alternate Contact Details</label>
              <Input aria-label="Vendor field" value={formData.alternate_contact || ''}
                onChange={(e) => setFormData({ ...formData, alternate_contact: e.target.value })}
                placeholder="e.g. Support Desk (+91 22 2847 1000, support@vendor.com)"
                className="text-xs"
              />
            </div>
          </div>
        </div>

        {/* Location & Tax Identifiers */}
        <div className="bg-surface-muted/40 p-4 rounded-xl border border-border/40 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
            Location & Statutory Details
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label className="text-xs font-medium text-foreground block mb-1">Street Address</label>
              <Input aria-label="Vendor field" value={formData.address || ''}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Factory / Registered Office Address"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">City</label>
              <Input aria-label="Vendor field" value={formData.city || ''}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                placeholder="e.g. Mumbai"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">State</label>
              <Input aria-label="Vendor field" value={formData.state || ''}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                placeholder="e.g. Maharashtra"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Postal Code</label>
              <Input aria-label="Vendor field" value={formData.postal_code || ''}
                onChange={(e) => setFormData({ ...formData, postal_code: e.target.value })}
                placeholder="e.g. 400076"
                className="text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">GSTIN</label>
              <Input aria-label="Vendor field" value={formData.gstin || ''}
                onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                placeholder="27AAACE1234F1Z8"
                className="text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">PAN</label>
              <Input aria-label="Vendor field" value={formData.pan || ''}
                onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
                placeholder="AAACE1234F"
                className="text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Website URL</label>
              <Input aria-label="Vendor field" value={formData.website || ''}
                onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                placeholder="https://..."
                className="text-xs"
              />
            </div>
          </div>
        </div>

        {/* Commercial Defaults & Rating */}
        <div className="bg-surface-muted/40 p-4 rounded-xl border border-border/40 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
            Commercials & Performance
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Payment Terms</label>
              <Input aria-label="Vendor field" value={formData.payment_terms || ''}
                onChange={(e) => setFormData({ ...formData, payment_terms: e.target.value })}
                placeholder="e.g. 30 Days Net"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Standard Lead Time</label>
              <Input aria-label="Vendor field" value={formData.delivery_lead_time || ''}
                onChange={(e) => setFormData({ ...formData, delivery_lead_time: e.target.value })}
                placeholder="e.g. 4 to 6 Weeks"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Partner Status</label>
              <select aria-label="Vendor select" value={formData.vendor_status || 'ACTIVE'}
                onChange={(e) => setFormData({ ...formData, vendor_status: e.target.value })}
                className="w-full bg-surface border border-border text-xs text-foreground rounded-lg px-3 py-2 outline-none focus:border-primary/50"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="PREFERRED">PREFERRED</option>
                <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="text-xs font-medium text-foreground block mb-1">Notes & Remarks</label>
              <textarea
                value={formData.notes || ''}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Any special remarks or compliance notes..."
                rows={2}
                className="w-full bg-surface border border-border text-xs text-foreground rounded-lg p-2.5 outline-none focus:border-primary/50"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-border/40">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isLoading || !formData.name.trim()}
            className="bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            {isLoading ? 'Saving...' : vendor ? 'Update Vendor' : 'Register Vendor'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

// --- Sub-Component: Record PO Modal ---

interface RecordPOModalProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: VendorSummary;
  quotations: VendorQuotation[];
  onSubmit: (payload: any) => void;
  isLoading: boolean;
}

const RecordPOModal: React.FC<RecordPOModalProps> = ({
  isOpen,
  onClose,
  vendor,
  quotations,
  onSubmit,
  isLoading,
}) => {
  const [poNumber, setPoNumber] = useState(`PO-${vendor.short_code || 'VND'}-${new Date().getFullYear()}-001`);
  const [selectedQuoteId, setSelectedQuoteId] = useState('');
  const [poDate, setPoDate] = useState(new Date().toISOString().split('T')[0]);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [amount, setAmount] = useState('0');
  const [status, setStatus] = useState('ISSUED');
  const [paymentStatus, setPaymentStatus] = useState('PENDING');
  const [itemsSummary, setItemsSummary] = useState('');
  const [notes, setNotes] = useState('');

  const handleSelectQuote = (quoteId: string) => {
    setSelectedQuoteId(quoteId);
    const q = quotations.find((it) => it.id === quoteId);
    if (q) {
      if (q.total_price) {
        setAmount(String(q.total_price));
      }
      setItemsSummary(`${q.instrument_type} (Ref: ${q.quotation_number})`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!poNumber.trim() || !amount) return;
    onSubmit({
      po_number: poNumber.trim(),
      quotation_id: selectedQuoteId || undefined,
      po_date: poDate,
      delivery_date: deliveryDate || undefined,
      currency: 'INR',
      total_amount: parseFloat(amount) || 0,
      status,
      payment_status: paymentStatus,
      items_summary: itemsSummary || undefined,
      notes: notes || undefined,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Record Purchase Order for ${vendor.name}`}
      description="Record an awarded purchase order, linking to a quotation if available."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="font-medium text-foreground block mb-1">PO Number *</label>
            <Input aria-label="Vendor field" value={poNumber}
              onChange={(e) => setPoNumber(e.target.value)}
              placeholder="e.g. PO-EMR-2024-001"
              required
            />
          </div>

          <div>
            <label className="font-medium text-foreground block mb-1">Link to Quotation (Optional)</label>
            <select aria-label="Vendor select" value={selectedQuoteId}
              onChange={(e) => handleSelectQuote(e.target.value)}
              className="w-full bg-surface border border-border text-xs text-foreground rounded-lg px-3 py-2 outline-none focus:border-primary/50"
            >
              <option value="">-- No Direct Quote Link --</option>
              {quotations.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.quotation_number} ({q.instrument_type} - ₹{q.total_price?.toLocaleString('en-IN')})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-medium text-foreground block mb-1">PO Issue Date</label>
            <Input aria-label="Vendor field" type="date"
              value={poDate}
              onChange={(e) => setPoDate(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="font-medium text-foreground block mb-1">Agreed Delivery Date</label>
            <Input aria-label="Vendor field" type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
            />
          </div>

          <div>
            <label className="font-medium text-foreground block mb-1">Total PO Amount (₹ INR) *</label>
            <Input aria-label="Vendor field" type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              required
            />
          </div>

          <div>
            <label className="font-medium text-foreground block mb-1">Order Status</label>
            <select aria-label="Vendor select" value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full bg-surface border border-border text-xs text-foreground rounded-lg px-3 py-2 outline-none focus:border-primary/50"
            >
              <option value="ISSUED">ISSUED</option>
              <option value="IN_TRANSIT">IN_TRANSIT</option>
              <option value="DELIVERED">DELIVERED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>

          <div>
            <label className="font-medium text-foreground block mb-1">Payment Status</label>
            <select aria-label="Vendor select" value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value)}
              className="w-full bg-surface border border-border text-xs text-foreground rounded-lg px-3 py-2 outline-none focus:border-primary/50"
            >
              <option value="PENDING">PENDING</option>
              <option value="PARTIAL">PARTIAL</option>
              <option value="PAID">PAID</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="font-medium text-foreground block mb-1">Purchased Items / Equipment Scope</label>
            <Input aria-label="Vendor field" value={itemsSummary}
              onChange={(e) => setItemsSummary(e.target.value)}
              placeholder="e.g. 10x Pressure Transmitters Model 3051S"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="font-medium text-foreground block mb-1">Procurement Notes / Terms</label>
            <Input aria-label="Vendor field" value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any inspection, dispatch, or warranty terms..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-border/40">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isLoading || !poNumber.trim() || !amount}
            className="bg-emerald-600 hover:bg-emerald-500 text-white"
          >
            {isLoading ? 'Recording...' : 'Save Purchase Order'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default VendorsPage;
