import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { User, ProjectContext, UserModulePermissions } from '../api/types';
import { authApi } from '../api/endpoints';
import { useToast } from './ToastContext';

interface AuthContextType {
  user: User | null;
  project: ProjectContext | null;
  isLoading: boolean;
  requiresProjectContext: boolean;
  isProjectSwitcherOpen: boolean;
  openProjectSwitcher: () => void;
  closeProjectSwitcher: () => void;
  canView: (module?: keyof UserModulePermissions) => boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
  canImport: boolean;
  hasModuleAccess: (module: keyof UserModulePermissions) => boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setProjectContext: (payload: {
    projectName: string;
    soNumber?: string;
    projectLocation?: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { warning: toastWarning, info: toastInfo } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [project, setProject] = useState<ProjectContext | null>(null);
  const [isProjectSwitcherOpen, setIsProjectSwitcherOpen] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const lastActivityRef = useRef<number>(Date.now());
  const warnedRef = useRef<boolean>(false);

  const refreshMe = useCallback(async () => {
    try {
      const res = await authApi.getMe();
      setUser(res.user);
      setProject(res.project);
    } catch {
      setUser(null);
      setProject(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const res = await authApi.login({ email, password });
      setProject(null);
      setUser(res.user);
      await refreshMe();
    } finally {
      setIsLoading(false);
    }
  };

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
      setProject(null);
    }
  }, []);

  const setProjectContext = async (payload: {
    projectName: string;
    soNumber?: string;
    projectLocation?: string;
  }) => {
    const res = await authApi.setProjectContext(payload);
    if (res.project) {
      setProject(res.project);
      setIsProjectSwitcherOpen(false);
    }
  };

  const openProjectSwitcher = useCallback(() => setIsProjectSwitcherOpen(true), []);
  const closeProjectSwitcher = useCallback(() => setIsProjectSwitcherOpen(false), []);

  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'administrator';

  const isGeneral = project?.projectName?.toUpperCase() === 'GENERAL';
  const hasValidProject =
    isAdmin ||
    isGeneral ||
    Boolean(project?.projectName?.trim() || project?.soNumber?.trim());

  // Admins are exempt from mandatory project context verification
  const requiresProjectContext = Boolean(user && !isAdmin && !hasValidProject);
  const perms = user?.permissions;

  // Handle both array of permission strings (FastAPI backend) and legacy object structure
  const hasArrayPerm = (action: string) => {
    if (Array.isArray(perms)) {
      return perms.includes(action) || perms.includes('*');
    }
    return null;
  };

  const canView = useCallback(
    (module?: keyof UserModulePermissions) => {
      if (module === 'admin') return isAdmin;
      if (isAdmin) return true;
      if (!user) return true;
      if (!perms) return true;
      if (Array.isArray(perms)) return true;
      if (perms.canView === false) return false;
      if (module && perms.modules && perms.modules[module] === false) return false;
      return true;
    },
    [isAdmin, user, perms]
  );

  const canCreate = isAdmin || (hasArrayPerm('quotations:edit') ?? (perms && typeof perms === 'object' && 'canCreate' in perms ? (perms as any).canCreate : true));
  const canEdit = isAdmin || (hasArrayPerm('quotations:edit') ?? (perms && typeof perms === 'object' && 'canEdit' in perms ? (perms as any).canEdit : true));
  const canDelete = isAdmin || (hasArrayPerm('quotations:archive') ?? (perms && typeof perms === 'object' && 'canDelete' in perms ? (perms as any).canDelete : false));
  const canExport = isAdmin || (hasArrayPerm('reports:export') ?? (perms && typeof perms === 'object' && 'canExport' in perms ? (perms as any).canExport : true));
  const canImport = isAdmin || (hasArrayPerm('documents:upload') ?? (perms && typeof perms === 'object' && 'canImport' in perms ? (perms as any).canImport : true));

  const hasModuleAccess = useCallback(
    (module: keyof UserModulePermissions) => {
      if (module === 'admin') return isAdmin;
      if (isAdmin) return true;
      if (!perms) return false;
      if (Array.isArray(perms)) {
        if (module === 'search') return perms.includes('quotations:search') || perms.includes('*');
        if (module === 'pricing') return perms.includes('pricing:view') || perms.includes('*');
        if (module === 'analysis') return perms.includes('specifications:view') || perms.includes('*');
        if (module === 'import') return perms.includes('documents:upload') || perms.includes('*');
        if (module === 'savedSearches') return perms.includes('quotations:search') || perms.includes('*');
        if (module === 'reports') return perms.includes('reports:export') || perms.includes('*');
        if (module === 'audit') return perms.includes('audit:view') || perms.includes('*');
        return false;
      }
      if (!perms.modules) return false;
      return Boolean(perms.modules[module]);
    },
    [isAdmin, perms]
  );

  // 15-Minute Inactivity Auto-Logout (resets whenever user is working)
  useEffect(() => {
    if (!user) return;

    const INACTIVITY_LIMIT_MS = 15 * 60 * 1000;
    const WARNING_AT_MS = 14 * 60 * 1000;
    const STORAGE_KEY = 'qin_last_activity';

    const markActive = () => {
      const now = Date.now();
      if (now - lastActivityRef.current > 5000) {
        lastActivityRef.current = now;
        warnedRef.current = false;
        try {
          localStorage.setItem(STORAGE_KEY, String(now));
        } catch {
          // ignore storage errors
        }
      }
    };

    // Initialize activity timestamp on login / mount
    lastActivityRef.current = Date.now();
    warnedRef.current = false;
    try {
      localStorage.setItem(STORAGE_KEY, String(lastActivityRef.current));
    } catch {
      // ignore
    }

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click', 'qin:data-mutated'];
    events.forEach((evt) => window.addEventListener(evt, markActive, { passive: true }));

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        const ts = Number(e.newValue);
        if (Number.isFinite(ts) && ts > lastActivityRef.current) {
          lastActivityRef.current = ts;
          warnedRef.current = false;
        }
      }
    };
    window.addEventListener('storage', handleStorage);

    const intervalId = window.setInterval(() => {
      let latest = lastActivityRef.current;
      try {
        const stored = Number(localStorage.getItem(STORAGE_KEY) || 0);
        if (stored > latest) latest = stored;
      } catch {
        // ignore
      }
      const idleMs = Date.now() - latest;

      if (idleMs >= INACTIVITY_LIMIT_MS) {
        window.clearInterval(intervalId);
        toastInfo('Session Timed Out', 'Signed out after 15 minutes of inactivity.');
        void logout();
      } else if (idleMs >= WARNING_AT_MS && !warnedRef.current) {
        warnedRef.current = true;
        toastWarning('Session Expiring Soon', 'Inactive for 14 minutes — move your mouse or press a key to stay signed in.');
      }
    }, 15000);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('storage', handleStorage);
      events.forEach((evt) => window.removeEventListener(evt, markActive));
    };
  }, [user, logout, toastWarning, toastInfo]);

  return (
    <AuthContext.Provider
      value={{
        user,
        project,
        isLoading,
        requiresProjectContext,
        isProjectSwitcherOpen,
        openProjectSwitcher,
        closeProjectSwitcher,
        canView,
        canCreate,
        canEdit,
        canDelete,
        canExport,
        canImport,
        hasModuleAccess,
        login,
        logout,
        refreshMe,
        setProjectContext,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
