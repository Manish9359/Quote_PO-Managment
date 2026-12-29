// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React from 'react';
import {
  X,
  AlertTriangle,
  TrendingDown,
  CheckCircle2,
  BarChart3,
  Sparkles,
} from 'lucide-react';
import { PriceAnomalyAnalysis } from '../../lib/priceIntelligence';
import { QuotationRecord } from '../../api/types';
import { formatINR } from '../../lib/utils';
import { Button } from '../ui/Button';

interface PriceAnomalyModalProps {
  analysis: PriceAnomalyAnalysis;
  record: QuotationRecord;
  onClose: () => void;
}

export const PriceAnomalyModal: React.FC<PriceAnomalyModalProps> = ({
  analysis,
  record,
  onClose,
}) => {
  const isOverpriced = analysis.type === 'overpriced';
  const isDiscounted = analysis.type === 'discounted';

  const rate = Number(record['Unit Rate'] || record.Total || 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80  animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div role="button" tabIndex={0}
        className="relative w-full max-w-lg bg-surface rounded-xl border border-white/10 shadow-lg flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-surface-elevated/80">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-xs border ${
                isOverpriced
                  ? 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                  : isDiscounted
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  : 'bg-primary/20 text-primary border-primary/30'
              }`}
            >
              {isOverpriced ? (
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              ) : isDiscounted ? (
                <TrendingDown className="w-5 h-5 text-emerald-400" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-primary" />
              )}
            </div>
            <div>
              <h3 className="text-base font-semibold text-foreground">Statistical Price Variance</h3>
              <p className="text-xs text-muted-foreground">{record['Instrument Type']} • {record.Make || 'Generic'}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Main Status Callout */}
          <div
            className={`p-4 rounded-xl border ${
              isOverpriced
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                : isDiscounted
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-surface-elevated border-white/10 text-foreground'
            }`}
          >
            <div className="text-xs font-semibold opacity-85">
              {isOverpriced
                ? 'Overcharge / Premium Alert'
                : isDiscounted
                ? 'Deep Value / Below Market Alert'
                : 'Competitive Fair Market Rate'}
            </div>
            <div className="text-lg font-bold mt-0.5">{analysis.message}</div>
            <p className="text-xs opacity-90 mt-1.5 leading-relaxed">{analysis.recommendation}</p>
          </div>

          {/* Key Metrics Comparison Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-surface-elevated/50 border border-white/5 space-y-1">
              <span className="text-xs font-semibold text-muted-foreground">Quoted Rate</span>
              <div className="text-base font-bold font-mono text-foreground">{formatINR(rate)}</div>
              <span className="text-xs text-muted-foreground">This quotation</span>
            </div>

            <div className="p-3 rounded-xl bg-surface-elevated/50 border border-white/5 space-y-1">
              <span className="text-xs font-semibold text-muted-foreground">Historical Median</span>
              <div className="text-base font-bold font-mono text-primary">
                {formatINR(analysis.benchmarkMedian)}
              </div>
              <span className="text-xs text-muted-foreground">From {analysis.sampleSize} past records</span>
            </div>
          </div>

          {/* Range Visualization */}
          {analysis.sampleSize >= 2 && (
            <div className="p-4 rounded-xl bg-surface-muted/40 border border-white/5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-primary" /> Historical Price Spread
                </span>
                <span className="text-xs text-muted-foreground">
                  Min {formatINR(analysis.minHistorical)} – Max {formatINR(analysis.maxHistorical)}
                </span>
              </div>

              {/* Spread visual bar */}
              <div className="relative h-3 bg-surface-muted rounded-lg overflow-hidden border border-white/10">
                <div
                  className="absolute inset-y-0 bg-primary/30 rounded-lg"
                  style={{
                    left: '20%',
                    right: '20%',
                  }}
                />
                {/* Pointer marker for current rate */}
                <div
                  className={`absolute top-0 bottom-0 w-2 rounded-lg shadow-md ${
                    isOverpriced ? 'bg-rose-500' : isDiscounted ? 'bg-emerald-400' : 'bg-primary'
                  }`}
                  style={{
                    left: `${Math.max(
                      5,
                      Math.min(
                        95,
                        analysis.maxHistorical > analysis.minHistorical
                          ? ((rate - analysis.minHistorical) /
                              (analysis.maxHistorical - analysis.minHistorical)) *
                              100
                          : 50
                      )
                    )}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                <span>Lowest: {formatINR(analysis.minHistorical)}</span>
                <span className="text-primary font-bold">Median: {formatINR(analysis.benchmarkMedian)}</span>
                <span>Highest: {formatINR(analysis.maxHistorical)}</span>
              </div>
            </div>
          )}

          {/* Tactical Advice Pill */}
          <div className="p-3 rounded-xl bg-primary/10 border border-primary/20 flex items-start gap-2.5 text-xs text-foreground/90">
            <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-foreground">Procurement Strategy: </span>
              {isOverpriced
                ? `Target a counter-offer around ${formatINR(
                    analysis.benchmarkMedian
                  )} to save approximately ${formatINR(rate - analysis.benchmarkMedian)} per unit.`
                : isDiscounted
                ? `Confirm warranty scope and delivery inclusion before issuing PO to lock in this favorable rate.`
                : `Acceptable pricing within standard enterprise tolerance thresholds.`}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-surface-elevated border-t border-border flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Reference: {record['Quote Ref']}</span>
          <Button variant="primary" size="sm" onClick={onClose}>
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
};
