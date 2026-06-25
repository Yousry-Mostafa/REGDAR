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
  TrendingUp,
  FileCheck,
  Scale,
  Clock,
  AlertTriangle,
  FileDown,
  RefreshCw,
  Layers,
  Sparkles,
  ClipboardList,
  Flame,
  CheckCircle2,
} from 'lucide-react';
import { formatDate } from '@/lib/utils';

export default function ExecutiveDashboard() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const [selectedReportType, setSelectedReportType] = useState('COMPLIANCE_SUMMARY');

  // Query executive stats
  const { data: stats, isLoading: statsLoading, error: statsError, refetch: refetchStats } = useQuery({
    queryKey: ['executive-stats'],
    queryFn: async () => {
      const token = await getToken();
      if (!token) return null;
      const res = await api.get('/stats/executive', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  // Query reports list
  const { data: reports, isLoading: reportsLoading, refetch: refetchReports } = useQuery({
    queryKey: ['reports-history'],
    queryFn: async () => {
      const token = await getToken();
      if (!token) return [];
      const res = await api.get('/reports', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  // Trigger report generation mutation
  const triggerReportMutation = useMutation({
    mutationFn: async (type: string) => {
      const token = await getToken();
      if (!token) return null;
      const res = await api.post(
        '/reports',
        { type },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reports-history'] });
    },
  });

  const handleTriggerReport = () => {
    triggerReportMutation.mutate(selectedReportType);
  };

  if (statsLoading || reportsLoading) {
    return <LoadingSpinner size="lg" />;
  }

  if (statsError || !stats) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center bg-card border rounded-xl">
        <AlertTriangle className="w-12 h-12 text-red-500 mb-4" />
        <h2 className="text-xl font-bold">Failed to load Executive Analytics</h2>
        <p className="text-muted mt-2">Please check your connection and refresh.</p>
        <Button className="mt-4" onClick={() => refetchStats()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-slate-900 to-slate-700 dark:from-white dark:to-zinc-300 bg-clip-text text-transparent">
            Executive Compliance Suite
          </h1>
          <p className="text-muted mt-2 text-sm">
            High-level compliance standing, SLA tracking, and audit report generation.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="flex items-center gap-2 border-slate-700 bg-slate-950/20 text-muted-foreground hover:text-foreground"
          onClick={() => {
            refetchStats();
            refetchReports();
          }}
        >
          <RefreshCw className="w-4 h-4" />
          Refresh Stats
        </Button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-6 md:grid-cols-4">
        {/* Compliance Rating Card */}
        <Card className="relative overflow-hidden bg-slate-950/40 border-slate-800 text-foreground shadow-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-400 flex items-center justify-between">
              Compliance Standing
              <Sparkles className="w-4 h-4 text-amber-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-extrabold tracking-tight text-emerald-500">
              {stats.complianceScore}%
            </div>
            <p className="text-xs text-slate-500 mt-2">
              Based on {stats.approvedAssessments} approved vs {stats.pendingAssessments} pending mappings
            </p>
          </CardContent>
        </Card>

        {/* SLA Breach Card */}
        <Card className="bg-slate-950/40 border-slate-800 text-foreground shadow-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-400 flex items-center justify-between">
              SLA Breaches
              <Flame className="w-4 h-4 text-red-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-extrabold tracking-tight text-rose-500">
              {stats.slaBreaches}
            </div>
            <p className="text-xs text-slate-500 mt-2">
              Overdue or late remediation activities
            </p>
          </CardContent>
        </Card>

        {/* Escalations Card */}
        <Card className="bg-slate-950/40 border-slate-800 text-foreground shadow-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-400 flex items-center justify-between">
              Active Escalations
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-extrabold tracking-tight text-amber-500">
              {stats.escalations}
            </div>
            <p className="text-xs text-slate-500 mt-2">
              Remediation tasks overdue by {'>'} 72 hours
            </p>
          </CardContent>
        </Card>

        {/* Critical Tasks Card */}
        <Card className="bg-slate-950/40 border-slate-800 text-foreground shadow-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-400 flex items-center justify-between">
              Critical Actions
              <Layers className="w-4 h-4 text-sky-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-extrabold tracking-tight text-sky-500">
              {stats.criticalTasks}
            </div>
            <p className="text-xs text-slate-500 mt-2">
              High-priority open remediation items
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Trend & Mappings Section */}
      <div className="grid gap-6 md:grid-cols-3">
        {/* Compliance Trend Graph representation */}
        <Card className="md:col-span-2 bg-slate-950/20 border-slate-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-500" />
              Compliance Score Trend
            </CardTitle>
            <CardDescription>Performance tracking over the past 4 weeks</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between h-48 pt-4 border-b border-slate-800">
              {stats.complianceTrend.map((t: any, idx: number) => (
                <div key={idx} className="flex flex-col items-center flex-1 group">
                  <div className="text-xs font-semibold text-emerald-500 mb-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    {t.score}%
                  </div>
                  <div
                    className="w-12 bg-gradient-to-t from-emerald-600/80 to-emerald-400/80 rounded-t-md hover:from-emerald-500 hover:to-emerald-300 transition-all duration-300"
                    style={{ height: `${Math.max(10, t.score)}%` }}
                  />
                  <div className="text-xs text-slate-400 mt-2 font-medium">{t.week}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Monitored metrics list */}
        <Card className="bg-slate-950/20 border-slate-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-slate-400" />
              Operational Stats
            </CardTitle>
            <CardDescription>Enterprise metrics</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between py-2 border-b border-slate-800 text-sm">
              <span className="text-slate-400">Monitored Policies</span>
              <span className="font-bold">{stats.documentCount}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-800 text-sm">
              <span className="text-slate-400">Total Assessments</span>
              <span className="font-bold">{stats.totalAssessments}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-800 text-sm">
              <span className="text-slate-400">Pending Review Mappings</span>
              <span className="font-bold">{stats.pendingAssessments}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-800 text-sm">
              <span className="text-slate-400">Rejected Mappings</span>
              <span className="font-bold text-rose-500">{stats.rejectedAssessments}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-800 text-sm">
              <span className="text-slate-400">Report Runs</span>
              <span className="font-bold">{stats.reportStats?.total || 0}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Reports Engine Section */}
      <div className="grid gap-6 md:grid-cols-3">
        {/* Trigger card */}
        <Card className="bg-slate-950/20 border-slate-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileDown className="w-5 h-5 text-sky-500" />
              Generate Audit Report
            </CardTitle>
            <CardDescription>Run compliance summaries in background</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 block mb-2">
                Select Report Category
              </label>
              <select
                className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-sm text-foreground focus:outline-none focus:border-accent"
                value={selectedReportType}
                onChange={(e) => setSelectedReportType(e.target.value)}
              >
                <option value="COMPLIANCE_SUMMARY">Compliance Summary</option>
                <option value="OPEN_TASKS">Open Tasks Report</option>
                <option value="OVERDUE_TASKS">Overdue Tasks (SLA Breach)</option>
                <option value="IMPACT_ASSESSMENTS">Impact Assessments List</option>
                <option value="REGULATORY_CHANGES">Regulatory Changes List</option>
                <option value="AUDIT_ACTIVITY">Audit Activity logs</option>
                <option value="SLA_PERFORMANCE">SLA Performance metrics</option>
              </select>
            </div>
            <Button
              className="w-full"
              variant="primary"
              onClick={handleTriggerReport}
              disabled={triggerReportMutation.isPending}
            >
              {triggerReportMutation.isPending ? 'Enqueuing Run...' : 'Queue Report Run'}
            </Button>
          </CardContent>
        </Card>

        {/* History card */}
        <Card className="md:col-span-2 bg-slate-950/20 border-slate-800">
          <CardHeader>
            <CardTitle>Generated Reports Queue</CardTitle>
            <CardDescription>Status history & PDF/XLSX downloads</CardDescription>
          </CardHeader>
          <CardContent>
            {reports.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                No reports generated yet. Choose a category and click trigger above.
              </div>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
                {reports.map((r: any) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-800/80 bg-slate-950/25"
                  >
                    <div>
                      <p className="font-semibold text-sm capitalize">
                        {r.type.replace(/_/g, ' ').toLowerCase()}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-1 font-mono">
                        Started: {formatDate(r.startedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge
                        variant={
                          r.status === 'completed'
                            ? 'success'
                            : r.status === 'failed'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {r.status}
                      </Badge>
                      {r.status === 'completed' && r.fileUrl && (
                        <a
                          href={r.fileUrl}
                          download
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg border border-slate-700 bg-slate-850 hover:bg-slate-700 transition"
                          title="Download PDF"
                        >
                          <FileDown className="w-4 h-4 text-emerald-500" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
