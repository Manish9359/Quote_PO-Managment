import { api, setStoredToken } from './client';
import {
  User,
  UserPermissions,
  ProjectContext,
  QuotationRecord,
  AnalysisRecord,
  AuditRecord,
  OcrDocument,
  OcrEngineInfo,
  SystemSettings,
  SavedSearch,
  VendorContact,
  VendorSummary,
  VendorListResponse,
  Vendor360Response,
  VendorCreatePayload,
  VendorUpdatePayload,
} from './types';

// Auth & Session
export const authApi = {
  login: async (credentials: { email: string; password: string }) => {
    const res = await api.post<{ token: string; user: User }>('/api/login', credentials);
    if (res.token) {
      setStoredToken(res.token);
    }
    return res;
  },

  logout: async () => {
    try {
      await api.post('/api/logout');
    } finally {
      setStoredToken(null);
    }
  },

  getMe: async () => {
    return api.get<{ user: User | null; project: ProjectContext | null }>('/api/me');
  },

  updateAccount: async (payload: {
    currentPassword: string;
    email: string;
    newPassword?: string;
  }) => {
    return api.put<{ ok: boolean; user: User }>('/api/account', payload);
  },

  getProjects: async () => {
    return api.get<{
      projects: Array<{
        id: string;
        projectName: string;
        soNumber: string;
        projectLocation: string;
        createdByEmail: string;
      }>;
    }>('/api/projects');
  },

  getProjectTracking: async () => {
    return api.get<{
      summary: {
        totalProjects: number;
        totalSessions: number;
        activeUsersCount: number;
      };
      projects: Array<{
        id: string;
        projectName: string;
        soNumber: string;
        projectLocation: string;
        createdByEmail: string;
        uniqueUsersCount: number;
        totalSessions: number;
        lastActivityAt: string;
        users: Array<{
          userName: string;
          userEmail: string;
          userRole: string;
          sessionCount: number;
          lastActiveAt: string;
        }>;
      }>;
      sessions: Array<{
        id: string;
        projectId: string;
        projectName: string;
        soNumber: string;
        projectLocation: string;
        userName: string;
        userEmail: string;
        userRole: string;
        loginAt: string;
      }>;
    }>('/api/admin/project-tracking');
  },

  setProjectContext: async (payload: {
    projectName: string;
    soNumber?: string;
    projectLocation?: string;
  }) => {
    return api.post<{ ok: boolean; project: ProjectContext; adminBypass?: boolean }>(
      '/api/project-context',
      payload
    );
  },

  updateProject: async (
    projectId: string,
    payload: { projectName: string; soNumber?: string; projectLocation?: string }
  ) => {
    return api.put<{
      ok: boolean;
      project: { id: string; projectName: string; soNumber: string; projectLocation: string };
    }>(`/api/admin/projects/${encodeURIComponent(projectId)}`, payload);
  },

  deleteProject: async (projectId: string) => {
    return api.delete<{ ok: boolean }>(`/api/admin/projects/${encodeURIComponent(projectId)}`);
  },
};

