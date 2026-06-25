import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';

export function useRegulations(params: {
  page: number;
  limit: number;
  jurisdiction?: string;
  search?: string;
}) {
  const { getToken } = useAuth();

  return useQuery({
    queryKey: ['regulations', params],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/regulations', {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      return res.data;
    },
  });
}

export function useRegulation(id: string, options?: { enabled?: boolean }) {
  const { getToken } = useAuth();

  return useQuery({
    queryKey: ['regulation', id],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get(`/regulations/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    },
    enabled: !!id && (options?.enabled ?? true),
  });
}

export function useObligations(params?: { category?: string }) {
  const { getToken } = useAuth();

  return useQuery({
    queryKey: ['obligations', params],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/regulations/obligations', {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      return res.data;
    },
  });
}

export function useDismissRegulation() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      const res = await api.post(
        `/regulations/${id}/dismiss`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regulations'] });
    },
  });
}

export function useUndismissRegulation() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      const res = await api.post(
        `/regulations/${id}/undismiss`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regulations'] });
    },
  });
}

export function useTriggerScrapeAll() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const token = await getToken();
      const res = await api.post(
        '/regulations/scrape-all',
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regulations'] });
    },
  });
}
