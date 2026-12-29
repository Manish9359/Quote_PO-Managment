export type UserRole = 'admin' | 'user';

export interface UserModulePermissions {
  search: boolean;
  pricing: boolean;
  analysis: boolean;
  import: boolean;
  reports: boolean;
  savedSearches: boolean;
  audit: boolean;
  admin: boolean;
  vendors?: boolean;
}

export interface UserPermissions {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
  canImport: boolean;
  modules: UserModulePermissions;
}

export interface User {
  id?: string;
  email: string;
  role: UserRole;
  name: string;
  designation: string;
  forceChange?: boolean;
  permissions?: UserPermissions;
}

export interface ProjectContext {
  id?: string;
  projectName: string;
  soNumber?: string;
  projectLocation?: string;
  contactPerson?: string;
  referenceFile?: string;
  referenceFilePath?: string;
}

export interface QuotationRecord {
  'Quote Ref': string;
  'Quote Date': string;
  'Instrument Type': string;
  'Technology'?: string | null;
  'Make': string;
  'Model'?: string | null;
  'Size'?: string | null;
  'Protocol'?: string | null;
  'Ex Approval'?: string | null;
  'Range'?: string | null;
  'Price INR': number;
  'Qty'?: number | null;
  'Unit Price'?: number | null;
  'Total Price'?: number | null;
  'Upload Type'?: string | null;
  'Document Type'?: string | null;
  'Buyer'?: string | null;
  'Supplier GSTIN'?: string | null;
  'Contact Person'?: string | null;
  'Contact Email'?: string | null;
  'Payment Terms'?: string | null;
  'Delivery Terms'?: string | null;
  'Warranty'?: string | null;
  'HSN / SAC'?: string | null;
  'Taxable Amount'?: number | string | null;
  'Tax Amount'?: number | string | null;
  'Grand Total'?: number | string | null;
  'Document ID'?: string | null;
  'Source Document'?: string | null;
  'All Fields'?: Record<string, any> | null;
  'Vendor discount'?: number | string | null;
  'Remarks'?: string | null;
  'Vendor'?: string | null;
  'Vendor Name'?: string | null;
  'so_number'?: string | null;
  'SO Number'?: string | null;
  'SO No'?: string | null;
  'po_number'?: string | null;
  'PO Number'?: string | null;
  'PO No'?: string | null;
  'po_date'?: string | null;
  'po_status'?: string | null;
  'has_po'?: boolean | null;
  [key: string]: any;
}

export interface AnalysisRecord {
  'Analysis Group': string;
  'Analysis Key': string;
  'Source Sheet'?: string;
  'Source Row'?: number;
  'Quote Ref': string;
  'Tag No.'?: string | null;
  'Instrument / Valve Type'?: string | null;
  'Make': string;
  'Model / Technical'?: string | null;
  'Size'?: string | null;
  'Rating / Class'?: string | null;
  'Service'?: string | null;
  'Line No. / Equipment'?: string | null;
  'Fluid'?: string | null;
  'Fluid State'?: string | null;
  'Flow / Range'?: string | null;
  'Operating Pressure'?: string | null;
  'Design Pressure'?: string | null;
  'Operating Temperature'?: string | null;
  'Design Temperature'?: string | null;
  'Fail Position'?: string | null;
  'End Connection'?: string | null;
  'Body Material'?: string | null;
  'Ball Material'?: string | null;
  'Stem Material'?: string | null;
  'Seat Material'?: string | null;
  'Extended Stem'?: string | null;
  'Actuator Model'?: string | null;
  'SOV'?: string | null;
  'Limit Switch'?: string | null;
  'AFR'?: string | null;
  'Assembly'?: string | null;
  'Protocol'?: string | null;
  'Ex Approval'?: string | null;
  'Unit Price'?: number;
  'Qty'?: number;
  'Total Price'?: number;
  'Remarks'?: string | null;
  [key: string]: any;
}

export interface AuditRecord {
  timestamp: string;
  action: string;
  detail: string;
  user: string;
  userName?: string;
  designation?: string;
  role?: string;
  projectName?: string;
  projectLocation?: string;
  contactPerson?: string;
  instrument?: any;
  referenceFile?: string;
  referenceFilePath?: string;
  selectedQuotation?: any;
}

