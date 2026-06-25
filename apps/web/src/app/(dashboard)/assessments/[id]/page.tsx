'use client';

import { use, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { useAssessment, useApproveAssessment, useRejectAssessment } from '@/hooks/use-assessments';
import { useCreateTask } from '@/hooks/use-tasks';
import {
  FileText,
  ShieldAlert,
  ChevronLeft,
  CheckCircle,
  XCircle,
  AlertCircle,
  Plus,
  Trash2,
  Calendar,
  ExternalLink,
  Loader2,
  ClipboardList,
} from 'lucide-react';
import Link from 'next/link';
import LoadingSpinner from '@/components/shared/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function AssessmentDetailPage({ params }: PageProps) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  const [reviewNotes, setReviewNotes] = useState('');
  
  // Task creation form state
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskUrgency, setTaskUrgency] = useState('medium');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');

  // Fetch assessment details
  const { data: assessmentData, isLoading, error } = useAssessment(id);
  const assessment = assessmentData?.data;

  // Mutations
  const approveMutation = useApproveAssessment();
  const rejectMutation = useRejectAssessment();
  const createTaskMutation = useCreateTask();

  // Fetch organization members to assign tasks
  const { data: membersData } = useQuery({
    queryKey: ['orgMembersForAssessmentTasks'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/organizations/members', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
  });

  const members = membersData?.data || [];

  // Fetch tasks associated with this assessment
  const { data: tasksData, refetch: refetchTasks } = useQuery({
    queryKey: ['assessmentTasks', id],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/tasks', {
        headers: { Authorization: `Bearer ${token}` },
      });
      // Filter tasks for this assessment
      const pending = res.data.pending.filter((t: any) => t.assessmentId === id);
      const inProgress = res.data.in_progress.filter((t: any) => t.assessmentId === id);
      const completed = res.data.completed.filter((t: any) => t.assessmentId === id);
      const dismissed = res.data.dismissed.filter((t: any) => t.assessmentId === id);
      return [...pending, ...inProgress, ...completed, ...dismissed];
    },
  });

  const linkedTasks = tasksData || [];

  const handleApprove = async () => {
    await approveMutation.mutateAsync({
      id,
      reviewNotes,
    });
    setReviewNotes('');
  };

  const handleReject = async () => {
    await rejectMutation.mutateAsync({
      id,
      reviewNotes,
    });
    setReviewNotes('');
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle || !taskDesc) return;

    await createTaskMutation.mutateAsync({
      title: taskTitle,
      description: taskDesc,
      urgency: taskUrgency,
      dueDate: taskDueDate || undefined,
      assessmentId: id,
      assignedToId: taskAssigneeId || undefined,
    });

    setTaskTitle('');
    setTaskDesc('');
    setTaskUrgency('medium');
    setTaskDueDate('');
    setTaskAssigneeId('');
    setShowTaskForm(false);
    refetchTasks();
  };

  if (isLoading) return <LoadingSpinner size="lg" />;

  if (error || !assessment) {
    return (
      <div className="text-center py-12 text-red-400">
        <AlertCircle className="w-12 h-12 mx-auto mb-3" />
        <p className="font-semibold text-lg">Assessment not found</p>
        <Link href="/assessments" className="text-blue-500 hover:underline mt-4 inline-block text-sm">
          Back to Assessments
        </Link>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'APPROVED':
        return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
      case 'REJECTED':
        return 'bg-red-500/10 text-red-400 border border-red-500/20';
      default:
        return 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20';
    }
  };

  const getUrgencyStyles = (urgency: string) => {
    switch (urgency?.toLowerCase()) {
      case 'critical':
        return 'bg-red-500/10 text-red-400 border border-red-500/20';
      case 'high':
        return 'bg-orange-500/10 text-orange-400 border border-orange-500/20';
      case 'medium':
        return 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20';
      default:
        return 'bg-blue-500/10 text-blue-400 border border-blue-500/20';
    }
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12">
      {/* Back navigation */}
      <Link
        href="/assessments"
        className="inline-flex items-center text-sm text-slate-400 hover:text-white transition-colors"
      >
        <ChevronLeft className="w-4 h-4 mr-1" />
        Back to Assessments
      </Link>

      {/* Main Title & Action Bar */}
      <div className="bg-[#131b2e] border border-slate-800 rounded-lg p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <div className="flex items-center gap-3">
            <span className={`text-xs px-2.5 py-0.5 rounded font-bold uppercase tracking-wider ${getStatusBadge(assessment.status)}`}>
              {assessment.status.replace('_', ' ')}
            </span>
            <span className="text-xs text-slate-500">
              Confidence: {Math.round((assessment.aiConfidence || 0) * 100)}%
            </span>
          </div>
          <h1 className="text-2xl font-bold text-white mt-2">Compliance Impact Assessment</h1>
          <p className="text-sm text-slate-400 mt-1">
            Linked to policy <strong>{assessment.document.name}</strong> and regulation <strong>{assessment.regulation.title}</strong>
          </p>
        </div>
      </div>

      {/* Grid: AI Analysis vs User review & task tracking */}
      <div className="grid md:grid-cols-3 gap-8">
        {/* Left 2 Cols: AI findings */}
        <div className="md:col-span-2 space-y-8">
          {/* AI Reasoning */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-base font-bold flex items-center">
                <ShieldAlert className="w-5 h-5 mr-2 text-blue-500" />
                AI Mapping Analysis
              </CardTitle>
              <CardDescription>
                AI reasoning outlining the compliance gaps detected between internal documentation and regulation obligations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">Reasoning details</span>
                <p className="text-sm text-slate-300 bg-[#0b0f19]/40 p-4 border border-slate-800/60 rounded leading-relaxed whitespace-pre-wrap">
                  {assessment.reasoning || assessment.reason || 'No reasoning details provided.'}
                </p>
              </div>

              {assessment.suggestedAction && (
                <div>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">Suggested Remediation Action</span>
                  <p className="text-sm text-slate-300 bg-blue-500/5 p-4 border border-blue-500/10 rounded leading-relaxed border-l-2 border-l-blue-500">
                    {assessment.suggestedAction}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* User Review Form (if pending approval) */}
          {(assessment.status === 'PENDING_REVIEW' || assessment.status === 'needs_review') && (
            <Card className="bg-card border-border border-yellow-500/20">
              <CardHeader>
                <CardTitle className="text-base font-bold text-white">Compliance Review Actions</CardTitle>
                <CardDescription>Verify the findings. Approving sets status to APPROVED and validates the risk. Rejecting logs the mismatch as invalid.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">Review Notes</label>
                  <textarea
                    rows={3}
                    placeholder="Add manual verification notes, audit justifications..."
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    className="w-full bg-[#0b0f19] border border-slate-800 rounded-md px-3 py-2 text-sm text-white placeholder-slate-650 focus:outline-none focus:border-blue-500 resize-none"
                  />
                </div>

                <div className="flex items-center space-x-3 justify-end pt-2">
                  <button
                    onClick={handleReject}
                    disabled={rejectMutation.isPending || approveMutation.isPending}
                    className="px-4 py-2 border border-red-500/30 text-red-500 hover:text-red-400 hover:bg-red-500/5 rounded-md text-sm font-semibold transition-all inline-flex items-center"
                  >
                    {rejectMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Reject Findings
                  </button>
                  <button
                    onClick={handleApprove}
                    disabled={rejectMutation.isPending || approveMutation.isPending}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md text-sm font-semibold shadow-lg shadow-emerald-500/15 transition-all inline-flex items-center"
                  >
                    {approveMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Approve Assessment
                  </button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Audit Notes if approved/rejected */}
          {assessment.reviewedAt && (
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-sm font-bold text-slate-400 uppercase tracking-wider">Review Audit Trail</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between border-b border-slate-800/40 pb-2">
                  <span className="text-slate-400">Reviewed By</span>
                  <span className="font-semibold text-slate-200">{assessment.reviewedBy?.name || 'Compliance Officer'}</span>
                </div>
                <div className="flex justify-between border-b border-slate-800/40 pb-2">
                  <span className="text-slate-400">Reviewed At</span>
                  <span className="font-semibold text-slate-200">{formatDate(assessment.reviewedAt)}</span>
                </div>
                {assessment.reviewNotes && (
                  <div className="pt-2">
                    <span className="text-xs font-bold text-slate-400 block mb-1">Notes</span>
                    <p className="text-sm text-slate-300 italic bg-[#0b0f19]/25 p-3 border border-slate-850 rounded">{assessment.reviewNotes}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right 1 Col: Linked Entities & Tasks Controller */}
        <div className="space-y-8">
          {/* Linked entities */}
          <Card className="bg-[#131b2e] border-slate-800">
            <CardHeader className="border-b border-slate-800">
              <CardTitle className="text-xs font-bold text-slate-300 uppercase tracking-wider">Source Context</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-4 text-sm">
              <div className="space-y-1">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Internal Document</span>
                <Link
                  href={`/documents`}
                  className="font-semibold text-blue-400 hover:underline flex items-center"
                >
                  <FileText className="w-4 h-4 mr-1 text-slate-400 shrink-0" />
                  {assessment.document.name}
                </Link>
              </div>

              <div className="space-y-1 pt-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Regulation Link</span>
                <Link
                  href={`/regulations/${assessment.regulationId}`}
                  className="font-semibold text-blue-400 hover:underline flex items-center"
                >
                  <ExternalLink className="w-4 h-4 mr-1 text-slate-400 shrink-0" />
                  {assessment.regulation.title}
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Tasks Controller */}
          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-sm font-bold text-slate-300 uppercase tracking-wider flex items-center">
                <ClipboardList className="w-4 h-4 mr-1.5" />
                Tasks ({linkedTasks.length})
              </CardTitle>
              {!showTaskForm && (
                <button
                  onClick={() => setShowTaskForm(true)}
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold inline-flex items-center"
                >
                  <Plus className="w-3.5 h-3.5 mr-0.5" /> Add
                </button>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {showTaskForm && (
                <form onSubmit={handleCreateTask} className="p-3 border border-slate-800 rounded bg-[#0b0f19]/30 space-y-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Task Title</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Encrypt keys"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      className="w-full bg-[#0b0f19] border border-slate-800 rounded px-2.5 py-1 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Description</label>
                    <textarea
                      required
                      rows={2}
                      placeholder="Remediation steps..."
                      value={taskDesc}
                      onChange={(e) => setTaskDesc(e.target.value)}
                      className="w-full bg-[#0b0f19] border border-slate-800 rounded px-2.5 py-1 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-blue-500 resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Assignee</label>
                      <select
                        value={taskAssigneeId}
                        onChange={(e) => setTaskAssigneeId(e.target.value)}
                        className="w-full bg-[#0b0f19] border border-slate-800 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m: any) => (
                          <option key={m.user.id} value={m.user.id}>
                            {m.user.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Urgency</label>
                      <select
                        value={taskUrgency}
                        onChange={(e) => setTaskUrgency(e.target.value)}
                        className="w-full bg-[#0b0f19] border border-slate-800 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Due Date</label>
                    <input
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="w-full bg-[#0b0f19] border border-slate-800 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex justify-end space-x-2 pt-1 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowTaskForm(false)}
                      className="px-2.5 py-1 text-[10px] rounded border border-slate-800 text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-2.5 py-1 text-[10px] rounded bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                    >
                      Create
                    </button>
                  </div>
                </form>
              )}

              {/* Task list rendering */}
              <div className="space-y-3">
                {linkedTasks.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No tasks created yet for this assessment.</p>
                ) : (
                  linkedTasks.map((task: any) => (
                    <div
                      key={task.id}
                      className="p-3 border border-slate-800 bg-[#0b0f19]/25 rounded hover:border-slate-800 transition-colors space-y-2"
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="font-semibold text-xs text-slate-200">{task.title}</span>
                        <span className="capitalize text-[9px] font-medium text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
                          {task.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2">{task.description}</p>
                      
                      <div className="flex items-center justify-between text-[9px] pt-1">
                        <span className={`px-1.5 py-0.2 rounded font-bold uppercase tracking-wider ${getUrgencyStyles(task.urgency)}`}>
                          {task.urgency}
                        </span>
                        {task.dueDate && (
                          <span className="text-slate-500 flex items-center">
                            <Calendar className="w-3.5 h-3.5 mr-0.5 text-slate-600" />
                            {new Date(task.dueDate).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
