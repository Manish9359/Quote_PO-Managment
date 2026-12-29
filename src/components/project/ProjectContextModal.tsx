// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authApi } from '../../api/endpoints';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Briefcase, MapPin, Hash, Info, FolderKanban } from 'lucide-react';

export const ProjectContextModal: React.FC = () => {
  const queryClient = useQueryClient();
  const {
    requiresProjectContext,
    isProjectSwitcherOpen,
    closeProjectSwitcher,
    setProjectContext,
    project,
    user,
  } = useAuth();
  const { error: toastError, success: toastSuccess } = useToast();

  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'administrator';

  const isOpen = requiresProjectContext || isProjectSwitcherOpen;

  const [projectName, setProjectName] = useState('');
  const [soNumber, setSoNumber] = useState('');
  const [projectLocation, setProjectLocation] = useState('');
  const [filterText, setFilterText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && project) {
      setProjectName(project.projectName || '');
      setSoNumber(project.soNumber || '');
      setProjectLocation(project.projectLocation || '');
    }
  }, [isOpen, project]);

  const { data: projectsData } = useQuery({
    queryKey: ['project-workspaces'],
    queryFn: () => authApi.getProjects(),
    enabled: Boolean(user && isOpen),
    retry: false,
  });

  if (!user || !isOpen || (isAdmin && !isProjectSwitcherOpen)) {
    return null;
  }

  const savedProjects = projectsData?.projects || [];

  const handleSelectExisting = (p: {
    projectName: string;
    soNumber: string;
    projectLocation: string;
  }) => {
    setProjectName(p.projectName || '');
    setSoNumber(p.soNumber || '');
    setProjectLocation(p.projectLocation || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = projectName.trim();
    const cleanSo = soNumber.trim();
    const cleanLoc = projectLocation.trim();

    if (!cleanName && !cleanSo) {
      toastError('Validation Error', 'Enter or select a Project Name or SO Number.');
      return;
    }

    setIsSubmitting(true);
    try {
      await setProjectContext({
        projectName: cleanName || `SO #${cleanSo}`,
        soNumber: cleanSo || undefined,
        projectLocation: cleanLoc || undefined,
      });
      queryClient.invalidateQueries({ queryKey: ['project-workspaces'] });

      toastSuccess(
        'Project Session Active',
        `Switched session to ${cleanName || `SO #${cleanSo}`}${cleanSo && cleanName ? ` (SO #${cleanSo})` : ''}`
      );
    } catch (err: any) {
      toastError('Failed to Set Project', err.message || 'Error saving project context.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!requiresProjectContext) {
          closeProjectSwitcher();
        }
      }}
      showCloseButton={!requiresProjectContext}
      maxWidth="lg"
      title="Select or Switch Project / SO"
      description="Choose an existing Project Name or SO Number, or create a new one for this session."
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-left mt-2">
        <div className="p-3 rounded-lg bg-primary/10 border border-primary/25 flex items-start gap-2.5 text-xs text-foreground/90">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Your login session is logged against the selected <strong>Project Name</strong> or <strong>SO Number</strong> in the database.
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5 text-primary" />
              <span>System Projects & SO Numbers ({savedProjects.length})</span>
            </label>
            {(projectName || soNumber) && (
              <button
                type="button"
                onClick={() => {
                  setProjectName('');
                  setSoNumber('');
                  setProjectLocation('');
                }}
                className="text-xs text-primary hover:underline cursor-pointer"
              >
                + Add New Instead
              </button>
            )}
          </div>

          {savedProjects.length > 0 ? (
            <>
              {savedProjects.length > 4 && (
                <Input
                  aria-label="Filter projects and SO numbers"
                  placeholder="Filter by Project Name or SO Number..."
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                />
              )}
              <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
                {savedProjects
                  .filter((p) => {
                    const f = filterText.trim().toLowerCase();
                    if (!f) return true;
                    return (
                      p.projectName.toLowerCase().includes(f) ||
                      p.soNumber.toLowerCase().includes(f) ||
                      p.projectLocation.toLowerCase().includes(f)
                    );
                  })
                  .map((p) => {
                    const isSelected =
                      (p.projectName && p.projectName.toLowerCase() === projectName.trim().toLowerCase()) ||
                      (p.soNumber && p.soNumber.toLowerCase() === soNumber.trim().toLowerCase());
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectExisting(p)}
                        className={`p-2.5 rounded-lg border text-left transition-colors motion-reduce:transition-none cursor-pointer ${
                          isSelected
                            ? 'bg-primary/15 border-primary text-foreground'
                            : 'bg-surface border-border hover:border-primary/40 text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <div className="text-xs font-semibold text-foreground truncate">{p.projectName}</div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5 truncate">
                          {p.soNumber && <span className="font-mono text-primary">SO: {p.soNumber}</span>}
                          {p.projectLocation && <span className="truncate">{p.projectLocation}</span>}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </>
          ) : (
            <div className="p-2.5 rounded-lg bg-surface border border-border text-xs text-muted-foreground">
              No saved Projects or SO Numbers in the system yet — add a new one below.
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Project Name"
            aria-label="Project Name"
            placeholder="e.g., IOCL Panipat / GENERAL"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            leftIcon={<Briefcase className="w-4 h-4" />}
          />

          <Input
            label="SO Number (Sales Order)"
            aria-label="SO Number"
            placeholder="e.g., SO-935 or 262700895"
            value={soNumber}
            onChange={(e) => setSoNumber(e.target.value)}
            leftIcon={<Hash className="w-4 h-4" />}
          />
        </div>

        <Input
          label="Project Location (Optional)"
          aria-label="Project Location"
          placeholder="e.g., Panipat, Haryana / Site A"
          value={projectLocation}
          onChange={(e) => setProjectLocation(e.target.value)}
          leftIcon={<MapPin className="w-4 h-4" />}
        />

        <div className="pt-2 flex justify-end gap-2">
          {!requiresProjectContext && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={closeProjectSwitcher}
            >
              Cancel
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            className="w-full sm:w-auto glow-pill"
            isLoading={isSubmitting}
          >
            {requiresProjectContext ? 'Start Project Session' : 'Switch Project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