export type OcrStatus =
  | 'queued'
  | 'uploading'
  | 'extracting'
  | 'needs_review'
  | 'ready_for_approval'
  | 'approved'
  | 'rejected'
  | 'failed';

export interface ExtractedField {
  key: string;
  label: string;
  value: string;
  confidence: number;
  page: number;
  verified: boolean;
  originalValue: string;
}

export interface OcrLineItem {
  id: string;
  'Quote Ref': string;
  'Quote Date': string;
  'Instrument Type': string;
  Make: string;
  Model?: string;
  Technology?: string;
  Size?: string;
  Range?: string;
  Protocol?: string;
  'Ex Approval'?: string;
  'Price INR': number;
  Qty: number;
  'Total Price': number;
  confidence: number;
  verified: boolean;
  page: number;
}

export interface AgentAnalysisReport {
  document_type?: string;
  transaction_direction?: string;
  layout_archetype?: string;
  layout_summary?: string;
  vendor_resolution?: string;
  client_resolution?: string;
  reconciliation?: {
    status?: string;
    items_count?: number;
    items_sum?: number;
    taxable_amount?: number;
    tax_amount?: number;
    grand_total?: number;
    is_math_verified?: boolean;
    notes?: string;
  };
  overall_confidence?: number;
}

export interface OcrDocument {
  id: string;
  filename: string;
  vendor: string;
  quoteRef: string;
  quoteDate: string;
  documentType?: string;
  buyer?: string;
  soNumber?: string;
  poNumber?: string;
  uploadedAt: string;
  uploadedBy: string;
  fileSize: string;
  pageCount: number;
  status: OcrStatus;
  overallConfidence: number;
  extractedFields: ExtractedField[];
  lineItems: OcrLineItem[];
  pages?: Array<{ page_number: number; text: string; ocr_used?: boolean; word_count?: number }>;
  rawText?: string;
  engine?: string;
  markdownText?: string;
  notes?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
  isDuplicate?: boolean;
  duplicateType?: 'EXACT_FILE' | 'SAME_QUOTE' | 'SIMILAR_QUOTE' | 'PENDING_IN_QUEUE';
  duplicateReason?: string;
  existingQuoteId?: string;
  existingQuoteRef?: string;
  competingVendors?: string[];
  isCompeting?: boolean;
  agentAnalysis?: AgentAnalysisReport;
  semanticData?: StandardizedQuotation | null;
  requiresReview?: boolean;
  reviewReasons?: string[];
}

export interface StandardizedVendorDetails {
  vendor_name: string | null;
  vendor_address: string | null;
  gst_number: string | null;
  contact_details: {
    contact_person?: string | null;
    email?: string | null;
    phone?: string | null;
  } | null;
}

export interface StandardizedQuotationDetails {
  quotation_number: string | null;
  quotation_date: string | null;
  validity: string | null;
  reference_number: string | null;
  currency: string | null;
  payment_terms: string | null;
  delivery_terms: string | null;
}

export interface StandardizedItem {
  serial_number: number | null;
  item_code: string | null;
  item_description: string | null;
  hsn_code: string | null;
  quantity: number | null;
  unit: string | null;
  unit_rate: number | null;
  discount_percentage: number | null;
  discount_amount: number | null;
  taxable_amount: number | null;
  gst_percentage: number | null;
  cgst_amount: number | null;
  sgst_amount: number | null;
  igst_amount: number | null;
  line_amount: number | null;
  confidence?: number;
  field_confidences?: Record<string, number>;
}

export interface StandardizedSummary {
  subtotal: number | null;
  total_discount: number | null;
  total_taxable_amount: number | null;
  total_gst: number | null;
  round_off: number | null;
  grand_total: number | null;
}

export interface StandardizedExtractionMetadata {
  source_pages: number[];
  confidence: number | null;
  requires_review: boolean;
  review_reasons: string[];
  review_threshold?: number;
  engine_used?: string;
}

export interface StandardizedQuotation {
  vendor_details: StandardizedVendorDetails;
  quotation_details: StandardizedQuotationDetails;
  items: StandardizedItem[];
  summary: StandardizedSummary;
  extraction_metadata: StandardizedExtractionMetadata;
}

