import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { settingsApi, setupApi } from './api/endpoints';
import { useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { Login } from './pages/Login';
import { SetupWizard } from './pages/SetupWizard';
import { Dashboard } from './pages/Dashboard';
import { SearchPage } from './pages/Search';
import { PriceIntelligence } from './pages/PriceIntelligence';
import { EngineeringAnalysis } from './pages/EngineeringAnalysis';
import { DocumentImport } from './pages/DocumentImport';
import { ReportsPage } from './pages/Reports';
import { SavedSearches } from './pages/SavedSearches';
import { AuditLogs } from './pages/AuditLogs';
import { ProfilePage } from './pages/Profile';
import { AdminLayout } from './pages/admin/AdminLayout';
import { ProjectTrackingPage } from './pages/ProjectTracking';
import { VendorsPage } from './pages/Vendors';
import { UserModulePermissions } from './api/types';
import { Loader2 } from 'lucide-react';

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  adminOnly?: boolean;
  requiredModule?: keyof UserModulePermissions;
}> = ({
  children,
  adminOnly = false,
  requiredModule,
}) => {
    const { user, isLoading, hasModuleAccess } = useAuth();
    const location = useLocation();

    if (isLoading) {
      return (
        <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background text-foreground space-y-4">
          <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-lg shadow-primary/25 animate-pulse">
            <svg className="w-7 h-7 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
              <circle cx="12" cy="12" r="3" fill="currentColor" />
            </svg>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span>Verifying secure QIN credentials...</span>
          </div>
        </div>
      );
    }

    if (!user) {
      return <Navigate to="/login" state={{ from: location }} replace />;
    }

    const userRole = String(user.role || '').trim().toLowerCase();
    const isAdmin = userRole === 'admin' || userRole === 'administrator';

    if (adminOnly && !isAdmin) {
      return <Navigate to="/" replace />;
    }

    if (requiredModule && !hasModuleAccess(requiredModule)) {
      return <Navigate to="/" replace />;
    }

    return <>{children}</>;
  };

export const App: React.FC = () => {
  const location = useLocation();
  const { data: setupStatus, isLoading: isSetupLoading } = useQuery({
    queryKey: ['setup-status'],
    queryFn: () => setupApi.getStatus(),
    retry: false,
    staleTime: 10000,
  });

  const { data: settings } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => settingsApi.getSettings(),
  });

  useEffect(() => {
    if (settings) {
      if (settings.companyName) {
        document.title = `${settings.shortName || 'QIN'} — ${settings.companyName}`;
      }

      // Dynamic Favicon synchronization across all icon link tags
      const targetFavicon = settings.faviconUrl || '/favicon.svg';
      const lowerFav = targetFavicon.toLowerCase();
      const mimeType = lowerFav.includes('.svg')
        ? 'image/svg+xml'
        : lowerFav.includes('.png')
        ? 'image/png'
        : lowerFav.includes('.ico')
        ? 'image/x-icon'
        : lowerFav.includes('.webp')
        ? 'image/webp'
        : '';

      const iconSelectors = [
        "link[rel='icon']",
        "link[rel='alternate icon']",
        "link[rel='shortcut icon']",
        "link[rel='apple-touch-icon']",
      ];
      let foundAny = false;
      iconSelectors.forEach(sel => {
        document.querySelectorAll<HTMLLinkElement>(sel).forEach(el => {
          el.href = targetFavicon;
          if (mimeType) el.type = mimeType;
          else el.removeAttribute('type');
          foundAny = true;
        });
      });

      if (!foundAny) {
        const link = document.createElement('link');
        link.rel = 'icon';
        if (mimeType) link.type = mimeType;
        link.href = targetFavicon;
        document.head.appendChild(link);
      }
    }
  }, [settings]);

  if (!isSetupLoading && setupStatus?.needsSetup && location.pathname !== '/setup') {
    return <Navigate to="/setup" replace />;
  }

  return (
    <Routes>
      {/* First-Time Setup Wizard */}
      <Route path="/setup" element={<SetupWizard />} />

      {/* Public Login Route */}
      <Route path="/login" element={<Login />} />

      {/* Authenticated Application Shell */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route
          path="search"
          element={
            <ProtectedRoute requiredModule="search">
              <SearchPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="vendors"
          element={
            <ProtectedRoute>
              <VendorsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="price-intelligence"
          element={
            <ProtectedRoute requiredModule="pricing">
              <PriceIntelligence />
            </ProtectedRoute>
          }
        />
        <Route
          path="analysis"
          element={
            <ProtectedRoute requiredModule="analysis">
              <EngineeringAnalysis />
            </ProtectedRoute>
          }
        />
        <Route
          path="import"
          element={
            <ProtectedRoute requiredModule="import">
              <DocumentImport />
            </ProtectedRoute>
          }
        />
        <Route
          path="saved-searches"
          element={
            <ProtectedRoute requiredModule="savedSearches">
              <SavedSearches />
            </ProtectedRoute>
          }
        />
        <Route
          path="reports"
          element={
            <ProtectedRoute requiredModule="reports">
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route path="profile" element={<ProfilePage />} />

        {/* Audit & Admin Studio */}
        <Route
          path="audit"
          element={
            <ProtectedRoute adminOnly requiredModule="audit">
              <AuditLogs />
            </ProtectedRoute>
          }
        />
        <Route
          path="projects"
          element={
            <ProtectedRoute adminOnly>
              <ProjectTrackingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin"
          element={
            <ProtectedRoute adminOnly requiredModule="admin">
              <AdminLayout />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Fallback Catch-All */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
export default App;
