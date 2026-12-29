// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState, useRef } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { useToast } from '../../context/ToastContext';
import { quotationsApi } from '../../api/endpoints';
import { formatINR } from '../../lib/utils';
import {
  FileSpreadsheet,
  UploadCloud,
  FileDown,
  CheckCircle2,
  RefreshCw,
  Layers,
  Trash2,
  Table,
} from 'lucide-react';

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

interface PreviewData {
  filename: string;
  sheet_names: string[];
  total_rows: number;
  unique_vendors_count: number;
  sample_records: Array<{
    'Quote Ref': string;
    'Quote Date': string;
    'Vendor / Make': string;
    'Instrument Type': string;
    'Model': string;
    'Unit Price INR': number;
    'Qty': number;
    'Total Price INR': number;
    'Tag No'?: string;
    'Lead Time'?: string;
  }>;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [isPreviewing, setIsPreviewing] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [previewData, setPreviewData] = useState<PreviewData | null>(null);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');

  const handleReset = () => {
    setSelectedFile(null);
    setPreviewData(null);
    setIsPreviewing(false);
    setIsImporting(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const processFile = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['xlsx', 'xls', 'csv'].includes(ext)) {
      toastError('Invalid File Format', 'Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.');
      return;
    }

    setSelectedFile(file);
    setIsPreviewing(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await quotationsApi.previewExcel(formData);
      setPreviewData(res as PreviewData);
      toastInfo('File Analyzed', `Found ${res.total_rows} quotation rows across ${res.unique_vendors_count} vendors.`);
    } catch (err: any) {
      toastError('Spreadsheet Parsing Failed', err.message || 'Could not parse spreadsheet structure.');
      setSelectedFile(null);
      setPreviewData(null);
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDownloadTemplate = () => {
    window.open(quotationsApi.downloadImportTemplateUrl(), '_blank');
    toastInfo('Template Download', 'Downloading standard quotation Excel import template...');
  };

  const handleExecuteImport = async () => {
    if (!selectedFile) return;

    setIsImporting(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('mode', importMode);

      const res = await quotationsApi.importExcel(formData, importMode);
      toastSuccess('Import Successful', res.message || `Imported ${res.total_line_items} line items.`);
      handleClose();
      if (onSuccess) {
        onSuccess();
      }
    } catch (err: any) {
      toastError('Import Failed', err.message || 'Failed to import quotation records.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Direct Excel & CSV Data Import"
      description="Ingest quotation line items, technical specifications, and vendor prices directly from Excel (.xlsx/.xls) or CSV spreadsheets."
      maxWidth="4xl"
    >
      <div className="space-y-5 text-left pt-2">
        {/* Top Helper Bar: Download Template */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-elevated/80 border border-border">
          <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
            <div className="w-8 h-8 rounded-lg bg-success/15 text-success flex justify-center items-center shrink-0 border border-success/20">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <p className="font-semibold text-foreground">Standardized Import Template</p>
              <p className="text-xs text-muted-foreground">
                Download the official pre-formatted Excel template with industrial sample records and column guidelines.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleDownloadTemplate}
            leftIcon={<FileDown className="w-3.5 h-3.5 text-success" />}
            className="shrink-0 text-xs border-success/30 hover:bg-success/10 text-success"
          >
            Download Template (.xlsx)
          </Button>
        </div>

        {/* Upload Dropzone */}
        {!selectedFile ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary duration-200 ${isDragOver
              ? 'border-primary bg-primary/10 shadow-lg shadow-primary/10 scale-[0.99]'
              : 'border-border/80 hover:border-primary/50 hover:bg-surface-elevated/40'
              }`}
          >
            <input aria-label="Input field" ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="w-14 h-14 rounded-xl bg-success/15 border border-success/30 flex justify-center items-center mb-4 text-success">
              <UploadCloud className="w-7 h-7" />
            </div>
            <h4 className="text-sm font-bold text-foreground">
              Drag & Drop your Quotation Excel or CSV file here
            </h4>
            <p className="text-xs text-muted-foreground mt-1 max-w-md">
              Supports Microsoft Excel (.xlsx, .xls) and Comma-Separated Values (.csv). Automatic header matching will map columns like Quote Ref, Vendor, Price, Model, and Specs.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-elevated border border-border text-xs text-foreground font-medium">
              <FileSpreadsheet className="w-3.5 h-3.5 text-success" />
              Browse Spreadsheet Files
            </div>
          </div>
        ) : (
          /* File Preview & Confirmation Stage */
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-surface-elevated border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-success/15 text-success flex justify-center items-center shrink-0 border border-success/30 shadow-sm">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-foreground truncate max-w-[280px] sm:max-w-[400px]">
                      {selectedFile.name}
                    </span>
                    <Badge variant="outline" className="text-xs bg-success/10 text-success border-success/30">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                    {isPreviewing ? (
                      <span className="flex items-center gap-1.5 text-primary">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        Analyzing spreadsheet structure...
                      </span>
                    ) : previewData ? (
                      <span>
                        Detected <strong>{previewData.total_rows}</strong> rows across{' '}
                        <strong>{previewData.unique_vendors_count}</strong> vendors
                        {previewData.sheet_names?.length > 1 && (
                          <span className="ml-1 text-slate-400">
                            (Sheet: {previewData.sheet_names[0]})
                          </span>
                        )}
                      </span>
                    ) : (
                      <span>Ready for import</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleReset}
                  leftIcon={<Trash2 className="w-3.5 h-3.5 text-danger" />}
                  className="text-xs text-danger hover:bg-danger/10"
                >
                  Change File
                </Button>
              </div>
            </div>

            {/* Import Mode Options */}
            <div className="p-4 rounded-xl bg-surface-elevated/60 border border-border space-y-3">
              <p className="text-xs font-bold text-foreground flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-primary" />
                Import Configuration Mode
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  onClick={() => setImportMode('append')}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${importMode === 'append'
                    ? 'bg-primary/10 border-primary/50 text-foreground ring-1 ring-primary/30'
                    : 'bg-surface border-border text-muted-foreground hover:bg-surface-elevated'
                    }`}
                >
                  <input aria-label="Input field" type="radio"
                    name="importMode"
                    value="append"
                    checked={importMode === 'append'}
                    onChange={() => setImportMode('append')}
                    className="mt-0.5 accent-primary"
                  />
                  <div>
                    <p className="text-xs font-bold text-foreground">Append & Update (Recommended)</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Adds new quotations to the repository and updates existing items matching the Quote Ref without deleting anything.
                    </p>
                  </div>
                </label>

                <label
                  onClick={() => setImportMode('replace')}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${importMode === 'replace'
                    ? 'bg-warning/10 border-warning/50 text-foreground ring-1 ring-warning/30'
                    : 'bg-surface border-border text-muted-foreground hover:bg-surface-elevated'
                    }`}
                >
                  <input aria-label="Input field" type="radio"
                    name="importMode"
                    value="replace"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="mt-0.5 accent-warning"
                  />
                  <div>
                    <p className="text-xs font-bold text-warning">Clean Replace Repository</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Captures an automatic safety snapshot and clears the repository, establishing this Excel dataset as baseline.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* Live Data Preview & Validation Grid */}
            {previewData && previewData.sample_records?.length > 0 && (() => {
              const rowIssues = previewData.sample_records.map((r) => {
                const missingRef = !String(r['Quote Ref'] || '').trim();
                const missingInst = !String(r['Instrument Type'] || '').trim();
                const badPrice = !(Number(r['Unit Price INR']) > 0);
                const badQty = !(Number(r['Qty']) > 0);
                return {
                  missingRef,
                  missingInst,
                  badPrice,
                  badQty,
                  hasIssue: missingRef || missingInst || badPrice || badQty,
                };
              });
              const issueCount = rowIssues.filter((x) => x.hasIssue).length;
              const validCount = rowIssues.length - issueCount;

              return (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground px-1">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      <Table className="w-3.5 h-3.5 text-success" />
                      Auto-Mapped Preview ({previewData.sample_records.length} of {previewData.total_rows} rows)
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-medium tabular-nums">
                        {validCount} Valid
                      </span>
                      {issueCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium tabular-nums">
                          {issueCount} Need Review
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border overflow-hidden bg-surface max-h-[220px] overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-surface-elevated text-muted-foreground font-semibold sticky top-0 border-b border-border z-10">
                        <tr>
                          <th className="p-2.5 pl-3">Quote Ref</th>
                          <th className="p-2.5">Date</th>
                          <th className="p-2.5">Vendor / Make</th>
                          <th className="p-2.5">Instrument / Model</th>
                          <th className="p-2.5 text-right">Unit Price</th>
                          <th className="p-2.5 text-right font-mono tabular-nums">Qty</th>
                          <th className="p-2.5 text-right pr-3">Total (INR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {previewData.sample_records.map((r, i) => {
                          const iss = rowIssues[i];
                          return (
                            <tr key={i} className="hover:bg-surface-elevated/50 transition-colors motion-reduce:transition-none">
                              <td className={`p-2.5 pl-3 font-semibold whitespace-nowrap ${iss.missingRef ? 'bg-amber-500/10 text-amber-300' : 'text-foreground'}`}>
                                {r['Quote Ref'] || 'Missing Ref'}
                              </td>
                              <td className="p-2.5 text-muted-foreground whitespace-nowrap">
                                {r['Quote Date'] || '-'}
                              </td>
                              <td className="p-2.5 whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded-lg bg-primary/10 text-primary-light border border-primary/20 text-xs font-medium">
                                  {r['Vendor / Make'] || 'Unknown'}
                                </span>
                              </td>
                              <td className={`p-2.5 max-w-[200px] truncate ${iss.missingInst ? 'bg-amber-500/10 text-amber-300' : 'text-foreground'}`} title={`${r['Instrument Type']} - ${r['Model']}`}>
                                {r['Instrument Type'] || 'Missing Instrument'} {r['Model'] && `(${r['Model']})`}
                              </td>
                              <td className={`p-2.5 text-right font-medium whitespace-nowrap font-mono tabular-nums ${iss.badPrice ? 'bg-rose-500/10 text-rose-300' : 'text-foreground'}`}>
                                {formatINR(r['Unit Price INR'])}
                              </td>
                              <td className={`p-2.5 text-right font-mono tabular-nums ${iss.badQty ? 'bg-rose-500/10 text-rose-300' : 'text-muted-foreground'}`}>
                                {r['Qty']}
                              </td>
                              <td className="p-2.5 pr-3 text-right font-bold text-success whitespace-nowrap font-mono tabular-nums">
                                {formatINR(r['Total Price INR'])}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-4 border-t border-border">
          <div className="text-xs text-muted-foreground">
            {previewData ? (
              <span>
                Ready to commit <strong>{previewData.total_rows}</strong> records
              </span>
            ) : (
              <span>Supported: .xlsx, .xls, .csv up to 25 MB</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={handleClose} disabled={isImporting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={Boolean(!selectedFile || isPreviewing || isImporting || previewData?.total_rows === 0)}
              onClick={handleExecuteImport}
              isLoading={isImporting}
              leftIcon={<CheckCircle2 className="w-4 h-4 text-white" />}
              className="bg-success hover:bg-success/90 text-success-foreground shadow-sm"
            >
              {isImporting
                ? 'Importing Records...'
                : previewData
                  ? `Import ${previewData.total_rows} Quotation Records`
                  : 'Import Excel Records'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
