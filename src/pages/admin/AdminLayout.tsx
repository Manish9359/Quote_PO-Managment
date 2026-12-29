import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { settingsApi, usersApi, quotationsApi } from '../../api/endpoints';
import { User, UserPermissions, UserModulePermissions, SystemSettings } from '../../api/types';
import { useTheme, ThemePreset } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { cn } from '../../lib/utils';
import { Card, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import {
  Palette,
  Users,
  SlidersHorizontal,
  Server,
  Building,
  RotateCcw,
  Check,
  Plus,
  Trash2,
  Key,
  Save,
  CheckCircle2,
  Shield,
  Edit3,
  Download,
  FileUp,
  Eye,
  Pencil,
  BarChart3,
  FileText,
  Clock,
  Sparkles,
  Search,
  X,
  Upload,
  Image as ImageIcon,
  Globe,
  Mail,
  Layers,
  Receipt,
  Database,
} from 'lucide-react';

const INTERACTIVE_BTN_CLS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none motion-reduce:transform-none';


const DEFAULT_PERMISSIONS: UserPermissions = {
  canView: true,
  canCreate: true,
  canEdit: true,
  canDelete: false,
  canExport: true,
  canImport: false,
  modules: {
    search: true,
    pricing: true,
    analysis: true,
    import: false,
    reports: true,
    savedSearches: true,
    audit: false,
    admin: false,
  },
};

const ROLE_PRESETS = [
  {
    id: 'admin',
    label: 'System Administrator',
    badge: 'FULL ACCESS',
    desc: 'Full administrative access across all portal modules, lifecycle tools, and governance',
    role: 'admin' as const,
    perms: {
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: true,
      canExport: true,
      canImport: true,
      modules: {
        search: true,
        pricing: true,
        analysis: true,
        import: true,
        reports: true,
        savedSearches: true,
        audit: true,
        admin: true,
      },
    },
  },
  {
    id: 'purchase',
    label: 'Purchase & Commercial Manager',
    badge: 'PROCUREMENT',
    desc: 'Can modify vendor prices, import vendor quotation PDFs, delete line items, and export data',
    role: 'user' as const,
    perms: {
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: true,
      canExport: true,
      canImport: true,
      modules: {
        search: true,
        pricing: true,
        analysis: true,
        import: true,
        reports: true,
        savedSearches: true,
        audit: true,
        admin: false,
      },
    },
  },
  {
    id: 'sales',
    label: 'Sales & Estimation Engineer',
    badge: 'ESTIMATION',
    desc: 'Can search quotations, apply customer discounts, build selection carts, and export proposals',
    role: 'user' as const,
    perms: {
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: false,
      canExport: true,
      canImport: false,
      modules: {
        search: true,
        pricing: true,
        analysis: true,
        import: false,
        reports: true,
        savedSearches: true,
        audit: false,
        admin: false,
      },
    },
  },
  {
    id: 'technical',
    label: 'Technical & Instrumentation Engineer',
    badge: 'ENGINEERING',
    desc: 'Can explore configurations and compare technical datasheets, without price editing or deletion',
    role: 'user' as const,
    perms: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canExport: true,
      canImport: false,
      modules: {
        search: true,
        pricing: false,
        analysis: true,
        import: false,
        reports: true,
        savedSearches: true,
        audit: false,
        admin: false,
      },
    },
  },
  {
    id: 'viewer',
    label: 'Compliance Auditor / Read-Only',
    badge: 'AUDIT ONLY',
    desc: 'Read-only review of quotation data, audit trail, and compliance history',
    role: 'user' as const,
    perms: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canExport: true,
      canImport: false,
      modules: {
        search: true,
        pricing: true,
        analysis: true,
        import: false,
        reports: false,
        savedSearches: true,
        audit: true,
        admin: false,
      },
    },
  },
];

const CRUD_CONFIGS = [
  {
    key: 'canView' as const,
    title: 'View Access',
    badge: 'READ',
    desc: 'Access quotation records, datasheets, pricing trends, and analytics',
    icon: Eye,
  },
  {
    key: 'canCreate' as const,
    title: 'Create Records',
    badge: 'CREATE',
    desc: 'Add manual quotes, new line items, and saved specifications',
    icon: Plus,
  },
  {
    key: 'canEdit' as const,
    title: 'Edit / Modify',
    badge: 'MODIFY',
    desc: 'Modify prices, technical ratings, vendor terms, and OCR extractions',
    icon: Pencil,
  },
  {
    key: 'canDelete' as const,
    title: 'Delete Records',
    badge: 'PURGE',
    desc: 'Permanently remove quotes, clear cart selections, and delete records',
    icon: Trash2,
  },
  {
    key: 'canExport' as const,
    title: 'Export Proposals',
    badge: 'DOWNLOAD',
    desc: 'Download Excel datasets, PDF customer proposals, and CSV reports',
    icon: Download,
  },
  {
    key: 'canImport' as const,
    title: 'Import & Ingest',
    badge: 'INGEST',
    desc: 'Upload vendor quotation PDFs, execute OCR pipeline, and ingest data',
    icon: FileUp,
  },
];

const MODULE_CONFIGS = [
  {
    key: 'search' as keyof UserModulePermissions,
    title: 'Quotation Search',
    desc: 'Multi-parameter parametric search & cross-database queries',
    icon: Search,
  },
  {
    key: 'pricing' as keyof UserModulePermissions,
    title: 'Price Intelligence',
    desc: 'Historical pricing benchmarks, spread & percentile analysis',
    icon: BarChart3,
  },
  {
    key: 'analysis' as keyof UserModulePermissions,
    title: 'Engineering Analysis',
    desc: 'Technical specification comparison and deviation analysis',
    icon: SlidersHorizontal,
  },
  {
    key: 'import' as keyof UserModulePermissions,
    title: 'Document Import & OCR',
    desc: 'Upload vendor quotation PDFs, OCR pipeline & data ingestion',
    icon: FileUp,
  },
  {
    key: 'reports' as keyof UserModulePermissions,
    title: 'Reports & Selection Cart',
    desc: 'Quotation selection cart, commercial markups & Excel/PDF generation',
    icon: FileText,
  },
  {
    key: 'savedSearches' as keyof UserModulePermissions,
    title: 'Saved Searches',
    desc: 'Saved query presets, filter bookmarks & engineering alerts',
    icon: Sparkles,
  },
  {
    key: 'audit' as keyof UserModulePermissions,
    title: 'Audit History',
    desc: 'System event trail, login telemetry & price change tracking',
    icon: Clock,
  },
  {
    key: 'admin' as keyof UserModulePermissions,
    title: 'Administration Studio',
    desc: 'Company branding, user governance, database restore & backups',
    icon: Shield,
  },
];

const countActiveModules = (perms?: UserPermissions) => {
  if (!perms?.modules) return 0;
  return Object.values(perms.modules).filter(Boolean).length;
};

