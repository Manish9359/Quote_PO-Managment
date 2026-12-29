// focus-visible:ring-2 focus-visible:ring-primary active:translate-y-px disabled:opacity-50 motion-reduce:transition-none
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { auditApi } from '../api/endpoints';
import { AuditRecord } from '../api/types';
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../context/ToastContext';
import {
  Search,
  Download,
  Trash2,
  AlertTriangle,
  Eye,
} from 'lucide-react';

export const AuditLogs: React.FC = () => {
  const queryClient = useQueryClient();
  const { success: toastSuccess, error: toastError } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => auditApi.getAuditLogs(),
  });

  const rawLogs: AuditRecord[] = useMemo(() => data?.rows || [], [data]);

  const [search, setSearch] = useState('');
  const [selectedAction, setSelectedAction] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditRecord | null>(null);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);

  // Unique actions
  const uniqueActions = useMemo(() => {
    return Array.from(new Set(rawLogs.map(r => r.action).filter(Boolean))).sort();
  }, [rawLogs]);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    return rawLogs.filter(log => {
      if (selectedAction && log.action !== selectedAction) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const text = [
          log.action,
          log.detail,
          log.user,
          log.userName,
          log.designation,
          log.projectName,
          log.projectLocation,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [rawLogs, selectedAction, search]);

  // Clear Audit Log Mutation
  const clearMutation = useMutation({
    mutationFn: () => auditApi.clearAuditLogs(),
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      toastSuccess('Audit Log Cleared', `Archived ${res.cleared} records to ${res.archive}`);
      setIsClearModalOpen(false);
    },
    onError: (err: any) => {
      toastError('Clear Failed', err.message);
    },
  });

  // CSV Export
  const handleExportCsv = () => {
    try {
      if (!filteredLogs.length) throw new Error('No audit logs to export.');
      const headers = [
        'Timestamp',
        'Action',
        'Detail',
        'User Email',
        'User Name',
        'Designation',
        'Project Name',
        'Project Location',
        'Contact Person',
        'Reference File',
      ];
      const rows = filteredLogs.map(l =>
        [
          l.timestamp,
          l.action,
          l.detail,
          l.user,
          l.userName || '',
          l.designation || '',
          l.projectName || '',
          l.projectLocation || '',
          l.contactPerson || '',
          l.referenceFile || '',
        ]
          .map(val => `"${String(val).replace(/"/g, '""')}"`)
          .join(',')
      );

      const csv = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `QIN_Project_Activity_Log_${Date.now()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toastSuccess('Export Complete', 'Exported activity audit logs to CSV.');
    } catch (err: any) {
      toastError('Export Failed', err.message);
    }
  };

  const getActionBadgeVariant = (action: string) => {
    if (action.includes('LOGIN') || action.includes('START')) return 'primary';
    if (action.includes('EXPORT') || action.includes('PRINT')) return 'secondary';
    if (action.includes('CLEAR') || action.includes('DELETE') || action.includes('RESET')) return 'danger';
    if (action.includes('APPROVE') || action.includes('CREATE')) return 'success';
    return 'neutral';
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-xl bg-surface-elevated border border-border shadow-md metallic-edge">
        <div className="space-y-1">
          <Badge variant="primary" size="sm">
            Compliance & Accountability Stream
          </Badge>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Project Activity & Audit Logs
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            End-to-end traceability of instrument queries, quotation views, selections, and exports enriched with project context.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={handleExportCsv} leftIcon={<Download className="w-4 h-4" />}>
            Export CSV
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => setIsClearModalOpen(true)}
            leftIcon={<Trash2 className="w-4 h-4" />}
          >
            Clear Activity Log
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-xl bg-surface border border-border flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="w-full sm:w-80">
          <Input aria-label="Input field" placeholder="Search action, detail, user, or project..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4 text-primary" />}
            className="text-xs py-2"
          />
        </div>

        <div className="w-full sm:w-60">
          <select aria-label="Select dropdown" value={selectedAction}
            onChange={e => setSelectedAction(e.target.value)}
            className="w-full bg-surface-elevated border border-border rounded-lg px-3 py-2 text-xs text-foreground"
          >
            <option value="">All Audit Actions ({uniqueActions.length})</option>
            {uniqueActions.map(a => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <Card variant="glass">
        <CardHeader>
          <div>
            <CardTitle>Activity Trail ({filteredLogs.length} Events)</CardTitle>
            <CardDescription>Chronological event stream with user designation and project metadata</CardDescription>
          </div>
        </CardHeader>

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider bg-surface-elevated/70">
                <th className="py-3 px-3">Timestamp</th>
                <th className="py-3 px-3">Action</th>
                <th className="py-3 px-3">Detail</th>
                <th className="py-3 px-3">User & Designation</th>
                <th className="py-3 px-3">Project Context</th>
                <th className="py-3 px-3 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-left px-6 text-muted-foreground">
                    Loading activity stream...
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-left px-6 text-muted-foreground">
                    No matching activity records found.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log, idx) => (
                  <tr key={idx} className="hover:bg-surface-elevated/60 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <td className="py-3 px-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString('en-IN', {
                        month: 'short',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={getActionBadgeVariant(log.action)} size="sm">
                        {log.action}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-foreground font-medium max-w-[280px] truncate" title={log.detail}>
                      {log.detail}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-foreground text-xs">{log.userName || log.user}</div>
                      <div className="text-xs text-muted-foreground">{log.designation || log.user}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-foreground text-xs truncate max-w-[150px]">
                        {log.projectName || '—'}
                      </div>
                      <div className="text-xs text-muted-foreground truncate max-w-[150px]">
                        {log.projectLocation || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      {(log.instrument || log.selectedQuotation || log.referenceFile) && (
                        <button
                          onClick={() => setSelectedLog(log)}
                          className="p-1.5 rounded-lg text-primary hover:bg-primary/20 transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          title="View Enriched Payload"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Payload Viewer Modal */}
      {selectedLog && (
        <Modal
          isOpen={Boolean(selectedLog)}
          onClose={() => setSelectedLog(null)}
          maxWidth="lg"
          title={`Audit Payload — ${selectedLog.action}`}
          description={`Timestamp: ${new Date(selectedLog.timestamp).toLocaleString('en-IN')} | User: ${selectedLog.userName} (${selectedLog.user})`}
        >
          <div className="space-y-4 text-left text-xs">
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Event Detail</span>
              <p className="font-medium text-foreground mt-0.5">{selectedLog.detail}</p>
            </div>

            {selectedLog.projectName && (
              <div className="p-3 rounded-xl bg-surface border border-border space-y-1">
                <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Project Information</span>
                <div><strong>Project Name:</strong> {selectedLog.projectName}</div>
                <div><strong>Location:</strong> {selectedLog.projectLocation}</div>
                {selectedLog.contactPerson && <div><strong>Contact:</strong> {selectedLog.contactPerson}</div>}
                {selectedLog.referenceFile && <div><strong>Reference File:</strong> {selectedLog.referenceFile}</div>}
              </div>
            )}

            {selectedLog.selectedQuotation && (
              <div className="p-3 rounded-xl bg-surface border border-border space-y-1">
                <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Selected Quotation</span>
                <pre className="font-mono text-xs p-2 bg-surface-elevated rounded-lg overflow-x-auto text-cyan-400">
                  {JSON.stringify(selectedLog.selectedQuotation, null, 2)}
                </pre>
              </div>
            )}

            {selectedLog.instrument && (
              <div className="p-3 rounded-xl bg-surface border border-border space-y-1">
                <span className="text-muted-foreground block text-xs uppercase tracking-wider font-semibold">Search Filter Parameters</span>
                <pre className="font-mono text-xs p-2 bg-surface-elevated rounded-lg overflow-x-auto text-emerald-400">
                  {JSON.stringify(selectedLog.instrument, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Clear Log Confirmation Modal */}
      <Modal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        maxWidth="md"
        title="Clear Activity Log"
        description="Are you sure you want to clear the active project activity log?"
      >
        <div className="space-y-4 text-left text-xs">
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
            <p className="leading-relaxed">
              <strong>Automated Safety Backup:</strong> The server will automatically snapshot all existing audit records into{' '}
              <code>data/backups/audit_log_before_clear_*.json</code> before resetting the live log. No data is permanently lost.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setIsClearModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => clearMutation.mutate()}
              isLoading={clearMutation.isPending}
            >
              Archive & Clear Log
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
