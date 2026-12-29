// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useMemo } from 'react';
import {
  X,
  Scale,
  Download,
  Printer,
  Check,
  TrendingDown,
  Clock,
  ShieldCheck,
  Truck,
  CreditCard,
  Building2,
  Tag,
  FileCheck,
  ShoppingCart,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { QuotationRecord } from '../../api/types';
import { formatINR, cleanNumeric } from '../../lib/utils';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';

interface QuoteComparisonModalProps {
  records: QuotationRecord[];
  onClose: () => void;
  onViewRecord?: (record: QuotationRecord) => void;
}

export const QuoteComparisonModal: React.FC<QuoteComparisonModalProps> = ({
  records,
  onClose,
  onViewRecord,
}) => {
  const { addItem, items: cartItems } = useCart();
  const { success } = useToast();

  // Find lowest unit rate & median benchmark
  const stats = useMemo(() => {
    if (!records.length) return { minRateId: null, minRate: 0, medianRate: 0 };

    let minRate = Infinity;
    let minRateId: string | null = null;
    const validRates: number[] = [];

    records.forEach((r) => {
      const rate = cleanNumeric((r as any)['Unit Rate'] || (r as any)['Price INR'] || r.Total);
      if (rate > 0) {
        validRates.push(rate);
        if (rate < minRate) {
          minRate = rate;
          minRateId = r.id;
        }
      }
    });

    validRates.sort((a, b) => a - b);
    const mid = Math.floor(validRates.length / 2);
    const medianRate =
      validRates.length === 0
        ? 0
        : validRates.length % 2 !== 0
          ? validRates[mid]
          : (validRates[mid - 1] + validRates[mid]) / 2;

    return {
      minRate: minRate === Infinity ? 0 : minRate,
      minRateId,
      medianRate,
    };
  }, [records]);

  // Check if item is already in cart
  const isInCart = (id: string) => cartItems.some((item) => item.id === id);

  // Export comparison matrix to Excel
  const handleExportExcel = () => {
    if (!records.length) return;

    const attributes = [
      'Quote Ref',
      'Upload Type',
      'Instrument Type',
      'Vendor',
      'Make',
      'Model',
      'Unit Rate',
      'Total Price',
      'Quantity',
      'Contact Email',
      'Buyer / Client',
      'Payment Terms',
      'Delivery Period',
      'Warranty',
      'Date',
    ];

    const exportData: Record<string, any>[] = attributes.map((attr) => {
      const row: Record<string, any> = { 'Parameter / Feature': attr };
      records.forEach((r, idx) => {
        const vName = (r as any).Vendor || (r as any)['Vendor Name'] || r.Make || 'Vendor';
        const colKey = `Vendor ${idx + 1} (${vName} - ${r['Quote Ref'] || 'N/A'})`;
        row[colKey] = (r as any)[attr] || (r as any)[attr.toLowerCase()] || 'N/A';
      });
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Quote Comparison');
    XLSX.writeFile(workbook, `Vendor_Comparison_Matrix_${new Date().toISOString().slice(0, 10)}.xlsx`);
    success('Comparison Exported', 'Excel matrix downloaded successfully.');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80  animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div role="button" tabIndex={0}
        className="relative w-full max-w-7xl max-h-[92vh] bg-surface rounded-xl border border-white/10 shadow-lg flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-border bg-surface-elevated/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/30 to-secondary/30 border border-primary/30 flex items-center justify-center text-primary shadow-xs">
              <Scale className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-foreground">Vendor Quotation Comparison Matrix</h3>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-lg bg-primary/20 text-primary border border-primary/30">
                  {records.length} Competing Quotes
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Side-by-side commercial rates, delivery lead times, warranty, and technical specs comparison across vendors
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={handleExportExcel}
              className="text-xs"
            >
              Export Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              onClick={handlePrint}
              className="text-xs hidden sm:inline-flex"
            >
              Print Matrix
            </Button>
            <button
              onClick={onClose}
              className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ml-1"
              title="Close Comparison"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Matrix Body */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 space-y-6">
          {/* Comparison Cards Grid */}
          <div
            className={`grid gap-4 ${
              records.length === 2
                ? 'grid-cols-1 md:grid-cols-2'
                : records.length === 3
                ? 'grid-cols-1 md:grid-cols-3'
                : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4'
            }`}
          >
            {records.map((rec, idx) => {
              const unitRate = cleanNumeric((rec as any)['Unit Rate'] || (rec as any)['Price INR'] || rec.Total);
              const isBestRate = rec.id === stats.minRateId && unitRate > 0;
              const inCart = isInCart(rec.id);
              const vendorName = (rec as any).Vendor || (rec as any)['Vendor Name'] || (rec as any).Supplier || rec.Make || 'Vendor';
              const hasPo = (rec as any).has_po || (rec as any).po_number;
              const isPO =
                (rec['Upload Type'] || '').toLowerCase().includes('purchase') ||
                (rec['Quote Ref'] || '').toUpperCase().includes('PO') ||
                Boolean(hasPo);

              return (
                <div
                  key={rec.id}
                  className={`relative flex flex-col rounded-xl border transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary duration-200 overflow-hidden ${
                    isBestRate
                      ? 'bg-gradient-to-b from-emerald-500/10 via-surface-elevated to-surface border-emerald-500/40 ring-1 ring-emerald-500/30 shadow-lg shadow-emerald-500/5'
                      : 'bg-surface-elevated/70 border-white/10 hover:border-white/20 shadow-sm'
                  }`}
                >
                  {/* Top Badge: Best Rate */}
                  {isBestRate && (
                    <div className="bg-emerald-500 text-white text-xs font-semibold py-1 px-3 flex items-center justify-center gap-1.5 shadow-xs">
                      <TrendingDown className="w-3.5 h-3.5" />
                      <span>Lowest Price Recommendation</span>
                    </div>
                  )}

                  <div className="p-5 flex-1 flex flex-col space-y-4">
                    {/* Header Info */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-muted-foreground">
                          Vendor Quote #{idx + 1}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg font-semibold border ${
                            hasPo
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : isPO
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                          }`}
                        >
                          {hasPo ? <FileCheck className="w-3 h-3 text-emerald-400" /> : isPO ? <FileCheck className="w-3 h-3" /> : <Tag className="w-3 h-3" />}
                          <span>{hasPo ? `PO: ${(rec as any).po_number || 'Issued'}` : (isPO ? 'Purchase Order' : 'Commercial Quote')}</span>
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-foreground leading-tight line-clamp-2">
                        {rec['Instrument Type'] || 'Equipment Item'}
                      </h4>

                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-1.5 text-primary font-bold">
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{vendorName}</span>
                        </div>
                        {rec.Make && rec.Make !== vendorName && (
                          <div className="text-xs text-muted-foreground pl-5">
                            Brand: <span className="text-secondary font-semibold">{rec.Make}</span>
                            {rec.Model ? ` • ${rec.Model}` : ''}
                          </div>
                        )}
                        <div className="text-xs font-mono text-muted-foreground pl-5">
                          Ref: {rec['Quote Ref']}
                        </div>
                      </div>
                    </div>

                    {/* Rate Callout Block */}
                    <div
                      className={`p-3.5 rounded-xl border ${
                        isBestRate
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : 'bg-surface border-white/10 text-foreground'
                      }`}
                    >
                      <div className="text-xs font-semibold text-muted-foreground">Unit Rate</div>
                      <div className="text-xl font-bold tracking-tight font-mono">
                        {formatINR(unitRate)}
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground mt-1 pt-1 border-t border-border/40">
                        <span className="tabular-nums">Total: {formatINR((rec as any)['Total Price'] || rec.Total || unitRate)}</span>
                        {unitRate > stats.minRate && stats.minRate > 0 && (
                          <span
                            className={`font-semibold tabular-nums ${
                              stats.medianRate > 0 && unitRate > stats.medianRate * 1.15
                                ? 'text-rose-400'
                                : 'text-amber-400'
                            }`}
                          >
                            +{Math.round(((unitRate - stats.minRate) / stats.minRate) * 100)}% vs lowest
                            {stats.medianRate > 0 && unitRate > stats.medianRate * 1.15 ? ' (Outlier)' : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Commercial Terms Matrix */}
                    <div className="space-y-2 text-xs divide-y divide-border/40">
                      <div className="flex items-center justify-between pt-1.5">
                        <span className="text-muted-foreground flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-amber-400" /> Lead Time
                        </span>
                        <span className="font-semibold text-foreground text-right">
                          {rec['Delivery Period'] || rec['Delivery Terms'] || (rec as any)['delivery_terms'] || 'Standard'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-1.5">
                        <span className="text-muted-foreground flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-blue-400" /> Payment
                        </span>
                        <span className="font-semibold text-foreground text-right truncate max-w-[140px]" title={rec['Payment Terms'] || undefined}>
                          {rec['Payment Terms'] || '30 Days Net'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-1.5">
                        <span className="text-muted-foreground flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Warranty
                        </span>
                        <span className="font-semibold text-foreground text-right">
                          {rec.Warranty || '12 Months Standard'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-1.5">
                        <span className="text-muted-foreground flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-purple-400" /> Freight
                        </span>
                        <span className="font-semibold text-foreground text-right truncate max-w-[140px]">
                          {rec.Freight || 'Included'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-1.5">
                        <span className="text-muted-foreground">Buyer / Client</span>
                        <span className="font-semibold text-foreground text-right truncate max-w-[140px]" title={rec.Buyer || undefined}>
                          {rec.Buyer || 'Enterprise Client'}
                        </span>
                      </div>
                    </div>

                    {/* Technical Specifications Specs */}
                    <div className="p-3 rounded-xl bg-surface/50 border border-white/5 space-y-1.5 text-xs">
                      <div className="font-semibold text-xs text-muted-foreground">
                        Technical Specs
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-muted-foreground block text-xs">Size:</span>
                          <span className="font-semibold text-foreground">{rec.Size || 'N/A'}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-xs">Range:</span>
                          <span className="font-semibold text-foreground truncate block">{rec['Process Range'] || 'N/A'}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-muted-foreground block text-xs">Protocol / Output:</span>
                          <span className="font-semibold text-foreground">{rec['Output Protocol'] || '4-20mA HART'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="pt-2 flex items-center gap-2 mt-auto">
                      <Button
                        variant={inCart ? 'outline' : 'primary'}
                        size="sm"
                        className="flex-1 text-xs"
                        leftIcon={inCart ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <ShoppingCart className="w-3.5 h-3.5" />}
                        onClick={() => {
                          if (!inCart) {
                            addItem(rec, 'quotation');
                            success('Added to Cart', `${rec['Instrument Type']} added to selection cart.`);
                          }
                        }}
                      >
                        {inCart ? 'In Cart' : 'Select Quote'}
                      </Button>

                      {onViewRecord && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onViewRecord(rec)}
                          className="px-2 text-muted-foreground hover:text-foreground"
                          title="View Full PO / Quotation Details"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick Summary Insights Bar */}
          <div className="p-4 rounded-xl bg-surface-elevated/60 border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <span>
                <strong>Procurement Recommendation:</strong> Quote with reference{' '}
                <strong className="text-emerald-400 font-mono">
                  {records.find((r) => r.id === stats.minRateId)?.['Quote Ref'] || 'N/A'}
                </strong>{' '}
                delivers the lowest baseline unit cost of {formatINR(stats.minRate)}.
              </span>
            </div>
            <Button variant="secondary" size="sm" onClick={handleExportExcel} className="shrink-0 text-xs">
              Download Detailed Matrix (Excel)
            </Button>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-surface-elevated border-t border-border flex items-center justify-between text-xs text-muted-foreground">
          <span>Comparing {records.length} records • QIN Quotation Intelligence Engine</span>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
