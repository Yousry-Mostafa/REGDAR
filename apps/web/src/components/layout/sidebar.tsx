'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import {
  FileText,
  Settings,
  ShieldAlert,
  LayoutDashboard,
  Users,
  CheckSquare,
  Globe,
  Scale,
  ListTodo,
  TrendingUp,
  Bell,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export default function Sidebar() {
  const pathname = usePathname();
  const { getToken } = useAuth();

  const { data: userProfile } = useQuery({
    queryKey: ['userProfile'],
    queryFn: async () => {
      const token = await getToken();
      if (!token) return null;
      const res = await api.get('/users/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  const { data: unreadData } = useQuery({
    queryKey: ['unread-notifications-count'],
    queryFn: async () => {
      const token = await getToken();
      if (!token) return { count: 0 };
      const res = await api.get('/notifications/unread-count', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data.data;
    },
  });

  const isAdmin = userProfile?.role === 'admin';
  const isExec = userProfile?.role === 'admin' || userProfile?.role === 'compliance_officer';
  const showReviewLink =
    userProfile?.role &&
    ['admin', 'compliance_officer', 'reviewer'].includes(userProfile.role);

  const menuItems: Array<{
    name: string;
    href: string;
    icon: React.ComponentType<any>;
    badge?: number;
  }> = [
    { name: 'Dashboard', href: '/', icon: LayoutDashboard },
    { name: 'Regulations', href: '/regulations', icon: Globe },
    { name: 'Obligations', href: '/obligations', icon: Scale },
    { name: 'Documents', href: '/documents', icon: FileText },
    { name: 'Remediation Tasks', href: '/tasks', icon: ListTodo },
  ];

  if (isExec) {
    menuItems.push({
      name: 'Executive Suite',
      href: '/executive',
      icon: TrendingUp,
    });
  }

  if (showReviewLink) {
    menuItems.push({
      name: 'Assessments',
      href: '/assessments',
      icon: CheckSquare,
    });
  }

  menuItems.push({
    name: 'Notifications',
    href: '/notifications',
    icon: Bell,
    badge: unreadData?.count > 0 ? unreadData.count : undefined,
  });

  menuItems.push({ name: 'Settings', href: '/settings', icon: Settings });

  if (isAdmin) {
    menuItems.push({
      name: 'Team Members',
      href: '/settings/members',
      icon: Users,
    });
    menuItems.push({ name: 'Audit Logs', href: '/audit', icon: ShieldAlert });
  }

  return (
    <aside className="w-64 bg-card border-r border-border flex flex-col h-full shrink-0">
      <div className="h-16 flex items-center px-6 border-b border-border">
        <Link href="/" className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded bg-accent flex items-center justify-center font-bold text-white text-lg">
            R
          </div>
          <span className="text-xl font-bold tracking-wider text-foreground">
            Regdar
          </span>
        </Link>
      </div>

      <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
        {menuItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== '/' && pathname.startsWith(item.href));
          const Icon = item.icon;

          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex items-center justify-between px-4 py-2.5 rounded-md text-sm font-medium transition-all group',
                isActive
                  ? 'bg-accent/10 text-accent font-semibold'
                  : 'text-muted hover:bg-card-light hover:text-foreground',
              )}
            >
              <div className="flex items-center">
                <Icon
                  className={cn(
                    'w-5 h-5 mr-3 transition-colors',
                    isActive
                      ? 'text-accent'
                      : 'text-muted group-hover:text-foreground',
                  )}
                />
                {item.name}
              </div>
              {item.badge !== undefined && (
                <span className="px-2 py-0.5 text-[10px] font-bold bg-rose-500 text-white rounded-full">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {userProfile?.org && (
        <div className="p-4 border-t border-border bg-slate-950/20">
          <p className="text-xs text-muted font-medium uppercase tracking-wider">
            Organization
          </p>
          <p className="text-sm font-semibold text-foreground truncate mt-1">
            {userProfile.org.name}
          </p>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-accent/20 text-accent mt-2">
            {userProfile.org.plan} Plan
          </span>
        </div>
      )}
    </aside>
  );
}
