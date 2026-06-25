'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import api from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import LoadingSpinner from '@/components/shared/loading-spinner';
import { ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import Link from 'next/link';

export default function MembersPage() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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

  const { data: members, isLoading: membersLoading, error } = useQuery({
    queryKey: ['members'],
    queryFn: async () => {
      const token = await getToken();
      const res = await api.get('/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
    enabled: userProfile?.role === 'admin',
    retry: false,
  });

  const updateRoleMutation = useMutation({
    mutationFn: async (params: { id: string; role: string }) => {
      const token = await getToken();
      const res = await api.patch(
        `/users/${params.id}/role`,
        { role: params.role },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members'] });
      setSuccessMsg('Member role updated successfully');
      setTimeout(() => setSuccessMsg(null), 3000);
    },
  });

  const handleRoleChange = async (userId: string, role: string) => {
    try {
      await updateRoleMutation.mutateAsync({ id: userId, role });
    } catch (err) {
      console.error(err);
    }
  };

  const isAdmin = userProfile?.role === 'admin';

  if (profileLoading) {
    return <LoadingSpinner size="lg" />;
  }

  if (!isAdmin) {
    return (
      <div className="text-center p-8 border border-border rounded-lg bg-card max-w-md mx-auto my-12">
        <ShieldAlert className="w-12 h-12 text-warning mx-auto mb-4" />
        <h3 className="text-lg font-bold text-foreground mb-2">Access Denied</h3>
        <p className="text-sm text-muted mb-6">
          Only administrators can view and manage organization team members.
        </p>
        <Link href="/">
          <Button variant="outline">Back to Dashboard</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Team Members</h1>
          <p className="text-muted mt-1">
            Manage employee roles and compliance workspace permissions.
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="flex items-center text-xs text-success border border-success/10 bg-success/5 p-3 rounded">
          <CheckCircle2 className="w-4 h-4 mr-2" /> {successMsg}
        </div>
      )}

      {membersLoading ? (
        <LoadingSpinner size="lg" />
      ) : error ? (
        <div className="p-6 text-center bg-card rounded-lg border border-border">
          <p className="text-sm text-danger">
            Failed to load organization members.
          </p>
        </div>
      ) : (
        <Card className="bg-card border border-border">
          <CardHeader>
            <CardTitle>Workspace Users</CardTitle>
            <CardDescription>
              A list of all users registered in this compliance workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-slate-900/40 text-xs uppercase tracking-wider text-muted">
                    <th className="px-6 py-4 font-semibold">User Details</th>
                    <th className="px-6 py-4 font-semibold">Clerk Subject</th>
                    <th className="px-6 py-4 font-semibold">Active Role</th>
                    <th className="px-6 py-4 font-semibold text-right">
                      Change Role
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {members?.map((member: any) => (
                    <tr key={member.id} className="hover:bg-slate-900/20">
                      <td className="px-6 py-4">
                        <p className="font-semibold text-foreground">
                          {member.name}
                        </p>
                        <p className="text-xs text-muted mt-0.5">
                          {member.email}
                        </p>
                      </td>
                      <td
                        className="px-6 py-4 text-xs text-muted font-mono truncate max-w-[140px]"
                        title={member.clerkId}
                      >
                        {member.clerkId}
                      </td>
                      <td className="px-6 py-4">
                        <Badge
                          variant={
                            member.role === 'admin'
                              ? 'primary'
                              : member.role === 'compliance_officer'
                              ? 'info'
                              : member.role === 'reviewer'
                              ? 'success'
                              : 'secondary'
                          }
                          className="capitalize"
                        >
                          {member.role.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <select
                          value={member.role}
                          onChange={(e) =>
                            handleRoleChange(member.id, e.target.value)
                          }
                          disabled={
                            updateRoleMutation.isPending ||
                            member.id === userProfile.id
                          }
                          className="bg-slate-900 border border-border rounded px-2.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent disabled:opacity-50"
                        >
                          <option value="member">Member</option>
                          <option value="reviewer">Reviewer</option>
                          <option value="compliance_officer">
                            Compliance Officer
                          </option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
