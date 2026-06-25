'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/shared/loading-spinner';
import { ShieldCheck, Scale, Search, Cpu } from 'lucide-react';

export default function ObligationsPage() {
  const { getToken } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Fetch AI obligations
  const obligationsQuery = useQuery({
    queryKey: ['obligations', selectedCategory],
    queryFn: async () => {
      const token = await getToken();
      const url = selectedCategory === 'ALL'
        ? '/regulations/obligations'
        : `/regulations/obligations?category=${selectedCategory}`;
      const res = await api.get(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  const categories = [
    'ALL',
    'Reporting',
    'Data_Protection',
    'Record_Retention',
    'Employee_Rights',
    'Financial_Controls',
    'Operational_Controls',
    'Security',
    'Licensing',
    'Other',
  ];

  const filteredObligations = obligationsQuery.data?.filter((ob: any) =>
    ob.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    ob.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
    ob.articleReference.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  if (obligationsQuery.isLoading) {
    return <LoadingSpinner size="lg" />;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Compliance Obligations</h1>
        <p className="text-muted mt-2">
          Review extracted rules, severity impacts, and AI parsing audits.
        </p>
      </div>

      {/* Filters Panel */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-card p-4 border border-border rounded-xl">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input
            type="text"
            placeholder="Search obligations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-4 py-2 w-full text-sm bg-slate-950/20 border border-border rounded-lg focus:outline-none focus:border-accent text-foreground"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto scrollbar-none pb-1 sm:pb-0">
          <span className="text-xs text-muted font-medium shrink-0">Category:</span>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`text-xs px-3 py-1.5 rounded-lg border font-semibold transition ${
                selectedCategory === cat
                  ? 'bg-accent border-accent text-white'
                  : 'bg-slate-950/20 border-border text-muted hover:text-foreground'
              }`}
            >
              {cat.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Obligations Grid */}
      <div className="grid gap-6">
        {filteredObligations.map((ob: any) => (
          <Card key={ob.id} className="bg-card border border-border">
            <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between pb-3 gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="primary">{ob.category.replace('_', ' ')}</Badge>
                  <Badge
                    variant={
                      ob.severity === 'CRITICAL' || ob.severity === 'HIGH'
                        ? 'danger'
                        : ob.severity === 'MEDIUM'
                        ? 'warning'
                        : 'success'
                    }
                  >
                    {ob.severity}
                  </Badge>
                  <span className="text-xs font-semibold text-muted font-mono bg-slate-950/20 px-2 py-0.5 rounded border border-border/40">
                    {ob.articleReference || 'Reference Unspecified'}
                  </span>
                </div>
                <CardTitle className="mt-3 text-lg font-bold">{ob.title}</CardTitle>
                <CardDescription className="mt-1">
                  Extracted from <span className="font-semibold text-foreground">{ob.regulationVersion?.title || 'Unknown Regulation'}</span>
                </CardDescription>
              </div>

              {/* AI Audit Info */}
              <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-950/15 border border-border/40 w-fit shrink-0">
                <Cpu className="w-4 h-4 text-accent" />
                <div className="text-left">
                  <p className="text-[10px] text-muted font-semibold">AI Confidence</p>
                  <p className="text-xs font-bold text-foreground">{(ob.confidence * 100).toFixed(0)}%</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-foreground/80 leading-relaxed">
                {ob.description}
              </p>
              <div className="flex justify-between items-center text-xs text-muted border-t border-border pt-4">
                <span>Ingestion Source: <span className="font-semibold text-foreground">{ob.regulationVersion?.regulationSource?.name || 'US/EU Crawler'}</span></span>
                <span className="font-semibold text-accent flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" /> Policy Scan Pending
                </span>
              </div>
            </CardContent>
          </Card>
        ))}

        {filteredObligations.length === 0 && (
          <div className="text-center py-16 border border-dashed border-border rounded-xl">
            <Scale className="w-12 h-12 mx-auto mb-3 text-border" />
            <p className="font-semibold text-muted">No obligations found matching current parameters.</p>
          </div>
        )}
      </div>
    </div>
  );
}