// Quotation & Engineering Data
export const quotationsApi = {
  getData: async () => {
    return api.get<{ rows: QuotationRecord[]; analysisCount: number }>('/api/data');
  },

  searchPaginated: async (params: {
    page?: number;
    limit?: number;
    q?: string;
    doc_type?: string;
    so?: string;
    year?: string;
    make?: string;
    instrument_type?: string;
    sort_by?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.q) qs.set('q', params.q);
    if (params.doc_type) qs.set('doc_type', params.doc_type);
    if (params.so) qs.set('so', params.so);
    if (params.year) qs.set('year', params.year);
    if (params.make) qs.set('make', params.make);
    if (params.instrument_type) qs.set('instrument_type', params.instrument_type);
    if (params.sort_by) qs.set('sort_by', params.sort_by);
    return api.get<{
      rows: QuotationRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      analysisCount: number;
      facets: { makes: string[]; types: string[]; years: string[]; soNumbers: string[] };
    }>(`/api/data/search?${qs.toString()}`);
  },

  getAnalysis: async () => {
    return api.get<{ rows: AnalysisRecord[] }>('/api/analysis');
  },

  createRecord: async (payload: Partial<QuotationRecord>) => {
    return api.post<{ ok: boolean; record: QuotationRecord }>('/api/data', payload);
  },

  updateRecord: async (id: string, payload: Partial<QuotationRecord>) => {
    return api.put<{ ok: boolean; record: QuotationRecord }>(
      `/api/data/${encodeURIComponent(id)}`,
      payload
    );
  },

  deleteRecord: async (id: string) => {
    return api.delete<{ ok: boolean; deletedId: string }>(
      `/api/data/${encodeURIComponent(id)}`
    );
  },

  bulkDelete: async (ids: string[], quoteRefs?: string[]) => {
    return api.post<{ ok: boolean; deletedCount: number }>('/api/data/bulk-delete', {
      ids,
      quoteRefs,
    });
  },

  deleteAll: async () => {
    return api.delete<{ ok: boolean; purgedCount: number }>('/api/data/all');
  },

  importData: async (payload: { rows: QuotationRecord[]; analysisRows?: AnalysisRecord[] }) => {
    return api.post<{ ok: boolean; count: number; analysisCount: number; backupId: string }>(
      '/api/data/import',
      payload
    );
  },

  importExcel: async (formData: FormData, mode: 'append' | 'replace' = 'append') => {
    return api.postForm<{
      ok: boolean;
      imported_count: number;
      updated_count: number;
      total_line_items: number;
      vendors_created: number;
      errors: string[];
      message: string;
    }>(`/api/v1/quotations/import-excel?mode=${encodeURIComponent(mode)}`, formData);
  },

  previewExcel: async (formData: FormData) => {
    return api.postForm<{
      ok: boolean;
      filename: string;
      sheet_names: string[];
      total_rows: number;
      unique_vendors_count: number;
      sample_records: any[];
    }>('/api/v1/quotations/preview-excel', formData);
  },

  downloadImportTemplateUrl: () => '/api/v1/quotations/import-template',

  resetData: async () => {
    return api.post<{ ok: boolean; message: string; count: number; analysisCount: number }>('/api/data/reset');
  },

  restoreData: async (payload?: { backup?: any; rows?: any[]; filename?: string }) => {
    return api.post<{
      ok: boolean;
      restoredBackup: string;
      analysisRestored: boolean;
      safetyBackup: string;
      recordCount?: number;
    }>('/api/data/restore', payload);
  },

  exportBackup: async () => {
    return api.post<{
      ok: boolean;
      filename: string;
      dialect?: string;
      count: number;
      tablesCount?: number;
      backup: Record<string, any>;
    }>('/api/data/backup-export');
  },

  getWebIntelligence: async (payload: {
    make?: string;
    model?: string;
    product?: string;
    url?: string;
  }) => {
    return api.post<{
      source: string;
      query: string;
      results: Array<{ title: string; href: string; snippet: string; prices: string[] }>;
      pricePublic: boolean;
      priceNote: string;
    }>('/api/web-intelligence', payload);
  },

  generateProductAiBrief: async (record: Record<string, any>) => {
    return api.post<{
      ok: boolean;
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
    }>('/api/quotations/product-ai-brief', { record });
  },
};

// Activity & Audit
export const auditApi = {
  getAuditLogs: async () => {
    return api.get<{ rows: AuditRecord[] }>('/api/audit');
  },

  clearAuditLogs: async () => {
    return api.post<{ ok: boolean; cleared: number; archive: string }>('/api/audit/clear');
  },

  logActivity: async (payload: {
    action: string;
    detail?: string;
    instrument?: any;
    selectedQuotation?: any;
    referenceFile?: string;
  }) => {
    try {
      return await api.post<{ ok: boolean }>('/api/activity', payload);
    } catch {
      // Non-blocking telemetry
      return { ok: false };
    }
  },
};

// Settings & Company Identity
export const settingsApi = {
  getSettings: async () => {
    return api.get<SystemSettings>('/api/settings');
  },

  updateSettings: async (settings: Partial<SystemSettings>) => {
    return api.put<{ ok: boolean; settings: SystemSettings }>('/api/settings', settings);
  },

  uploadFavicon: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.postForm<{ ok: boolean; faviconUrl: string; message: string }>('/api/admin/favicon', formData);
  },
};

// Saved Searches
export const savedSearchesApi = {
  getSavedSearches: async () => {
    return api.get<{ searches: SavedSearch[] }>('/api/saved-searches');
  },

  createSavedSearch: async (name: string, filters: Record<string, any>) => {
    return api.post<{ ok: boolean; search: SavedSearch }>('/api/saved-searches', {
      name,
      filters,
    });
  },

  deleteSavedSearch: async (id: string) => {
    return api.delete<{ ok: boolean }>(`/api/saved-searches/${encodeURIComponent(id)}`);
  },
};

