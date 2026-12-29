// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { quotationsApi, settingsApi } from '../api/endpoints';
import { exportSelectionWorkbook } from '../lib/excelExport';
import { generatePrintDocument } from '../lib/printDoc';
import { useToast } from '../context/ToastContext';
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { formatINR } from '../lib/utils';
import {
  FileSpreadsheet,
  Printer,
  Trash2,
  FileDown,
  ShoppingCart,
  Sparkles,
  Scale,
  Plus,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { FormalProposalModal } from '../components/reports/FormalProposalModal';
import { QuoteComparisonModal } from '../components/quotation/QuoteComparisonModal';

export const ReportsPage: React.FC = () => {
  const { items, addItem, removeItem, updateQuantity, clearCart, totalItems, totalAmount } = useCart();
  const { user, project, canExport } = useAuth();
  const { success: toastSuccess, error: toastError } = useToast();

  const { data: dbData } = useQuery({
    queryKey: ['quotations-data'],
    queryFn: () => quotationsApi.getData(),
  });

  const { data: settings } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => settingsApi.getSettings(),
  });

  const [isProposalModalOpen, setIsProposalModalOpen] = useState(false);
  const [isCompareCartModalOpen, setIsCompareCartModalOpen] = useState(false);

  const handleExportExcel = () => {
    if (!canExport) {
      toastError('Export Denied', 'Your account does not have permission to export commercial workbooks.');
      return;
    }
    try {
      const filename = exportSelectionWorkbook(items, user, project, dbData?.rows || []);
      toastSuccess('Excel Export Ready', `Downloaded multi-sheet workbook: ${filename}`);
    } catch (err: any) {
      toastError('Export Failed', err.message);
    }
  };

  const handleGeneratePrint = () => {
    if (!canExport) {
      toastError('Export Denied', 'Your account does not have permission to generate printed proposal documents.');
      return;
    }
    try {
      generatePrintDocument(items, user, project, settings || null);
    } catch (err: any) {
      toastError('Print Failed', err.message);
    }
  };

  const handleExportCsv = () => {
    if (!canExport) {
      toastError('Export Denied', 'Your account does not have permission to export CSV files.');
      return;
    }
    try {
      if (!items.length) throw new Error('Selection is empty.');
      const headers = ['Tag', 'Type', 'Make', 'Model', 'Size', 'Quote Ref', 'Date', 'Unit Price INR', 'Qty', 'Total Price INR'];
      const rows = items.map(i => {
        const r = i.record;
        return [
          i.tagNo || r['Tag No.'] || '',
          r['Instrument Type'] || r['Instrument / Valve Type'] || '',
          r.Make || '',
          r.Model || r['Model / Technical'] || '',
          r.Size || '',
          r['Quote Ref'] || '',
          r['Quote Date'] || '',
          i.unitPrice,
          i.quantity,
          i.totalPrice,
        ].map(val => `"${String(val).replace(/"/g, '""')}"`).join(',');
      });

      const csvContent = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `QIN_Selection_${Date.now()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toastSuccess('CSV Export Ready', 'Downloaded selection as CSV.');
    } catch (err: any) {
      toastError('Export Failed', err.message);
    }
  };

  return (
    <div className="space-y-6 text-left">
      {/* Workspace Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-xl bg-surface-elevated border border-border shadow-md metallic-edge">
        <div className="space-y-1">
          <Badge variant="primary" size="sm">
            Formal Documentation & Multi-Sheet Exporter
          </Badge>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Reports & Selection Cart
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Generate 5-sheet itemized Excel workbooks (Summary, Analysis, Tech specs, Comparison benchmarks, Traceability) and formal A4 engineering print documents.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCompareCartModalOpen(true)}
            disabled={items.length < 2}
            leftIcon={<Scale className="w-4 h-4 text-amber-400" />}
            title={items.length < 2 ? "Add at least 2 quotes to cart to compare" : "Compare quotes side-by-side"}
          >
            Compare Matrix ({items.length})
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsProposalModalOpen(true)}
            disabled={!items.length}
            leftIcon={<Sparkles className="w-4 h-4 text-cyan-400" />}
            className="border-cyan-500/40 hover:border-cyan-400 text-cyan-300"
          >
            Formal Proposal (PDF/BOQ)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={!items.length}
            leftIcon={<FileDown className="w-4 h-4 text-secondary" />}
          >
            Export CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleGeneratePrint}
            disabled={!items.length}
            leftIcon={<Printer className="w-4 h-4 text-cyan-400" />}
          >
            Print Engineering Report
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleExportExcel}
            disabled={!items.length}
            leftIcon={<FileSpreadsheet className="w-4 h-4 text-white" />}
          >
            Export 5-Sheet Excel
          </Button>
        </div>
      </div>

      {/* Project & Engineer Context Banner */}
      <div className="p-4 rounded-xl bg-surface border border-border flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Active Project</span>
            <span className="font-semibold text-foreground text-sm">{project?.projectName || 'GENERAL ENQUIRY'}</span>
          </div>
          <div className="hidden sm:block border-l border-border pl-4">
            <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Location</span>
            <span className="font-medium text-foreground">{project?.projectLocation || 'N/A'}</span>
          </div>
          <div className="hidden md:block border-l border-border pl-4">
            <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Prepared By</span>
            <span className="font-medium text-foreground">{user?.name} ({user?.designation})</span>
          </div>
        </div>

        <div className="text-right">
          <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Total Selection Value</span>
          <span className="text-xl font-bold font-mono text-primary">{formatINR(totalAmount)}</span>
        </div>
      </div>

      {/* Selected Items Table */}
      <Card variant="glass">
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-primary" />
            <div>
              <CardTitle>Selected Quotations & Variants ({items.length})</CardTitle>
              <CardDescription>Configure quantities and custom tags before generating reports</CardDescription>
            </div>
          </div>

          {items.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearCart}
              className="text-rose-400 hover:text-rose-300"
            >
              Clear All Items
            </Button>
          )}
        </CardHeader>

        {items.length === 0 ? (
          <div className="py-16 text-left px-6 text-muted-foreground space-y-3">
            <div className="w-full overflow-hidden border-b border-dashed border-white/[0.12] pb-2">
              <div className="w-full animate-trolley-x">
                <ShoppingCart className="w-10 h-10 text-muted-foreground/60" />
              </div>
            </div>
            <p className="text-base font-semibold text-foreground">Your selection cart is empty</p>
            <p className="text-xs text-muted-foreground">
              Search quotations or explore engineering configurations to add instruments to your report.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <NavLink to="/search">
                <Button variant="primary" size="sm">Search Quotations</Button>
              </NavLink>
              <NavLink to="/analysis">
                <Button variant="outline" size="sm">Browse Configurations</Button>
              </NavLink>
            </div>

            {dbData?.rows && dbData.rows.length > 0 && (
              <div className="pt-6 border-t border-white/[0.06] space-y-2.5 text-left">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                  Quick-Add Recent Instruments
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {dbData.rows.slice(0, 4).map((rec, rIdx) => (
                    <button
                      key={`quick-${rec.id || rIdx}`}
                      type="button"
                      onClick={() => {
                        addItem(rec, 'quotation');
                        toastSuccess('Added to Cart', `${rec['Instrument Type'] || rec.Model || 'Item'} added.`);
                      }}
                      className="p-3 rounded-xl bg-surface/70 border border-white/[0.08] hover:border-primary/40 text-left flex items-center justify-between gap-2 transition-colors motion-reduce:transition-none active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {rec['Instrument Type'] || 'Instrument'}
                        </p>
                        <p className="text-xs font-mono text-muted-foreground truncate">
                          {rec.Make || 'Vendor'} · {formatINR(Number(rec['Price INR'] || 0))}
                        </p>
                      </div>
                      <Plus className="w-4 h-4 text-primary shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider bg-surface-elevated/70">
                  <th className="py-3 px-3">#</th>
                  <th className="py-3 px-3">Tag No.</th>
                  <th className="py-3 px-3">Instrument / Type</th>
                  <th className="py-3 px-3">Make</th>
                  <th className="py-3 px-3">Model / Technical</th>
                  <th className="py-3 px-3">Size</th>
                  <th className="py-3 px-3 text-right">Unit Price</th>
                  <th className="py-3 px-3 text-right" style={{ width: 90 }}>Qty</th>
                  <th className="py-3 px-3 text-right">Total Price</th>
                  <th className="py-3 px-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((item, idx) => {
                  const rec = item.record;
                  return (
                    <tr key={item.id} className="hover:bg-surface-elevated/60 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                      <td className="py-3 px-3 font-mono text-muted-foreground">{idx + 1}</td>
                      <td className="py-3 px-3 font-bold text-foreground">
                        {item.tagNo || rec['Tag No.'] || '—'}
                      </td>
                      <td className="py-3 px-3 font-medium text-foreground">
                        {rec['Instrument Type'] || rec['Instrument / Valve Type'] || '—'}
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant="secondary" size="sm">{rec.Make}</Badge>
                      </td>
                      <td className="py-3 px-3 font-mono text-muted-foreground max-w-[180px] truncate" title={rec.Model || rec['Model / Technical'] || ''}>
                        {rec.Model || rec['Model / Technical'] || '—'}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">{rec.Size || '—'}</td>
                      <td className="py-3 px-3 text-right font-mono font-medium text-foreground">
                        {formatINR(item.unitPrice)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <input aria-label="Input field" type="number"
                          min="1"
                          max="999"
                          value={item.quantity}
                          onChange={e => updateQuantity(item.id, Number(e.target.value) || 1)}
                          className="w-14 bg-surface-elevated border border-border rounded-lg px-2 py-1 text-right font-mono text-xs text-foreground font-bold focus:border-primary/50 outline-none"
                        />
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-primary">
                        {formatINR(item.totalPrice)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={() => removeItem(item.id)}
                          className="p-1 rounded-lg text-muted-foreground hover:text-rose-400 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                          title="Remove from Cart"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Sticky Financial Summary Bar */}
      {items.length > 0 && (
        <div className="sticky bottom-4 z-20 p-3.5 rounded-xl bg-surface-elevated border border-white/[0.12] shadow-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-muted-foreground block">Items</span>
              <span className="font-mono font-bold text-foreground tabular-nums">{totalItems}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Subtotal</span>
              <span className="font-mono font-bold text-foreground tabular-nums">{formatINR(totalAmount)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Est. GST (18%)</span>
              <span className="font-mono font-semibold text-muted-foreground tabular-nums">{formatINR(totalAmount * 0.18)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Grand Total</span>
              <span className="font-mono font-bold text-emerald-400 tabular-nums">{formatINR(totalAmount * 1.18)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Printer className="w-4 h-4" />}
              onClick={handleGeneratePrint}
              disabled={!canExport}
            >
              Print / Save PDF
            </Button>
          </div>
        </div>
      )}

      {/* Formal Quotation Proposal Modal */}
      {isProposalModalOpen && (
        <FormalProposalModal
          items={items}
          user={user}
          project={project}
          settings={settings}
          onClose={() => setIsProposalModalOpen(false)}
        />
      )}

      {/* Quote Comparison Modal */}
      {isCompareCartModalOpen && (
        <QuoteComparisonModal
          records={items.map((i) => i.record).filter(Boolean)}
          onClose={() => setIsCompareCartModalOpen(false)}
        />
      )}
    </div>
  );
};