export interface OcrEngineInfo {
  id: string;
  name: string;
  available: boolean;
  recommended?: boolean;
  description: string;
}

export interface SearchFilterConfig {
  id: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'range' | 'date';
  enabled: boolean;
  order: number;
}

export interface CustomFieldConfig {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'boolean';
  options?: string[];
  required: boolean;
}

export interface SystemSettings {
  companyName: string;
  shortName: string;
  tagline?: string;
  logoUrl?: string;
  faviconUrl?: string;
  companyAddress?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  taxId?: string;
  defaultTheme: string;
  primaryColor: string;
  secondaryColor: string;
  currency: string;
  timezone: string;
  dateFormat: string;
  reportHeader: string;
  reportSubheader?: string;
  reportFooter: string;
  ocrConfidenceThreshold: number;
  autoApproveConfidence: number;
  maxPdfSizeMb: number;
  allowedFileTypes: string[];
  searchFilters: SearchFilterConfig[];
  customFields: CustomFieldConfig[];
  // Formal Proposal & Export PDF Template Customization
  proposalTitle?: string;
  proposalSubtitle?: string;
  proposalDefaultValidity?: string;
  proposalDefaultGst?: number;
  proposalDeliveryTerms?: string;
  proposalPaymentTerms?: string;
  proposalWarrantyTerms?: string;
  proposalPriceBasis?: string;
  proposalInspectionTerms?: string;
  proposalTaxTerms?: string;
  proposalNotes?: string;
  proposalDisclaimer?: string;
  proposalFooterText?: string;
  proposalSignatory1Title?: string;
  proposalSignatory1Name?: string;
  proposalSignatory1Designation?: string;
  proposalSignatory2Title?: string;
  proposalSignatory2Name?: string;
  proposalSignatory2Designation?: string;
  proposalSignatory3Title?: string;
  proposalSignatory3Name?: string;
  proposalSignatory3Designation?: string;
  proposalSignatory4Title?: string;
  proposalSignatory4Name?: string;
  proposalSignatory4Designation?: string;
  proposalOrientation?: 'portrait' | 'landscape';
  // Comprehensive Show / Hide Parametric Toggles
  proposalShowLogo?: boolean;
  proposalLogoSource?: 'static' | 'custom';
  proposalShowHeader?: boolean;
  proposalShowCompanyMeta?: boolean;
  proposalShowRefBox?: boolean;
  proposalShowClientMeta?: boolean;
  proposalShowTable?: boolean;
  proposalShowColTag?: boolean;
  proposalShowColDescription?: boolean;
  proposalShowMakeModel?: boolean;
  proposalShowItemSpecs?: boolean;
  proposalShowColQty?: boolean;
  proposalShowColRate?: boolean;
  proposalShowColTotal?: boolean;
  proposalShowTotals?: boolean;
  proposalShowSubtotal?: boolean;
  proposalShowDiscount?: boolean;
  proposalShowPacking?: boolean;
  proposalShowFreight?: boolean;
  proposalShowGst?: boolean;
  proposalShowGrandTotal?: boolean;
  proposalShowAmountInWords?: boolean;
  proposalShowTerms?: boolean;
  proposalShowDeliveryTerms?: boolean;
  proposalShowPaymentTerms?: boolean;
  proposalShowWarrantyTerms?: boolean;
  proposalShowPriceBasis?: boolean;
  proposalShowInspectionTerms?: boolean;
  proposalShowTaxTerms?: boolean;
  proposalShowNotes?: boolean;
  proposalShowDisclaimer?: boolean;
  proposalShowSignatures?: boolean;
  proposalShowSignatory1?: boolean;
  proposalShowSignatory2?: boolean;
  proposalShowSignatory3?: boolean;
  proposalShowSignatory4?: boolean;
  proposalShowFooter?: boolean;
}

export interface SavedSearch {
  id: string;
  name: string;
  filters: Record<string, any>;
  createdAt: string;
  user: string;
}

export interface CartItem {
  id: string;
  itemType: 'quotation' | 'variant' | 'web';
  record: QuotationRecord | AnalysisRecord | any;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  tagNo?: string;
  notes?: string;
  selectedAt: string;
}

