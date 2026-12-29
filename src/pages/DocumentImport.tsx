// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams, NavLink } from 'react-router-dom';
import { ocrApi } from '../api/endpoints';
import { ExtractedField, OcrLineItem } from '../api/types';
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { formatINR, cn } from '../lib/utils';
import {
  FileUp,
  FileText,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Check,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  UploadCloud,
  FileCheck,
  Trash2,
  Plus,
  ExternalLink,
  Layers,
  Building2,
  IndianRupee,
  Package,
  Cpu,
  Table,
  RefreshCw,
  Crosshair,
  Target,
  FileSpreadsheet,
} from 'lucide-react';
import { ExcelImportModal } from '../components/quotation/ExcelImportModal';

export const DocumentImport: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeDocId = searchParams.get('id');
  const queryClient = useQueryClient();
  const { success: toastSuccess, error: toastError, warning: toastWarning, info: toastInfo } = useToast();
  const { user, canImport, canEdit, canDelete } = useAuth();

  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'administrator';
  const hasEditPerm = isAdmin || canEdit;
  const hasDeletePerm = isAdmin || canDelete;

  // 1. Fetch OCR Documents
  const { data } = useQuery({
    queryKey: ['ocr-documents'],
    queryFn: () => ocrApi.getDocuments(),
  });

  // Only keep pending / unapproved documents in the OCR review queue; approved PDFs live in Search & Vendor Vault
  const documents = useMemo(
    () => (data?.documents || []).filter(d => String(d.status || '').toLowerCase() !== 'approved'),
    [data]
  );

  // Selected Active Document for Split-Screen Review
  const selectedDoc = useMemo(() => {
    if (activeDocId) {
      return documents.find(d => d.id === activeDocId) || documents[0] || null;
    }
    return documents[0] || null;
  }, [documents, activeDocId]);

  // Local editable state for review editor
  const [editedFields, setEditedFields] = useState<ExtractedField[]>([]);
  const [editedLineItems, setEditedLineItems] = useState<OcrLineItem[]>([]);
  const [activePage, setActivePage] = useState<number>(1);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [previewMode, setPreviewMode] = useState<'structured' | 'semantic' | 'raw' | 'markdown' | 'pdf'>('structured');
  const [selectedEngine, setSelectedEngine] = useState<string>('auto');
  const [autoApproveHighConf, setAutoApproveHighConf] = useState<boolean>(true);
  const [batchQueue, setBatchQueue] = useState<Array<{
    id: string;
    filename: string;
    status: 'queued' | 'uploading' | 'auto_approved' | 'needs_review' | 'duplicate' | 'error';
    confidence?: number;
    docId?: string;
    message?: string;
  }>>([]);

  // Human Verification Feedback Dialog State
  const [feedbackModalField, setFeedbackModalField] = useState<{
    fieldName: string;
    originalVal: string;
    currentVal: string;
  } | null>(null);
  const [feedbackReason, setFeedbackReason] = useState<string>('User corrected ambiguous field');

  // Interactive Bounding Box & Document Inspector State
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const [showBoundingBoxes, setShowBoundingBoxes] = useState<boolean>(true);
  const docCanvasRef = React.useRef<HTMLDivElement>(null);
  const editorPanelRef = React.useRef<HTMLDivElement>(null);
  const splitContainerRef = React.useRef<HTMLDivElement>(null);
  const [splitPercent, setSplitPercent] = useState<number>(42);

  const handleStartSplitResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const onMove = (ev: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(65, Math.max(28, Math.round(pct))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const focusDocumentSection = (key: string) => {
    setHighlightedKey(key);
    setTimeout(() => {
      const el = docCanvasRef.current?.querySelector(`[data-field-key="${key}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 50);
  };

  const focusEditorField = (key: string) => {
    setHighlightedKey(key);
    setTimeout(() => {
      const el = editorPanelRef.current?.querySelector(`[data-editor-key="${key}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        const input = el.querySelector('input') as HTMLInputElement | null;
        if (input) input.focus();
      }
    }, 50);
  };

  const getBoxClass = (key: string, baseClass = '') => {
    const isTarget = highlightedKey === key;
    if (!showBoundingBoxes) {
      return cn(
        baseClass,
        'transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary duration-200 cursor-pointer',
        isTarget && 'ring-2 ring-cyan-400 bg-cyan-950/40 shadow-[0_0_15px_rgba(6,182,212,0.4)]'
      );
    }
    return cn(
      baseClass,
      'relative transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary duration-200 cursor-pointer group/bbox',
      isTarget
        ? 'ring-2 ring-cyan-400 bg-cyan-500/20 border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.5)] scale-[1.01]'
        : 'border border-dashed border-cyan-500/35 hover:border-cyan-400 hover:bg-cyan-950/20'
    );
  };

  // Upload state
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [dragOver, setDragOver] = useState<boolean>(false);

  // Modal states
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  const [isDeleteDocModalOpen, setIsDeleteDocModalOpen] = useState(false);
  const [isDeleteAllDocsModalOpen, setIsDeleteAllDocsModalOpen] = useState(false);
  const [isExcelImportModalOpen, setIsExcelImportModalOpen] = useState(false);

  const [isAddFieldModalOpen, setIsAddFieldModalOpen] = useState(false);
  const [newFieldKey, setNewFieldKey] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldValue, setNewFieldValue] = useState('');

  // Sync edited fields when selected document changes
  React.useEffect(() => {
    if (selectedDoc) {
      setEditedFields(selectedDoc.extractedFields || []);
      setEditedLineItems(selectedDoc.lineItems || []);
      setActivePage(1);
    }
  }, [selectedDoc]);

  // Upload Mutation
  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      setIsUploading(true);
      setUploadProgress(20);

      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      setUploadProgress(60);

      // Extract vendor name from filename heuristic if available, else let backend OCR extract it
      const fname = file.name;
      let detectedVendor: string | undefined = undefined;
      const vMatch = fname.match(/#([A-Za-z0-9\s&.,()\-]+?)(?:\.pdf|\Z)/i);
      if (vMatch) {
        detectedVendor = vMatch[1].trim();
      } else if (fname.toLowerCase().includes('emerson') || fname.toLowerCase().includes('rosemount')) {
        detectedVendor = 'Emerson';
      } else if (fname.toLowerCase().includes('yokogawa')) {
        detectedVendor = 'Yokogawa';
      } else if (fname.toLowerCase().includes('gemu')) {
        detectedVendor = 'Gemü';
      }

      const res = await ocrApi.uploadDocument({
        filename: file.name,
        fileSize: (file.size / (1024 * 1024)).toFixed(1) + ' MB',
        vendor: detectedVendor,
        fileData: base64,
        engine: selectedEngine,
      });

      setUploadProgress(100);
      return res;
    },
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
      const isDup = res.is_duplicate || res.document?.isDuplicate;
      const dupReason = res.message || res.document?.duplicateReason;

      if (isDup) {
        toastWarning(
          'Quotation Document Loaded',
          dupReason || `Document ${res.document?.filename || ''} is already registered in the system. Extracted details loaded for review.`
        );
      } else {
        toastSuccess('Upload & OCR Complete', `Extracted document: ${res.document.filename} (${res.document.engine || 'Auto Engine'})`);
      }
      setSearchParams({ id: res.document.id });
      setIsUploading(false);
      setUploadProgress(0);
    },
    onError: (err: any) => {
      toastError('Upload Failed', err.message || 'Error processing PDF.');
      setIsUploading(false);
      setUploadProgress(0);
    },
  });

  // Reprocess Mutation
  const reprocessMutation = useMutation({
    mutationFn: async (engine: string) => {
      if (!selectedDoc) return;
      return ocrApi.reprocessDocument(selectedDoc.id, engine);
    },
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
      toastSuccess('Reprocessed Successfully', `Re-extracted with ${res?.document?.engine || 'selected engine'}`);
    },
    onError: (err: any) => {
      toastError('Reprocess Failed', err.message || 'Failed to reprocess document with chosen engine.');
    },
  });

  // Save Draft Mutation
  const saveDraftMutation = useMutation({
    mutationFn: async () => {
      if (!selectedDoc) return;
      return ocrApi.updateDocument(selectedDoc.id, {
        extractedFields: editedFields,
        lineItems: editedLineItems,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
      toastSuccess('Draft Saved', 'Extracted field and line-item corrections saved.');
    },
    onError: (err: any) => {
      toastError('Save Draft Failed', err.message);
    },
  });

  // Approve Document Mutation (Saves draft first, then merges directly into live database)
  const approveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedDoc) return;
      // Persist any active unsaved edits to fields and line items before publishing
      await ocrApi.updateDocument(selectedDoc.id, {
        extractedFields: editedFields,
        lineItems: editedLineItems,
      });
      return ocrApi.approveDocument(selectedDoc.id);
    },
    onSuccess: res => {
      setSearchParams({});
      queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
      queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
      queryClient.invalidateQueries({ queryKey: ['quotations-search-paginated'] });
      queryClient.invalidateQueries({ queryKey: ['vendors'] });
      if (res?.isExistingUpdated) {
        toastSuccess(
          'Quotation Revisions Merged',
          res.message || 'Updated existing quotation without creating duplicate line items.'
        );
      } else {
        toastSuccess(
          'Document Approved & Published',
          res?.message || `Merged ${res?.addedLineItems || 0} line items into central quotation database. Cleared from OCR queue.`
        );
      }
    },
    onError: (err: any) => {
      toastError('Approval Failed', err.message);
    },
  });

  // Reject Document Mutation
  const rejectMutation = useMutation({
    mutationFn: async (reason: string) => {
      if (!selectedDoc) return;
      return ocrApi.rejectDocument(selectedDoc.id, reason);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
      toastInfo('Document Rejected', 'Rejection reason recorded in audit log.');
      setIsRejectModalOpen(false);
      setRejectionReason('');
    },
    onError: (err: any) => {
      toastError('Reject Failed', err.message);
    },
  });

  // Delete Single Document Mutation
  const deleteDocMutation = useMutation({
    mutationFn: async (docId: string) => {
      return ocrApi.deleteDocument(docId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
      toastSuccess('Document Deleted', 'The uploaded document was removed from review queue.');
      setIsDeleteDocModalOpen(false);
      setSearchParams({});
    },
    onError: (err: any) => {
      toastError('Delete Failed', err.message || 'Could not delete document.');
    },
  });

  // Delete All Documents Mutation
  const deleteAllDocsMutation = useMutation({
    mutationFn: async () => {
      return ocrApi.deleteAllDocuments();
    },
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
      toastSuccess('All Documents Cleared', `Deleted ${res?.deletedCount || 0} uploaded documents.`);
      setIsDeleteAllDocsModalOpen(false);
      setSearchParams({});
    },
    onError: (err: any) => {
      toastError('Delete All Failed', err.message || 'Could not clear documents.');
    },
  });

  // Submit Human Correction Feedback Mutation
  const feedbackMutation = useMutation({
    mutationFn: async ({
      fieldName,
      originalVal,
      correctedVal,
      reason,
    }: {
      fieldName: string;
      originalVal: string;
      correctedVal: string;
      reason: string;
    }) => {
      if (!selectedDoc) return;
      return ocrApi.submitFeedback(selectedDoc.id, {
        field_name: fieldName,
        original_value: originalVal,
        corrected_value: correctedVal,
        source_page: activePage,
        confidence_score: 1.0,
        review_reason: reason,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
      toastSuccess('Feedback Logged', 'Human verification correction recorded for audit and model evaluation.');
      setFeedbackModalField(null);
    },
    onError: (err: any) => {
      toastError('Feedback Error', err.message || 'Could not log correction feedback.');
    },
  });

  // Canonical Standardized Quotation Object
  const semanticData = useMemo(() => {
    if (selectedDoc?.semanticData) return selectedDoc.semanticData;
    if (!selectedDoc) return null;
    const getF = (k: string) => editedFields.find(f => f.key === k)?.value || '';
    const items = editedLineItems.map((li, idx) => {
      const q = li.Qty || 1;
      const r = li['Price INR'] || 0;
      const amt = q * r;
      return {
        serial_number: idx + 1,
        item_code: li.Model || null,
        item_description: li['Instrument Type'] || 'Item',
        hsn_code: (li as any)['HSN / SAC'] || (li as any).hsn || null,
        quantity: q,
        unit: li.Size || 'Nos',
        unit_rate: r,
        discount_percentage: null,
        discount_amount: null,
        taxable_amount: amt,
        gst_percentage: 18,
        cgst_amount: null,
        sgst_amount: null,
        igst_amount: null,
        line_amount: amt,
        confidence: (selectedDoc.overallConfidence || 85) / 100,
        field_confidences: {
          quantity: 0.95,
          unit_rate: 0.95,
          line_amount: 0.95,
        },
      };
    });
    const subtotal = items.reduce((acc, it) => acc + (it.line_amount || 0), 0);
    return {
      vendor_details: {
        vendor_name: selectedDoc.vendor || null,
        vendor_address: null,
        gst_number: getF('supplier_gstin') || null,
        contact_details: {
          contact_person: getF('contact_person') || null,
          email: getF('contact_email') || null,
          phone: getF('contact_phone') || null,
        },
      },
      quotation_details: {
        quotation_number: selectedDoc.quoteRef || null,
        quotation_date: selectedDoc.quoteDate || null,
        validity: getF('validity') || null,
        reference_number: null,
        currency: 'INR',
        payment_terms: getF('payment_terms') || null,
        delivery_terms: getF('delivery_terms') || null,
      },
      items,
      summary: {
        subtotal,
        total_discount: 0,
        total_taxable_amount: subtotal,
        total_gst: Math.round(subtotal * 0.18 * 100) / 100,
        round_off: 0,
        grand_total: Math.round(subtotal * 1.18 * 100) / 100,
      },
      extraction_metadata: {
        source_pages: [1],
        confidence: (selectedDoc.overallConfidence || 85) / 100,
        requires_review: selectedDoc.requiresReview || false,
        review_reasons: selectedDoc.reviewReasons || [],
        engine_used: selectedDoc.engine || 'Consensus',
      },
    };
  }, [selectedDoc, editedFields, editedLineItems]);

  const handleFieldChange = (key: string, newValue: string) => {
    setEditedFields(prev =>
      prev.map(f => (f.key === key ? { ...f, value: newValue, verified: true } : f))
    );
  };

  const handleDeleteField = (key: string) => {
    setEditedFields(prev => prev.filter(f => f.key !== key));
    toastInfo('Field Removed', `Removed attribute "${key}". Click Save Draft to persist.`);
  };

  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldLabel.trim()) return;
    const key = newFieldKey.trim() || newFieldLabel.trim().toLowerCase().replace(/\s+/g, '_');
    const newField: ExtractedField = {
      key,
      label: newFieldLabel.trim(),
      value: newFieldValue.trim(),
      confidence: 100,
      verified: true,
      page: 1,
      originalValue: newFieldValue.trim(),
    };
    setEditedFields(prev => [...prev, newField]);
    toastSuccess('Field Added', `Added attribute "${newField.label}".`);
    setIsAddFieldModalOpen(false);
    setNewFieldKey('');
    setNewFieldLabel('');
    setNewFieldValue('');
  };

  const handleAddLineItem = () => {
    const newItem: OcrLineItem = {
      id: `li-new-${Date.now()}`,
      'Quote Ref': selectedDoc?.quoteRef || 'QTN-NEW',
      'Quote Date': selectedDoc?.quoteDate || '',
      'Instrument Type': 'Instrumentation Item',
      Make: selectedDoc?.vendor || '',
      Model: '',
      Size: '',
      Range: '',
      Protocol: '',
      'Ex Approval': '',
      'Price INR': 0,
      Qty: 1,
      'Total Price': 0,
      confidence: 100,
      verified: true,
      page: 1,
    };
    setEditedLineItems(prev => [...prev, newItem]);
    toastSuccess('Line Item Added', 'New item row added to quotation. Fill in technical details.');
  };

  const handleDeleteLineItem = (idx: number) => {
    setEditedLineItems(prev => prev.filter((_, i) => i !== idx));
    toastInfo('Line Item Deleted', 'Line item removed. Click Save Draft to persist.');
  };

  const handleUpdateLineItem = (idx: number, patch: Partial<OcrLineItem>) => {
    setEditedLineItems(prev =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const updated = { ...item, ...patch };
        if ('Price INR' in patch || 'Qty' in patch) {
          const uPrice = Number(updated['Price INR']) || 0;
          const q = Number(updated.Qty) || 1;
          updated['Total Price'] = uPrice * q;
        }
        return updated;
      })
    );
  };

  const handleRestoreField = (key: string) => {
    setEditedFields(prev =>
      prev.map(f => (f.key === key ? { ...f, value: f.originalValue, verified: false } : f))
    );
  };

  const handleToggleVerified = (key: string) => {
    setEditedFields(prev =>
      prev.map(f => (f.key === key ? { ...f, verified: !f.verified } : f))
    );
  };

  const processBatchUpload = async (files: File[]) => {
    const initialQueue = files.map((f, i) => ({
      id: `batch-${Date.now()}-${i}`,
      filename: f.name,
      status: 'queued' as const,
    }));
    setBatchQueue(initialQueue);

    let lastUploadedId: string | null = null;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const qId = initialQueue[i].id;
      setBatchQueue(prev => prev.map(item => (item.id === qId ? { ...item, status: 'uploading' } : item)));
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = reader.result as string;
            resolve(result.split(',')[1] || '');
          };
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsDataURL(file);
        });
        const res = await ocrApi.uploadDocument({
          filename: file.name,
          fileSize: (file.size / (1024 * 1024)).toFixed(1) + ' MB',
          fileData: base64,
          engine: selectedEngine,
        });
        const doc = res?.document;
        if (res?.is_duplicate) {
          setBatchQueue(prev =>
            prev.map(item =>
              item.id === qId
                ? { ...item, status: 'duplicate', docId: doc?.id, message: res.message || 'Duplicate document' }
                : item
            )
          );
          if (doc?.id) lastUploadedId = doc.id;
          continue;
        }
        const conf = Number(doc?.overallConfidence ?? 0);
        const needsRev = Boolean(doc?.requiresReview);
        if (autoApproveHighConf && !needsRev && conf >= 95 && doc?.id) {
          try {
            await ocrApi.approveDocument(doc.id);
            setBatchQueue(prev =>
              prev.map(item =>
                item.id === qId ? { ...item, status: 'auto_approved', confidence: conf, docId: doc.id } : item
              )
            );
          } catch {
            setBatchQueue(prev =>
              prev.map(item =>
                item.id === qId ? { ...item, status: 'needs_review', confidence: conf, docId: doc.id } : item
              )
            );
            lastUploadedId = doc.id;
          }
        } else {
          setBatchQueue(prev =>
            prev.map(item =>
              item.id === qId ? { ...item, status: 'needs_review', confidence: conf, docId: doc?.id } : item
            )
          );
          if (doc?.id) lastUploadedId = doc.id;
        }
      } catch (err: any) {
        setBatchQueue(prev =>
          prev.map(item =>
            item.id === qId ? { ...item, status: 'error', message: err?.message || 'Upload failed' } : item
          )
        );
      }
    }

    await queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
    await queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
    await queryClient.invalidateQueries({ queryKey: ['quotations-search-paginated'] });
    await queryClient.invalidateQueries({ queryKey: ['vendors'] });
    if (lastUploadedId) setSearchParams({ id: lastUploadedId });
    else setSearchParams({});
    toastSuccess('Batch Ingestion Complete', `Processed ${files.length} PDF files.`);
  };

  const handleIncomingFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const allFiles = Array.from(fileList);
    if (allFiles.length === 1) {
      const file = allFiles[0];
      const fname = file.name.toLowerCase();
      if (fname.endsWith('.xlsx') || fname.endsWith('.xls') || fname.endsWith('.csv')) {
        setIsExcelImportModalOpen(true);
        return;
      }
      if (file.type === 'application/pdf' || fname.endsWith('.pdf')) {
        uploadMutation.mutate(file);
      } else {
        toastError('Invalid File Type', 'Please upload a PDF document (.pdf) or spreadsheet (.xlsx, .xls, .csv).');
      }
      return;
    }

    const pdfFiles = allFiles.filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    if (pdfFiles.length === 0) {
      toastError('Invalid File Type', 'Batch upload supports multiple PDF files.');
      return;
    }
    void processBatchUpload(pdfFiles);
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (!canImport) {
      toastError('Import Restricted', 'Your account does not have permission to upload quotation documents.');
      return;
    }
    handleIncomingFiles(e.dataTransfer.files);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canImport) {
      toastError('Import Restricted', 'Your account does not have permission to upload quotation documents.');
      return;
    }
    handleIncomingFiles(e.target.files);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 text-left">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-xl bg-surface-elevated border border-border shadow-md metallic-edge">
        <div className="space-y-1">
          <Badge variant="primary" size="sm">
            AI-Assisted OCR Ingestion Engine
          </Badge>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Document Ingestion & OCR Review
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Upload vendor quotation PDFs, review extracted commercial fields and technical line items, and approve verified records directly into the live quotation repository.
          </p>
        </div>
        {/* Document Ingestion Batch Selector & Actions */}
        {documents.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground hidden sm:inline">Active Document:</span>
            <select aria-label="Document select option" value={selectedDoc?.id || ''}
              onChange={e => setSearchParams({ id: e.target.value })}
              className="bg-surface border border-border text-foreground text-xs rounded-xl px-3 py-2 max-w-[220px] truncate"
            >
              {documents.map(d => (
                <option key={d.id} value={d.id}>
                  {d.vendor} — {d.filename}
                </option>
              ))}
            </select>

            {hasDeletePerm && selectedDoc && (
              <Button
                variant="outline"
                size="sm"
                className="text-rose-400 border-rose-500/30 hover:bg-rose-500/10 text-xs"
                onClick={() => setIsDeleteDocModalOpen(true)}
                title="Delete active uploaded document"
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Delete Doc
              </Button>
            )}

            {hasDeletePerm && documents.length > 1 && (
              <Button
                variant="danger"
                size="sm"
                className="text-xs"
                onClick={() => setIsDeleteAllDocsModalOpen(true)}
                title="Delete all uploaded documents from queue"
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Clear All ({documents.length})
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Multi-Engine OCR Selector Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-primary/20 bg-primary/5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary/20 flex justify-center items-center text-primary shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-foreground flex items-center gap-2">
              <span>Multi-Engine OCR Pipeline</span>
              <span className="text-xs px-1.5 py-0.5 rounded-lg bg-primary/20 text-primary font-mono font-medium">Docling + PyMuPDF + PaddleOCR</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Docling layout table parser, OpenCV CLAHE de-skewing, and PP-OCRv4 vision consensus
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-muted-foreground font-medium">OCR Engine:</label>
          <select aria-label="Document select option" value={selectedEngine}
            onChange={e => setSelectedEngine(e.target.value)}
            className="text-xs bg-surface-elevated text-foreground border border-border rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer font-medium"
          >
            <option value="auto">Auto Consensus (Recommended)</option>
            <option value="docling">IBM Docling (Deep Layout & Tabular OCR)</option>
            <option value="paddle">PaddleOCR (PP-OCRv4 Vision)</option>
            <option value="pymupdf">PyMuPDF (Native Fast Stream)</option>
            <option value="hybrid">Hybrid (OpenCV CLAHE + Vision)</option>
          </select>

          {canImport && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsExcelImportModalOpen(true)}
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />}
              className="text-xs border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10 shadow-xs shrink-0"
              title="Import quotation records and line items directly from Excel (.xlsx, .xls) or CSV"
            >
              Direct Excel Import
            </Button>
          )}
        </div>
      </div>

      {/* Hidden PDF/Excel Input */}
      <input ref={fileInputRef} aria-label="Upload quotation document"
        type="file"
        accept=".pdf,.xlsx,.xls,.csv,application/pdf"
        className="hidden"
        onChange={handleFileInput}
        multiple
        disabled={isUploading || !canImport}
      />

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={e => {
          e.preventDefault();
          if (canImport) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleFileDrop}
        onClick={() => {
          if (canImport && !isUploading) {
            fileInputRef.current?.click();
          }
        }}
        className={`relative overflow-hidden border border-dashed rounded-xl p-5 sm:p-6 text-left transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary duration-200 cursor-pointer ${
          !canImport
            ? 'border-border bg-surface/50 opacity-70 cursor-not-allowed'
            : dragOver
            ? 'border-primary bg-primary/10'
            : 'border-white/[0.14] bg-surface-elevated/40 hover:border-primary/50 hover:bg-surface-elevated/70'
        }`}
      >
        {isUploading && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-primary/80 animate-ocr-scan motion-reduce:animate-none"
          />
        )}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 text-primary flex justify-center items-center shrink-0 transition-transform duration-150 motion-reduce:transition-none ${
                dragOver ? '-translate-y-1 scale-105' : ''
              }`}
            >
              <UploadCloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-heading font-semibold text-sm sm:text-base text-foreground">
                Drop Vendor Quotation (PDF or Excel / CSV) Here
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Supports single or batch multi-page quotation PDFs and Excel/CSV spreadsheets (Max 25 MB)
              </p>
            </div>
          </div>

          {!canImport ? (
            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs shrink-0">
              Upload disabled: Contact your system administrator for PDF Ingestion privileges.
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <label
                onClick={e => e.stopPropagation()}
                className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none px-3 py-2 rounded-lg bg-surface/80 border border-white/[0.08] hover:border-white/[0.14]"
              >
                <input
                  type="checkbox"
                  aria-label="Auto-approve batch PDFs with 95% or higher confidence"
                  checked={autoApproveHighConf}
                  onChange={e => setAutoApproveHighConf(e.target.checked)}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <span>Auto-approve ≥ 95%</span>
              </label>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={e => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                isLoading={isUploading}
                leftIcon={<FileUp className="w-4 h-4" />}
              >
                Select PDF File(s)
              </Button>
            </div>
          )}
        </div>

        {isUploading && (
          <div className="w-full space-y-1.5 pt-4 mt-4 border-t border-white/[0.06]">
            <div className="h-1.5 w-full bg-surface-muted rounded-lg overflow-hidden">
              <div
                className="h-full bg-primary transition-transform duration-300 motion-reduce:transition-none"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <span className="text-xs text-muted-foreground font-mono tabular-nums block">
              Extracting text &amp; running OCR tables ({uploadProgress}%)...
            </span>
          </div>
        )}
      </div>

      {/* Batch Multi-PDF Ingestion Queue */}
      {batchQueue.length > 0 && (
        <div className="p-4 rounded-xl bg-surface-elevated/80 border border-border space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <Sparkles className="w-4 h-4 text-primary" />
              <span>Batch PDF Ingestion Queue ({batchQueue.length} files)</span>
            </div>
            <button
              type="button"
              onClick={() => setBatchQueue([])}
              className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {batchQueue.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.docId) setSearchParams({ id: item.docId });
                }}
                className="p-2.5 rounded-lg bg-surface border border-border text-left flex items-center justify-between gap-2 hover:border-primary/40 transition-colors motion-reduce:transition-none cursor-pointer"
              >
                <span className="text-xs font-medium text-foreground truncate" title={item.filename}>
                  {item.filename}
                </span>
                <span
                  className={`text-xs font-mono px-2 py-0.5 rounded-lg shrink-0 ${
                    item.status === 'auto_approved'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : item.status === 'needs_review'
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : item.status === 'uploading'
                      ? 'bg-primary/15 text-primary border border-primary/30'
                      : item.status === 'error'
                      ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                      : 'bg-surface-elevated text-muted-foreground border border-border'
                  }`}
                >
                  {item.status === 'uploading'
                    ? 'Extracting...'
                    : item.status === 'auto_approved'
                    ? `Approved (${item.confidence ?? 100}%)`
                    : item.status === 'needs_review'
                    ? `Review (${item.confidence ?? 0}%)`
                    : item.status === 'duplicate'
                    ? 'Duplicate'
                    : item.status === 'error'
                    ? 'Error'
                    : 'Queued'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Uploaded PDF Documents Queue Selector */}
      {documents.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-foreground px-1">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-primary" />
              Uploaded PDF Documents in Queue ({documents.length})
            </span>
            <span className="text-muted-foreground text-xs">Click any document below to inspect and edit</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {documents.map(d => {
              const isSelected = selectedDoc?.id === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSearchParams({ id: d.id })}
                  className={`p-3 rounded-xl border text-left transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary duration-150 flex items-start gap-2.5 relative group cursor-pointer ${
                    isSelected
                      ? 'bg-primary/10 border-primary text-foreground shadow-sm ring-1 ring-primary'
                      : 'bg-surface-elevated/60 border-border text-muted-foreground hover:bg-surface-elevated hover:text-foreground hover:border-border-subtle'
                  }`}
                >
                  <FileText className={`w-5 h-5 shrink-0 mt-0.5 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`} />
                  <div className="min-w-0 flex-1 pr-4">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-semibold text-xs truncate text-foreground" title={d.filename}>
                        {d.filename}
                      </span>
                      {d.isDuplicate && (
                        <span className="px-1.5 py-0.5 rounded-lg text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
                          Duplicate
                        </span>
                      )}
                      {d.isCompeting && (
                        <span className="px-1.5 py-0.5 rounded-lg text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                          Competing
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center justify-between mt-1">
                      <span className="truncate">{d.vendor}</span>
                      <span className="font-mono text-xs shrink-0">{d.pageCount}p</span>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="w-2 h-2 rounded-lg bg-primary absolute top-2 right-2 animate-pulse" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Split-Screen Review Workspace */}
      {selectedDoc ? (
        <div className="space-y-4">
          {/* Document Intelligence Alert: Full-Width Across Both Panels */}
          {selectedDoc.isDuplicate && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md ">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex justify-center items-center shrink-0 border border-amber-500/30">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="font-bold text-sm text-amber-200 flex items-center gap-2 flex-wrap">
                    <span>Quotation Already in System</span>
                    <span className="text-xs px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-300 font-mono font-semibold uppercase tracking-wider border border-amber-500/40">
                      {selectedDoc.duplicateType?.replace(/_/g, ' ') || 'DUPLICATE'}
                    </span>
                  </div>
                  <p className="text-xs text-amber-300/90 leading-relaxed">
                    {selectedDoc.duplicateReason || `Quotation "${selectedDoc.quoteRef}" from ${selectedDoc.vendor} is already registered in the central system.`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs border-amber-500/40 text-amber-200 hover:bg-amber-500/20 whitespace-nowrap shadow-sm"
                  onClick={() => reprocessMutation.mutate(selectedEngine || 'auto')}
                  disabled={reprocessMutation.isPending}
                  leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${reprocessMutation.isPending ? 'animate-spin' : ''}`} />}
                  title="Re-extract this PDF from scratch using selected OCR engine"
                >
                  Force Re-Extract / Overwrite
                </Button>
                <NavLink to={`/search?keyword=${encodeURIComponent(selectedDoc.quoteRef)}`}>
                  <Button variant="ghost" size="sm" className="text-xs text-amber-200/80 hover:text-white whitespace-nowrap">
                    View in Search
                  </Button>
                </NavLink>
              </div>
            </div>
          )}

          {selectedDoc.isCompeting && selectedDoc.competingVendors && selectedDoc.competingVendors.length > 0 && (
            <div className="p-3.5 sm:p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm ">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex justify-center items-center shrink-0 border border-emerald-500/30">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="text-xs min-w-0">
                  <span className="font-bold text-emerald-200">Multi-Vendor Price Comparison: </span>
                  <span className="text-emerald-300/90">
                    Contains products also quoted by <strong className="text-emerald-100 font-semibold">{selectedDoc.competingVendors.join(', ')}</strong>. Both quotes are active for side-by-side comparison!
                  </span>
                </div>
              </div>
              <NavLink to="/compare" className="shrink-0">
                <Button variant="outline" size="sm" className="text-xs border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/20 whitespace-nowrap shadow-sm">
                  Open Compare
                </Button>
              </NavLink>
            </div>
          )}

          {/* Autonomous Agent Layout & Document Intelligence Analysis */}
          {selectedDoc.agentAnalysis && (
            <div className="p-4 sm:p-5 rounded-xl bg-surface-elevated border border-primary/25 shadow-md space-y-3 metallic-edge">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/70 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/20 text-primary flex justify-center items-center font-bold">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-heading font-bold text-sm text-foreground">
                        Agent Document & Layout Intelligence Analysis
                      </span>
                      <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-primary/20 text-primary font-bold border border-primary/30">
                        {selectedDoc.agentAnalysis.layout_archetype?.replace(/_/g, ' ') || 'ANALYSIS COMPLETE'}
                      </span>
                      <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-300 font-semibold border border-cyan-500/30">
                        {selectedDoc.agentAnalysis.transaction_direction?.replace(/_/g, ' ') || 'INCOMING QUOTE'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {selectedDoc.agentAnalysis.layout_summary || 'Autonomous layout inspection verified across document streams.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs text-primary border-primary/30 hover:bg-primary/10"
                    onClick={() => reprocessMutation.mutate(selectedEngine)}
                    disabled={reprocessMutation.isPending}
                    leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${reprocessMutation.isPending ? 'animate-spin' : ''}`} />}
                  >
                    Re-Analyze Layout
                  </Button>
                </div>
              </div>

              {/* 3 Grid Pillars: Entity Resolution, Financial Reconciliation, Layout Blueprint */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs">
                {/* Pillar 1: Entity Resolution */}
                <div className="p-3 rounded-xl bg-surface border border-border space-y-1.5">
                  <span className="text-xs uppercase tracking-wider font-bold text-muted-foreground tracking-wider block">
                    Entity Resolution
                  </span>
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-1">
                      <span className="text-muted-foreground text-xs">Vendor / Supplier:</span>
                      <span className="font-bold text-foreground text-right">{selectedDoc.vendor}</span>
                    </div>
                    <div className="flex items-start justify-between gap-1">
                      <span className="text-muted-foreground text-xs">Client / Buyer:</span>
                      <span className="font-semibold text-foreground text-right">{selectedDoc.buyer || 'Buyer Organization'}</span>
                    </div>
                    {selectedDoc.agentAnalysis.vendor_resolution && (
                      <p className="text-xs text-cyan-400/90 pt-1 border-t border-border/50">
                        {selectedDoc.agentAnalysis.vendor_resolution}
                      </p>
                    )}
                  </div>
                </div>

                {/* Pillar 2: Financial Reconciliation */}
                <div className="p-3 rounded-xl bg-surface border border-border space-y-1.5">
                  <span className="text-xs uppercase tracking-wider font-bold text-muted-foreground tracking-wider block">
                    Financial Reconciliation
                  </span>
                  {selectedDoc.agentAnalysis.reconciliation ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Items ({selectedDoc.agentAnalysis.reconciliation.items_count}):</span>
                        <span className="font-mono font-bold text-foreground">
                          {formatINR(selectedDoc.agentAnalysis.reconciliation.items_sum || 0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Taxable Subtotal:</span>
                        <span className="font-mono font-bold text-foreground">
                          {formatINR(selectedDoc.agentAnalysis.reconciliation.taxable_amount || 0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Grand Total:</span>
                        <span className="font-mono font-bold text-emerald-400">
                          {formatINR(selectedDoc.agentAnalysis.reconciliation.grand_total || 0)}
                        </span>
                      </div>
                      <div className="pt-1 border-t border-border/50 flex items-center gap-1.5 text-xs">
                        {selectedDoc.agentAnalysis.reconciliation.is_math_verified ? (
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> 100% Math Verified Match
                          </span>
                        ) : (
                          <span className="text-amber-400 font-semibold flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" /> Variance Monitored
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <span className="text-muted-foreground text-xs">No calculation discrepancy detected.</span>
                  )}
                </div>

                {/* Pillar 3: Commercial Attributes */}
                <div className="p-3 rounded-xl bg-surface border border-border space-y-1.5">
                  <span className="text-xs uppercase tracking-wider font-bold text-muted-foreground tracking-wider block">
                    Commercial Terms & Scope
                  </span>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Quote Ref:</span>
                      <span className="font-mono font-semibold text-foreground">{selectedDoc.quoteRef}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Quote Date:</span>
                      <span className="font-semibold text-foreground">{selectedDoc.quoteDate}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Total Line Items:</span>
                      <span className="font-bold text-primary">{editedLineItems.length} verified</span>
                    </div>
                    <div className="pt-1 border-t border-border/50 text-xs text-muted-foreground truncate">
                      Engine: {selectedDoc.engine}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div ref={splitContainerRef} className="flex flex-col lg:flex-row gap-6 lg:gap-0 items-start">
          {/* Left Panel: PDF Visual Preview Simulation */}
          <div className="w-full lg:w-[var(--split-left)] min-w-0 space-y-4 lg:pr-2" style={{ '--split-left': `${splitPercent}%` } as React.CSSProperties}>
            <Card variant="glass" className="p-4 space-y-3 overflow-hidden">
              {/* Document Header Controls */}
              <div className="space-y-2.5 border-b border-border pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold px-1.5 py-0.5 rounded-lg bg-primary/20 text-primary uppercase tracking-wider font-mono shrink-0">
                      {selectedDoc.documentType || (selectedDoc.filename.toUpperCase().includes('PO') ? 'Purchase Order' : 'Quotation')}
                    </span>
                    <span className="text-xs font-bold text-foreground truncate max-w-full" title={selectedDoc.filename}>{selectedDoc.filename}</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1 shrink-0">
                      <Sparkles className="w-3 h-3 text-emerald-400" />
                      {selectedDoc.engine || 'Docling (Auto-detected Digital)'}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1 flex items-center gap-2 truncate">
                    <span className="truncate">Vendor: <span className="text-primary font-semibold">{selectedDoc.vendor}</span> | {selectedDoc.fileSize}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  {/* Mode switch */}
                  <div className="flex flex-wrap items-center bg-surface-elevated rounded-lg p-0.5 border border-border">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('structured')}
                      className={`px-2 py-1 text-xs rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap ${
                        previewMode === 'structured'
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Structured
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('semantic')}
                      className={`px-2 py-1 text-xs rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary flex items-center gap-1 whitespace-nowrap ${
                        previewMode === 'semantic'
                          ? 'bg-violet-600 text-white shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                      title="AI-Powered Semantic Schema, Math Verification & Discrepancies"
                    >
                      <Sparkles className="w-3 h-3 text-violet-300" />
                      <span>AI Semantic</span>
                      {(selectedDoc?.requiresReview || (semanticData?.extraction_metadata?.review_reasons?.length || 0) > 0) && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('markdown')}
                      className={`px-2 py-1 text-xs rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap ${
                        previewMode === 'markdown'
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                      title="Docling markdown tables and extracted layout"
                    >
                      Docling MD
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('raw')}
                      className={`px-2 py-1 text-xs rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap ${
                        previewMode === 'raw'
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Raw Text
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('pdf')}
                      className={`px-2 py-1 text-xs rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap ${
                        previewMode === 'pdf'
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                      title="View the actual uploaded PDF pages"
                    >
                      Original PDF
                    </button>
                  </div>

                  {/* Secondary Toolbar Controls */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Bounding Box Toggle */}
                    <button
                      type="button"
                      onClick={() => setShowBoundingBoxes(s => !s)}
                      className={`px-2 py-1 text-xs rounded-lg font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary flex items-center gap-1 border whitespace-nowrap ${
                        showBoundingBoxes
                          ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300 shadow-sm'
                          : 'bg-surface-elevated border-border text-muted-foreground hover:text-foreground'
                      }`}
                      title="Toggle OCR Bounding Boxes & Confidence Highlights"
                    >
                      <Crosshair className="w-3 h-3 text-cyan-400" />
                      <span>Boxes {showBoundingBoxes ? 'ON' : 'OFF'}</span>
                    </button>

                    {/* Engine Reprocess Selector */}
                    <select
                      aria-label="Document select option"
                      defaultValue=""
                      onChange={e => {
                        if (e.target.value) {
                          reprocessMutation.mutate(e.target.value);
                          e.target.value = '';
                        }
                      }}
                      disabled={reprocessMutation.isPending}
                      className="w-[120px] text-xs bg-surface-elevated text-foreground border border-border rounded-lg px-2 py-1 cursor-pointer focus:ring-1 focus:ring-primary font-medium truncate"
                      title="Reprocess active document with a different OCR engine"
                    >
                      <option value="" disabled>Reprocess...</option>
                      <option value="auto">Auto Consensus</option>
                      <option value="docling">IBM Docling (Deep Layout & Tabular OCR)</option>
                      <option value="paddle">PaddleOCR (Vision)</option>
                      <option value="pymupdf">PyMuPDF (Native)</option>
                      <option value="hybrid">Hybrid Engine</option>
                    </select>

                    <div className="flex items-center gap-0.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setZoomLevel(z => Math.max(70, z - 10))}
                        className="p-1 rounded-lg text-muted-foreground hover:text-foreground"
                        title="Zoom Out"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-mono tabular-nums w-9 text-center">{zoomLevel}%</span>
                      <button
                        type="button"
                        onClick={() => setZoomLevel(z => Math.min(140, z + 10))}
                        className="p-1 rounded-lg text-muted-foreground hover:text-foreground"
                        title="Zoom In"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Document Canvas Display */}
              <div
                ref={docCanvasRef}
                className="relative rounded-xl border border-border bg-[var(--surface-elevated)] p-5 shadow-inner min-h-[540px] max-h-[640px] overflow-y-auto text-left space-y-4 font-mono text-xs select-text"
                style={{ fontSize: `${(zoomLevel / 100) * 11}px` }}
              >
                {previewMode === 'pdf' ? (
                  <div className="space-y-2.5 h-full">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Original Uploaded PDF (Page {activePage})</span>
                      <a
                        href={ocrApi.getDocumentFileUrl(selectedDoc.id, activePage)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open in New Tab</span>
                      </a>
                    </div>
                    <iframe
                      key={`${selectedDoc.id}-${activePage}`}
                      src={ocrApi.getDocumentFileUrl(selectedDoc.id, activePage)}
                      title={selectedDoc.filename}
                      className="w-full h-[540px] rounded-lg border border-border bg-surface"
                    />
                  </div>
                ) : previewMode === 'semantic' && semanticData ? (
                  /* AI SEMANTIC EXTRACTION & MATHEMATICAL RECONCILIATION */
                  <div className="space-y-4 text-xs font-sans">
                    {/* Header stats bar */}
                    <div className="p-3.5 rounded-xl bg-surface/90 border border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/40 flex items-center justify-center text-foreground shrink-0">
                          <Sparkles className="w-4 h-4 text-primary" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-foreground text-xs">Standardized Quotation Schema</span>
                            <span className="font-mono text-xs px-1.5 py-0.2 rounded-md bg-white/[0.06] text-muted-foreground">JSON Schema v1.0</span>
                          </div>
                          <p className="text-muted-foreground text-xs font-mono">
                            Engine: {semanticData.extraction_metadata?.engine_used || selectedDoc.engine || 'Autonomous Consensus'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs px-2 py-0.5 rounded-lg bg-surface-elevated text-foreground border border-border">
                          {Math.round((semanticData.extraction_metadata?.confidence || (selectedDoc.overallConfidence / 100)) * 100)}% Confidence
                        </span>
                        <Badge variant={semanticData.extraction_metadata?.requires_review ? 'warning' : 'success'} size="sm">
                          {semanticData.extraction_metadata?.requires_review ? 'REVIEW REQUIRED' : 'RECONCILED'}
                        </Badge>
                      </div>
                    </div>

                    {/* Review Warnings if any */}
                    {semanticData.extraction_metadata?.review_reasons && semanticData.extraction_metadata.review_reasons.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-1.5">
                        <div className="font-bold flex items-center gap-1.5 text-amber-300">
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>Validation Engine Discrepancies ({semanticData.extraction_metadata.review_reasons.length}):</span>
                        </div>
                        <ul className="list-disc list-inside space-y-1 text-xs text-amber-100/90 font-mono">
                          {semanticData.extraction_metadata.review_reasons.map((r: string, idx: number) => (
                            <li key={idx}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Vendor & Quotation Details Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Vendor Details */}
                      <div className="p-3.5 rounded-xl bg-surface/80 border border-white/[0.08] space-y-2">
                        <span className="text-xs font-bold text-primary uppercase tracking-wider block border-b border-white/[0.06] pb-1 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5" />
                          <span>vendor_details</span>
                        </span>
                        <div className="space-y-1.5 text-xs">
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">Vendor Name:</span>
                            <span className="font-semibold text-foreground text-right break-words">{semanticData.vendor_details?.vendor_name || '—'}</span>
                          </div>
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">GSTIN:</span>
                            <span className="font-mono font-medium text-secondary text-right">{semanticData.vendor_details?.gst_number || '—'}</span>
                          </div>
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">Contact Person:</span>
                            <span className="text-foreground text-right">{semanticData.vendor_details?.contact_details?.contact_person || '—'}</span>
                          </div>
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">Contact Email:</span>
                            <span className="font-mono text-primary text-right">{semanticData.vendor_details?.contact_details?.email || '—'}</span>
                          </div>
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">Contact Phone:</span>
                            <span className="font-mono text-foreground text-right">{semanticData.vendor_details?.contact_details?.phone || '—'}</span>
                          </div>
                        </div>
                      </div>

                      {/* Quotation Details */}
                      <div className="p-3.5 rounded-xl bg-surface/80 border border-white/[0.08] space-y-2">
                        <span className="text-xs font-bold text-secondary uppercase tracking-wider block border-b border-white/[0.06] pb-1 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5" />
                          <span>quotation_details</span>
                        </span>
                        <div className="space-y-1.5 text-xs">
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">Quotation No:</span>
                            <span className="font-mono font-bold text-foreground text-right">{semanticData.quotation_details?.quotation_number || '—'}</span>
                          </div>
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">Date:</span>
                            <span className="font-mono text-foreground text-right">{semanticData.quotation_details?.quotation_date || '—'}</span>
                          </div>
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">Validity:</span>
                            <span className="text-foreground text-right">{semanticData.quotation_details?.validity || '—'}</span>
                          </div>
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">Payment Terms:</span>
                            <span className="font-semibold text-emerald-300 text-right">{semanticData.quotation_details?.payment_terms || '—'}</span>
                          </div>
                          <div className="flex justify-between items-baseline gap-2">
                            <span className="text-muted-foreground shrink-0">Delivery Terms:</span>
                            <span className="text-foreground text-right">{semanticData.quotation_details?.delivery_terms || '—'}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Standardized Items Table with Math Check */}
                    <div className="p-3.5 rounded-xl bg-surface/80 border border-white/[0.08] space-y-2">
                      <div className="flex items-center justify-between border-b border-white/[0.06] pb-1.5">
                        <span className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-primary" />
                          <span>items ({semanticData.items?.length || 0} line items)</span>
                        </span>
                        <span className="text-xs font-mono text-muted-foreground">Formula: Qty × Rate - Disc ≈ Amount</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-surface-elevated text-muted-foreground font-semibold">
                            <tr>
                              <th className="p-1.5">#</th>
                              <th className="p-1.5">Description</th>
                              <th className="p-1.5">Item Code</th>
                              <th className="p-1.5 text-right">Qty</th>
                              <th className="p-1.5">Unit</th>
                              <th className="p-1.5 text-right">Unit Rate</th>
                              <th className="p-1.5 text-right">Line Amount</th>
                              <th className="p-1.5 text-right">Math Check</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.04]">
                            {(semanticData.items || []).map((it: any, idx: number) => {
                              const q = Number(it.quantity || 1);
                              const r = Number(it.unit_rate || 0);
                              const disc = Number(it.discount_amount || 0);
                              const expAmt = Math.round((q * r - disc) * 100) / 100;
                              const actAmt = Math.round(Number(it.line_amount || 0) * 100) / 100;
                              const mathOk = Math.abs(expAmt - actAmt) <= 2.0;

                              return (
                                <tr key={idx} className="hover:bg-white/[0.02]">
                                  <td className="p-1.5 font-mono text-muted-foreground">{it.serial_number || idx + 1}</td>
                                  <td className="p-1.5 font-medium text-foreground max-w-[200px] truncate" title={it.item_description}>
                                    {it.item_description}
                                  </td>
                                  <td className="p-1.5 font-mono text-muted-foreground text-xs">{it.item_code || '—'}</td>
                                  <td className="p-1.5 font-mono text-right text-foreground">{it.quantity || 1}</td>
                                  <td className="p-1.5 text-muted-foreground text-xs">{it.unit || 'Nos'}</td>
                                  <td className="p-1.5 font-mono text-right text-foreground">{formatINR(it.unit_rate || 0)}</td>
                                  <td className="p-1.5 font-mono text-right font-bold text-foreground">{formatINR(it.line_amount || 0)}</td>
                                  <td className="p-1.5 text-right">
                                    {mathOk ? (
                                      <span className="text-emerald-400 font-mono text-xs inline-flex items-center gap-0.5 justify-end">
                                        <Check className="w-3 h-3" /> OK
                                      </span>
                                    ) : (
                                      <span className="text-amber-400 font-mono text-xs inline-flex items-center gap-0.5 justify-end" title={`Calc: ${expAmt}, Printed: ${actAmt}`}>
                                        <AlertTriangle className="w-3 h-3" /> Diff
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Summary Reconciliation Card */}
                    <div className="p-3.5 rounded-xl bg-surface/90 border border-white/[0.08] space-y-2">
                      <div className="flex items-center justify-between border-b border-white/[0.06] pb-1.5">
                        <span className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                          <IndianRupee className="w-3.5 h-3.5 text-emerald-400" />
                          <span>summary & reconciliation</span>
                        </span>
                        <span className="font-mono text-xs text-emerald-400 font-bold">
                          Grand Total: {formatINR(semanticData.summary?.grand_total || 0)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="p-2 rounded-lg bg-surface-elevated/70 border border-white/[0.04]">
                          <span className="text-muted-foreground block text-xs">Subtotal</span>
                          <span className="font-mono font-bold text-foreground">{formatINR(semanticData.summary?.subtotal || 0)}</span>
                        </div>
                        <div className="p-2 rounded-lg bg-surface-elevated/70 border border-white/[0.04]">
                          <span className="text-muted-foreground block text-xs">Total Discount</span>
                          <span className="font-mono text-muted-foreground">{formatINR(semanticData.summary?.total_discount || 0)}</span>
                        </div>
                        <div className="p-2 rounded-lg bg-surface-elevated/70 border border-white/[0.04]">
                          <span className="text-muted-foreground block text-xs">Total GST</span>
                          <span className="font-mono font-semibold text-sky-400">{formatINR(semanticData.summary?.total_gst || 0)}</span>
                        </div>
                        <div className="p-2 rounded-lg bg-surface-elevated/70 border border-white/[0.04]">
                          <span className="text-muted-foreground block text-xs">Grand Total</span>
                          <span className="font-mono font-bold text-emerald-400 text-sm">{formatINR(semanticData.summary?.grand_total || 0)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Collapsible Formatted JSON Payload */}
                    <details className="group border border-white/[0.06] rounded-xl bg-surface-elevated/40 p-3">
                      <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground flex items-center justify-between">
                        <span>Standardized JSON Output Payload (inspection & API integration)</span>
                        <span className="text-xs text-primary group-open:rotate-180 transition-transform motion-reduce:transition-none">▼</span>
                      </summary>
                      <pre className="mt-2.5 p-3 rounded-lg bg-slate-950 font-mono text-xs text-slate-300 overflow-x-auto max-h-[280px]">
                        {JSON.stringify(semanticData, null, 2)}
                      </pre>
                    </details>
                  </div>
                ) : previewMode === 'raw' ? (
                  /* RAW EXTRACTED TEXT STREAM FOR CURRENT PAGE */
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-cyan-400">
                        EXACT EXTRACTED OCR/NATIVE TEXT STREAM — PAGE {activePage}
                      </span>
                      <span>
                        {(selectedDoc.pages?.[activePage - 1]?.text || '').split(/\s+/).filter(Boolean).length} words
                      </span>
                    </div>

                    {highlightedKey && (
                      <div className="flex items-center justify-between p-2 rounded-lg bg-cyan-950/70 border border-cyan-500/40 text-xs text-cyan-200">
                        <div className="flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                          <span>Active Inspector Target: <strong className="text-cyan-300">{highlightedKey}</strong></span>
                        </div>
                        <span className="font-mono text-cyan-300 truncate max-w-[200px]">
                          {editedFields.find(f => f.key === highlightedKey)?.value || (highlightedKey.startsWith('item_') ? 'Scope Line Item' : '')}
                        </span>
                      </div>
                    )}

                    <pre className="whitespace-pre-wrap font-mono text-slate-300 leading-relaxed text-xs bg-slate-950/70 p-3 rounded-lg border border-slate-800/80">
                      {selectedDoc.pages?.[activePage - 1]?.text ||
                        (activePage === 1 ? selectedDoc.rawText : 'No additional text for this page.') ||
                        'No text extracted for this page.'}
                    </pre>
                  </div>
                ) : previewMode === 'markdown' ? (
                  /* DOCLING MARKDOWN & TABLE STRUCTURE */
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
                        <Table className="w-3.5 h-3.5 text-emerald-400" />
                        DOCLING EXTRACTED MARKDOWN & TABLE STRUCTURE
                      </span>
                      <span className="text-muted-foreground font-mono text-xs">
                        Engine: {selectedDoc.engine || 'Docling Engine'}
                      </span>
                    </div>

                    {highlightedKey && (
                      <div className="flex items-center justify-between p-2 rounded-lg bg-cyan-950/70 border border-cyan-500/40 text-xs text-cyan-200">
                        <div className="flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                          <span>Active Inspector Target: <strong className="text-cyan-300">{highlightedKey}</strong></span>
                        </div>
                        <span className="font-mono text-cyan-300 truncate max-w-[200px]">
                          {editedFields.find(f => f.key === highlightedKey)?.value || (highlightedKey.startsWith('item_') ? 'Scope Line Item' : '')}
                        </span>
                      </div>
                    )}

                    {selectedDoc.markdownText ? (
                      <pre className="whitespace-pre-wrap font-mono text-slate-200 leading-relaxed text-xs bg-slate-950/70 p-4 rounded-lg border border-slate-800/80 overflow-x-auto">
                        {selectedDoc.markdownText}
                      </pre>
                    ) : (
                      <div className="p-6 text-left text-xs text-foreground bg-surface rounded-lg border border-border space-y-3">
                        <p>No Docling markdown layout cached for this document.</p>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="text-xs"
                          onClick={() => reprocessMutation.mutate('docling')}
                          isLoading={reprocessMutation.isPending}
                          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                        >
                          Reprocess with IBM Docling
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* HIGH FIDELITY STRUCTURED DOCUMENT PREVIEW WITH BOUNDING BOXES */
                  <div className="space-y-3.5 text-slate-300 leading-relaxed">
                    {/* Header info banner */}
                    <div role="button" tabIndex={0}
                      className={getBoxClass('vendor', 'border-b border-slate-700/60 pb-3 flex justify-between items-start gap-3')}
                      data-field-key="vendor"
                      onClick={() => focusEditorField('vendor')}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-100 uppercase tracking-wide">
                          {selectedDoc.vendor}
                        </div>
                        <div className="text-xs text-cyan-400 font-bold uppercase tracking-wider mt-0.5">
                          {selectedDoc.documentType || (selectedDoc.filename.toUpperCase().includes('PO') ? 'PURCHASE ORDER' : 'COMMERCIAL QUOTATION')}
                        </div>
                        {selectedDoc.buyer && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('buyer', 'text-xs text-muted-foreground mt-1 inline-block p-0.5 rounded-lg break-words')}
                            data-field-key="buyer"
                            onClick={(e) => { e.stopPropagation(); focusEditorField('buyer'); }}
                          >
                            Buyer: <span className="text-slate-200">{selectedDoc.buyer}</span>
                          </div>
                        )}
                      </div>
                      <div className="text-right text-xs text-muted-foreground shrink-0">
                        <div className="whitespace-nowrap">PAGE {activePage} OF {selectedDoc.pageCount}</div>
                        <div className="text-emerald-400 font-bold flex items-center justify-end gap-1 mt-0.5 whitespace-nowrap">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" /> VERIFIED TEXT STREAM
                        </div>
                        {showBoundingBoxes && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded-lg text-xs font-mono uppercase tracking-wider bg-cyan-950/90 text-cyan-300 border border-cyan-500/40 whitespace-nowrap">
                            OCR HEADER 98%
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Metadata summary grid */}
                    <div className="grid grid-cols-2 gap-2">
                      <div role="button" tabIndex={0}
                        className={getBoxClass('quoteRef', 'p-2 rounded-lg bg-slate-900/90 border border-slate-800 min-w-0')}
                        data-field-key="quoteRef"
                        onClick={() => focusEditorField('quoteRef')}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-slate-500 block text-xs uppercase tracking-wider font-semibold truncate">
                            {selectedDoc.documentType === 'Purchase Order' ? 'PO Ref No:' : 'Quote Ref No:'}
                          </span>
                          {showBoundingBoxes && (
                            <span className="text-xs font-mono text-cyan-400 bg-cyan-950/90 px-1.5 py-0.5 rounded-lg border border-cyan-500/30 shrink-0 whitespace-nowrap">
                              CONF 99%
                            </span>
                          )}
                        </div>
                        <span className="text-cyan-400 font-bold text-xs bg-cyan-950/40 px-1.5 py-0.5 rounded-lg inline-block mt-1 break-all">
                          {selectedDoc.quoteRef}
                        </span>
                      </div>
                      <div role="button" tabIndex={0}
                        className={getBoxClass('quoteDate', 'p-2 rounded-lg bg-slate-900/90 border border-slate-800 min-w-0')}
                        data-field-key="quoteDate"
                        onClick={() => focusEditorField('quoteDate')}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-slate-500 block text-xs uppercase tracking-wider font-semibold truncate">Document Date:</span>
                          {showBoundingBoxes && (
                            <span className="text-xs font-mono text-cyan-400 bg-cyan-950/90 px-1.5 py-0.5 rounded-lg border border-cyan-500/30 shrink-0 whitespace-nowrap">
                              CONF 97%
                            </span>
                          )}
                        </div>
                        <span className="text-slate-200 text-xs font-bold block mt-1">{selectedDoc.quoteDate}</span>
                      </div>
                    </div>

                    {/* SO No. & PO No. Quick Intelligence Preview */}
                    {(selectedDoc.soNumber || selectedDoc.poNumber || editedFields.some(f => ['so_number', 'po_number'].includes(f.key))) && (
                      <div className="grid grid-cols-2 gap-2">
                        <div role="button" tabIndex={0}
                          className={getBoxClass('so_number', 'p-2 rounded-lg bg-amber-950/30 border border-amber-500/40 cursor-pointer')}
                          data-field-key="so_number"
                          onClick={() => focusEditorField('so_number')}
                        >
                          <span className="text-amber-400 block text-xs uppercase tracking-wider font-bold flex items-center gap-1">
                            <Package className="w-3 h-3 text-amber-400" />
                            <span>Sales Order (SO No.)</span>
                          </span>
                          <span className="text-amber-200 font-mono font-bold text-xs block mt-0.5">
                            {selectedDoc.soNumber || editedFields.find(f => f.key === 'so_number')?.value || '—'}
                          </span>
                        </div>

                        <div role="button" tabIndex={0}
                          className={getBoxClass('po_number', 'p-2 rounded-lg bg-sky-950/30 border border-sky-500/40 cursor-pointer')}
                          data-field-key="po_number"
                          onClick={() => focusEditorField('po_number')}
                        >
                          <span className="text-sky-400 block text-xs uppercase tracking-wider font-bold flex items-center gap-1">
                            <FileCheck className="w-3 h-3 text-sky-400" />
                            <span>Purchase Order (PO No.)</span>
                          </span>
                          <span className="text-sky-200 font-mono font-bold text-xs block mt-0.5">
                            {selectedDoc.poNumber || editedFields.find(f => f.key === 'po_number')?.value || '—'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Vendor and Buyer GST / Contact Details if extracted */}
                    {editedFields.some(f => ['supplier_gstin', 'contact_person', 'contact_email', 'delivery_date'].includes(f.key)) && (
                      <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/80 grid grid-cols-2 gap-2 text-xs">
                        {editedFields.find(f => f.key === 'supplier_gstin')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('supplier_gstin', 'p-1 rounded-lg')}
                            data-field-key="supplier_gstin"
                            onClick={() => focusEditorField('supplier_gstin')}
                          >
                            <span className="text-slate-500 block text-xs uppercase tracking-wider">Vendor GSTIN:</span>
                            <span className="text-slate-200 font-mono font-medium">
                              {editedFields.find(f => f.key === 'supplier_gstin')?.value}
                            </span>
                          </div>
                        )}
                        {editedFields.find(f => f.key === 'delivery_date')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('delivery_date', 'p-1 rounded-lg')}
                            data-field-key="delivery_date"
                            onClick={() => focusEditorField('delivery_date')}
                          >
                            <span className="text-slate-500 block text-xs uppercase tracking-wider">Delivery Date:</span>
                            <span className="text-slate-200">
                              {editedFields.find(f => f.key === 'delivery_date')?.value}
                            </span>
                          </div>
                        )}
                        {editedFields.find(f => f.key === 'contact_person')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('contact_person', 'p-1 rounded-lg')}
                            data-field-key="contact_person"
                            onClick={() => focusEditorField('contact_person')}
                          >
                            <span className="text-slate-500 block text-xs uppercase tracking-wider">Contact:</span>
                            <span className="text-slate-200">
                              {editedFields.find(f => f.key === 'contact_person')?.value}
                            </span>
                          </div>
                        )}
                        {editedFields.find(f => f.key === 'contact_email')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('contact_email', 'p-1 rounded-lg')}
                            data-field-key="contact_email"
                            onClick={() => focusEditorField('contact_email')}
                          >
                            <span className="text-slate-500 block text-xs uppercase tracking-wider">Contact Email:</span>
                            <span className="text-slate-200 truncate block">
                              {editedFields.find(f => f.key === 'contact_email')?.value}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Extracted Line Items Scope */}
                    <div className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 space-y-2.5">
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground text-xs uppercase tracking-wider font-bold tracking-wider">
                          Scope & Line Items ({editedLineItems.length})
                        </span>
                        <span className="text-xs text-emerald-400 font-semibold font-mono">
                          Currency: INR
                        </span>
                      </div>

                      {editedLineItems.map((item, idx) => (
                        <div role="button" tabIndex={0}
                          key={idx}
                          className={getBoxClass(`item_${idx}`, 'p-2.5 rounded-lg bg-slate-950/80 border border-slate-800/90 space-y-1.5')}
                          data-field-key={`item_${idx}`}
                          onClick={() => focusEditorField(`item_${idx}`)}
                        >
                          <div className="flex justify-between items-start gap-2 font-bold text-slate-100">
                            <span className="leading-snug">{item['Instrument Type']}</span>
                            <div className="flex items-center gap-1.5">
                              {showBoundingBoxes && (
                                <span className="text-xs font-mono text-cyan-400 bg-cyan-950/90 px-1 py-0.2 rounded-lg border border-cyan-500/30">
                                  BOX #{idx + 1}
                                </span>
                              )}
                              <span className="text-primary whitespace-nowrap text-xs font-mono font-bold">
                                {formatINR(item['Total Price'] || (item['Price INR'] * item.Qty))}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground font-mono">
                            {item.Make && <span>Make: <strong className="text-slate-200">{item.Make}</strong></span>}
                            {item.Model && <span>Model: <strong className="text-cyan-300">{item.Model}</strong></span>}
                            <span>Qty: <strong className="text-emerald-400">{item.Qty}</strong></span>
                            <span>Rate: <strong className="text-slate-200">{formatINR(item['Price INR'])}</strong></span>
                          </div>

                          {item.Technology && (
                            <div className="text-xs text-foreground bg-surface p-1.5 rounded-lg border border-border leading-tight">
                              {item.Technology}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Financial Summary */}
                    {editedFields.some(f => ['total_price', 'taxable_amount', 'tax_amount'].includes(f.key)) && (
                      <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 space-y-1 text-xs">
                        {editedFields.find(f => f.key === 'taxable_amount')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('taxable_amount', 'flex justify-between text-muted-foreground p-0.5 rounded-lg')}
                            data-field-key="taxable_amount"
                            onClick={() => focusEditorField('taxable_amount')}
                          >
                            <span>Basic / Taxable Amount:</span>
                            <span className="font-mono text-slate-200 font-medium">
                              {formatINR(Number(editedFields.find(f => f.key === 'taxable_amount')?.value || 0))}
                            </span>
                          </div>
                        )}
                        {editedFields.find(f => f.key === 'tax_amount')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('tax_amount', 'flex justify-between text-muted-foreground p-0.5 rounded-lg')}
                            data-field-key="tax_amount"
                            onClick={() => focusEditorField('tax_amount')}
                          >
                            <span>Tax / GST Amount:</span>
                            <span className="font-mono text-slate-200 font-medium">
                              {formatINR(Number(editedFields.find(f => f.key === 'tax_amount')?.value || 0))}
                            </span>
                          </div>
                        )}
                        {editedFields.find(f => f.key === 'total_price')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('total_price', 'flex justify-between text-xs font-bold text-slate-100 border-t border-slate-800 pt-1 mt-1 p-0.5 rounded-lg')}
                            data-field-key="total_price"
                            onClick={() => focusEditorField('total_price')}
                          >
                            <span className="text-cyan-400">Gross / Total Amount:</span>
                            <span className="font-mono text-primary font-bold">
                              {formatINR(Number(editedFields.find(f => f.key === 'total_price')?.value || 0))}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Commercial Terms & Conditions */}
                    {editedFields.some(f => ['payment_terms', 'warranty', 'delivery_terms'].includes(f.key)) && (
                      <div className="p-2 rounded-lg bg-amber-950/20 border border-amber-900/40 text-amber-200/90 text-xs space-y-1">
                        {editedFields.find(f => f.key === 'payment_terms')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('payment_terms', 'p-0.5 rounded-lg')}
                            data-field-key="payment_terms"
                            onClick={() => focusEditorField('payment_terms')}
                          >
                            <strong>Payment Terms:</strong> {editedFields.find(f => f.key === 'payment_terms')?.value}
                          </div>
                        )}
                        {editedFields.find(f => f.key === 'delivery_terms')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('delivery_terms', 'p-0.5 rounded-lg')}
                            data-field-key="delivery_terms"
                            onClick={() => focusEditorField('delivery_terms')}
                          >
                            <strong>Delivery Terms:</strong> {editedFields.find(f => f.key === 'delivery_terms')?.value}
                          </div>
                        )}
                        {editedFields.find(f => f.key === 'warranty')?.value && (
                          <div role="button" tabIndex={0}
                            className={getBoxClass('warranty', 'p-0.5 rounded-lg')}
                            data-field-key="warranty"
                            onClick={() => focusEditorField('warranty')}
                          >
                            <strong>Warranty:</strong> {editedFields.find(f => f.key === 'warranty')?.value}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* PDF Page Navigator Footer */}
                <div className="sticky bottom-0 left-0 right-0 mt-4 flex items-center justify-between p-2 rounded-lg bg-slate-900/95 border border-slate-800 text-xs ">
                  <button
                    onClick={() => setActivePage(p => Math.max(1, p - 1))}
                    disabled={activePage <= 1}
                    className="p-1 text-muted-foreground hover:text-white disabled:opacity-30 flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" /> Prev Page
                  </button>
                  <span className="text-xs text-slate-300 font-mono">
                    Page {activePage} of {selectedDoc.pageCount}
                  </span>
                  <button
                    onClick={() => setActivePage(p => Math.min(selectedDoc.pageCount, p + 1))}
                    disabled={activePage >= selectedDoc.pageCount}
                    className="p-1 text-muted-foreground hover:text-white disabled:opacity-30 flex items-center gap-1"
                  >
                    Next Page <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </Card>
          </div>

          {/* Resizable Split-Pane Divider (Desktop) */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize preview and editor panels"
            tabIndex={0}
            onMouseDown={handleStartSplitResize}
            onKeyDown={e => {
              if (e.key === 'ArrowLeft') setSplitPercent(p => Math.max(28, p - 2));
              if (e.key === 'ArrowRight') setSplitPercent(p => Math.min(65, p + 2));
            }}
            className="hidden lg:flex items-center justify-center w-3 self-stretch cursor-col-resize group shrink-0 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
            title="Drag to resize preview and editor panels"
          >
            <div className="w-0.5 h-16 rounded-full bg-white/[0.12] group-hover:bg-primary transition-colors motion-reduce:transition-none" />
          </div>

          {/* Right Panel: Editable Extracted Fields & Line Items */}
          <div ref={editorPanelRef} className="w-full lg:flex-1 min-w-0 space-y-5 lg:pl-2">
            {/* Review Status & Actions Bar */}
            <div className="p-4 rounded-xl bg-surface-elevated border border-border flex flex-wrap items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-2.5 flex-wrap">
                <Badge
                  variant={
                    selectedDoc.status === 'approved'
                      ? 'success'
                      : selectedDoc.status === 'needs_review'
                      ? 'warning'
                      : 'neutral'
                  }
                  size="md"
                >
                  Status: {selectedDoc.status.replace('_', ' ').toUpperCase()}
                </Badge>
                <span className="text-xs text-muted-foreground font-mono tabular-nums">
                  OCR Score: <strong>{selectedDoc.overallConfidence}%</strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (!hasEditPerm) {
                      toastError('Access Denied', 'Modify permissions required to update document fields.');
                      return;
                    }
                    saveDraftMutation.mutate();
                  }}
                  disabled={!hasEditPerm}
                  isLoading={saveDraftMutation.isPending}
                  title={!hasEditPerm ? 'Modify permission required' : undefined}
                >
                  Save Draft
                </Button>

                {selectedDoc.status === 'approved' ? (
                  <>
                    <NavLink to={`/search?q=${encodeURIComponent(selectedDoc.quoteRef || '')}`}>
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<ExternalLink className="w-4 h-4" />}
                        title="View this approved quotation in the Quotation Search database"
                      >
                        View in Search
                      </Button>
                    </NavLink>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<FileCheck className="w-4 h-4" />}
                      onClick={() => {
                        if (!hasEditPerm) {
                          toastError('Access Denied', 'Modify permissions required to re-publish documents.');
                          return;
                        }
                        approveMutation.mutate();
                      }}
                      disabled={!hasEditPerm}
                      isLoading={approveMutation.isPending}
                      title="Re-commit or refresh this quotation in central database"
                    >
                      Re-publish to Database
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        if (!hasEditPerm) {
                          toastError('Access Denied', 'Modify permissions required to reject documents.');
                          return;
                        }
                        setIsRejectModalOpen(true);
                      }}
                      disabled={!hasEditPerm}
                      title={!hasEditPerm ? 'Modify permission required' : undefined}
                    >
                      Reject
                    </Button>
                    <Button
                      variant={selectedDoc.isDuplicate ? "secondary" : "primary"}
                      size="sm"
                      leftIcon={<FileCheck className="w-4 h-4" />}
                      onClick={() => {
                        if (!hasEditPerm) {
                          toastError('Access Denied', 'Modify permissions required to approve and publish documents.');
                          return;
                        }
                        approveMutation.mutate();
                      }}
                      disabled={!hasEditPerm}
                      isLoading={approveMutation.isPending}
                      title={
                        !hasEditPerm
                          ? 'Modify permission required'
                          : selectedDoc.isDuplicate
                          ? 'Update existing quotation without creating duplicate line items'
                          : 'Publish quotation into repository'
                      }
                    >
                      {selectedDoc.isDuplicate ? 'Update Existing Quote' : 'Approve & Publish'}
                    </Button>
                  </>
                )}

                {hasDeletePerm && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 p-2"
                    onClick={() => setIsDeleteDocModalOpen(true)}
                    title="Delete this uploaded document"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>

            {/* AI Semantic Review Advisory Banner */}
            {selectedDoc && (selectedDoc.requiresReview || (semanticData?.extraction_metadata?.review_reasons && semanticData.extraction_metadata.review_reasons.length > 0)) && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-2.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-amber-400 font-bold uppercase tracking-wider">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>AI Semantic Review Required</span>
                  </div>
                  <Badge variant="warning" size="sm">
                    {Math.round((semanticData?.extraction_metadata?.confidence || (selectedDoc.overallConfidence / 100)) * 100)}% Calibrated Confidence
                  </Badge>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  The AI Semantic Extractor flagged mathematical variances or ambiguous fields that require human verification before final database commitment:
                </p>
                <ul className="list-disc list-inside space-y-1 text-amber-200/90 font-mono text-xs">
                  {(semanticData?.extraction_metadata?.review_reasons || selectedDoc.reviewReasons || ['Discrepancy detected during mathematical reconciliation']).map((reason: string, idx: number) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
                <div className="pt-2 flex items-center justify-between border-t border-amber-500/20 text-xs">
                  <span className="text-muted-foreground">Confidence Threshold: 85%</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-amber-300 hover:text-amber-200 text-xs py-1 h-auto"
                    onClick={() => setPreviewMode('semantic')}
                    leftIcon={<Sparkles className="w-3.5 h-3.5 text-amber-400" />}
                  >
                    Review in AI Semantic View
                  </Button>
                </div>
              </div>
            )}

            {/* Extracted Document Commercial Fields */}
            <Card variant="glass">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>Extracted Document Attributes ({editedFields.length})</CardTitle>
                  <CardDescription>
                    Verify, modify, add, or remove commercial quotation metadata.
                  </CardDescription>
                </div>
                {hasEditPerm && (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setIsAddFieldModalOpen(true)}
                  >
                    Add Field
                  </Button>
                )}
              </CardHeader>

              <div className="space-y-3.5 mt-2">
                {editedFields.map(field => {
                  const isHighConfidence = field.confidence >= 90;
                  const isMedConfidence = field.confidence >= 75 && field.confidence < 90;
                  const isChanged = field.value !== field.originalValue;

                  return (
                    <div
                      key={field.key}
                      data-editor-key={field.key}
                      onMouseEnter={() => setHighlightedKey(field.key)}
                      onMouseLeave={() => setHighlightedKey(null)}
                      className={cn(
                        "p-3.5 rounded-xl bg-surface border transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary duration-200 space-y-2",
                        highlightedKey === field.key
                          ? "ring-2 ring-cyan-400 bg-cyan-950/30 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]"
                          : "border-border hover:border-primary/40"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-foreground">{field.label}</span>
                          <span
                            className={`text-xs font-mono px-2 py-0.5 rounded-lg ${
                              isHighConfidence
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : isMedConfidence
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-rose-500/15 text-rose-400'
                            }`}
                          >
                            {field.confidence}% OCR
                          </span>
                          <button
                            type="button"
                            onClick={() => focusDocumentSection(field.key)}
                            className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-cyan-950/60 border border-cyan-500/30 hover:border-cyan-400 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                            title="Highlight and focus bounding box in visual document preview"
                          >
                            <Crosshair className="w-3 h-3 text-cyan-400" />
                            <span>Locate Box</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2 text-xs">
                          {isChanged && (
                            <button
                              onClick={() => handleRestoreField(field.key)}
                              className="text-xs text-primary hover:underline flex items-center gap-1"
                              title="Restore original extracted value"
                            >
                              <RotateCcw className="w-3 h-3" /> Restore
                            </button>
                          )}
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input type="checkbox" aria-label="Verify field"
                              checked={field.verified}
                              onChange={() => handleToggleVerified(field.key)}
                              className="rounded-lg border-border text-primary cursor-pointer"
                            />
                            <span className="text-xs text-muted-foreground">Verified</span>
                          </label>

                          <button
                            type="button"
                            onClick={() => setFeedbackModalField({
                              fieldName: field.key,
                              originalVal: field.originalValue,
                              currentVal: field.value,
                            })}
                            className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-violet-950/40 border border-violet-500/30 hover:border-violet-400 transition-colors motion-reduce:transition-none cursor-pointer"
                            title="Log human correction to extraction feedback dataset for continuous evaluation"
                          >
                            <Sparkles className="w-3 h-3 text-violet-400" />
                            <span>Feedback</span>
                          </button>

                          {hasEditPerm && (
                            <button
                              type="button"
                              onClick={() => handleDeleteField(field.key)}
                              className="p-1 rounded-lg text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ml-1"
                              title="Delete this attribute"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <Input aria-label="Extracted field value" value={field.value}
                        onChange={e => handleFieldChange(field.key, e.target.value)}
                        className="text-xs py-1.5"
                      />
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Extracted Line Items Grid */}
            <Card variant="glass">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>Extracted Line Items ({editedLineItems.length})</CardTitle>
                  <CardDescription>
                    All fields below are fully editable and will be committed to the quotation repository upon approval.
                  </CardDescription>
                </div>
                {hasEditPerm && (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={handleAddLineItem}
                  >
                    Add Line Item
                  </Button>
                )}
              </CardHeader>

              <div className="space-y-4 mt-2">
                {editedLineItems.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    data-editor-key={`item_${idx}`}
                    onMouseEnter={() => setHighlightedKey(`item_${idx}`)}
                    onMouseLeave={() => setHighlightedKey(null)}
                    className={cn(
                      "p-4 rounded-xl bg-surface border space-y-3 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary duration-200",
                      highlightedKey === `item_${idx}`
                        ? "ring-2 ring-cyan-400 bg-cyan-950/30 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]"
                        : "border-border hover:border-primary/30"
                    )}
                  >
                    {/* Item Card Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-xs text-foreground flex flex-wrap items-center gap-2 min-w-0 flex-1">
                        <span className="whitespace-nowrap">Line #{idx + 1}:</span>
                        <button
                          type="button"
                          onClick={() => focusDocumentSection(`item_${idx}`)}
                          className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-950/60 border border-cyan-500/30 hover:border-cyan-400 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer whitespace-nowrap shrink-0"
                          title="Highlight and focus this line item in document preview"
                        >
                          <Crosshair className="w-3 h-3 text-cyan-400 shrink-0" />
                          <span>Locate Box</span>
                        </button>
                        <input aria-label="Import input field" type="text"
                          value={item['Instrument Type']}
                          onChange={e => handleUpdateLineItem(idx, { 'Instrument Type': e.target.value })}
                          placeholder="Instrument Type"
                          className="bg-surface-elevated border border-border rounded-lg px-2 py-0.5 text-xs text-foreground font-semibold min-w-[140px] max-w-[200px]"
                        />
                        <input aria-label="Import input field" type="text"
                          value={item.Make || ''}
                          onChange={e => handleUpdateLineItem(idx, { Make: e.target.value })}
                          placeholder="Manufacturer / Make"
                          className="bg-surface-elevated border border-border rounded-lg px-2 py-0.5 text-xs text-primary font-medium min-w-[120px] max-w-[160px]"
                        />
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="font-mono font-bold text-foreground text-sm tabular-nums whitespace-nowrap">
                          {formatINR(item['Price INR'] * (item.Qty || 1))}
                        </div>
                        {hasEditPerm && (
                          <button
                            type="button"
                            onClick={() => handleDeleteLineItem(idx)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                            title="Delete this line item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* All Fields Editable Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="sm:col-span-2">
                        <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Model / Part No.</span>
                        <input aria-label="Import input field" type="text"
                          value={item.Model || ''}
                          onChange={e => handleUpdateLineItem(idx, { Model: e.target.value })}
                          placeholder="Model number"
                          className="w-full bg-surface-elevated border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-mono"
                        />
                      </div>

                      <div>
                        <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Nominal Size</span>
                        <input aria-label="Import input field" type="text"
                          value={item.Size || ''}
                          onChange={e => handleUpdateLineItem(idx, { Size: e.target.value })}
                          placeholder="e.g. 2 Inch (DN 50)"
                          className="w-full bg-surface-elevated border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground"
                        />
                      </div>

                      <div>
                        <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Process Range</span>
                        <input aria-label="Import input field" type="text"
                          value={item.Range || ''}
                          onChange={e => handleUpdateLineItem(idx, { Range: e.target.value })}
                          placeholder="e.g. 0-50,000 kg/h"
                          className="w-full bg-surface-elevated border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground"
                        />
                      </div>

                      <div>
                        <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Protocol / Output</span>
                        <input aria-label="Import input field" type="text"
                          value={item.Protocol || ''}
                          onChange={e => handleUpdateLineItem(idx, { Protocol: e.target.value })}
                          placeholder="e.g. HART, 4-20mA"
                          className="w-full bg-surface-elevated border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-mono"
                        />
                      </div>

                      <div>
                        <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Ex Approval</span>
                        <input aria-label="Import input field" type="text"
                          value={item['Ex Approval'] || ''}
                          onChange={e => handleUpdateLineItem(idx, { 'Ex Approval': e.target.value })}
                          placeholder="e.g. ATEX II 1/2G"
                          className="w-full bg-surface-elevated border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground"
                        />
                      </div>

                      <div>
                        <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Quantity (Qty)</span>
                        <input aria-label="Import input field" type="number"
                          min="1"
                          value={item.Qty || 1}
                          onChange={e => handleUpdateLineItem(idx, { Qty: Number(e.target.value) || 1 })}
                          className="w-full bg-surface-elevated border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-mono font-bold"
                        />
                      </div>

                      <div>
                        <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Unit Price (INR)</span>
                        <input aria-label="Import input field" type="number"
                          step="any"
                          value={item['Price INR']}
                          onChange={e => handleUpdateLineItem(idx, { 'Price INR': Number(e.target.value) || 0 })}
                          className="w-full bg-surface-elevated border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-mono font-bold text-primary"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
        </div>
      ) : (
        <Card variant="glass" className="py-16 text-left px-6 text-muted-foreground">
          <p className="text-base font-semibold text-foreground">No documents in review queue</p>
          <p className="text-xs text-muted-foreground mt-1">Upload a PDF quotation above to initiate the OCR pipeline.</p>
        </Card>
      )}

      {/* Reject Modal */}
      <Modal
        isOpen={isRejectModalOpen}
        onClose={() => setIsRejectModalOpen(false)}
        maxWidth="md"
        title="Reject Document"
        description="Provide a justification for rejecting this vendor quotation."
      >
        <div className="space-y-4 text-left">
          <Input aria-label="Extracted field value" label="Rejection Reason"
            placeholder="e.g., Unclear scan quality, missing commercial price table, obsolete revision..."
            value={rejectionReason}
            onChange={e => setRejectionReason(e.target.value)}
            required
            autoFocus
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setIsRejectModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => rejectMutation.mutate(rejectionReason)}
              isLoading={rejectMutation.isPending}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add Custom Field Modal */}
      <Modal
        isOpen={isAddFieldModalOpen}
        onClose={() => setIsAddFieldModalOpen(false)}
        maxWidth="md"
        title="Add Custom Document Attribute"
        description="Define a new commercial or technical attribute extracted from this quotation."
      >
        <form onSubmit={handleAddCustomField} className="space-y-4 text-left">
          <Input aria-label="Extracted field value" label="Attribute Label"
            placeholder="e.g. Delivery Period, Warranty, Payment Terms"
            value={newFieldLabel}
            onChange={e => {
              setNewFieldLabel(e.target.value);
              if (!newFieldKey) {
                setNewFieldKey(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
              }
            }}
            required
            autoFocus
          />
          <Input aria-label="Extracted field value" label="Attribute Key (internal)"
            placeholder="e.g. delivery_period, warranty"
            value={newFieldKey}
            onChange={e => setNewFieldKey(e.target.value)}
            required
          />
          <Input aria-label="Extracted field value" label="Attribute Value"
            placeholder="e.g. 4-6 Weeks EX-WORKS"
            value={newFieldValue}
            onChange={e => setNewFieldValue(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsAddFieldModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />}>
              Add Attribute
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Single Document Modal */}
      <Modal
        isOpen={isDeleteDocModalOpen}
        onClose={() => setIsDeleteDocModalOpen(false)}
        maxWidth="md"
        title="Delete Uploaded Document"
        description="Are you sure you want to delete this document from the review queue?"
      >
        <div className="space-y-4 text-left">
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
            Document: <strong>{selectedDoc?.filename}</strong> ({selectedDoc?.vendor})
          </div>
          <p className="text-xs text-muted-foreground">
            This will permanently remove this OCR document, its candidate extracted attributes, and its draft line items.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsDeleteDocModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={deleteDocMutation.isPending}
              onClick={() => selectedDoc && deleteDocMutation.mutate(selectedDoc.id)}
              leftIcon={<Trash2 className="w-4 h-4" />}
            >
              Confirm Delete
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete All Documents Modal */}
      <Modal
        isOpen={isDeleteAllDocsModalOpen}
        onClose={() => setIsDeleteAllDocsModalOpen(false)}
        maxWidth="md"
        title="Delete All Uploaded Documents"
        description="Purge all uploaded quotation documents from the review queue."
      >
        <div className="space-y-4 text-left">
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
            Are you sure you want to delete all <strong>{documents.length}</strong> uploaded documents in the review queue? This cannot be undone.
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsDeleteAllDocsModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={deleteAllDocsMutation.isPending}
              onClick={() => deleteAllDocsMutation.mutate()}
              leftIcon={<Trash2 className="w-4 h-4" />}
            >
              Delete All Documents
            </Button>
          </div>
        </div>
      </Modal>

      {/* Direct Excel & CSV Import Modal */}
      <ExcelImportModal
        isOpen={isExcelImportModalOpen}
        onClose={() => setIsExcelImportModalOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['ocr-documents'] });
          queryClient.invalidateQueries({ queryKey: ['quotations-data'] });
        }}
      />

      {/* Human Verification Extraction Feedback Modal */}
      <Modal
        isOpen={Boolean(feedbackModalField)}
        onClose={() => setFeedbackModalField(null)}
        maxWidth="md"
        title="Extraction Feedback & Model Learning"
        description="Record human verification correction to evaluate and refine extraction accuracy."
      >
        {feedbackModalField && (
          <div className="space-y-4 text-left text-xs">
            <div className="p-3 rounded-lg bg-surface-elevated/70 border border-white/[0.08] space-y-2">
              <div className="flex justify-between items-baseline">
                <span className="text-muted-foreground font-semibold">Field Name:</span>
                <span className="font-mono text-primary font-bold">{feedbackModalField.fieldName}</span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-muted-foreground">Original OCR Value:</span>
                <span className="font-mono text-muted-foreground truncate max-w-[200px]" title={feedbackModalField.originalVal}>
                  {feedbackModalField.originalVal || '—'}
                </span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-muted-foreground">Verified Corrected Value:</span>
                <span className="font-mono text-emerald-400 font-bold truncate max-w-[200px]" title={feedbackModalField.currentVal}>
                  {feedbackModalField.currentVal || '—'}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Correction Justification / Review Reason
              </label>
              <Input
                aria-label="Feedback reason"
                value={feedbackReason}
                onChange={e => setFeedbackReason(e.target.value)}
                placeholder="e.g. Corrected vendor name / ambiguous column / wrong email"
                className="text-xs py-1.5"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setFeedbackModalField(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
                isLoading={feedbackMutation.isPending}
                onClick={() =>
                  feedbackMutation.mutate({
                    fieldName: feedbackModalField.fieldName,
                    originalVal: feedbackModalField.originalVal,
                    correctedVal: feedbackModalField.currentVal,
                    reason: feedbackReason,
                  })
                }
              >
                Log Feedback Record
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
export default DocumentImport;
