'use client';

import { use, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import { formatDate } from '@/lib/utils';
import {
  Globe,
  ChevronLeft,
  EyeOff,
  Eye,
  FileText,
  AlertCircle,
  CheckCircle,
  XCircle,
  HelpCircle,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import LoadingSpinner from '@/components/shared/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function RegulationDetailPage({ params }: PageProps) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  const { data: regulation, isLoading, error } = useQuery({
    queryKey: ['regulation', id],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get(`/regulations/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
  });

  const dismissMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      return api.post(`/regulations/${id}/dismiss`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regulation', id] });
      queryClient.invalidateQueries({ queryKey: ['regulations'] });
    },
  });

  const undismissMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      return api.post(`/regulations/${id}/undismiss`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regulation', id] });
      queryClient.invalidateQueries({ queryKey: ['regulations'] });
    },
  });

  if (isLoading) return <LoadingSpinner size="lg" />;

  if (error || !regulation) {
    return (
      <div className="text-center py-12 text-red-400">
        <AlertCircle className="w-12 h-12 mx-auto mb-3" />
        <p className="font-semibold text-lg">Regulation not found</p>
        <Link href="/regulations" className="text-blue-500 hover:underline mt-4 inline-block text-sm">
          Back to Regulations
        </Link>
      </div>
    );
  }

  const getSeverityBadge = (severity: string) => {
    switch (severity?.toUpperCase()) {
      case 'CRITICAL':
        return 'bg-red-500/10 text-red-400 border border-red-500/20';
      case 'HIGH':
        return 'bg-orange-500/10 text-orange-400 border border-orange-500/20';
      case 'MEDIUM':
        return 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20';
      default:
        return 'bg-blue-500/10 text-blue-400 border border-blue-500/20';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'APPROVED':
        return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
      case 'REJECTED':
        return 'bg-red-500/10 text-red-400 border border-red-500/20';
      case 'PENDING_REVIEW':
      case 'NEEDS_REVIEW':
        return 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20';
      default:
        return 'bg-slate-500/10 text-slate-400 border border-slate-500/20';
    }
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12">
      {/* Back navigation */}
      <Link
        href="/regulations"
        className="inline-flex items-center text-sm text-slate-400 hover:text-white transition-colors"
      >
        <ChevronLeft className="w-4 h-4 mr-1" />
        Back to Regulations
      </Link>

      {/* Main Title & Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-[#131b2e] border border-slate-800 rounded-lg p-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <Badge variant="primary" className="text-xs uppercase px-2.5 py-0.5 font-bold tracking-wider">
              {regulation.jurisdiction}
            </Badge>
            <span className="text-xs text-slate-500">
              Published: {formatDate(regulation.publishedAt)}
            </span>
            {regulation.isDismissed && (
              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider bg-red-500/10 text-red-400 border border-red-500/20">
                Dismissed
              </span>
            )}
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight leading-tight">
            {regulation.title}
          </h1>
          <p className="text-sm text-slate-400">
            Source URL:{' '}
            <a
              href={regulation.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:underline inline-flex items-center"
            >
              {regulation.sourceUrl} <ExternalLink className="w-3.5 h-3.5 ml-1" />
            </a>
          </p>
        </div>

        <div className="shrink-0">
          {regulation.isDismissed ? (
            <Button
              variant="outline"
              onClick={() => undismissMutation.mutate()}
              disabled={undismissMutation.isPending}
              className="w-full md:w-auto inline-flex items-center gap-2 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800"
            >
              <Eye className="w-4 h-4" />
              Restore Regulation
            </Button>
          ) : (
            <Button
              variant="danger"
              onClick={() => dismissMutation.mutate()}
              disabled={dismissMutation.isPending}
              className="w-full md:w-auto inline-flex items-center gap-2"
            >
              <EyeOff className="w-4 h-4" />
              Dismiss Regulation
            </Button>
          )}
        </div>
      </div>

      {/* Grid: Regulation Text & Ingestion Details */}
      <div className="grid md:grid-cols-3 gap-8">
        {/* Left 2 Cols: Ingestion content & obligations */}
        <div className="md:col-span-2 space-y-8">
          {/* Full Regulation Text */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-lg font-bold">Regulatory Text Snapshot</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm text-slate-300 bg-slate-950/40 p-5 rounded-lg border border-slate-800/60 leading-relaxed max-h-[300px] overflow-y-auto scrollbar-thin whitespace-pre-wrap">
                {regulation.contentText}
              </div>
            </CardContent>
          </Card>

          {/* Obligations Section */}
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center">
              <ShieldAlert className="w-5 h-5 mr-2 text-accent" />
              Compliance Obligations ({regulation.obligationsList?.length || 0})
            </h2>

            {regulation.obligationsList?.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-850 rounded-lg bg-card text-slate-500">
                <HelpCircle className="w-8 h-8 mx-auto mb-2" />
                <p className="font-semibold text-sm">No obligations extracted yet.</p>
              </div>
            ) : (
              regulation.obligationsList.map((ob: any) => {
                const affectedAssessments = ob.assessments || [];

                return (
                  <Card key={ob.id} className="bg-card border-border hover:border-slate-855 transition-colors">
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${getSeverityBadge(ob.severity)}`}>
                          {ob.severity}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider bg-slate-800 text-slate-300 border border-slate-700">
                          {ob.category.replace('_', ' ')}
                        </span>
                        {ob.articleReference && (
                          <span className="text-xs font-semibold text-slate-400 ml-auto">
                            Ref: {ob.articleReference}
                          </span>
                        )}
                      </div>
                      <CardTitle className="text-base font-bold text-white mt-2">
                        {ob.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <p className="text-sm text-slate-300 leading-relaxed bg-[#0b0f19]/30 p-3 rounded border border-slate-850">
                        {ob.description}
                      </p>

                      {/* Affected internal documents list */}
                      <div className="pt-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Affected Documents</h4>
                        {affectedAssessments.length === 0 ? (
                          <p className="text-xs text-slate-500 italic">No impacted internal documents detected for this organization.</p>
                        ) : (
                          <div className="space-y-2">
                            {affectedAssessments.map((a: any) => (
                              <div
                                key={a.id}
                                className="flex items-center justify-between p-3 bg-slate-950/20 border border-slate-850 rounded hover:border-slate-800 transition-colors"
                              >
                                <div className="flex items-center space-x-2.5">
                                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                                  <div>
                                    <span className="text-sm font-semibold text-slate-200">{a.document?.name}</span>
                                    <span className="text-[10px] text-slate-500 block">Type: {a.document?.type}</span>
                                  </div>
                                </div>
                                <div className="flex items-center space-x-3">
                                  <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${getStatusBadge(a.status)}`}>
                                    {a.status.replace('_', ' ')}
                                  </span>
                                  <Link
                                    href={`/assessments/${a.id}`}
                                    className="text-xs text-blue-400 hover:text-blue-300 font-semibold inline-flex items-center"
                                  >
                                    Review
                                    <ChevronLeft className="w-3.5 h-3.5 ml-0.5 rotate-180" />
                                  </Link>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>

        {/* Right 1 Col: Sidebar Ingestion metrics */}
        <div className="space-y-6">
          <Card className="bg-[#131b2e] border-slate-800">
            <CardHeader className="border-b border-slate-800">
              <CardTitle className="text-sm font-bold text-slate-200 uppercase tracking-wider">Ingestion Details</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-4 text-sm">
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-400">Jurisdiction</span>
                <span className="font-semibold text-white">{regulation.jurisdiction}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-400">Published</span>
                <span className="font-semibold text-white">{new Date(regulation.publishedAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-400">Ingested At</span>
                <span className="font-semibold text-white">{new Date(regulation.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-400">Source Type</span>
                <span className="font-semibold text-white">Central Regulator</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Obligations count</span>
                <span className="font-semibold text-white">{regulation.obligationsList?.length || 0}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
