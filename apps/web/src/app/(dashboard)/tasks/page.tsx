'use client';

import { useState } from 'react';
import { useTasks, useUpdateTask, useCreateTask, useDeleteTask } from '@/hooks/use-tasks';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import {
  Plus,
  Search,
  Calendar,
  AlertCircle,
  Trash2,
  CheckCircle2,
  Clock,
  Briefcase,
  ExternalLink,
  ChevronRight,
  User,
} from 'lucide-react';
import Link from 'next/link';

export default function TasksPage() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();
  const { data: tasksGrouped, isLoading, refetch } = useTasks();
  const updateTaskMutation = useUpdateTask();
  const createTaskMutation = useCreateTask();
  const deleteTaskMutation = useDeleteTask();

  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const [newCommentBody, setNewCommentBody] = useState('');

  // Fetch comments for selected task
  const { data: comments = [], refetch: refetchComments } = useQuery({
    queryKey: ['task-comments', selectedTask?.id],
    queryFn: async () => {
      if (!selectedTask?.id) return [];
      const token = await getToken();
      const res = await api.get(`/tasks/${selectedTask.id}/comments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
    enabled: !!selectedTask?.id,
  });

  // Create comment mutation
  const createCommentMutation = useMutation({
    mutationFn: async (body: string) => {
      const token = await getToken();
      const res = await api.post(
        `/tasks/${selectedTask.id}/comments`,
        { body },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data.data;
    },
    onMutate: async (newCommentText) => {
      await queryClient.cancelQueries({ queryKey: ['task-comments', selectedTask?.id] });
      const previousComments = queryClient.getQueryData(['task-comments', selectedTask?.id]);
      
      // Optimistic Update
      const optimisticComment = {
        id: Math.random().toString(),
        taskId: selectedTask?.id,
        body: newCommentText,
        createdAt: new Date().toISOString(),
        author: {
          id: userId,
          name: 'You',
          email: '',
        },
      };

      queryClient.setQueryData(
        ['task-comments', selectedTask?.id],
        (old: any) => [...(old || []), optimisticComment]
      );

      return { previousComments };
    },
    onError: (err, newCommentText, context) => {
      queryClient.setQueryData(['task-comments', selectedTask?.id], context?.previousComments);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-comments', selectedTask?.id] });
    },
  });

  // Delete comment mutation
  const deleteCommentMutation = useMutation({
    mutationFn: async (commentId: string) => {
      const token = await getToken();
      await api.delete(`/comments/${commentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    },
    onMutate: async (commentId) => {
      await queryClient.cancelQueries({ queryKey: ['task-comments', selectedTask?.id] });
      const previousComments = queryClient.getQueryData(['task-comments', selectedTask?.id]);

      // Optimistic Update
      queryClient.setQueryData(
        ['task-comments', selectedTask?.id],
        (old: any) => (old || []).filter((c: any) => c.id !== commentId)
      );

      return { previousComments };
    },
    onError: (err, commentId, context) => {
      queryClient.setQueryData(['task-comments', selectedTask?.id], context?.previousComments);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-comments', selectedTask?.id] });
    },
  });

  // Form states for creating a task
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskUrgency, setNewTaskUrgency] = useState('medium');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [newTaskAssessmentId, setNewTaskAssessmentId] = useState('');
  const [newTaskAssigneeId, setNewTaskAssigneeId] = useState('');

  // Fetch assessments to link to tasks
  const { data: assessmentsData } = useQuery({
    queryKey: ['allAssessmentsForTasks'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/assessments', {
        headers: { Authorization: `Bearer ${token}` },
        params: { page: 1, limit: 100 },
      });
      return res.data;
    },
  });

  // Fetch organization members to assign tasks
  const { data: membersData } = useQuery({
    queryKey: ['orgMembersForTasks'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/organizations/members', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
  });

  const members = membersData?.data || [];
  const assessments = assessmentsData?.items || [];

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData('taskId', taskId);
  };

  const handleDrop = async (e: React.DragEvent, targetStatus: string) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('taskId');
    if (taskId) {
      await updateTaskMutation.mutateAsync({
        id: taskId,
        status: targetStatus,
      });
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle || !newTaskDesc || !newTaskAssessmentId) return;

    await createTaskMutation.mutateAsync({
      title: newTaskTitle,
      description: newTaskDesc,
      urgency: newTaskUrgency,
      dueDate: newTaskDueDate || undefined,
      assessmentId: newTaskAssessmentId,
      assignedToId: newTaskAssigneeId || undefined,
    });

    // Reset Form
    setNewTaskTitle('');
    setNewTaskDesc('');
    setNewTaskUrgency('medium');
    setNewTaskDueDate('');
    setNewTaskAssessmentId('');
    setNewTaskAssigneeId('');
    setIsModalOpen(false);
  };

  const handleDeleteTask = async (id: string) => {
    if (confirm('Are you sure you want to delete this task?')) {
      await deleteTaskMutation.mutateAsync(id);
      if (selectedTask?.id === id) {
        setSelectedTask(null);
      }
    }
  };

  // Helper to filter columns based on search query
  const filterTasks = (taskList: any[] = []) => {
    return taskList.filter(
      (t) =>
        t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.description.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  const columns = [
    { id: 'pending', name: 'Pending', color: 'border-yellow-500/30 text-yellow-500 bg-yellow-500/5' },
    { id: 'in_progress', name: 'In Progress', color: 'border-blue-500/30 text-blue-500 bg-blue-500/5' },
    { id: 'completed', name: 'Completed', color: 'border-emerald-500/30 text-emerald-500 bg-emerald-500/5' },
    { id: 'dismissed', name: 'Dismissed', color: 'border-slate-500/30 text-slate-400 bg-slate-500/5' },
  ];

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
    <div className="flex-1 flex flex-col h-full bg-[#0b0f19] text-slate-100 overflow-hidden">
      {/* Header bar */}
      <div className="h-20 shrink-0 border-b border-slate-800 flex items-center justify-between px-8 bg-[#131b2e]/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Remediation Tasks</h1>
          <p className="text-sm text-slate-400">Track organization tasks and regulatory compliance items.</p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md font-semibold text-sm transition-all duration-200 shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 hover:-translate-y-0.5 active:translate-y-0"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Task
        </button>
      </div>

      {/* Toolbar */}
      <div className="p-6 shrink-0 border-b border-slate-800 flex items-center justify-between bg-[#131b2e]/30">
        <div className="relative w-96">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search tasks..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#0b0f19] border border-slate-800 rounded-md pl-10 pr-4 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>

        <div className="flex items-center space-x-2 text-xs text-slate-400">
          <Clock className="w-4 h-4" />
          <span>Drag cards to update task status in real time.</span>
        </div>
      </div>

      {/* Main Board Layout */}
      <div className="flex-1 flex overflow-hidden p-6 gap-6">
        {/* Kanban Board Grid */}
        <div className="flex-1 grid grid-cols-4 gap-6 overflow-hidden h-full">
          {isLoading ? (
            <div className="col-span-4 flex items-center justify-center h-full">
              <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : (
            columns.map((column) => {
              const columnTasks = filterTasks(tasksGrouped?.[column.id] || []);

              return (
                <div
                  key={column.id}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, column.id)}
                  className="flex flex-col bg-[#131b2e]/40 rounded-lg border border-slate-800/80 overflow-hidden h-full"
                >
                  {/* Column Header */}
                  <div className={`p-4 border-b border-slate-800/60 flex items-center justify-between bg-[#131b2e]/70`}>
                    <div className="flex items-center space-x-2">
                      <span className="font-semibold text-sm text-slate-200">{column.name}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-medium">
                        {columnTasks.length}
                      </span>
                    </div>
                  </div>

                  {/* Column Body / Cards List */}
                  <div className="flex-1 overflow-y-auto p-3 space-y-3 scrollbar-thin">
                    {columnTasks.length === 0 ? (
                      <div className="h-24 flex items-center justify-center border border-dashed border-slate-800 rounded-md text-xs text-slate-500">
                        No tasks
                      </div>
                    ) : (
                      columnTasks.map((task) => (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, task.id)}
                          onClick={() => setSelectedTask(task)}
                          className={`p-4 bg-[#131b2e] border border-slate-800 hover:border-slate-700/80 rounded-md shadow-md cursor-pointer transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 select-none group ${
                            selectedTask?.id === task.id ? 'ring-2 ring-blue-500/80 border-transparent' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-medium text-sm text-slate-100 group-hover:text-white line-clamp-1">
                              {task.title}
                            </span>
                          </div>

                          <p className="text-xs text-slate-400 mt-1 line-clamp-2">{task.description}</p>

                          <div className="flex items-center justify-between mt-4">
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${getUrgencyStyles(task.urgency)}`}>
                              {task.urgency}
                            </span>

                            {task.dueDate && (
                              <span className="text-[10px] text-slate-500 flex items-center">
                                <Calendar className="w-3 h-3 mr-1" />
                                {new Date(task.dueDate).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Detail Panel */}
        {selectedTask && (
          <div className="w-96 bg-[#131b2e] border border-slate-800 rounded-lg flex flex-col overflow-hidden h-full shadow-2xl">
            <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-[#131b2e]/60">
              <span className="text-xs uppercase tracking-wider text-slate-500 font-bold">Task Details</span>
              <button
                onClick={() => setSelectedTask(null)}
                className="text-slate-400 hover:text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div>
                <h3 className="text-lg font-bold text-white">{selectedTask.title}</h3>
                <p className="text-xs text-slate-500 mt-1">ID: {selectedTask.id}</p>
              </div>

              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Description</span>
                <p className="text-sm text-slate-300 mt-1 whitespace-pre-wrap">{selectedTask.description}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Status</span>
                  <span className="inline-block mt-1 text-xs px-2.5 py-1 bg-slate-800 text-slate-200 border border-slate-700 rounded font-semibold capitalize">
                    {selectedTask.status.replace('_', ' ')}
                  </span>
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Urgency</span>
                  <span className={`inline-block mt-1 text-xs px-2.5 py-1 rounded font-bold uppercase tracking-wider ${getUrgencyStyles(selectedTask.urgency)}`}>
                    {selectedTask.urgency}
                  </span>
                </div>
              </div>

              {selectedTask.assignedTo && (
                <div>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Assignee</span>
                  <div className="flex items-center space-x-2 mt-2">
                    <div className="w-8 h-8 rounded-full bg-blue-600/20 text-blue-400 border border-blue-500/20 flex items-center justify-center font-bold text-xs uppercase">
                      {selectedTask.assignedTo.name.substring(0, 2)}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-200">{selectedTask.assignedTo.name}</p>
                      <p className="text-xs text-slate-500">{selectedTask.assignedTo.email}</p>
                    </div>
                  </div>
                </div>
              )}

              {selectedTask.assessment && (
                <div className="p-4 bg-[#0b0f19] border border-slate-800 rounded-md space-y-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Linked Assessment</span>
                  <p className="text-sm font-semibold text-slate-200">{selectedTask.assessment.regulation.title}</p>
                  <p className="text-xs text-slate-400 line-clamp-2">{selectedTask.assessment.reasoning}</p>
                  <Link
                    href={`/assessments/${selectedTask.assessment.id}`}
                    className="inline-flex items-center text-xs text-blue-400 hover:text-blue-300 font-semibold pt-1"
                  >
                    View Impact Assessment
                    <ExternalLink className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </div>
              )}

              {/* Comments Section */}
              <div className="border-t border-slate-800 pt-6 space-y-4">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Comments ({comments.length})
                </span>

                {/* Comments List */}
                <div className="space-y-3">
                  {comments.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">No comments yet. Start the conversation!</p>
                  ) : (
                    comments.map((comment: any) => (
                      <div key={comment.id} className="p-3 bg-[#0b0f19] border border-slate-800/80 rounded-md space-y-1 group/comment relative">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-1.5 flex-wrap">
                            <span className="text-xs font-semibold text-slate-200">{comment.author?.name || 'User'}</span>
                            <span className="text-[10px] text-slate-500">
                              {new Date(comment.createdAt).toLocaleString()}
                            </span>
                          </div>
                          {comment.author?.id === userId && (
                            <button
                              onClick={() => deleteCommentMutation.mutate(comment.id)}
                              className="text-slate-500 hover:text-red-400 opacity-0 group-hover/comment:opacity-100 transition-opacity p-0.5"
                              title="Delete comment"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-300 whitespace-pre-wrap">{comment.body}</p>
                      </div>
                    ))
                  )}
                </div>

                {/* Add Comment Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newCommentBody.trim()) return;
                    createCommentMutation.mutate(newCommentBody);
                    setNewCommentBody('');
                  }}
                  className="space-y-2"
                >
                  <textarea
                    value={newCommentBody}
                    onChange={(e) => setNewCommentBody(e.target.value)}
                    placeholder="Write a comment..."
                    rows={2}
                    className="w-full bg-[#0b0f19] border border-slate-800 rounded-md px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 resize-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!newCommentBody.trim() || createCommentMutation.isPending}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded text-xs font-semibold transition-all"
                    >
                      {createCommentMutation.isPending ? 'Sending...' : 'Comment'}
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <div className="p-6 border-t border-slate-800 flex items-center justify-between bg-[#131b2e]/60">
              <button
                onClick={() => handleDeleteTask(selectedTask.id)}
                className="flex items-center text-xs text-red-500 hover:text-red-400 font-semibold"
              >
                <Trash2 className="w-4 h-4 mr-1.5" />
                Delete Task
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Creation Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#131b2e] border border-slate-800 rounded-lg w-[500px] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Create Remediation Task</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Encrypt sensitive config parameters"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  className="w-full bg-[#0b0f19] border border-slate-800 rounded-md px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Description
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Provide remediation steps..."
                  value={newTaskDesc}
                  onChange={(e) => setNewTaskDesc(e.target.value)}
                  className="w-full bg-[#0b0f19] border border-slate-800 rounded-md px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Link Compliance Assessment
                </label>
                <select
                  required
                  value={newTaskAssessmentId}
                  onChange={(e) => setNewTaskAssessmentId(e.target.value)}
                  className="w-full bg-[#0b0f19] border border-slate-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="" disabled>Select linked impact assessment</option>
                  {assessments.map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.regulation.title} - {a.document.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Assignee
                  </label>
                  <select
                    value={newTaskAssigneeId}
                    onChange={(e) => setNewTaskAssigneeId(e.target.value)}
                    className="w-full bg-[#0b0f19] border border-slate-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m: any) => (
                      <option key={m.user.id} value={m.user.id}>
                        {m.user.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Urgency
                  </label>
                  <select
                    value={newTaskUrgency}
                    onChange={(e) => setNewTaskUrgency(e.target.value)}
                    className="w-full bg-[#0b0f19] border border-slate-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={newTaskDueDate}
                  onChange={(e) => setNewTaskDueDate(e.target.value)}
                  className="w-full bg-[#0b0f19] border border-slate-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-md border border-slate-800 text-slate-400 hover:text-white text-sm font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-semibold shadow-lg shadow-blue-500/20 transition-all"
                >
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