export const AdminLayout: React.FC = () => {
  const queryClient = useQueryClient();
  const { theme, setTheme, themePresets, setCustomAccent } = useTheme();
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast();

  const [activeTab, setActiveTab] = useState<
    'identity' | 'theme' | 'proposal' | 'users' | 'fields' | 'system'
  >('identity');

  // 1. Fetch System Settings
  const { data: settingsData } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => settingsApi.getSettings(),
  });

  // 2. Fetch Users
  const { data: usersData } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => usersApi.getUsers(),
  });

  const users = usersData?.users || [];

  // Local Form State for Complete Company Identity
  const [companyName, setCompanyName] = useState('');
  const [shortName, setShortName] = useState('');
  const [tagline, setTagline] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [faviconUrl, setFaviconUrl] = useState('');
  const [isUploadingFavicon, setIsUploadingFavicon] = useState(false);
  const [companyAddress, setCompanyAddress] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [taxId, setTaxId] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [currency, setCurrency] = useState('INR');
  const [dateFormat, setDateFormat] = useState('DD/MM/YYYY');
  const [reportHeader, setReportHeader] = useState('');
  const [reportSubheader, setReportSubheader] = useState('');
  const [reportFooter, setReportFooter] = useState('');
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const faviconFileInputRef = React.useRef<HTMLInputElement>(null);

  // Proposal & PDF Template Configuration State
  const [proposalTitle, setProposalTitle] = useState('');
  const [proposalSubtitle, setProposalSubtitle] = useState('');
  const [proposalDefaultValidity, setProposalDefaultValidity] = useState('30 Days from proposal date');
  const [proposalDefaultGst, setProposalDefaultGst] = useState<number>(18);
  const [proposalDeliveryTerms, setProposalDeliveryTerms] = useState('');
  const [proposalPaymentTerms, setProposalPaymentTerms] = useState('');
  const [proposalWarrantyTerms, setProposalWarrantyTerms] = useState('');
  const [proposalPriceBasis, setProposalPriceBasis] = useState('');
  const [proposalInspectionTerms, setProposalInspectionTerms] = useState('');
  const [proposalTaxTerms, setProposalTaxTerms] = useState('');
  const [proposalNotes, setProposalNotes] = useState('');
  const [proposalDisclaimer, setProposalDisclaimer] = useState('');
  const [proposalSignatory1Title, setProposalSignatory1Title] = useState('Prepared By');
  const [proposalSignatory1Name, setProposalSignatory1Name] = useState('Shivaji Sambherao');
  const [proposalSignatory1Designation, setProposalSignatory1Designation] = useState('Lead E&I Proposal Engineer');
  const [proposalSignatory2Title, setProposalSignatory2Title] = useState('Technical Verification');
  const [proposalSignatory2Name, setProposalSignatory2Name] = useState('Rajesh Sharma');
  const [proposalSignatory2Designation, setProposalSignatory2Designation] = useState('Head of Engineering');
  const [proposalSignatory3Title, setProposalSignatory3Title] = useState('Commercial Authorization');
  const [proposalSignatory3Name, setProposalSignatory3Name] = useState('Amit Patel');
  const [proposalSignatory3Designation, setProposalSignatory3Designation] = useState('Commercial Director');
  const [proposalSignatory4Title, setProposalSignatory4Title] = useState('Client Acceptance');
  const [proposalSignatory4Name, setProposalSignatory4Name] = useState('Authorized Signatory');
  const [proposalSignatory4Designation, setProposalSignatory4Designation] = useState('Client Representative / Seal');
  const [proposalOrientation, setProposalOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [proposalFooterText, setProposalFooterText] = useState('This commercial & technical proposal is strictly confidential, proprietary, and valid subject to terms stated above.');

  // Comprehensive Show / Hide Parametric Toggles
  const [proposalShowLogo, setProposalShowLogo] = useState(true);
  const [proposalLogoSource, setProposalLogoSource] = useState<'static' | 'custom'>('custom');
  const [proposalShowHeader, setProposalShowHeader] = useState(true);
  const [proposalShowCompanyMeta, setProposalShowCompanyMeta] = useState(true);
  const [proposalShowRefBox, setProposalShowRefBox] = useState(true);
  const [proposalShowClientMeta, setProposalShowClientMeta] = useState(true);
  const [proposalShowTable, setProposalShowTable] = useState(true);
  const [proposalShowColTag, setProposalShowColTag] = useState(true);
  const [proposalShowColDescription, setProposalShowColDescription] = useState(true);
  const [proposalShowMakeModel, setProposalShowMakeModel] = useState(true);
  const [proposalShowItemSpecs, setProposalShowItemSpecs] = useState(true);
  const [proposalShowColQty, setProposalShowColQty] = useState(true);
  const [proposalShowColRate, setProposalShowColRate] = useState(true);
  const [proposalShowColTotal, setProposalShowColTotal] = useState(true);
  const [proposalShowTotals, setProposalShowTotals] = useState(true);
  const [proposalShowSubtotal, setProposalShowSubtotal] = useState(true);
  const [proposalShowDiscount, setProposalShowDiscount] = useState(true);
  const [proposalShowPacking, setProposalShowPacking] = useState(true);
  const [proposalShowFreight, setProposalShowFreight] = useState(true);
  const [proposalShowGst, setProposalShowGst] = useState(true);
  const [proposalShowGrandTotal, setProposalShowGrandTotal] = useState(true);
  const [proposalShowAmountInWords, setProposalShowAmountInWords] = useState(true);
  const [proposalShowTerms, setProposalShowTerms] = useState(true);
  const [proposalShowDeliveryTerms, setProposalShowDeliveryTerms] = useState(true);
  const [proposalShowPaymentTerms, setProposalShowPaymentTerms] = useState(true);
  const [proposalShowWarrantyTerms, setProposalShowWarrantyTerms] = useState(true);
  const [proposalShowPriceBasis, setProposalShowPriceBasis] = useState(true);
  const [proposalShowInspectionTerms, setProposalShowInspectionTerms] = useState(true);
  const [proposalShowTaxTerms, setProposalShowTaxTerms] = useState(true);
  const [proposalShowNotes, setProposalShowNotes] = useState(true);
  const [proposalShowDisclaimer, setProposalShowDisclaimer] = useState(true);
  const [proposalShowSignatures, setProposalShowSignatures] = useState(true);
  const [proposalShowSignatory1, setProposalShowSignatory1] = useState(true);
  const [proposalShowSignatory2, setProposalShowSignatory2] = useState(true);
  const [proposalShowSignatory3, setProposalShowSignatory3] = useState(true);
  const [proposalShowSignatory4, setProposalShowSignatory4] = useState(true);
  const [proposalShowFooter, setProposalShowFooter] = useState(true);

  React.useEffect(() => {
    if (settingsData) {
      setCompanyName(settingsData.companyName || '');
      setShortName(settingsData.shortName || '');
      setTagline(settingsData.tagline || '');
      setLogoUrl(settingsData.logoUrl || '');
      setFaviconUrl(settingsData.faviconUrl || '');
      setCompanyAddress(settingsData.companyAddress || '');
      setContactEmail(settingsData.contactEmail || '');
      setContactPhone(settingsData.contactPhone || '');
      setWebsite(settingsData.website || '');
      setTaxId(settingsData.taxId || '');
      setTimezone(settingsData.timezone || 'Asia/Kolkata');
      setCurrency(settingsData.currency || 'INR');
      setDateFormat(settingsData.dateFormat || 'DD/MM/YYYY');
      setReportHeader(settingsData.reportHeader || '');
      setReportSubheader(settingsData.reportSubheader || '');
      setReportFooter(settingsData.reportFooter || '');

      setProposalTitle(settingsData.proposalTitle || 'FORMAL COMMERCIAL & TECHNICAL PROPOSAL');
      setProposalSubtitle(settingsData.proposalSubtitle || 'Comprehensive Instrumentation & Engineering Solutions Quotation');
      setProposalDefaultValidity(settingsData.proposalDefaultValidity || '30 Days from proposal date');
      setProposalDefaultGst(settingsData.proposalDefaultGst ?? 18);
      setProposalDeliveryTerms(settingsData.proposalDeliveryTerms || '4-6 Weeks from the date of confirmed Purchase Order and approved technical drawings.');
      setProposalPaymentTerms(settingsData.proposalPaymentTerms || '30% Advance along with order, 70% against Proforma Invoice prior to dispatch.');
      setProposalWarrantyTerms(settingsData.proposalWarrantyTerms || '18 months from the date of dispatch or 12 months from commissioning, whichever is earlier.');
      setProposalPriceBasis(settingsData.proposalPriceBasis || 'Ex-Works Factory / Warehouse Pune, India (Freight & Transit Insurance extra at actuals).');
      setProposalInspectionTerms(settingsData.proposalInspectionTerms || 'Standard in-house factory testing and calibration certificate provided. Third-party inspection charges extra.');
      setProposalTaxTerms(settingsData.proposalTaxTerms || 'GST extra as applicable at time of invoicing (Current statutory rate: 18%).');
      setProposalNotes(settingsData.proposalNotes || 'All equipment complies with specified process parameters and industrial certifications.');
      setProposalDisclaimer(settingsData.proposalDisclaimer || 'This commercial & technical proposal is strictly confidential, proprietary, and subject to final technical evaluation and standard terms & conditions.');
      setProposalSignatory1Title(settingsData.proposalSignatory1Title || 'Prepared By');
      setProposalSignatory1Name(settingsData.proposalSignatory1Name || 'Shivaji Sambherao');
      setProposalSignatory1Designation(settingsData.proposalSignatory1Designation || 'Lead E&I Proposal Engineer');
      setProposalSignatory2Title(settingsData.proposalSignatory2Title || 'Technical Verification');
      setProposalSignatory2Name(settingsData.proposalSignatory2Name || 'Rajesh Sharma');
      setProposalSignatory2Designation(settingsData.proposalSignatory2Designation || 'Head of Engineering');
      setProposalSignatory3Title(settingsData.proposalSignatory3Title || 'Commercial Authorization');
      setProposalSignatory3Name(settingsData.proposalSignatory3Name || 'Amit Patel');
      setProposalSignatory3Designation(settingsData.proposalSignatory3Designation || 'Commercial Director');
      setProposalSignatory4Title(settingsData.proposalSignatory4Title || 'Client Acceptance');
      setProposalSignatory4Name(settingsData.proposalSignatory4Name || 'Authorized Signatory');
      setProposalSignatory4Designation(settingsData.proposalSignatory4Designation || 'Client Representative / Seal');
      setProposalOrientation(settingsData.proposalOrientation || 'portrait');
      setProposalFooterText(settingsData.proposalFooterText || 'This commercial & technical proposal is strictly confidential, proprietary, and valid subject to terms stated above.');

      // Show / Hide toggles
      setProposalShowLogo(settingsData.proposalShowLogo ?? true);
      setProposalLogoSource(settingsData.proposalLogoSource || 'custom');
      setProposalShowHeader(settingsData.proposalShowHeader ?? true);
      setProposalShowCompanyMeta(settingsData.proposalShowCompanyMeta ?? true);
      setProposalShowRefBox(settingsData.proposalShowRefBox ?? true);
      setProposalShowClientMeta(settingsData.proposalShowClientMeta ?? true);
      setProposalShowTable(settingsData.proposalShowTable ?? true);
      setProposalShowColTag(settingsData.proposalShowColTag ?? true);
      setProposalShowColDescription(settingsData.proposalShowColDescription ?? true);
      setProposalShowMakeModel(settingsData.proposalShowMakeModel ?? true);
      setProposalShowItemSpecs(settingsData.proposalShowItemSpecs ?? true);
      setProposalShowColQty(settingsData.proposalShowColQty ?? true);
      setProposalShowColRate(settingsData.proposalShowColRate ?? true);
      setProposalShowColTotal(settingsData.proposalShowColTotal ?? true);
      setProposalShowTotals(settingsData.proposalShowTotals ?? true);
      setProposalShowSubtotal(settingsData.proposalShowSubtotal ?? true);
      setProposalShowDiscount(settingsData.proposalShowDiscount ?? true);
      setProposalShowPacking(settingsData.proposalShowPacking ?? true);
      setProposalShowFreight(settingsData.proposalShowFreight ?? true);
      setProposalShowGst(settingsData.proposalShowGst ?? true);
      setProposalShowGrandTotal(settingsData.proposalShowGrandTotal ?? true);
      setProposalShowAmountInWords(settingsData.proposalShowAmountInWords ?? true);
      setProposalShowTerms(settingsData.proposalShowTerms ?? true);
      setProposalShowDeliveryTerms(settingsData.proposalShowDeliveryTerms ?? true);
      setProposalShowPaymentTerms(settingsData.proposalShowPaymentTerms ?? true);
      setProposalShowWarrantyTerms(settingsData.proposalShowWarrantyTerms ?? true);
      setProposalShowPriceBasis(settingsData.proposalShowPriceBasis ?? true);
      setProposalShowInspectionTerms(settingsData.proposalShowInspectionTerms ?? true);
      setProposalTaxTerms(settingsData.proposalTaxTerms || 'GST extra as applicable at time of invoicing (Current statutory rate: 18%).');
      setProposalShowTaxTerms(settingsData.proposalShowTaxTerms ?? true);
      setProposalShowNotes(settingsData.proposalShowNotes ?? true);
      setProposalShowDisclaimer(settingsData.proposalShowDisclaimer ?? true);
      setProposalShowSignatures(settingsData.proposalShowSignatures ?? true);
      setProposalShowSignatory1(settingsData.proposalShowSignatory1 ?? true);
      setProposalShowSignatory2(settingsData.proposalShowSignatory2 ?? true);
      setProposalShowSignatory3(settingsData.proposalShowSignatory3 ?? true);
      setProposalShowSignatory4(settingsData.proposalShowSignatory4 ?? true);
      setProposalShowFooter(settingsData.proposalShowFooter ?? true);
    }
  }, [settingsData]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toastError('Invalid Image', 'Please choose a valid PNG, JPG, SVG, WebP, or GIF image.');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      toastError('File Too Large', 'Logo size must be under 3MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = event => {
      const result = event.target?.result as string;
      setLogoUrl(result);
      toastSuccess('Logo Loaded', 'Image ready. Click "Save Identity Changes" to apply.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogoUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    toastInfo('Logo Reset', 'Logo cleared. Default geometric icon will be used.');
  };

  const handleFaviconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validExtensions = ['.ico', '.svg', '.png', '.webp', '.jpg', '.jpeg'];
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!validExtensions.includes(ext) && !file.type.startsWith('image/')) {
      toastError('Invalid Favicon Format', 'Please upload a valid .ico, .svg, .png, or .webp icon.');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      toastError('File Too Large', 'Favicon size must be under 3MB.');
      return;
    }

    setIsUploadingFavicon(true);
    try {
      const res = await settingsApi.uploadFavicon(file);
      if (res.faviconUrl) {
        setFaviconUrl(res.faviconUrl);
        await queryClient.invalidateQueries({ queryKey: ['system-settings'] });
        toastSuccess('Favicon Updated', 'New favicon deployed across the portal and browser tab.');
      }
    } catch {
      // Fallback to base64 Data URL if upload endpoint is unavailable
      const reader = new FileReader();
      reader.onload = event => {
        const result = event.target?.result as string;
        setFaviconUrl(result);
        toastSuccess('Favicon Loaded', 'Icon ready. Click "Save Identity Changes" to apply.');
      };
      reader.readAsDataURL(file);
    } finally {
      setIsUploadingFavicon(false);
    }
  };

  const handleRemoveFavicon = () => {
    setFaviconUrl('/favicon.svg');
    if (faviconFileInputRef.current) {
      faviconFileInputRef.current.value = '';
    }
    updateSettingsMutation.mutate({ faviconUrl: '/favicon.svg' });
    toastInfo('Favicon Reset', 'Reverted to default QIN favicon.');
  };

  // Update Settings Mutation
  const updateSettingsMutation = useMutation({
    mutationFn: (newSettings: Partial<SystemSettings>) => settingsApi.updateSettings(newSettings),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['system-settings'] });
      toastSuccess('Settings Saved', 'System configuration updated successfully.');
    },
    onError: (err: any) => {
      toastError('Save Failed', err.message);
    },
  });

  // User Management State
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'user'>('user');
  const [newPermissions, setNewPermissions] = useState<UserPermissions>(ROLE_PRESETS[2].perms);

  // Edit User & Permissions State
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editRole, setEditRole] = useState<'admin' | 'user'>('user');
  const [editPassword, setEditPassword] = useState('');
  const [editPermissions, setEditPermissions] = useState<UserPermissions>(DEFAULT_PERMISSIONS);

  const [resetPwUser, setResetPwUser] = useState<User | null>(null);
  const [adminNewPassword, setAdminNewPassword] = useState('');

  const handleOpenEdit = (u: User) => {
    setEditingUser(u);
    setEditName(u.name || '');
    setEditDesignation(u.designation || '');
    setEditRole(u.role || 'user');
    setEditPassword('');
    const p = u.permissions || (u.role === 'admin' ? ROLE_PRESETS[0].perms : DEFAULT_PERMISSIONS);
    setEditPermissions(JSON.parse(JSON.stringify(p)));
  };

  const handleApplyPreset = (presetId: string, isEditing: boolean) => {
    const found = ROLE_PRESETS.find(p => p.id === presetId);
    if (!found) return;
    if (isEditing) {
      setEditRole(found.role);
      setEditPermissions(JSON.parse(JSON.stringify(found.perms)));
    } else {
      setNewRole(found.role);
      setNewPermissions(JSON.parse(JSON.stringify(found.perms)));
    }
    toastInfo('Preset Applied', `Configured permissions for ${found.label}`);
  };

  // Create User Mutation
  const createUserMutation = useMutation({
    mutationFn: () =>
      usersApi.createUser({
        email: newEmail,
        name: newName,
        designation: newDesignation,
        password: newPassword,
        role: newRole,
        permissions: newPermissions,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toastSuccess('User Created', `Created ${newRole} account for ${newEmail}`);
      setIsCreateUserOpen(false);
      setNewEmail('');
      setNewName('');
      setNewDesignation('');
      setNewPassword('');
      setNewPermissions(ROLE_PRESETS[2].perms);
    },
    onError: (err: any) => toastError('Creation Failed', err.message),
  });

  // Update User & Permissions Mutation
  const updateUserMutation = useMutation({
    mutationFn: () =>
      usersApi.updateUser(editingUser!.email, {
        name: editName,
        designation: editDesignation,
        role: editRole,
        permissions: editPermissions,
        password: editPassword.trim() ? editPassword : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toastSuccess('Permissions Updated', `Access privileges updated for ${editingUser?.email}`);
      setEditingUser(null);
      setEditPassword('');
    },
    onError: (err: any) => toastError('Update Failed', err.message),
  });

  // Reset User Password Mutation
  const resetPasswordMutation = useMutation({
    mutationFn: () => usersApi.resetPassword(resetPwUser?.email || '', adminNewPassword),
    onSuccess: () => {
      toastSuccess('Password Reset', `Password updated for ${resetPwUser?.email}`);
      setResetPwUser(null);
      setAdminNewPassword('');
    },
    onError: (err: any) => toastError('Reset Failed', err.message),
  });

  // Delete User Mutation
  const deleteUserMutation = useMutation({
    mutationFn: (email: string) => usersApi.deleteUser(email),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toastSuccess('User Deleted', 'Account removed from system.');
    },
    onError: (err: any) => toastError('Delete Failed', err.message),
  });

  // Database Lifecycle Actions
  const backupFileInputRef = useRef<HTMLInputElement>(null);

  const exportBackupMutation = useMutation({
    mutationFn: () => quotationsApi.exportBackup(),
    onSuccess: res => {
      const payload = JSON.stringify(res.backup, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename || `qin-db-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toastSuccess(
        'Full DB Backup Downloaded',
        `Exported ${res.count} rows across ${res.tablesCount || 'all'} SQL tables (${res.dialect || 'sql'}).`
      );
    },
    onError: (err: any) => toastError('Backup Export Failed', err.message),
  });

  const restoreDbMutation = useMutation({
    mutationFn: (payload?: { backup?: any; rows?: any[]; filename?: string }) => quotationsApi.restoreData(payload),
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['system-settings'] });
      toastSuccess(
        'Database Restored',
        `Restored ${res.restoredBackup}${res.recordCount ? ` (${res.recordCount} rows)` : ''}.`
      );
    },
    onError: (err: any) => toastError('Restore Failed', err.message),
  });

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const isFullSqlBackup = Boolean(parsed && typeof parsed === 'object' && parsed.tables && typeof parsed.tables === 'object');
      const legacyRows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.rows) ? parsed.rows : null;

      if (!isFullSqlBackup && (!legacyRows || legacyRows.length === 0)) {
        toastError('Invalid Backup File', 'Expected a QIN SQL backup ({ tables: {...} }) or non-empty rows backup.');
        return;
      }

      const summaryLabel = isFullSqlBackup
        ? `${parsed.total_rows || 'all'} rows across ${Object.keys(parsed.tables).length} SQL tables`
        : `${legacyRows!.length} quotation rows`;

      if (confirm(`Restore ${summaryLabel} from "${file.name}"? A pre-restore safety snapshot will be created first.`)) {
        restoreDbMutation.mutate(
          isFullSqlBackup
            ? { backup: parsed, filename: file.name }
            : { rows: legacyRows!, filename: file.name }
        );
      }
    } catch (err: any) {
      toastError('Invalid JSON File', err?.message || 'Could not parse backup file.');
    }
  };

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettingsMutation.mutate({
      companyName,
      shortName,
      tagline,
      logoUrl,
      faviconUrl,
      companyAddress,
      contactEmail,
      contactPhone,
      website,
      taxId,
      timezone,
      currency,
      dateFormat,
      reportHeader,
      reportSubheader,
      reportFooter,
    });
  };

  const handleSaveProposalTemplate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    updateSettingsMutation.mutate({
      proposalTitle,
      proposalSubtitle,
      proposalDefaultValidity,
      proposalDefaultGst: Number(proposalDefaultGst) || 18,
      proposalDeliveryTerms,
      proposalPaymentTerms,
      proposalWarrantyTerms,
      proposalPriceBasis,
      proposalInspectionTerms,
      proposalTaxTerms,
      proposalNotes,
      proposalDisclaimer,
      proposalSignatory1Title,
      proposalSignatory1Name,
      proposalSignatory1Designation,
      proposalSignatory2Title,
      proposalSignatory2Name,
      proposalSignatory2Designation,
      proposalSignatory3Title,
      proposalSignatory3Name,
      proposalSignatory3Designation,
      proposalSignatory4Title,
      proposalSignatory4Name,
      proposalSignatory4Designation,
      proposalOrientation,
      proposalFooterText,
      // Parametric show/hide toggles & logo source
      logoUrl,
      proposalShowLogo,
      proposalLogoSource,
      proposalShowHeader,
      proposalShowCompanyMeta,
      proposalShowRefBox,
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
      proposalShowPaymentTerms,
      proposalShowWarrantyTerms,
      proposalShowPriceBasis,
      proposalShowInspectionTerms,
      proposalShowTaxTerms,
      proposalShowNotes,
      proposalShowDisclaimer,
      proposalShowSignatures,
      proposalShowSignatory1,
      proposalShowSignatory2,
      proposalShowSignatory3,
      proposalShowSignatory4,
      proposalShowFooter,
    });
  };

  const handleResetProposalDefaults = () => {
    setProposalTitle('FORMAL COMMERCIAL & TECHNICAL PROPOSAL');
    setProposalSubtitle('Comprehensive Instrumentation & Engineering Solutions Quotation');
    setProposalDefaultValidity('30 Days from proposal date');
    setProposalDefaultGst(18);
    setProposalDeliveryTerms('4-6 Weeks from the date of confirmed Purchase Order and approved technical drawings.');
    setProposalPaymentTerms('30% Advance along with order, 70% against Proforma Invoice prior to dispatch.');
    setProposalWarrantyTerms('18 months from the date of dispatch or 12 months from commissioning, whichever is earlier.');
    setProposalPriceBasis('Ex-Works Factory / Warehouse Pune, India (Freight & Transit Insurance extra at actuals).');
    setProposalInspectionTerms('Standard in-house factory testing and calibration certificate provided. Third-party inspection charges extra.');
    setProposalTaxTerms('GST extra as applicable at time of invoicing (Current statutory rate: 18%).');
    setProposalNotes('All equipment complies with specified process parameters and industrial certifications.');
    setProposalDisclaimer('This commercial & technical proposal is strictly confidential, proprietary, and subject to final technical evaluation and standard terms & conditions.');
    setProposalSignatory1Title('Prepared By');
    setProposalSignatory1Name('Shivaji Sambherao');
    setProposalSignatory1Designation('Lead E&I Proposal Engineer');
    setProposalSignatory2Title('Technical Verification');
    setProposalSignatory2Name('Rajesh Sharma');
    setProposalSignatory2Designation('Head of Engineering');
    setProposalSignatory3Title('Commercial Authorization');
    setProposalSignatory3Name('Amit Patel');
    setProposalSignatory3Designation('Commercial Director');
    setProposalSignatory4Title('Client Acceptance');
    setProposalSignatory4Name('Authorized Signatory');
    setProposalSignatory4Designation('Client Representative / Seal');
    setProposalOrientation('portrait');
    setProposalFooterText('This commercial & technical proposal is strictly confidential, proprietary, and valid subject to terms stated above.');

    setProposalShowLogo(true);
    setProposalLogoSource('custom');
    setProposalShowHeader(true);
    setProposalShowCompanyMeta(true);
    setProposalShowRefBox(true);
    setProposalShowClientMeta(true);
    setProposalShowTable(true);
    setProposalShowColTag(true);
    setProposalShowColDescription(true);
    setProposalShowMakeModel(true);
    setProposalShowItemSpecs(true);
    setProposalShowColQty(true);
    setProposalShowColRate(true);
    setProposalShowColTotal(true);
    setProposalShowTotals(true);
    setProposalShowSubtotal(true);
    setProposalShowDiscount(true);
    setProposalShowPacking(true);
    setProposalShowFreight(true);
    setProposalShowGst(true);
    setProposalShowGrandTotal(true);
    setProposalShowAmountInWords(true);
    setProposalShowTerms(true);
    setProposalShowDeliveryTerms(true);
    setProposalShowPaymentTerms(true);
    setProposalShowWarrantyTerms(true);
    setProposalShowPriceBasis(true);
    setProposalShowInspectionTerms(true);
    setProposalShowTaxTerms(true);
    setProposalShowNotes(true);
    setProposalShowDisclaimer(true);
    setProposalShowSignatures(true);
    setProposalShowSignatory1(true);
    setProposalShowSignatory2(true);
    setProposalShowSignatory3(true);
    setProposalShowSignatory4(true);
    setProposalShowFooter(true);

    toastInfo('Defaults Restored', 'Standard E&I proposal values loaded. Click "Save Proposal Template" to apply.');
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-xl bg-surface-elevated border border-border shadow-md metallic-edge">
        <div className="space-y-1">
          <Badge variant="primary" size="sm">
            Administrator Control Center
          </Badge>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Administration & Governance Studio
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Configure enterprise identity, theme presets, user access roles, custom metadata fields, and system backups.
          </p>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-border overflow-x-auto pb-1 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab('identity')}
          className={cn(
            'flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-colors whitespace-nowrap cursor-pointer',
            INTERACTIVE_BTN_CLS,
            activeTab === 'identity'
              ? 'bg-primary text-white shadow-md shadow-primary/20'
              : 'text-muted-foreground hover:text-foreground hover:bg-surface-elevated'
          )}
        >
          <Building className="w-4 h-4" />
          <span>Company Identity</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('theme')}
          className={cn(
            'flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-colors whitespace-nowrap cursor-pointer',
            INTERACTIVE_BTN_CLS,
            activeTab === 'theme'
              ? 'bg-primary text-white shadow-md shadow-primary/20'
              : 'text-muted-foreground hover:text-foreground hover:bg-surface-elevated'
          )}
        >
          <Palette className="w-4 h-4" />
          <span>Theme Studio</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('proposal')}
          className={cn(
            'flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-colors whitespace-nowrap cursor-pointer',
            INTERACTIVE_BTN_CLS,
            activeTab === 'proposal'
              ? 'bg-primary text-white shadow-md shadow-primary/20'
              : 'text-muted-foreground hover:text-foreground hover:bg-surface-elevated'
          )}
        >
          <FileText className="w-4 h-4" />
          <span>Proposal & PDF Templates</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={cn(
            'flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-colors whitespace-nowrap cursor-pointer',
            INTERACTIVE_BTN_CLS,
            activeTab === 'users'
              ? 'bg-primary text-white shadow-md shadow-primary/20'
              : 'text-muted-foreground hover:text-foreground hover:bg-surface-elevated'
          )}
        >
          <Users className="w-4 h-4" />
          <span>User Access Management</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('fields')}
          className={cn(
            'flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-colors whitespace-nowrap cursor-pointer',
            INTERACTIVE_BTN_CLS,
            activeTab === 'fields'
              ? 'bg-primary text-white shadow-md shadow-primary/20'
              : 'text-muted-foreground hover:text-foreground hover:bg-surface-elevated'
          )}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Custom Fields & Search</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('system')}
          className={cn(
            'flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-colors whitespace-nowrap cursor-pointer',
            INTERACTIVE_BTN_CLS,
            activeTab === 'system'
              ? 'bg-primary text-white shadow-md shadow-primary/20'
              : 'text-muted-foreground hover:text-foreground hover:bg-surface-elevated'
          )}
        >
          <Server className="w-4 h-4" />
          <span>System Health & Backups</span>
        </button>
      </div>

      {/* Tab 1: Company Identity */}
      {activeTab === 'identity' && (
        <div className="space-y-6">
          <Card variant="glass" className="space-y-6">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Building className="w-5 h-5 text-primary" />
                  <span>Enterprise Company Profile & Brand Presentation</span>
                </CardTitle>
                <CardDescription>
                  Configure corporate identity, brand logo, official coordinates, tax registration, system currencies, and formal report headers.
                </CardDescription>
              </div>
            </CardHeader>

            <form onSubmit={handleSaveIdentity} className="space-y-8 text-xs">
              {/* SECTION 1: Company Logo Studio */}
              <div className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                    <ImageIcon className="w-4 h-4 text-primary" />
                    <span>Company Logo & Brand Mark</span>
                  </div>
                  <Badge variant={logoUrl ? 'primary' : 'outline'} size="sm">
                    {logoUrl ? 'Custom Logo Active' : 'Default Geometric Icon Active'}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left: Dual Surface Live Previews */}
                  <div className="lg:col-span-5 flex flex-col sm:flex-row gap-3 min-w-0">
                    {/* Dark Preview */}
                    <div className="flex-1 min-w-0 flex flex-col justify-center items-center p-4 rounded-xl bg-slate-950/90 border border-white/10 shadow-inner">
                      <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2">Dark Surface</span>
                      <div className="w-20 h-20 rounded-xl bg-surface/80 border border-white/10 flex justify-center items-center overflow-hidden p-2 shadow-md">
                        {logoUrl ? (
                          <img src={logoUrl} alt="Logo Dark Preview" className="max-w-full max-h-full object-contain" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-primary/20 border border-primary/30 flex justify-center items-center text-primary">
                            <Building className="w-6 h-6 text-white" />
                          </div>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground mt-2 font-mono">
                        {logoUrl ? 'Custom Image' : 'Default Icon'}
                      </span>
                    </div>

                    {/* Light Preview */}
                    <div className="flex-1 min-w-0 flex flex-col justify-center items-center p-4 rounded-xl bg-white border border-slate-200 shadow-inner">
                      <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-2">Light Surface</span>
                      <div className="w-20 h-20 rounded-xl bg-slate-50 border border-slate-200 flex justify-center items-center overflow-hidden p-2 shadow-xs">
                        {logoUrl ? (
                          <img src={logoUrl} alt="Logo Light Preview" className="max-w-full max-h-full object-contain" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-primary/20 border border-primary/30 flex justify-center items-center text-primary">
                            <Building className="w-6 h-6 text-white" />
                          </div>
                        )}
                      </div>
                      <span className="text-xs text-slate-500 mt-2 font-mono">
                        {logoUrl ? 'Transparent / PNG' : 'Default Icon'}
                      </span>
                    </div>
                  </div>

                  {/* Right: Upload Controls & Direct URL */}
                  <div className="lg:col-span-7 space-y-3 min-w-0">
                    <p className="text-muted-foreground leading-relaxed">
                      Upload your corporate emblem or official company logo. This logo appears dynamically in the main Sidebar navigation, Top Navigation bar, Engineer Login screen, and Formal Print Quotation documents.
                    </p>

                    <input type="file" aria-label="Upload file"
                      ref={fileInputRef}
                      onChange={handleLogoUpload}
                      accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/gif"
                      className="hidden"
                    />

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        leftIcon={<Upload className="w-3.5 h-3.5" />}
                      >
                        Upload Logo Image
                      </Button>

                      {logoUrl && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={handleRemoveLogo}
                          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                        >
                          Reset to Default
                        </Button>
                      )}
                    </div>

                    <div className="pt-2">
                      <Input label="Or Direct Image URL / CDN Link" aria-label="Or Direct Image URL / CDN Link"
                        value={logoUrl}
                        onChange={e => setLogoUrl(e.target.value)}
                        placeholder="https://example.com/logo.png or data:image/png;base64,..."
                        helperText="Supported formats: PNG, SVG, JPEG, WebP. Recommended: Transparent background."
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 1.5: Favicon & Browser Tab Identity Studio */}
              <div className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                    <Globe className="w-4 h-4 text-secondary" />
                    <span>Favicon & Browser Tab Identity</span>
                  </div>
                  <Badge variant={faviconUrl && faviconUrl !== '/favicon.svg' ? 'secondary' : 'outline'} size="sm">
                    {faviconUrl && faviconUrl !== '/favicon.svg' ? 'Custom Favicon Active' : 'Default QIN Favicon Active'}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left: Dual Surface Simulated Browser Tabs (Stacked vertically to prevent horizontal overflow) */}
                  <div className="lg:col-span-5 flex flex-col gap-3 min-w-0">
                    {/* Dark Browser Tab Simulation */}
                    <div className="flex flex-col p-3 rounded-xl bg-slate-950/95 border border-white/10 shadow-inner min-w-0">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Dark Tab Preview</span>
                        <span className="text-xs text-slate-500 font-mono">Dark Surface</span>
                      </div>
                      <div className="w-full rounded-t-lg bg-slate-900 border-t border-x border-slate-700/80 px-2.5 py-2 flex items-center gap-2 shadow-xs min-w-0">
                        <div className="w-5 h-5 rounded-lg flex justify-center items-center overflow-hidden shrink-0">
                          <img
                            src={faviconUrl || '/favicon.svg'}
                            alt="Favicon Dark Preview"
                            className="w-4 h-4 object-contain"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/favicon.svg';
                            }}
                          />
                        </div>
                        <span className="text-xs text-slate-200 font-medium truncate min-w-0 flex-1" title={`${shortName || 'QIN'} — ${companyName || 'Quotation'}`}>
                          {shortName || 'QIN'} — {companyName || 'Quotation'}
                        </span>
                        <X className="w-3 h-3 text-slate-500 hover:text-slate-300 shrink-0" />
                      </div>
                      <div className="w-full h-3.5 bg-slate-900/60 border-t border-slate-700/40 rounded-b-lg" />
                    </div>

                    {/* Light Browser Tab Simulation */}
                    <div className="flex flex-col p-3 rounded-xl bg-slate-100 border border-slate-300 shadow-inner min-w-0">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs uppercase tracking-wider text-slate-600 font-semibold">Light Tab Preview</span>
                        <span className="text-xs text-slate-500 font-mono">Light Surface</span>
                      </div>
                      <div className="w-full rounded-t-lg bg-white border-t border-x border-slate-300 px-2.5 py-2 flex items-center gap-2 shadow-xs min-w-0">
                        <div className="w-5 h-5 rounded-lg flex justify-center items-center overflow-hidden shrink-0">
                          <img
                            src={faviconUrl || '/favicon.svg'}
                            alt="Favicon Light Preview"
                            className="w-4 h-4 object-contain"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/favicon.svg';
                            }}
                          />
                        </div>
                        <span className="text-xs text-slate-800 font-medium truncate min-w-0 flex-1" title={`${shortName || 'QIN'} — ${companyName || 'Quotation'}`}>
                          {shortName || 'QIN'} — {companyName || 'Quotation'}
                        </span>
                        <X className="w-3 h-3 text-slate-400 hover:text-slate-600 shrink-0" />
                      </div>
                      <div className="w-full h-3.5 bg-slate-200/80 border-t border-slate-300/80 rounded-b-lg" />
                    </div>
                  </div>

                  {/* Right: Favicon Upload Controls & URL */}
                  <div className="lg:col-span-7 space-y-3.5 min-w-0">
                    <p className="text-muted-foreground leading-relaxed text-xs">
                      Upload your official corporate favicon. This icon displays in the browser window tab, browser bookmarks bar, web app shortcuts, and mobile home screen tiles.
                    </p>

                    <input type="file" aria-label="Upload file"
                      ref={faviconFileInputRef}
                      onChange={handleFaviconUpload}
                      accept=".ico,.svg,.png,.webp,.jpg,.jpeg,image/x-icon,image/svg+xml,image/png,image/webp"
                      className="hidden"
                    />

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        isLoading={isUploadingFavicon}
                        onClick={() => faviconFileInputRef.current?.click()}
                        leftIcon={<Upload className="w-3.5 h-3.5" />}
                      >
                        Upload Favicon (.ico, .svg, .png)
                      </Button>

                      {faviconUrl && faviconUrl !== '/favicon.svg' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleRemoveFavicon}
                          leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                        >
                          Reset to Default
                        </Button>
                      )}
                    </div>

                    <div className="pt-2">
                      <Input label="Or Direct Favicon URL / CDN Path" aria-label="Or Direct Favicon URL / CDN Path"
                        value={faviconUrl}
                        onChange={e => setFaviconUrl(e.target.value)}
                        placeholder="/favicon.svg or https://example.com/favicon.ico"
                        helperText="Supported formats: ICO, SVG, PNG, WebP. Recommended: Square 32x32, 48x48, or vector SVG."
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: Legal Entity & Brand Profile */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground border-b border-border pb-2">
                  <Building className="w-4 h-4 text-primary" />
                  <span>Company Legal & Brand Identity</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Company / Enterprise Legal Name" aria-label="Company / Enterprise Legal Name"
                    value={companyName}
                    onChange={e => setCompanyName(e.target.value)}
                    placeholder="e.g., Quotation Intelligence System Ltd."
                    required
                  />

                  <Input label="Short Acronym / System Badge" aria-label="Short Acronym / System Badge"
                    value={shortName}
                    onChange={e => setShortName(e.target.value)}
                    placeholder="e.g., QIN"
                    helperText="Displayed in compact headers, tabs, and sidebar icons."
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Corporate Slogan / Tagline" aria-label="Corporate Slogan / Tagline"
                    value={tagline}
                    onChange={e => setTagline(e.target.value)}
                    placeholder="e.g., Enterprise Instrumentation Quotation & Pricing Intelligence"
                  />

                  <Input label="Corporate Website URL" aria-label="Corporate Website URL"
                    value={website}
                    onChange={e => setWebsite(e.target.value)}
                    placeholder="e.g., https://www.quotation.local"
                  />
                </div>
              </div>

              {/* SECTION 3: Official Contact & Tax Coordinates */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground border-b border-border pb-2">
                  <Mail className="w-4 h-4 text-primary" />
                  <span>Official Contact & Corporate Coordinates</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input label="Official Procurement Email" aria-label="Official Procurement Email"
                    value={contactEmail}
                    onChange={e => setContactEmail(e.target.value)}
                    placeholder="e.g., procurement@quotation.local"
                  />

                  <Input label="Corporate Phone / Support Line" aria-label="Corporate Phone / Support Line"
                    value={contactPhone}
                    onChange={e => setContactPhone(e.target.value)}
                    placeholder="e.g., +91 22 2847 9000"
                  />

                  <Input label="Tax ID / GSTIN / Registration No." aria-label="Tax ID / GSTIN / Registration No."
                    value={taxId}
                    onChange={e => setTaxId(e.target.value)}
                    placeholder="e.g., 27AAACQ1234F1Z5"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                    Physical Office / Manufacturing Plant Address
                  </label>
                  <textarea
                    rows={2}
                    value={companyAddress}
                    onChange={e => setCompanyAddress(e.target.value)}
                    placeholder="e.g., Plot 42, Central Instrumentation Park, Andheri East, Mumbai 400093, Maharashtra, India"
                    className="w-full px-3 py-2 rounded-xl bg-surface border border-border text-foreground text-xs focus:outline-hidden focus:ring-2 focus:ring-primary/40 focus:border-primary resize-y"
                  />
                </div>
              </div>

              {/* SECTION 4: Localization & Currency Standards */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground border-b border-border pb-2">
                  <Globe className="w-4 h-4 text-primary" />
                  <span>Localization, Currency & Regional Formats</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Select label="System Base Currency" aria-label="System Base Currency"
                    value={currency}
                    onChange={e => setCurrency(e.target.value)}
                  >
                    <option value="INR">INR — Indian Rupee (₹)</option>
                    <option value="USD">USD — US Dollar ($)</option>
                    <option value="EUR">EUR — Euro (€)</option>
                    <option value="GBP">GBP — British Pound (£)</option>
                    <option value="AED">AED — UAE Dirham (د.إ)</option>
                    <option value="SGD">SGD — Singapore Dollar (S$)</option>
                    <option value="JPY">JPY — Japanese Yen (¥)</option>
                  </Select>

                  <Select label="Operating Timezone" aria-label="Operating Timezone"
                    value={timezone}
                    onChange={e => setTimezone(e.target.value)}
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST +5:30)</option>
                    <option value="UTC">UTC (Coordinated Universal Time)</option>
                    <option value="Asia/Dubai">Asia/Dubai (GST +4:00)</option>
                    <option value="Europe/London">Europe/London (GMT / BST)</option>
                    <option value="America/New_York">America/New_York (EST / EDT)</option>
                    <option value="Asia/Singapore">Asia/Singapore (SGT +8:00)</option>
                  </Select>

                  <Select label="Standard Date Display Format" aria-label="Standard Date Display Format"
                    value={dateFormat}
                    onChange={e => setDateFormat(e.target.value)}
                  >
                    <option value="DD/MM/YYYY">DD/MM/YYYY (e.g., 26/10/2026)</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD (ISO e.g., 2026-10-26)</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY (US e.g., 10/26/2026)</option>
                  </Select>
                </div>
              </div>

              {/* SECTION 5: Formal Document & Report Customization */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground border-b border-border pb-2">
                  <FileText className="w-4 h-4 text-primary" />
                  <span>Formal Engineering Report & Export Header/Footer</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Engineering Report Header Text" aria-label="Engineering Report Header Text"
                    value={reportHeader}
                    onChange={e => setReportHeader(e.target.value)}
                    placeholder="e.g., QUOTATION INTELLIGENCE SYSTEM — INDUSTRIAL E&I DIVISION"
                  />

                  <Input label="Engineering Report Subheader / Department" aria-label="Engineering Report Subheader / Department"
                    value={reportSubheader}
                    onChange={e => setReportSubheader(e.target.value)}
                    placeholder="e.g., ELECTRICAL & INSTRUMENTATION ENGINEERING INTELLIGENCE"
                  />
                </div>

                <Input label="Formal Report Footer Disclaimer & Proprietary Notice" aria-label="Formal Report Footer Disclaimer & Proprietary Notice"
                  value={reportFooter}
                  onChange={e => setReportFooter(e.target.value)}
                  placeholder="e.g., Confidential & Proprietary — Engineering & Instrumentation Intelligence"
                />
              </div>

              {/* Save Button */}
              <div className="pt-4 border-t border-border flex items-center justify-between">
                <div className="text-xs text-muted-foreground flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>All settings are permanently saved to backend database and synced instantly.</span>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={updateSettingsMutation.isPending}
                  leftIcon={<Save className="w-4 h-4" />}
                >
                  Save Identity Changes
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Tab 2: Theme Studio with Live Preview */}
      {activeTab === 'theme' && (
        <Card variant="glass" className="space-y-6">
          <CardHeader>
            <div>
              <CardTitle>Theme Studio & Live Visual Customizer</CardTitle>
              <CardDescription>
                Select global default themes or fine-tune custom primary accent colors with instant live preview.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {themePresets.map(preset => {
              const isSelected = theme === preset.id;
              return (
                <div role="button" tabIndex={0}
                  key={preset.id}
                  onClick={() => setTheme(preset.id as ThemePreset)}
                  className={`p-4 rounded-xl border text-left transition-colors motion-reduce:transition-none cursor-pointer ${
                    isSelected
                      ? 'border-primary bg-primary/10 shadow-lg shadow-primary/20'
                      : 'border-border bg-surface hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center -space-x-1.5">
                      {preset.colors.map((c, i) => (
                        <span
                          key={i}
                          className="w-5 h-5 rounded-full border border-background shadow-sm shrink-0"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    {isSelected && (
                      <Badge variant="primary" size="sm">
                        ACTIVE
                      </Badge>
                    )}
                  </div>
                  <h4 className="font-heading font-bold text-sm text-foreground">{preset.name}</h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {preset.description}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-border flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Theme changes apply globally across all components, tables, charts, dialogs, and notifications.
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setTheme('midnight-indigo');
                setCustomAccent(undefined);
              }}
            >
              Reset to Factory Default
            </Button>
          </div>
        </Card>
      )}

      {/* Tab: Proposal & PDF Export Template Studio */}
      {activeTab === 'proposal' && (
        <Card variant="glass" className="space-y-6">
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  <span>Formal Proposal & PDF Export Template Studio</span>
                </CardTitle>
                <CardDescription>
                  Configure official document headers, commercial payment & delivery clauses, engineering disclaimers, layout orientation, and the 4-tier signatory authorization matrix.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="#proposal-live-preview"
                  className="px-3 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-elevated text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none"
                >
                  <Eye className="w-3.5 h-3.5 text-primary" />
                  <span>Jump to Preview</span>
                </a>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetProposalDefaults}
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  Reset Defaults
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => handleSaveProposalTemplate()}
                  isLoading={updateSettingsMutation.isPending}
                  leftIcon={<Save className="w-3.5 h-3.5" />}
                >
                  Save Proposal Template
                </Button>
              </div>
            </div>
          </CardHeader>

          <form onSubmit={handleSaveProposalTemplate} className="space-y-6 text-xs">
            {/* Quick Section Jump Bar */}
            <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-surface/80 border border-border">
              {[
                ['#studio-logo', '1. Logo'],
                ['#studio-header', '2. Header & Layout'],
                ['#studio-boq', '3. BOQ Columns'],
                ['#studio-totals', '4. Totals & Tax'],
                ['#studio-terms', '5. Terms & Clauses'],
                ['#studio-signatories', '6. Signatories'],
                ['#proposal-live-preview', 'Live PDF Preview'],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-surface-elevated transition-colors motion-reduce:transition-none"
                >
                  {label}
                </a>
              ))}
            </div>

            {/* SECTION 1: Corporate Logo & Print Identity */}
            <div id="studio-logo" className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <ImageIcon className="w-4 h-4 text-primary" />
                  <span>Proposal & PDF Logo Configuration</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-foreground bg-surface px-3 py-1.5 rounded-lg border border-border">
                    <input aria-label="Show Logo on PDF or Print" type="checkbox"
                      checked={proposalShowLogo}
                      onChange={(e) => setProposalShowLogo(e.target.checked)}
                      className="rounded-lg border-border text-primary focus:ring-primary"
                    />
                    <span>Show Logo on PDF / Print</span>
                  </label>
                  <Badge variant={proposalShowLogo ? 'primary' : 'outline'} size="sm">
                    {proposalShowLogo ? 'LOGO VISIBLE' : 'LOGO HIDDEN'}
                  </Badge>
                </div>
              </div>

              {proposalShowLogo && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border/60">
                  <div className="space-y-3">
                    <label className="text-xs font-bold uppercase text-muted-foreground block tracking-wider">
                      Logo Source for Print & PDF
                    </label>
                    <div className="space-y-2">
                      <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors motion-reduce:transition-none ${
                        proposalLogoSource === 'custom'
                          ? 'border-primary bg-primary/10 shadow-xs'
                          : 'border-border bg-surface hover:border-primary/40'
                      }`}>
                        <input aria-label="Use Custom Uploaded Logo" type="radio"
                          name="proposalLogoSourceAdmin"
                          value="custom"
                          checked={proposalLogoSource === 'custom'}
                          onChange={() => setProposalLogoSource('custom')}
                          className="mt-0.5 text-primary focus:ring-primary"
                        />
                        <div className="flex-1 space-y-2">
                          <div>
                            <div className="font-bold text-foreground flex items-center gap-1.5">
                              <span>Custom Uploaded Logo</span>
                              <Badge variant={logoUrl ? 'success' : 'outline'} size="sm">
                                {logoUrl ? 'Uploaded' : 'None'}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {logoUrl
                                ? 'Uses your custom uploaded company logo on all PDF exports.'
                                : 'No logo uploaded yet — PDF header will use clean text only until you upload one.'}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.preventDefault();
                                setProposalLogoSource('custom');
                                fileInputRef.current?.click();
                              }}
                            >
                              {logoUrl ? 'Change Logo' : 'Upload Logo'}
                            </Button>
                            {logoUrl && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.preventDefault();
                                  handleRemoveLogo();
                                }}
                                className="text-rose-400 hover:text-rose-300"
                              >
                                Remove Logo
                              </Button>
                            )}
                          </div>
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-white border border-slate-300 flex flex-col justify-between">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-2">
                        Active Print Logo Preview
                      </span>
                      <div className="h-16 flex items-center justify-start px-3 bg-slate-50 rounded-lg border border-slate-200">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt="Custom Logo"
                            className="h-12 max-w-[180px] object-contain"
                          />
                        ) : (
                          <span className="text-xs text-slate-500 font-medium">
                            No logo uploaded — PDF will render text header only
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 mt-2 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Applied to all PDF exports, print windows, and customer proposals</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 2: Document Header, Layout & Metadata Controls */}
            <div id="studio-header" className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <SlidersHorizontal className="w-4 h-4 text-primary" />
                  <span>Document Identity, Header & Layout</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-foreground bg-surface px-3 py-1.5 rounded-lg border border-border">
                    <input aria-label="Input field" type="checkbox"
                      checked={proposalShowHeader}
                      onChange={(e) => setProposalShowHeader(e.target.checked)}
                      className="rounded-lg border-border text-primary focus:ring-primary"
                    />
                    <span>Show Header Bar</span>
                  </label>
                  <Badge variant="primary" size="sm">
                    {proposalOrientation.toUpperCase()} ORIENTATION
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input label="Formal Document Title" aria-label="Formal Document Title"
                  value={proposalTitle}
                  onChange={(e) => setProposalTitle(e.target.value)}
                  placeholder="e.g. FORMAL COMMERCIAL & TECHNICAL PROPOSAL"
                  helperText="Prominently displayed at top of printed quotation PDF"
                />
                <Input label="Document Subtitle / Division Descriptor" aria-label="Document Subtitle / Division Descriptor"
                  value={proposalSubtitle}
                  onChange={(e) => setProposalSubtitle(e.target.value)}
                  placeholder="e.g. Comprehensive Instrumentation & Engineering Solutions Quotation"
                  helperText="Displays directly below main document title"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <Input label="Default Validity Period" aria-label="Default Validity Period"
                  value={proposalDefaultValidity}
                  onChange={(e) => setProposalDefaultValidity(e.target.value)}
                  placeholder="e.g. 30 Days from proposal date"
                />
                <Input label="Default Statutory GST Rate (%)" aria-label="Default Statutory GST Rate (%)"
                  type="number"
                  min="0"
                  max="100"
                  value={proposalDefaultGst}
                  onChange={(e) => setProposalDefaultGst(Number(e.target.value) || 0)}
                  placeholder="18"
                />
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground block tracking-wider tracking-wider mb-1">
                    Document Orientation
                  </label>
                  <div className="flex items-center gap-3 h-10 px-3 rounded-xl bg-surface border border-border">
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                      <input aria-label="Input field" type="radio"
                        name="adminOrientation"
                        checked={proposalOrientation === 'portrait'}
                        onChange={() => setProposalOrientation('portrait')}
                        className="text-primary focus:ring-primary"
                      />
                      <span>Portrait (Vertical)</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                      <input aria-label="Input field" type="radio"
                        name="adminOrientation"
                        checked={proposalOrientation === 'landscape'}
                        onChange={() => setProposalOrientation('landscape')}
                        className="text-primary focus:ring-primary"
                      />
                      <span>Landscape (Wide)</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Show / Hide Meta Blocks */}
              <div className="p-3.5 rounded-xl bg-surface border border-border/80 space-y-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                  Header & Proposal Information Visibility Toggles
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                    <input aria-label="Input field" type="checkbox"
                      checked={proposalShowCompanyMeta}
                      onChange={(e) => setProposalShowCompanyMeta(e.target.checked)}
                      className="rounded-lg border-border text-primary focus:ring-primary"
                    />
                    <span className="font-semibold text-foreground">Company Address & GSTIN Meta</span>
                  </label>

                  <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                    <input aria-label="Input field" type="checkbox"
                      checked={proposalShowRefBox}
                      onChange={(e) => setProposalShowRefBox(e.target.checked)}
                      className="rounded-lg border-border text-primary focus:ring-primary"
                    />
                    <span className="font-semibold text-foreground">Proposal Ref & Validity Box</span>
                  </label>

                  <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                    <input aria-label="Input field" type="checkbox"
                      checked={proposalShowClientMeta}
                      onChange={(e) => setProposalShowClientMeta(e.target.checked)}
                      className="rounded-lg border-border text-primary focus:ring-primary"
                    />
                    <span className="font-semibold text-foreground">Client & Project Target Box</span>
                  </label>
                </div>
              </div>
            </div>

            {/* SECTION 3: Bill of Quantities (BOQ) Table & Column Toggles */}
            <div id="studio-boq" className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <Layers className="w-4 h-4 text-secondary" />
                  <span>Bill of Quantities (BOQ) Table & Column Visibility</span>
                </div>
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-foreground bg-surface px-3 py-1.5 rounded-lg border border-border">
                  <input aria-label="Input field" type="checkbox"
                    checked={proposalShowTable}
                    onChange={(e) => setProposalShowTable(e.target.checked)}
                    className="rounded-lg border-border text-primary focus:ring-primary"
                  />
                  <span>Show BOQ Table</span>
                </label>
              </div>

              {proposalShowTable && (
                <div className="p-3.5 rounded-xl bg-surface border border-border/80 space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                    Select Which Table Columns & Item Attributes Appear in Print / PDF
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowColTag}
                        onChange={(e) => setProposalShowColTag(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Tag No.</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowColDescription}
                        onChange={(e) => setProposalShowColDescription(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Description</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowMakeModel}
                        onChange={(e) => setProposalShowMakeModel(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Make / Model</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowItemSpecs}
                        onChange={(e) => setProposalShowItemSpecs(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Size / Specs</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowColQty}
                        onChange={(e) => setProposalShowColQty(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Quantity</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowColRate}
                        onChange={(e) => setProposalShowColRate(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Unit Rate</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowColTotal}
                        onChange={(e) => setProposalShowColTotal(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Total Price</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 4: Financial Summary & Adjustments Toggles */}
            <div id="studio-totals" className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <Receipt className="w-4 h-4 text-emerald-400" />
                  <span>Commercial Financial Summary & Adjustments Visibility</span>
                </div>
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-foreground bg-surface px-3 py-1.5 rounded-lg border border-border">
                  <input aria-label="Input field" type="checkbox"
                    checked={proposalShowTotals}
                    onChange={(e) => setProposalShowTotals(e.target.checked)}
                    className="rounded-lg border-border text-primary focus:ring-primary"
                  />
                  <span>Show Financial Summary Box</span>
                </label>
              </div>

              {proposalShowTotals && (
                <div className="p-3.5 rounded-xl bg-surface border border-border/80 space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                    Financial Rows & Statutory Breakdown
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowSubtotal}
                        onChange={(e) => setProposalShowSubtotal(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Subtotal</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowDiscount}
                        onChange={(e) => setProposalShowDiscount(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Discount</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowPacking}
                        onChange={(e) => setProposalShowPacking(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Packing (P&F)</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowFreight}
                        onChange={(e) => setProposalShowFreight(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Freight</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowGst}
                        onChange={(e) => setProposalShowGst(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">GST Taxes</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowGrandTotal}
                        onChange={(e) => setProposalShowGrandTotal(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-bold text-foreground">Grand Total</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-surface-muted/60 border border-border/50 cursor-pointer hover:border-primary/40">
                      <input aria-label="Input field" type="checkbox"
                        checked={proposalShowAmountInWords}
                        onChange={(e) => setProposalShowAmountInWords(e.target.checked)}
                        className="rounded-lg border-border text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">Amount in Words</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 5: Standard Commercial Terms & Conditions (8 Clauses with Individual Show/Hide) */}
            <div id="studio-terms" className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <Shield className="w-4 h-4 text-emerald-400" />
                  <span>Standard Commercial Terms & Conditions (8 Clauses)</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-foreground bg-surface px-3 py-1.5 rounded-lg border border-border">
                    <input aria-label="Input field" type="checkbox"
                      checked={proposalShowTerms}
                      onChange={(e) => setProposalShowTerms(e.target.checked)}
                      className="rounded-lg border-border text-primary focus:ring-primary"
                    />
                    <span>Show Commercial Terms</span>
                  </label>
                  <span className="text-xs text-muted-foreground">
                    Pre-populated when engineers create formal proposal exports
                  </span>
                </div>
              </div>

              {proposalShowTerms && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Clause 1: Delivery Timeline */}
                    <div className="p-3 rounded-xl bg-surface border border-border/80 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-foreground">1. Delivery Timeline Clause</label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                          <input aria-label="Input field" type="checkbox"
                            checked={proposalShowDeliveryTerms}
                            onChange={(e) => setProposalShowDeliveryTerms(e.target.checked)}
                            className="rounded-lg border-border text-primary focus:ring-primary"
                          />
                          <span>Show</span>
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={proposalDeliveryTerms}
                        onChange={(e) => setProposalDeliveryTerms(e.target.value)}
                        className="w-full p-2.5 rounded-lg bg-surface-muted/50 border border-border text-xs focus:border-primary focus:outline-hidden"
                      />
                    </div>

                    {/* Clause 2: Payment Terms */}
                    <div className="p-3 rounded-xl bg-surface border border-border/80 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-foreground">2. Payment Terms Clause</label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                          <input aria-label="Input field" type="checkbox"
                            checked={proposalShowPaymentTerms}
                            onChange={(e) => setProposalShowPaymentTerms(e.target.checked)}
                            className="rounded-lg border-border text-primary focus:ring-primary"
                          />
                          <span>Show</span>
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={proposalPaymentTerms}
                        onChange={(e) => setProposalPaymentTerms(e.target.value)}
                        className="w-full p-2.5 rounded-lg bg-surface-muted/50 border border-border text-xs focus:border-primary focus:outline-hidden"
                      />
                    </div>

                    {/* Clause 3: Warranty */}
                    <div className="p-3 rounded-xl bg-surface border border-border/80 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-foreground">3. Warranty & Guarantee Clause</label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                          <input aria-label="Input field" type="checkbox"
                            checked={proposalShowWarrantyTerms}
                            onChange={(e) => setProposalShowWarrantyTerms(e.target.checked)}
                            className="rounded-lg border-border text-primary focus:ring-primary"
                          />
                          <span>Show</span>
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={proposalWarrantyTerms}
                        onChange={(e) => setProposalWarrantyTerms(e.target.value)}
                        className="w-full p-2.5 rounded-lg bg-surface-muted/50 border border-border text-xs focus:border-primary focus:outline-hidden"
                      />
                    </div>

                    {/* Clause 4: Price Basis */}
                    <div className="p-3 rounded-xl bg-surface border border-border/80 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-foreground">4. Price Basis & Dispatch Point</label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                          <input aria-label="Input field" type="checkbox"
                            checked={proposalShowPriceBasis}
                            onChange={(e) => setProposalShowPriceBasis(e.target.checked)}
                            className="rounded-lg border-border text-primary focus:ring-primary"
                          />
                          <span>Show</span>
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={proposalPriceBasis}
                        onChange={(e) => setProposalPriceBasis(e.target.value)}
                        className="w-full p-2.5 rounded-lg bg-surface-muted/50 border border-border text-xs focus:border-primary focus:outline-hidden"
                      />
                    </div>

                    {/* Clause 5: Inspection */}
                    <div className="p-3 rounded-xl bg-surface border border-border/80 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-foreground">5. Inspection & Quality Assurance</label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                          <input aria-label="Input field" type="checkbox"
                            checked={proposalShowInspectionTerms}
                            onChange={(e) => setProposalShowInspectionTerms(e.target.checked)}
                            className="rounded-lg border-border text-primary focus:ring-primary"
                          />
                          <span>Show</span>
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={proposalInspectionTerms}
                        onChange={(e) => setProposalInspectionTerms(e.target.value)}
                        className="w-full p-2.5 rounded-lg bg-surface-muted/50 border border-border text-xs focus:border-primary focus:outline-hidden"
                      />
                    </div>

                    {/* Clause 6: Tax */}
                    <div className="p-3 rounded-xl bg-surface border border-border/80 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-foreground">6. Statutory Taxes & Duties</label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                          <input aria-label="Input field" type="checkbox"
                            checked={proposalShowTaxTerms}
                            onChange={(e) => setProposalShowTaxTerms(e.target.checked)}
                            className="rounded-lg border-border text-primary focus:ring-primary"
                          />
                          <span>Show</span>
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={proposalTaxTerms}
                        onChange={(e) => setProposalTaxTerms(e.target.value)}
                        className="w-full p-2.5 rounded-lg bg-surface-muted/50 border border-border text-xs focus:border-primary focus:outline-hidden"
                      />
                    </div>
                  </div>

                  {/* Clause 7: Process Notes */}
                  <div className="p-3 rounded-xl bg-surface border border-border/80 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-foreground">7. Technical & Process Notes</label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                        <input aria-label="Input field" type="checkbox"
                          checked={proposalShowNotes}
                          onChange={(e) => setProposalShowNotes(e.target.checked)}
                          className="rounded-lg border-border text-primary focus:ring-primary"
                        />
                        <span>Show</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      value={proposalNotes}
                      onChange={(e) => setProposalNotes(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-surface-muted/50 border border-border text-xs focus:border-primary focus:outline-hidden"
                      placeholder="Standard engineering notes, compliance codes, test parameters..."
                    />
                  </div>

                  {/* Clause 8: Statutory Disclaimer */}
                  <div className="p-3 rounded-xl bg-surface border border-amber-500/30 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-amber-400">8. Statutory & Legal Disclaimer</label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                        <input aria-label="Input field" type="checkbox"
                          checked={proposalShowDisclaimer}
                          onChange={(e) => setProposalShowDisclaimer(e.target.checked)}
                          className="rounded-lg border-border text-primary focus:ring-primary"
                        />
                        <span>Show</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      value={proposalDisclaimer}
                      onChange={(e) => setProposalDisclaimer(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-surface-muted/50 border border-amber-500/30 text-xs focus:border-primary focus:outline-hidden"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 6: Four-Tier Signatory Matrix */}
            <div id="studio-signatories" className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <Users className="w-4 h-4 text-secondary" />
                  <span>Four-Tier Signatory & Authorization Matrix</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-foreground bg-surface px-3 py-1.5 rounded-lg border border-border">
                    <input aria-label="Input field" type="checkbox"
                      checked={proposalShowSignatures}
                      onChange={(e) => setProposalShowSignatures(e.target.checked)}
                      className="rounded-lg border-border text-primary focus:ring-primary"
                    />
                    <span>Enable Signatures</span>
                  </label>
                  <Badge variant="secondary" size="sm">
                    4 Approval Blocks
                  </Badge>
                </div>
              </div>

              {proposalShowSignatures && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Signatory 1 */}
                  <div className="p-3.5 rounded-xl bg-surface border border-border/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary block">
                        Signatory 1 (Originator)
                      </span>
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                        <input aria-label="Input field" type="checkbox"
                          checked={proposalShowSignatory1}
                          onChange={(e) => setProposalShowSignatory1(e.target.checked)}
                          className="rounded-lg border-border text-primary focus:ring-primary"
                        />
                        <span>Show</span>
                      </label>
                    </div>
                    <Input label="Role / Title" aria-label="Role / Title"
                      value={proposalSignatory1Title}
                      onChange={(e) => setProposalSignatory1Title(e.target.value)}
                    />
                    <Input label="Default Name" aria-label="Default Name"
                      value={proposalSignatory1Name}
                      onChange={(e) => setProposalSignatory1Name(e.target.value)}
                    />
                    <Input label="Designation" aria-label="Designation"
                      value={proposalSignatory1Designation}
                      onChange={(e) => setProposalSignatory1Designation(e.target.value)}
                    />
                  </div>

                  {/* Signatory 2 */}
                  <div className="p-3.5 rounded-xl bg-surface border border-border/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-secondary block">
                        Signatory 2 (Technical)
                      </span>
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                        <input aria-label="Input field" type="checkbox"
                          checked={proposalShowSignatory2}
                          onChange={(e) => setProposalShowSignatory2(e.target.checked)}
                          className="rounded-lg border-border text-primary focus:ring-primary"
                        />
                        <span>Show</span>
                      </label>
                    </div>
                    <Input label="Role / Title" aria-label="Role / Title"
                      value={proposalSignatory2Title}
                      onChange={(e) => setProposalSignatory2Title(e.target.value)}
                    />
                    <Input label="Default Name" aria-label="Default Name"
                      value={proposalSignatory2Name}
                      onChange={(e) => setProposalSignatory2Name(e.target.value)}
                    />
                    <Input label="Designation" aria-label="Designation"
                      value={proposalSignatory2Designation}
                      onChange={(e) => setProposalSignatory2Designation(e.target.value)}
                    />
                  </div>

                  {/* Signatory 3 */}
                  <div className="p-3.5 rounded-xl bg-surface border border-border/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary block">
                        Signatory 3 (Commercial)
                      </span>
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                        <input aria-label="Input field" type="checkbox"
                          checked={proposalShowSignatory3}
                          onChange={(e) => setProposalShowSignatory3(e.target.checked)}
                          className="rounded-lg border-border text-primary focus:ring-primary"
                        />
                        <span>Show</span>
                      </label>
                    </div>
                    <Input label="Role / Title" aria-label="Role / Title"
                      value={proposalSignatory3Title}
                      onChange={(e) => setProposalSignatory3Title(e.target.value)}
                    />
                    <Input label="Default Name" aria-label="Default Name"
                      value={proposalSignatory3Name}
                      onChange={(e) => setProposalSignatory3Name(e.target.value)}
                    />
                    <Input label="Designation" aria-label="Designation"
                      value={proposalSignatory3Designation}
                      onChange={(e) => setProposalSignatory3Designation(e.target.value)}
                    />
                  </div>

                  {/* Signatory 4 */}
                  <div className="p-3.5 rounded-xl bg-surface border border-border/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 block">
                        Signatory 4 (Customer)
                      </span>
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground">
                        <input aria-label="Input field" type="checkbox"
                          checked={proposalShowSignatory4}
                          onChange={(e) => setProposalShowSignatory4(e.target.checked)}
                          className="rounded-lg border-border text-primary focus:ring-primary"
                        />
                        <span>Show</span>
                      </label>
                    </div>
                    <Input label="Role / Title" aria-label="Role / Title"
                      value={proposalSignatory4Title}
                      onChange={(e) => setProposalSignatory4Title(e.target.value)}
                    />
                    <Input label="Default Name" aria-label="Default Name"
                      value={proposalSignatory4Name}
                      onChange={(e) => setProposalSignatory4Name(e.target.value)}
                    />
                    <Input label="Designation" aria-label="Designation"
                      value={proposalSignatory4Designation}
                      onChange={(e) => setProposalSignatory4Designation(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 7: Document Footer Notice */}
            <div className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <FileText className="w-4 h-4 text-primary" />
                  <span>Proposal Footer & Proprietary Statement</span>
                </div>
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-foreground bg-surface px-3 py-1.5 rounded-lg border border-border">
                  <input aria-label="Input field" type="checkbox"
                    checked={proposalShowFooter}
                    onChange={(e) => setProposalShowFooter(e.target.checked)}
                    className="rounded-lg border-border text-primary focus:ring-primary"
                  />
                  <span>Show Footer</span>
                </label>
              </div>

              {proposalShowFooter && (
                <div className="space-y-1">
                  <textarea
                    rows={2}
                    value={proposalFooterText}
                    onChange={(e) => setProposalFooterText(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-surface border border-border text-xs focus:border-primary focus:outline-hidden"
                    placeholder="This commercial & technical proposal is strictly confidential, proprietary..."
                  />
                </div>
              )}
            </div>

            {/* SECTION 8: Live Simulated Document Preview */}
            <div id="proposal-live-preview" className="p-5 rounded-xl bg-surface-muted/50 border border-border/80 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <Eye className="w-4 h-4 text-primary" />
                  <span>Live Template Visual Simulation (Respects All Show / Hide Toggles)</span>
                </div>
                <span className="text-xs text-muted-foreground font-mono">
                  Scale: 100% • {proposalOrientation.toUpperCase()}
                </span>
              </div>

              <div className="p-6 rounded-xl bg-white text-slate-900 border border-slate-300 shadow-inner space-y-4 font-sans text-xs leading-relaxed">
                {/* Header */}
                {proposalShowHeader && (
                  <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3 gap-4">
                    <div className="flex items-center gap-3">
                      {proposalShowLogo && logoUrl ? (
                        <img src={logoUrl} alt="Logo" className="h-10 max-w-[130px] object-contain shrink-0" />
                      ) : null}
                      <div>
                        <div className="font-bold text-base text-slate-900 tracking-tight">{companyName || 'Enterprise Procurement Organization'}</div>
                        <div className="font-bold text-xs text-slate-700 uppercase tracking-wide">{proposalTitle}</div>
                        <div className="text-xs text-slate-500">{proposalSubtitle}</div>
                        {proposalShowCompanyMeta && (
                          <div className="text-xs text-slate-400 mt-0.5">
                            {companyAddress || 'Corporate Office'} • {contactEmail || 'procurement@enterprise.local'} • {contactPhone || '+91 00 0000 0000'} {taxId ? `• GSTIN: ${taxId}` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                    {proposalShowRefBox && (
                      <div className="text-right shrink-0">
                        <span className="bg-slate-900 text-white px-2 py-0.5 rounded-lg text-xs font-bold tracking-wider">
                          FORMAL PROPOSAL
                        </span>
                        <div className="text-xs font-mono font-bold mt-1 text-slate-900">QIN-PROP-2026-8252</div>
                        <div className="text-xs text-slate-500">Date: 18.11.2026</div>
                        <div className="text-xs text-slate-600 font-semibold">Validity: {proposalDefaultValidity}</div>
                      </div>
                    )}
                  </div>
                )}

                {/* Client & Project Box */}
                {proposalShowClientMeta && (
                  <div className="grid grid-cols-2 gap-4 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <div><span className="text-slate-500 font-medium">Quotation To:</span> <strong>Valued Industrial Client</strong></div>
                      <div><span className="text-slate-500 font-medium">Attention:</span> Procurement & Engineering Manager</div>
                    </div>
                    <div>
                      <div><span className="text-slate-500 font-medium">Project / Site:</span> Plant Site, Industrial Area</div>
                      <div><span className="text-slate-500 font-medium">Price Basis:</span> {proposalPriceBasis}</div>
                    </div>
                  </div>
                )}

                {/* BOQ Table */}
                {proposalShowTable && (
                  <div className="border border-slate-300 rounded-lg overflow-hidden">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-900 text-white font-bold uppercase tracking-wider text-xs">
                        <tr>
                          <th className="p-2 w-8 text-left">#</th>
                          {proposalShowColTag && <th className="p-2 w-28">Tag No</th>}
                          {proposalShowColDescription && <th className="p-2">Item Description</th>}
                          {proposalShowItemSpecs && <th className="p-2 w-32">Size / Specs</th>}
                          {proposalShowColQty && <th className="p-2 w-12 text-right">Qty</th>}
                          {proposalShowColRate && <th className="p-2 w-24 text-right">Unit Rate (₹)</th>}
                          {proposalShowColTotal && <th className="p-2 w-28 text-right">Total (₹)</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        <tr className="bg-white">
                          <td className="p-2 text-left text-slate-500 tabular-nums">1</td>
                          {proposalShowColTag && <td className="p-2 font-mono font-bold text-slate-700">EST/2627/2195</td>}
                          {proposalShowColDescription && (
                            <td className="p-2">
                              <div className="font-bold text-slate-900">Laptop Battery</div>
                              {proposalShowMakeModel && <div className="text-xs text-slate-500">Make: DELL | Model: Inspiron 15 3511</div>}
                            </td>
                          )}
                          {proposalShowItemSpecs && <td className="p-2 text-slate-600">Standard 42Wh</td>}
                          {proposalShowColQty && <td className="p-2 text-right font-semibold tabular-nums">1</td>}
                          {proposalShowColRate && <td className="p-2 text-right font-mono tabular-nums">₹2,250.00</td>}
                          {proposalShowColTotal && <td className="p-2 text-right font-mono font-bold text-slate-900 tabular-nums">₹2,250.00</td>}
                        </tr>
                        <tr className="bg-slate-50/50">
                          <td className="p-2 text-left text-slate-500 tabular-nums">2</td>
                          {proposalShowColTag && <td className="p-2 font-mono font-bold text-slate-700">2009457217_FINALR2</td>}
                          {proposalShowColDescription && (
                            <td className="p-2">
                              <div className="font-bold text-slate-900">CORIOLIS FLOW TRANSMITTER</div>
                              {proposalShowMakeModel && <div className="text-xs text-slate-500">Make: F&H | Model: 8E3B50-170M2/0</div>}
                            </td>
                          )}
                          {proposalShowItemSpecs && <td className="p-2 text-slate-600">80 NB / 150# / 0-36000 kg/hr</td>}
                          {proposalShowColQty && <td className="p-2 text-right font-semibold tabular-nums">1</td>}
                          {proposalShowColRate && <td className="p-2 text-right font-mono tabular-nums">₹10,18,000.00</td>}
                          {proposalShowColTotal && <td className="p-2 text-right font-mono font-bold text-slate-900 tabular-nums">₹10,18,000.00</td>}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Financial Summary & Amount in Words */}
                {proposalShowTotals && (
                  <div className="flex flex-col sm:flex-row items-stretch justify-between gap-4 pt-1">
                    <div className="flex-1">
                      {proposalShowAmountInWords && (
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                          <span className="text-xs uppercase tracking-wider font-bold text-slate-400 block">Amount in Words:</span>
                          <span className="font-semibold text-slate-800">Twelve Lakh Three Thousand Nine Hundred Fifteen Rupees Only</span>
                        </div>
                      )}
                    </div>
                    <div className="w-full sm:w-72 space-y-1 text-xs">
                      {proposalShowSubtotal && (
                        <div className="flex justify-between py-0.5 text-slate-600">
                          <span>Subtotal:</span>
                          <span className="font-mono tabular-nums">₹10,20,250.00</span>
                        </div>
                      )}
                      {proposalShowDiscount && (
                        <div className="flex justify-between py-0.5 text-emerald-700">
                          <span>Discount (0%):</span>
                          <span className="font-mono tabular-nums">- ₹0.00</span>
                        </div>
                      )}
                      {proposalShowPacking && (
                        <div className="flex justify-between py-0.5 text-slate-600">
                          <span>Packing & Forwarding:</span>
                          <span className="font-mono tabular-nums">₹0.00</span>
                        </div>
                      )}
                      {proposalShowFreight && (
                        <div className="flex justify-between py-0.5 text-slate-600">
                          <span>Freight & Transit Insurance:</span>
                          <span className="font-mono tabular-nums">₹0.00</span>
                        </div>
                      )}
                      {proposalShowGst && (
                        <div className="flex justify-between py-0.5 text-slate-600">
                          <span>GST ({proposalDefaultGst}%):</span>
                          <span className="font-mono tabular-nums">₹1,83,645.00</span>
                        </div>
                      )}
                      {proposalShowGrandTotal && (
                        <div className="flex justify-between py-1 px-2 rounded-lg bg-slate-900 text-white font-bold text-xs">
                          <span>GRAND TOTAL (INR):</span>
                          <span className="font-mono tabular-nums">₹12,03,895.00</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Commercial Terms & Conditions */}
                {proposalShowTerms && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="font-bold uppercase tracking-wider text-slate-800 text-xs border-b border-slate-200 pb-1 mb-1">
                      Commercial Terms & Conditions
                    </div>
                    {proposalShowDeliveryTerms && <div><strong>1. Delivery Period:</strong> {proposalDeliveryTerms}</div>}
                    {proposalShowPaymentTerms && <div><strong>2. Payment Terms:</strong> {proposalPaymentTerms}</div>}
                    {proposalShowWarrantyTerms && <div><strong>3. Warranty Period:</strong> {proposalWarrantyTerms}</div>}
                    {proposalShowPriceBasis && <div><strong>4. Price Basis:</strong> {proposalPriceBasis}</div>}
                    {proposalShowInspectionTerms && <div><strong>5. Inspection & Quality:</strong> {proposalInspectionTerms}</div>}
                    {proposalShowTaxTerms && <div><strong>6. Statutory Taxes:</strong> {proposalTaxTerms}</div>}
                    {proposalShowNotes && <div><strong>7. Notes & Guidelines:</strong> {proposalNotes}</div>}
                  </div>
                )}

                {/* Legal Disclaimer */}
                {proposalShowDisclaimer && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                    <strong>NOTICE & DISCLAIMER:</strong> {proposalDisclaimer}
                  </div>
                )}

                {/* 4-Tier Signatories */}
                {proposalShowSignatures && (
                  <div className="grid grid-cols-4 gap-2 pt-4 border-t border-slate-300 text-left text-xs">
                    {proposalShowSignatory1 && (
                      <div className="border-t border-slate-400 pt-1">
                        <strong>{proposalSignatory1Title}</strong>
                        <div className="text-slate-800 font-semibold">{proposalSignatory1Name}</div>
                        <div className="text-xs text-slate-500">{proposalSignatory1Designation}</div>
                      </div>
                    )}
                    {proposalShowSignatory2 && (
                      <div className="border-t border-slate-400 pt-1">
                        <strong>{proposalSignatory2Title}</strong>
                        <div className="text-slate-800 font-semibold">{proposalSignatory2Name}</div>
                        <div className="text-xs text-slate-500">{proposalSignatory2Designation}</div>
                      </div>
                    )}
                    {proposalShowSignatory3 && (
                      <div className="border-t border-slate-400 pt-1">
                        <strong>{proposalSignatory3Title}</strong>
                        <div className="text-slate-800 font-semibold">{proposalSignatory3Name}</div>
                        <div className="text-xs text-slate-500">{proposalSignatory3Designation}</div>
                      </div>
                    )}
                    {proposalShowSignatory4 && (
                      <div className="border-t border-slate-400 pt-1">
                        <strong>{proposalSignatory4Title}</strong>
                        <div className="text-slate-800 font-semibold">{proposalSignatory4Name}</div>
                        <div className="text-xs text-slate-500">{proposalSignatory4Designation}</div>
                      </div>
                    )}
                  </div>
                )}

                {/* Footer */}
                {proposalShowFooter && (
                  <div className="pt-2 border-t border-slate-200 text-center text-xs text-slate-400">
                    {proposalFooterText}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <span className="text-xs text-muted-foreground">
                All saved parameters automatically initialize into the engineer's proposal export builder.
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetProposalDefaults}
                >
                  Reset Defaults
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={updateSettingsMutation.isPending}
                  leftIcon={<Save className="w-3.5 h-3.5" />}
                >
                  Save Proposal Template
                </Button>
              </div>
            </div>
          </form>
        </Card>
      )}

      {/* Tab 3: User Management */}
      {activeTab === 'users' && (
        <Card variant="glass" className="space-y-5">
          <CardHeader>
            <div>
              <CardTitle>Corporate Governance & User Permissions ({users.length})</CardTitle>
              <CardDescription>
                Configure granular CRUD rights (View, Create, Modify, Delete, Export, Import) and portal workspace access per user account.
              </CardDescription>
            </div>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setNewPermissions(ROLE_PRESETS[2].perms);
                setNewRole('user');
                setIsCreateUserOpen(true);
              }}
            >
              Add New User
            </Button>
          </CardHeader>

          {/* User Metrics Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-surface border border-border flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex justify-center items-center text-primary font-bold">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Total Accounts</div>
                <div className="font-mono font-bold text-base text-foreground">{users.length}</div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface border border-border flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-surface border border-border flex justify-center items-center text-primary">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">System Admins</div>
                <div className="font-mono font-bold text-base text-foreground">
                  {users.filter(u => u.role === 'admin').length}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface border border-border flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-surface border border-border flex justify-center items-center text-emerald-400 font-bold">
                <Edit3 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Can Modify Prices</div>
                <div className="font-mono font-bold text-base text-foreground">
                  {users.filter(u => u.role === 'admin' || u.permissions?.canEdit).length}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface border border-border flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-surface border border-border flex justify-center items-center text-primary">
                <FileUp className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Can Ingest & OCR</div>
                <div className="font-mono font-bold text-base text-foreground">
                  {users.filter(u => u.role === 'admin' || u.permissions?.canImport).length}
                </div>
              </div>
            </div>
          </div>

          {/* User Table with Granular Badges */}
          <div className="overflow-x-auto rounded-xl border border-border bg-surface-elevated/40">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground uppercase bg-surface-elevated/80 tracking-wider tracking-wider">
                  <th className="py-3 px-3.5">Account & Identity</th>
                  <th className="py-3 px-3">Role & Designation</th>
                  <th className="py-3 px-3">Granular CRUD Privileges</th>
                  <th className="py-3 px-3">Portal Modules</th>
                  <th className="py-3 px-3 text-right">Governance Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {users.map(u => {
                  const perms: UserPermissions =
                    u.permissions || (u.role === 'admin' ? ROLE_PRESETS[0].perms : DEFAULT_PERMISSIONS);
                  const activeModCount = countActiveModules(perms);
                  const initials = u.name
                    ? u.name
                        .split(' ')
                        .map(n => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()
                    : 'U';

                  return (
                    <tr key={u.email} className="hover:bg-surface-elevated/70 transition-colors motion-reduce:transition-none">
                      <td className="py-3.5 px-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary/30 to-secondary/30 border border-primary/20 flex justify-center items-center font-bold text-primary shrink-0 text-xs shadow-sm">
                            {initials}
                          </div>
                          <div>
                            <div className="font-semibold text-foreground text-xs">{u.name}</div>
                            <div className="font-mono text-xs text-muted-foreground">{u.email}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant={u.role === 'admin' ? 'primary' : 'neutral'}
                              size="sm"
                              className="font-bold tracking-wider text-xs"
                            >
                              {u.role === 'admin' && <Shield className="w-3 h-3 mr-1" />}
                              {u.role.toUpperCase()}
                            </Badge>
                          </div>
                          <div className="text-xs text-muted-foreground line-clamp-1">
                            {u.designation || 'Engineering Specialist'}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-medium border transition-colors',
                              perms.canView
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                                : 'bg-surface border-border text-muted-foreground/40 line-through'
                            )}
                            title={perms.canView ? 'View Data: Granted' : 'View Data: Disabled'}
                          >
                            <Eye className="w-2.5 h-2.5" /> VIEW
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-medium border transition-colors',
                              perms.canCreate
                                ? 'bg-cyan-500/10 border-cyan-500/30 text-primary'
                                : 'bg-surface border-border text-muted-foreground/40 line-through'
                            )}
                            title={perms.canCreate ? 'Create Records: Granted' : 'Create Records: Disabled'}
                          >
                            <Plus className="w-2.5 h-2.5" /> CREATE
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-medium border transition-colors',
                              perms.canEdit
                                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                                : 'bg-surface border-border text-muted-foreground/40 line-through'
                            )}
                            title={perms.canEdit ? 'Edit/Modify Prices & Specs: Granted' : 'Edit/Modify: Disabled'}
                          >
                            <Pencil className="w-2.5 h-2.5" /> MODIFY
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-medium border transition-colors',
                              perms.canDelete
                                ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                                : 'bg-surface border-border text-muted-foreground/40 line-through'
                            )}
                            title={perms.canDelete ? 'Delete Items & Quotes: Granted' : 'Delete Items: Disabled'}
                          >
                            <Trash2 className="w-2.5 h-2.5" /> DELETE
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-medium border transition-colors',
                              perms.canExport
                                ? 'bg-indigo-500/10 border-indigo-500/30 text-primary'
                                : 'bg-surface border-border text-muted-foreground/40 line-through'
                            )}
                            title={perms.canExport ? 'Export PDF & Excel: Granted' : 'Export: Disabled'}
                          >
                            <Download className="w-2.5 h-2.5" /> EXPORT
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-medium border transition-colors',
                              perms.canImport
                                ? 'bg-purple-500/10 border-purple-500/30 text-purple-400'
                                : 'bg-surface border-border text-muted-foreground/40 line-through'
                            )}
                            title={perms.canImport ? 'Import PDF & OCR: Granted' : 'Import: Disabled'}
                          >
                            <FileUp className="w-2.5 h-2.5" /> IMPORT
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="space-y-1">
                          <span
                            className={cn(
                              'inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-semibold border',
                              activeModCount === 8
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                                : activeModCount >= 5
                                ? 'bg-primary/10 border-primary/30 text-primary'
                                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                            )}
                          >
                            {activeModCount}/8 Modules Active
                          </span>
                          <div className="flex flex-wrap gap-1 text-xs text-muted-foreground">
                            {perms.modules?.search && <span className="px-1 py-0.2 rounded-lg bg-surface border border-border">Search</span>}
                            {perms.modules?.pricing && <span className="px-1 py-0.2 rounded-lg bg-surface border border-border">Pricing</span>}
                            {perms.modules?.analysis && <span className="px-1 py-0.2 rounded-lg bg-surface border border-border">Analysis</span>}
                            {perms.modules?.import && <span className="px-1 py-0.2 rounded-lg bg-surface border border-border">OCR</span>}
                            {perms.modules?.reports && <span className="px-1 py-0.2 rounded-lg bg-surface border border-border">Reports</span>}
                            {perms.modules?.audit && <span className="px-1 py-0.2 rounded-lg bg-surface border border-border">Audit</span>}
                            {perms.modules?.admin && <span className="px-1 py-0.2 rounded-lg bg-surface border border-border">Admin</span>}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                            onClick={() => handleOpenEdit(u)}
                            className="text-xs h-7 px-2.5"
                          >
                            Edit Access
                          </Button>
                          <button
                            type="button"
                            onClick={() => setResetPwUser(u)}
                            className={cn(
                              'p-1.5 rounded-lg border border-border text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors motion-reduce:transition-none cursor-pointer',
                              INTERACTIVE_BTN_CLS
                            )}
                            title="Reset Password"
                          >
                            <Key className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Are you sure you want to delete access for ${u.email}?`)) {
                                deleteUserMutation.mutate(u.email);
                              }
                            }}
                            className={cn(
                              'p-1.5 rounded-lg border border-border text-muted-foreground hover:text-rose-400 hover:border-rose-400/50 transition-colors motion-reduce:transition-none cursor-pointer',
                              INTERACTIVE_BTN_CLS
                            )}
                            title="Delete Account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Tab 4: Field & Search Config */}
      {activeTab === 'fields' && (
        <Card variant="glass" className="space-y-6">
          <CardHeader>
            <div>
              <CardTitle>Data Fields & Search Filter Architecture</CardTitle>
              <CardDescription>
                Define technical parameters, search operators, and metadata fields without editing TypeScript code.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-surface border border-border space-y-3">
              <h4 className="font-heading font-bold text-foreground text-sm">Active Search Filter Operators</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  { field: 'Instrument Type', type: 'Categorical Select', match: 'Exact Normalization' },
                  { field: 'Manufacturer / Make', type: 'Single / Multi Select', match: 'Domain Binding' },
                  { field: 'Nominal Size', type: 'Normalized Size Core', match: 'Cross-Rating Mapping' },
                  { field: 'Process Range', type: 'Range Text / Number', match: 'Engineering Heuristic' },
                  { field: 'Price (INR)', type: 'Min / Max Numerical Slider', match: 'Bounded Filter' },
                  { field: 'Keyword Search', type: 'Full-Text Disjunction', match: 'Case-Insensitive' },
                ].map(item => (
                  <div key={item.field} className="p-3 rounded-lg bg-surface-elevated border border-border">
                    <div className="font-semibold text-foreground">{item.field}</div>
                    <div className="text-muted-foreground text-xs mt-0.5">Type: {item.type}</div>
                    <Badge variant="outline" size="sm" className="mt-1.5">{item.match}</Badge>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface border border-border space-y-2">
              <h4 className="font-heading font-bold text-foreground text-sm">Custom Attributes Configured</h4>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Lead Time (Weeks), Warranty Period (Years), and IncoTerms (Ex-Works, FOB, CIF, DAP) are registered in <code>data/settings.json</code>.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Tab 5: System Health & Backups */}
      {activeTab === 'system' && (
        <Card variant="glass" className="space-y-6">
          <CardHeader>
            <div>
              <CardTitle>System Health, Backups & Disaster Recovery</CardTitle>
              <CardDescription>
                Automated rolling backup engine (40 rotating snapshots) and safe factory rollback capabilities.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-5 rounded-xl bg-surface border border-border space-y-3">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                <Database className="w-4 h-4" />
                <span>Backup SQL Database</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Exports a full database-agnostic snapshot of all SQL tables (compatible with SQLite, PostgreSQL, and MySQL), saves a server copy, and downloads it to your computer.
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => exportBackupMutation.mutate()}
                isLoading={exportBackupMutation.isPending}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Download Full DB Backup
              </Button>
            </div>

            <div className="p-5 rounded-xl bg-surface border border-border space-y-3">
              <div className="flex items-center gap-2 text-primary font-bold text-sm">
                <RotateCcw className="w-4 h-4" />
                <span>Restore / Import Database</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Restore from the latest server snapshot or import a downloaded backup file. A pre-restore safety snapshot is always captured first.
              </p>
              <input
                ref={backupFileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportBackupFile}
                className="hidden"
                aria-label="Import database backup file"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (confirm('Restore the most recent server database snapshot? A pre-restoration safety snapshot will be taken.')) {
                      restoreDbMutation.mutate(undefined);
                    }
                  }}
                  isLoading={restoreDbMutation.isPending}
                >
                  Restore Latest Snapshot
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => backupFileInputRef.current?.click()}
                  isLoading={restoreDbMutation.isPending}
                  leftIcon={<Upload className="w-3.5 h-3.5" />}
                >
                  Import Backup File
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Create User Modal */}
      <Modal
        isOpen={isCreateUserOpen}
        onClose={() => setIsCreateUserOpen(false)}
        maxWidth="xl"
        title="Add Corporate User & Configure Privileges"
        description="Create an authenticated account for an engineer or administrator with customized access rights."
      >
        <form
          onSubmit={e => {
            e.preventDefault();
            createUserMutation.mutate();
          }}
          className="space-y-5 text-left text-xs max-h-[75vh] overflow-y-auto pr-1"
        >
          {/* Quick Presets Bar */}
          <div className="p-3 rounded-xl bg-surface border border-border space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground text-xs flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-primary" />
                Select Initial Role Preset
              </span>
              <span className="text-xs text-muted-foreground">Sets default CRUD & module access</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {ROLE_PRESETS.map(preset => {
                const isMatch = newRole === preset.role && JSON.stringify(newPermissions.modules) === JSON.stringify(preset.perms.modules);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.id, false)}
                    className={cn(
                      'p-2 rounded-lg border text-left transition-colors motion-reduce:transition-none cursor-pointer relative flex flex-col justify-between text-xs',
                      isMatch
                        ? 'border-primary bg-primary/10 shadow-sm ring-1 ring-primary/30'
                        : 'border-border bg-surface-elevated hover:bg-surface'
                    )}
                  >
                    <div className="font-bold text-xs uppercase tracking-wider text-primary">
                      {preset.badge}
                    </div>
                    <div className="font-semibold text-foreground mt-0.5 line-clamp-1">{preset.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Corporate Email" aria-label="Corporate Email"
              type="email"
              value={newEmail}
              onChange={e => setNewEmail(e.target.value)}
              required
              placeholder="engineer@company.com"
            />

            <Input label="Full Name" aria-label="Full Name"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              required
              placeholder="e.g., Rajesh Mehta"
            />

            <Input label="Engineering Designation" aria-label="Engineering Designation"
              value={newDesignation}
              onChange={e => setNewDesignation(e.target.value)}
              required
              placeholder="e.g., Senior Instrumentation Engineer"
            />

            <Input label="Initial Password (min 8 characters)" aria-label="Initial Password (min 8 characters)"
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              required
              placeholder="••••••••"
            />
          </div>

          <Select label="System Role Classification" aria-label="System Role Classification"
            value={newRole}
            onChange={e => setNewRole(e.target.value as any)}
          >
            <option value="user">Standard User (Engineering & Estimation)</option>
            <option value="admin">System Administrator (Full Control)</option>
          </Select>

          {/* Granular CRUD Rights for New User */}
          <div className="space-y-2 pt-2 border-t border-border">
            <div className="flex items-center justify-between">
              <span className="font-heading font-bold text-foreground text-xs flex items-center gap-1.5">
                <Pencil className="w-3.5 h-3.5 text-primary" />
                Initial CRUD Privileges
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setNewPermissions(prev => ({
                      ...prev,
                      canView: true,
                      canCreate: true,
                      canEdit: true,
                      canDelete: true,
                      canExport: true,
                      canImport: true,
                    }))
                  }
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Select All
                </button>
                <span className="text-muted-foreground text-xs">•</span>
                <button
                  type="button"
                  onClick={() =>
                    setNewPermissions(prev => ({
                      ...prev,
                      canView: true,
                      canCreate: false,
                      canEdit: false,
                      canDelete: false,
                      canExport: false,
                      canImport: false,
                    }))
                  }
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Read-Only
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CRUD_CONFIGS.map(crud => {
                const Icon = crud.icon;
                const isChecked = Boolean(newPermissions[crud.key]);
                return (
                  <div role="button" tabIndex={0}
                    key={crud.key}
                    onClick={() =>
                      setNewPermissions(prev => ({
                        ...prev,
                        [crud.key]: !prev[crud.key],
                      }))
                    }
                    className={cn(
                      'p-2.5 rounded-lg border transition-colors motion-reduce:transition-none cursor-pointer flex items-center justify-between gap-2',
                      isChecked
                        ? 'border-primary/60 bg-primary/5 hover:bg-primary/10'
                        : 'border-border bg-surface opacity-60'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className={cn('w-3.5 h-3.5 shrink-0', isChecked ? 'text-primary' : 'text-muted-foreground')} />
                      <span className="font-medium text-foreground text-xs truncate">{crud.title}</span>
                    </div>
                    <div
                      className={cn(
                        'w-3.5 h-3.5 rounded-lg border flex justify-center items-center shrink-0',
                        isChecked ? 'bg-primary border-primary text-white' : 'border-border bg-surface'
                      )}
                    >
                      {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsCreateUserOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={createUserMutation.isPending}>
              Create User Account
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit User & Permissions Modal */}
      {editingUser && (
        <Modal
          isOpen={Boolean(editingUser)}
          onClose={() => setEditingUser(null)}
          maxWidth="2xl"
          title={`Edit User Access & Permissions — ${editingUser.name}`}
          description={`Target Account: ${editingUser.email} • Configure granular CRUD rights (View, Create, Modify, Delete, Export, Import) and portal workspaces.`}
        >
          <div className="space-y-5 text-left text-xs max-h-[75vh] overflow-y-auto pr-1">
            {/* 1. Quick Role Presets Bar */}
            <div className="p-3.5 rounded-xl bg-surface border border-border space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground text-xs flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-primary" />
                  Quick 1-Click Role Presets
                </span>
                <span className="text-xs text-muted-foreground">Select a preset to auto-apply permissions</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2 pt-1">
                {ROLE_PRESETS.map(preset => {
                  const isMatch =
                    editRole === preset.role &&
                    JSON.stringify(editPermissions.modules) === JSON.stringify(preset.perms.modules) &&
                    editPermissions.canEdit === preset.perms.canEdit &&
                    editPermissions.canDelete === preset.perms.canDelete;

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset.id, true)}
                      className={cn(
                        'p-2.5 rounded-lg border text-left transition-colors motion-reduce:transition-none cursor-pointer relative flex flex-col justify-between',
                        isMatch
                          ? 'border-primary bg-primary/10 shadow-sm ring-1 ring-primary/30'
                          : 'border-border bg-surface-elevated hover:border-border-hover hover:bg-surface'
                      )}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-xs font-bold uppercase tracking-wider text-primary">
                            {preset.badge}
                          </span>
                          {isMatch && <Check className="w-3 h-3 text-primary shrink-0" />}
                        </div>
                        <div className="font-semibold text-foreground text-xs leading-tight line-clamp-1">
                          {preset.label}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                          {preset.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. User Profile Info & Role */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Input label="Full Name" aria-label="Full Name"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                placeholder="Engineer name"
                required
              />
              <Input label="Corporate Designation" aria-label="Corporate Designation"
                value={editDesignation}
                onChange={e => setEditDesignation(e.target.value)}
                placeholder="e.g. Lead Technical Engineer"
                required
              />
              <Select label="Account Classification Role" aria-label="Account Classification Role"
                value={editRole}
                onChange={e => setEditRole(e.target.value as 'admin' | 'user')}
              >
                <option value="user">Standard Corporate User</option>
                <option value="admin">System Administrator (Full Governance)</option>
              </Select>
            </div>

            {/* Optional Password Update */}
            <div className="p-3 rounded-lg bg-surface-elevated/50 border border-border">
              <Input label="Change Account Password (optional)" aria-label="Change Account Password (optional)"
                type="password"
                value={editPassword}
                onChange={e => setEditPassword(e.target.value)}
                placeholder="Leave blank to preserve current password"
              />
              <span className="text-xs text-muted-foreground mt-1 block">
                If specified, the user's password will be updated immediately upon saving.
              </span>
            </div>

            {/* 3. Granular CRUD Operation Privileges */}
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-border">
                <div>
                  <h4 className="font-heading font-bold text-foreground text-sm flex items-center gap-1.5">
                    <Pencil className="w-4 h-4 text-primary" />
                    Granular CRUD Operations & Lifecycle Rights
                  </h4>
                  <p className="text-muted-foreground text-xs">
                    Define whether this account can view, create, modify, delete, export, or import data.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditPermissions(prev => ({
                        ...prev,
                        canView: true,
                        canCreate: true,
                        canEdit: true,
                        canDelete: true,
                        canExport: true,
                        canImport: true,
                      }));
                    }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Select All CRUD
                  </button>
                  <span className="text-muted-foreground text-xs">•</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditPermissions(prev => ({
                        ...prev,
                        canView: true,
                        canCreate: false,
                        canEdit: false,
                        canDelete: false,
                        canExport: false,
                        canImport: false,
                      }));
                    }}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Read-Only
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {CRUD_CONFIGS.map(crud => {
                  const Icon = crud.icon;
                  const isChecked = Boolean(editPermissions[crud.key]);

                  return (
                    <div role="button" tabIndex={0}
                      key={crud.key}
                      onClick={() =>
                        setEditPermissions(prev => ({
                          ...prev,
                          [crud.key]: !prev[crud.key],
                        }))
                      }
                      className={cn(
                        'p-3 rounded-xl border transition-colors motion-reduce:transition-none cursor-pointer select-none flex items-start gap-3',
                        isChecked
                          ? 'border-primary/60 bg-primary/5 hover:bg-primary/10'
                          : 'border-border bg-surface hover:bg-surface-elevated/70 opacity-75'
                      )}
                    >
                      <div
                        className={cn(
                          'w-8 h-8 rounded-lg flex justify-center items-center shrink-0 transition-colors',
                          isChecked ? 'bg-primary text-white shadow-sm' : 'bg-surface-elevated text-muted-foreground border border-border'
                        )}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-foreground text-xs">{crud.title}</span>
                          <span
                            className={cn(
                              'text-xs font-bold px-1.5 py-0.5 rounded-lg uppercase tracking-wider',
                              isChecked ? 'bg-primary/20 text-primary' : 'bg-muted/30 text-muted-foreground'
                            )}
                          >
                            {crud.badge}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                          {crud.desc}
                        </p>
                      </div>
                      <div className="pt-0.5 shrink-0">
                        <div
                          className={cn(
                            'w-4 h-4 rounded-lg border flex justify-center items-center transition-colors',
                            isChecked ? 'bg-primary border-primary text-white' : 'border-border bg-surface'
                          )}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. Portal Workspaces & Section Access */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between pb-1 border-b border-border">
                <div>
                  <h4 className="font-heading font-bold text-foreground text-sm flex items-center gap-1.5">
                    <SlidersHorizontal className="w-4 h-4 text-primary" />
                    Portal Workspaces & Section Access (As Per User Portal Work)
                  </h4>
                  <p className="text-muted-foreground text-xs">
                    Restrict or grant access to specific navigational modules and feature workspaces.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditPermissions(prev => ({
                        ...prev,
                        modules: {
                          search: true,
                          pricing: true,
                          analysis: true,
                          import: true,
                          reports: true,
                          savedSearches: true,
                          audit: true,
                          admin: editRole === 'admin',
                        },
                      }));
                    }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Enable All Modules
                  </button>
                  <span className="text-muted-foreground text-xs">•</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditPermissions(prev => ({
                        ...prev,
                        modules: {
                          search: true,
                          pricing: false,
                          analysis: false,
                          import: false,
                          reports: false,
                          savedSearches: false,
                          audit: false,
                          admin: false,
                        },
                      }));
                    }}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Search Only
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {MODULE_CONFIGS.map(mod => {
                  const Icon = mod.icon;
                  const isChecked = Boolean(editPermissions.modules?.[mod.key]);

                  return (
                    <div role="button" tabIndex={0}
                      key={mod.key}
                      onClick={() =>
                        setEditPermissions(prev => ({
                          ...prev,
                          modules: {
                            ...prev.modules,
                            [mod.key]: !prev.modules?.[mod.key],
                          },
                        }))
                      }
                      className={cn(
                        'p-3 rounded-xl border transition-colors motion-reduce:transition-none cursor-pointer select-none flex flex-col justify-between gap-2',
                        isChecked
                          ? 'border-primary/60 bg-primary/5 hover:bg-primary/10'
                          : 'border-border bg-surface hover:bg-surface-elevated/70 opacity-60'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={cn(
                            'w-7 h-7 rounded-lg flex justify-center items-center shrink-0',
                            isChecked ? 'bg-primary text-white shadow-sm' : 'bg-surface-elevated text-muted-foreground border border-border'
                          )}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div
                          className={cn(
                            'w-4 h-4 rounded-lg border flex justify-center items-center transition-colors',
                            isChecked ? 'bg-primary border-primary text-white' : 'border-border bg-surface'
                          )}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>

                      <div>
                        <div className="font-semibold text-foreground text-xs leading-tight">{mod.title}</div>
                        <div className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                          {mod.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <span className="text-xs text-muted-foreground">
                Active permissions sync immediately to all connected user sessions.
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditingUser(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={updateUserMutation.isPending}
                  leftIcon={<Save className="w-4 h-4" />}
                  onClick={() => updateUserMutation.mutate()}
                >
                  Save User & Permissions
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Reset Password Modal */}
      {resetPwUser && (
        <Modal
          isOpen={Boolean(resetPwUser)}
          onClose={() => setResetPwUser(null)}
          maxWidth="md"
          title={`Reset Password — ${resetPwUser.name}`}
          description={`Target Account: ${resetPwUser.email}`}
        >
          <form
            onSubmit={e => {
              e.preventDefault();
              resetPasswordMutation.mutate();
            }}
            className="space-y-4 text-left text-xs"
          >
            <Input label="New Account Password (min 8 characters)" aria-label="New Account Password (min 8 characters)"
              type="password"
              value={adminNewPassword}
              onChange={e => setAdminNewPassword(e.target.value)}
              required
              autoFocus
              placeholder="••••••••"
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setResetPwUser(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={resetPasswordMutation.isPending}>
                Update Password
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