// OCR Document Pipeline
export const ocrApi = {
  getDocumentFileUrl: (docId: string, page?: number) =>
    `/api/ocr/documents/${encodeURIComponent(docId)}/file${page ? `#page=${page}` : ''}`,

  getEngines: async () => {
    return api.get<{ engines: OcrEngineInfo[] }>('/api/ocr/engines');
  },

  getDocuments: async () => {
    return api.get<{ documents: OcrDocument[] }>('/api/ocr/documents');
  },

  getDocument: async (id: string) => {
    return api.get<{ document: OcrDocument }>(`/api/ocr/documents/${encodeURIComponent(id)}`);
  },

  uploadDocument: async (payload: Partial<OcrDocument> & { fileData?: string; engine?: string }) => {
    return api.post<{
      ok: boolean;
      document: OcrDocument;
      is_duplicate?: boolean;
      duplicate_type?: string;
      message?: string;
    }>('/api/ocr/upload', payload);
  },

  reprocessDocument: async (id: string, engine: string) => {
    return api.post<{ ok: boolean; document: OcrDocument }>(
      `/api/ocr/documents/${encodeURIComponent(id)}/reprocess`,
      { engine }
    );
  },

  updateDocument: async (id: string, payload: Partial<OcrDocument>) => {
    return api.put<{ ok: boolean; document: OcrDocument }>(
      `/api/ocr/documents/${encodeURIComponent(id)}`,
      payload
    );
  },

  approveDocument: async (id: string) => {
    return api.post<{
      ok: boolean;
      document: OcrDocument;
      addedLineItems: number;
      isExistingUpdated?: boolean;
      message?: string;
    }>(
      `/api/ocr/documents/${encodeURIComponent(id)}/approve`
    );
  },

  rejectDocument: async (id: string, reason: string) => {
    return api.post<{ ok: boolean; document: OcrDocument }>(
      `/api/ocr/documents/${encodeURIComponent(id)}/reject`,
      { reason }
    );
  },

  deleteDocument: async (id: string) => {
    return api.delete<{ ok: boolean; deletedId: string }>(
      `/api/ocr/documents/${encodeURIComponent(id)}`
    );
  },

  deleteAllDocuments: async () => {
    return api.delete<{ ok: boolean; deletedCount: number }>('/api/ocr/documents');
  },

  submitFeedback: async (
    id: string,
    payload: {
      field_name: string;
      original_value?: string | null;
      corrected_value?: string | null;
      source_page?: number;
      confidence_score?: number;
      review_reason?: string;
    }
  ) => {
    return api.post<{ ok: boolean; status: string; feedback_id: string }>(
      `/api/ocr/documents/${encodeURIComponent(id)}/feedback`,
      payload
    );
  },
};

// User Administration
export const usersApi = {
  getUsers: async () => {
    return api.get<{ users: User[] }>('/api/users');
  },

  createUser: async (payload: {
    email: string;
    password: string;
    name: string;
    designation: string;
    role: 'admin' | 'user';
    permissions?: UserPermissions;
  }) => {
    return api.post<{ ok: boolean }>('/api/users', payload);
  },

  updateUser: async (
    email: string,
    payload: {
      name?: string;
      designation?: string;
      role?: 'admin' | 'user';
      permissions?: UserPermissions;
      password?: string;
    }
  ) => {
    return api.put<{ ok: boolean; user: User }>(`/api/users/${encodeURIComponent(email)}`, payload);
  },

  resetPassword: async (email: string, password: string) => {
    return api.put<{ ok: boolean }>(`/api/users/${encodeURIComponent(email)}/password`, {
      password,
    });
  },

  deleteUser: async (email: string) => {
    return api.delete<{ ok: boolean }>(`/api/users/${encodeURIComponent(email)}`);
  },
};

