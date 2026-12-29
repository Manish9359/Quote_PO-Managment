// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { quotationsApi } from '../api/endpoints';
import { QuotationRecord } from '../api/types';
import { useCart } from '../context/CartContext';
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { formatINR, formatDate, sizeCore } from '../lib/utils';
import { Plus } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

export const PriceIntelligence: React.FC = () => {
  const { addItem } = useCart();

  const { data: dbData } = useQuery({
    queryKey: ['quotations-data'],
    queryFn: () => quotationsApi.getData(),
  });

  const rows: QuotationRecord[] = useMemo(() => dbData?.rows || [], [dbData]);

  // Selected Instrument Type & Nominal Size for Comparative Evaluation
  const uniqueTypes = useMemo(
    () => Array.from(new Set(rows.map(r => r['Instrument Type']).filter(Boolean))).sort(),
    [rows]
  );

  const [selectedType, setSelectedType] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');

  // Auto-select first available instrument type once data loads
  React.useEffect(() => {
    if (!selectedType && uniqueTypes.length > 0) {
      setSelectedType(uniqueTypes[0]);
    }
  }, [uniqueTypes, selectedType]);

  // Available sizes for selected type
  const availableSizes = useMemo(() => {
    const subset = rows.filter(r => r['Instrument Type'] === selectedType);
    return Array.from(new Set(subset.map(r => r.Size).filter((x): x is string => Boolean(x)))).sort();
  }, [rows, selectedType]);

  // Matched records for exact specification
  const matchedQuotes = useMemo(() => {
    return rows.filter(r => {
      if (r['Instrument Type'] !== selectedType) return false;
      if (selectedSize && r.Size !== selectedSize) return false;
      return true;
    });
  }, [rows, selectedType, selectedSize]);

  // Statistical calculations
  const stats = useMemo(() => {
    const prices = matchedQuotes.map(r => Number(r['Price INR'])).filter(p => !isNaN(p) && p > 0);
    if (!prices.length) {
      return { min: 0, max: 0, avg: 0, median: 0, count: 0, spread: 0 };
    }
    const sorted = [...prices].sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const avg = Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 !== 0 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
    const spread = max - min;
    return { min, max, avg, median, count: sorted.length, spread };
  }, [matchedQuotes]);

  // Vendor Comparison Across Makes
  const vendorBreakdown = useMemo(() => {
    const map: Record<string, number[]> = {};
    matchedQuotes.forEach(r => {
      const v = r.Make || 'Other';
      const p = Number(r['Price INR']);
      if (!isNaN(p) && p > 0) {
        if (!map[v]) map[v] = [];
        map[v].push(p);
      }
    });

    return Object.entries(map).map(([make, prices]) => {
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      const avg = Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
      return {
        make,
        min,
        max,
        avg,
        count: prices.length,
      };
    });
  }, [matchedQuotes]);

  // Similar historical quotes (same nominal size core, even if different process range)
  const targetCoreSize = sizeCore(selectedSize);
  const similarQuotes = useMemo(() => {
    if (!targetCoreSize) return [];
    return rows.filter(r => {
      if (r['Instrument Type'] !== selectedType) return false;
      const core = sizeCore(r.Size);
      return core === targetCoreSize && r.Size !== selectedSize;
    });
  }, [rows, selectedType, targetCoreSize, selectedSize]);

  return (
    <div className="space-y-6 text-left">
      {/* Workspace Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-xl glass-card border border-white/[0.09] shadow-md metallic-edge">
        <div className="space-y-1">
          <Badge variant="primary" size="sm">
            Statistical Benchmarking Matrix
          </Badge>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Price Intelligence Workspace
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Multi-vendor quotation benchmark, revision variance analysis, and historical price dispersion.
          </p>
        </div>

        {/* Benchmark Selector Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-56">
            <Select aria-label="Option selection" label="Instrument Category"
              value={selectedType}
              onChange={e => {
                setSelectedType(e.target.value);
                setSelectedSize('');
              }}
            >
              {uniqueTypes.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>

          <div className="w-48">
            <Select aria-label="Option selection" label="Nominal Size (Optional)"
              value={selectedSize}
              onChange={e => setSelectedSize(e.target.value)}
            >
              <option value="">All Nominal Sizes</option>
              {availableSizes.map(s => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* KPI Statistical Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card variant="glass" className="p-4">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
            Minimum Historical Price
          </span>
          <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
            {formatINR(stats.min)}
          </div>
          <span className="text-xs text-muted-foreground mt-0.5 block">Lowest recorded offer</span>
        </Card>

        <Card variant="glass" className="p-4">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
            Average (Mean) Price
          </span>
          <div className="text-xl font-bold font-mono text-primary mt-1">
            {formatINR(stats.avg)}
          </div>
          <span className="text-xs text-muted-foreground mt-0.5 block">Across {stats.count} quotations</span>
        </Card>

        <Card variant="glass" className="p-4">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
            Median Benchmark Price
          </span>
          <div className="text-xl font-bold font-mono text-secondary mt-1">
            {formatINR(stats.median)}
          </div>
          <span className="text-xs text-muted-foreground mt-0.5 block">50th percentile offer</span>
        </Card>

        <Card variant="glass" className="p-4">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
            Maximum Quoted Price
          </span>
          <div className="text-xl font-bold font-mono text-amber-400 mt-1">
            {formatINR(stats.max)}
          </div>
          <span className="text-xs text-muted-foreground mt-0.5 block">High configuration spec</span>
        </Card>
      </div>

      {/* Charts & Multi-Vendor Comparison Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Vendor Benchmark Chart */}
        <Card variant="glass">
          <CardHeader>
            <div>
              <CardTitle>Vendor Price Dispersion Across Makes</CardTitle>
              <CardDescription>Average, min, and max pricing by manufacturer</CardDescription>
            </div>
            <Badge variant="secondary" size="sm">
              Comparative
            </Badge>
          </CardHeader>

          <div className="h-64 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vendorBreakdown} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.4} />
                <XAxis dataKey="make" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} />
                <YAxis
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={v => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--border)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: 'var(--foreground)',
                  }}
                  formatter={(val: any) => [formatINR(Number(val)), '']}
                />
                <Bar dataKey="min" fill="#10b981" name="Min Price" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avg" fill="var(--primary)" name="Avg Price" radius={[4, 4, 0, 0]} />
                <Bar dataKey="max" fill="#f59e0b" name="Max Price" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Vendor Summary Table */}
        <Card variant="glass">
          <CardHeader>
            <div>
              <CardTitle>Manufacturer Benchmark Matrix</CardTitle>
              <CardDescription>Spread and discount positioning per vendor</CardDescription>
            </div>
          </CardHeader>

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-2.5 px-3">Manufacturer</th>
                  <th className="py-2.5 px-3 text-right">Avg Price</th>
                  <th className="py-2.5 px-3 text-right">Price Range (Min - Max)</th>
                  <th className="py-2.5 px-3 text-right">Quotes</th>
                  <th className="py-2.5 px-3 text-right">Variance vs Mean</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {vendorBreakdown.map(v => {
                  const variance = Math.round(((v.avg - stats.avg) / (stats.avg || 1)) * 100);
                  return (
                    <tr key={v.make} className="hover:bg-surface-elevated/60 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                      <td className="py-2.5 px-3 font-semibold text-foreground">{v.make}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-foreground">
                        {formatINR(v.avg)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-muted-foreground">
                        {formatINR(v.min)} — {formatINR(v.max)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{v.count}</td>
                      <td className="py-2.5 px-3 text-right">
                        <Badge
                          variant={variance <= 0 ? 'success' : 'warning'}
                          size="sm"
                        >
                          {variance > 0 ? `+${variance}%` : `${variance}%`}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Itemized Historical Quotations for This Specification */}
      <Card variant="glass">
        <CardHeader>
          <div>
            <CardTitle>Historical Quotation Traceability ({matchedQuotes.length} Records)</CardTitle>
            <CardDescription>Exact quoted records contributing to current statistical benchmarks</CardDescription>
          </div>
        </CardHeader>

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider bg-surface-elevated/60">
                <th className="py-3 px-3">Make</th>
                <th className="py-3 px-3">Model / Code</th>
                <th className="py-3 px-3">Size</th>
                <th className="py-3 px-3">Range</th>
                <th className="py-3 px-3">Quote Ref</th>
                <th className="py-3 px-3">Quote Date</th>
                <th className="py-3 px-3 text-right">Unit Price (INR)</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {matchedQuotes.map((rec, i) => (
                <tr key={i} className="hover:bg-surface-elevated/60 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <td className="py-3 px-3 font-semibold text-foreground">{rec.Make}</td>
                  <td className="py-3 px-3 font-mono text-muted-foreground max-w-[180px] truncate" title={rec.Model || ''}>
                    {rec.Model || '—'}
                  </td>
                  <td className="py-3 px-3 text-foreground font-medium">{rec.Size || '—'}</td>
                  <td className="py-3 px-3 text-muted-foreground">{rec.Range || '—'}</td>
                  <td className="py-3 px-3 font-mono text-xs">{rec['Quote Ref']}</td>
                  <td className="py-3 px-3 font-mono text-muted-foreground">{formatDate(rec['Quote Date'])}</td>
                  <td className="py-3 px-3 text-right font-mono font-bold text-foreground">
                    {formatINR(rec['Price INR'])}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <Button
                      variant="primary"
                      size="sm"
                      className="h-7 text-xs px-2.5"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => addItem(rec, 'quotation')}
                    >
                      Select
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Similar Historical Quotations (Same Type & Nominal Size Core) */}
      {similarQuotes.length > 0 && (
        <Card variant="glass">
          <CardHeader>
            <div>
              <CardTitle>Similar Historical Quotes (Cross-Rating Comparison)</CardTitle>
              <CardDescription>
                Quotations sharing nominal size core <code>{targetCoreSize}</code> across other pressure ratings (150#, 300#, 600#)
              </CardDescription>
            </div>
            <Badge variant="neutral" size="sm">
              {similarQuotes.length} Alternative Quotes
            </Badge>
          </CardHeader>

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-2.5 px-3">Make</th>
                  <th className="py-2.5 px-3">Size & Rating</th>
                  <th className="py-2.5 px-3">Range</th>
                  <th className="py-2.5 px-3">Quote Ref</th>
                  <th className="py-2.5 px-3 text-right">Quoted Price</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {similarQuotes.map((rec, i) => (
                  <tr key={i} className="hover:bg-surface-elevated/60 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <td className="py-2.5 px-3 font-semibold text-foreground">{rec.Make}</td>
                    <td className="py-2.5 px-3 text-accent font-medium">{rec.Size}</td>
                    <td className="py-2.5 px-3 text-muted-foreground">{rec.Range || '—'}</td>
                    <td className="py-2.5 px-3 font-mono text-xs">{rec['Quote Ref']}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-foreground">
                      {formatINR(rec['Price INR'])}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="h-7 text-xs px-2.5"
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                        onClick={() => addItem(rec, 'quotation')}
                      >
                        Add
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
