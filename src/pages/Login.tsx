import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { settingsApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { IndustrialOrb } from '../components/3d/IndustrialOrb';
import { Lock, Mail, Eye, EyeOff, Shield, ArrowRight, Code2 } from 'lucide-react';

export const Login: React.FC = () => {
  const { login, user, isLoading: isAuthLoading } = useAuth();
  const { error: toastError, success: toastSuccess } = useToast();
  const { data: settings } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => settingsApi.getSettings(),
  });
  const { isSuccess: isBackendOnline, isError: isBackendOffline } = useQuery({
    queryKey: ['backend-health'],
    queryFn: async () => {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) throw new Error('Offline');
      return res.json();
    },
    refetchInterval: 10000,
    retry: false,
  });
  const navigate = useNavigate();

  useEffect(() => {
    if (user && !isAuthLoading) {
      navigate('/', { replace: true });
    }
  }, [user, isAuthLoading, navigate]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your corporate email and password.');
      return;
    }

    setErrorMessage('');
    setIsLoading(true);
    try {
      await login(email.trim(), password);
      toastSuccess('Authenticated', 'Access granted to QIN workbench.');
      navigate('/');
    } catch (err: any) {
      const msg =
        err?.status === 401
          ? 'Invalid email or password. Please check your credentials and try again.'
          : err?.message || 'Invalid email or password. Please verify your credentials.';
      setErrorMessage(msg);
      toastError('Authentication Failed', msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 bg-background relative overflow-hidden">
      {/* Subtle Linear Precision Ambient Glow */}
      <div
        className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[48rem] h-[28rem] rounded-full bg-primary/5 blur-[120px] pointer-events-none"
        aria-hidden="true"
      />

      <div className="w-full max-w-4xl flex flex-col items-center z-10 space-y-6">
        {/* Main Obsidian Precision Card */}
        <div className="relative w-full rounded-xl border border-border bg-surface-elevated shadow-lg overflow-hidden">
          <div className="w-full grid grid-cols-1 lg:grid-cols-2">
            {/* Left Side: Brand Logo, Identity & 3D Interactive Centerpiece */}
            <div className="hidden lg:flex flex-col justify-between p-8 xl:p-10 bg-surface border-r border-border relative">
              <div className="flex flex-col items-center text-center space-y-3.5 z-10">
                {/* Brand Logo */}
                {settings?.logoUrl ? (
                  <div className="bg-white rounded-lg px-6 py-3 border border-border flex items-center justify-center w-64 sm:w-72 h-20 shrink-0">
                    <img
                      src={settings.logoUrl}
                      alt={settings.companyName || 'Company Logo'}
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-14 h-14 rounded-lg bg-surface-elevated border border-border flex items-center justify-center text-primary">
                    <svg className="w-8 h-8 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polygon points="12 2 22 8.5 22 15.5 2 8.5 12 2" />
                      <circle cx="12" cy="12" r="3" fill="currentColor" />
                    </svg>
                  </div>
                )}

                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-surface-elevated border border-border text-xs font-medium text-primary">
                  <Shield className="w-3.5 h-3.5" />
                  <span>{settings?.shortName || 'QIN'} Enterprise Platform</span>
                </div>

                <h1 className="text-2xl xl:text-3xl font-bold text-foreground tracking-tight leading-tight">
                  {settings?.companyName || 'Quotation Intelligence Enterprise'}
                </h1>
                <p className="text-xs text-muted-foreground leading-relaxed max-w-sm">
                  {settings?.tagline ||
                    'Real-time engineering benchmarking, technical specification analysis, vendor comparison, and OCR quotation processing.'}
                </p>
              </div>

              {/* Interactive 3D Centerpiece */}
              <div className="py-4 flex items-center justify-center z-10 relative">
                <IndustrialOrb className="w-full h-48 xl:h-56 relative z-10" />
              </div>

              {/* Live Backend Status & Author Attribution Footer */}
              <div className="z-10 space-y-2 border-t border-border pt-4">
                <div className="flex items-center justify-center text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-2 w-2 rounded-full ${
                        isBackendOnline
                          ? 'bg-success'
                          : isBackendOffline
                            ? 'bg-rose-500'
                            : 'bg-amber-400'
                      }`}
                    />
                    <span className={`font-medium ${isBackendOffline ? 'text-rose-400' : 'text-foreground'}`}>
                      {isBackendOnline ? 'System Online' : isBackendOffline ? 'System Offline' : 'Checking Server...'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground pt-1">
                  <Code2 className="w-3.5 h-3.5 text-primary" />
                  <span>Designed & Developed by</span>
                  <span className="font-semibold text-foreground">
                    Shivaji Sambherao
                  </span>
                </div>
              </div>
            </div>

            {/* Right Side: Sign In Form */}
            <div className="flex flex-col justify-center p-8 sm:p-12 relative bg-surface-elevated">
              {/* Mobile-Only Header */}
              <div className="lg:hidden flex flex-col items-center text-center mb-6">
                {settings?.logoUrl ? (
                  <div className="bg-white rounded-lg px-5 py-2.5 border border-border flex items-center justify-center w-56 h-16 mb-3 shrink-0">
                    <img
                      src={settings.logoUrl}
                      alt={settings.companyName || 'Company Logo'}
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-surface border border-border flex items-center justify-center text-primary font-bold text-xl mb-3">
                    {settings?.shortName?.[0] || 'Q'}
                  </div>
                )}
                <div className="text-sm font-semibold text-foreground">
                  {settings?.companyName || 'Quotation Intelligence Enterprise'}
                </div>
              </div>

              {/* Form Heading */}
              <div className="mb-6 text-left">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface border border-border text-xs font-medium text-primary mb-3">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Secure Authentication</span>
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                  Sign In to Platform
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1.5">
                  Enter your credentials to access your engineering workbench.
                </p>
              </div>

              {errorMessage && (
                <div className="mb-5 p-3.5 rounded-lg bg-danger/10 border border-danger/20 text-xs text-danger font-medium flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-danger mt-1.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="Corporate Email"
                  aria-label="Corporate Email"
                  type="email"
                  placeholder="e.g., admin@quotation.local"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  leftIcon={<Mail className="w-4 h-4 text-muted-foreground" />}
                />

                <Input
                  label="Password"
                  aria-label="Password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  leftIcon={<Lock className="w-4 h-4 text-muted-foreground" />}
                  rightIcon={
                    <button
                      type="button"
                      onClick={() => setShowPassword(p => !p)}
                      className="p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  }
                />

                <Button
                  type="submit"
                  isLoading={isLoading}
                  className="w-full mt-3 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none"
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Sign In to Platform
                </Button>
              </form>
            </div>
          </div>
        </div>

        {/* Global Page Footer Attribution Badge */}
        <div className="py-2 px-4 rounded-lg bg-surface border border-border text-xs text-muted-foreground flex items-center gap-2">
          <Code2 className="w-3.5 h-3.5 text-primary" />
          <span>Designed & Developed by</span>
          <span className="font-semibold text-foreground">
            Shivaji Sambherao
          </span>
        </div>
      </div>
    </div>
  );
};
