// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { quotationsApi, auditApi } from '../api/endpoints';
import { AnalysisRecord } from '../api/types';
import { useCart } from '../context/CartContext';
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { formatINR, cn } from '../lib/utils';
import {
  Plus,
  Eye,
  Search,
  Layers,
  ShieldCheck,
  Activity,
  Cpu,
} from 'lucide-react';

export const EngineeringAnalysis: React.FC = () => {
  const { addItem } = useCart();
  const [searchParams] = useSearchParams();
  const initialGroup = searchParams.get('group') || '';

  const { data: analysisData, isLoading } = useQuery({
    queryKey: ['analysis-data'],
    queryFn: () => quotationsApi.getAnalysis(),
  });

  const allRows: AnalysisRecord[] = useMemo(() => analysisData?.rows || [], [analysisData]);

  // Unique Analysis Groups
  const uniqueGroups = useMemo(() => {
    return Array.from(new Set(allRows.map(r => r['Analysis Group']).filter(Boolean))).sort();
  }, [allRows]);

  const [selectedGroup, setSelectedGroup] = useState<string>(initialGroup || 'ALL');
  const [keyword, setKeyword] = useState<string>('');
  const [selectedVariant, setSelectedVariant] = useState<AnalysisRecord | null>(null);
  const [compareList, setCompareList] = useState<AnalysisRecord[]>([]);

  // Auto-sync selectedGroup once data loads if set in query param
  useEffect(() => {
    if (initialGroup && uniqueGroups.includes(initialGroup)) {
      setSelectedGroup(initialGroup);
    }
  }, [uniqueGroups, initialGroup]);

  // Filtered rows for selected group
  const filteredVariants = useMemo(() => {
    return allRows.filter(r => {
      if (selectedGroup && selectedGroup !== 'ALL' && r['Analysis Group'] !== selectedGroup) return false;
      if (keyword.trim()) {
        const q = keyword.toLowerCase();
        const text = [
          r['Tag No.'],
          r.Make,
          r['Model / Technical'],
          r.Size,
          r['Rating / Class'],
          r.Service,
          r.Fluid,
          r['Body Material'],
          r['Actuator Model'],
          r.SOV,
          r['Quote Ref'],
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, selectedGroup, keyword]);

  // Toggle variant for comparison
  const toggleCompare = (rec: AnalysisRecord) => {
    const exists = compareList.some(c => c['Quote Ref'] === rec['Quote Ref'] && c['Tag No.'] === rec['Tag No.']);
    if (exists) {
      setCompareList(prev => prev.filter(c => !(c['Quote Ref'] === rec['Quote Ref'] && c['Tag No.'] === rec['Tag No.'])));
    } else {
      if (compareList.length >= 3) {
        alert('You can compare a maximum of 3 variants simultaneously.');
        return;
      }
      setCompareList(prev => [...prev, rec]);
    }
  };

  return (
    <div className="space-y-6 text-left">
      {/* Workspace Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-xl glass-card border border-white/[0.09] shadow-md metallic-edge">
        <div className="space-y-1">
          <Badge variant="primary" size="sm">
            Deep Technical Configuration Engine
          </Badge>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Engineering Analysis Workspace
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Explore 30+ engineering parameters across process instruments, valve trims, actuators, and hazardous approvals.
          </p>
        </div>

        {/* Group Selector & Quick Search */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-72">
            <Select aria-label="Option selection" label="Engineering Analysis Group"
              value={selectedGroup}
              onChange={e => setSelectedGroup(e.target.value)}
            >
              <option value="ALL">All Analysis Groups ({allRows.length} Total)</option>
              {uniqueGroups.map(g => {
                const count = allRows.filter(r => r['Analysis Group'] === g).length;
                return (
                  <option key={g} value={g}>
                    {g.replace(/_/g, ' ')} ({count})
                  </option>
                );
              })}
            </Select>
          </div>

          <div className="w-56">
            <Input label="Filter Specifications" aria-label="Filter Specifications"
              placeholder="Tag, Material, Actuator..."
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              leftIcon={<Search className="w-4 h-4 text-primary" />}
            />
          </div>
        </div>
      </div>

      {/* Quick Category Filter Pills */}
      {uniqueGroups.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <button
            type="button"
            onClick={() => setSelectedGroup('ALL')}
            className={cn(
              "px-3 py-1.5 rounded-xl font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap cursor-pointer flex items-center gap-1.5 border",
              selectedGroup === 'ALL'
                ? "bg-primary text-primary-foreground border-primary shadow-xs"
                : "bg-surface-muted/40 text-muted-foreground border-border/40 hover:text-foreground hover:bg-surface-muted/70"
            )}
          >
            <span>All Categories</span>
            <Badge variant="outline" size="sm" className="ml-1 text-xs bg-background/30">
              {allRows.length}
            </Badge>
          </button>
          {uniqueGroups.map(g => {
            const count = allRows.filter(r => r['Analysis Group'] === g).length;
            const isSel = selectedGroup === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGroup(g)}
                className={cn(
                  "px-3 py-1.5 rounded-xl font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap cursor-pointer flex items-center gap-1.5 border",
                  isSel
                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                    : "bg-surface-muted/40 text-muted-foreground border-border/40 hover:text-foreground hover:bg-surface-muted/70"
                )}
              >
                <span>{g.replace(/_/g, ' ')}</span>
                <Badge variant="outline" size="sm" className="ml-1 text-xs bg-background/30">
                  {count}
                </Badge>
              </button>
            );
          })}
        </div>
      )}

      {/* Side-by-Side Comparison Banner if items are selected for comparison */}
      {compareList.length > 0 && (
        <Card variant="glass" className="p-5 border-primary/40 bg-primary/5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-primary" />
              <h3 className="font-heading font-semibold text-foreground text-sm">
                Side-by-Side Specification Comparison ({compareList.length} Selected)
              </h3>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setCompareList([])}>
              Clear Comparison
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {compareList.map((rec, i) => (
              <div key={i} className="p-4 rounded-xl bg-surface border border-border space-y-3">
                <div className="flex items-center justify-between">
                  <Badge variant="secondary" size="sm">
                    {rec.Make}
                  </Badge>
                  <span className="font-mono font-bold text-foreground text-sm">
                    {formatINR(rec['Unit Price'])}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-foreground text-xs">{rec['Tag No.'] || 'Tag N/A'}</div>
                  <div className="font-mono text-xs text-muted-foreground truncate">{rec['Model / Technical']}</div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-border text-xs">
                  <div><span className="text-muted-foreground">Size & Rating:</span> {rec.Size} {rec['Rating / Class'] || ''}</div>
                  <div><span className="text-muted-foreground">Body Material:</span> {rec['Body Material'] || '—'}</div>
                  <div><span className="text-muted-foreground">Trim/Ball:</span> {rec['Ball Material'] || '—'}</div>
                  <div><span className="text-muted-foreground">Seat:</span> {rec['Seat Material'] || '—'}</div>
                  <div><span className="text-muted-foreground">Actuator:</span> {rec['Actuator Model'] || 'None'}</div>
                  <div><span className="text-muted-foreground">SOV / AFR:</span> {rec.SOV || '—'} / {rec.AFR || '—'}</div>
                  <div><span className="text-muted-foreground">Ex Approval:</span> {rec['Ex Approval'] || 'Standard'}</div>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  className="w-full mt-2"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => addItem(rec, 'variant')}
                >
                  Add to Cart
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Variants Grid Table */}
      <Card variant="glass">
        <CardHeader>
          <div>
            <CardTitle>
              {selectedGroup === 'ALL'
                ? 'All Engineering'
                : (selectedGroup || uniqueGroups[0] || '').replace(/_/g, ' ')}{' '}
              Configurations ({filteredVariants.length} Variants)
            </CardTitle>
            <CardDescription>
              Complete engineering datasheets extracted from vendor offers
            </CardDescription>
          </div>
          <span className="text-xs text-muted-foreground">
            Select up to 3 variants to compare side-by-side
          </span>
        </CardHeader>

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider bg-surface-elevated/70">
                <th className="py-3 px-3">Compare</th>
                <th className="py-3 px-3">Tag No.</th>
                <th className="py-3 px-3">Make</th>
                <th className="py-3 px-3">Model / Technical</th>
                <th className="py-3 px-3">Size / Rating</th>
                <th className="py-3 px-3">Service / Fluid</th>
                <th className="py-3 px-3">Body / Sensor Material</th>
                <th className="py-3 px-3">Protocol / Output</th>
                <th className="py-3 px-3 text-right">Unit Price</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-left px-6 text-muted-foreground">
                    Loading configuration database...
                  </td>
                </tr>
              ) : filteredVariants.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-left px-6 text-muted-foreground">
                    No engineering variants match your search in this group.
                  </td>
                </tr>
              ) : (
                filteredVariants.map((rec, i) => {
                  const isCompared = compareList.some(
                    c => c['Quote Ref'] === rec['Quote Ref'] && c['Tag No.'] === rec['Tag No.']
                  );
                  return (
                    <tr key={i} className="hover:bg-surface-elevated/60 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                      <td className="py-3 px-3">
                        <input type="checkbox" aria-label="Selection checkbox"
                          checked={isCompared}
                          onChange={() => toggleCompare(rec)}
                          className="rounded-lg border-border text-primary cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-semibold text-foreground">{rec['Tag No.'] || '—'}</td>
                      <td className="py-3 px-3">
                        <Badge variant="secondary" size="sm">
                          {rec.Make}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 font-mono text-muted-foreground max-w-[200px] truncate" title={rec['Model / Technical'] || ''}>
                        {rec['Model / Technical'] || '—'}
                      </td>
                      <td className="py-3 px-3 font-medium text-foreground">
                        {rec.Size} {rec['Rating / Class'] ? `/ ${rec['Rating / Class']}` : ''}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">
                        {rec.Service || rec.Fluid || '—'}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">{rec['Body Material'] || '—'}</td>
                      <td className="py-3 px-3 text-muted-foreground">
                        {rec.Protocol ? (
                          <span className="font-mono text-xs text-foreground/90">{rec.Protocol}</span>
                        ) : rec['Ex Approval'] ? (
                          <span className="font-mono text-xs text-foreground/90">{rec['Ex Approval']}</span>
                        ) : rec['Actuator Model'] ? (
                          <span>{rec['Actuator Model']}{rec.SOV ? ` (SOV: ${rec.SOV})` : ''}</span>
                        ) : (
                          '4-20mA HART'
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-foreground">
                        {formatINR(rec['Unit Price'])}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex justify-center items-center gap-1.5">
                          <button
                            onClick={() => {
                              setSelectedVariant(rec);
                              auditApi.logActivity({
                                action: 'VIEW_ANALYSIS_VARIANT',
                                detail: `Inspected engineering configuration for tag ${rec['Tag No.']} (${rec.Make})`,
                                selectedQuotation: rec,
                              });
                            }}
                            className="p-1 rounded-lg text-muted-foreground hover:text-foreground transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            title="View Full Datasheet"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => addItem(rec, 'variant')}
                            className="p-1 rounded-lg text-primary hover:bg-primary/20 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            title="Add Variant to Cart"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Full Engineering Datasheet Modal */}
      {selectedVariant && (
        <Modal
          isOpen={Boolean(selectedVariant)}
          onClose={() => setSelectedVariant(null)}
          maxWidth="4xl"
          title={`Engineering Datasheet — ${selectedVariant['Tag No.'] || selectedVariant.Make}`}
          description={`Group: ${selectedVariant['Analysis Group']} | Quote Reference: ${selectedVariant['Quote Ref']} | Source Sheet: ${selectedVariant['Source Sheet'] || 'N/A'}`}
        >
          <div className="space-y-6 text-left text-xs max-h-[75vh] overflow-y-auto pr-1">
            {/* Commercial Summary Banner */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-primary/15 via-secondary/15 to-primary/15 border border-primary/25 flex items-center justify-between">
              <div>
                <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                  Quoted Variant Price
                </span>
                <div className="text-2xl font-bold font-mono text-foreground mt-0.5">
                  {formatINR(selectedVariant['Unit Price'])}
                </div>
                <span className="text-xs text-muted-foreground">Qty: {selectedVariant.Qty || 1} | Total: {formatINR(selectedVariant['Total Price'] || selectedVariant['Unit Price'])}</span>
              </div>
              <Button
                variant="primary"
                size="md"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={() => {
                  addItem(selectedVariant, 'variant');
                  setSelectedVariant(null);
                }}
              >
                Add Variant to Selection
              </Button>
            </div>

            {/* Section 1: Process Parameters & Operating Conditions */}
            <div className="space-y-2">
              <h4 className="font-heading text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5 text-primary">
                <Activity className="w-3.5 h-3.5" /> Process & Operating Parameters
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Fluid Name</span>
                  <span className="font-semibold text-foreground">{selectedVariant.Fluid || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Fluid State</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Fluid State'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Operating Pressure</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Operating Pressure'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Design Pressure</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Design Pressure'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Operating Temperature</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Operating Temperature'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Design Temperature</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Design Temperature'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Flow / Range</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Flow / Range'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Fail Position</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Fail Position'] || '—'}</span>
                </div>
              </div>
            </div>

            {/* Section 2: Metallurgy, Construction & Trim */}
            <div className="space-y-2">
              <h4 className="font-heading text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5 text-secondary">
                <Cpu className="w-3.5 h-3.5" /> Metallurgy & Construction Materials
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Body Material</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Body Material'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Ball / Plug Material</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Ball Material'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Stem Material</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Stem Material'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Seat Material</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Seat Material'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">End Connection</span>
                  <span className="font-semibold text-foreground">{selectedVariant['End Connection'] || '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Extended Stem</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Extended Stem'] || '—'}</span>
                </div>
              </div>
            </div>

            {/* Section 3: Electronics, Protocol & Accessories Package */}
            <div className="space-y-2">
              <h4 className="font-heading text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5 text-accent">
                <ShieldCheck className="w-3.5 h-3.5" /> Output Protocol, Hazardous Approval & Assembly
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Output Protocol</span>
                  <span className="font-semibold text-foreground">{selectedVariant.Protocol || '4-20mA HART'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Hazardous Approval</span>
                  <span className="font-semibold text-foreground">{selectedVariant['Ex Approval'] || 'ATEX / IECEx'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Assembly / Ingress</span>
                  <span className="font-semibold text-foreground">{selectedVariant.Assembly || 'Integral (IP66/67)'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface border border-border">
                  <span className="text-muted-foreground block text-xs">Actuator / SOV</span>
                  <span className="font-semibold text-foreground">
                    {selectedVariant['Actuator Model'] && selectedVariant['Actuator Model'] !== 'N/A (Transmitter)'
                      ? `${selectedVariant['Actuator Model']}${selectedVariant.SOV ? ` (${selectedVariant.SOV})` : ''}`
                      : 'Transmitter'}
                  </span>
                </div>
              </div>
            </div>

            {/* Full Model Description */}
            <div className="p-3 rounded-xl bg-surface border border-border space-y-1">
              <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Model / Technical Specification</span>
              <div className="font-mono text-xs break-all text-foreground">{selectedVariant['Model / Technical']}</div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
