import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';

export function useOrganization() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  const getOrganizationQuery = useQuery({
    queryKey: ['organization'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/organizations/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  const updateJurisdictionsMutation = useMutation({
    mutationFn: async (jurisdictions: string[]) => {
      const token = await getToken();
      const res = await api.patch(
        '/organizations/me/jurisdictions',
        { jurisdictions },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization'] });
    },
  });

  return {
    organization: getOrganizationQuery.data,
    isLoading: getOrganizationQuery.isLoading,
    error: getOrganizationQuery.error,
    updateJurisdictions: updateJurisdictionsMutation.mutateAsync,
    isUpdating: updateJurisdictionsMutation.isPending,
  };
}
