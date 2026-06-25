'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, Globe } from 'lucide-react';

const JURISDICTIONS = [
  { id: 'eu-gdpr', label: 'EU — GDPR', region: 'Europe' },
  { id: 'eu-ai-act', label: 'EU — AI Act', region: 'Europe' },
  { id: 'uk-dpa', label: 'UK — DPA 2018', region: 'UK' },
  { id: 'us-ccpa', label: 'US — CCPA', region: 'USA' },
  { id: 'us-hipaa', label: 'US — HIPAA', region: 'USA' },
  { id: 'us-sox', label: 'US — SOX', region: 'USA' },
  { id: 'sg-pdpa', label: 'SG — PDPA', region: 'Asia' },
  { id: 'au-privacy', label: 'AU — Privacy Act', region: 'APAC' },
  { id: 'ca-pipeda', label: 'CA — PIPEDA', region: 'North America' },
];

interface StepJurisdictionsProps {
  onNext: (data: { jurisdictions: string[] }) => void;
  onBack: () => void;
}

export function StepJurisdictions({ onNext, onBack }: StepJurisdictionsProps) {
  const [selected, setSelected] = useState<string[]>([]);

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((j) => j !== id) : [...prev, id]
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Select Your Jurisdictions</h2>
        <p className="text-slate-400 mt-1 text-sm">
          Choose every regulation you need to monitor. You can add more later.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {JURISDICTIONS.map((j) => {
          const isSelected = selected.includes(j.id);
          return (
            <button
              key={j.id}
              id={`jurisdiction-${j.id}`}
              onClick={() => toggle(j.id)}
              className={`relative flex items-start gap-3 rounded-xl border p-4 text-left transition-all
                ${isSelected
                  ? 'border-blue-500 bg-blue-600/10 ring-1 ring-blue-500'
                  : 'border-slate-700 bg-slate-800/50 hover:border-slate-500'
                }`}
            >
              <Globe className={`w-4 h-4 mt-0.5 flex-shrink-0 ${isSelected ? 'text-blue-400' : 'text-slate-500'}`} />
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium truncate ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                  {j.label}
                </p>
                <Badge variant="secondary" className="text-xs mt-1">
                  {j.region}
                </Badge>
              </div>
              {isSelected && (
                <Check className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
              )}
            </button>
          );
        })}
      </div>

      {selected.length > 0 && (
        <p className="text-sm text-blue-400">{selected.length} jurisdiction{selected.length > 1 ? 's' : ''} selected</p>
      )}

      <div className="flex gap-3 pt-2">
        <Button
          variant="outline"
          onClick={onBack}
          className="flex-1 border-slate-700 text-slate-300 hover:bg-slate-800"
        >
          ← Back
        </Button>
        <Button
          onClick={() => onNext({ jurisdictions: selected })}
          disabled={selected.length === 0}
          className="flex-1 bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40"
        >
          Continue →
        </Button>
      </div>
    </div>
  );
}
