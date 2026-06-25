import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';

export function useTasks() {
  const { getToken } = useAuth();

  return useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/tasks', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
  });
}

export function useTask(id: string, options?: { enabled?: boolean }) {
  const { getToken } = useAuth();

  return useQuery({
    queryKey: ['task', id],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get(`/tasks/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
    enabled: !!id && (options?.enabled ?? true),
  });
}

export function useCreateTask() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      assessmentId: string;
      assignedToId?: string;
      title: string;
      description: string;
      status?: string;
      urgency?: string;
      dueDate?: string;
    }) => {
      const token = await getToken();
      const res = await api.post('/tasks', payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

export function useUpdateTask() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      id: string;
      title?: string;
      description?: string;
      assignedToId?: string;
      status?: string;
      urgency?: string;
      dueDate?: string;
    }) => {
      const { id, ...payload } = params;
      const token = await getToken();
      const res = await api.patch(`/tasks/${id}`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['task', variables.id] });
    },
  });
}

export function useDeleteTask() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      const res = await api.delete(`/tasks/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}