export interface VendorContact {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  designation?: string;
  department?: string;
  quotes?: string[];
  is_primary?: boolean;
  notes?: string;
  last_seen?: string;
}

export interface VendorSummary {
  id: string;
  name: string;
  company_name: string;
  short_code: string;
  category: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
  gstin: string;
  pan: string;
  website: string;
  contact_person: string;
  contact_phone: string;
  contact_email: string;
  alternate_contact: string;
  alternate_phone: string;
  alternate_email: string;
  payment_terms: string;
  delivery_lead_time: string;
  rating: number;
  quality_rating: number;
  delivery_rating: number;
  pricing_rating: number;
  commercial_rating: number;
  vendor_status: 'ACTIVE' | 'PREFERRED' | 'UNDER_REVIEW' | 'INACTIVE' | string;
  notes: string;
  contacts?: VendorContact[];
  total_quotations: number;
  total_quoted_amount: number;
  total_purchase_orders: number;
  total_purchase_amount: number;
  quotation_statuses: Record<string, number>;
  last_activity_date?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface VendorListSummary {
  total_vendors: number;
  active_vendors: number;
  preferred_vendors: number;
  total_quotations: number;
  total_purchase_orders: number;
  total_purchase_value: number;
  categories: Record<string, number>;
}

export interface VendorListResponse {
  items: VendorSummary[];
  total: number;
  summary: VendorListSummary;
}

export interface VendorLineItem {
  id: string;
  item_number: number;
  description: string;
  quantity: number;
  unit_price?: number | null;
  total_price?: number | null;
  model_number?: string | null;
  instrument_type?: string | null;
  make?: string | null;
  size?: string | null;
  protocol?: string | null;
  process_range?: string | null;
  remarks?: string | null;
}

export interface VendorQuotation {
  id: string;
  quotation_number: string;
  quotation_date?: string | null;
  currency: string;
  unit_price?: number | null;
  total_price?: number | null;
  instrument_type: string;
  model_number: string;
  lead_time_weeks: string;
  payment_terms: string;
  status: string;
  document_id?: string | null;
  line_items_count: number;
  line_items: VendorLineItem[];
  created_at?: string | null;
}

export interface VendorPO {
  id: string;
  po_number: string;
  quotation_id?: string | null;
  po_date?: string | null;
  delivery_date?: string | null;
  currency: string;
  total_amount: number;
  status: 'ISSUED' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED' | string;
  payment_status: 'PENDING' | 'PARTIAL' | 'PAID' | string;
  items_summary: string;
  notes: string;
  created_at?: string | null;
}

export interface VendorDocumentItem {
  id: string;
  source: 'VENDOR_DOCUMENT' | 'QUOTATION_PDF';
  name: string;
  type: string;
  size_bytes: number;
  notes: string;
  uploaded_by: string;
  download_url: string;
  created_at?: string | null;
  can_delete: boolean;
}

export interface VendorPricingHistoryPoint {
  date: string;
  quote_ref: string;
  amount: number;
  instrument: string;
}

export interface VendorPerformance {
  overall_rating: number;
  quality_rating: number;
  delivery_rating: number;
  pricing_rating: number;
  commercial_rating: number;
  conversion_rate: number;
  on_time_delivery_pct: number;
  standard_lead_time: string;
  pricing_history: VendorPricingHistoryPoint[];
}

export interface Vendor360Response {
  profile: VendorSummary;
  quotations: VendorQuotation[];
  purchase_orders: VendorPO[];
  documents: VendorDocumentItem[];
  performance: VendorPerformance;
}

export interface VendorCreatePayload {
  name: string;
  company_name?: string;
  short_code?: string;
  category?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  gstin?: string;
  pan?: string;
  website?: string;
  contact_person?: string;
  contact_phone?: string;
  contact_email?: string;
  alternate_contact?: string;
  alternate_phone?: string;
  alternate_email?: string;
  payment_terms?: string;
  delivery_lead_time?: string;
  rating?: number;
  quality_rating?: number;
  delivery_rating?: number;
  pricing_rating?: number;
  commercial_rating?: number;
  vendor_status?: string;
  notes?: string;
}

export type VendorUpdatePayload = Partial<VendorCreatePayload>;

