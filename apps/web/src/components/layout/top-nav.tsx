'use client';

import { UserButton, useUser } from '@clerk/nextjs';

export default function TopNav() {
  const { user } = useUser();

  return (
    <header className="h-16 border-b border-border bg-card flex items-center justify-between px-8 shrink-0">
      <div>
        <h2 className="text-sm font-medium text-muted">
          B2B Compliance SaaS Engine
        </h2>
      </div>

      <div className="flex items-center space-x-4">
        {user && (
          <div className="text-right hidden sm:block">
            <p className="text-sm font-semibold text-foreground">
              {user.fullName || user.primaryEmailAddress?.emailAddress}
            </p>
            <p className="text-xs text-muted">Active Session</p>
          </div>
        )}
        <div className="border-l border-border pl-4">
          <UserButton afterSignOutUrl="/sign-in" />
        </div>
      </div>
    </header>
  );
}
