'use client';

import { useOrganization } from '@/hooks/use-organization';
import { useDocuments } from '@/hooks/use-documents';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/shared/loading-spinner';
import {
  FileText,
  FileCheck,
  Scale,
  Users,
  AlertCircle,
  ArrowRight,
  Globe,
  ClipboardCheck,
  Clock,
} from 'lucide-react';
import Link from 'next/link';
import { formatBytes, formatDate } from '@/lib/utils';
import { JURISDICTIONS } from '@/lib/constants';

export default function DashboardPage() {
  const { getToken } = useAuth();
  const { organization, isLoading: orgLoading } = useOrganization();

  const { data: documentsData, isLoading: docsLoading } = useDocuments({
    page: 1,
    limit: 5,
  });

  const { data: members } = useQuery({
    queryKey: ['members'],
    queryFn: async () => {
      const token = await getToken();
      if (!token) return [];
      const res = await api.get('/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
    retry: false,
  });

  // Query monitored regulations count
  const { data: regulations, isLoading: regsLoading } = useQuery({
    queryKey: ['regulations-count'],
    queryFn: async () => {
      const token = await getToken();
      if (!token) return [];
      const res = await api.get('/regulations', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  // Query obligations count
  const { data: obligations, isLoading: obLoading } = useQuery({
    queryKey: ['obligations-count'],
    queryFn: async () => {
      const token = await getToken();
      if (!token) return [];
      const res = await api.get('/regulations/obligations', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  // Query assessments for pending/approved counts
  const { data: assessments, isLoading: assessLoading } = useQuery({
    queryKey: ['assessments-count'],
    queryFn: async () => {
      const token = await getToken();
      if (!token) return { items: [] };
      const res = await api.get('/assessments?limit=100', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  const allDocsQuery = useDocuments({ page: 1, limit: 100 });
  const allDocs = allDocsQuery.data?.data || [];

  const totalDocs = allDocs.length;
  const processedDocs = allDocs.filter(
    (d: any) => d.extractionStatus === 'completed',
  ).length;

  const totalRegs = regulations?.length || 0;
  const totalObligations = obligations?.length || 0;
  const pendingAssessments = assessments?.items?.filter((a: any) => a.status === 'needs_review' || a.status === 'pending').length || 0;
  const approvedAssessments = assessments?.items?.filter((a: any) => a.status === 'approved').length || 0;

  if (orgLoading || docsLoading || allDocsQuery.isLoading || regsLoading || obLoading || assessLoading) {
    return <LoadingSpinner size="lg" />;
  }

  const monitoredJurisdictions = organization?.jurisdictions || [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Compliance Control Center
        </h1>
        <p className="text-muted mt-2">
          Monitor your corporate regulatory impact and manage compliance obligations.
        </p>
      </div>

      {/* Compliance Overview Stats */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted">
              Regulations Monitored
            </CardTitle>
            <Globe className="h-5 w-5 text-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalRegs}</div>
            <p className="text-xs text-muted mt-1">Ingested legislative sources</p>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted">
              Obligations Discovered
            </CardTitle>
            <Scale className="h-5 w-5 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalObligations}</div>
            <p className="text-xs text-muted mt-1">AI extracted requirements</p>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted">
              Pending Reviews
            </CardTitle>
            <Clock className="h-5 w-5 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingAssessments}</div>
            <p className="text-xs text-muted mt-1">Assessments awaiting review</p>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted">
              Approved Impacts
            </CardTitle>
            <ClipboardCheck className="h-5 w-5 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{approvedAssessments}</div>
            <p className="text-xs text-muted mt-1">Approved document mappings</p>
          </CardContent>
        </Card>
      </div>

      {/* Corporate Documents & Monitored Regions Grid */}
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2 bg-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Documents</CardTitle>
              <CardDescription>
                Recently uploaded files and parsing states
              </CardDescription>
            </div>
            <Link
              href="/documents"
              className="inline-flex items-center text-xs font-semibold text-accent hover:text-accent-dark transition"
            >
              View all <ArrowRight className="ml-1 w-3 h-3" />
            </Link>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                    <th className="pb-3 font-semibold">Name</th>
                    <th className="pb-3 font-semibold">Type</th>
                    <th className="pb-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {documentsData?.data?.slice(0, 5).map((doc: any) => (
                    <tr key={doc.id} className="hover:bg-slate-900/20 group">
                      <td className="py-4 pr-4">
                        <Link
                          href={`/documents/${doc.id}`}
                          className="font-medium text-foreground hover:text-accent transition truncate block max-w-[240px]"
                        >
                          {doc.name}
                        </Link>
                        <span className="text-xs text-muted block mt-0.5">
                          {formatBytes(doc.fileSize)} •{' '}
                          {formatDate(doc.createdAt)}
                        </span>
                      </td>
                      <td className="py-4 text-muted capitalize font-medium">
                        {doc.type}
                      </td>
                      <td className="py-4 text-right">
                        <Badge
                          variant={
                            doc.extractionStatus === 'completed'
                              ? 'success'
                              : doc.extractionStatus === 'failed'
                              ? 'danger'
                              : 'warning'
                          }
                        >
                          {doc.extractionStatus}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {(!documentsData?.data ||
                    documentsData.data.length === 0) && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-muted">
                        No documents uploaded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader>
            <CardTitle>Monitored Jurisdictions</CardTitle>
            <CardDescription>
              Regions being scanned for regulatory changes
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {monitoredJurisdictions.length > 0 ? (
              <div className="flex flex-col gap-2">
                {monitoredJurisdictions.map((code: string) => {
                  const region = JURISDICTIONS.find((j) => j.code === code);
                  return (
                    <div
                      key={code}
                      className="flex items-center justify-between p-3 rounded-lg border border-border bg-slate-950/20"
                    >
                      <div className="flex items-center space-x-3">
                        <span className="text-2xl">{region?.flag || '🌐'}</span>
                        <div>
                          <p className="font-semibold text-sm text-foreground">
                            {region?.name || code}
                          </p>
                          <p className="text-[10px] text-muted font-mono">
                            {code}
                          </p>
                        </div>
                      </div>
                      <Badge variant="primary" className="text-[10px] uppercase">
                        Active
                      </Badge>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center p-6 text-center border border-dashed border-border rounded-lg">
                <AlertCircle className="w-8 h-8 text-warning mb-2" />
                <p className="text-xs text-muted font-medium">
                  No regions monitored yet
                </p>
                <Link
                  href="/settings"
                  className="text-xs font-semibold text-accent hover:text-accent-dark mt-2 transition"
                >
                  Configure settings
                </Link>
              </div>
            )}
            <div className="pt-2 text-center">
              <Link
                href="/settings"
                className="text-xs font-semibold text-muted hover:text-foreground transition inline-flex items-center"
              >
                Manage monitored regions
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
