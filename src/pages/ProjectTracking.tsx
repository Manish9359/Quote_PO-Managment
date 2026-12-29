// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, RotateCcw, Pencil, Trash2, Search } from 'lucide-react';
import { authApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';

const formatLocalTimestamp = (iso?: string) => {
  if (!iso) return '—';
  const normalized = /(?:Z|[+-]\d{2}:\d{2})$/.test(iso) ? iso : `${iso}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

export const ProjectTrackingPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { success: toastSuccess, error: toastError } = useToast();
  const [searchQuery, setSearchQuery] = useState('');

  const [editingProject, setEditingProject] = useState<{
    id: string;
    projectName: string;
    soNumber: string;
    projectLocation: string;
  } | null>(null);

  const { data: projectTrackingData, refetch, isFetching } = useQuery({
    queryKey: ['admin-project-tracking'],
    queryFn: () => authApi.getProjectTracking(),
  });

  const updateProjectMutation = useMutation({
    mutationFn: (payload: { id: string; projectName: string; soNumber: string; projectLocation: string }) =>
      authApi.updateProject(payload.id, {
        projectName: payload.projectName,
        soNumber: payload.soNumber,
        projectLocation: payload.projectLocation,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-project-tracking'] });
      queryClient.invalidateQueries({ queryKey: ['project-workspaces'] });
      setEditingProject(null);
      toastSuccess('Project Updated', 'Project Name and SO Number updated in database.');
    },
    onError: (err: any) => toastError('Update Failed', err.message),
  });

  const deleteProjectMutation = useMutation({
    mutationFn: (id: string) => authApi.deleteProject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-project-tracking'] });
      queryClient.invalidateQueries({ queryKey: ['project-workspaces'] });
      toastSuccess('Project Removed', 'Project workspace and session logs removed.');
    },
    onError: (err: any) => toastError('Delete Failed', err.message),
  });

  const q = searchQuery.trim().toLowerCase();
  const projects = (projectTrackingData?.projects || []).filter((p) => {
    if (!q) return true;
    return (
      p.projectName.toLowerCase().includes(q) ||
      p.soNumber.toLowerCase().includes(q) ||
      p.projectLocation.toLowerCase().includes(q) ||
      p.users.some((u) => u.userName.toLowerCase().includes(q) || u.userEmail.toLowerCase().includes(q))
    );
  });

  const sessions = (projectTrackingData?.sessions || []).filter((s) => {
    if (!q) return true;
    return (
      s.projectName.toLowerCase().includes(q) ||
      s.soNumber.toLowerCase().includes(q) ||
      s.userName.toLowerCase().includes(q) ||
      s.userEmail.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="p-5 sm:p-6 rounded-xl bg-surface border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Workspace Governance</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Project & SO Workspace Tracking
          </h1>
          <p className="text-xs text-muted-foreground max-w-prose">
            Track which user logged in for which Project Name or SO Number, monitor team collaboration per project, and edit or manage project records.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            isLoading={isFetching}
            leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
        <div className="p-4 rounded-xl bg-surface border border-border">
          <span className="text-xs text-muted-foreground block">Total Projects / SOs</span>
          <span className="text-2xl font-bold font-mono text-foreground tabular-nums">
            {projectTrackingData?.summary?.totalProjects ?? 0}
          </span>
        </div>
        <div className="p-4 rounded-xl bg-surface border border-border">
          <span className="text-xs text-muted-foreground block">Active Users Working</span>
          <span className="text-2xl font-bold font-mono text-primary tabular-nums">
            {projectTrackingData?.summary?.activeUsersCount ?? 0}
          </span>
        </div>
        <div className="p-4 rounded-xl bg-surface border border-border">
          <span className="text-xs text-muted-foreground block">Total Project Logins</span>
          <span className="text-2xl font-bold font-mono text-emerald-400 tabular-nums">
            {projectTrackingData?.summary?.totalSessions ?? 0}
          </span>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Projects & Collaborating Users</CardTitle>
            <CardDescription>
              Each row shows how many users work on the same Project / SO and lets you edit Project Name, SO Number, or Location.
            </CardDescription>
          </div>
          <div className="w-full sm:w-64">
            <Input
              aria-label="Filter projects and users"
              placeholder="Search project, SO, or user..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="w-3.5 h-3.5" />}
            />
          </div>
        </CardHeader>

        <div className="rounded-xl border border-border overflow-x-auto bg-surface text-left">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-surface-elevated border-b border-border text-muted-foreground uppercase tracking-wider font-semibold">
                <th className="py-2.5 px-3">Project Name</th>
                <th className="py-2.5 px-3">SO Number</th>
                <th className="py-2.5 px-3">Location</th>
                <th className="py-2.5 px-3 text-right">Users on Project</th>
                <th className="py-2.5 px-3">Collaborators</th>
                <th className="py-2.5 px-3 text-right">Logins</th>
                <th className="py-2.5 px-3 text-right">Last Active</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {projects.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 px-3 text-left text-muted-foreground">
                    No project sessions recorded yet. Non-admin users will be prompted to select or create a Project / SO on login.
                  </td>
                </tr>
              ) : (
                projects.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-elevated/50">
                    <td className="py-2.5 px-3 font-semibold text-foreground">{p.projectName}</td>
                    <td className="py-2.5 px-3 font-mono text-primary">{p.soNumber || '—'}</td>
                    <td className="py-2.5 px-3 text-muted-foreground">{p.projectLocation || '—'}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-foreground tabular-nums">
                      {p.uniqueUsersCount}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1.5">
                        {p.users.map((u) => (
                          <span
                            key={u.userEmail}
                            className="px-2 py-0.5 rounded-md bg-surface-elevated border border-border text-xs text-foreground"
                            title={`${u.userEmail} (${u.sessionCount} logins)`}
                          >
                            {u.userName} ({u.sessionCount})
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-muted-foreground">
                      {p.totalSessions}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-muted-foreground whitespace-nowrap">
                      {formatLocalTimestamp(p.lastActivityAt)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setEditingProject({
                              id: p.id,
                              projectName: p.projectName,
                              soNumber: p.soNumber || '',
                              projectLocation: p.projectLocation || '',
                            })
                          }
                          leftIcon={<Pencil className="w-3 h-3" />}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (confirm(`Delete project "${p.projectName}" and its login history?`)) {
                              deleteProjectMutation.mutate(p.id);
                            }
                          }}
                          className="text-rose-400 hover:text-rose-300"
                          aria-label={`Delete project ${p.projectName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>User Login-to-Project Activity Log</CardTitle>
            <CardDescription>
              Chronological record of every user login and the Project Name / SO Number they selected.
            </CardDescription>
          </div>
        </CardHeader>

        <div className="rounded-xl border border-border overflow-x-auto bg-surface max-h-80 overflow-y-auto text-left">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-surface-elevated border-b border-border text-muted-foreground uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-2.5 px-3">User</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Project Name</th>
                <th className="py-2.5 px-3">SO Number</th>
                <th className="py-2.5 px-3">Location</th>
                <th className="py-2.5 px-3 text-right">Login Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-3 text-left text-muted-foreground">
                    No user project logins recorded yet.
                  </td>
                </tr>
              ) : (
                sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-elevated/50">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-foreground">{s.userName}</div>
                      <div className="text-muted-foreground">{s.userEmail}</div>
                    </td>
                    <td className="py-2.5 px-3 uppercase tracking-wider font-mono text-muted-foreground">
                      {s.userRole}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-foreground">{s.projectName}</td>
                    <td className="py-2.5 px-3 font-mono text-primary">{s.soNumber || '—'}</td>
                    <td className="py-2.5 px-3 text-muted-foreground">{s.projectLocation || '—'}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-muted-foreground whitespace-nowrap">
                      {formatLocalTimestamp(s.loginAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        isOpen={Boolean(editingProject)}
        onClose={() => setEditingProject(null)}
        maxWidth="md"
        title="Edit Project & SO Details"
        description="Update Project Name, SO Number, or Location across the workspace and session logs."
      >
        {editingProject && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateProjectMutation.mutate(editingProject);
            }}
            className="space-y-4 text-left mt-2"
          >
            <Input
              label="Project Name"
              aria-label="Edit Project Name"
              value={editingProject.projectName}
              onChange={(e) => setEditingProject({ ...editingProject, projectName: e.target.value })}
              required
            />
            <Input
              label="SO Number (Sales Order)"
              aria-label="Edit SO Number"
              value={editingProject.soNumber}
              onChange={(e) => setEditingProject({ ...editingProject, soNumber: e.target.value })}
              placeholder="e.g., SO-935"
            />
            <Input
              label="Project Location"
              aria-label="Edit Project Location"
              value={editingProject.projectLocation}
              onChange={(e) => setEditingProject({ ...editingProject, projectLocation: e.target.value })}
              placeholder="e.g., Panipat, Haryana"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditingProject(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={updateProjectMutation.isPending}
              >
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
