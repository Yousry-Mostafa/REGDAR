'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/shared/loading-spinner';
import { formatDate } from '@/lib/utils';
import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';

export default function AuditPage() {
  const { getToken } = useAuth();
  const [page, setPage] = useState<number>(1);

  const { data: userProfile, isLoading: profileLoading } = useQuery({
    queryKey: ['userProfile'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/users/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  const { data: auditData, isLoading: auditLoading, error } = useQuery({
    queryKey: ['auditLogs', page],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/audit', {
        headers: { Authorization: `Bearer ${token}` },
        params: { page, limit: 20 },
      });
      return res.data;
    },
    enabled: userProfile?.role === 'admin',
    retry: false,
  });

  const isAdmin = userProfile?.role === 'admin';

  if (profileLoading) {
    return <LoadingSpinner size="lg" />;
  }

  if (!isAdmin) {
    return (
      <div className="text-center p-8 border border-border rounded-lg bg-card max-w-md mx-auto my-12">
        <ShieldAlert className="w-12 h-12 text-warning mx-auto mb-4" />
        <h3 className="text-lg font-bold text-foreground mb-2">Access Denied</h3>
        <p className="text-sm text-muted mb-6">
          Only administrators can access the organization audit logs.
        </p>
        <Link href="/">
          <Button variant="outline">Back to Dashboard</Button>
        </Link>
      </div>
    );
  }

  const logs = auditData?.data || [];
  const meta = auditData?.meta || { page: 1, totalPages: 1, total: 0 };

  const getActionBadgeColor = (action: string) => {
    if (action.includes('DELETED') || action.includes('FAILED')) return 'danger';
    if (action.includes('UPLOADED') || action.includes('COMPLETED'))
      return 'success';
    if (action.includes('UPDATED')) return 'warning';
    return 'primary';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Security Audit Log</h1>
        <p className="text-muted mt-1">
          A persistent chronological record of all significant compliance actions
          within the organization.
        </p>
      </div>

      {auditLoading ? (
        <LoadingSpinner size="lg" />
      ) : error ? (
        <div className="p-6 text-center bg-card rounded-lg border border-border">
          <p className="text-sm text-danger">
            Failed to load organization audit logs.
          </p>
        </div>
      ) : (
        <Card className="bg-card border border-border">
          <CardHeader>
            <CardTitle>System Audit Logs</CardTitle>
            <CardDescription>
              Permanent transaction log of document operations, membership role
              updates, and settings changes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-slate-900/40 text-xs uppercase tracking-wider text-muted">
                    <th className="px-6 py-4 font-semibold">Timestamp</th>
                    <th className="px-6 py-4 font-semibold">User</th>
                    <th className="px-6 py-4 font-semibold">Action</th>
                    <th className="px-6 py-4 font-semibold">Entity</th>
                    <th className="px-6 py-4 font-semibold">Metadata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-900/20">
                      <td className="px-6 py-4 text-muted whitespace-nowrap">
                        {formatDate(log.createdAt)}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-foreground">
                          {log.user?.name || 'System / Webhook'}
                        </p>
                        <p className="text-xs text-muted font-mono">
                          {log.ipAddress || '-'}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <Badge
                          variant={getActionBadgeColor(log.action)}
                          className="uppercase font-semibold"
                        >
                          {log.action}
                        </Badge>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-medium text-foreground">
                          {log.entityType}
                        </p>
                        {log.entityId && (
                          <p
                            className="text-[10px] font-mono text-muted truncate max-w-[120px]"
                            title={log.entityId}
                          >
                            ID: {log.entityId}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="bg-slate-950/40 rounded p-2.5 max-w-xs font-mono text-[10px] text-slate-300 overflow-x-auto whitespace-pre">
                          {JSON.stringify(log.metadata, null, 2)}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-muted">
                        No logs recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {meta.totalPages > 1 && (
              <div className="flex items-center justify-between mt-6 pt-4 border-t border-border">
                <span className="text-xs text-muted">
                  Showing Page{' '}
                  <span className="font-semibold text-foreground">
                    {meta.page}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-foreground">
                    {meta.totalPages}
                  </span>
                </span>
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setPage((p) => Math.min(meta.totalPages, p + 1))
                    }
                    disabled={page === meta.totalPages}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
