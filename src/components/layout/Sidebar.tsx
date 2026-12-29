import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Search,
  TrendingUp,
  SlidersHorizontal,
  FileUp,
  Bookmark,
  FileSpreadsheet,
  ShieldCheck,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
  ShoppingCart,
  User as UserIcon,
  Building2,
  FolderKanban,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { settingsApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { Badge } from '../ui/Badge';
import { cn } from '../../lib/utils';

interface SidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpenMobile,
  onCloseMobile,
  isCollapsed: externalCollapsed,
  onToggleCollapse,
}) => {
  const { user, logout, hasModuleAccess } = useAuth();
  const { totalItems } = useCart();
  const { data: settings } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => settingsApi.getSettings(),
  });
  const [internalCollapsed, setInternalCollapsed] = useState(() => {
    return localStorage.getItem('qin_sidebar_collapsed') === 'true';
  });

  const isCollapsed = externalCollapsed !== undefined ? externalCollapsed : internalCollapsed;
  const toggleCollapsed = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
    } else {
      setInternalCollapsed(prev => {
        const next = !prev;
        localStorage.setItem('qin_sidebar_collapsed', String(next));
        return next;
      });
    }
  };

  const isAdmin = String(user?.role || '').trim().toLowerCase() === 'admin' || String(user?.role || '').trim().toLowerCase() === 'administrator';

  const allNavItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, visible: true },
    { to: '/search', label: 'Quotation Search', icon: Search, visible: hasModuleAccess('search') },
    { to: '/vendors', label: 'Vendor Details', icon: Building2, visible: true },
    { to: '/price-intelligence', label: 'Price Intelligence', icon: TrendingUp, visible: hasModuleAccess('pricing') },
    { to: '/analysis', label: 'Engineering Analysis', icon: SlidersHorizontal, visible: hasModuleAccess('analysis') },
    { to: '/import', label: 'Document Import & OCR', icon: FileUp, visible: isAdmin || hasModuleAccess('import') },
    { to: '/saved-searches', label: 'Saved Searches', icon: Bookmark, visible: hasModuleAccess('savedSearches') },
    {
      to: '/reports',
      label: 'Reports & Exports',
      icon: FileSpreadsheet,
      badge: totalItems > 0 ? `${totalItems}` : undefined,
      visible: hasModuleAccess('reports'),
    },
    { to: '/audit', label: 'Audit History', icon: ShieldCheck, visible: isAdmin },
    { to: '/projects', label: 'Project & SO Tracking', icon: FolderKanban, visible: isAdmin },
    { to: '/admin', label: 'Administration', icon: Settings, visible: isAdmin },
  ];

  const navItems = allNavItems.filter(item => item.visible);

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <button
          type="button"
          aria-label="Close mobile navigation"
          className="fixed inset-0 z-40 bg-black/60 lg:hidden cursor-default focus:outline-none active:bg-black/70 disabled:opacity-50"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={cn(
          'fixed top-0 bottom-0 left-0 z-40 flex flex-col transition-colors duration-200 motion-reduce:transition-none',
          'bg-[var(--sidebar-background)] text-[var(--sidebar-foreground)] border-r border-white/[0.08] shadow-xl',
          isCollapsed ? 'w-20' : 'w-64',
          isOpenMobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Logo and Brand Header */}
        {isCollapsed ? (
          <div className="h-16 flex items-center justify-center relative border-b border-white/[0.08]">
            <NavLink
              to="/"
              className="flex items-center justify-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
              onClick={onCloseMobile}
              title={`${settings?.shortName || 'QIN'} — ${settings?.companyName || 'Quotation Intelligence'}`}
            >
              <div className="w-10 h-10 rounded-xl bg-white border border-white/60 shadow-xs flex items-center justify-center p-1.5 overflow-hidden transition-transform duration-140 motion-reduce:transition-none motion-reduce:transform-none group-hover:scale-105">
                <img
                  src={settings?.faviconUrl || '/favicon.svg'}
                  alt={settings?.companyName || 'Logo'}
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/favicon.svg';
                  }}
                />
              </div>
            </NavLink>

            {/* Floating Border Expand Button */}
            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden lg:flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 border border-white/20 text-slate-300 hover:text-white hover:bg-primary hover:border-primary shadow-md transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary absolute -right-3 top-5 z-50 cursor-pointer"
              title="Expand Sidebar"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between h-16 px-4 border-b border-white/[0.08]">
            <NavLink to="/" className="flex items-center gap-3 overflow-hidden min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg" onClick={onCloseMobile}>
              {settings?.logoUrl ? (
                <div className="h-10 px-2.5 py-1 rounded-xl bg-white border border-white/60 shadow-xs flex items-center justify-center shrink-0">
                  <img
                    src={settings.logoUrl}
                    alt={settings.companyName || 'Logo'}
                    className="h-full w-auto max-w-[120px] object-contain"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/logo.svg';
                    }}
                  />
                </div>
              ) : (
                <div className="relative w-9 h-9 shrink-0 flex items-center justify-center rounded-xl bg-primary text-white shadow-md shadow-primary/30">
                  {/* Geometric QIN Diamond / Hex Logo */}
                  <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
                    <circle cx="12" cy="12" r="3" fill="currentColor" />
                  </svg>
                </div>
              )}
              <div className="truncate min-w-0">
                <h1 className="font-heading font-bold text-base tracking-tight leading-tight text-white flex items-center gap-1.5 truncate">
                  {settings?.shortName || 'QIN'}
                  <span className="text-xs font-mono font-medium px-1.5 py-0.5 rounded bg-primary/25 text-accent border border-primary/30 shrink-0">
                    v6.2
                  </span>
                </h1>
                <p className="text-xs text-muted-foreground truncate leading-relaxed mt-0.5" title={settings?.companyName || 'Quotation Intelligence'}>
                  {settings?.companyName || 'Quotation Intelligence'}
                </p>
              </div>
            </NavLink>

            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden lg:flex items-center justify-center w-7 h-7 rounded-lg text-muted-foreground hover:text-white hover:bg-white/10 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer shrink-0"
              title="Collapse Sidebar"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation Items */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {navItems.map(item => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors motion-reduce:transition-none group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px',
                    isActive
                      ? 'bg-primary/20 text-white font-semibold shadow-md border border-primary/35 shadow-primary/15'
                      : 'text-muted-foreground hover:text-white hover:bg-white/[0.06]',
                    isCollapsed && 'justify-center px-0'
                  )
                }
                title={isCollapsed ? item.label : undefined}
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-primary shadow-[0_0_8px_var(--primary)]" />
                    )}
                    <Icon
                      className={cn(
                        'w-5 h-5 shrink-0 transition-transform duration-140 motion-reduce:transition-none motion-reduce:transform-none group-hover:scale-105',
                        isActive ? 'text-primary' : 'text-muted-foreground'
                      )}
                    />
                    {!isCollapsed && <span className="truncate flex-1">{item.label}</span>}
                    {!isCollapsed && item.badge && (
                      <Badge variant="primary" size="sm" className="ml-auto glow-pill">
                        {item.badge}
                      </Badge>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Selection Cart Summary Pill */}
        {totalItems > 0 && (
          <div className="px-3 pb-2">
            <NavLink
              to="/reports"
              className={cn(
                'flex items-center gap-2.5 p-2.5 rounded-xl bg-primary/10 border border-primary/30 hover:bg-primary/20 transition-colors motion-reduce:transition-none text-xs text-primary font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px',
                isCollapsed && 'justify-center p-2'
              )}
            >
              <ShoppingCart className="w-4 h-4 shrink-0 text-primary" />
              {!isCollapsed && (
                <div className="truncate flex-1">
                  <span>Selection Cart</span>
                  <span className="ml-1 text-xs opacity-80 tabular-nums">({totalItems} items)</span>
                </div>
              )}
            </NavLink>
          </div>
        )}

        {/* User Profile Footer */}
        <div className="p-3 border-t border-[var(--sidebar-border)] bg-surface/40">
          <div className={cn('flex items-center gap-3', isCollapsed && 'justify-center')}>
            <div className="relative w-8 h-8 rounded-full bg-surface-muted flex items-center justify-center shrink-0 border border-border text-foreground font-semibold text-xs">
              {user?.name ? user.name[0].toUpperCase() : <UserIcon className="w-4 h-4" />}
            </div>
            {!isCollapsed && (
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-white truncate leading-tight">{user?.name || 'User'}</div>
                <div className="text-xs text-muted-foreground truncate leading-tight mt-0.5">
                  {user?.designation || user?.email}
                </div>
              </div>
            )}
            {!isCollapsed && (
              <button
                type="button"
                onClick={logout}
                className="text-muted-foreground hover:text-rose-400 p-1.5 rounded-lg hover:bg-surface-elevated transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