// Vendor Management & Intelligence
export const vendorsApi = {
  list: async (params?: {
    search?: string;
    category?: string;
    status?: string;
    quotation_status?: string;
    sort_by?: string;
    order?: string;
  }): Promise<VendorListResponse> => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.category) query.set('category', params.category);
    if (params?.status) query.set('status', params.status);
    if (params?.quotation_status) query.set('quotation_status', params.quotation_status);
    if (params?.sort_by) query.set('sort_by', params.sort_by);
    if (params?.order) query.set('order', params.order);
    const qs = query.toString();
    return api.get<VendorListResponse>(`/api/vendors${qs ? `?${qs}` : ''}`);
  },

  get360: async (vendorId: string): Promise<Vendor360Response> => {
    return api.get<Vendor360Response>(`/api/vendors/${encodeURIComponent(vendorId)}`);
  },

  create: async (payload: VendorCreatePayload): Promise<VendorSummary> => {
    return api.post<VendorSummary>('/api/vendors', payload);
  },

  update: async (vendorId: string, payload: VendorUpdatePayload): Promise<VendorSummary> => {
    return api.put<VendorSummary>(`/api/vendors/${encodeURIComponent(vendorId)}`, payload);
  },

  delete: async (vendorId: string, force: boolean = false): Promise<{ success: boolean; archived?: boolean; message: string }> => {
    return api.delete<{ success: boolean; archived?: boolean; message: string }>(
      `/api/vendors/${encodeURIComponent(vendorId)}${force ? '?force=true' : ''}`
    );
  },

  uploadDocument: async (vendorId: string, formData: FormData) => {
    const token = localStorage.getItem('qin_auth_token');
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['X-Session-Id'] = token;
    }
    const res = await fetch(`/api/vendors/${encodeURIComponent(vendorId)}/documents`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to upload document');
    }
    return res.json();
  },

  deleteDocument: async (documentId: string): Promise<{ success: boolean; message: string }> => {
    return api.delete<{ success: boolean; message: string }>(
      `/api/vendors/documents/${encodeURIComponent(documentId)}`
    );
  },

  createPO: async (
    vendorId: string,
    payload: {
      po_number: string;
      quotation_id?: string;
      po_date?: string;
      delivery_date?: string;
      currency?: string;
      total_amount: number;
      status?: string;
      payment_status?: string;
      items_summary?: string;
      notes?: string;
    }
  ) => {
    return api.post(`/api/vendors/${encodeURIComponent(vendorId)}/purchase-orders`, payload);
  },

  addContact: async (
    vendorId: string,
    payload: {
      name: string;
      designation?: string;
      email?: string;
      phone?: string;
      department?: string;
      quotes?: string[];
      is_primary?: boolean;
      notes?: string;
    }
  ) => {
    return api.post<{ ok: boolean; contact: VendorContact; vendor: VendorSummary }>(
      `/api/vendors/${encodeURIComponent(vendorId)}/contacts`,
      payload
    );
  },

  updateContact: async (
    vendorId: string,
    contactId: string,
    payload: {
      name?: string;
      designation?: string;
      email?: string;
      phone?: string;
      department?: string;
      quotes?: string[];
      is_primary?: boolean;
      notes?: string;
    }
  ) => {
    return api.put<{ ok: boolean; contact: VendorContact; vendor: VendorSummary }>(
      `/api/vendors/${encodeURIComponent(vendorId)}/contacts/${encodeURIComponent(contactId)}`,
      payload
    );
  },

  deleteContact: async (vendorId: string, contactId: string) => {
    return api.delete<{ ok: boolean; message: string; vendor: VendorSummary }>(
      `/api/vendors/${encodeURIComponent(vendorId)}/contacts/${encodeURIComponent(contactId)}`
    );
  },

  setPrimaryContact: async (vendorId: string, contactId: string) => {
    return api.post<{ ok: boolean; primary_contact: VendorContact; vendor: VendorSummary }>(
      `/api/vendors/${encodeURIComponent(vendorId)}/contacts/${encodeURIComponent(contactId)}/primary`
    );
  },
};

export type DbEngineType = 'sqlite' | 'json' | 'postgresql';

export interface SetupStatusResponse {
  configured: boolean;
  dbConnected: boolean;
  hasAdmin: boolean;
  needsSetup: boolean;
  dbType: DbEngineType;
  dbDialect: string | null;
  sqlitePath?: string;
  jsonPath?: string;
  pgInfo?: {
    host: string;
    port: number;
    database: string;
    user: string;
  } | null;
  counts: {
    users: number;
    quotations: number;
    vendors: number;
  };
}

export interface DbConfigRequest {
  dbType: DbEngineType;
  sqlitePath?: string;
  jsonPath?: string;
  pgHost?: string;
  pgPort?: number;
  pgDatabase?: string;
  pgUser?: string;
  pgPassword?: string;
  createIfMissing?: boolean;
}

export const setupApi = {
  getStatus: async () => {
    return api.get<SetupStatusResponse>('/api/v1/setup/status');
  },

  testDb: async (payload: DbConfigRequest) => {
    return api.post<{
      ok: boolean;
      dbType: DbEngineType;
      databaseExists: boolean;
      canCreateDatabase?: boolean;
      message: string;
    }>('/api/v1/setup/test-db', payload);
  },

  configureDb: async (payload: DbConfigRequest) => {
    return api.post<{
      ok: boolean;
      dbType: DbEngineType;
      dialect: string;
      hasAdmin: boolean;
      seedStats: { filtersSeeded: number };
      message: string;
    }>('/api/v1/setup/configure-db', payload);
  },

  createAdmin: async (payload: {
    username: string;
    email: string;
    name: string;
    password: string;
    companyName?: string;
  }) => {
    return api.post<{
      ok: boolean;
      message: string;
      user: { id: number; username: string; email: string; name: string; role: string };
    }>('/api/v1/setup/create-admin', payload);
  },

  restoreBackup: async (payload: {
    backup?: any;
    tables?: any;
    rows?: any[];
    filename?: string;
  }) => {
    return api.post<{
      ok: boolean;
      recordCount: number;
      hasAdmin: boolean;
      dbType: DbEngineType;
      message: string;
    }>('/api/v1/setup/restore-backup', payload);
  },
};


