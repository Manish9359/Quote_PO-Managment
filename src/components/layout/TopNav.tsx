import React, { useState, useRef, useEffect, useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  Palette,
  Briefcase,
  ShoppingCart,
  User as UserIcon,
  Eye,
  Check,
  ChevronDown,
  Search,
  X,
  ArrowRight,
  Tag,
  LogOut,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { settingsApi, quotationsApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useTheme, ThemePreset } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { Badge } from '../ui/Badge';
import { cn } from '../../lib/utils';

interface TopNavProps {
  onOpenMobileSidebar: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({ onOpenMobileSidebar }) => {
  const { user, project, logout, openProjectSwitcher } = useAuth();
  const { theme, setTheme, themePresets, highContrast, toggleHighContrast } = useTheme();
  const { data: settingsData } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => settingsApi.getSettings(),
  });
  const { data: quotesData } = useQuery({
    queryKey: ['quotations-data'],
    queryFn: () => quotationsApi.getData(),
  });
  const { totalItems } = useCart();
  const location = useLocation();
  const navigate = useNavigate();

  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);

  const themeRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Focus search input on Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchFocused(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setIsThemeMenuOpen(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Reset keyboard selected item when search query changes
  useEffect(() => {
    setSelectedIndex(-1);
  }, [searchQuery]);

  // Quick matches for dropdown preview as user types (multi-token & normalized matching)
  const liveSearchResults = useMemo(() => {
    if (!searchQuery.trim() || searchQuery.trim().length < 2) return [];
    const query = searchQuery.toLowerCase().trim();
    const tokens = query.split(/\s+/).filter(Boolean);
    const normTokens = tokens.map(t => t.replace(/[^a-z0-9]/g, '')).filter(Boolean);
    const rows = quotesData?.rows || [];

    return rows.filter(r => {
      const tagsStr = Array.isArray(r.tags) ? r.tags.join(' ') : (r.tags || r.Tags || '');
      const haystack = [
        r['Instrument Type'],
        r.Make,
        r.Model,
        r.Description,
        r.Vendor,
        r['Vendor Name'],
        r['Quote Ref'],
        r.so_number,
        r['SO Number'],
        r['SO No'],
        r.po_number,
        r['PO Number'],
        tagsStr,
        r.order_code,
        r['Order Code'],
        r.Remarks,
        r.Size,
        r.Range,
        r.Protocol,
        r.Buyer,
        Array.isArray(r.sub_items)
          ? r.sub_items
              .map((s: any) => `${s?.model || ''} ${s?.description || ''} ${s?.order_code || ''} ${Array.isArray(s?.tags) ? s.tags.join(' ') : ''}`)
              .join(' ')
          : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const normHaystack = haystack.replace(/[^a-z0-9]/g, '');

      return tokens.every((token, i) => {
        if (haystack.includes(token)) return true;
        const nt = normTokens[i];
        if (nt && normHaystack.includes(nt)) return true;
        return false;
      });
    }).slice(0, 8);
  }, [searchQuery, quotesData]);

  const handleSelectResult = (item: any) => {
    setIsSearchFocused(false);
    const targetQuery = item.order_code || item.Model || item['Quote Ref'] || searchQuery.trim();
    navigate(`/search?q=${encodeURIComponent(targetQuery)}`);
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSearchFocused(false);
    if (!searchQuery.trim()) {
      navigate('/search');
      return;
    }
    navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const routeTitles: Record<string, string> = {
    '/': 'Executive Dashboard',
    '/search': 'Quotation Search & Historical Grid',
    '/price-intelligence': 'Price Intelligence & Statistical Benchmarks',
    '/analysis': 'Engineering & Technical Configurations',
    '/import': 'Vendor Document Import & OCR Workspace',
    '/saved-searches': 'Saved Searches & Query Templates',
    '/reports': 'Selection Cart & Formal Export Builder',
    '/audit': 'System Audit & Activity Logger',
    '/projects': 'Project & SO Workspace Tracking',
    '/admin': 'Administration & Identity Studio',
    '/profile': 'Engineer Profile & Preferences',
  };

  const currentTitle = routeTitles[location.pathname] || 'Quotation Intelligence';

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-4 sm:px-6 bg-surface/75 backdrop-blur-2xl border-b border-white/[0.08] shadow-xs metallic-edge transition-colors motion-reduce:transition-none">
      {/* Left: Mobile Toggle & Page Title */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-elevated transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {settingsData?.logoUrl && (
          <div className="lg:hidden bg-white rounded-lg px-2 py-0.5 border border-white/60 shadow-xs w-24 h-7 flex items-center justify-center shrink-0">
            <img src={settingsData.logoUrl} alt="Logo" className="w-full h-full object-contain" />
          </div>
        )}

        <div>
          <div className="text-xs font-medium text-muted-foreground hidden sm:block">
            <span>{settingsData?.shortName || settingsData?.companyName || 'QIN Enterprise'}</span>
            <span className="mx-1.5 opacity-40">/</span>
            <span className="text-foreground/80">{currentTitle}</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight leading-tight">
            {currentTitle}
          </h2>
        </div>
      </div>

      {/* Center: Global Search Bar with Live Preview */}
      <div className="flex-1 max-w-md mx-4 hidden md:block relative" ref={searchContainerRef}>
        <form onSubmit={handleSearchSubmit} className="relative w-full">
          <input
            ref={searchInputRef}
            type="text"
            aria-label="Global search for quotes, models, specs, tags, and orders"
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setIsSearchFocused(true);
            }}
            onFocus={() => setIsSearchFocused(true)}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                setIsSearchFocused(false);
                searchInputRef.current?.blur();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (liveSearchResults.length > 0) {
                  setSelectedIndex(prev => (prev < liveSearchResults.length - 1 ? prev + 1 : 0));
                }
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (liveSearchResults.length > 0) {
                  setSelectedIndex(prev => (prev > 0 ? prev - 1 : liveSearchResults.length - 1));
                }
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (selectedIndex >= 0 && selectedIndex < liveSearchResults.length) {
                  handleSelectResult(liveSearchResults[selectedIndex]);
                } else {
                  handleSearchSubmit();
                }
              }
            }}
            placeholder="Search quotes, model codes, specs, tags, SO, PO..."
            className="w-full pl-9 pr-16 py-1.5 rounded-xl bg-surface/70 border border-white/[0.12] hover:border-primary/50 focus:border-primary focus:bg-surface text-xs text-foreground placeholder:text-muted-foreground/70 transition-colors motion-reduce:transition-none shadow-inner focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <Search className="w-3.5 h-3.5 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />

          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear search input"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="text-muted-foreground hover:text-foreground p-0.5 rounded-lg cursor-pointer transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="px-1.5 py-0.5 rounded-lg bg-surface-muted text-xs font-mono border border-border text-muted-foreground pointer-events-none">
                Ctrl K
              </kbd>
            )}
          </div>
        </form>

        {/* Live Search Quick Results Dropdown */}
        {isSearchFocused && searchQuery.trim().length >= 2 && (
          <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-[620px] max-w-[94vw] rounded-xl bg-surface-elevated border border-border shadow-[0_25px_60px_-15px_rgba(0,0,0,0.98)] z-50 overflow-hidden text-foreground animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-4 py-2.5 bg-surface border-b border-border flex items-center justify-between select-none">
              <div className="flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-semibold text-foreground">
                  Matching Instruments & Quotes
                </span>
                <span className="px-2 py-0.5 rounded-lg text-xs font-semibold bg-primary/15 text-primary border border-primary/30 font-mono">
                  {liveSearchResults.length} found
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
                <span>
                  <kbd className="px-1.5 py-0.5 rounded-lg bg-surface-muted text-xs font-mono text-foreground border border-border">↑↓</kbd> navigate
                </span>
                <span>
                  <kbd className="px-1.5 py-0.5 rounded-lg bg-surface-muted text-xs font-mono text-foreground border border-border">↵</kbd> select
                </span>
                <span>
                  <kbd className="px-1.5 py-0.5 rounded-lg bg-surface-muted text-xs font-mono text-foreground border border-border">esc</kbd> close
                </span>
              </div>
            </div>

            {/* Scrollable Results List */}
            {liveSearchResults.length > 0 ? (
              <div className="max-h-[360px] overflow-y-auto divide-y divide-white/[0.06] p-2 space-y-1 focus:outline-none">
                {liveSearchResults.map((item, idx) => {
                  const isSelected = selectedIndex === idx;
                  let tagsDisplay = '';
                  if (Array.isArray(item.tags) && item.tags.length > 0) {
                    tagsDisplay = item.tags.join(', ');
                  } else if (typeof item.tags === 'string' && item.tags.trim()) {
                    tagsDisplay = item.tags.trim();
                  } else if (item.Tags) {
                    tagsDisplay = String(item.Tags).trim();
                  }

                  const so = item.so_number || item['SO Number'] || item['SO No'];
                  const po = item.po_number || item['PO Number'] || item['PO No'];

                  return (
                    <button
                      key={item.id || idx}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => handleSelectResult(item)}
                      className={cn(
                        "w-full text-left p-3 rounded-lg border transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary flex flex-col gap-1.5 group cursor-pointer",
                        isSelected
                          ? "bg-primary/15 border-primary/40 shadow-xs ring-1 ring-primary/30"
                          : "hover:bg-white/[0.04] border-transparent"
                      )}
                    >
                      {/* Line 1: Type + Badges (left) and Price + Qty (right) */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="font-semibold text-xs text-white group-hover:text-primary transition-colors motion-reduce:transition-none">
                            {item['Instrument Type'] || 'Instrumentation'}
                          </span>
                          {item.Make && (
                            <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-surface-muted text-foreground border border-border font-medium">
                              {item.Make}
                            </span>
                          )}
                          {so && (
                            <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/30 font-medium">
                              SO: {so}
                            </span>
                          )}
                          {po && (
                            <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-medium">
                              PO: {po}
                            </span>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono text-xs font-bold text-emerald-400 tabular-nums">
                            {item['Price INR'] ? `₹${Number(item['Price INR']).toLocaleString('en-IN')}` : '—'}
                          </div>
                          <div className="text-xs text-muted-foreground tabular-nums">Qty: {item.Qty || 1}</div>
                        </div>
                      </div>

                      {/* Line 2: Model & Order Code & Quote Ref */}
                      <div className="flex items-center gap-3 text-xs text-muted-foreground font-mono">
                        {(item.order_code || item.Model) && (
                          <span className="text-foreground font-medium truncate">
                            {item.order_code ? `${item.order_code}` : item.Model}
                          </span>
                        )}
                        {item['Quote Ref'] && (
                          <span className="text-muted-foreground truncate">
                            Ref: {item['Quote Ref']}
                          </span>
                        )}
                      </div>

                      {/* Line 3: Tags if present */}
                      {tagsDisplay && (
                        <div className="flex items-center gap-1.5 text-xs text-primary font-mono bg-primary/10 px-2 py-0.5 rounded-lg border border-primary/20 w-fit max-w-full truncate">
                          <Tag className="w-3 h-3 text-primary shrink-0" />
                          <span className="truncate">Tags: {tagsDisplay}</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-muted-foreground space-y-1">
                <p className="font-medium text-foreground">No matching instruments found</p>
                <p className="text-xs text-muted-foreground">
                  No records match "{searchQuery}". Try searching by tag (e.g. FT-0101), order code, SO number (935), or manufacturer.
                </p>
              </div>
            )}

            {/* Footer */}
            <div className="p-2.5 bg-surface border-t border-border">
              <button
                type="button"
                onClick={() => handleSearchSubmit()}
                className="w-full py-2 px-4 rounded-lg bg-primary/15 hover:bg-primary/25 border border-primary/35 text-xs text-primary font-semibold flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer shadow-xs"
              >
                <span>View all {liveSearchResults.length} matching results in Quotation Search</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right: Actions, Project Badge, Theme Selector & User Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3.5">
        {/* Active Project Context Switcher */}
        <button
          type="button"
          onClick={openProjectSwitcher}
          className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-elevated/80 border border-white/[0.08] hover:border-primary/45 text-xs text-foreground/90 font-medium transition-colors motion-reduce:transition-none active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
          title={
            project?.projectName
              ? `Active: ${project.projectName}${project.soNumber ? ` (SO #${project.soNumber})` : ''} — Click to switch project`
              : 'Select or switch active Project / SO'
          }
        >
          <Briefcase className="w-3.5 h-3.5 text-primary shrink-0" />
          <span className="max-w-[140px] truncate">
            {project?.projectName || 'Select Project'}
          </span>
          {project?.soNumber && (
            <span className="font-mono text-primary">#{project.soNumber}</span>
          )}
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
        </button>

        {/* Theme Engine Dropdown */}
        <div className="relative" ref={themeRef}>
          <button
            type="button"
            onClick={() => setIsThemeMenuOpen(prev => !prev)}
            className="flex items-center gap-1.5 p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-elevated border border-white/[0.08] transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            title="Theme Engine"
            aria-label="Select Theme"
          >
            <Palette className="w-4 h-4 text-primary" />
            <ChevronDown className="w-3 h-3 opacity-60 hidden sm:block" />
          </button>

          {isThemeMenuOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl popover-surface p-3.5 z-50 text-left animate-row-enter motion-reduce:animate-none">
              <div className="text-xs font-bold text-foreground px-2 pb-2 mb-2 border-b border-border flex items-center justify-between">
                <span>Theme Presets</span>
                <span className="text-xs text-muted-foreground font-mono">5 Presets</span>
              </div>
              <div className="space-y-1.5">
                {themePresets.map(preset => {
                  const isSelected = theme === preset.id;
                  const [bgHex, accent1, accent2] = preset.colors;
                  const isLight = preset.id === 'arctic-light';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setTheme(preset.id as ThemePreset);
                        setIsThemeMenuOpen(false);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-left cursor-pointer border',
                        isSelected
                          ? 'bg-primary/15 text-foreground font-semibold border-primary/50'
                          : 'border-transparent text-foreground/85 hover:bg-surface-muted/70 hover:border-white/[0.08]'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Mini Theme UI & Gradient Preview Card */}
                        <div
                          className="w-14 h-9 rounded-lg border border-white/[0.15] overflow-hidden shrink-0 flex flex-col justify-between p-1.5"
                          style={{
                            background: `linear-gradient(145deg, ${bgHex} 55%, ${accent1}33 100%)`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="h-1.5 w-6 rounded-lg"
                              style={{ background: `linear-gradient(90deg, ${accent1}, ${accent2})` }}
                            />
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: accent2 }}
                            />
                          </div>
                          <div className="space-y-1">
                            <div
                              className={cn('h-1 w-9 rounded-lg', isLight ? 'bg-slate-900/25' : 'bg-white/25')}
                            />
                            <div
                              className={cn('h-1 w-6 rounded-lg', isLight ? 'bg-slate-900/15' : 'bg-white/15')}
                            />
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-semibold text-foreground">{preset.name}</span>
                            <span
                              className="w-4 h-1.5 rounded-lg shrink-0"
                              style={{ background: `linear-gradient(90deg, ${accent1}, ${accent2})` }}
                            />
                          </div>
                          <p className="text-xs text-muted-foreground truncate max-w-[165px]">
                            {preset.description}
                          </p>
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 pt-2.5 border-t border-border space-y-1.5">
                <button
                  type="button"
                  onClick={toggleHighContrast}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-foreground/85 hover:bg-surface-muted transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Eye className="w-3.5 h-3.5 text-primary" /> High Contrast
                  </span>
                  <Badge variant={highContrast ? 'primary' : 'outline'} size="sm">
                    {highContrast ? 'ON' : 'OFF'}
                  </Badge>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Command Palette Quick-Jump Trigger */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
          className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-muted-foreground hover:text-foreground bg-surface-elevated/70 hover:bg-surface-elevated border border-border/60 transition-colors motion-reduce:transition-none active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
          aria-label="Open Command Palette"
          title="Quick Jump (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5 text-primary" />
          <span>Quick Jump</span>
          <kbd className="font-mono text-xs px-1.5 py-0.5 rounded-lg bg-surface border border-border/70 text-muted-foreground">
            Ctrl+K
          </kbd>
        </button>

        {/* Selection Cart Quick Button */}
        <NavLink
          to="/reports"
          className="relative flex items-center gap-2 px-3 py-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-surface-elevated border border-border/60 transition-colors motion-reduce:transition-none active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          title="View Selection Cart"
        >
          <ShoppingCart className="w-4 h-4 text-secondary" />
          <span className="text-xs font-semibold hidden sm:inline-block">Cart</span>
          {totalItems > 0 && (
            <span
              key={totalItems}
              className="flex items-center justify-center h-4 min-w-4 px-1 rounded-full bg-primary text-white text-xs font-bold tabular-nums animate-badge-pop motion-reduce:animate-none"
            >
              {totalItems}
            </span>
          )}
        </NavLink>

        {/* User Profile Menu */}
        <div className="relative" ref={userRef}>
          <button
            type="button"
            onClick={() => setIsUserMenuOpen(prev => !prev)}
            className="flex items-center gap-2 p-1 rounded-lg border border-border/80 hover:border-primary/50 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            aria-label="User Profile Menu"
          >
            <div className="w-7 h-7 rounded-md bg-interactive border border-border flex items-center justify-center text-xs font-semibold text-foreground">
              {user?.name ? user.name[0].toUpperCase() : <UserIcon className="w-4 h-4" />}
            </div>
          </button>

          {isUserMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-xl popover-surface p-3.5 z-50 text-left animate-in fade-in zoom-in-95 duration-150">
              <div className="px-2 py-1.5 border-b border-border mb-2">
                <div className="text-sm font-semibold text-foreground truncate">{user?.name}</div>
                <div className="text-xs text-muted-foreground truncate">{user?.email}</div>
                {(() => {
                  const roleStr = String(user?.role || '').toLowerCase();
                  const isAdminUser = roleStr === 'admin' || roleStr === 'administrator';
                  return (
                    <Badge variant={isAdminUser ? 'primary' : 'neutral'} size="sm" className="mt-1.5">
                      {isAdminUser ? 'System Administrator' : (user?.role ? `${user.role.charAt(0).toUpperCase() + user.role.slice(1)} Portal` : 'Commercial Engineer')}
                    </Badge>
                  );
                })()}
              </div>
              <div className="space-y-1">
                <NavLink
                  to="/profile"
                  onClick={() => setIsUserMenuOpen(false)}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-foreground/80 hover:bg-surface-muted hover:text-foreground transition-colors motion-reduce:transition-none active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <UserIcon className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>Profile & Preferences</span>
                </NavLink>
                {(() => {
                  const roleStr = String(user?.role || '').toLowerCase();
                  const isAdminUser = roleStr === 'admin' || roleStr === 'administrator';
                  return isAdminUser ? (
                    <NavLink
                      to="/admin"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-foreground/80 hover:bg-surface hover:text-foreground transition-colors motion-reduce:transition-none active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Palette className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>Theme Studio & Settings</span>
                    </NavLink>
                  ) : null;
                })()}
                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-left cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
