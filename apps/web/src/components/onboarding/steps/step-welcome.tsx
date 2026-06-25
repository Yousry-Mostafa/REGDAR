import { Button } from '@/components/ui/button';
import { Shield, Zap, Bell } from 'lucide-react';

export function StepWelcome({ onNext }: { onNext: () => void }) {
  return (
    <div className="text-center space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Welcome to Regdar</h2>
        <p className="text-slate-400 mt-2">
          Let's set up your compliance workspace in 3 quick steps.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
        {[
          { icon: Shield, title: 'Monitor Regulations', desc: 'We track official sources so you never miss a change.' },
          { icon: Zap, title: 'Auto-Map Impact', desc: 'AI identifies which of your documents are affected.' },
          { icon: Bell, title: 'Get Notified', desc: 'Assign tasks and track remediation in one place.' },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="bg-slate-800 rounded-xl p-4">
            <Icon className="w-5 h-5 text-blue-400 mb-2" />
            <p className="text-white text-sm font-medium">{title}</p>
            <p className="text-slate-400 text-xs mt-1">{desc}</p>
          </div>
        ))}
      </div>

      <Button onClick={onNext} className="w-full bg-blue-600 hover:bg-blue-500 text-white h-11">
        Get Started →
      </Button>
    </div>
  );
}
