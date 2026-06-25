import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';

export function useDocuments(params: {
  page: number;
  limit: number;
  type?: string;
  search?: string;
}) {
  const { getToken } = useAuth();

  return useQuery({
    queryKey: ['documents', params],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/documents', {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      return res.data;
    },
  });
}

export function useDocument(id: string, options?: { enabled?: boolean }) {
  const { getToken } = useAuth();

  return useQuery({
    queryKey: ['document', id],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get(`/documents/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
    enabled: !!id && (options?.enabled ?? true),
  });
}

export function useUpdateDocument() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: { id: string; name?: string; type?: string }) => {
      const token = await getToken();
      const { id, ...data } = params;
      const res = await api.patch(`/documents/${id}`, data, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['document', variables.id] });
    },
  });
}

export function useDeleteDocument() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      const res = await api.delete(`/documents/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
  });
}
