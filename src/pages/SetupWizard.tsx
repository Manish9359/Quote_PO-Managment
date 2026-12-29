import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Database,
  FileJson,
  Server,
  HardDrive,
  CheckCircle2,
  ShieldCheck,
  Upload,
  ArrowRight,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { setupApi, DbEngineType, DbConfigRequest } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

type WizardStep = 1 | 2;
type Step2Mode = 'create-admin' | 'restore-backup';

export const SetupWizard: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { success: toastSuccess, error: toastError } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: status, isLoading: isStatusLoading } = useQuery({
    queryKey: ['setup-status'],
    queryFn: () => setupApi.getStatus(),
    retry: false,
  });

  const [step, setStep] = useState<WizardStep>(1);
  const [step2Mode, setStep2Mode] = useState<Step2Mode>('create-admin');

  // Step 1: DB Config state
  const [dbType, setDbType] = useState<DbEngineType>('sqlite');
  const [sqlitePath, setSqlitePath] = useState('qin.db');
  const [jsonPath, setJsonPath] = useState('data/qin_json_db.json');
  const [pgHost, setPgHost] = useState('localhost');
  const [pgPort, setPgPort] = useState('5432');
  const [pgDatabase, setPgDatabase] = useState('qin');
  const [pgUser, setPgUser] = useState('postgres');
  const [pgPassword, setPgPassword] = useState('');
  const [createIfMissing, setCreateIfMissing] = useState(true);

  const [isTesting, setIsTesting] = useState(false);
  const [isConfiguring, setIsConfiguring] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // Step 2: Admin Account state
  const [companyName, setCompanyName] = useState('Quotation Intelligence System');
  const [adminName, setAdminName] = useState('');
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isCreatingAdmin, setIsCreatingAdmin] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!status) return;
    if (!status.needsSetup) {
      navigate('/', { replace: true });
      return;
    }
    if (status.configured && status.dbConnected && !status.hasAdmin) {
      setStep(2);
    }
    if (status.dbType) {
      setDbType(status.dbType);
    }
    if (status.sqlitePath) setSqlitePath(status.sqlitePath);
    if (status.jsonPath) setJsonPath(status.jsonPath);
    if (status.pgInfo) {
      setPgHost(status.pgInfo.host);
      setPgPort(String(status.pgInfo.port));
      setPgDatabase(status.pgInfo.database);
      setPgUser(status.pgInfo.user);
    }
  }, [status, navigate]);

  const buildPayload = (): DbConfigRequest => ({
    dbType,
    sqlitePath: dbType === 'sqlite' ? sqlitePath.trim() || 'qin.db' : undefined,
    jsonPath: dbType === 'json' ? jsonPath.trim() || 'data/qin_json_db.json' : undefined,
    pgHost: dbType === 'postgresql' ? pgHost.trim() || 'localhost' : undefined,
    pgPort: dbType === 'postgresql' ? Number(pgPort) || 5432 : undefined,
    pgDatabase: dbType === 'postgresql' ? pgDatabase.trim() || 'qin' : undefined,
    pgUser: dbType === 'postgresql' ? pgUser.trim() || 'postgres' : undefined,
    pgPassword: dbType === 'postgresql' ? pgPassword : undefined,
    createIfMissing,
  });

  const handleTestConnection = async () => {
    setFormError('');
    setTestResult(null);
    setIsTesting(true);
    try {
      const res = await setupApi.testDb(buildPayload());
      setTestResult({ ok: true, message: res.message });
      toastSuccess('Connection Verified', res.message);
    } catch (err: any) {
      const msg = err?.message || 'Database connection failed.';
      setTestResult({ ok: false, message: msg });
      toastError('Connection Failed', msg);
    } finally {
      setIsTesting(false);
    }
  };

  const handleConfigureDb = async () => {
    setFormError('');
    setIsConfiguring(true);
    try {
      const res = await setupApi.configureDb(buildPayload());
      toastSuccess('Database Ready', res.message);
      await queryClient.invalidateQueries({ queryKey: ['setup-status'] });
      if (res.hasAdmin) {
        navigate('/login', { replace: true });
      } else {
        setStep(2);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to initialize database.';
      setFormError(msg);
      toastError('Initialization Failed', msg);
    } finally {
      setIsConfiguring(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!adminName.trim() || !adminUsername.trim() || !adminEmail.trim()) {
      setFormError('Full name, username, and email are required.');
      return;
    }
    if (adminPassword.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (adminPassword !== adminConfirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setIsCreatingAdmin(true);
    try {
      await setupApi.createAdmin({
        name: adminName.trim(),
        username: adminUsername.trim(),
        email: adminEmail.trim(),
        password: adminPassword,
        companyName: companyName.trim() || undefined,
      });
      toastSuccess('Setup Complete', 'Administrator account created and signed in.');
      await queryClient.invalidateQueries({ queryKey: ['setup-status'] });
      await queryClient.invalidateQueries({ queryKey: ['system-settings'] });
      window.location.href = '/';
    } catch (err: any) {
      const msg = err?.message || 'Could not create administrator account.';
      setFormError(msg);
      toastError('Admin Creation Failed', msg);
    } finally {
      setIsCreatingAdmin(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setIsRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const isFull = parsed && typeof parsed === 'object' && parsed.tables && typeof parsed.tables === 'object';
      const rows = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed.rows)
        ? parsed.rows
        : null;

      if (!isFull && (!rows || rows.length === 0)) {
        throw new Error('Expected a valid QIN backup file ({ tables: {...} } or non-empty rows).');
      }

      const res = await setupApi.restoreBackup(
        isFull
          ? { backup: parsed, filename: file.name }
          : { rows: rows!, filename: file.name }
      );

      toastSuccess('Backup Restored', res.message);
      await queryClient.invalidateQueries({ queryKey: ['setup-status'] });

      if (res.hasAdmin) {
        navigate('/login', { replace: true });
      } else {
        setStep2Mode('create-admin');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to restore backup file.';
      setFormError(msg);
      toastError('Restore Failed', msg);
    } finally {
      setIsRestoring(false);
      e.target.value = '';
    }
  };

  if (isStatusLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background text-foreground">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Checking system configuration...</span>
        </div>
      </div>
    );
  }

  const engines: {
    id: DbEngineType;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'sqlite',
      title: 'SQLite',
      subtitle: 'Zero-config local database file',
      icon: <HardDrive className="w-4 h-4" />,
    },
    {
      id: 'json',
      title: 'JSON Store',
      subtitle: 'Portable human-readable JSON file',
      icon: <FileJson className="w-4 h-4" />,
    },
    {
      id: 'postgresql',
      title: 'PostgreSQL',
      subtitle: 'Enterprise multi-user server DB',
      icon: <Server className="w-4 h-4" />,
    },
  ];

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 bg-background text-foreground">
      <div className="w-full max-w-2xl space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-surface-elevated border border-border flex items-center justify-center text-primary">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">QIN Initial Setup</h1>
              <p className="text-xs text-muted-foreground">
                Configure database storage and create your administrator account. No .env file required.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium tabular-nums">
            <span
              className={`px-2.5 py-1 rounded-md border ${
                step === 1
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-surface-elevated text-success border-border'
              }`}
            >
              1. Database
            </span>
            <span className="text-muted-foreground">/</span>
            <span
              className={`px-2.5 py-1 rounded-md border ${
                step === 2
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-surface text-muted-foreground border-border'
              }`}
            >
              2. Admin
            </span>
          </div>
        </div>

        {/* Main Card */}
        <div className="rounded-lg border border-border bg-surface p-6 space-y-6">
          {formError && (
            <div className="flex items-start gap-2.5 rounded-md border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-sm font-semibold">Select Database Engine</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Choose where QIN stores quotations, vendors, OCR documents, and system settings.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {engines.map((eng) => {
                  const selected = dbType === eng.id;
                  return (
                    <button
                      key={eng.id}
                      type="button"
                      onClick={() => {
                        setDbType(eng.id);
                        setTestResult(null);
                        setFormError('');
                      }}
                      className={`text-left p-3.5 rounded-md border transition-colors ${
                        selected
                          ? 'border-primary bg-surface-elevated ring-1 ring-primary'
                          : 'border-border bg-background hover:bg-surface-elevated'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={selected ? 'text-primary' : 'text-muted-foreground'}>
                          {eng.icon}
                        </span>
                        {selected && <CheckCircle2 className="w-3.5 h-3.5 text-primary" />}
                      </div>
                      <div className="mt-2.5 text-sm font-medium">{eng.title}</div>
                      <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                        {eng.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Engine-specific fields */}
              {dbType === 'sqlite' && (
                <div className="rounded-md border border-border bg-background p-4 space-y-3">
                  <Input
                    label="SQLite Database File Path"
                    value={sqlitePath}
                    onChange={(e) => setSqlitePath(e.target.value)}
                    placeholder="qin.db"
                  />
                  <p className="text-xs text-muted-foreground">
                    Relative paths resolve inside <code className="text-foreground">backend/</code>. A fresh empty schema will be initialized automatically.
                  </p>
                </div>
              )}

              {dbType === 'json' && (
                <div className="rounded-md border border-border bg-background p-4 space-y-3">
                  <Input
                    label="JSON Database File Path"
                    value={jsonPath}
                    onChange={(e) => setJsonPath(e.target.value)}
                    placeholder="data/qin_json_db.json"
                  />
                  <p className="text-xs text-muted-foreground">
                    All tables persist automatically to this JSON file on every commit and support full SQL/JSON backup &amp; cross-database restore.
                  </p>
                </div>
              )}

              {dbType === 'postgresql' && (
                <div className="rounded-md border border-border bg-background p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <Input
                        label="Host"
                        value={pgHost}
                        onChange={(e) => setPgHost(e.target.value)}
                        placeholder="localhost"
                      />
                    </div>
                    <Input
                      label="Port"
                      type="number"
                      value={pgPort}
                      onChange={(e) => setPgPort(e.target.value)}
                      placeholder="5432"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Database Name"
                      value={pgDatabase}
                      onChange={(e) => setPgDatabase(e.target.value)}
                      placeholder="qin"
                    />
                    <Input
                      label="Username"
                      value={pgUser}
                      onChange={(e) => setPgUser(e.target.value)}
                      placeholder="postgres"
                    />
                  </div>
                  <Input
                    label="Password"
                    type="password"
                    value={pgPassword}
                    onChange={(e) => setPgPassword(e.target.value)}
                    placeholder="Enter PostgreSQL password"
                  />
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none pt-1">
                    <input
                      type="checkbox"
                      checked={createIfMissing}
                      onChange={(e) => setCreateIfMissing(e.target.checked)}
                      className="rounded border-border"
                    />
                    <span>Automatically create database if it does not exist</span>
                  </label>
                </div>
              )}

              {testResult && (
                <div
                  className={`flex items-start gap-2.5 rounded-md border p-3 text-xs ${
                    testResult.ok
                      ? 'border-success/40 bg-success/10 text-success'
                      : 'border-danger/40 bg-danger/10 text-danger'
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestConnection}
                  isLoading={isTesting}
                  disabled={isConfiguring}
                >
                  Test Connection
                </Button>
                <Button
                  type="button"
                  onClick={handleConfigureDb}
                  isLoading={isConfiguring}
                  disabled={isTesting}
                >
                  <span>Initialize Database</span>
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                    <span>Administrator Setup</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Create your initial administrator credentials or restore from an existing backup.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs text-muted-foreground hover:text-foreground underline"
                >
                  Change DB
                </button>
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-md bg-background border border-border">
                <button
                  type="button"
                  onClick={() => {
                    setStep2Mode('create-admin');
                    setFormError('');
                  }}
                  className={`py-1.5 px-3 rounded text-xs font-medium transition-colors ${
                    step2Mode === 'create-admin'
                      ? 'bg-surface-elevated text-foreground border border-border'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Create Fresh Admin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep2Mode('restore-backup');
                    setFormError('');
                  }}
                  className={`py-1.5 px-3 rounded text-xs font-medium transition-colors ${
                    step2Mode === 'restore-backup'
                      ? 'bg-surface-elevated text-foreground border border-border'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Restore from Backup
                </button>
              </div>

              {step2Mode === 'create-admin' ? (
                <form onSubmit={handleCreateAdmin} className="space-y-4">
                  <Input
                    label="Organization / Company Name"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Quotation Intelligence System"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Administrator Full Name"
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="e.g. Alex Morgan"
                      required
                    />
                    <Input
                      label="Username"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="admin"
                      required
                    />
                  </div>
                  <Input
                    label="Administrator Email"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@company.com"
                    required
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="relative">
                      <Input
                        label="Password"
                        type={showPassword ? 'text' : 'password'}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-[30px] text-muted-foreground hover:text-foreground"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <Input
                      label="Confirm Password"
                      type={showPassword ? 'text' : 'password'}
                      value={adminConfirmPassword}
                      onChange={(e) => setAdminConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      required
                    />
                  </div>
                  <div className="pt-2 border-t border-border flex justify-end">
                    <Button type="submit" isLoading={isCreatingAdmin}>
                      <span>Create Admin &amp; Launch</span>
                      <ArrowRight className="w-4 h-4 ml-1.5" />
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="rounded-md border border-border bg-background p-5 space-y-4 text-center">
                  <Upload className="w-6 h-6 text-primary mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Restore Any Database Backup</p>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      Supports backups exported from SQLite, JSON Store, or PostgreSQL (<code className="text-foreground">.json</code>).
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={handleRestoreFile}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    isLoading={isRestoring}
                  >
                    <Upload className="w-4 h-4 mr-1.5" />
                    <span>Select Backup File (.json)</span>
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
