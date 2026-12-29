// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Check,
  Zap,
  ChevronDown,
  ChevronUp,
  Mail,
  Timer,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { formatINR } from '../../lib/utils';
import {
  ValidityRadarSummary,
  QuoteValidityAnalysis,
} from '../../lib/validityIntelligence';

interface ValidityRadarBannerProps {
  summary: ValidityRadarSummary;
  selectedFilter: string; // 'all' | 'expiring_soon' | 'expired' | 'active' | 'fulfilled'
  onSelectFilter: (filter: string) => void;
  onRequestExtension: (analysis: QuoteValidityAnalysis) => void;
  onCompareQuotes?: (analysis: QuoteValidityAnalysis) => void;
}

export const ValidityRadarBanner: React.FC<ValidityRadarBannerProps> = ({
  summary,
  selectedFilter,
  onSelectFilter,
  onRequestExtension,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isTriageOpen, setIsTriageOpen] = useState(false);

  return (
    <div className="glass-card rounded-xl border border-white/[0.09] shadow-lg relative overflow-hidden metallic-edge transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <div className="p-4 sm:p-5 relative z-10 space-y-4 text-left">
        {/* Banner Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors motion-reduce:transition-none ${
                summary.expiringSoonCount > 0
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                  : 'bg-surface-elevated text-primary border-white/[0.09]'
              }`}
            >
              <Timer className="w-4 h-4" />
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <span>Price Validity & Quotation Expiry Alert Radar</span>
                </h3>

                {summary.expiringSoonCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                    <AlertTriangle className="w-3 h-3 text-amber-400" />
                    <span>{summary.expiringSoonCount} Expiring Soon</span>
                  </span>
                )}

                {summary.expiredCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-xs">
                    <ShieldAlert className="w-3 h-3 text-rose-400" />
                    <span>{summary.expiredCount} Expired</span>
                  </span>
                )}
              </div>

              <p className="text-xs text-muted-foreground mt-0.5">
                Proactively tracks commercial expiration dates, prevents vendor price escalation, and secures locked-in rates.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            {summary.criticalQuotes.length > 0 && (
              <Button
                variant={isTriageOpen ? 'primary' : 'outline'}
                size="sm"
                leftIcon={<AlertTriangle className="w-3.5 h-3.5" />}
                onClick={() => setIsTriageOpen((p) => !p)}
                className="text-xs py-1.5"
              >
                {isTriageOpen ? 'Hide Urgent Triage' : `Triage Urgent (${summary.criticalQuotes.length})`}
              </Button>
            )}

            <button
              type="button"
              onClick={() => setIsExpanded((p) => !p)}
              className="p-1.5 rounded-xl border border-white/[0.08] bg-surface/60 hover:bg-surface-elevated text-muted-foreground hover:text-foreground transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              title={isExpanded ? 'Collapse Radar Overview' : 'Expand Radar Overview'}
            >
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Expandable KPI Grid & Quick Filters */}
        {isExpanded && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* 4 Interactive Status Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Card 1: Active & Price-Locked */}
              <div role="button" tabIndex={0}
                onClick={() => onSelectFilter(selectedFilter === 'active' ? 'all' : 'active')}
                className={`p-3.5 rounded-xl border transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer hover:scale-[1.01] ${
                  selectedFilter === 'active'
                    ? 'bg-emerald-500/15 border-emerald-500/40 ring-1 ring-emerald-500/40 shadow-md'
                    : 'bg-surface/75 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-muted-foreground text-xs">
                  <span className="font-semibold text-xs">Active & Valid</span>
                  <div className="w-2 h-2 rounded-full bg-emerald-400" />
                </div>
                <div className="text-xl font-bold font-mono text-emerald-300 mt-1 tabular-nums">
                  {summary.activeCount}{' '}
                  <span className="text-xs font-medium text-muted-foreground">
                    {summary.activeCount === 1 ? 'quote' : 'quotes'}
                    {summary.activeItemsCount > summary.activeCount ? ` · ${summary.activeItemsCount} items` : ''}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-1 truncate">
                  Value: <span className="font-mono text-foreground font-semibold">{formatINR(summary.activeValue)}</span>
                </div>
                <div className="text-xs text-emerald-400 font-medium mt-1 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                  <span>Price locked within validity period</span>
                </div>
              </div>

              {/* Card 2: Expiring Soon */}
              <div role="button" tabIndex={0}
                onClick={() => onSelectFilter(selectedFilter === 'expiring_soon' ? 'all' : 'expiring_soon')}
                className={`p-3.5 rounded-xl border transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer hover:scale-[1.01] ${
                  selectedFilter === 'expiring_soon'
                    ? 'bg-amber-500/20 border-amber-500/50 ring-1 ring-amber-500/50 shadow-md shadow-amber-500/10'
                    : summary.expiringSoonCount > 0
                    ? 'bg-amber-500/10 border-amber-500/30 hover:border-amber-500/40'
                    : 'bg-surface/75 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-amber-300 text-xs">
                  <span className="font-bold text-xs">Expiring Soon (≤ 7d)</span>
                  <div className="w-2 h-2 rounded-full bg-amber-400" />
                </div>
                <div className="text-xl font-bold font-mono text-amber-300 mt-1 tabular-nums">
                  {summary.expiringSoonCount}{' '}
                  <span className="text-xs font-medium text-muted-foreground">
                    {summary.expiringSoonCount === 1 ? 'quote' : 'quotes'}
                    {summary.expiringSoonItemsCount > summary.expiringSoonCount ? ` · ${summary.expiringSoonItemsCount} items` : ''}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-1 truncate">
                  At Risk: <span className="font-mono text-amber-300 font-bold">{formatINR(summary.atRiskValue)}</span>
                </div>
                <div className="text-xs text-amber-400 font-medium mt-1 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span>Action: Request extension</span>
                </div>
              </div>

              {/* Card 3: Expired */}
              <div role="button" tabIndex={0}
                onClick={() => onSelectFilter(selectedFilter === 'expired' ? 'all' : 'expired')}
                className={`p-3.5 rounded-xl border transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer hover:scale-[1.01] ${
                  selectedFilter === 'expired'
                    ? 'bg-rose-500/20 border-rose-500/50 ring-1 ring-rose-500/50 shadow-md shadow-rose-500/10'
                    : summary.expiredCount > 0
                    ? 'bg-rose-500/10 border-rose-500/30 hover:border-rose-500/40'
                    : 'bg-surface/75 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-rose-300 text-xs">
                  <span className="font-bold text-xs">Expired Quotes</span>
                  <div className="w-2 h-2 rounded-full bg-rose-400" />
                </div>
                <div className="text-xl font-bold font-mono text-rose-300 mt-1 tabular-nums">
                  {summary.expiredCount}{' '}
                  <span className="text-xs font-medium text-muted-foreground">
                    {summary.expiredCount === 1 ? 'quote' : 'quotes'}
                    {summary.expiredItemsCount > summary.expiredCount ? ` · ${summary.expiredItemsCount} items` : ''}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-1 truncate">
                  Lapsed Val: <span className="font-mono text-rose-300 font-bold">{formatINR(summary.expiredValue)}</span>
                </div>
                <div className="text-xs text-rose-400 font-medium mt-1 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                  <span>Price revision risk if ordered</span>
                </div>
              </div>

              {/* Card 4: PO Confirmed / Protected */}
              <div role="button" tabIndex={0}
                onClick={() => onSelectFilter(selectedFilter === 'fulfilled' ? 'all' : 'fulfilled')}
                className={`p-3.5 rounded-xl border transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer hover:scale-[1.01] ${
                  selectedFilter === 'fulfilled'
                    ? 'bg-sky-500/20 border-sky-500/50 ring-1 ring-sky-500/50 shadow-md shadow-sky-500/10'
                    : 'bg-surface/75 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-sky-300 text-xs">
                  <span className="font-semibold text-xs">PO Fulfilled</span>
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                </div>
                <div className="text-xl font-bold font-mono text-sky-300 mt-1 tabular-nums">
                  {summary.fulfilledCount}{' '}
                  <span className="text-xs font-medium text-muted-foreground">
                    {summary.fulfilledCount === 1 ? 'PO' : 'POs'}
                    {summary.fulfilledItemsCount > summary.fulfilledCount ? ` · ${summary.fulfilledItemsCount} items` : ''}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Lifecycle: <span className="text-foreground font-semibold">Order Placed</span>
                </div>
                <div className="text-xs text-sky-400 font-medium mt-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                  <span>Legally committed rate</span>
                </div>
              </div>
            </div>

            {/* Quick Filter Pill Selector */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-white/[0.06] text-xs">
              <span className="text-muted-foreground font-medium text-xs mr-1">Filter View:</span>

              <button
                type="button"
                onClick={() => onSelectFilter('all')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                  selectedFilter === 'all'
                    ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/30'
                    : 'bg-surface hover:bg-surface-elevated text-muted-foreground border border-white/[0.08]'
                }`}
              >
                All Records ({summary.totalItems})
              </button>

              <button
                type="button"
                onClick={() => onSelectFilter('expiring_soon')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer flex items-center gap-1 ${
                  selectedFilter === 'expiring_soon'
                    ? 'bg-amber-500 text-black font-bold shadow-sm shadow-amber-500/30'
                    : 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-500/30'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>Expiring Soon ({summary.expiringSoonItemsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectFilter('expired')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer flex items-center gap-1 ${
                  selectedFilter === 'expired'
                    ? 'bg-rose-500 text-white font-bold shadow-sm shadow-rose-500/30'
                    : 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 border border-rose-500/30'
                }`}
              >
                <ShieldAlert className="w-3 h-3" />
                <span>Expired ({summary.expiredItemsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectFilter('active')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer flex items-center gap-1 ${
                  selectedFilter === 'active'
                    ? 'bg-emerald-500 text-black font-bold shadow-sm shadow-emerald-500/30'
                    : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/30'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Active & Valid ({summary.activeItemsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectFilter('fulfilled')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer flex items-center gap-1 ${
                  selectedFilter === 'fulfilled'
                    ? 'bg-sky-500 text-white font-bold shadow-sm shadow-sky-500/30'
                    : 'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 border border-sky-500/30'
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                <span>PO Fulfilled ({summary.fulfilledItemsCount})</span>
              </button>
            </div>

            {/* Critical Quotes Triage Drawer */}
            {isTriageOpen && summary.criticalQuotes.length > 0 && (
              <div className="p-4 rounded-xl bg-surface-elevated/90 border border-amber-500/30 space-y-3 animate-in fade-in duration-200 shadow-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
                      Quotations Requiring Immediate Action (Ranked by Expiry Date)
                    </h4>
                  </div>
                  <span className="text-xs text-muted-foreground font-mono">
                    Showing top {Math.min(5, summary.criticalQuotes.length)} urgent items
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {summary.criticalQuotes.slice(0, 6).map((q) => {
                    const isExp = q.status === 'EXPIRED';
                    return (
                      <div
                        key={q.id}
                        className={`p-3 rounded-lg border text-xs space-y-2 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          isExp
                            ? 'bg-rose-500/10 border-rose-500/30'
                            : 'bg-amber-500/10 border-amber-500/30'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-1">
                          <div>
                            <span className="font-bold text-foreground block truncate" title={q.vendorName}>
                              {q.vendorName}
                            </span>
                            <span className="text-xs text-muted-foreground font-mono">
                              Ref: {q.quoteRef}
                            </span>
                          </div>

                          <span
                            className={`text-xs px-2 py-0.5 rounded-lg font-bold border shrink-0 ${q.statusColor}`}
                          >
                            {q.statusLabel}
                          </span>
                        </div>

                        <div className="space-y-0.5">
                          <p className="text-xs text-foreground font-medium truncate" title={q.instrumentType}>
                            {q.make} — {q.instrumentType}
                          </p>
                          <div className="flex justify-between items-baseline text-xs">
                            <span className="text-muted-foreground">Price:</span>
                            <span className="font-mono font-bold text-foreground">{formatINR(q.totalPrice)}</span>
                          </div>
                          <div className="flex justify-between items-baseline text-xs text-muted-foreground">
                            <span>Expiry Date:</span>
                            <span className="font-mono text-foreground font-medium">{q.validUntil}</span>
                          </div>
                        </div>

                        <div className="pt-1 border-t border-white/[0.06] flex items-center justify-end gap-1.5">
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon={<Mail className="w-3 h-3" />}
                            onClick={() => onRequestExtension(q)}
                            className="text-xs py-1 px-2.5 h-auto glow-pill"
                          >
                            Request Extension
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
