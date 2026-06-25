'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Mail, X, Plus, CheckCircle2 } from 'lucide-react';

interface StepInviteProps {
  onNext: (data: { invites: string[] }) => void;
  onBack: () => void;
  isSubmitting?: boolean;
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function StepInvite({ onNext, onBack, isSubmitting }: StepInviteProps) {
  const [input, setInput] = useState('');
  const [invites, setInvites] = useState<string[]>([]);
  const [error, setError] = useState('');

  function addInvite() {
    const email = input.trim().toLowerCase();
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (invites.includes(email)) {
      setError('This email has already been added.');
      return;
    }
    setInvites((prev) => [...prev, email]);
    setInput('');
    setError('');
  }

  function removeInvite(email: string) {
    setInvites((prev) => prev.filter((e) => e !== email));
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addInvite();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Invite Your Team</h2>
        <p className="text-slate-400 mt-1 text-sm">
          Add colleagues who will collaborate on compliance tasks. You can invite more people later.
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <Input
              id="onboarding-invite-input"
              type="email"
              placeholder="colleague@company.com"
              value={input}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setInput(e.target.value); setError(''); }}
              onKeyDown={handleKeyDown}
              className="pl-9 bg-slate-800 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500"
            />
          </div>
          <Button
            id="onboarding-invite-add"
            type="button"
            onClick={addInvite}
            className="bg-slate-700 hover:bg-slate-600 text-white flex-shrink-0"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add
          </Button>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        {/* Invite list */}
        {invites.length > 0 && (
          <div className="space-y-2">
            {invites.map((email) => (
              <div
                key={email}
                className="flex items-center gap-3 rounded-lg bg-slate-800 px-4 py-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span className="flex-1 text-sm text-slate-200 truncate">{email}</span>
                <Badge variant="secondary" className="text-xs">Pending</Badge>
                <button
                  onClick={() => removeInvite(email)}
                  className="text-slate-500 hover:text-red-400 transition-colors ml-1"
                  aria-label={`Remove ${email}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-3 pt-2">
        <Button
          variant="outline"
          onClick={onBack}
          disabled={isSubmitting}
          className="flex-1 border-slate-700 text-slate-300 hover:bg-slate-800"
        >
          ← Back
        </Button>
        <Button
          id="onboarding-finish"
          onClick={() => onNext({ invites })}
          disabled={isSubmitting}
          className="flex-1 bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-60"
        >
          {isSubmitting ? (
            <span className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              Setting up…
            </span>
          ) : invites.length > 0 ? (
            `Finish & Invite ${invites.length} member${invites.length > 1 ? 's' : ''}`
          ) : (
            'Finish Setup'
          )}
        </Button>
      </div>
    </div>
  );
}
