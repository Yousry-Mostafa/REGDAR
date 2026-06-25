'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/shared/loading-spinner';
import {
  Bell,
  CheckCheck,
  Check,
  Clock,
  Eye,
  AlertCircle,
  ShieldCheck,
  FileSpreadsheet,
} from 'lucide-react';
import { formatDate } from '@/lib/utils';

export default function NotificationsCenter() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const [currentPage, setCurrentPage] = useState(1);
  const [isReadFilter, setIsReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const limit = 10;

  // Query notifications list
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['notifications', currentPage, isReadFilter],
    queryFn: async () => {
      const token = await getToken();
      if (!token) return { items: [], meta: { totalPages: 1 } };
      let url = `/notifications?page=${currentPage}&limit=${limit}`;
      if (isReadFilter === 'unread') url += '&isRead=false';
      if (isReadFilter === 'read') url += '&isRead=true';

      const res = await api.get(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  // Mark all read mutation
  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) return null;
      const res = await api.patch(
        '/notifications/read-all',
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['unread-notifications-count'] });
    },
  });

  // Mark single read mutation
  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      if (!token) return null;
      const res = await api.patch(
        `/notifications/${id}/read`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['unread-notifications-count'] });
    },
  });

  if (isLoading) {
    return <LoadingSpinner size="lg" />;
  }

  const items = data?.items || [];
  const totalPages = data?.meta?.totalPages || 1;

  const getIcon = (type: string) => {
    switch (type) {
      case 'TASK_ASSIGNED':
      case 'TASK_REASSIGNED':
        return <Bell className="w-5 h-5 text-sky-500" />;
      case 'TASK_COMPLETED':
        return <CheckCircle2 className="w-5 h-5 text-emerald-500" />;
      case 'TASK_OVERDUE':
        return <Clock className="w-5 h-5 text-rose-500" />;
      case 'ASSESSMENT_APPROVED':
        return <ShieldCheck className="w-5 h-5 text-emerald-500" />;
      case 'ASSESSMENT_REJECTED':
        return <AlertCircle className="w-5 h-5 text-rose-500" />;
      case 'ESCALATION_TRIGGERED':
        return <AlertCircle className="w-5 h-5 text-amber-500" />;
      case 'REPORT_GENERATED':
        return <FileSpreadsheet className="w-5 h-5 text-violet-500" />;
      default:
        return <Bell className="w-5 h-5 text-slate-500" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Notification Center</h1>
          <p className="text-muted mt-1 text-sm">
            Track and manage your compliance updates, task assignments, and report updates.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="flex items-center gap-2 border-slate-700 bg-slate-950/20 text-muted-foreground hover:text-foreground"
          onClick={() => markAllReadMutation.mutate()}
          disabled={items.length === 0}
        >
          <CheckCheck className="w-4 h-4" />
          Mark all as read
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-4">
        <Button
          variant={isReadFilter === 'all' ? 'primary' : 'outline'}
          size="sm"
          onClick={() => {
            setIsReadFilter('all');
            setCurrentPage(1);
          }}
        >
          All
        </Button>
        <Button
          variant={isReadFilter === 'unread' ? 'primary' : 'outline'}
          size="sm"
          onClick={() => {
            setIsReadFilter('unread');
            setCurrentPage(1);
          }}
        >
          Unread
        </Button>
        <Button
          variant={isReadFilter === 'read' ? 'primary' : 'outline'}
          size="sm"
          onClick={() => {
            setIsReadFilter('read');
            setCurrentPage(1);
          }}
        >
          Read
        </Button>
      </div>

      {/* List Container */}
      <Card className="bg-slate-950/20 border-slate-800">
        <CardContent className="p-0 divide-y divide-slate-800">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center text-slate-500 text-sm">
              <Bell className="w-12 h-12 text-slate-700 mb-3" />
              <p>You have no notifications in this view.</p>
            </div>
          ) : (
            items.map((n: any) => (
              <div
                key={n.id}
                className={`flex items-start justify-between p-4 transition ${
                  !n.readAt ? 'bg-slate-900/10 border-l-4 border-accent' : 'bg-transparent'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div className="p-2 bg-slate-950/40 border border-slate-850 rounded-lg shrink-0">
                    {getIcon(n.type)}
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm text-foreground">{n.title}</h4>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {n.body}
                    </p>
                    <span className="text-[10px] text-slate-500 block mt-2 font-mono">
                      {formatDate(n.createdAt)}
                    </span>
                  </div>
                </div>
                {!n.readAt && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="p-1 w-7 h-7 rounded-full border-slate-800 text-slate-400 hover:text-foreground shrink-0"
                    onClick={() => markReadMutation.mutate(n.id)}
                    title="Mark as Read"
                  >
                    <Check className="w-4 h-4" />
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Pagination controls */}
      {totalPages > 1 && (
        <div className="flex justify-between items-center text-xs font-semibold text-muted">
          <span>
            Page {currentPage} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// Inline fallback for CheckCircle2 import issues
function CheckCircle2(props: any) {
  return <ShieldCheck {...props} className={props.className || "text-emerald-500 w-5 h-5"} />;
}
