import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';

export function useAssessments(params: {
  page: number;
  limit: number;
  status?: string;
}) {
  const { getToken } = useAuth();

  return useQuery({
    queryKey: ['assessments', params],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/assessments', {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      return res.data;
    },
  });
}

export function useAssessment(id: string, options?: { enabled?: boolean }) {
  const { getToken } = useAuth();

  return useQuery({
    queryKey: ['assessment', id],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get(`/assessments/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
    enabled: !!id && (options?.enabled ?? true),
  });
}

export function useApproveAssessment() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: { id: string; reviewNotes?: string }) => {
      const token = await getToken();
      const { id, reviewNotes } = params;
      const res = await api.post(
        `/assessments/${id}/approve`,
        { reviewNotes },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      queryClient.invalidateQueries({ queryKey: ['assessment', variables.id] });
    },
  });
}

export function useRejectAssessment() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: { id: string; reviewNotes?: string }) => {
      const token = await getToken();
      const { id, reviewNotes } = params;
      const res = await api.post(
        `/assessments/${id}/reject`,
        { reviewNotes },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      queryClient.invalidateQueries({ queryKey: ['assessment', variables.id] });
    },
  });
}
