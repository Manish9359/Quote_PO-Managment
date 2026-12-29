import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  LayoutDashboard,
  FileUp,
  Building2,
  Sliders,
  ShoppingCart,
  Bookmark,
  ShieldCheck,
  User,
  ArrowRight,
  CornerDownLeft,
  X,
} from 'lucide-react';
import { quotationsApi } from '../../api/endpoints';
import { QuotationRecord } from '../../api/types';

interface NavAction {
  id: string;
  label: string;
  subtitle: string;
  to: string;
  icon: React.ReactNode;
}

const NAV_ACTIONS: NavAction[] = [
  { id: 'nav-dash', label: 'Dashboard', subtitle: 'Executive KPIs & procurement overview', to: '/', icon: <LayoutDashboard className="w-4 h-4 text-primary" /> },
  { id: 'nav-search', label: 'Procurement Database', subtitle: 'Unified mixed Quotes, POs & SOs table', to: '/search', icon: <Search className="w-4 h-4 text-primary" /> },
  { id: 'nav-import', label: 'Document Import & OCR', subtitle: 'Upload & verify vendor PDFs with Docling', to: '/import', icon: <FileUp className="w-4 h-4 text-primary" /> },
  { id: 'nav-vendors', label: 'Vendor 360 & Vault', subtitle: 'Supplier dossiers, ratings & original PDFs', to: '/vendors', icon: <Building2 className="w-4 h-4 text-primary" /> },
  { id: 'nav-analysis', label: 'Engineering Analysis', subtitle: 'Technical specs & bill of materials', to: '/analysis', icon: <Sliders className="w-4 h-4 text-primary" /> },
  { id: 'nav-reports', label: 'Selection Cart & Reports', subtitle: 'Configure quantities & print proposals', to: '/reports', icon: <ShoppingCart className="w-4 h-4 text-primary" /> },
  { id: 'nav-saved', label: 'Saved Searches', subtitle: 'Re-run pinned procurement queries', to: '/saved', icon: <Bookmark className="w-4 h-4 text-primary" /> },
  { id: 'nav-audit', label: 'Audit Logs', subtitle: 'Security & document approval trail', to: '/audit', icon: <ShieldCheck className="w-4 h-4 text-primary" /> },
  { id: 'nav-profile', label: 'Profile & Settings', subtitle: 'Account, theme & preferences', to: '/profile', icon: <User className="w-4 h-4 text-primary" /> },
];

const CONTROL_INTERACTION =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50';

export const CommandPalette: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [recordHits, setRecordHits] = useState<QuotationRecord[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  // Global Ctrl+K / Cmd+K shortcut + custom trigger event from TopNav
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(prev => !prev);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    const onOpenTrigger = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('open-command-palette', onOpenTrigger);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('open-command-palette', onOpenTrigger);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setRecordHits([]);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  // Debounced live search across Quotations / POs / SOs
  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setRecordHits([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await quotationsApi.searchPaginated({ q: query.trim(), limit: 5, page: 1 });
        setRecordHits(res.rows || []);
      } catch {
        setRecordHits([]);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [open, query]);

  const filteredNav = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV_ACTIONS;
    return NAV_ACTIONS.filter(
      a => a.label.toLowerCase().includes(q) || a.subtitle.toLowerCase().includes(q)
    );
  }, [query]);

  const combinedItems = useMemo(() => {
    const navs = filteredNav.map(n => ({ kind: 'nav' as const, item: n }));
    const recs = recordHits.map((r, idx) => ({ kind: 'record' as const, item: r, idx }));
    return [...navs, ...recs];
  }, [filteredNav, recordHits]);

  useEffect(() => {
    setActiveIdx(0);
  }, [combinedItems.length]);

  const handleSelect = (entry: (typeof combinedItems)[number]) => {
    setOpen(false);
    if (entry.kind === 'nav') {
      navigate(entry.item.to);
    } else {
      const ref = entry.item.po_number || entry.item['Quote Ref'] || entry.item.Model || '';
      navigate(`/search?q=${encodeURIComponent(ref)}`);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 animate-row-enter motion-reduce:animate-none"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label="Close command palette backdrop"
        className={`fixed inset-0 bg-black/70 cursor-default ${CONTROL_INTERACTION}`}
      />
      <div className="relative z-10 w-full max-w-xl rounded-xl bg-surface-elevated border border-white/[0.12] shadow-lg overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-primary shrink-0" />
          <input
            ref={inputRef}
            type="text"
            aria-label="Search commands, quotes, POs, or vendors"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx(i => Math.min(combinedItems.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx(i => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && combinedItems[activeIdx]) {
                e.preventDefault();
                handleSelect(combinedItems[activeIdx]);
              }
            }}
            placeholder="Jump to page or search Quote Ref, PO #, SO #, Vendor..."
            className={`flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground rounded-lg px-1 py-0.5 ${CONTROL_INTERACTION}`}
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className={`p-1 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer ${CONTROL_INTERACTION}`}
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {combinedItems.length === 0 ? (
            <p className="py-8 text-xs text-muted-foreground px-3">No matching pages or records.</p>
          ) : (
            combinedItems.map((entry, idx) => {
              const isActive = idx === activeIdx;
              if (entry.kind === 'nav') {
                return (
                  <button
                    key={entry.item.id}
                    type="button"
                    onClick={() => handleSelect(entry)}
                    onMouseEnter={() => setActiveIdx(idx)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors motion-reduce:transition-none cursor-pointer ${CONTROL_INTERACTION} ${
                      isActive ? 'bg-primary/15 text-foreground' : 'text-muted-foreground hover:bg-surface'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {entry.item.icon}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">{entry.item.label}</p>
                        <p className="text-xs text-muted-foreground truncate">{entry.item.subtitle}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  </button>
                );
              }

              const r = entry.item;
              const docRef = r.po_number || r['Quote Ref'] || 'Record';
              return (
                <button
                  key={`rec-${entry.idx}-${docRef}`}
                  type="button"
                  onClick={() => handleSelect(entry)}
                  onMouseEnter={() => setActiveIdx(idx)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors motion-reduce:transition-none cursor-pointer ${CONTROL_INTERACTION} ${
                    isActive ? 'bg-primary/15 text-foreground' : 'text-muted-foreground hover:bg-surface'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-semibold text-foreground truncate">
                      {docRef} · {r.Make || r.Vendor || 'Vendor'}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {r['Instrument Type'] || 'Instrumentation'} {r.Model ? `(${r.Model})` : ''}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-primary shrink-0">Open</span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-white/[0.08] bg-surface/80 flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CornerDownLeft className="w-3 h-3" />
            <span>Enter to open · ↑↓ to navigate</span>
          </span>
          <span className="font-mono">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
