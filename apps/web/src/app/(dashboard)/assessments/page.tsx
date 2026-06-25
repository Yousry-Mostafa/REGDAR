'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import LoadingSpinner from '@/components/shared/loading-spinner';
import { formatDate } from '@/lib/utils';
import {
  ShieldAlert,
  Check,
  X,
  FileText,
  Globe,
  Percent,
  Calendar,
  User,
  Eye,
  AlertCircle,
  FileCheck,
  ChevronRight,
  ClipboardList,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';
import {
  useAssessments,
  useApproveAssessment,
  useRejectAssessment,
} from '@/hooks/use-assessments';

export default function AssessmentsPage() {
  const { getToken } = useAuth();
  const [page, setPage] = useState<number>(1);
  const [statusFilter, setStatusFilter] = useState<string>('needs_review');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Get user profile to check role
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

  const {
    data: assessmentsData,
    isLoading: assessmentsLoading,
    refetch,
  } = useAssessments({
    page,
    limit: 10,
    status: statusFilter === 'all' ? undefined : statusFilter,
  });

  const approveMutation = useApproveAssessment();
  const rejectMutationHook = useRejectAssessment();


  const isReviewer =
    userProfile?.role &&
    ['admin', 'compliance_officer', 'reviewer'].includes(userProfile.role);

  if (profileLoading) {
    return <LoadingSpinner size="lg" />;
  }

  if (!isReviewer) {
    return (
      <div className="text-center p-8 border border-border rounded-lg bg-card max-w-md mx-auto my-12">
        <ShieldAlert className="w-12 h-12 text-warning mx-auto mb-4" />
        <h3 className="text-lg font-bold text-foreground mb-2">Access Denied</h3>
        <p className="text-sm text-muted mb-6">
          You do not have permission to view or review regulatory impact assessments.
        </p>
        <Link href="/">
          <Button variant="outline">Back to Dashboard</Button>
        </Link>
      </div>
    );
  }

  const assessments = assessmentsData?.items || [];
  const total = assessmentsData?.total || 0;
  const totalPages = assessmentsData?.totalPages || 1;

  const selectedAssessment = assessments.find((a: any) => a.id === selectedId);

  const handleApprove = async () => {
    if (!selectedId) return;
    setErrorMsg(null);
    try {
      await approveMutation.mutateAsync({
        id: selectedId,
        reviewNotes,
      });
      setReviewNotes('');
      setSelectedId(null);
      refetch();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to approve assessment');
    }
  };

  const handleReject = async () => {
    if (!selectedId) return;
    setErrorMsg(null);
    try {
      await rejectMutationHook.mutateAsync({
        id: selectedId,
        reviewNotes,
      });
      setReviewNotes('');
      setSelectedId(null);
      refetch();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to reject assessment');
    }
  };

  const getUrgencyBadge = (urgency: string) => {
    switch (urgency?.toLowerCase()) {
      case 'critical':
        return <Badge variant="danger">Critical</Badge>;
      case 'high':
        return <Badge variant="danger">High</Badge>;
      case 'medium':
        return <Badge variant="warning">Medium</Badge>;
      default:
        return <Badge variant="primary">Low</Badge>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge variant="success">Approved</Badge>;
      case 'rejected':
        return <Badge variant="danger">Rejected</Badge>;
      case 'needs_review':
        return <Badge variant="warning">Needs Review</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const tabs = [
    { label: 'Needs Review', value: 'needs_review' },
    { label: 'Approved', value: 'approved' },
    { label: 'Rejected', value: 'rejected' },
    { label: 'All Assessments', value: 'all' },
  ];

  return (
    <div className="space-y-6 relative min-h-[calc(100vh-10rem)]">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Regulatory Impact Assessments
          </h1>
          <p className="text-muted mt-1">
            Review and action regulatory changes mapped against your policies and documents.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            onClick={() => {
              setStatusFilter(tab.value);
              setPage(1);
              setSelectedId(null);
            }}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-all -mb-px ${
              statusFilter === tab.value
                ? 'border-accent text-accent font-semibold'
                : 'border-transparent text-muted hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main List */}
        <div className={selectedId ? 'lg:col-span-2 space-y-4' : 'lg:col-span-3 space-y-4'}>
          {assessmentsLoading ? (
            <LoadingSpinner size="lg" />
          ) : (
            <Card className="bg-card">
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-slate-900/40 text-xs uppercase tracking-wider text-muted">
                        <th className="px-6 py-4 font-semibold">Document & Regulation</th>
                        <th className="px-6 py-4 font-semibold">Urgency</th>
                        <th className="px-6 py-4 font-semibold">AI Match</th>
                        <th className="px-6 py-4 font-semibold">Status</th>
                        <th className="px-6 py-4 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {assessments.map((a: any) => (
                        <tr
                          key={a.id}
                          onClick={() => {
                            setSelectedId(a.id);
                            setReviewNotes(a.reviewNotes || '');
                          }}
                          className={`hover:bg-slate-900/20 cursor-pointer transition ${
                            selectedId === a.id ? 'bg-slate-900/40' : ''
                          }`}
                        >
                          <td className="px-6 py-4">
                            <div className="font-semibold text-foreground truncate max-w-[280px]">
                              {a.document?.name}
                            </div>
                            <div className="text-xs text-muted truncate max-w-[280px] mt-0.5 flex items-center space-x-1">
                              <Globe className="w-3 h-3 text-accent shrink-0" />
                              <span>{a.regulation?.title} ({a.regulation?.jurisdiction})</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {getUrgencyBadge(a.urgency)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center space-x-2">
                              <span className="font-medium text-slate-300">
                                {Math.round((a.aiConfidence || 0) * 100)}%
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {getStatusBadge(a.status)}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                              <ChevronRight className="w-4 h-4 text-muted" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                      {assessments.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-muted">
                            <ClipboardList className="w-10 h-10 mx-auto text-muted/40 mb-3" />
                            <p className="font-medium">No assessments found</p>
                            <p className="text-xs text-muted mt-1">
                              Everything is up-to-date.
                            </p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-6 py-4 border-t border-border">
                    <span className="text-xs text-muted">
                      Showing Page <span className="font-semibold text-foreground">{page}</span> of{' '}
                      <span className="font-semibold text-foreground">{totalPages}</span>
                    </span>
                    <div className="flex space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPage((p) => Math.max(1, p - 1));
                        }}
                        disabled={page === 1}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPage((p) => Math.min(totalPages, p + 1));
                        }}
                        disabled={page === totalPages}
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

        {/* Slide-over Detail / Form Panel */}
        {selectedAssessment && (
          <div className="lg:col-span-1">
            <Card className="border border-border bg-card sticky top-6 max-h-[calc(100vh-12rem)] overflow-y-auto">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-border">
                <div>
                  <CardTitle className="text-base font-bold">Assessment Details</CardTitle>
                  <CardDescription className="text-xs">
                    Mapped regulatory impact details
                  </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedId(null)}
                  className="h-8 w-8 p-0 text-muted hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </Button>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                {errorMsg && (
                  <div className="p-3 bg-danger/10 border border-danger/25 text-danger text-xs rounded flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Status and Urgency Row */}
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">
                      Status
                    </span>
                    {getStatusBadge(selectedAssessment.status)}
                  </div>
                  <div className="space-y-1 text-right">
                    <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">
                      Urgency
                    </span>
                    {getUrgencyBadge(selectedAssessment.urgency)}
                  </div>
                </div>

                {/* Documents & Regulation */}
                <div className="space-y-3 pt-3 border-t border-border/60">
                  <div className="flex items-start space-x-2.5">
                    <FileText className="w-4.5 h-4.5 text-accent shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[10px] text-muted uppercase font-bold tracking-wider">
                        Internal Document
                      </span>
                      <p className="text-sm font-semibold text-foreground">
                        {selectedAssessment.document?.name}
                      </p>
                      <span className="text-[10px] text-muted capitalize">
                        {selectedAssessment.document?.type}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start space-x-2.5">
                    <Globe className="w-4.5 h-4.5 text-accent shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[10px] text-muted uppercase font-bold tracking-wider">
                        Regulation Title
                      </span>
                      <p className="text-sm font-semibold text-foreground leading-snug">
                        {selectedAssessment.regulation?.title}
                      </p>
                      <span className="text-[10px] text-muted font-mono">
                        Jurisdiction: {selectedAssessment.regulation?.jurisdiction}
                      </span>
                    </div>
                  </div>
                </div>

                {/* AI Confidence */}
                <div className="space-y-2 pt-3 border-t border-border/60">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-muted font-medium flex items-center">
                      <Percent className="w-3.5 h-3.5 mr-1 text-slate-400" />
                      AI Mapping Confidence
                    </span>
                    <span className="font-bold text-foreground">
                      {Math.round((selectedAssessment.aiConfidence || 0) * 100)}%
                    </span>
                  </div>
                  <Progress value={Math.round((selectedAssessment.aiConfidence || 0) * 100)} />
                </div>

                {/* Reason & Action details */}
                <div className="space-y-4 pt-3 border-t border-border/60">
                  <div>
                    <span className="text-[10px] text-muted uppercase font-bold tracking-wider block mb-1">
                      Affected Sections
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedAssessment.affectedSections?.map((section: string, idx: number) => (
                        <Badge key={idx} variant="secondary" className="text-[10px] px-2 py-0.5">
                          {section}
                        </Badge>
                      )) || <span className="text-xs text-muted">None specified</span>}
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] text-muted uppercase font-bold tracking-wider block mb-1">
                      AI Impact Reason
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/30 p-3 rounded border border-border/50">
                      {selectedAssessment.reason || 'No impact explanation generated.'}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] text-muted uppercase font-bold tracking-wider block mb-1">
                      Suggested Action
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/30 p-3 rounded border border-border/50">
                      {selectedAssessment.suggestedAction || 'No remediation action recommended.'}
                    </p>
                  </div>
                </div>

                {/* Form Input / Action buttons */}
                <div className="space-y-4 pt-4 border-t border-border">
                  {selectedAssessment.status === 'needs_review' ? (
                    <>
                      <div className="space-y-1.5">
                        <label className="text-[10px] text-muted uppercase font-bold tracking-wider block">
                          Review Notes / Comments
                        </label>
                        <textarea
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder="Provide explanation or adjustments for this decision..."
                          rows={3}
                          className="w-full text-xs bg-slate-950/40 border border-border rounded-md p-2.5 text-foreground placeholder-muted focus:outline-none focus:border-accent resize-none transition"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={handleReject}
                          disabled={approveMutation.isPending || rejectMutationHook.isPending}
                          className="flex items-center space-x-1.5"
                        >
                          <X className="w-4 h-4" />
                          <span>Reject Match</span>
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleApprove}
                          disabled={approveMutation.isPending || rejectMutationHook.isPending}
                          className="flex items-center space-x-1.5 bg-success hover:bg-emerald-600 text-white"
                        >
                          <Check className="w-4 h-4" />
                          <span>Approve Match</span>
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="bg-slate-950/20 p-3.5 border border-border/60 rounded-md space-y-2.5">
                      <span className="text-[10px] text-muted uppercase font-bold tracking-wider block">
                        Review Signature
                      </span>
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center text-slate-300">
                          <User className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                          <span>Reviewed by: </span>
                          <span className="font-semibold text-foreground ml-1">
                            {selectedAssessment.reviewedBy?.name || 'Compliance System'}
                          </span>
                        </div>
                        <div className="flex items-center text-slate-300">
                          <Calendar className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                          <span>Date: </span>
                          <span className="font-semibold text-foreground ml-1">
                            {formatDate(selectedAssessment.reviewedAt)}
                          </span>
                        </div>
                      </div>
                      {selectedAssessment.reviewNotes && (
                        <div className="pt-2 border-t border-border/40 mt-2">
                          <span className="text-[10px] text-muted uppercase font-semibold block mb-1">
                            Reviewer Notes:
                          </span>
                          <p className="text-xs text-muted italic">
                            "{selectedAssessment.reviewNotes}"
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
