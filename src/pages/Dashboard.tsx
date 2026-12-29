// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router-dom';
import { quotationsApi, ocrApi, settingsApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { IndustrialOrb } from '../components/3d/IndustrialOrb';
import { formatINR, formatNumber } from '../lib/utils';
import {
  FileText,
  Users,
  Cpu,
  TrendingUp,
  FileUp,
  Search,
  SlidersHorizontal,
  ArrowUpRight,
  Sparkles,
  FolderKanban,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts';

export const Dashboard: React.FC = () => {
  const { user, canImport, project, openProjectSwitcher } = useAuth();
  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'administrator';
  const hasImportAccess = isAdmin || canImport;

  // 1. Fetch System Settings & Branding
  const { data: settings } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => settingsApi.getSettings(),
  });

  // 2. Fetch Primary Quotation Database
  const { data: dbData, isLoading: isDbLoading } = useQuery({
    queryKey: ['quotations-data'],
    queryFn: () => quotationsApi.getData(),
  });

  // 3. Fetch OCR Documents (only if user has import/pipeline access)
  const { data: ocrData, isLoading: isOcrLoading } = useQuery({
    queryKey: ['ocr-documents'],
    queryFn: () => ocrApi.getDocuments(),
    enabled: hasImportAccess,
  });

  const rows = dbData?.rows || [];
  const ocrDocs = ocrData?.documents || [];

  // Metrics calculation
  const totalQuotes = rows.length;
  const uniqueVendors = Array.from(new Set(rows.map(r => r.Make).filter(Boolean)));
  const prices = rows.map(r => Number(r['Price INR'])).filter(p => !isNaN(p) && p > 0);
  const avgPrice = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : 0;
  const pendingOcr = ocrDocs.filter(d => d.status === 'needs_review').length;

  // Historical trend data (group by date)
  const dateMap: Record<string, { date: string; avg: number; count: number; total: number }> = {};
  rows.forEach(r => {
    const d = r['Quote Date'] || 'Recent';
    const p = Number(r['Price INR']) || 0;
    if (p > 0) {
      if (!dateMap[d]) dateMap[d] = { date: d, avg: 0, count: 0, total: 0 };
      dateMap[d].count += 1;
      dateMap[d].total += p;
    }
  });

  const trendData = Object.values(dateMap)
    .map(x => ({ date: x.date, avg: Math.round(x.total / x.count), count: x.count }))
    .slice(0, 10);

  // Vendor distribution data
  const vendorCounts: Record<string, number> = {};
  rows.forEach(r => {
    const v = r.Make || 'Other';
    vendorCounts[v] = (vendorCounts[v] || 0) + 1;
  });
  const vendorData = Object.entries(vendorCounts)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const DONUT_COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899'];

  // Instrument category data
  const typeCounts: Record<string, number> = {};
  rows.forEach(r => {
    const t = r['Instrument Type'] || 'Other';
    typeCounts[t] = (typeCounts[t] || 0) + 1;
  });
  const categoryData = Object.entries(typeCounts)
    .map(([name, count]) => ({
      name: name.length > 18 ? name.slice(0, 16) + '...' : name,
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return (
    <div className="space-y-6 text-left">
      {/* Hero / Overview Header with Prominent Company Logo */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 p-6 rounded-xl glass-card border border-white/[0.09] metallic-edge shadow-md relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 z-10">
          {/* Prominent Company Brand Logo */}
          {settings?.logoUrl ? (
            <div className="bg-white rounded-xl px-4 py-2 shadow-sm border border-white/70 flex items-center justify-center h-16 w-52 sm:w-60 shrink-0 transition-transform motion-reduce:transition-none motion-reduce:transform-none hover:scale-105">
              <img
                src={settings.logoUrl}
                alt={settings.companyName || 'Company Logo'}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white shadow-lg shadow-primary/30 shrink-0 metallic-edge">
              <svg className="w-8 h-8 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
                <circle cx="12" cy="12" r="3" fill="currentColor" />
              </svg>
            </div>
          )}

          {/* Company Identity & Stream Status */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                {settings?.shortName || 'QIN'} Intelligence Stream Active
              </span>
              {settings?.currency && (
                <Badge variant="outline" size="sm">
                  Currency: {settings.currency}
                </Badge>
              )}
              {settings?.timezone && (
                <Badge variant="outline" size="sm">
                  {settings.timezone}
                </Badge>
              )}
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
              {settings?.companyName || 'Quotation Intelligence Hub'}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl">
              {settings?.tagline ||
                'Real-time commercial price indexing, deep configuration analysis, and AI-assisted PDF quotation review.'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 z-10 shrink-0">
          <NavLink to="/search">
            <Button variant="primary" size="sm" leftIcon={<Search className="w-4 h-4" />}>
              Search Database
            </Button>
          </NavLink>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openProjectSwitcher}
            leftIcon={<FolderKanban className="w-4 h-4 text-primary" />}
          >
            {project?.projectName ? `Project: ${project.projectName}` : 'Switch Project'}
          </Button>
          {hasImportAccess && (
            <NavLink to="/import">
              <Button variant="secondary" size="sm" leftIcon={<FileUp className="w-4 h-4" />}>
                Import Quotation PDF
              </Button>
            </NavLink>
          )}
        </div>
      </div>

      {/* Primary KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1 */}
        <Card variant="glass" className="relative overflow-hidden group hover:border-primary/40 transition-colors motion-reduce:transition-none">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Total Line Items
            </span>
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-semibold font-heading text-foreground tabular-nums">
              {isDbLoading ? '...' : formatNumber(totalQuotes)}
            </div>
            <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
              <span className="text-emerald-400 font-medium">{formatNumber(totalQuotes)} Items</span> in 1 Quotation & 1 PO
            </div>
          </div>
        </Card>

        {/* Card 2 */}
        <Card variant="glass" className="relative overflow-hidden group hover:border-secondary/40 transition-colors motion-reduce:transition-none">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Active Manufacturers
            </span>
            <div className="p-2 rounded-xl bg-secondary/10 text-secondary">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-semibold font-heading text-foreground tabular-nums">
              {isDbLoading ? '...' : uniqueVendors.length}
            </div>
            <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1 truncate" title={uniqueVendors.join(', ')}>
              <span>{uniqueVendors.length > 0 ? uniqueVendors.join(', ') : 'Endress+Hauser'}</span>
            </div>
          </div>
        </Card>

        {/* Card 3 */}
        <Card variant="glass" className="relative overflow-hidden group hover:border-emerald-500/40 transition-colors motion-reduce:transition-none">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Detailed Configurations
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <Cpu className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-semibold font-heading text-foreground tabular-nums">
              {isDbLoading ? '...' : formatNumber(dbData?.analysisCount || 0)}
            </div>
            <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
              <span className="text-emerald-400 font-medium">Full datasheets</span> with technical specifications
            </div>
          </div>
        </Card>

        {/* Card 4 - Context-aware based on user role/permissions */}
        {hasImportAccess ? (
          <Card variant="glass" className="relative overflow-hidden group hover:border-amber-500/40 transition-colors motion-reduce:transition-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Pending OCR Review
              </span>
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                <FileUp className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-semibold font-heading text-foreground tabular-nums">
                {isOcrLoading ? '...' : pendingOcr}
              </div>
              <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                {pendingOcr > 0 ? (
                  <span className="text-amber-400 font-medium">Awaiting engineer verification</span>
                ) : (
                  <span className="text-emerald-400 font-medium">All imports approved</span>
                )}
              </div>
            </div>
          </Card>
        ) : (
          <Card variant="glass" className="relative overflow-hidden group hover:border-primary/40 transition-colors motion-reduce:transition-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Average Unit Price
              </span>
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-semibold font-heading text-foreground tabular-nums">
                {isDbLoading ? '...' : formatINR(avgPrice)}
              </div>
              <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                <span className="text-emerald-400 font-medium">Standard baseline</span> across active quotes
              </div>
            </div>
          </Card>
        )}
      </div>

      {/* 3D Centerpiece Showcase & Live Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: 3D Centerpiece Banner + Historical Trends */}
        <div className="lg:col-span-2 space-y-6">
          {/* 3D Visual Card */}
          <Card variant="elevated" metallic className="relative overflow-hidden p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-6">
              <div className="space-y-3 z-10">
                <Badge variant="primary" size="sm">
                  <Sparkles className="w-3 h-3 mr-1" /> Multi-Attribute Matrix
                </Badge>
                <h3 className="font-heading text-xl font-semibold text-foreground">
                  Smart Engineering Normalization
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  QIN automatically strips nominal size ratings (e.g. converting <code>3", 150#</code> to nominal{' '}
                  <code>3</code>) to benchmark 150#, 300#, and 600# pressure classes side-by-side with zero manual conversions.
                </p>
                <div className="pt-2 flex items-center gap-3">
                  <NavLink to="/price-intelligence">
                    <Button variant="outline" size="sm" rightIcon={<ArrowUpRight className="w-3.5 h-3.5" />}>
                      Compare Specs
                    </Button>
                  </NavLink>
                  <NavLink to="/analysis">
                    <Button variant="ghost" size="sm" rightIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}>
                      Datasheets
                    </Button>
                  </NavLink>
                </div>
              </div>

              {/* 3D Canvas */}
              <div className="relative flex items-center justify-center">
                <IndustrialOrb className="w-full h-44 sm:h-52" />
              </div>
            </div>
          </Card>

          {/* Historical Trend Chart */}
          <Card variant="glass">
            <CardHeader>
              <div>
                <CardTitle>Historical Price Trends</CardTitle>
                <CardDescription>Average quotation price progression over recent quotes</CardDescription>
              </div>
              <Badge variant="secondary" size="sm">
                INR Currency
              </Badge>
            </CardHeader>

            <div className="h-64 w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="colorAvg" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} />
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
                    formatter={(val: any) => [formatINR(Number(val)), 'Average Price']}
                  />
                  <Area
                    type="monotone"
                    dataKey="avg"
                    stroke="var(--primary)"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#colorAvg)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Right Col: Vendor Share & Recent Ingestion Activity */}
        <div className="space-y-6">
          {/* Vendor Share Donut */}
          <Card variant="glass">
            <CardHeader>
              <div>
                <CardTitle>Vendor Distribution</CardTitle>
                <CardDescription>Top quoted manufacturers</CardDescription>
              </div>
            </CardHeader>

            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={vendorData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {vendorData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={DONUT_COLORS[index % DONUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--surface-elevated)',
                      borderColor: 'var(--border)',
                      borderRadius: '10px',
                      fontSize: '11px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-3 space-y-1.5 border-t border-border pt-3">
              {vendorData.map((v, i) => (
                <div key={v.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                    />
                    <span className="font-medium text-foreground truncate">{v.name}</span>
                  </div>
                  <span className="text-muted-foreground font-mono">{v.value} quotes</span>
                </div>
              ))}
            </div>
          </Card>

          {/* Right Column Ingestion / Catalog Stream */}
          {hasImportAccess ? (
            <Card variant="glass">
              <CardHeader>
                <div>
                  <CardTitle>Recent PDF Ingestion</CardTitle>
                  <CardDescription>Vendor quotes awaiting verification</CardDescription>
                </div>
                <NavLink to="/import" className="text-xs text-primary hover:underline font-medium">
                  View All
                </NavLink>
              </CardHeader>

              <div className="space-y-2.5 mt-2">
                {ocrDocs.slice(0, 3).map(doc => (
                  <div
                    key={doc.id}
                    className="p-3 rounded-xl bg-surface border border-border hover:border-primary/40 transition-colors motion-reduce:transition-none flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-xs text-foreground truncate">{doc.vendor}</div>
                      <div className="text-xs text-muted-foreground truncate">{doc.filename}</div>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge
                          variant={
                            doc.status === 'approved'
                              ? 'success'
                              : doc.status === 'needs_review'
                                ? 'warning'
                                : 'neutral'
                          }
                          size="sm"
                        >
                          {doc.status.replace('_', ' ')}
                        </Badge>
                        <span className="text-xs text-muted-foreground font-mono">
                          {doc.overallConfidence}% OCR
                        </span>
                      </div>
                    </div>

                    <NavLink to={`/import?id=${doc.id}`}>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:translate-y-px motion-reduce:transform-none disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Review
                      </Button>
                    </NavLink>
                  </div>
                ))}
              </div>
            </Card>
          ) : (
            <Card variant="glass">
              <CardHeader>
                <div>
                  <CardTitle>Recent Catalog Quotes</CardTitle>
                  <CardDescription>Latest indexed vendor quotations</CardDescription>
                </div>
                <NavLink to="/search" className="text-xs text-primary hover:underline font-medium">
                  Explore All
                </NavLink>
              </CardHeader>

              <div className="space-y-2.5 mt-2">
                {rows.slice(0, 3).map((q, idx) => (
                  <div
                    key={q.id || idx}
                    className="p-3 rounded-xl bg-surface border border-border hover:border-primary/40 transition-colors motion-reduce:transition-none flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-xs text-foreground truncate">
                        {q.Make} — {q['Instrument Type'] || q.Model || 'Instrument'}
                      </div>
                      <div className="text-xs text-muted-foreground truncate font-mono">
                        Ref: {q['Quote Ref'] || '—'}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="outline" size="sm">
                          {q.Size || 'Standard'}
                        </Badge>
                        <span className="text-xs font-mono font-semibold text-primary tabular-nums">
                          {formatINR(Number(q['Price INR']) || 0)}
                        </span>
                      </div>
                    </div>

                    <NavLink to="/search">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:translate-y-px motion-reduce:transform-none disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        View
                      </Button>
                    </NavLink>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Instrument Categories Bar Chart */}
      <Card variant="glass">
        <CardHeader>
          <div>
            <CardTitle>Instrument Category Breakdown</CardTitle>
            <CardDescription>Frequency of quoted instrument and valve types</CardDescription>
          </div>
          <NavLink to="/search">
            <Button variant="outline" size="sm" rightIcon={<Search className="w-3.5 h-3.5" />}>
              Explore All Categories
            </Button>
          </NavLink>
        </CardHeader>

        <div className="h-56 w-full mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
              <XAxis
                dataKey="name"
                stroke="var(--muted-foreground)"
                fontSize={11}
                tickLine={false}
                interval={0}
                angle={-15}
                textAnchor="end"
              />
              <YAxis stroke="var(--muted-foreground)" fontSize={11} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                  borderRadius: '10px',
                  fontSize: '11px',
                }}
              />
              <Bar dataKey="count" fill="var(--primary)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};
