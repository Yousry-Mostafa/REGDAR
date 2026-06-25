interface StepIndicatorProps {
  steps: string[];
  current: number;
}

export function StepIndicator({ steps, current }: StepIndicatorProps) {
  return (
    <div className="flex items-center justify-between">
      {steps.map((step, i) => (
        <div key={step} className="flex items-center flex-1">
          <div className="flex flex-col items-center gap-1">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-all
              ${i < current ? 'bg-blue-600 text-white' :
                i === current ? 'bg-blue-600 text-white ring-4 ring-blue-600/30' :
                'bg-slate-700 text-slate-400'}`}>
              {i < current ? '✓' : i + 1}
            </div>
            <span className={`text-xs hidden sm:block ${i === current ? 'text-white' : 'text-slate-500'}`}>
              {step}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div className={`h-px flex-1 mx-2 mb-4 transition-all ${i < current ? 'bg-blue-600' : 'bg-slate-700'}`} />
          )}
        </div>
      ))}
    </div>
  );
}
