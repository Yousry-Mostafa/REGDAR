'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import LoadingSpinner from '@/components/shared/loading-spinner';
import { formatDate } from '@/lib/utils';
import { Globe, RefreshCw, Layers, History, CheckCircle, Database } from 'lucide-react';
import Link from 'next/link';

export default function RegulationsPage() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'regulations' | 'sources' | 'changes'>('regulations');

  // Fetch monitored regulations
  const regulationsQuery = useQuery({
    queryKey: ['regulations'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/regulations', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  // Fetch sources
  const sourcesQuery = useQuery({
    queryKey: ['regulation-sources'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/regulations/sources', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  // Fetch change logs
  const changesQuery = useQuery({
    queryKey: ['regulation-changes'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/regulations/changes', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  // Scrape trigger mutation
  const scrapeMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      return api.post(
        '/regulations/scrape-all',
        {},
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regulations'] });
      queryClient.invalidateQueries({ queryKey: ['regulation-changes'] });
    },
  });

  const isLoading =
    regulationsQuery.isLoading || sourcesQuery.isLoading || changesQuery.isLoading;

  if (isLoading) {
    return <LoadingSpinner size="lg" />;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Regulatory Ingestion</h1>
          <p className="text-muted mt-2">
            Monitor real-time legal updates, sources, and checksum changes.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => scrapeMutation.mutate()}
          disabled={scrapeMutation.isPending}
          className="w-fit inline-flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${scrapeMutation.isPending ? 'animate-spin' : ''}`} />
          {scrapeMutation.isPending ? 'Syncing...' : 'Scan For Changes'}
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border space-x-6 text-sm">
        <button
          onClick={() => setActiveTab('regulations')}
          className={`pb-3 font-semibold transition-all duration-200 border-b-2 px-1 ${
            activeTab === 'regulations'
              ? 'border-accent text-accent'
              : 'border-transparent text-muted hover:text-foreground'
          }`}
        >
          <span className="flex items-center gap-2">
            <Layers className="w-4 h-4" />
            Monitored Regulations ({regulationsQuery.data?.length || 0})
          </span>
        </button>
        <button
          onClick={() => setActiveTab('sources')}
          className={`pb-3 font-semibold transition-all duration-200 border-b-2 px-1 ${
            activeTab === 'sources'
              ? 'border-accent text-accent'
              : 'border-transparent text-muted hover:text-foreground'
          }`}
        >
          <span className="flex items-center gap-2">
            <Globe className="w-4 h-4" />
            Ingestion Sources ({sourcesQuery.data?.length || 0})
          </span>
        </button>
        <button
          onClick={() => setActiveTab('changes')}
          className={`pb-3 font-semibold transition-all duration-200 border-b-2 px-1 ${
            activeTab === 'changes'
              ? 'border-accent text-accent'
              : 'border-transparent text-muted hover:text-foreground'
          }`}
        >
          <span className="flex items-center gap-2">
            <History className="w-4 h-4" />
            Change History ({changesQuery.data?.length || 0})
          </span>
        </button>
      </div>

      {/* Content */}
      <div className="space-y-6">
        {activeTab === 'regulations' && (
          <div className="grid gap-6">
            {regulationsQuery.data?.map((reg: any) => (
              <Card key={reg.id} className="bg-card border border-border">
                <CardHeader className="flex flex-row items-start justify-between pb-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <Badge variant="primary">{reg.regulationSource?.jurisdiction}</Badge>
                      <span className="text-xs font-mono text-muted">{reg.version}</span>
                    </div>
                    <CardTitle className="mt-2 text-lg font-bold">
                      <Link href={`/regulations/${reg.id}`} className="hover:text-accent transition-colors">
                        {reg.title}
                      </Link>
                    </CardTitle>
                    <CardDescription className="mt-1">
                      Scraped from {reg.regulationSource?.name} • Published {formatDate(reg.publicationDate)}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-foreground/80 leading-relaxed bg-slate-950/20 p-4 border border-border/40 rounded-lg">
                    {reg.normalizedText}
                  </p>
                  <div className="flex justify-between items-center text-xs text-muted border-t border-border pt-4">
                    <span>Checksum: <span className="font-mono text-foreground">{reg.checksum.substring(0, 16)}...</span></span>
                    <a
                      href={reg.regulationSource?.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent font-semibold hover:underline"
                    >
                      View Source Document
                    </a>
                  </div>
                </CardContent>
              </Card>
            ))}
            {(!regulationsQuery.data || regulationsQuery.data.length === 0) && (
              <div className="text-center py-12 text-muted border border-dashed border-border rounded-lg">
                <Database className="w-10 h-10 mx-auto mb-3 text-border" />
                <p className="font-medium">No ingested regulations monitored yet.</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'sources' && (
          <div className="grid gap-6 sm:grid-cols-2">
            {sourcesQuery.data?.map((src: any) => (
              <Card key={src.id} className="bg-card border border-border">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Badge variant="success">Active</Badge>
                    <span className="text-xs text-muted">Updated {formatDate(src.updatedAt)}</span>
                  </div>
                  <CardTitle className="mt-3 text-base font-bold">{src.name}</CardTitle>
                  <CardDescription className="truncate">{src.url}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between text-xs border-t border-border pt-4">
                    <span className="text-muted">Jurisdiction: <span className="font-bold text-foreground">{src.jurisdiction}</span></span>
                    <span className="text-muted">Type: <span className="capitalize font-medium text-foreground">{src.type.replace('_', ' ')}</span></span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {activeTab === 'changes' && (
          <Card className="bg-card border border-border">
            <CardHeader>
              <CardTitle>Change Activity Logs</CardTitle>
              <CardDescription>
                Automatic webhook/scraper detections mapped chronologically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="relative border-l-2 border-slate-800 ml-4 pl-6 space-y-6">
                {changesQuery.data?.map((change: any) => (
                  <div key={change.id} className="relative">
                    <div className="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full border-2 border-accent bg-background" />
                    <div>
                      <div className="flex items-center gap-3">
                        <Badge
                          variant={change.changeType === 'NEW' ? 'success' : 'warning'}
                          className="text-[10px]"
                        >
                          {change.changeType}
                        </Badge>
                        <span className="text-xs text-muted">{formatDate(change.detectedAt)}</span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-foreground">
                        {change.regulationSource?.name} Ingestion Update
                      </p>
                      <p className="mt-1 text-xs text-muted leading-relaxed">
                        {change.description || 'Regulation parameters checksum modification detected.'}
                      </p>
                    </div>
                  </div>
                ))}
                {(!changesQuery.data || changesQuery.data.length === 0) && (
                  <p className="text-center py-6 text-muted text-sm">No change logs recorded yet.</p>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
