// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme, ThemePreset } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { authApi } from '../api/endpoints';
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Lock, Palette, Check, Eye, EyeOff } from 'lucide-react';

export const ProfilePage: React.FC = () => {
  const { user, refreshMe, logout } = useAuth();
  const { theme, setTheme, themePresets, highContrast, toggleHighContrast } = useTheme();
  const { success: toastSuccess, error: toastError } = useToast();

  // Password update form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toastError('Validation Error', 'Enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      toastError('Validation Error', 'New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toastError('Validation Error', 'New passwords do not match.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await authApi.updateAccount({
        currentPassword,
        email: user?.email || '',
        newPassword,
      });
      toastSuccess('Password Updated', 'Your credentials have been securely updated.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await refreshMe();
    } catch (err: any) {
      toastError('Update Failed', err.message || 'Error updating password.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  return (
    <div className="space-y-6 text-left max-w-4xl mx-auto">
      <div className="p-6 rounded-xl bg-surface-elevated border border-border shadow-md metallic-edge space-y-1">
        <Badge variant="primary" size="sm">
          User Settings & Security
        </Badge>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
          Engineer Profile & Preferences
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Manage your credentials, active theme appearance, and session security.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Profile Card */}
        <div className="space-y-6">
          <Card variant="glass" className="p-6 text-center space-y-4">
            <div className="w-20 h-20 rounded-lg bg-gradient-to-br from-primary to-secondary mx-auto flex items-center justify-center text-2xl font-bold text-white shadow-md shadow-primary/20">
              {user?.name ? user.name[0].toUpperCase() : 'U'}
            </div>

            <div>
              <h3 className="font-heading font-semibold text-lg text-foreground">{user?.name}</h3>
              <p className="text-xs text-muted-foreground">{user?.designation}</p>
              <div className="mt-2">
                <Badge variant={String(user?.role || '').toLowerCase() === 'admin' ? 'primary' : 'neutral'} size="sm">
                  {String(user?.role || '').toLowerCase() === 'admin' ? 'System Administrator' : 'E&I Engineer'}
                </Badge>
              </div>
            </div>

            <div className="pt-3 border-t border-border text-xs text-left space-y-2">
              <div>
                <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Email</span>
                <span className="font-mono text-foreground font-medium">{user?.email}</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Access Level</span>
                <span className="text-foreground">
                  {String(user?.role || '').toLowerCase() === 'admin'
                    ? 'Full Administrator (Import/Restore/Users)'
                    : 'Standard Engineer (Search, Analysis, Cart, Print)'}
                </span>
              </div>
            </div>

            <Button variant="ghost" size="sm" onClick={logout} className="w-full text-rose-400 hover:text-rose-300">
              Sign Out
            </Button>
          </Card>
        </div>

        {/* Right Columns: Theme Studio & Change Password */}
        <div className="md:col-span-2 space-y-6">
          {/* Theme & Visual Preferences */}
          <Card variant="glass">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Palette className="w-5 h-5 text-primary" />
                <div>
                  <CardTitle>Interface Theme & Visual Style</CardTitle>
                  <CardDescription>Select your preferred industrial theme preset</CardDescription>
                </div>
              </div>
            </CardHeader>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              {themePresets.map(preset => {
                const isSelected = theme === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => setTheme(preset.id as ThemePreset)}
                    className={`p-3.5 rounded-xl border text-left transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary/10 shadow-md shadow-primary/15'
                        : 'border-border bg-surface hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center -space-x-1.5">
                        {preset.colors.map((c, i) => (
                          <span
                            key={i}
                            className="w-4 h-4 rounded-lg border border-background shadow-xs shrink-0"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-primary" />}
                    </div>
                    <div className="font-semibold text-xs text-foreground">{preset.name}</div>
                    <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-border flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" aria-label="Selection checkbox"
                  checked={highContrast}
                  onChange={toggleHighContrast}
                  className="rounded-lg border-border text-primary cursor-pointer"
                />
                <span className="font-medium text-foreground">High Contrast Mode</span>
              </label>
            </div>
          </Card>

          {/* Change Password Form */}
          <Card variant="glass">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-secondary" />
                <div>
                  <CardTitle>Update Credentials</CardTitle>
                  <CardDescription>Change your corporate account password</CardDescription>
                </div>
              </div>
            </CardHeader>

            <form onSubmit={handlePasswordSubmit} className="space-y-4 mt-2">
              <Input label="Current Password" aria-label="Current Password"
                type={showCurrentPw ? 'text' : 'password'}
                placeholder="••••••••••••"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                required
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw(p => !p)}
                    className="hover:text-foreground p-0.5"
                  >
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="New Password" aria-label="New Password"
                  type={showNewPw ? 'text' : 'password'}
                  placeholder="Min 8 characters"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  required
                  rightIcon={
                    <button
                      type="button"
                      onClick={() => setShowNewPw(p => !p)}
                      className="hover:text-foreground p-0.5"
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  }
                />

                <Input label="Confirm New Password" aria-label="Confirm New Password"
                  type="password"
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <div className="pt-2 flex justify-end">
                <Button type="submit" variant="primary" size="sm" isLoading={isUpdatingPassword}>
                  Update Password
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
};
